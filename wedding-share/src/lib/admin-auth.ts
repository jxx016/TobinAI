import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_COOKIE = "wedding_admin";
const SESSION_HOURS = 12;

type SessionPayload = {
  u: string;
  exp: number;
};

function envValue(name: "ADMIN_USERNAME" | "ADMIN_PASSWORD" | "SESSION_SECRET"): string {
  return process.env[name]?.trim() ?? "";
}

export function adminConfigured(): boolean {
  return envValue("ADMIN_USERNAME") !== "" && envValue("ADMIN_PASSWORD") !== "" && envValue("SESSION_SECRET") !== "";
}

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export function credentialsMatch(username: string, password: string): boolean {
  if (!adminConfigured()) return false;
  const userOk = timingSafeEqual(digest(username), digest(envValue("ADMIN_USERNAME")));
  const passOk = timingSafeEqual(digest(password), digest(envValue("ADMIN_PASSWORD")));
  return userOk && passOk;
}

function sign(payload: string): string {
  return createHmac("sha256", envValue("SESSION_SECRET")).update(payload).digest("base64url");
}

export function createSessionCookie(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({ u: username, exp: Date.now() + SESSION_HOURS * 60 * 60 * 1000 } satisfies SessionPayload),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readSessionCookie(value: string | undefined): SessionPayload | null {
  if (!value || !adminConfigured()) return null;
  const cut = value.lastIndexOf(".");
  if (cut <= 0) return null;
  const payload = value.slice(0, cut);
  const signature = value.slice(cut + 1);
  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as SessionPayload;
    if (!parsed?.u || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
    if (!timingSafeEqual(digest(parsed.u), digest(envValue("ADMIN_USERNAME")))) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function isAdminRequest(): Promise<boolean> {
  const jar = await cookies();
  return readSessionCookie(jar.get(ADMIN_COOKIE)?.value) !== null;
}

export function cookieSecure(): boolean {
  return process.env.NODE_ENV === "production" || (process.env.NETLIFY?.trim() ?? "") !== "";
}
