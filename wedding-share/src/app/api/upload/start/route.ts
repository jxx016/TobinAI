import { albumHasRoom } from "@/lib/album";
import { guestShareError, parseIsPrivate } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { MAX_GUEST_MESSAGE, MAX_GUEST_NAME, MAX_REQUEST_BYTES, MAX_TABLE_LABEL } from "@/lib/limits";
import { allowUpload, clientKey } from "@/lib/rate-limit";
import { createUploadSession } from "@/lib/upload-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!allowUpload(clientKey(request))) {
    return json({ error: "Too many uploads from this device. Please wait a few minutes." }, 429);
  }

  let body: {
    guestName?: unknown;
    message?: unknown;
    originalName?: unknown;
    byteSize?: unknown;
    tableLabel?: unknown;
    isPrivate?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not start that upload." }, 400);
  }

  const guestName = String(body.guestName ?? "").trim().slice(0, MAX_GUEST_NAME);
  const isPrivate = parseIsPrivate(body.isPrivate);
  const tableRaw = String(body.tableLabel ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);
  const messageRaw = String(body.message ?? "").trim();
  const message = messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE);
  const shareError = guestShareError({ guestName, message, isPrivate, hasMedia: true });
  if (shareError) return json({ error: shareError }, 400);

  const byteSize = Number(body.byteSize);
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return json({ error: "That file is empty." }, 400);
  }
  if (byteSize > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large." }, 413);
  }

  const roomError = await albumHasRoom(byteSize);
  if (roomError) return json({ error: roomError }, 409);

  const uploadId = await createUploadSession({
    guestName,
    message,
    originalName: String(body.originalName ?? "upload").slice(0, 180),
    expectedSize: byteSize,
    category: null,
    tableLabel,
    isPrivate,
  });

  return json({ uploadId });
}
