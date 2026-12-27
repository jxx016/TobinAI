import { ADMIN_COOKIE, cookieSecure } from "@/lib/admin-auth";
import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const response = json({ ok: true });
  response.headers.append(
    "set-cookie",
    `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${cookieSecure() ? "; Secure" : ""}`,
  );
  return response;
}
