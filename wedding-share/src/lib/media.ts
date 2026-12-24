import { MAX_PHOTO_BYTES, MAX_VIDEO_BYTES } from "./limits";

export type DetectedMedia = {
  mime: string;
  kind: "photo" | "video";
  ext: string;
};

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

export function detectMedia(bytes: Uint8Array): DetectedMedia | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return { mime: "image/jpeg", kind: "photo", ext: "jpg" };
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mime: "image/png", kind: "photo", ext: "png" };
  }
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38])) {
    return { mime: "image/gif", kind: "photo", ext: "gif" };
  }
  if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    return { mime: "image/webp", kind: "photo", ext: "webp" };
  }
  if (startsWith(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { mime: "video/webm", kind: "video", ext: "webm" };
  }

  const brand = bytes.length >= 12 ? ascii(bytes, 4, 4) : "";
  if (brand === "ftyp") {
    const major = ascii(bytes, 8, 4).toLowerCase();
    if (["heic", "heif", "mif1", "msf1", "heix"].includes(major)) {
      return { mime: "image/heic", kind: "photo", ext: "heic" };
    }
    if (major.startsWith("qt") || major === "qt  ") {
      return { mime: "video/quicktime", kind: "video", ext: "mov" };
    }
    return { mime: "video/mp4", kind: "video", ext: "mp4" };
  }

  return null;
}

export function maxBytesFor(kind: "photo" | "video"): number {
  return kind === "photo" ? MAX_PHOTO_BYTES : MAX_VIDEO_BYTES;
}

export function asBuffer(data: unknown): Buffer {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (typeof data === "string") {
    if (data.startsWith("\\x")) return Buffer.from(data.slice(2), "hex");
    return Buffer.from(data, "base64");
  }
  throw new Error("Unsupported media payload");
}

export function safeDownloadName(original: string, ext: string): string {
  const base = original.replace(/[/\\?%*:|"<>]/g, "_").replace(/\s+/g, " ").trim() || "upload";
  const clipped = base.slice(0, 80);
  return clipped.toLowerCase().endsWith(`.${ext}`) ? clipped : `${clipped}.${ext}`;
}
