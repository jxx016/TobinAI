import { randomUUID } from "node:crypto";
import { sql } from "./db";
import {
  GUEST_DEVICE_COOKIE,
  UPLOAD_WINDOW_MS,
  UPLOADS_PER_DEVICE_WINDOW,
  UPLOADS_PER_IP_WINDOW,
} from "./limits";

function cookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || request.headers.get("x-real-ip") || "local";
}

export function guestDevice(request: Request): { id: string; setCookie?: string } {
  const existing = cookieValue(request, GUEST_DEVICE_COOKIE)?.trim() ?? "";
  if (/^[0-9a-f-]{36}$/i.test(existing)) return { id: existing };
  const id = randomUUID();
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return {
    id,
    setCookie: `${GUEST_DEVICE_COOKIE}=${id}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly${secure}`,
  };
}

async function hitCount(bucket: string): Promise<number> {
  const rows = await sql<{ n: string }>(
    `select count(*)::text as n
     from upload_rate_events
     where bucket = $1
       and created_at > now() - ($2::int * interval '1 millisecond')`,
    [bucket, UPLOAD_WINDOW_MS],
  );
  return Number(rows[0]?.n ?? 0);
}

export async function allowUpload(request: Request): Promise<{ ok: boolean; setCookie?: string }> {
  await sql("delete from upload_rate_events where created_at < now() - interval '30 minutes'");
  const device = guestDevice(request);
  const ip = clientIp(request);
  const deviceBucket = `device:${device.id}`;
  const ipBucket = `ip:${ip}`;
  const [deviceHits, ipHits] = await Promise.all([hitCount(deviceBucket), hitCount(ipBucket)]);
  if (deviceHits >= UPLOADS_PER_DEVICE_WINDOW || ipHits >= UPLOADS_PER_IP_WINDOW) {
    return { ok: false, setCookie: device.setCookie };
  }
  await sql("insert into upload_rate_events (bucket) values ($1), ($2)", [deviceBucket, ipBucket]);
  return { ok: true, setCookie: device.setCookie };
}

export function withDeviceCookie(response: Response, setCookie?: string): Response {
  if (setCookie) response.headers.append("set-cookie", setCookie);
  return response;
}
