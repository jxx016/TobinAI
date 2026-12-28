import JSZip from "jszip";
import { requireHost } from "@/lib/album";
import { sql } from "@/lib/db";
import { bytesBody } from "@/lib/http";
import { getMediaRow, readUploadBytes } from "@/lib/media-store";
import { safeDownloadName } from "@/lib/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const settings = await requireHost(token);
  if (!settings) return new Response("Not found", { status: 404 });

  const rows = await sql<{ id: string; original_name: string; mime_type: string }>(
    "select id, original_name, mime_type from uploads order by created_at asc",
  );

  const zip = new JSZip();
  const used = new Set<string>();
  for (const row of rows) {
    const media = await getMediaRow(row.id);
    if (!media || media.kind === "note") continue;
    const ext = row.mime_type === "video/quicktime" ? "mov" : (row.mime_type.split("/")[1] ?? "bin");
    let name = safeDownloadName(row.original_name, ext);
    if (used.has(name)) name = `${row.id.slice(0, 8)}-${name}`;
    used.add(name);
    zip.file(name, await readUploadBytes(media));
  }

  const packed = await zip.generateAsync({ type: "uint8array", compression: "STORE" });
  return new Response(bytesBody(packed), {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="wedding-album.zip"',
      "cache-control": "private, no-store",
    },
  });
}
