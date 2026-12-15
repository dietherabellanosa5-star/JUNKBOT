"use client";

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Send, ShieldAlert } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../../../lib/supabase/client";

type Listing = { id: string; title: string; status: string; rejection_reason: string | null };
type Appeal = { id: string; reason: string; status: string; admin_note: string; created_at: string };

export default function ListingAppealPage() {
  const params = useParams<{ id: string }>();
  const listingId = params.id;
  const [listing, setListing] = useState<Listing | null>(null);
  const [appeal, setAppeal] = useState<Appeal | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) { if (active) { setError("Supabase is not configured."); setLoading(false); } return; }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { if (active) { setError("Sign in with the creator account that owns this listing."); setLoading(false); } return; }
      const { data: row, error: listingError } = await supabase
        .from("listings")
        .select("id,title,status,rejection_reason")
        .eq("id", listingId).eq("creator_id", user.id).maybeSingle();
      if (listingError || !row) { if (active) { setError("Listing not found or you do not own it."); setLoading(false); } return; }
      const { data: existing, error: appealError } = await supabase
        .from("creator_appeals").select("id,reason,status,admin_note,created_at")
        .eq("listing_id", listingId).order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!active) return;
      setListing(row as Listing);
      if (!appealError && existing) setAppeal(existing as Appeal);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [listingId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase || !listing) return;
    setSaving(true); setError(""); setNotice("");
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Your session expired. Sign in again."); setSaving(false); return; }
    const { data: appealId, error: submitError } = await supabase.rpc("submit_creator_appeal", {
      p_listing_id: listing.id,
      p_reason: reason.trim(),
    });
    if (submitError || !appealId) {
      setError(submitError?.message || "Could not submit appeal. Check that the listing is eligible and has no active appeal.");
    } else {
      const { data, error: loadError } = await supabase.from("creator_appeals")
        .select("id,reason,status,admin_note,created_at").eq("id", appealId).single();
      if (loadError || !data) setError("Appeal was submitted, but its status could not be loaded. Refresh this page.");
      else { setAppeal(data as Appeal); setReason(""); setNotice("Appeal submitted. The moderation team can now review it."); }
    }
    setSaving(false);
  }

  return <main className="library-page">
    <header className="topbar">
      <Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link>
      <div className="dashboard-panel-actions"><Link className="creator-link" href="/creators/dashboard"><ArrowLeft size={16}/> Creator dashboard</Link></div>
    </header>
    <section className="section admin-section">
      <div className="section-kicker">CREATOR SUPPORT</div>
      <h1 className="library-title">Appeal a listing decision</h1>
      <p className="library-subtitle">Appeals are reviewed by the moderation team. An accepted appeal returns the listing to draft so you can make corrections and resubmit; it does not publish the listing.</p>
      {loading ? <p className="admin-message">Loading listing...</p> : error && !listing ? <div className="notice-panel admin-error"><ShieldAlert size={19}/><p>{error}</p></div> : listing && <>
        <article className="application-card">
          <div className="application-top"><div><span className="feature-kind">LISTING</span><h2>{listing.title}</h2></div><span className="pending-pill">{listing.status.replace(/_/g, " ")}</span></div>
          {listing.rejection_reason && <p className="application-message"><strong>Moderator reason:</strong> {listing.rejection_reason}</p>}
        </article>
        {appeal && appeal.status !== "denied" ? <article className="application-card">
          <div className="application-top"><div><span className="feature-kind">APPEAL STATUS</span><h2>{appeal.status.replace(/_/g, " ")}</h2></div><span className="pending-pill">{new Date(appeal.created_at).toLocaleDateString()}</span></div>
          <p className="application-message">{appeal.reason}</p>
          {appeal.admin_note && <p className="application-message"><strong>Moderator response:</strong> {appeal.admin_note}</p>}
          <p className="library-disclaimer">A new appeal can be submitted after the current case is no longer open or under review.</p>
        </article> : ["rejected", "removed"].includes(listing.status) ? <>{appeal && <p className="library-disclaimer">Your previous appeal was denied. You may submit a new appeal with additional context.</p>}<form className="application-card" onSubmit={submit}>
          <label className="review-note">Why should this decision be reconsidered?
            <textarea required minLength={20} maxLength={3000} rows={6} value={reason} onChange={e => setReason(e.target.value)} placeholder="Explain the context, corrections made, or information the reviewer may have missed."/>
          </label>
          <div className="review-actions"><button className="button primary" disabled={saving || reason.trim().length < 20}><Send size={16}/>{saving ? "Submitting..." : "Submit appeal"}</button></div>
        </form></> : <div className="notice-panel"><ShieldAlert size={19}/><p>This listing is not currently eligible for an appeal. Only rejected or removed listings can be appealed.</p></div>}
      </>}
      {error && listing && <p className="form-status" role="alert">{error}</p>}
      {notice && <p className="form-status" role="status">{notice}</p>}
    </section>
  </main>;
}
