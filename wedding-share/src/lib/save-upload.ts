import { randomUUID } from "node:crypto";
import { albumHasRoom, insertUpload, type UploadMeta } from "./album";
import { detectMedia, maxBytesFor } from "./media";
import { getObjectBytes, headObject, storageConfigured } from "./object-storage";
import { storePreparedMedia } from "./media-store";
import type { PhotoCategory } from "./categories";

export async function persistGuestMedia(input: {
  guestName: string;
  message: string | null;
  originalName: string;
  bytes?: Buffer | null;
  storageKey?: string | null;
  expectedSize?: number;
  category: PhotoCategory | null;
  tableLabel: string | null;
  isPrivate: boolean;
}): Promise<UploadMeta> {
  let bytes = input.bytes ?? null;
  if (!bytes && input.storageKey) {
    if (!storageConfigured()) throw new Error("Photo storage is not available.");
    const head = await headObject(input.storageKey);
    if (!head || head.size <= 0) throw new Error("That upload is incomplete.");
    if (input.expectedSize && head.size !== input.expectedSize) {
      throw new Error("That upload is incomplete.");
    }
    bytes = await getObjectBytes(input.storageKey);
  }
  if (!bytes || bytes.length === 0) throw new Error("That file is empty.");

  const detected = detectMedia(bytes);
  if (!detected) {
    throw new Error("Please share a photo or video (JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM).");
  }
  if (bytes.length > maxBytesFor(detected.kind)) {
    const cap = detected.kind === "photo" ? "25 MB" : "100 MB";
    throw new Error(`That ${detected.kind} is over the ${cap} limit.`);
  }

  const roomError = await albumHasRoom(bytes.length);
  if (roomError) throw new Error(roomError);

  const id = randomUUID();
  const stored = await storePreparedMedia({
    id,
    bytes,
    mime: detected.mime,
    kind: detected.kind,
    ext: detected.ext,
  });

  const storedRoomError = await albumHasRoom(stored.bytes.length);
  if (storedRoomError) throw new Error(storedRoomError);

  return insertUpload({
    id,
    guestName: input.guestName,
    message: input.message,
    originalName: input.originalName || `upload.${stored.ext}`,
    mime: stored.mime,
    kind: detected.kind,
    bytes: stored.storageKey ? null : stored.bytes,
    byteSize: stored.bytes.length,
    storageKey: stored.storageKey,
    thumbKey: stored.thumbKey,
    category: input.category,
    tableLabel: input.tableLabel,
    isPrivate: input.isPrivate,
  });
}

export function uploadJson(saved: UploadMeta) {
  return {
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
      thumbUrl:
        saved.is_private || saved.kind === "note"
          ? null
          : saved.kind === "photo"
            ? `/api/media/${saved.id}?thumb=1`
            : `/api/media/${saved.id}`,
    },
  };
}
