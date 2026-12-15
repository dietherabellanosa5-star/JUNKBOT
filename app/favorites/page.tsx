import Link from "next/link";
import { ArrowLeft, Heart, ShieldCheck } from "lucide-react";
import { getSupabaseServerClient } from "../../lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function FavoritesPage() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) {
    return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link></header><section className="section"><h1 className="library-title">Saved listings</h1><div className="notice-panel">The account service is not configured yet.</div></section></main>;
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/collections">Collections</Link><Link className="creator-link" href="/history">Download history</Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></div></header><section className="section"><div className="section-kicker">YOUR LIBRARY</div><h1 className="library-title">Saved listings</h1><p className="library-subtitle">Sign in to keep a personal list of community content.</p><div className="notice-panel">You need to sign in before you can view saved listings.</div></section></main>;
  }

  const { data, error } = await supabase.from("favorites")
    .select("listing_id,created_at,listings!inner(id,slug,title,short_description,compatibility,categories(name),profiles!listings_creator_id_fkey(display_name))")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const items = (data || []).map((row: any) => {
    const item = row.listings;
    return { id: item.id, slug: item.slug, title: item.title, description: item.short_description || "", compatibility: item.compatibility, category: item.categories?.name || "Community content", creator: item.profiles?.display_name || "Community creator" };
  });

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></header>
    <section className="section">
      <div className="section-kicker"><Heart size={13}/> YOUR LIBRARY</div>
      <h1 className="library-title">Saved listings</h1>
      <p className="library-subtitle">Community content you have bookmarked.</p>
      {error ? <div className="notice-panel">Could not load your saved listings. Confirm that the database migrations and access policies are installed.</div> :
        items.length ? <div className="library-grid">{items.map((item: any) => <article className="library-card" key={item.id}><div className="library-card-art"><span>{item.category}</span></div><div className="library-card-body"><div className="feature-kind">{item.category}</div><h2>{item.title}</h2><p>by {item.creator}</p><p>{item.description}</p><div className="compat"><ShieldCheck size={14}/>{item.compatibility.replaceAll("_", " ")}</div><Link className="text-link" href={"/content/" + item.slug}>View details →</Link></div></article>)}</div> :
        <div className="empty-results">You have not saved any listings yet. Browse the library and select “Save listing” on content you want to keep.</div>}
    </section>
  </main>;
}
