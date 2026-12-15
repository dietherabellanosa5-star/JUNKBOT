import {
  ArrowRight, AudioLines, Blocks, Box, ChevronRight, Cloud,
  Compass, Download, Gamepad2, Leaf, Search, ShieldCheck,
  Sparkles, UploadCloud, UserRound, WandSparkles
} from "lucide-react";

const categories = [
  { name: "Mods & Add-ons", detail: "Gameplay extensions and community creations", icon: Blocks },
  { name: "Resource Packs", detail: "Textures, materials, and visual assets", icon: Box },
  { name: "Shaders", detail: "Lighting and visual presets for supported viewers", icon: Sparkles },
  { name: "Sounds & Music", detail: "Audio packs and scene soundtracks", icon: AudioLines },
  { name: "Animations", detail: "Motion, effects, and character assets", icon: WandSparkles },
  { name: "Worlds & Scenes", detail: "Maps and compatible 3D environments", icon: Compass },
];

const featured = [
  { title: "Verdant Atmosphere", kind: "Visual preset", creator: "JunkBot Studio", tag: "Viewer compatible", tone: "mint" },
  { title: "Cinematic Sound Kit", kind: "Audio pack", creator: "Northstar Audio", tag: "Audio resource", tone: "forest" },
  { title: "Low-Poly Adventure Set", kind: "3D asset pack", creator: "BlockFoundry", tag: "3D assets", tone: "sage" },
];

export default function Home() {
  return (
    <main>
      <header className="topbar">
        <a className="brand" href="#"><span className="brand-mark"><Gamepad2 size={23}/></span><span>Junk<span className="brand-accent">Bot</span></span></a>
        <nav className="nav-links"><a className="active" href="#discover">Discover</a><a href="#categories">Categories</a><a href="#creators">Creators</a></nav>
        <div className="top-actions"><a className="creator-link" href="#creators"><UploadCloud size={16}/> Publish content</a><a className="sign-in" href="#account"><UserRound size={16}/> Sign in</a></div>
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
        <div className="category-grid">{categories.map(({name, detail, icon: Icon}) => <a className="category-card" href="#discover" key={name}><span className="category-icon"><Icon size={23}/></span><span className="category-title">{name}</span><span className="category-detail">{detail}</span><ArrowRight className="category-arrow" size={17}/></a>)}</div>
      </section>

      <section className="featured-section">
        <div className="section section-inner">
          <div className="section-heading"><div><div className="section-kicker">HANDPICKED</div><h2>Featured discoveries</h2><p>A preview of the kinds of community content JunkBot will host.</p></div><a className="text-link" href="/library">Explore library <ChevronRight size={17}/></a></div>
          <div className="featured-grid">{featured.map((item) => <article className="feature-card" key={item.title}><div className={`feature-art ${item.tone}`}><div className="art-orb"/><div className="art-lines"/><span className="art-label">JUNKBOT / COMMUNITY</span></div><div className="feature-info"><span className="feature-kind">{item.kind}</span><h3>{item.title}</h3><p>by {item.creator}</p><div className="feature-foot"><span className="compat"><ShieldCheck size={13}/>{item.tag}</span><span className="preview-label">Concept preview</span></div></div></article>)}</div>
        </div>
      </section>

      <section className="creator-banner" id="creators"><div className="creator-symbol"><UploadCloud size={31}/></div><div className="creator-copy"><div className="section-kicker">MADE BY THE COMMUNITY</div><h2>Have something worth sharing?</h2><p>JunkBot is being built with a creator publishing hub for uploading, managing, and sharing original content.</p></div><a className="button primary" href="mailto:creators@junkbot.example?subject=JunkBot%20Creator%20Program">Join the creator waitlist <ArrowRight size={17}/></a></section>

      <footer className="footer"><a className="brand" href="#"><span className="brand-mark"><Gamepad2 size={20}/></span><span>Junk<span className="brand-accent">Bot</span></span></a><span>Independent community gaming content platform.</span><span className="footer-right">Early development · Not affiliated with Roblox Corporation</span></footer>
    </main>
  );
}
