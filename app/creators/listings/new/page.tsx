"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../../lib/supabase/client";

type Category = { id: string; name: string; slug: string; };

const compatibilityLabel: Record<string, string> = {
  minecraft_bedrock: "Minecraft Bedrock",
  roblox_studio_asset: "Roblox platform content",
  junkbot_viewer: "JunkBot Viewer",
  external_resource: "External resource",
  documentation: "Documentation",
};
function compatibilityForCategory(slug: string) {
  if (["minecraft-addons","behavior-packs","resource-packs","texture-packs","shaders","worlds-maps","skins","sounds-music","ui-hud","animations"].includes(slug)) return "minecraft_bedrock";
  if (["roblox-plugins","roblox-models-assets","roblox-scripts-templates","roblox-ui-audio","roblox-experience-addons","roblox-visual-guides","roblox-game-guides"].includes(slug)) return "roblox_studio_asset";
  return "external_resource";
}

function makeSlug(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export default function NewCreatorListingPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [compatibility, setCompatibility] = useState("");
  const [platforms, setPlatforms] = useState("");
  const [gameVersions, setGameVersions] = useState("");
  const [installationInstructions, setInstallationInstructions] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      const supabase = getSupabaseBrowserClient();
      if (!supabase) {
        if (active) { setError("Supabase is not configured yet."); setLoading(false); }
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (active) { setError("Sign in to create a listing."); setLoading(false); }
        return;
      }
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).maybeSingle();
      if (!profile || (profile.role !== "creator" && profile.role !== "admin")) {
        if (active) { setError("Creator publishing tools are available only to approved creators."); setLoading(false); }
        return;
      }
      const { data, error: categoryError } = await supabase.from("categories").select("id,name,slug").eq("is_active", true).order("sort_order");
      if (!active) return;
      if (categoryError) setError("Could not load categories. Check that the database migrations are installed.");
      else {
        const rows = (data || []) as Category[];
        setCategories(rows);
        if (rows[0]) { setCategoryId(rows[0].id); setCompatibility(compatibilityForCategory(rows[0].slug)); }
      }
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    const supabase = getSupabaseBrowserClient();
    if (!supabase) { setError("Supabase is not configured yet."); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setError("Your session expired. Sign in again."); return; }
    const slug = makeSlug(title);
    if (!slug) { setError("Enter a title that can be used to create a listing URL."); return; }
    setSaving(true);
    const { error: insertError } = await supabase.from("listings").insert({
      creator_id: user.id,
      category_id: categoryId || null,
      slug,
      title: title.trim(),
      short_description: shortDescription.trim(),
      description: description.trim(),
      compatibility,
      supported_platforms: platforms.split(",").map((item) => item.trim()).filter(Boolean),
      supported_game_versions: gameVersions.trim(),
      installation_instructions: installationInstructions.trim(),
      status: "draft",
    });
    setSaving(false);
    if (insertError) {
      setError(insertError.code === "23505" ? "That listing URL is already in use. Change the title slightly." : "Could not save the draft. Check your creator permissions and database policies.");
      return;
    }
    setMessage("Draft saved. It is private and has not been submitted for review or published.");
    setTitle(""); setShortDescription(""); setDescription("");
  }

  return <main className="library-page">
    <header className="topbar">
      <Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link>
      <Link className="creator-link" href="/creators/dashboard"><ArrowLeft size={16}/> Creator dashboard</Link>
    </header>
    <section className="section apply-section">
      <div className="section-kicker">CREATOR CENTER</div>
      <h1 className="library-title">Create a listing</h1>
      <p className="library-subtitle">Start with a private draft. Uploads, review submission, and publishing are separate steps.</p>
      {loading ? <div className="empty-results">Checking creator access...</div> : error && categories.length === 0 ? <div className="notice-panel">{error}</div> : <>
        <form className="creator-form" onSubmit={submit}>
          <label>Listing title<input required minLength={3} maxLength={90} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Example: Forest Atmosphere Pack"/></label>
          <label>Short description <span>Up to 180 characters</span><input maxLength={180} value={shortDescription} onChange={(event) => setShortDescription(event.target.value)} placeholder="A concise summary shown in marketplace cards."/></label>
          <label>Full description <span>Explain what is included, how it works, and any requirements.</span><textarea required minLength={10} maxLength={12000} rows={7} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the content and its intended use."/></label>
          <label>Category<select required value={categoryId} onChange={(event) => { const selected = categories.find((category) => category.id === event.target.value); setCategoryId(event.target.value); setCompatibility(compatibilityForCategory(selected?.slug || "")); }}>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label>Target platform<input readOnly value={compatibilityLabel[compatibility] || "Choose a category"} /></label>
          <label>Supported platforms / experiences <span>For Roblox, name the exact experience(s) this resource supports. Separate values with commas.</span><input value={platforms} onChange={(event) => setPlatforms(event.target.value)} placeholder="e.g. Bedrock Android, Windows or Roblox experience name"/></label>
          <label>Supported game versions <span>Include exact versions and any known limitations. Up to 500 characters.</span><input maxLength={500} value={gameVersions} onChange={(event) => setGameVersions(event.target.value)} placeholder="e.g. Bedrock 1.21.x or Roblox experience/version"/></label>
          <label>Installation / import instructions <span>Explain the steps users should follow. Up to 8,000 characters.</span><textarea required minLength={10} maxLength={8000} rows={6} value={installationInstructions} onChange={(event) => setInstallationInstructions(event.target.value)} placeholder="Explain the supported game or experience, required steps, and any creator-approved import process..."/></label>
          <button className="button primary" type="submit" disabled={saving || !categoryId}><Save size={16}/>{saving ? "Saving draft..." : "Save private draft"}</button>
          {error && <p className="form-status" role="alert">{error}</p>}
          {message && <p className="form-status" role="status">{message} <Link className="text-link" href="/creators/dashboard">Return to dashboard</Link></p>}
        </form>
      </>}
      <p className="library-disclaimer">Saving creates a draft only. A listing cannot become public through this form, and uploaded files must pass the separate safety review.</p>
    </section>
  </main>;
}
