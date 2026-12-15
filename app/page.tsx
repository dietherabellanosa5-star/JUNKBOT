import {
  ArrowRight, AudioLines, Blocks, Box, ChevronRight, Cloud,
  Compass, Gamepad2, Search, ShieldCheck, Sparkles,
  UploadCloud, UserRound, WandSparkles
} from "lucide-react";
import { getSupabaseServerClient } from "../lib/supabase/server";
import NotificationBell from "../components/notification-bell";

const categories = [
  { slug: "minecraft-addons", name: "Minecraft Add-ons", detail: "Combined Bedrock add-on packages", icon: Blocks },
  { slug: "behavior-packs", name: "Behavior Packs", detail: "Gameplay, entities, and item behavior", icon: WandSparkles },
  { slug: "resource-packs", name: "Resource Packs", detail: "Textures, models, sounds, and assets", icon: Box },
  { slug: "texture-packs", name: "Texture Packs", detail: "Visual styles for supported Bedrock versions", icon: Sparkles },
  { slug: "shaders", name: "Shaders & Visuals", detail: "Device and renderer-aware visual packs", icon: Sparkles },
  { slug: "worlds-maps", name: "Worlds & Maps", detail: "Community worlds and playable maps", icon: Compass },
  { slug: "skins", name: "Skins & Character Packs", detail: "Original character designs", icon: UserRound },
  { slug: "sounds-music", name: "Sounds & Music", detail: "Audio replacements and original tracks", icon: AudioLines },
  { slug: "roblox-plugins", name: "Roblox Studio Plugins", detail: "Tools for authorized Studio workflows", icon: WandSparkles },
  { slug: "roblox-models-assets", name: "Roblox Models & Assets", detail: "Original models, meshes, and textures", icon: Box },
  { slug: "roblox-scripts-templates", name: "Roblox Scripts & Templates", detail: "Reusable Studio code and project templates", icon: Blocks },
  { slug: "roblox-ui-audio", name: "Roblox UI & Audio", detail: "Interface and audio assets for Studio projects", icon: AudioLines },
];

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await getSupabaseServerClient();
  let featured: { id:string; slug:string; title:string; kind:string; creator:string; tag:string }[] = [];
  if (supabase) {
    const { data } = await supabase
      .from("listings")
      .select("id,slug,title,compatibility,categories(name),profiles!listings_creator_id_fkey(display_name)")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(3);
    featured = (data || []).map((row: any) => ({
      id: row.id, slug: row.slug, title: row.title,
      kind: row.categories?.name || "Community content",
      creator: row.profiles?.display_name || "Community creator",
      tag: String(row.compatibility || "community").replaceAll("_", " "),
    }));
  }
  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Gamepad2 size={23}/></span><span>Junk<span className="brand-accent">Bot</span></span></a>
        <nav className="nav-links"><a className="active" href="#discover">Discover</a><a href="#categories">Categories</a><a href="/creators">Creators</a></nav>
        <div className="top-actions"><NotificationBell/><a className="creator-link" href="#creators"><UploadCloud size={16}/> Publish content</a><a className="sign-in" href="#account"><UserRound size={16}/> Sign in</a></div>
      </header>

      <section className="hero">
        <div className="hero-glow glow-one"/><div className="hero-glow glow-two"/>
        <div className="hero-content">
          <div className="eyebrow"><span className="pulse"/> THE COMMUNITY GAMING LIBRARY</div>
          <h1>Your games.<br/><span>Your kind of world.</span></h1>
          <p className="hero-copy">Discover community-made mods, resource packs, sounds, visual presets, and creative assets in one carefully curated place.</p>
          <div className="hero-buttons"><a className="button primary" href="/library">Explore the library <ArrowRight size={17}/></a><a className="button secondary" href="#creators"><UploadCloud size={17}/> Become a creator</a></div>
          <div className="hero-note"><ShieldCheck size={16}/> Reviewed submissions · Clear compatibility · Creator-first</div>
        </div>
        <div className="hero-art" aria-label="Abstract JunkBot green geometric emblem">
          <div className="orbit orbit-a"/><div className="orbit orbit-b"/>
          <div className="emblem"><div className="emblem-inner"><Gamepad2 size={82} strokeWidth={1.25}/><span className="emblem-dot"/></div></div>
          <div className="floating-chip chip-top"><Sparkles size={15}/> Curated discoveries</div>
          <div className="floating-chip chip-bottom"><Cloud size={15}/> Community powered</div>
        </div>
      </section>

      <section className="search-wrap" id="discover">
        <div className="search-box"><Search size={20}/><input aria-label="Search content" placeholder="Search mods, resource packs, creators..."/><a className="search-submit" href="/library">Search</a></div>
        <div className="quick-tags"><span>Popular:</span><a href="#categories">Textures</a><a href="#categories">Shaders</a><a href="#categories">Audio</a><a href="#categories">Animations</a></div>
      </section>

      <section className="section" id="categories">
        <div className="section-heading"><div><div className="section-kicker">BROWSE THE LIBRARY</div><h2>Find your next favorite</h2><p>Explore content by type and discover new creators.</p></div><a className="text-link" href="/library">View all categories <ChevronRight size={17}/></a></div>
        <div className="category-grid">{categories.map(({slug, name, detail, icon: Icon}) => <a className="category-card" href={"/library?category="+slug} key={slug}><span className="category-icon"><Icon size={23}/></span><span className="category-title">{name}</span><span className="category-detail">{detail}</span><ArrowRight className="category-arrow" size={17}/></a>)}</div>
      </section>

      <section className="featured-section">
        <div className="section section-inner">
          <div className="section-heading"><div><div className="section-kicker">HANDPICKED</div><h2>Featured discoveries</h2><p>Recently published creations from the JunkBot community.</p></div><a className="text-link" href="/library">Explore library <ChevronRight size={17}/></a></div>
          {featured.length ? <div className="featured-grid">{featured.map((item, index) => <article className="feature-card" key={item.id}><a href={"/content/"+item.slug} className={`feature-art ${["mint","forest","sage"][index]}`} aria-label={"View "+item.title}><div className="art-orb"/><div className="art-lines"/><span className="art-label">JUNKBOT / COMMUNITY</span></a><div className="feature-info"><span className="feature-kind">{item.kind}</span><h3>{item.title}</h3><p>by {item.creator}</p><div className="feature-foot"><span className="compat"><ShieldCheck size={13}/>{item.tag}</span><a className="preview-label" href={"/content/"+item.slug}>View listing</a></div></div></article>)}</div> : <div className="empty-results">No published community listings yet. Be among the first creators to publish when the marketplace opens.</div>}
        </div>
      </section>

      <section className="creator-banner" id="creators"><div className="creator-symbol"><UploadCloud size={31}/></div><div className="creator-copy"><div className="section-kicker">MADE BY THE COMMUNITY</div><h2>Have something worth sharing?</h2><p>JunkBot is being built with a creator publishing hub for uploading, managing, and sharing original content.</p></div><a className="button primary" href="/creators/apply">Apply to become a creator <ArrowRight size={17}/></a></section>

      <footer className="footer"><a className="brand" href="#"><span className="brand-mark"><Gamepad2 size={20}/></span><span>Junk<span className="brand-accent">Bot</span></span></a><span>Independent community gaming content platform.</span><span className="footer-right">Early development · Not affiliated with Roblox Corporation</span></footer>
    </main>
  );
}
