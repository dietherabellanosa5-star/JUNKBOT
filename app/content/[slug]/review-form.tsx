"use client";

import { useState } from "react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type ExistingReview = { rating: number; body: string };

export default function ReviewForm({ listingId, existingReview }: { listingId: string; existingReview: ExistingReview | null }) {
  const [rating, setRating] = useState(String(existingReview?.rating ?? 5));
  const [body, setBody] = useState(existingReview?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setMessage("Reviews are unavailable until the account service is configured."); return; }
    setBusy(true);
    setMessage("");
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setMessage("Sign in to leave a review.");
      setBusy(false);
      return;
    }

    const { error } = await supabase.from("reviews").upsert({
      listing_id: listingId,
      user_id: user.id,
      rating: Number(rating),
      body: body.trim(),
    }, { onConflict: "listing_id,user_id" });

    setMessage(error ? "Could not save your review. Check that the latest database migration is installed." : "Your review has been saved.");
    setBusy(false);
  }

  return <form className="review-form" onSubmit={submit}>
    <h3>{existingReview ? "Update your review" : "Write a review"}</h3>
    <label>Rating
      <select value={rating} onChange={event => setRating(event.target.value)} disabled={busy}>
        <option value="5">5 — Excellent</option>
        <option value="4">4 — Good</option>
        <option value="3">3 — Okay</option>
        <option value="2">2 — Poor</option>
        <option value="1">1 — Very poor</option>
      </select>
    </label>
    <label>Review (optional, up to 2,000 characters)
      <textarea value={body} onChange={event => setBody(event.target.value)} maxLength={2000} rows={4} placeholder="Share useful feedback about this content..." disabled={busy}/>
    </label>
    <button className="button primary" type="submit" disabled={busy}>{busy ? "Saving..." : existingReview ? "Update review" : "Submit review"}</button>
    {message && <p className="review-message" role="status">{message}</p>}
  </form>;
}
