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
  const uploads = await listUploads({ includeHidden: true });
  const inCategory = uploads.filter((item) => item.category === category && item.status !== "hidden");
  const finalists = inCategory.filter((item) => item.status === "shortlisted").slice(0, 3);

  return json({
    category,
    submissionCount: inCategory.length,
    thumbnails: inCategory.map(adminUpload),
    finalists: finalists.map(adminUpload),
    agentLog: await getAgentLog(category),
  });
}
