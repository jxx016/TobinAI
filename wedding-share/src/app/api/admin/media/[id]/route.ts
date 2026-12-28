import { isAdminRequest } from "@/lib/admin-auth";
import { serveMedia } from "@/lib/media-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminRequest())) return new Response("Not found", { status: 404 });

  const { id } = await context.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  return serveMedia(request, id, "private");
}
