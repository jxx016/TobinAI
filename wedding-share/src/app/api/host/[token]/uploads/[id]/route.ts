import { requireHost } from "@/lib/album";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await context.params;
  const settings = await requireHost(token);
  if (!settings) return json({ error: "Host link is invalid." }, 404);
  if (!UUID.test(id)) return json({ error: "Upload not found." }, 404);

  const deleted = await sql<{ id: string }>("delete from uploads where id = $1 returning id", [id]);
  if (!deleted[0]) return json({ error: "Upload not found." }, 404);
  return json({ ok: true });
}
