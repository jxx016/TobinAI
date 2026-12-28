"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Monogram } from "./Monogram";

type Settings = {
  coupleNames: string;
  welcomeLine: string;
  guestBaseUrl: string | null;
};

type UploadItem = {
  id: string;
  guestName: string | null;
  message: string | null;
  originalName: string;
  mimeType: string;
  kind: "photo" | "video" | "note";
  byteSize: number;
  createdAt: string;
  isPrivate?: boolean;
  url: string | null;
  downloadUrl: string | null;
};

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function HostAlbum({ token }: { token: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [coupleNames, setCoupleNames] = useState("John & Agnes");
  const [welcomeLine, setWelcomeLine] = useState("");
  const [guestBaseUrl, setGuestBaseUrl] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/host/${token}`, { cache: "no-store" });
    if (!response.ok) {
      setError("This host link is invalid.");
      return;
    }
    const data = (await response.json()) as { settings: Settings; uploads: UploadItem[] };
    setSettings(data.settings);
    setUploads(data.uploads);
    setCoupleNames(data.settings.coupleNames);
    setWelcomeLine(data.settings.welcomeLine);
    setGuestBaseUrl(data.settings.guestBaseUrl ?? "");
    setError("");
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveSettings(event: FormEvent) {
    event.preventDefault();
    setSaved("");
    const response = await fetch(`/api/host/${token}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ coupleNames, welcomeLine, guestBaseUrl }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "Could not save.");
      return;
    }
    setSaved("Saved. Guests will see the new names and welcome line.");
    await load();
  }

  async function removeUpload(id: string) {
    const response = await fetch(`/api/host/${token}/uploads/${id}`, { method: "DELETE" });
    if (response.ok) await load();
  }

  if (error && !settings) {
    return (
      <main className="shell">
        <section className="card">
          <p className="status-err">{error}</p>
          <p className="hint">
            <Link href="/">Back to guest album</Link>
          </p>
        </section>
      </main>
    );
  }

  return (
    <main className="shell">
      <header className="hero">
        <p className="kicker">Couple view</p>
        <h1 className="sr-only">{settings?.coupleNames ?? "John & Agnes"}</h1>
        <Monogram names={settings?.coupleNames ?? "John & Agnes"} />
        <p className="welcome">Every guest upload is listed here. Keep this page’s link private.</p>
      </header>

      <form className="card stack" onSubmit={(event) => void saveSettings(event)}>
        <label>
          Couple names
          <input type="text" value={coupleNames} maxLength={80} onChange={(event) => setCoupleNames(event.target.value)} />
        </label>
        <label>
          Welcome line
          <textarea value={welcomeLine} maxLength={240} rows={3} onChange={(event) => setWelcomeLine(event.target.value)} />
        </label>
        <label>
          Public guest URL for the QR card (optional)
          <input
            type="url"
            value={guestBaseUrl}
            onChange={(event) => setGuestBaseUrl(event.target.value)}
            placeholder="https://your-album.example"
          />
        </label>
        <p className="hint">
          Leave the URL blank to encode whatever address is open when the card is printed. After publishing, open the
          card on the live album or paste that live address here before printing.
        </p>
        <button className="btn" type="submit">
          Save album details
        </button>
        {saved ? <p className="status-ok">{saved}</p> : null}
        {error ? <p className="status-err">{error}</p> : null}
      </form>

      <div className="gallery-head">
        <h2>All uploads</h2>
        <a className="btn" href={`/api/host/${token}/zip`}>
          Download zip
        </a>
      </div>

      {uploads.length === 0 ? (
        <p className="empty">No uploads yet.</p>
      ) : (
        <div className="host-list">
          {uploads.map((item) => (
            <article className="host-item" key={item.id}>
              {item.kind === "note" || !item.url ? (
                <p className="guest-message">{item.message || "Private note"}</p>
              ) : item.kind === "video" ? (
                <video src={item.url} muted playsInline preload="metadata" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt={item.originalName} />
              )}
              <div>
                <strong>{item.originalName}</strong>
                <p className="hint">
                  {item.guestName || "A guest"} · {item.kind} · {formatSize(item.byteSize)}
                  {item.isPrivate ? " · Private" : ""}
                </p>
                {item.message ? <p className="guest-message">{item.message}</p> : null}
                <div className="host-actions">
                  {item.downloadUrl ? (
                    <a className="btn secondary" href={`${item.downloadUrl}?download=1`}>
                      Download
                    </a>
                  ) : null}
                  <button className="btn secondary" type="button" onClick={() => void removeUpload(item.id)}>
                    Delete
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <nav className="nav-row">
        <Link href="/">Guest album</Link>
        <Link href="/card">Print QR card</Link>
      </nav>
    </main>
  );
}
