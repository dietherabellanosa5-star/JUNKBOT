import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, Package } from "lucide-react";
import { getSupabaseServerClient } from "../../../lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function CreatorProfilePage({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  if (!/^[a-zA-Z0-9_]{3,24}$/.test(username)) notFound();

  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return <main className="library-page"><section className="section"><h1 className="library-title">Creator profiles unavailable</h1><p className="library-subtitle">The live JunkBot catalog is not configured yet.</p><Link className="button secondary" href="/library">Back to library</Link></section></main>;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id,username,display_name,bio,avatar_url,role")
    .eq("username", username)
    .in("role", ["creator", "admin"])
    .maybeSingle();

  if (!profile) notFound();

  const { data: listings } = await supabase
    .from("listings")
    .select("id,slug,title,short_description,compatibility,categories(name)")
    .eq("creator_id", profile.id)
    .eq("status", "published")
    .order("published_at", { ascending: false });

  const listingRows = listings || [];
  const ids = listingRows.map(item => item.id);
  const previewsByListing = new Map<string, string>();
  if (ids.length) {
    const { data: files } = await supabase.from("listing_files")
      .select("id,listing_id,created_at")
      .in("listing_id", ids)
      .eq("scan_status", "clean")
      .in("mime_type", ["image/png", "image/jpeg", "image/webp"])
      .order("created_at", { ascending: true });
    for (const file of files || []) {
      if (!previewsByListing.has(file.listing_id)) previewsByListing.set(file.listing_id, file.id);
    }
  }

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></header>
    <section className="section creator-profile-section">
      <div className="creator-profile-hero">
        {profile.avatar_url ? <Image className="creator-avatar-image" src={profile.avatar_url} alt={profile.display_name+" profile picture"} width={104} height={104} unoptimized/> : <div className="creator-avatar" aria-hidden="true">{(profile.display_name || "C").trim().charAt(0).toUpperCase()}</div>}
        <div className="creator-profile-copy">
          <div className="section-kicker">COMMUNITY CREATOR</div>
          <h1 className="library-title">{profile.display_name}</h1>
          <p className="creator-handle">@{profile.username}</p>
          {profile.bio ? <p className="creator-bio">{profile.bio}</p> : <p className="creator-bio creator-bio-empty">This creator hasn’t added a bio yet.</p>}
          <div className="creator-stat"><Package size={15}/><strong>{listingRows.length}</strong> published {listingRows.length === 1 ? "listing" : "listings"}</div>
        </div>
      </div>
      <div className="creator-listings-heading"><div><div className="section-kicker">PUBLISHED WORK</div><h2>Creator’s listings</h2></div><span>{listingRows.length} total</span></div>
      {listingRows.length ? <div className="library-grid">{listingRows.map(item => {
        const category = (item.categories as {name?:string}|null)?.name || "Community content";
        const previewId = previewsByListing.get(item.id);
        return <article className="library-card" key={item.id}>
          <div className="library-card-art">{previewId ? <Image src={"/api/preview/"+previewId} alt={item.title+" preview"} fill sizes="(max-width: 700px) 100vw, 33vw" unoptimized/> : <span>{category}</span>}</div>
          <div className="library-card-body"><div className="feature-kind">{category}</div><h2>{item.title}</h2><p>{item.short_description}</p><div className="compat"><ShieldCheck size={14}/>{String(item.compatibility).replaceAll("_"," ")}</div><Link className="text-link" href={"/content/"+item.slug}>View details <span>→</span></Link></div>
        </article>;
      })}</div> : <div className="empty-results">This creator hasn’t published any listings yet.</div>}
    </section>
  </main>;
}
