"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Monogram } from "./Monogram";

export function HostEnter() {
  const [message, setMessage] = useState("Opening the couple view…");
  const [hostPath, setHostPath] = useState("");

  useEffect(() => {
    void fetch("/api/host/enter", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as { mode: string; hostPath?: string };
        if (data.mode === "local" && data.hostPath) {
          window.location.replace(data.hostPath);
          return;
        }
        if (data.mode === "claim") {
          setMessage("Save this private host link. It is shown once, and it is how you manage the album.");
          const claimed = await fetch("/api/host/claim", { method: "POST" });
          const body = (await claimed.json()) as { hostPath?: string; error?: string };
          if (body.hostPath) setHostPath(body.hostPath);
          else setMessage(body.error || "Could not create the host link.");
          return;
        }
        setMessage("This album is managed from the couple’s private host link. Open the link you saved.");
      })
      .catch(() => setMessage("Could not open the couple view."));
  }, []);

  return (
    <main className="shell">
      <section className="card stack">
        <p className="kicker">Couple view</p>
        <Monogram names="John & Agnes" />
        <p className="welcome">{message}</p>
        {hostPath ? (
          <p>
            <a className="btn" href={hostPath}>
              Open host album
            </a>
          </p>
        ) : null}
        <p className="hint">
          <Link href="/">Back to guest album</Link>
        </p>
      </section>
    </main>
  );
}
