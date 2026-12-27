import { adminUpload, getAgentLog, listUploads } from "@/lib/album";
import { rejectUnlessAdmin } from "@/lib/admin-guard";
import { isPhotoCategory, isUploadStatus } from "@/lib/categories";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const url = new URL(request.url);
  const category = url.searchParams.get("category") ?? "all";
  const status = url.searchParams.get("status") ?? "all";
  const visibility = url.searchParams.get("visibility") ?? "all";
  if (category !== "all" && !isPhotoCategory(category)) {
    return json({ error: "Choose a valid category." }, 400);
  }
  if (status !== "all" && !isUploadStatus(status)) {
    return json({ error: "Choose a valid status." }, 400);
  }
  if (visibility !== "all" && visibility !== "public" && visibility !== "private") {
    return json({ error: "Choose a valid visibility." }, 400);
  }

  const uploads = (await listUploads({ includeHidden: true, includePrivate: true })).filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    if (status !== "all" && item.status !== status) return false;
    if (visibility === "public" && item.is_private) return false;
    if (visibility === "private" && !item.is_private) return false;
    return true;
  });

  const logs =
    category !== "all" && isPhotoCategory(category)
      ? { [category]: await getAgentLog(category) }
      : {
          happiest_table: await getAgentLog("happiest_table"),
          funniest_candid: await getAgentLog("funniest_candid"),
          best_dressed: await getAgentLog("best_dressed"),
        };

  return json({ uploads: uploads.map(adminUpload), agentLogs: logs });
}
