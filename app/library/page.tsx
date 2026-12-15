import Link from "next/link";
import { ArrowLeft, Heart } from "lucide-react";
import LibraryBrowser, { type PublicListing } from "./library-browser";
import { getSupabaseServerClient } from "../../lib/supabase/server";
import "../globals.css";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const supabase = await getSupabaseServerClient();
  let listings: PublicListing[] = [];
  let backendUnavailable = !supabase;

  if (supabase) {
    const { data, error } = await supabase
      .from("listings")
      .select("id,slug,title,short_description,description,compatibility,categories(name),profiles!listings_creator_id_fkey(display_name)")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(100);

    if (!error && data) {
      listings = data.map((row: any) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        short_description: row.short_description || "",
        description: row.description || "",
        compatibility: row.compatibility,
        category: row.categories?.name || "Other",
        creator: row.profiles?.display_name || "Community creator",
      }));
    } else {
      backendUnavailable = true;
    }
  }

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/"><ArrowLeft size={16}/> Back home</Link><Link className="creator-link" href="/favorites"><Heart size={16}/> Saved</Link></div></header>
    <section className="section">
      <div className="section-kicker">COMMUNITY CONTENT</div><h1 className="library-title">Explore the library</h1>
      <p className="library-subtitle">Browse published community resources and check compatibility before using a download.</p>
      {backendUnavailable && <div className="notice-panel">The live catalog is temporarily unavailable. Confirm that Supabase is configured and migrations are applied.</div>}
      <LibraryBrowser listings={listings}/>
      <p className="library-disclaimer">Only published listings appear here. Files are served separately through the secure download review process.</p>
    </section>
  </main>;
}
