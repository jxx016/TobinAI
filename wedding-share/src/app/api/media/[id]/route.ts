import { sql } from "@/lib/db";
import { bytesBody, capRange, parseRange } from "@/lib/http";
import { MAX_MEDIA_SLICE_BYTES } from "@/lib/limits";
import { asBuffer } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });

  const rows = await sql<{ mime_type: string; byte_size: number; data: unknown; status: string; is_private: boolean; kind: string }>(
    "select mime_type, byte_size, data, status, is_private, kind from uploads where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row || row.status === "hidden" || row.is_private === true || row.kind === "note") {
    return new Response("Not found", { status: 404 });
  }

  const data = asBuffer(row.data);
  const requested = parseRange(request.headers.get("range"), data.length);
  const range = requested ? capRange(requested, MAX_MEDIA_SLICE_BYTES) : null;
  const headers = new Headers({
    "content-type": row.mime_type,
    "accept-ranges": "bytes",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  });

  if (range) {
    const slice = data.subarray(range.start, range.end + 1);
    headers.set("content-range", `bytes ${range.start}-${range.end}/${data.length}`);
    headers.set("content-length", String(slice.length));
    return new Response(bytesBody(slice), { status: 206, headers });
  }

  headers.set("content-length", String(data.length));
  return new Response(bytesBody(data), { status: 200, headers });
}
