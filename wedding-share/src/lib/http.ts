export function bytesBody(data: Uint8Array): Blob {
  const copy = new Uint8Array(data.byteLength);
  copy.set(data);
  return new Blob([copy]);
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export function parseRange(header: string | null, size: number): { start: number; end: number } | null {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  const start = match[1] === "" ? size - Number(match[2]) : Number(match[1]);
  const end = match[2] === "" || match[1] === "" ? size - 1 : Number(match[2]);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end >= size || start > end) {
    return null;
  }
  return { start, end };
}

export function capRange(
  range: { start: number; end: number },
  maxBytes: number,
): { start: number; end: number } {
  if (range.end - range.start + 1 <= maxBytes) return range;
  return { start: range.start, end: range.start + maxBytes - 1 };
}
