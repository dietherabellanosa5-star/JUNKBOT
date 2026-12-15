import Link from "next/link";
import { ArrowLeft, Heart } from "lucide-react";
import LibraryBrowser, { type PublicListing } from "./library-browser";
import NotificationBell from "../../components/notification-bell";
import { getSupabaseServerClient } from "../../lib/supabase/server";
import "../globals.css";

export const dynamic = "force-dynamic";

type SearchParams = { page?: string; category?: string; sort?: string; q?: string };

export default async function LibraryPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const supabase = await getSupabaseServerClient();
  const pageSize = 18;
  const requestedPage = Math.max(1, Number.parseInt(params.page || "1", 10) || 1);
  const categorySlug = params.category || "all";
  const sort = params.sort === "title" ? "title" : "newest";
  const queryText = (params.q || "").trim().slice(0, 80);
  const safeQuery = queryText.replace(/[,%()\\]/g, " ").replace(/\s+/g, " ").trim();
  let listings: PublicListing[] = [];
  let categories: { slug: string; name: string }[] = [];
  let total = 0;
  let backendUnavailable = !supabase;

  if (supabase) {
    const [categoryResult, listingResult] = await Promise.all([
      supabase.from("categories").select("slug,name").eq("is_active", true).order("sort_order", { ascending: true }),
      (async () => {
        let request = supabase
          .from("listings")
          .select("id,slug,title,short_description,description,compatibility,published_at,categories!inner(name,slug),profiles!listings_creator_id_fkey(display_name,username)", { count: "exact" })
          .eq("status", "published");
        if (categorySlug !== "all") request = request.eq("categories.slug", categorySlug);
        if (safeQuery) request = request.or(`title.ilike.%${safeQuery}%,short_description.ilike.%${safeQuery}%,description.ilike.%${safeQuery}%`);
        request = sort === "title"
          ? request.order("title", { ascending: true })
          : request.order("published_at", { ascending: false, nullsFirst: false });
        const from = (requestedPage - 1) * pageSize;
        return request.range(from, from + pageSize - 1);
      })()
    ]);

    if (!categoryResult.error && categoryResult.data) categories = categoryResult.data;
    if (!listingResult.error && listingResult.data) {
      total = listingResult.count || 0;
      listings = listingResult.data.map((row: any) => ({
        id: row.id,
        slug: row.slug,
        title: row.title,
        short_description: row.short_description || "",
        description: row.description || "",
        compatibility: row.compatibility,
        category: row.categories?.name || "Other",
        creator: row.profiles?.display_name || "Community creator",
        creatorUsername: row.profiles?.username || null,
        previewFileId: undefined,
      }));
      if (listings.length) {
        const { data: previewRows } = await supabase.from("listing_files")
          .select("id,listing_id,created_at")
          .in("listing_id", listings.map(item => item.id))
          .eq("scan_status", "clean")
          .in("mime_type", ["image/png", "image/jpeg", "image/webp"])
          .order("created_at", { ascending: true });
        const firstPreview = new Map<string, string>();
        for (const file of previewRows || []) {
          if (!firstPreview.has(file.listing_id)) firstPreview.set(file.listing_id, file.id);
        }
        listings = listings.map(item => ({ ...item, previewFileId: firstPreview.get(item.id) }));
      }
    } else {
      backendUnavailable = true;
    }
  }

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, pageCount);
  const makeHref = (nextPage: number) => {
    const search = new URLSearchParams();
    if (categorySlug !== "all") search.set("category", categorySlug);
    if (sort !== "newest") search.set("sort", sort);
    if (queryText) search.set("q", queryText);
    if (nextPage > 1) search.set("page", String(nextPage));
    const suffix = search.toString();
    return suffix ? `/library?${suffix}` : "/library";
  };

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><NotificationBell/><Link className="creator-link" href="/creators">Creators</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Back home</Link><Link className="creator-link" href="/favorites"><Heart size={16}/> Saved</Link></div></header>
    <section className="section">
      <div className="section-kicker">COMMUNITY CONTENT</div><h1 className="library-title">Explore the library</h1>
      <p className="library-subtitle">Browse published community resources and check compatibility before using a download.</p>
      {backendUnavailable && <div className="notice-panel">The live catalog is temporarily unavailable. Confirm that Supabase is configured and migrations are applied.</div>}
      <LibraryBrowser listings={listings} categories={categories} selectedCategory={categorySlug} sort={sort} query={queryText} page={page} pageCount={pageCount} total={total} makeHref={makeHref}/>
      <p className="library-disclaimer">Only published listings appear here. Files are served separately through the secure download review process.</p>
    </section>
  </main>;
}
