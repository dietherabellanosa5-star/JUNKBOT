import Link from "next/link";
import Image from "next/image";
import { Search, ShieldCheck, ChevronLeft, ChevronRight, SlidersHorizontal } from "lucide-react";

export type PublicListing = {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  description: string;
  compatibility: string;
  category: string;
  creator: string;
  creatorUsername?: string | null;
  previewFileId?: string;
};

type CategoryOption = { slug: string; name: string };

export default function LibraryBrowser({
  listings,
  categories,
  selectedCategory,
  sort,
  query,
  page,
  pageCount,
  total,
  makeHref,
}: {
  listings: PublicListing[];
  categories: CategoryOption[];
  selectedCategory: string;
  sort: string;
  query: string;
  page: number;
  pageCount: number;
  total: number;
  makeHref: (page: number) => string;
}) {
  return <>
    <form className="library-controls" action="/library" method="get">
      <label className="library-search"><Search size={18}/><input name="q" defaultValue={query} maxLength={80} placeholder="Search titles or descriptions..."/></label>
      <div className="library-filter-controls">
        <label className="library-select"><span>Category</span><select name="category" defaultValue={selectedCategory}><option value="all">All categories</option>{categories.map(item=><option key={item.slug} value={item.slug}>{item.name}</option>)}</select></label>
        <label className="library-select"><span>Sort by</span><select name="sort" defaultValue={sort}><option value="newest">Recently published</option><option value="title">Title: A–Z</option></select></label>
        <button className="library-apply" type="submit"><SlidersHorizontal size={15}/> Apply</button>
      </div>
    </form>
    <div className="results-count">{total} {total===1?"listing":"listings"}{query ? ` matching “${query}”` : ""} · Page {page} of {pageCount}</div>
    {listings.length ? <div className="library-grid">{listings.map(item=><article className="library-card" key={item.id}><div className="library-card-art">{item.previewFileId ? <Image src={"/api/preview/"+item.previewFileId} alt={item.title+" preview"} fill sizes="(max-width: 700px) 100vw, 33vw" unoptimized/> : <span>{item.category}</span>}</div><div className="library-card-body"><div className="feature-kind">{item.category}</div><h2>{item.title}</h2><p>by {item.creatorUsername ? <Link href={`/u/${item.creatorUsername}`}>{item.creator}</Link> : item.creator}</p><div className="compat"><ShieldCheck size={14}/>{item.compatibility.replaceAll("_"," ")}</div><Link className="text-link" href={"/content/"+item.slug}>View details <span>→</span></Link></div></article>)}</div> : <div className="empty-results">{query || selectedCategory !== "all" ? "No published content matches those filters." : "No community listings have been published yet. Check back when creators start publishing."}</div>}
    {pageCount > 1 && <nav className="library-pagination" aria-label="Library pages"><Link aria-disabled={page<=1} className={page<=1?"page-link disabled":"page-link"} href={makeHref(Math.max(1,page-1))}><ChevronLeft size={16}/> Previous</Link><span>{page} / {pageCount}</span><Link aria-disabled={page>=pageCount} className={page>=pageCount?"page-link disabled":"page-link"} href={makeHref(Math.min(pageCount,page+1))}>Next <ChevronRight size={16}/></Link></nav>}
  </>;
}
