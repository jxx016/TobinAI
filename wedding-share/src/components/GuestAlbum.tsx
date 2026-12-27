"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type PhotoCategory } from "@/lib/categories";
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
  category: PhotoCategory | null;
  tableLabel: string | null;
  url: string | null;
};

const MAX_BATCH = 8;
const CHUNK_BYTES = 3 * 1024 * 1024;
const HERO_SUBTITLE =
  "Share a photo from tonight. Public uploads enter our photo contest, and the favorite moment wins a pair of AirPods 4.";
const MESSAGE_PLACEHOLDER = "Write a heartfelt note, a favorite memory with us, or your best wish...";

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
  tableLabel: string,
  isPrivate: boolean,
  onProgress: (value: number) => void,
): Promise<void> {
  const start = await fetch("/api/upload/start", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      guestName: guestName.trim(),
      message: message.trim(),
      tableLabel: tableLabel.trim(),
      isPrivate,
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
  const [tableLabel, setTableLabel] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [pendingFiles, setPendingFiles] = useState<Array<{ file: File; url: string; kind: "photo" | "video" }>>([]);
  const libraryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const nameReady = guestName.trim().length > 0;
  const messageReady = guestMessage.trim().length > 0;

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

  useEffect(() => {
    return () => {
      for (const item of pendingFiles) URL.revokeObjectURL(item.url);
    };
  }, [pendingFiles]);

  const remainingHint = useMemo(
    () => "Photos up to 15 MB, videos up to 80 MB. JPEG, PNG, WebP, GIF, HEIC, MP4, MOV, or WebM.",
    [],
  );

  function requireReady(needsMedia: boolean): boolean {
    if (!nameReady) {
      setStatus({ kind: "err", text: "Please enter your name before sharing." });
      return false;
    }
    if (isPrivate && !needsMedia && !messageReady) {
      setStatus({ kind: "err", text: "Please add a message or a photo." });
      return false;
    }
    return true;
  }

  function clearPendingFiles() {
    setPendingFiles((current) => {
      for (const item of current) URL.revokeObjectURL(item.url);
      return [];
    });
    if (libraryRef.current) libraryRef.current.value = "";
    if (cameraRef.current) cameraRef.current.value = "";
  }

  function stageFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    if (!requireReady(true)) {
      if (libraryRef.current) libraryRef.current.value = "";
      if (cameraRef.current) cameraRef.current.value = "";
      return;
    }
    const next = Array.from(fileList)
      .slice(0, MAX_BATCH)
      .map((file) => ({
        file,
        url: URL.createObjectURL(file),
        kind: file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name) ? ("video" as const) : ("photo" as const),
      }));
    setPendingFiles((current) => {
      for (const item of current) URL.revokeObjectURL(item.url);
      return next;
    });
    setStatus(null);
  }

  async function confirmUpload() {
    if (pendingFiles.length === 0) return;
    if (!requireReady(true)) return;
    const files = pendingFiles.map((item) => item.file);
    setUploading(true);
    setBusy(true);
    setStatus(null);
    setProgress(0);
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        await uploadWithProgress(file, guestName, guestMessage, tableLabel, isPrivate, (value) => {
          setProgress((index + value) / files.length);
        });
      }
      setProgress(1);
      setStatus({
        kind: "ok",
        text: isPrivate
          ? files.length === 1
            ? "Thank you — your private share is with John & Agnes."
            : `Thank you — ${files.length} private files are with John & Agnes.`
          : files.length === 1
            ? "Thank you — your upload is in the album."
            : `Thank you — ${files.length} files are in the album.`,
      });
      clearPendingFiles();
      await loadGallery();
    } catch (error) {
      setStatus({
        kind: "err",
        text: error instanceof Error ? error.message : "Upload failed. Please try again.",
      });
    } finally {
      setBusy(false);
      setUploading(false);
    }
  }

  async function sendPrivateNote() {
    if (!requireReady(false)) return;
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/upload/note", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          guestName: guestName.trim(),
          message: guestMessage.trim(),
          tableLabel: tableLabel.trim(),
          isPrivate: true,
        }),
      });
      if (!response.ok) throw new Error(await readError(response));
      setStatus({ kind: "ok", text: "Thank you — your private note is with John & Agnes." });
    } catch (error) {
      setStatus({
        kind: "err",
        text: error instanceof Error ? error.message : "Could not send that note.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell">
      <header className="hero">
        <p className="kicker">Wedding album</p>
        <h1 className="sr-only">{settings.coupleNames}</h1>
        <Monogram names={settings.coupleNames} />
        <p className="welcome">{HERO_SUBTITLE}</p>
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
            placeholder={MESSAGE_PLACEHOLDER}
          />
        </label>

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

        <fieldset className="category-pick">
          <legend>Who can see this?</legend>
          <label className="category-option">
            <input
              type="radio"
              name="visibility"
              checked={!isPrivate}
              onChange={() => setIsPrivate(false)}
            />
            Share in public gallery & enter photo contest (AirPods 4)
          </label>
          <label className="category-option">
            <input
              type="radio"
              name="visibility"
              checked={isPrivate}
              onChange={() => setIsPrivate(true)}
            />
            Private — just for John & Agnes
          </label>
        </fieldset>

        <div className="actions">
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              if (!requireReady(true)) return;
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
              if (!requireReady(true)) return;
              cameraRef.current?.click();
            }}
          >
            Take photo or video
          </button>
        </div>

        {isPrivate ? (
          <div className="private-note-box">
            <button className="btn secondary" type="button" disabled={busy} onClick={() => void sendPrivateNote()}>
              Send a private message
            </button>
            <p className="hint">
              No photo needed. This sends only your message to John and Agnes, and it will not appear in the public
              gallery.
            </p>
          </div>
        ) : null}

        {pendingFiles.length > 0 ? (
          <div className="preview-panel">
            <p className="preview-title">
              {pendingFiles.length === 1 ? "Preview your photo or video" : `Preview ${pendingFiles.length} files`}
            </p>
            <div className="preview-grid">
              {pendingFiles.map((item) => (
                <figure className="preview-tile" key={item.url}>
                  {item.kind === "video" ? (
                    <video src={item.url} controls playsInline preload="metadata" />
                  ) : (
                    // Local object URLs are the preview source before upload.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.url}
                      alt={item.file.name}
                      onError={(event) => {
                        event.currentTarget.style.display = "none";
                        const fallback = event.currentTarget.nextElementSibling;
                        if (fallback instanceof HTMLElement) fallback.hidden = false;
                      }}
                    />
                  )}
                  {item.kind === "photo" ? (
                    <p className="preview-fallback" hidden>
                      Photo selected
                    </p>
                  ) : null}
                  <figcaption>{item.file.name}</figcaption>
                </figure>
              ))}
            </div>
            <div className="actions">
              <button className="btn" type="button" disabled={busy} onClick={() => void confirmUpload()}>
                Confirm and upload
              </button>
              <button className="btn secondary" type="button" disabled={busy} onClick={() => clearPendingFiles()}>
                Go back
              </button>
            </div>
          </div>
        ) : null}

        <input
          ref={libraryRef}
          type="file"
          accept="image/*,video/*"
          multiple
          hidden
          onChange={(event) => stageFiles(event.target.files)}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*,video/*"
          capture="environment"
          hidden
          onChange={(event) => stageFiles(event.target.files)}
        />

        <p className="hint">
          {remainingHint} Up to {MAX_BATCH} files at a time. Your name is required. The message is optional.
        </p>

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
              {item.kind === "video" && item.url ? (
                <video src={item.url} controls playsInline preload="metadata" />
              ) : item.url ? (
                // User uploads are served by our API; next/image is a poor fit for HEIC and blobs.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.url} alt={item.guestName ? `Shared by ${item.guestName}` : "Wedding photo"} />
              ) : null}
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

      {uploading ? (
        <div className="upload-overlay" role="status" aria-live="polite" aria-label="Uploading">
          <div className="upload-overlay-card">
            <span className="upload-spinner" aria-hidden="true" />
            <p>Uploading</p>
          </div>
        </div>
      ) : null}
    </main>
  );
}
