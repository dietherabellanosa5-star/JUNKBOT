import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck, Heart, Star } from "lucide-react";
import { getSupabaseServerClient } from "../../../lib/supabase/server";
import ReportForm from "./report-form";
import FavoriteButton from "./favorite-button";
import ReviewForm from "./review-form";

export const dynamic = "force-dynamic";

export default async function ContentPage({ params }: { params: Promise<{slug:string}> }) {
  const { slug } = await params;
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return <main className="library-page"><section className="section"><h1 className="library-title">Catalog unavailable</h1><p className="library-subtitle">The live JunkBot catalog is not configured yet.</p><Link className="button secondary" href="/library">Back to library</Link></section></main>;
  }

  const { data: item, error } = await supabase
    .from("listings")
    .select("id,slug,title,short_description,description,compatibility,supported_platforms,supported_game_versions,installation_instructions,categories(name),profiles!listings_creator_id_fkey(display_name,username)")
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();

  if (error || !item) notFound();
  const record = item as any;
  const category = record.categories?.name || "Community content";
  const { data: previewFiles } = await supabase.from("listing_files")
    .select("id,mime_type,created_at,preview_order,preview_hidden")
    .eq("listing_id", item.id)
    .eq("scan_status", "clean")
    .in("mime_type", ["image/png", "image/jpeg", "image/webp"])
    .eq("preview_hidden", false)
    .order("preview_order", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(6);
  const previews = previewFiles || [];
  const creator = record.profiles?.display_name || "Community creator";
  const creatorUsername = record.profiles?.username || null;
  const compatibility = String(item.compatibility).replaceAll("_", " ");
  const { data: { user } } = await supabase.auth.getUser();

  let initiallySaved = false;
  let existingReview: { rating: number; body: string } | null = null;
  if (user) {
    const [{ data: favorite }, { data: ownReview }] = await Promise.all([
      supabase.from("favorites").select("listing_id").eq("user_id", user.id).eq("listing_id", item.id).maybeSingle(),
      supabase.from("reviews").select("rating,body").eq("user_id", user.id).eq("listing_id", item.id).maybeSingle(),
    ]);
    initiallySaved = Boolean(favorite);
    existingReview = ownReview ? { rating: ownReview.rating, body: ownReview.body || "" } : null;
  }

  const { data: reviews } = await supabase.from("reviews")
    .select("id,rating,body,created_at")
    .eq("listing_id", item.id)
    .order("created_at", { ascending: false })
    .limit(30);
  const reviewRows = reviews || [];
  const averageRating = reviewRows.length
    ? (reviewRows.reduce((sum, review) => sum + review.rating, 0) / reviewRows.length).toFixed(1)
    : null;

  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link><Link className="creator-link" href="/favorites"><Heart size={16}/> Saved</Link></div></header>
    <section className="section detail-section"><div className="section-kicker">{category}</div>{previews.length ? <div className="detail-preview-grid">{previews.map((file) => <a className="detail-preview" href={"/api/preview/"+file.id} target="_blank" rel="noreferrer" key={file.id}><Image src={"/api/preview/"+file.id} alt={item.title+" preview"} width={900} height={600} unoptimized/></a>)}</div> : <div className="detail-art">Preview images appear after approval</div>}<h1 className="library-title">{item.title}</h1><p className="detail-byline">Created by {creatorUsername ? <Link href={`/u/${creatorUsername}`}>{creator}</Link> : creator}</p><div className="detail-compat"><ShieldCheck size={17}/><strong>Compatibility:</strong> {compatibility}</div><FavoriteButton listingId={item.id} initiallySaved={initiallySaved}/><h2>About this content</h2><p className="detail-description">{item.description || item.short_description}</p>{Array.isArray(record.supported_platforms) && record.supported_platforms.length > 0 && <><h2>Supported platforms</h2><p className="detail-description">{record.supported_platforms.join(", ")}</p></>}{record.supported_game_versions && <><h2>Supported game versions</h2><p className="detail-description">{record.supported_game_versions}</p></>}<section className="installation-section"><h2>Installation / import instructions</h2><p className="detail-description" style={{ whiteSpace: "pre-wrap" }}>{record.installation_instructions || "The creator has not provided installation instructions yet."}</p></section><div className="notice-panel"><strong>Download availability</strong><p>Downloads are only enabled after file scanning, archive inspection, and publication checks are complete.</p></div>
      <section className="reviews-section" aria-labelledby="reviews-heading">
        <div className="reviews-heading"><div><h2 id="reviews-heading">Community reviews</h2><p>{averageRating ? `${averageRating} out of 5 · ${reviewRows.length} recent review${reviewRows.length === 1 ? "" : "s"}` : "No reviews yet"}</p></div><Star size={20}/></div>
        <ReviewForm listingId={item.id} existingReview={existingReview}/>
        {reviewRows.length ? <div className="review-list">{reviewRows.map(review => <article className="review-card" key={review.id}><div className="review-rating">{ "★".repeat(review.rating) }<span>{review.rating}/5</span></div>{review.body ? <p>{review.body}</p> : <p className="review-empty">Rating only</p>}<time dateTime={review.created_at}>{new Date(review.created_at).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" })}</time></article>)}</div> : <p className="empty-results">Be the first to leave a review.</p>}
      </section>
      <ReportForm listingId={item.id}/><Link className="button secondary" href="/library">Back to library</Link></section>
  </main>;
}
