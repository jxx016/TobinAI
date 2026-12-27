import { albumHasRoom, insertUpload } from "@/lib/album";
import { guestShareError, parseIsPrivate } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { MAX_GUEST_MESSAGE, MAX_GUEST_NAME, MAX_REQUEST_BYTES, MAX_TABLE_LABEL } from "@/lib/limits";
import { detectMedia, maxBytesFor } from "@/lib/media";
import { allowUpload, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large for one upload." }, 413);
  }
  if (!allowUpload(clientKey(request))) {
    return json({ error: "Too many uploads from this device. Please wait a few minutes." }, 429);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Could not read that upload." }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return json({ error: "Choose a photo or video to share." }, 400);
  }
  if (file.size <= 0) {
    return json({ error: "That file is empty." }, 400);
  }
  if (file.size > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large." }, 413);
  }

  const guestName = String(form.get("guestName") ?? "").trim().slice(0, MAX_GUEST_NAME);
  const isPrivate = parseIsPrivate(form.get("isPrivate"));
  const tableRaw = String(form.get("tableLabel") ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);
  const messageRaw = String(form.get("message") ?? "").trim();
  const message = messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE);
  const shareError = guestShareError({ guestName, message, isPrivate, hasMedia: true });
  if (shareError) return json({ error: shareError }, 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large." }, 413);
  }

  const detected = detectMedia(bytes);
  if (!detected) {
    return json({ error: "Please share a photo or video (JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM)." }, 415);
  }
  if (bytes.length > maxBytesFor(detected.kind)) {
    const cap = detected.kind === "photo" ? "15 MB" : "80 MB";
    return json({ error: `That ${detected.kind} is over the ${cap} limit.` }, 413);
  }

  const roomError = await albumHasRoom(bytes.length);
  if (roomError) return json({ error: roomError }, 409);

  const originalName = (file.name || `upload.${detected.ext}`).slice(0, 180);
  const saved = await insertUpload({
    guestName,
    message,
    originalName,
    mime: detected.mime,
    kind: detected.kind,
    bytes,
    category: null,
    tableLabel,
    isPrivate,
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
      isPrivate: saved.is_private === true,
      url: saved.is_private ? null : `/api/media/${saved.id}`,
    },
  });
}
