import { albumHasRoom } from "@/lib/album";
import { guestShareError, parseIsPrivate } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { MAX_GUEST_MESSAGE, MAX_GUEST_NAME, MAX_REQUEST_BYTES, MAX_TABLE_LABEL } from "@/lib/limits";
import { originalObjectKey, presignUpload, storageConfigured } from "@/lib/object-storage";
import { allowUpload, withDeviceCookie } from "@/lib/rate-limit";
import { createUploadSession, setUploadSessionStorage } from "@/lib/upload-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const allowed = await allowUpload(request);
  if (!allowed.ok) {
    return withDeviceCookie(
      json({ error: "Too many uploads from this device. Please wait a few minutes." }, 429),
      allowed.setCookie,
    );
  }

  let body: {
    guestName?: unknown;
    message?: unknown;
    originalName?: unknown;
    byteSize?: unknown;
    mimeType?: unknown;
    tableLabel?: unknown;
    isPrivate?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return withDeviceCookie(json({ error: "Could not start that upload." }, 400), allowed.setCookie);
  }

  const guestName = String(body.guestName ?? "").trim().slice(0, MAX_GUEST_NAME);
  const isPrivate = parseIsPrivate(body.isPrivate);
  const tableRaw = String(body.tableLabel ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);
  const messageRaw = String(body.message ?? "").trim();
  const message = messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE);
  const shareError = guestShareError({ guestName, message, isPrivate, hasMedia: true });
  if (shareError) return withDeviceCookie(json({ error: shareError }, 400), allowed.setCookie);

  const byteSize = Number(body.byteSize);
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return withDeviceCookie(json({ error: "That file is empty." }, 400), allowed.setCookie);
  }
  if (byteSize > MAX_REQUEST_BYTES) {
    return withDeviceCookie(json({ error: "That file is too large." }, 413), allowed.setCookie);
  }

  const roomError = await albumHasRoom(byteSize);
  if (roomError) return withDeviceCookie(json({ error: roomError }, 409), allowed.setCookie);

  const mimeType = String(body.mimeType ?? "application/octet-stream").slice(0, 80) || "application/octet-stream";
  const uploadId = await createUploadSession({
    guestName,
    message,
    originalName: String(body.originalName ?? "upload").slice(0, 180),
    expectedSize: byteSize,
    category: null,
    tableLabel,
    isPrivate,
    mimeType,
  });

  if (storageConfigured()) {
    const storageKey = originalObjectKey(uploadId, "bin");
    await setUploadSessionStorage(uploadId, storageKey, mimeType);
    const direct = await presignUpload(storageKey, mimeType);
    return withDeviceCookie(json({ uploadId, direct }), allowed.setCookie);
  }

  return withDeviceCookie(json({ uploadId }), allowed.setCookie);
}
