"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Settings = {
  coupleNames: string;
  welcomeLine: string;
  guestBaseUrl: string | null;
};

type UploadItem = {
  id: string;
  guestName: string | null;
  originalName: string;
  mimeType: string;
  kind: "photo" | "video";
  byteSize: number;
  createdAt: string;
  url: string;
};

const MAX_BATCH = 8;

function uploadWithProgress(
  file: File,
  guestName: string,
  onProgress: (value: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/upload");
    xhr.responseType = "json";
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      const message =
        (xhr.response && typeof xhr.response === "object" && "error" in xhr.response
          ? String(xhr.response.error)
          : "") || "Upload failed. Please try again.";
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("Network error. Please try again."));
    const body = new FormData();
    body.set("file", file);
    if (guestName.trim()) body.set("guestName", guestName.trim());
    xhr.send(body);
  });
}

export function GuestAlbum({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  const [guestName, setGuestName] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const loadGallery = useCallback(async () => {
    const response = await fetch("/api/gallery", { cache: "no-store" });
    if (!response.ok) return;
    const data = (await response.json()) as { uploads: UploadItem[] };
    setUploads(data.uploads);
  }, []);

  useEffect(() => {
    void loadGallery();
    const timer = window.setInterval(() => {
      void loadGallery();
      void fetch("/api/settings", { cache: "no-store" })
        .then((response) => (response.ok ? response.json() : null))
        .then((data: Settings | null) => {
          if (data) setSettings(data);
        })
        .catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [loadGallery]);

  const remainingHint = useMemo(
    () => "Photos up to 15 MB, videos up to 80 MB. JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM.",
    [],
  );

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, MAX_BATCH);
    setBusy(true);
    setStatus(null);
    setProgress(0);
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        await uploadWithProgress(file, guestName, (value) => {
          setProgress((index + value) / files.length);
        });
      }
      setProgress(1);
      setStatus({
        kind: "ok",
        text: files.length === 1 ? "Thank you — your upload is in the album." : `Thank you — ${files.length} files are in the album.`,
      });
      await loadGallery();
    } catch (error) {
      setStatus({
        kind: "err",
        text: error instanceof Error ? error.message : "Upload failed. Please try again.",
      });
    } finally {
      setBusy(false);
      if (libraryRef.current) libraryRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
    }
  }

  return (
    <main className="shell">
      <header className="hero">
        <p className="kicker">Wedding album</p>
        <h1 className="couple">{settings.coupleNames}</h1>
        <p className="welcome">{settings.welcomeLine}</p>
      </header>

      <section className="card stack">
        <label>
          Your name (optional)
          <input
            type="text"
            maxLength={80}
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            placeholder="Aunt Mei"
            autoComplete="name"
          />
        </label>

        <div className="actions">
          <button className="btn" type="button" disabled={busy} onClick={() => libraryRef.current?.click()}>
            Choose photos & videos
          </button>
          <button className="btn secondary" type="button" disabled={busy} onClick={() => cameraRef.current?.click()}>
            Take photo or video
          </button>
        </div>

        <input
          ref={libraryRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(event) => void handleFiles(event.target.files)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          hidden
          onChange={(event) => void handleFiles(event.target.files)}
        />

        <p className="hint">{remainingHint} Up to {MAX_BATCH} files at a time.</p>

        {busy || progress > 0 ? (
          <div className="progress" aria-label="Upload progress">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        ) : null}

        {status ? <p className={status.kind === "ok" ? "status-ok" : "status-err"}>{status.text}</p> : null}
      </section>

      <div className="gallery-head">
        <h2>Shared gallery</h2>
        <span className="hint">{uploads.length} shared</span>
      </div>

      {uploads.length === 0 ? (
        <p className="empty">No photos yet. Be the first to share a moment from the day.</p>
      ) : (
        <div className="grid">
          {uploads.map((item) => (
            <figure className="tile" key={item.id}>
              {item.kind === "video" ? (
                <video src={item.url} controls playsInline preload="metadata" />
              ) : (
                // User uploads are served by our API; next/image is a poor fit for HEIC and blobs.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt={item.guestName ? `Shared by ${item.guestName}` : "Wedding photo"} />
              )}
              <figcaption>{item.guestName || "A guest"}</figcaption>
            </figure>
          ))}
        </div>
      )}

      <nav className="nav-row">
        <Link href="/card">Table card & QR</Link>
      </nav>
    </main>
  );
}
