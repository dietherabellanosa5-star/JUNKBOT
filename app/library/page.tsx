"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Search, ShieldCheck } from "lucide-react";
import { categories, listings } from "../../lib/catalog";
import "../globals.css";

export default function LibraryPage() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const results = useMemo(() => listings.filter(item =>
    (category === "All" || item.category === category) &&
    [item.title,item.category,item.creator,item.description].join(" ").toLowerCase().includes(query.toLowerCase())
  ), [query, category]);
  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/"> <ArrowLeft size={16}/> Back home</Link></header>
    <section className="section">
      <div className="section-kicker">COMMUNITY CONTENT</div><h1 className="library-title">Explore the library</h1>
      <p className="library-subtitle">Search community resources and check compatibility before using a download.</p>
      <label className="library-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search titles, creators, or content..." /></label>
      <div className="filter-row">{categories.map(item=><button key={item} className={category===item?"filter-chip selected":"filter-chip"} onClick={()=>setCategory(item)}>{item}</button>)}</div>
      <div className="results-count">{results.length} {results.length===1?"result":"results"}</div>
      {results.length ? <div className="library-grid">{results.map(item=><article className="library-card" key={item.slug}><div className="library-card-art"><span>{item.type}</span></div><div className="library-card-body"><div className="feature-kind">{item.category}</div><h2>{item.title}</h2><p>by {item.creator}</p><div className="compat"><ShieldCheck size={14}/>{item.compatibility}</div><Link className="text-link" href={"/content/"+item.slug}>View details <span>→</span></Link></div></article>)}</div> : <div className="empty-results">No content matches that search. Try another keyword or category.</div>}
      <p className="library-disclaimer">Catalog entries are demonstration listings, not downloadable files. Community publishing and verified downloads are not enabled yet.</p>
    </section>
  </main>;
}
