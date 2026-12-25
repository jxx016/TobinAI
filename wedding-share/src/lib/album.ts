import { randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { sql } from "./db";
import { MAX_ALBUM_BYTES, MAX_ALBUM_FILES } from "./limits";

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
  kind: "photo" | "video";
  byte_size: number;
  created_at: string;
};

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

export async function listUploads(): Promise<UploadMeta[]> {
  return sql<UploadMeta>(
    `select id, guest_name, message, original_name, mime_type, kind, byte_size, created_at
     from uploads
     order by created_at desc`,
  );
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
  guestName: string;
  message: string | null;
  originalName: string;
  mime: string;
  kind: "photo" | "video";
  bytes: Buffer;
}): Promise<UploadMeta> {
  const id = randomUUID();
  await sql(
    `insert into uploads (id, guest_name, message, original_name, mime_type, kind, byte_size, data)
     values ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [
      id,
      input.guestName,
      input.message,
      input.originalName,
      input.mime,
      input.kind,
      input.bytes.length,
      input.bytes,
    ],
  );
  const rows = await sql<UploadMeta>(
    `select id, guest_name, message, original_name, mime_type, kind, byte_size, created_at
     from uploads where id = $1`,
    [id],
  );
  return rows[0];
}

export function publicSettings(settings: AlbumSettings) {
  return {
    coupleNames: settings.couple_names,
    welcomeLine: settings.welcome_line,
    guestBaseUrl: settings.guest_base_url,
  };
}
