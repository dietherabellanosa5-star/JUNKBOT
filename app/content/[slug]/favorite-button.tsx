"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

export default function FavoriteButton({ listingId, initiallySaved = false }: { listingId: string; initiallySaved?: boolean }) {
  const [saved, setSaved] = useState(initiallySaved);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function toggle() {
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setMessage("Saving is unavailable until the account service is configured."); return; }
    setBusy(true);
    setMessage("");
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setMessage("Sign in to save this listing.");
      setBusy(false);
      return;
    }

    const result = saved
      ? await supabase.from("favorites").delete().eq("user_id", user.id).eq("listing_id", listingId)
      : await supabase.from("favorites").insert({ user_id: user.id, listing_id: listingId });

    if (result.error) setMessage("Could not update saved listings. Please try again.");
    else setSaved(!saved);
    setBusy(false);
  }

  return <div className="favorite-control">
    <button className={saved ? "favorite-button saved" : "favorite-button"} type="button" onClick={() => void toggle()} disabled={busy} aria-pressed={saved}>
      <Heart size={16} fill={saved ? "currentColor" : "none"} />
      {busy ? "Saving..." : saved ? "Saved" : "Save listing"}
    </button>
    {message && <span className="favorite-message" role="status">{message}</span>}
  </div>;
}
