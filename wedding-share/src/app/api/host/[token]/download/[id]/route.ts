import { requireHost } from "@/lib/album";
import { sql } from "@/lib/db";
import { bytesBody } from "@/lib/http";
import { asBuffer, safeDownloadName } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await context.params;
  const settings = await requireHost(token);
  if (!settings) return new Response("Not found", { status: 404 });
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });

  const rows = await sql<{ mime_type: string; original_name: string; data: unknown }>(
    "select mime_type, original_name, data from uploads where id = $1",
    [id],
  );
  const row = rows[0];
  if (!row) return new Response("Not found", { status: 404 });

  const data = asBuffer(row.data);
  const ext = row.mime_type.split("/")[1] ?? "bin";
  const filename = safeDownloadName(row.original_name, ext === "quicktime" ? "mov" : ext);
  return new Response(bytesBody(data), {
    headers: {
      "content-type": row.mime_type,
      "content-length": String(data.length),
      "content-disposition": `attachment; filename="${filename.replace(/"/g, "")}"`,
      "cache-control": "private, no-store",
    },
  });
}
