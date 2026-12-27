import { adminUpload, updateUploadAdmin } from "@/lib/album";
import { rejectUnlessAdmin } from "@/lib/admin-guard";
import { isPhotoCategory, isUploadStatus } from "@/lib/categories";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { MAX_AI_VERDICT } from "@/lib/limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  if (!UUID.test(id)) return json({ error: "Upload not found." }, 404);

  let body: { category?: unknown; status?: unknown; aiScore?: unknown; aiVerdict?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not save those changes." }, 400);
  }

  const patch: {
    category?: ReturnType<typeof asCategory>;
    status?: "pending" | "shortlisted" | "hidden";
    aiScore?: number | null;
    aiVerdict?: string | null;
  } = {};

  if (body.category !== undefined) {
    const category = asCategory(body.category);
    if (category === undefined) return json({ error: "Choose a valid category." }, 400);
    patch.category = category;
  }
  if (body.status !== undefined) {
    const status = String(body.status ?? "");
    if (!isUploadStatus(status)) return json({ error: "Choose a valid status." }, 400);
    patch.status = status;
  }
  if (body.aiScore !== undefined) {
    if (body.aiScore === null || body.aiScore === "") patch.aiScore = null;
    else {
      const score = Number(body.aiScore);
      if (!Number.isFinite(score)) return json({ error: "Enter a numeric AI score." }, 400);
      patch.aiScore = score;
    }
  }
  if (body.aiVerdict !== undefined) {
    const verdict = String(body.aiVerdict ?? "").trim();
    patch.aiVerdict = verdict === "" ? null : verdict.slice(0, MAX_AI_VERDICT);
  }

  try {
    const saved = await updateUploadAdmin(id, patch);
    return json({ upload: adminUpload(saved) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save those changes.";
    return json({ error: message }, message === "Upload not found." ? 404 : 400);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const { id } = await context.params;
  if (!UUID.test(id)) return json({ error: "Upload not found." }, 404);
  const deleted = await sql<{ id: string }>("delete from uploads where id = $1 returning id", [id]);
  if (!deleted[0]) return json({ error: "Upload not found." }, 404);
  return json({ ok: true });
}

function asCategory(value: unknown) {
  if (value === null || value === "") return null;
  const category = String(value);
  return isPhotoCategory(category) ? category : undefined;
}
