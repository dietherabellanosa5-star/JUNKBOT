import Link from "next/link";
import { ArrowLeft, Download, Clock3 } from "lucide-react";
import { getSupabaseServerClient } from "../../lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DownloadHistoryPage() {
  const supabase = await getSupabaseServerClient();
  if (!supabase) return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link></header><section className="section"><h1 className="library-title">Download history</h1><div className="notice-panel">The account service is not configured yet.</div></section></main>;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></header><section className="section"><div className="section-kicker">YOUR LIBRARY</div><h1 className="library-title">Download history</h1><p className="library-subtitle">Sign in to see files you have downloaded.</p></section></main>;

  const { data, error } = await supabase.from("download_history")
    .select("id,downloaded_at,listings!inner(id,slug,title),listing_versions!inner(version),listing_files!inner(original_filename)")
    .eq("user_id", user.id)
    .order("downloaded_at", { ascending: false })
    .limit(100);

  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/favorites">Saved</Link><Link className="creator-link" href="/collections">Collections</Link><Link className="creator-link" href="/library">Browse library</Link></div></header>
    <section className="section"><div className="section-kicker"><Clock3 size={13}/> YOUR LIBRARY</div><h1 className="library-title">Download history</h1><p className="library-subtitle">Your most recent downloads, newest first.</p>
      {error ? <div className="notice-panel">Could not load download history. Confirm migration 0013 is installed.</div> :
      data?.length ? <div className="history-list">{data.map((row: any) => <article className="history-row" key={row.id}><div className="history-icon"><Download size={18}/></div><div className="history-info"><Link href={"/content/"+row.listings.slug}>{row.listings.title}</Link><span>{row.listing_files.original_filename} · Version {row.listing_versions.version}</span><time dateTime={row.downloaded_at}>{new Date(row.downloaded_at).toLocaleString("en-PH",{dateStyle:"medium",timeStyle:"short"})}</time></div></article>)}</div> :
      <div className="empty-results">No downloads recorded yet. Downloads you make while signed in will appear here.</div>}
    </section>
  </main>;
}
