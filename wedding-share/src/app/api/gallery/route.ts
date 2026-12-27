import { listUploads, publicUpload } from "@/lib/album";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const uploads = await listUploads();
  return json({
    uploads: uploads.map(publicUpload),
  });
}
