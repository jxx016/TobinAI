"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Leaves } from "./Leaves";
import { Monogram } from "./Monogram";

type Settings = {
  coupleNames: string;
  welcomeLine: string;
  guestBaseUrl: string | null;
};

function guestUploadUrl(settings: Settings): string {
  if (settings.guestBaseUrl) return `${settings.guestBaseUrl.replace(/\/$/, "")}/`;
  return `${window.location.origin}/`;
}

export function QrCard({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  const [guestUrl, setGuestUrl] = useState("");
  const [qr, setQr] = useState("");

  useEffect(() => {
    void fetch("/api/settings", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : initial))
      .then((data: Settings) => setSettings(data))
      .catch(() => undefined);
  }, [initial]);

  useEffect(() => {
    const url = guestUploadUrl(settings);
    setGuestUrl(url);
    void QRCode.toDataURL(url, {
      width: 512,
      margin: 1,
      color: { dark: "#2c261c", light: "#ffffff" },
    }).then(setQr);
  }, [settings]);

  return (
    <main className="shell">
      <div className="print-bar no-print">
        <Link className="btn secondary" href="/">
          Back to album
        </Link>
        <button className="btn" type="button" onClick={() => window.print()}>
          Print card
        </button>
      </div>

      <article className="table-card">
        <Leaves />
        <p className="script">Scan for</p>
        <p className="kicker">PHOTOS & VIDEOS</p>
        <div className="qr-frame">
          {qr ? (
            // Generated in the browser from the guest upload URL.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={`QR code for ${guestUrl}`} />
          ) : (
            <span className="hint">Making QR…</span>
          )}
        </div>
        <p className="kicker">THANK YOU FOR CELEBRATING WITH US!</p>
        <Monogram names={settings.coupleNames} />
        <p className="hint no-print" style={{ marginTop: 16 }}>
          Guests open {guestUrl || "this album"}
        </p>
      </article>
    </main>
  );
}
