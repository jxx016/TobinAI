import { compressPhoto, makeThumbnail } from "./compress";
import { sql } from "./db";
import { bytesBody, capRange, parseRange } from "./http";
import { MAX_MEDIA_SLICE_BYTES } from "./limits";
import { asBuffer, detectMedia, safeDownloadName } from "./media";
import {
  deleteObject,
  getObjectBytes,
  headObject,
  originalObjectKey,
  presignDownload,
  putObject,
  storageConfigured,
  thumbObjectKey,
} from "./object-storage";

export type MediaRow = {
  id: string;
  mime_type: string;
  original_name: string;
  kind: "photo" | "video" | "note";
  byte_size: number;
  data: unknown;
  storage_key: string | null;
  thumb_key: string | null;
  status: string;
  is_private: boolean;
};

export async function getMediaRow(id: string): Promise<MediaRow | null> {
  const rows = await sql<MediaRow>(
    `select id, mime_type, original_name, kind, byte_size, data, storage_key, thumb_key, status, is_private
     from uploads where id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function readUploadBytes(row: MediaRow): Promise<Buffer> {
  if (row.storage_key && storageConfigured()) {
    return getObjectBytes(row.storage_key);
  }
  if (row.data == null) throw new Error("That file is missing.");
  return asBuffer(row.data);
}

export async function storePreparedMedia(input: {
  id: string;
  bytes: Buffer;
  mime: string;
  kind: "photo" | "video";
  ext: string;
}): Promise<{ bytes: Buffer; mime: string; ext: string; storageKey: string | null; thumbKey: string | null }> {
  let bytes = input.bytes;
  let mime = input.mime;
  let ext = input.ext;
  if (input.kind === "photo") {
    const compressed = await compressPhoto(bytes);
    if (compressed) {
      bytes = compressed.bytes;
      mime = compressed.mime;
      ext = compressed.ext;
    }
  }

  if (!storageConfigured()) {
    return { bytes, mime, ext, storageKey: null, thumbKey: null };
  }

  const storageKey = originalObjectKey(input.id, ext);
  await putObject(storageKey, bytes, mime);

  let thumbKey: string | null = null;
  if (input.kind === "photo") {
    const thumb = await makeThumbnail(bytes);
    if (thumb) {
      thumbKey = thumbObjectKey(input.id);
      await putObject(thumbKey, thumb, "image/jpeg");
    }
  }

  return { bytes, mime, ext, storageKey, thumbKey };
}

export async function deleteStoredMedia(row: Pick<MediaRow, "storage_key" | "thumb_key">): Promise<void> {
  await Promise.all([deleteObject(row.storage_key), deleteObject(row.thumb_key)]);
}

async function ensureThumb(row: MediaRow): Promise<{ key: string | null; bytes: Buffer | null }> {
  if (row.kind !== "photo") return { key: null, bytes: null };
  if (row.thumb_key && storageConfigured()) {
    const existing = await headObject(row.thumb_key);
    if (existing) return { key: row.thumb_key, bytes: null };
  }
  const source = await readUploadBytes(row);
  const thumb = await makeThumbnail(source);
  if (!thumb) return { key: null, bytes: null };
  if (storageConfigured()) {
    const key = thumbObjectKey(row.id);
    await putObject(key, thumb, "image/jpeg");
    await sql("update uploads set thumb_key = $2 where id = $1", [row.id, key]);
    return { key, bytes: null };
  }
  return { key: null, bytes: thumb };
}

function redirectTo(url: string, cacheControl: string): Response {
  return new Response(null, {
    status: 302,
    headers: {
      location: url,
      "cache-control": cacheControl,
    },
  });
}

export async function serveMedia(
  request: Request,
  id: string,
  access: "public" | "private",
  options?: { download?: boolean },
): Promise<Response> {
  const row = await getMediaRow(id);
  if (!row || row.kind === "note") return new Response("Not found", { status: 404 });
  if (access === "public" && (row.status === "hidden" || row.is_private === true)) {
    return new Response("Not found", { status: 404 });
  }

  const cacheControl = access === "public" ? "public, max-age=60" : "private, no-store";
  const wantThumb = new URL(request.url).searchParams.get("thumb") === "1";

  if (wantThumb && row.kind === "photo") {
    const thumb = await ensureThumb(row);
    if (thumb.key && storageConfigured()) {
      return redirectTo(await presignDownload(thumb.key, { contentType: "image/jpeg" }), cacheControl);
    }
    if (thumb.bytes) {
      return new Response(bytesBody(thumb.bytes), {
        status: 200,
        headers: {
          "content-type": "image/jpeg",
          "content-length": String(thumb.bytes.length),
          "cache-control": cacheControl,
          "x-content-type-options": "nosniff",
        },
      });
    }
  }

  if (row.storage_key && storageConfigured()) {
    const ext = row.mime_type === "video/quicktime" ? "mov" : (row.mime_type.split("/")[1] ?? "bin");
    const downloadName = options?.download ? safeDownloadName(row.original_name, ext) : undefined;
    return redirectTo(
      await presignDownload(row.storage_key, { downloadName, contentType: row.mime_type }),
      cacheControl,
    );
  }

  const data = await readUploadBytes(row);
  const requested = parseRange(request.headers.get("range"), data.length);
  const range = requested ? capRange(requested, MAX_MEDIA_SLICE_BYTES) : null;
  const headers = new Headers({
    "content-type": row.mime_type,
    "accept-ranges": "bytes",
    "cache-control": access === "public" ? "public, max-age=31536000, immutable" : "private, no-store",
    "x-content-type-options": "nosniff",
  });
  if (options?.download) {
    const ext = row.mime_type === "video/quicktime" ? "mov" : (row.mime_type.split("/")[1] ?? "bin");
    headers.set("content-disposition", `attachment; filename="${safeDownloadName(row.original_name, ext).replace(/"/g, "")}"`);
  }

  if (range) {
    const slice = data.subarray(range.start, range.end + 1);
    headers.set("content-range", `bytes ${range.start}-${range.end}/${data.length}`);
    headers.set("content-length", String(slice.length));
    return new Response(bytesBody(slice), { status: 206, headers });
  }

  headers.set("content-length", String(data.length));
  return new Response(bytesBody(data), { status: 200, headers });
}

export function detectedOrNull(bytes: Buffer) {
  return detectMedia(bytes);
}
