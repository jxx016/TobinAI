import { listUploads, publicSettings, requireHost } from "@/lib/album";
import { sql } from "@/lib/db";
import { json } from "@/lib/http";
import { MAX_COUPLE_NAMES, MAX_WELCOME } from "@/lib/limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const settings = await requireHost(token);
  if (!settings) return json({ error: "Host link is invalid." }, 404);

  const uploads = await listUploads({ includeHidden: true, includePrivate: true });
  return json({
    settings: publicSettings(settings),
    hostPath: `/host/${settings.host_token}`,
    uploads: uploads.map((item) => ({
      id: item.id,
      guestName: item.guest_name,
      message: item.message,
      originalName: item.original_name,
      mimeType: item.mime_type,
      kind: item.kind,
      byteSize: item.byte_size,
      createdAt: item.created_at,
      isPrivate: item.is_private === true,
      url: item.kind === "note" ? null : `/api/host/${settings.host_token}/download/${item.id}`,
      downloadUrl: item.kind === "note" ? null : `/api/host/${settings.host_token}/download/${item.id}`,
    })),
  });
}

export async function PATCH(request: Request, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const settings = await requireHost(token);
  if (!settings) return json({ error: "Host link is invalid." }, 404);

  let body: { coupleNames?: unknown; welcomeLine?: unknown; guestBaseUrl?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not read those settings." }, 400);
  }

  const coupleNames = String(body.coupleNames ?? settings.couple_names).trim().slice(0, MAX_COUPLE_NAMES);
  const welcomeLine = String(body.welcomeLine ?? settings.welcome_line).trim().slice(0, MAX_WELCOME);
  if (!coupleNames) return json({ error: "Couple names cannot be empty." }, 400);
  if (!welcomeLine) return json({ error: "Welcome line cannot be empty." }, 400);

  let guestBaseUrl = settings.guest_base_url;
  if (body.guestBaseUrl !== undefined) {
    const raw = String(body.guestBaseUrl ?? "").trim();
    if (raw === "") {
      guestBaseUrl = null;
    } else {
      try {
        const parsed = new URL(raw);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return json({ error: "Guest page URL must start with http or https." }, 400);
        }
        guestBaseUrl = parsed.origin;
      } catch {
        return json({ error: "Enter a full guest page URL, such as https://example.com." }, 400);
      }
    }
  }

  await sql(
    `update album_settings
     set couple_names = $1, welcome_line = $2, guest_base_url = $3, updated_at = now()
     where id = 1`,
    [coupleNames, welcomeLine, guestBaseUrl],
  );

  return json({
    settings: {
      coupleNames,
      welcomeLine,
      guestBaseUrl,
    },
  });
}
