import { adminUpload, getAgentLog, listUploads } from "@/lib/album";
import { rejectUnlessAdmin } from "@/lib/admin-guard";
import { PHOTO_CATEGORIES, isPhotoCategory } from "@/lib/categories";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const requested = new URL(request.url).searchParams.get("category") ?? PHOTO_CATEGORIES[0].id;
  const category = isPhotoCategory(requested) ? requested : PHOTO_CATEGORIES[0].id;
  const uploads = await listUploads();
  const contest = uploads.filter((item) => item.kind !== "note" && item.status !== "hidden" && !item.is_private);
  const finalists = contest.filter((item) => item.status === "shortlisted").slice(0, 3);

  return json({
    category,
    submissionCount: contest.length,
    thumbnails: contest.map(adminUpload),
    finalists: finalists.map(adminUpload),
    agentLog: await getAgentLog(category),
  });
}
