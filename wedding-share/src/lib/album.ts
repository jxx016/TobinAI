import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { MAX_ALBUM_BYTES, MAX_ALBUM_FILES } from "./limits";
import {
  MAX_FINALISTS,
  type PhotoCategory,
  type UploadStatus,
  isPhotoCategory,
} from "./categories";

export type AlbumSettings = {
  couple_names: string;
  welcome_line: string;
  guest_base_url: string | null;
  host_token: string;
  host_claimed: boolean;
};

export type UploadMeta = {
  id: string;
  guest_name: string | null;
  message: string | null;
  original_name: string;
  mime_type: string;
  kind: "photo" | "video" | "note";
  byte_size: number;
  created_at: string;
  category: PhotoCategory | null;
  status: UploadStatus;
  table_label: string | null;
  ai_score: number | string | null;
  ai_verdict: string | null;
  is_private: boolean;
};

const UPLOAD_META_COLUMNS = `id, guest_name, message, original_name, mime_type, kind, byte_size, created_at,
  category, status, table_label, ai_score, ai_verdict, is_private`;

function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export function isPublishedHost(): boolean {
  return (
    (process.env.CURSOR_APP_ID?.trim() ?? "") !== "" ||
    (process.env.NETLIFY?.trim() ?? "") !== "" ||
    (process.env.DATABASE_URL?.trim() ?? "") !== ""
  );
}

export async function getSettings(): Promise<AlbumSettings> {
  const rows = await sql<AlbumSettings>(
    "select couple_names, welcome_line, guest_base_url, host_token, host_claimed from album_settings where id = 1",
  );
  if (rows[0]) return rows[0];

  const token = newToken();
  await sql(
    `insert into album_settings (id, couple_names, welcome_line, host_token)
     values (1, $1, $2, $3)
     on conflict (id) do nothing`,
    ["John & Agnes", "Thank you for celebrating with us! Share your photos and videos from the day.", token],
  );
  const created = await sql<AlbumSettings>(
    "select couple_names, welcome_line, guest_base_url, host_token, host_claimed from album_settings where id = 1",
  );
  if (!created[0]) throw new Error("Could not create album settings");
  return created[0];
}

export function tokensMatch(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function requireHost(token: string | undefined): Promise<AlbumSettings | null> {
  if (!token) return null;
  const settings = await getSettings();
  return tokensMatch(settings.host_token, token) ? settings : null;
}

export async function listUploads(options?: {
  includeHidden?: boolean;
  includePrivate?: boolean;
}): Promise<UploadMeta[]> {
  const clauses: string[] = [];
  if (!options?.includeHidden) clauses.push("status <> 'hidden'");
  if (!options?.includePrivate) clauses.push("is_private = false");
  const where = clauses.length > 0 ? `where ${clauses.join(" and ")}` : "";
  return sql<UploadMeta>(
    `select ${UPLOAD_META_COLUMNS}
     from uploads
     ${where}
     order by created_at desc`,
  );
}

export async function getUploadMeta(id: string): Promise<UploadMeta | null> {
  const rows = await sql<UploadMeta>(`select ${UPLOAD_META_COLUMNS} from uploads where id = $1`, [id]);
  return rows[0] ?? null;
}

export async function albumUsage(): Promise<{ files: number; bytes: number }> {
  const rows = await sql<{ files: string; bytes: string }>(
    "select count(*)::text as files, coalesce(sum(byte_size), 0)::text as bytes from uploads",
  );
  return { files: Number(rows[0]?.files ?? 0), bytes: Number(rows[0]?.bytes ?? 0) };
}

export async function albumHasRoom(extraBytes: number): Promise<string | null> {
  const usage = await albumUsage();
  if (usage.files >= MAX_ALBUM_FILES) return "This album is full.";
  if (usage.bytes + extraBytes > MAX_ALBUM_BYTES) return "This album has reached its storage limit.";
  return null;
}

export async function insertUpload(input: {
  id?: string;
  guestName: string;
  message: string | null;
  originalName: string;
  mime: string;
  kind: "photo" | "video" | "note";
  bytes?: Buffer | null;
  byteSize: number;
  storageKey?: string | null;
  thumbKey?: string | null;
  category: PhotoCategory | null;
  tableLabel: string | null;
  isPrivate?: boolean;
}): Promise<UploadMeta> {
  const id = input.id ?? randomUUID();
  await sql(
    `insert into uploads (
       id, guest_name, message, original_name, mime_type, kind, byte_size, data, storage_key, thumb_key,
       category, status, table_label, is_private
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pending', $12, $13)`,
    [
      id,
      input.guestName,
      input.message,
      input.originalName,
      input.mime,
      input.kind,
      input.byteSize,
      input.storageKey ? null : (input.bytes ?? null),
      input.storageKey ?? null,
      input.thumbKey ?? null,
      input.category,
      input.tableLabel,
      input.isPrivate === true,
    ],
  );
  const saved = await getUploadMeta(id);
  if (!saved) throw new Error("Could not save that upload.");
  return saved;
}

export async function deleteUpload(id: string): Promise<boolean> {
  const rows = await sql<{ id: string; storage_key: string | null; thumb_key: string | null }>(
    "delete from uploads where id = $1 returning id, storage_key, thumb_key",
    [id],
  );
  const row = rows[0];
  if (!row) return false;
  const { deleteStoredMedia } = await import("./media-store");
  await deleteStoredMedia(row);
  return true;
}

export async function countFinalists(category: PhotoCategory, exceptId?: string): Promise<number> {
  const rows = await sql<{ n: string }>(
    `select count(*)::text as n from uploads
     where category = $1 and status = 'shortlisted' and ($2::uuid is null or id <> $2)`,
    [category, exceptId ?? null],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function updateUploadAdmin(
  id: string,
  patch: {
    category?: PhotoCategory | null;
    status?: UploadStatus;
    aiScore?: number | null;
    aiVerdict?: string | null;
  },
): Promise<UploadMeta> {
  const current = await getUploadMeta(id);
  if (!current) throw new Error("Upload not found.");

  const category = patch.category === undefined ? current.category : patch.category;
  const status = patch.status ?? current.status;
  if (category !== null && !isPhotoCategory(category)) throw new Error("Choose a valid category.");

  if (status === "shortlisted") {
    if (!category) throw new Error("Give this photo a category before shortlisting it.");
    const others = await countFinalists(category, id);
    if (others >= MAX_FINALISTS) {
      throw new Error("Each category can have at most 3 finalists.");
    }
  }

  await sql(
    `update uploads
     set category = $2,
         status = $3,
         ai_score = $4,
         ai_verdict = $5
     where id = $1`,
    [
      id,
      category,
      status,
      patch.aiScore === undefined ? current.ai_score : patch.aiScore,
      patch.aiVerdict === undefined ? current.ai_verdict : patch.aiVerdict,
    ],
  );
  const saved = await getUploadMeta(id);
  if (!saved) throw new Error("Upload not found.");
  return saved;
}

export async function getAgentLog(category: PhotoCategory): Promise<string> {
  const rows = await sql<{ agent_log: string }>("select agent_log from category_agent_logs where category = $1", [
    category,
  ]);
  return rows[0]?.agent_log ?? "";
}

export async function saveAgentLog(category: PhotoCategory, agentLog: string): Promise<void> {
  await sql(
    `insert into category_agent_logs (category, agent_log, updated_at)
     values ($1, $2, now())
     on conflict (category) do update set agent_log = excluded.agent_log, updated_at = now()`,
    [category, agentLog],
  );
}

export function publicUpload(item: UploadMeta) {
  return {
    id: item.id,
    guestName: item.guest_name,
    message: item.message,
    originalName: item.original_name,
    mimeType: item.mime_type,
    kind: item.kind,
    byteSize: item.byte_size,
    createdAt: item.created_at,
    category: item.category,
    tableLabel: item.table_label,
    url: item.kind === "note" ? null : `/api/media/${item.id}`,
    thumbUrl: item.kind === "photo" ? `/api/media/${item.id}?thumb=1` : item.kind === "note" ? null : `/api/media/${item.id}`,
  };
}

export function adminUpload(item: UploadMeta) {
  const url = item.kind === "note" ? null : `/api/admin/media/${item.id}`;
  return {
    ...publicUpload(item),
    status: item.status,
    aiScore: item.ai_score === null || item.ai_score === undefined ? null : Number(item.ai_score),
    aiVerdict: item.ai_verdict,
    isPrivate: item.is_private === true,
    url,
    thumbUrl: item.kind === "photo" && url ? `${url}?thumb=1` : url,
  };
}

export function publicSettings(settings: AlbumSettings) {
  return {
    coupleNames: settings.couple_names,
    welcomeLine: settings.welcome_line,
    guestBaseUrl: settings.guest_base_url,
  };
}
