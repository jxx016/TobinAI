import { albumHasRoom } from "@/lib/album";
import { isPhotoCategory } from "@/lib/categories";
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
    category?: unknown;
    tableLabel?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not start that upload." }, 400);
  }

  const guestName = String(body.guestName ?? "").trim().slice(0, MAX_GUEST_NAME);
  if (!guestName) return json({ error: "Please enter your name before sharing." }, 400);

  const category = String(body.category ?? "").trim();
  if (!isPhotoCategory(category)) return json({ error: "Please pick a photo category." }, 400);
  const tableRaw = String(body.tableLabel ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);

  const byteSize = Number(body.byteSize);
  if (!Number.isFinite(byteSize) || byteSize <= 0) {
    return json({ error: "That file is empty." }, 400);
  }
  if (byteSize > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large." }, 413);
  }

  const roomError = await albumHasRoom(byteSize);
  if (roomError) return json({ error: roomError }, 409);

  const messageRaw = String(body.message ?? "").trim();
  const uploadId = await createUploadSession({
    guestName,
    message: messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE),
    originalName: String(body.originalName ?? "upload").slice(0, 180),
    expectedSize: byteSize,
    category,
    tableLabel,
  });

  return json({ uploadId });
}
