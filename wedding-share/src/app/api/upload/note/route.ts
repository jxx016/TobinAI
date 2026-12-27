import { json } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return json({ error: "Please share a photo or video. You can add a message with that upload." }, 400);
}
