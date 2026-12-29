"use client";

import { useEffect, useRef, useState } from "react";

export type RaffleEntry = {
  id: string;
  guestName: string | null;
  message: string | null;
  originalName: string;
  kind: "photo" | "video" | "note";
  url: string | null;
  thumbUrl?: string | null;
};

type DrawResponse = {
  eligibleCount?: number;
  entries?: RaffleEntry[];
  winner?: RaffleEntry;
  error?: string;
};

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

function frameDelay(step: number, total: number): number {
  const t = total <= 1 ? 1 : step / (total - 1);
  return Math.round(70 + t * t * 520);
}

export function AdminRaffle() {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [current, setCurrent] = useState<RaffleEntry | null>(null);
  const [winner, setWinner] = useState<RaffleEntry | null>(null);
  const [eligibleCount, setEligibleCount] = useState(0);
  const [error, setError] = useState("");
  const runId = useRef(0);

  useEffect(() => {
    return () => {
      runId.current += 1;
    };
  }, []);

  async function drawWinner() {
    const thisRun = ++runId.current;
    setBusy(true);
    setError("");
    setWinner(null);
    setOpen(true);
    setSpinning(true);

    try {
      const response = await fetch("/api/admin/raffle", { method: "POST", cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/admin/login");
        return;
      }
      const data = (await response.json()) as DrawResponse;
      if (!response.ok || !data.winner || !data.entries?.length) {
        setSpinning(false);
        setError(data.error || "Could not draw a winner.");
        return;
      }

      const entries = data.entries;
      const picked = data.winner;
      setEligibleCount(data.eligibleCount ?? entries.length);

      if (prefersReducedMotion() || entries.length === 1) {
        setCurrent(picked);
        setWinner(picked);
        setSpinning(false);
        return;
      }

      const frames = Math.min(26, Math.max(16, entries.length + 8));
      for (let step = 0; step < frames; step += 1) {
        if (runId.current !== thisRun) return;
        const show = step === frames - 1 ? picked : entries[Math.floor(Math.random() * entries.length)]!;
        setCurrent(show);
        await wait(frameDelay(step, frames));
      }

      if (runId.current !== thisRun) return;
      setCurrent(picked);
      setWinner(picked);
      setSpinning(false);
    } catch {
      if (runId.current !== thisRun) return;
      setSpinning(false);
      setError("Could not draw a winner.");
    } finally {
      if (runId.current === thisRun) setBusy(false);
    }
  }

  function close() {
    runId.current += 1;
    setBusy(false);
    setOpen(false);
    setSpinning(false);
  }

  const shown = winner ?? current;

  return (
    <>
      <section className="card stack raffle-card">
        <div>
          <p className="kicker">Photo contest raffle</p>
          <h2 className="raffle-title">Draw a winner</h2>
          <p className="hint">Public contest uploads that are not hidden can win. Each draw is a new fair pick.</p>
        </div>
        <button className="btn" id="draw-winner" type="button" onClick={() => void drawWinner()} disabled={busy}>
          {busy ? "Drawing…" : "Draw winner"}
        </button>
        {error && !open ? <p className="status-err">{error}</p> : null}
      </section>

      {open ? (
        <div className="admin-modal raffle-modal" role="dialog" aria-modal="true" aria-labelledby="raffle-heading">
          <div className={`admin-modal-card raffle-stage${winner ? " is-winner" : ""}`}>
            <p className="kicker">{winner ? "Winner" : "Drawing"}</p>
            <h2 id="raffle-heading" className="raffle-title">
              {winner ? "We have a winner" : "Cycling through contest entries"}
            </h2>
            {error ? <p className="status-err">{error}</p> : null}
            {shown ? (
              <>
                {shown.kind === "video" && shown.url ? (
                  <video src={shown.url} muted playsInline autoPlay={Boolean(winner)} controls={Boolean(winner)} />
                ) : shown.url || shown.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={(winner ? shown.url : shown.thumbUrl) || shown.url || shown.thumbUrl || ""}
                    alt={shown.guestName || shown.originalName}
                  />
                ) : (
                  <p className="guest-message">{shown.message || "Contest entry"}</p>
                )}
                <p className="raffle-guest">
                  <strong>{shown.guestName || "A guest"}</strong>
                </p>
                {shown.message ? <p className="guest-message">{shown.message}</p> : <p className="hint">No message</p>}
              </>
            ) : (
              <p className="empty">{spinning ? "Picking a fair winner…" : "Ready to draw."}</p>
            )}
            {winner ? (
              <p className="hint">
                Chosen from {eligibleCount} eligible {eligibleCount === 1 ? "entry" : "entries"}.
              </p>
            ) : null}
            <div className="host-actions">
              <button className="btn" type="button" onClick={() => void drawWinner()} disabled={busy || spinning}>
                Draw again
              </button>
              <button className="btn secondary" type="button" onClick={close} disabled={spinning}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
