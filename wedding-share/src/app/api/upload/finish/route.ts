import { guestShareError } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { deleteObject } from "@/lib/object-storage";
import { persistGuestMedia, uploadJson } from "@/lib/save-upload";
import { deleteUploadSession, readUploadSession } from "@/lib/upload-session";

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
    finished = await readUploadSession(uploadId);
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

  try {
    const saved = await persistGuestMedia({
      guestName: finished.guestName,
      message: finished.message,
      originalName: finished.originalName,
      bytes: finished.bytes,
      storageKey: finished.storageKey,
      expectedSize: finished.expectedSize,
      category: null,
      tableLabel: finished.tableLabel,
      isPrivate: finished.isPrivate,
    });
    await deleteUploadSession(uploadId);
    if (finished.storageKey) await deleteObject(finished.storageKey);
    return json(uploadJson(saved));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not finish that upload.";
    const status = message.includes("too large") || message.includes("over the") ? 413 : message.includes("full") || message.includes("storage limit") ? 409 : 400;
    return json({ error: message }, status);
  }
}
