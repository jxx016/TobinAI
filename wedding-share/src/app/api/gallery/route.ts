import { listUploads } from "@/lib/album";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const uploads = await listUploads();
  return json({
    uploads: uploads.map((item) => ({
      id: item.id,
      guestName: item.guest_name,
      message: item.message,
      originalName: item.original_name,
      mimeType: item.mime_type,
      kind: item.kind,
      byteSize: item.byte_size,
      createdAt: item.created_at,
      url: `/api/media/${item.id}`,
    })),
  });
}
