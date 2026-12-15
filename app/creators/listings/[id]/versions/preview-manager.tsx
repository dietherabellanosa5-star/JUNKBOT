"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, EyeOff, RefreshCw } from "lucide-react";

type Preview = { id: string; original_filename: string; mime_type: string; size_bytes: number; scan_status: string; preview_order: number; preview_hidden: boolean };

export default function PreviewManager({ listingId }: { listingId: string }) {
  const [items, setItems] = useState<Preview[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function refresh() {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/creator/previews?listingId=" + encodeURIComponent(listingId), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load previews.");
      setItems(data.previews || []);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not load previews."); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, [listingId]);

  async function change(payload: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch("/api/creator/previews", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, ...payload }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Preview update failed.");
      setNotice(payload.action === "remove" ? "Preview hidden from the public listing. The original upload remains stored." : "Preview order saved.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Preview update failed."); }
    finally { setBusy(false); }
  }

  const visible = items.filter(item => !item.preview_hidden);
  const approved = visible.filter(item => item.scan_status === "clean");
  async function move(index: number, delta: number) {
    const next = [...approved];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    await change({ action: "reorder", fileIds: next.map(item => item.id) });
  }

  return <div className="dashboard-panel">
    <div className="dashboard-panel-head"><h2>Screenshot & preview manager</h2><button className="button secondary" type="button" disabled={busy} onClick={() => void refresh()}><RefreshCw size={14}/> Refresh</button></div>
    <p className="dashboard-muted">Up to eight images. Only scanner-approved images can be reordered for public display. Removing a preview hides it; it does not delete the original upload.</p>
    {loading ? <p className="dashboard-muted">Loading preview images...</p> : items.length === 0 ? <p className="dashboard-muted">No image uploads yet. Upload PNG, JPG, or WebP files below.</p> : <div className="dashboard-list">
      {items.map(item => {
        const position = approved.findIndex(row => row.id === item.id);
        return <article className="dashboard-item" key={item.id}>
          <div><strong>{item.original_filename}</strong><small>{(item.size_bytes / 1024 / 1024).toFixed(2)} MB · {item.scan_status === "clean" ? "Scanner approved" : item.scan_status === "rejected" ? "Rejected" : "Waiting for scan"}</small>{item.preview_hidden && <small>Hidden from public previews</small>}</div>
          <div className="preview-manager-actions">
            {!item.preview_hidden && item.scan_status === "clean" && <>
              <button className="button secondary" type="button" disabled={busy || position <= 0} aria-label="Move preview up" onClick={() => void move(position, -1)}><ArrowUp size={14}/></button>
              <button className="button secondary" type="button" disabled={busy || position < 0 || position >= approved.length - 1} aria-label="Move preview down" onClick={() => void move(position, 1)}><ArrowDown size={14}/></button>
            </>}
            {!item.preview_hidden && <button className="button secondary" type="button" disabled={busy} onClick={() => void change({ action: "remove", fileId: item.id })}><EyeOff size={14}/> Hide</button>}
          </div>
        </article>;
      })}
    </div>}
    {error && <p className="form-status" role="alert">{error}</p>}
    {notice && <p className="form-status" role="status">{notice}</p>}
  </div>;
}
