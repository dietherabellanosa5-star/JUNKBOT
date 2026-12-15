"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, ShieldCheck } from "lucide-react";

export type PublicListing = {
  id: string;
  slug: string;
  title: string;
  short_description: string;
  description: string;
  compatibility: string;
  category: string;
  creator: string;
};

export default function LibraryBrowser({ listings }: { listings: PublicListing[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const categoryOptions = useMemo(() => ["All", ...Array.from(new Set(listings.map(item => item.category))).sort()], [listings]);
  const results = useMemo(() => listings.filter(item =>
    (category === "All" || item.category === category) &&
    [item.title, item.category, item.creator, item.short_description, item.description]
      .join(" ").toLowerCase().includes(query.toLowerCase())
  ), [query, category, listings]);

  return <>
    <label className="library-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search titles, creators, or content..." /></label>
    <div className="filter-row">{categoryOptions.map(item=><button key={item} className={category===item?"filter-chip selected":"filter-chip"} onClick={()=>setCategory(item)}>{item}</button>)}</div>
    <div className="results-count">{results.length} {results.length===1?"result":"results"}</div>
    {results.length ? <div className="library-grid">{results.map(item=><article className="library-card" key={item.id}><div className="library-card-art"><span>{item.category}</span></div><div className="library-card-body"><div className="feature-kind">{item.category}</div><h2>{item.title}</h2><p>by {item.creator}</p><div className="compat"><ShieldCheck size={14}/>{item.compatibility.replaceAll("_"," ")}</div><Link className="text-link" href={"/content/"+item.slug}>View details <span>→</span></Link></div></article>)}</div> : <div className="empty-results">{query || category !== "All" ? "No published content matches that search." : "No community listings have been published yet. Check back when creators start publishing."}</div>}
  </>;
}
