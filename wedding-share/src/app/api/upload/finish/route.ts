import { albumHasRoom, insertUpload } from "@/lib/album";
import { guestShareError } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { detectMedia, maxBytesFor } from "@/lib/media";
import { finishUploadSession } from "@/lib/upload-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: { uploadId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not finish that upload." }, 400);
  }

  const uploadId = String(body.uploadId ?? "");
  if (!UUID.test(uploadId)) return json({ error: "That upload was not found." }, 404);

  let finished;
  try {
    finished = await finishUploadSession(uploadId);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not finish that upload." }, 400);
  }

  const shareError = guestShareError({
    guestName: finished.guestName,
    message: finished.message,
    isPrivate: finished.isPrivate,
    hasMedia: true,
  });
  if (shareError) return json({ error: shareError }, 400);

  const detected = detectMedia(finished.bytes);
  if (!detected) {
    return json({ error: "Please share a photo or video (JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM)." }, 415);
  }
  if (finished.bytes.length > maxBytesFor(detected.kind)) {
    const cap = detected.kind === "photo" ? "15 MB" : "80 MB";
    return json({ error: `That ${detected.kind} is over the ${cap} limit.` }, 413);
  }

  const roomError = await albumHasRoom(finished.bytes.length);
  if (roomError) return json({ error: roomError }, 409);

  const saved = await insertUpload({
    guestName: finished.guestName,
    message: finished.message,
    originalName: finished.originalName || `upload.${detected.ext}`,
    mime: detected.mime,
    kind: detected.kind,
    bytes: finished.bytes,
    category: null,
    tableLabel: finished.tableLabel,
    isPrivate: finished.isPrivate,
  });

  return json({
    upload: {
      id: saved.id,
      guestName: saved.guest_name,
      message: saved.message,
      originalName: saved.original_name,
      mimeType: saved.mime_type,
      kind: saved.kind,
      byteSize: saved.byte_size,
      createdAt: saved.created_at,
      category: saved.category,
      tableLabel: saved.table_label,
      isPrivate: saved.is_private === true,
      url: saved.is_private || saved.kind === "note" ? null : `/api/media/${saved.id}`,
    },
  });
}
