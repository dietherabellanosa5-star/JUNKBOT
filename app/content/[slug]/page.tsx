import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, Heart } from "lucide-react";
import { getSupabaseServerClient } from "../../../lib/supabase/server";
import ReportForm from "./report-form";
import FavoriteButton from "./favorite-button";

export const dynamic = "force-dynamic";

export default async function ContentPage({ params }: { params: Promise<{slug:string}> }) {
  const { slug } = await params;
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return <main className="library-page"><section className="section"><h1 className="library-title">Catalog unavailable</h1><p className="library-subtitle">The live JunkBot catalog is not configured yet.</p><Link className="button secondary" href="/library">Back to library</Link></section></main>;
  }

  const { data: item, error } = await supabase
    .from("listings")
    .select("id,slug,title,short_description,description,compatibility,categories(name),profiles!listings_creator_id_fkey(display_name)")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !item) notFound();
  const record = item as any;
  const category = record.categories?.name || "Community content";
  const creator = record.profiles?.display_name || "Community creator";
  const compatibility = String(item.compatibility).replaceAll("_", " ");
  const { data: { user } } = await supabase.auth.getUser();
  let initiallySaved = false;
  if (user) {
    const { data: favorite } = await supabase.from("favorites").select("listing_id").eq("user_id", user.id).eq("listing_id", item.id).maybeSingle();
    initiallySaved = Boolean(favorite);
  }

  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link><Link className="creator-link" href="/favorites"><Heart size={16}/> Saved</Link></div></header>
    <section className="section detail-section"><div className="section-kicker">{category}</div><div className="detail-art">Community listing</div><h1 className="library-title">{item.title}</h1><p className="detail-byline">Created by {creator}</p><div className="detail-compat"><ShieldCheck size={17}/><strong>Compatibility:</strong> {compatibility}</div><FavoriteButton listingId={item.id} initiallySaved={initiallySaved}/><h2>About this content</h2><p className="detail-description">{item.description || item.short_description}</p><div className="notice-panel"><strong>Download availability</strong><p>Downloads are only enabled after file scanning, archive inspection, and publication checks are complete.</p></div><ReportForm listingId={item.id}/><Link className="button secondary" href="/library">Back to library</Link></section>
  </main>;
}
