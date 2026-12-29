import { adminUpload, listUploads } from "@/lib/album";
import { rejectUnlessAdmin } from "@/lib/admin-guard";
import { json } from "@/lib/http";
import { isRaffleEligible, pickRaffleWinner } from "@/lib/raffle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const denied = await rejectUnlessAdmin();
  if (denied) return denied;

  const eligible = (await listUploads({ includeHidden: true, includePrivate: true })).filter(isRaffleEligible);
  if (eligible.length === 0) {
    return json({ error: "No public contest uploads are eligible for the raffle." }, 409);
  }

  const winner = pickRaffleWinner(eligible);
  return json({
    eligibleCount: eligible.length,
    entries: eligible.map(adminUpload),
    winner: adminUpload(winner),
  });
}
