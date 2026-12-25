import { json } from "@/lib/http";
import { MAX_CHUNK_BYTES } from "@/lib/limits";
import { appendUploadChunk } from "@/lib/upload-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id") ?? "";
  const offset = Number(url.searchParams.get("offset") ?? "");
  if (!UUID.test(id) || !Number.isInteger(offset) || offset < 0) {
    return json({ error: "Could not save that upload piece." }, 400);
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > MAX_CHUNK_BYTES) {
    return json({ error: "That upload piece is too large." }, 413);
  }

  const chunk = Buffer.from(await request.arrayBuffer());
  try {
    const session = await appendUploadChunk(id, offset, chunk);
    return json({ receivedSize: session.received_size, expectedSize: session.expected_size });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not save that upload piece." }, 400);
  }
}
