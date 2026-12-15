import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { listings } from "../../../lib/catalog";

export function generateStaticParams() { return listings.map(item => ({ slug:item.slug })); }
export default async function ContentPage({ params }: { params: Promise<{slug:string}> }) {
  const {slug} = await params;
  const item = listings.find(entry => entry.slug === slug);
  if (!item) notFound();
  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></header>
    <section className="section detail-section"><div className="section-kicker">{item.category}</div><div className="detail-art">{item.type}</div><h1 className="library-title">{item.title}</h1><p className="detail-byline">Created by {item.creator}</p><div className="detail-compat"><ShieldCheck size={17}/><strong>Compatibility:</strong> {item.compatibility}</div><h2>About this content</h2><p className="detail-description">{item.description}</p><div className="notice-panel"><strong>Preview listing only</strong><p>This entry is part of the JunkBot development catalog. It does not contain a downloadable file yet. Publishing, file review, and secure downloads will be added in a later milestone.</p></div><Link className="button secondary" href="/library">Back to library</Link></section>
  </main>;
}
