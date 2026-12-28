import { guestShareError, parseIsPrivate } from "@/lib/guest-share";
import { json } from "@/lib/http";
import { MAX_GUEST_MESSAGE, MAX_GUEST_NAME, MAX_REQUEST_BYTES, MAX_TABLE_LABEL } from "@/lib/limits";
import { allowUpload, withDeviceCookie } from "@/lib/rate-limit";
import { persistGuestMedia, uploadJson } from "@/lib/save-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_REQUEST_BYTES) {
    return json({ error: "That file is too large for one upload." }, 413);
  }
  const allowed = await allowUpload(request);
  if (!allowed.ok) {
    return withDeviceCookie(
      json({ error: "Too many uploads from this device. Please wait a few minutes." }, 429),
      allowed.setCookie,
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return withDeviceCookie(json({ error: "Could not read that upload." }, 400), allowed.setCookie);
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return withDeviceCookie(json({ error: "Choose a photo or video to share." }, 400), allowed.setCookie);
  }
  if (file.size <= 0) {
    return withDeviceCookie(json({ error: "That file is empty." }, 400), allowed.setCookie);
  }
  if (file.size > MAX_REQUEST_BYTES) {
    return withDeviceCookie(json({ error: "That file is too large." }, 413), allowed.setCookie);
  }

  const guestName = String(form.get("guestName") ?? "").trim().slice(0, MAX_GUEST_NAME);
  const isPrivate = parseIsPrivate(form.get("isPrivate"));
  const tableRaw = String(form.get("tableLabel") ?? "").trim();
  const tableLabel = tableRaw === "" ? null : tableRaw.slice(0, MAX_TABLE_LABEL);
  const messageRaw = String(form.get("message") ?? "").trim();
  const message = messageRaw === "" ? null : messageRaw.slice(0, MAX_GUEST_MESSAGE);
  const shareError = guestShareError({ guestName, message, isPrivate, hasMedia: true });
  if (shareError) return withDeviceCookie(json({ error: shareError }, 400), allowed.setCookie);

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length > MAX_REQUEST_BYTES) {
    return withDeviceCookie(json({ error: "That file is too large." }, 413), allowed.setCookie);
  }

  try {
    const saved = await persistGuestMedia({
      guestName,
      message,
      originalName: (file.name || "upload").slice(0, 180),
      bytes,
      category: null,
      tableLabel,
      isPrivate,
    });
    return withDeviceCookie(json(uploadJson(saved)), allowed.setCookie);
  } catch (error) {
    const messageText = error instanceof Error ? error.message : "Could not save that upload.";
    const status = messageText.includes("photo or video")
      ? 415
      : messageText.includes("over the") || messageText.includes("too large")
        ? 413
        : messageText.includes("full") || messageText.includes("storage limit")
          ? 409
          : 400;
    return withDeviceCookie(json({ error: messageText }, status), allowed.setCookie);
  }
}
