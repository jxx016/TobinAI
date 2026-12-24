import { getSettings, publicSettings } from "@/lib/album";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getSettings();
  return json(publicSettings(settings));
}
