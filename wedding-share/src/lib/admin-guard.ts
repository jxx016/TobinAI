import { isAdminRequest } from "./admin-auth";
import { json } from "./http";

export async function rejectUnlessAdmin(): Promise<Response | null> {
  if (await isAdminRequest()) return null;
  return json({ error: "Please sign in." }, 401);
}
