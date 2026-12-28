import sharp from "sharp";
import { PHOTO_JPEG_QUALITY, PHOTO_MAX_EDGE, THUMB_JPEG_QUALITY, THUMB_MAX_EDGE } from "./limits";

export async function compressPhoto(bytes: Buffer): Promise<{ bytes: Buffer; mime: string; ext: string } | null> {
  try {
    const image = sharp(bytes, { failOn: "none", animated: false }).rotate();
    const meta = await image.metadata();
    if (!meta.width || !meta.height) return null;
    const compressed = await image
      .resize({
        width: PHOTO_MAX_EDGE,
        height: PHOTO_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: PHOTO_JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
    if (compressed.length === 0) return null;
    return { bytes: compressed, mime: "image/jpeg", ext: "jpg" };
  } catch {
    return null;
  }
}

export async function makeThumbnail(bytes: Buffer): Promise<Buffer | null> {
  try {
    return await sharp(bytes, { failOn: "none", animated: false })
      .rotate()
      .resize({
        width: THUMB_MAX_EDGE,
        height: THUMB_MAX_EDGE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: THUMB_JPEG_QUALITY, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}
