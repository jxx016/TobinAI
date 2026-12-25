import { getSettings, isPublishedHost } from "@/lib/album";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSettings();
  if (!isPublishedHost()) {
    return json({ mode: "local", hostPath: `/host/${settings.host_token}` });
  }
  if (!settings.host_claimed) {
    return json({ mode: "claim" });
  }
  return json({ mode: "saved" });
}
