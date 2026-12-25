import { getSettings, isPublishedHost } from "@/lib/album";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const settings = await getSettings();
  if (isPublishedHost() && settings.host_claimed) {
    return json({ error: "The host link was already saved. Open the private link you kept." }, 409);
  }
  await sql("update album_settings set host_claimed = true, updated_at = now() where id = 1");
  return json({ hostPath: `/host/${settings.host_token}` });
}
