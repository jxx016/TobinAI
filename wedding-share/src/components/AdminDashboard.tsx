"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { PHOTO_CATEGORIES, categoryLabel, type PhotoCategory, type UploadStatus } from "@/lib/categories";
import { AdminRaffle } from "./AdminRaffle";
import { Monogram } from "./Monogram";

type AdminItem = {
  id: string;
  guestName: string | null;
  message: string | null;
  originalName: string;
  mimeType: string;
  kind: "photo" | "video" | "note";
  createdAt: string;
  category: PhotoCategory | null;
  tableLabel: string | null;
  status: UploadStatus;
  aiScore: number | null;
  aiVerdict: string | null;
  isPrivate: boolean;
  url: string | null;
  thumbUrl?: string | null;
};

const STATUSES: Array<"all" | UploadStatus> = ["all", "pending", "shortlisted", "hidden"];
const VISIBILITY_TABS = [
  { id: "all", label: "All" },
  { id: "public", label: "Public (Contest)" },
  { id: "private", label: "Private (Couple Only)" },
] as const;

export function AdminDashboard() {
  const [category, setCategory] = useState<"all" | PhotoCategory>("all");
  const [status, setStatus] = useState<"all" | UploadStatus>("all");
  const [visibility, setVisibility] = useState<(typeof VISIBILITY_TABS)[number]["id"]>("all");
  const [uploads, setUploads] = useState<AdminItem[]>([]);
  const [agentLogs, setAgentLogs] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [active, setActive] = useState<AdminItem | null>(null);
  const [logDraft, setLogDraft] = useState("");
  const [scoreDraft, setScoreDraft] = useState("");
  const [verdictDraft, setVerdictDraft] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ category, status, visibility });
      const response = await fetch(`/api/admin/uploads?${params}`, { cache: "no-store" });
      if (response.status === 401) {
        window.location.replace("/admin/login");
        return;
      }
      const data = (await response.json()) as { uploads?: AdminItem[]; agentLogs?: Record<string, string>; error?: string };
      if (!response.ok) {
        setError(data.error || "Could not load photos.");
        return;
      }
      setUploads(data.uploads ?? []);
      setAgentLogs(data.agentLogs ?? {});
    } catch {
      setError("Could not load photos.");
    } finally {
      setLoading(false);
    }
  }, [category, status, visibility]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (category !== "all") setLogDraft(agentLogs[category] ?? "");
  }, [agentLogs, category]);

  const finalistCount = useMemo(
    () => uploads.filter((item) => item.status === "shortlisted").length,
    [uploads],
  );

  async function patchUpload(id: string, body: Record<string, unknown>) {
    setFeedback("");
    setError("");
    const response = await fetch(`/api/admin/uploads/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string; upload?: AdminItem };
    if (!response.ok) {
      setError(data.error || "Could not save that change.");
      return false;
    }
    setFeedback("Saved.");
    if (data.upload && active?.id === id) {
      setActive(data.upload);
      setScoreDraft(data.upload.aiScore === null ? "" : String(data.upload.aiScore));
      setVerdictDraft(data.upload.aiVerdict ?? "");
    }
    await load();
    return true;
  }

  async function removeUpload(id: string) {
    setFeedback("");
    const response = await fetch(`/api/admin/uploads/${id}`, { method: "DELETE" });
    if (!response.ok) {
      setError("Could not delete that photo.");
      return;
    }
    setActive(null);
    setFeedback("Deleted.");
    await load();
  }

  async function logout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.replace("/admin/login");
  }

  async function saveLog() {
    if (category === "all") return;
    const response = await fetch("/api/admin/agent-log", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category, agentLog: logDraft }),
    });
    if (!response.ok) {
      setError("Could not save the judging log.");
      return;
    }
    setFeedback("Judging log saved.");
  }

  function openItem(item: AdminItem) {
    setActive(item);
    setScoreDraft(item.aiScore === null ? "" : String(item.aiScore));
    setVerdictDraft(item.aiVerdict ?? "");
  }

  return (
    <main className="admin-shell">
      <header className="admin-top">
        <div>
          <p className="kicker">Admin</p>
          <Monogram names="John & Agnes" />
        </div>
        <div className="admin-top-actions">
          <Link className="btn secondary" href="/admin/present">
            Present
          </Link>
          <button className="btn secondary" type="button" onClick={() => void logout()}>
            Log out
          </button>
        </div>
      </header>

      <AdminRaffle />

      <section className="card stack">
        <div className="admin-tabs" role="tablist" aria-label="Visibility">
          {VISIBILITY_TABS.map((tab) => (
            <button
              key={tab.id}
              className={visibility === tab.id ? "btn" : "btn secondary"}
              type="button"
              role="tab"
              aria-selected={visibility === tab.id}
              onClick={() => setVisibility(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="admin-filters">
          <label>
            Category
            <select value={category} onChange={(event) => setCategory(event.target.value as "all" | PhotoCategory)}>
              <option value="all">All categories</option>
              {PHOTO_CATEGORIES.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select value={status} onChange={(event) => setStatus(event.target.value as "all" | UploadStatus)}>
              {STATUSES.map((item) => (
                <option key={item} value={item}>
                  {item === "all" ? "All statuses" : item}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hint">
          {loading ? "Loading photos…" : `${uploads.length} shown`}
          {category !== "all" ? ` · ${finalistCount} shortlisted in this view` : ""}
        </p>
        {feedback ? <p className="status-ok">{feedback}</p> : null}
        {error ? <p className="status-err">{error}</p> : null}
      </section>

      {category !== "all" ? (
        <section className="card stack">
          <label>
            Precomputed judging log for {categoryLabel(category)}
            <textarea rows={4} value={logDraft} onChange={(event) => setLogDraft(event.target.value)} />
          </label>
          <button className="btn secondary" type="button" onClick={() => void saveLog()}>
            Save judging log
          </button>
        </section>
      ) : null}

      {loading ? <p className="empty">Loading photos…</p> : null}
      {!loading && uploads.length === 0 ? <p className="empty">No photos match these filters.</p> : null}

      <div className="admin-grid">
        {uploads.map((item) => (
          <article className={`admin-tile status-${item.status}`} key={item.id}>
            <button className="admin-thumb" type="button" onClick={() => openItem(item)}>
              {item.kind === "note" || !item.url ? (
                <span className="admin-note">{item.message || "Private note"}</span>
              ) : item.kind === "video" ? (
                <video src={item.url} muted playsInline preload="metadata" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.thumbUrl || item.url} alt={item.originalName} />
              )}
            </button>
            <div className="admin-tile-body">
              <strong>{item.guestName || "A guest"}</strong>
              <p className="hint">
                {item.isPrivate ? "Private" : "Public"} · {categoryLabel(item.category)} · {item.status}
                {item.tableLabel ? ` · ${item.tableLabel}` : ""}
              </p>
              <div className="host-actions">
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() =>
                    void patchUpload(item.id, { status: item.status === "shortlisted" ? "pending" : "shortlisted" })
                  }
                >
                  {item.status === "shortlisted" ? "Unshortlist" : "Shortlist"}
                </button>
                <button
                  className="btn secondary"
                  type="button"
                  onClick={() => void patchUpload(item.id, { status: item.status === "hidden" ? "pending" : "hidden" })}
                >
                  {item.status === "hidden" ? "Unhide" : "Hide"}
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {active ? (
        <div className="admin-modal" role="dialog" aria-modal="true">
          <div className="admin-modal-card">
            <button className="btn secondary" type="button" onClick={() => setActive(null)}>
              Close
            </button>
            {active.kind === "note" || !active.url ? (
              <p className="guest-message">{active.message || "Private note"}</p>
            ) : active.kind === "video" ? (
              <video src={active.url} controls playsInline />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={active.url} alt={active.originalName} />
            )}
            <p>
              <strong>{active.guestName || "A guest"}</strong>
            </p>
            {active.tableLabel ? <p className="hint">{active.tableLabel}</p> : null}
            <p className="hint">{new Date(active.createdAt).toLocaleString()}</p>
            {active.message ? <p className="guest-message">{active.message}</p> : null}
            <label>
              Category
              <select
                value={active.category ?? ""}
                onChange={(event) => void patchUpload(active.id, { category: event.target.value })}
              >
                <option value="">Uncategorized</option>
                {PHOTO_CATEGORIES.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              AI score
              <input type="text" value={scoreDraft} onChange={(event) => setScoreDraft(event.target.value)} />
            </label>
            <label>
              AI verdict
              <textarea rows={3} value={verdictDraft} onChange={(event) => setVerdictDraft(event.target.value)} />
            </label>
            <div className="host-actions">
              <button
                className="btn"
                type="button"
                onClick={() =>
                  void patchUpload(active.id, {
                    aiScore: scoreDraft.trim() === "" ? null : Number(scoreDraft),
                    aiVerdict: verdictDraft,
                  })
                }
              >
                Save AI fields
              </button>
              <button className="btn secondary" type="button" onClick={() => void removeUpload(active.id)}>
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}
