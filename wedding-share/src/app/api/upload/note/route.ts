import { albumHasRoom, insertUpload } from "@/lib/album";
import { guestShareError, parseIsPrivate } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { MAX_GUEST_MESSAGE, MAX_GUEST_NAME, MAX_TABLE_LABEL } from "@/lib/limits";
import { allowUpload, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!allowUpload(clientKey(request))) {
    return json({ error: "Too many uploads from this device. Please wait a few minutes." }, 429);
  }

  let body: {
    guestName?: unknown;
    message?: unknown;
    tableLabel?: unknown;
    isPrivate?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not save that note." }, 400);
  }

  const guestName = String(body.guestName ?? "").trim().slice(0, MAX_GUEST_NAME);
  const isPrivate = parseIsPrivate(body.isPrivate);
  const tableRaw = String(body.tableLabel ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);
  const messageRaw = String(body.message ?? "").trim();
  const message = messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE);

  if (!isPrivate) {
    return json({ error: "Public contest entries need a photo or video." }, 400);
  }

  const shareError = guestShareError({ guestName, message, isPrivate: true, hasMedia: false });
  if (shareError) return json({ error: shareError }, 400);

  const roomError = await albumHasRoom(0);
  if (roomError) return json({ error: roomError }, 409);

  const saved = await insertUpload({
    guestName,
    message,
    originalName: "private-note",
    mime: "text/plain",
    kind: "note",
    bytes: Buffer.alloc(0),
    category: null,
    tableLabel,
    isPrivate: true,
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
      isPrivate: true,
      url: null,
    },
  });
}
