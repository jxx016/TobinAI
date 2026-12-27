import { getAgentLog, saveAgentLog } from "@/lib/album";
import { rejectUnlessAdmin } from "@/lib/admin-guard";
import { isPhotoCategory } from "@/lib/categories";
import { json } from "@/lib/http";
import { MAX_AGENT_LOG } from "@/lib/limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;
  const category = new URL(request.url).searchParams.get("category") ?? "";
  if (!isPhotoCategory(category)) return json({ error: "Choose a valid category." }, 400);
  return json({ category, agentLog: await getAgentLog(category) });
}

export async function PUT(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  let body: { category?: unknown; agentLog?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not save that judging log." }, 400);
  }
  const category = String(body.category ?? "");
  if (!isPhotoCategory(category)) return json({ error: "Choose a valid category." }, 400);
  const agentLog = String(body.agentLog ?? "").slice(0, MAX_AGENT_LOG);
  await saveAgentLog(category, agentLog);
  return json({ category, agentLog });
}
