"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PHOTO_CATEGORIES, type PhotoCategory } from "@/lib/categories";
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
  kind: "photo" | "video";
  byteSize: number;
  createdAt: string;
  category: PhotoCategory | null;
  tableLabel: string | null;
  url: string;
};

const MAX_BATCH = 8;
const CHUNK_BYTES = 3 * 1024 * 1024;

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || "Upload failed. Please try again.";
  } catch {
    return "Upload failed. Please try again.";
  }
}

async function uploadWithProgress(
  file: File,
  guestName: string,
  message: string,
  category: string,
  tableLabel: string,
  onProgress: (value: number) => void,
): Promise<void> {
  const start = await fetch("/api/upload/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      guestName: guestName.trim(),
      message: message.trim(),
      category,
      tableLabel: tableLabel.trim(),
      originalName: file.name,
      byteSize: file.size,
    }),
  });
  if (!start.ok) throw new Error(await readError(start));
  const { uploadId } = (await start.json()) as { uploadId: string };

  let offset = 0;
  while (offset < file.size) {
    const chunk = file.slice(offset, offset + CHUNK_BYTES);
    const response = await fetch(`/api/upload/chunk?id=${encodeURIComponent(uploadId)}&offset=${offset}`, {
      method: "POST",
      headers: { "content-type": "application/octet-stream" },
      body: chunk,
    });
    if (!response.ok) throw new Error(await readError(response));
    offset += chunk.size;
    onProgress(Math.min(1, offset / file.size));
  }

  const finish = await fetch("/api/upload/finish", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ uploadId }),
  });
  if (!finish.ok) throw new Error(await readError(finish));
}

export function GuestAlbum({ initial }: { initial: Settings }) {
  const [settings, setSettings] = useState(initial);
  const [guestName, setGuestName] = useState("");
  const [guestMessage, setGuestMessage] = useState("");
  const [category, setCategory] = useState("");
  const [tableLabel, setTableLabel] = useState("");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const nameReady = guestName.trim().length > 0;
  const categoryReady = PHOTO_CATEGORIES.some((item) => item.id === category);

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

  function requireReady(): boolean {
    if (!nameReady) {
      setStatus({ kind: "err", text: "Please enter your name before sharing." });
      return false;
    }
    if (!categoryReady) {
      setStatus({ kind: "err", text: "Please pick a photo category." });
      return false;
    }
    return true;
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    if (!requireReady()) {
      if (libraryRef.current) libraryRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
      return;
    }
    const files = Array.from(fileList).slice(0, MAX_BATCH);
    setBusy(true);
    setStatus(null);
    setProgress(0);
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        await uploadWithProgress(file, guestName, guestMessage, category, tableLabel, (value) => {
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
        <h1 className="sr-only">{settings.coupleNames}</h1>
        <Monogram names={settings.coupleNames} />
        <p className="welcome">{settings.welcomeLine}</p>
      </header>

      <section className="card stack">
        <label>
          Your name
          <input
            type="text"
            maxLength={80}
            value={guestName}
            onChange={(event) => setGuestName(event.target.value)}
            placeholder="Aunt Mei"
            autoComplete="name"
            required
          />
        </label>

        <label>
          Message to the bride and groom (optional)
          <textarea
            maxLength={280}
            rows={3}
            value={guestMessage}
            onChange={(event) => setGuestMessage(event.target.value)}
            placeholder="Wishing you a lifetime of joy"
          />
        </label>

        <fieldset className="category-pick">
          <legend>Photo category</legend>
          {PHOTO_CATEGORIES.map((item) => (
            <label key={item.id} className="category-option">
              <input
                type="radio"
                name="category"
                value={item.id}
                checked={category === item.id}
                onChange={() => setCategory(item.id)}
                required
              />
              <span>{item.label}</span>
            </label>
          ))}
        </fieldset>

        <label>
          Table (optional)
          <input
            type="text"
            maxLength={40}
            value={tableLabel}
            onChange={(event) => setTableLabel(event.target.value)}
            placeholder="Table 8"
          />
        </label>

        <div className="actions">
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              if (!requireReady()) return;
              libraryRef.current?.click();
            }}
          >
            Choose photos & videos
          </button>
          <button
            className="btn secondary"
            type="button"
            disabled={busy}
            onClick={() => {
              if (!requireReady()) return;
              cameraRef.current?.click();
            }}
          >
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

        <p className="hint">{remainingHint} Up to {MAX_BATCH} files at a time. Your name and a category are required.</p>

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
              <figcaption>
                <strong>{item.guestName || "A guest"}</strong>
                {item.message ? <span className="guest-message">{item.message}</span> : null}
              </figcaption>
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
