import { ADMIN_COOKIE, adminConfigured, cookieSecure, createSessionCookie, credentialsMatch } from "@/lib/admin-auth";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!adminConfigured()) {
    return json({ error: "Admin login is not configured." }, 503);
  }

  let body: { username?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: "Could not read those login details." }, 400);
  }

  const username = String(body.username ?? "");
  const password = String(body.password ?? "");
  if (!credentialsMatch(username, password)) {
    return json({ error: "Those login details are not right." }, 401);
  }

  const response = json({ ok: true });
  response.headers.append(
    "set-cookie",
    `${ADMIN_COOKIE}=${createSessionCookie(username)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${12 * 60 * 60}${
      cookieSecure() ? "; Secure" : ""
    }`,
  );
  return response;
}
