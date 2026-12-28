"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/categories";
import { Leaves } from "./Leaves";

type PresentItem = {
  id: string;
  guestName: string | null;
  kind: "photo" | "video" | "note";
  url: string | null;
  thumbUrl?: string | null;
  aiScore: number | null;
  aiVerdict: string | null;
};

type PresentData = {
  category: PhotoCategory;
  submissionCount: number;
  thumbnails: PresentItem[];
  finalists: PresentItem[];
  agentLog: string;
};

type Phase = "idle" | "scanning" | "typing" | "reveal";

export function AdminPresent() {
  const [categoryIndex, setCategoryIndex] = useState(0);
  const [data, setData] = useState<PresentData | null>(null);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [scanIndex, setScanIndex] = useState(0);
  const [typed, setTyped] = useState("");

  const category = PHOTO_CATEGORIES[categoryIndex]?.id ?? PHOTO_CATEGORIES[0].id;
  const logLines = useMemo(
    () => (data?.agentLog ?? "").split("\n").map((line) => line.trim()).filter(Boolean),
    [data?.agentLog],
  );

  const load = useCallback(async (nextCategory: PhotoCategory) => {
    setError("");
    const response = await fetch(`/api/admin/present?category=${nextCategory}`, { cache: "no-store" });
    if (response.status === 401) {
      window.location.replace("/admin/login");
      return;
    }
    const body = (await response.json()) as PresentData & { error?: string };
    if (!response.ok) {
      setError(body.error || "Could not load the presentation.");
      return;
    }
    setData(body);
    setPhase("idle");
    setTyped("");
    setScanIndex(0);
  }, []);

  useEffect(() => {
    void load(category);
  }, [category, load]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "ArrowRight") {
        setCategoryIndex((value) => (value + 1) % PHOTO_CATEGORIES.length);
      }
      if (event.key === "ArrowLeft") {
        setCategoryIndex((value) => (value - 1 + PHOTO_CATEGORIES.length) % PHOTO_CATEGORIES.length);
      }
      if (event.key === " " || event.code === "Space") {
        event.preventDefault();
        setPhase((current) => (current === "idle" || current === "reveal" ? "scanning" : current));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (phase !== "scanning" || !data) return;
    const thumbs = data.thumbnails;
    if (thumbs.length === 0) {
      setPhase("typing");
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setScanIndex((value) => (value + 1) % thumbs.length);
      if (Date.now() - started >= 3000) {
        window.clearInterval(timer);
        setPhase("typing");
      }
    }, 180);
    return () => window.clearInterval(timer);
  }, [phase, data]);

  useEffect(() => {
    if (phase !== "typing") return;
    const full = logLines.join("\n") || "The judging notes are ready.";
    let index = 0;
    setTyped("");
    const timer = window.setInterval(() => {
      index += 1;
      setTyped(full.slice(0, index));
      if (index >= full.length) {
        window.clearInterval(timer);
        window.setTimeout(() => setPhase("reveal"), 600);
      }
    }, 18);
    return () => window.clearInterval(timer);
  }, [phase, logLines]);

  const scanItem = data?.thumbnails[scanIndex];

  return (
    <main className="present-shell">
      <Leaves />
      <p className="present-kicker">John & Agnes</p>
      <h1>Photo contest</h1>
      {error ? <p className="present-error">{error}</p> : null}

      {phase === "idle" ? (
        <div className="present-idle">
          <p>{data ? `${data.submissionCount} submissions` : "Loading…"}</p>
          <button className="btn" type="button" onClick={() => setPhase("scanning")}>
            Start Judging
          </button>
          <p className="present-hint">Public contest photos appear here. Space starts judging.</p>
        </div>
      ) : null}

      {phase === "scanning" ? (
        <div className="present-scan">
          <p>Scanning {data?.submissionCount ?? 0} submissions...</p>
          {scanItem?.url ? (
            scanItem.kind === "video" ? (
              <video src={scanItem.url} muted autoPlay playsInline />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={scanItem.thumbUrl || scanItem.url} alt="" />
            )
          ) : (
            <p>No public contest submissions yet.</p>
          )}
        </div>
      ) : null}

      {phase === "typing" ? <pre className="present-log">{typed}</pre> : null}

      {phase === "reveal" ? (
        <div className="present-finalists">
          {(data?.finalists ?? []).length === 0 ? <p>No finalists shortlisted yet.</p> : null}
          {(data?.finalists ?? []).map((item) => (
            <figure key={item.id}>
              {item.kind === "video" && item.url ? (
                <video src={item.url} muted playsInline controls />
              ) : item.url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt={item.guestName || "Finalist"} />
              ) : null}
              <figcaption>
                <strong>{item.guestName || "A guest"}</strong>
                {item.aiScore !== null ? <span>Score {item.aiScore}</span> : null}
                {item.aiVerdict ? <span>{item.aiVerdict}</span> : null}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
    </main>
  );
}
