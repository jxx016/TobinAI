import { randomUUID } from "node:crypto";
import { sql } from "./db";
import { MAX_CHUNK_BYTES } from "./limits";
import { asBuffer } from "./media";
import type { PhotoCategory } from "./categories";

export type UploadSession = {
  id: string;
  guest_name: string;
  message: string | null;
  original_name: string;
  expected_size: number;
  received_size: number;
  data: unknown;
  category: PhotoCategory | null;
  table_label: string | null;
  is_private: boolean;
  storage_key: string | null;
  mime_type: string | null;
};

const SESSION_COLUMNS = `id, guest_name, message, original_name, expected_size, received_size, data, category,
  table_label, is_private, storage_key, mime_type`;

export async function createUploadSession(input: {
  guestName: string;
  message: string | null;
  originalName: string;
  expectedSize: number;
  category: PhotoCategory | null;
  tableLabel: string | null;
  isPrivate: boolean;
  storageKey?: string | null;
  mimeType?: string | null;
}): Promise<string> {
  await sql("delete from upload_sessions where created_at < now() - interval '2 hours'");
  const id = randomUUID();
  await sql(
    `insert into upload_sessions (
       id, guest_name, message, original_name, expected_size, category, table_label, is_private, storage_key, mime_type
     ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      input.guestName,
      input.message,
      input.originalName,
      input.expectedSize,
      input.category,
      input.tableLabel,
      input.isPrivate,
      input.storageKey ?? null,
      input.mimeType ?? null,
    ],
  );
  return id;
}

export async function setUploadSessionStorage(id: string, storageKey: string, mimeType: string): Promise<void> {
  await sql("update upload_sessions set storage_key = $2, mime_type = $3 where id = $1", [id, storageKey, mimeType]);
}

export async function appendUploadChunk(id: string, offset: number, chunk: Buffer): Promise<UploadSession> {
  if (chunk.length <= 0 || chunk.length > MAX_CHUNK_BYTES) {
    throw new Error("That upload piece is the wrong size.");
  }
  const rows = await sql<UploadSession>(
    `update upload_sessions
     set data = data || $3,
         received_size = received_size + $4
     where id = $1
       and received_size = $2
       and received_size + $4 <= expected_size
       and storage_key is null
     returning ${SESSION_COLUMNS}`,
    [id, offset, chunk, chunk.length],
  );
  if (!rows[0]) throw new Error("Could not save that upload piece.");
  return rows[0];
}

export async function readUploadSession(id: string): Promise<{
  id: string;
  guestName: string;
  message: string | null;
  originalName: string;
  bytes: Buffer | null;
  expectedSize: number;
  storageKey: string | null;
  mimeType: string | null;
  category: PhotoCategory | null;
  tableLabel: string | null;
  isPrivate: boolean;
}> {
  const rows = await sql<UploadSession>(`select ${SESSION_COLUMNS} from upload_sessions where id = $1`, [id]);
  const session = rows[0];
  if (!session) throw new Error("That upload was not found.");
  if (!session.storage_key && session.received_size !== session.expected_size) {
    throw new Error("That upload is incomplete.");
  }
  return {
    id: session.id,
    guestName: session.guest_name,
    message: session.message,
    originalName: session.original_name,
    bytes: session.storage_key ? null : asBuffer(session.data),
    expectedSize: session.expected_size,
    storageKey: session.storage_key,
    mimeType: session.mime_type,
    category: session.category,
    tableLabel: session.table_label,
    isPrivate: session.is_private === true,
  };
}

export async function deleteUploadSession(id: string): Promise<void> {
  await sql("delete from upload_sessions where id = $1", [id]);
}

export async function finishUploadSession(id: string): Promise<{
  id: string;
  guestName: string;
  message: string | null;
  originalName: string;
  bytes: Buffer | null;
  expectedSize: number;
  storageKey: string | null;
  mimeType: string | null;
  category: PhotoCategory | null;
  tableLabel: string | null;
  isPrivate: boolean;
}> {
  const rows = await sql<UploadSession>(`select ${SESSION_COLUMNS} from upload_sessions where id = $1`, [id]);
  const session = rows[0];
  if (!session) throw new Error("That upload was not found.");
  if (!session.storage_key && session.received_size !== session.expected_size) {
    throw new Error("That upload is incomplete.");
  }
  await sql("delete from upload_sessions where id = $1", [id]);
  return {
    id: session.id,
    guestName: session.guest_name,
    message: session.message,
    originalName: session.original_name,
    bytes: session.storage_key ? null : asBuffer(session.data),
    expectedSize: session.expected_size,
    storageKey: session.storage_key,
    mimeType: session.mime_type,
    category: session.category,
    tableLabel: session.table_label,
    isPrivate: session.is_private === true,
  };
}
