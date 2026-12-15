import Link from "next/link";
import Image from "next/image";
import {ArrowLeft,ArrowUpRight,Package,Users} from "lucide-react";
import {getSupabaseServerClient} from "../../lib/supabase/server";

export const dynamic="force-dynamic";

export default async function CreatorsDirectoryPage(){
 const supabase=await getSupabaseServerClient();
 if(!supabase)return <main className="library-page"><section className="section"><h1 className="library-title">Creator directory unavailable</h1><p className="library-subtitle">The live creator directory is not configured yet.</p><Link className="button secondary" href="/library">Browse library</Link></section></main>;
 const {data:profiles,error}=await supabase.from("profiles").select("id,username,display_name,bio,avatar_url").in("role",["creator","admin"]).not("username","is",null).order("display_name",{ascending:true}).limit(100);
 if(error)return <main className="library-page"><section className="section"><h1 className="library-title">Creators</h1><div className="notice-panel">Creator directory could not be loaded. Check the public profile access policy.</div></section></main>;
 const creators=profiles||[];
 const ids=creators.map(profile=>profile.id);
 const counts=new Map<string,number>();
 if(ids.length){
  const {data:listings}=await supabase.from("listings").select("creator_id").in("creator_id",ids).eq("status","published");
  for(const listing of listings||[])counts.set(listing.creator_id,(counts.get(listing.creator_id)||0)+1);
 }
 return <main className="library-page">
  <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Browse library</Link></header>
  <section className="section creator-directory">
   <div className="section-kicker"><Users size={13}/> COMMUNITY</div><h1 className="library-title">Meet the creators</h1><p className="library-subtitle">Explore the people publishing mods, resource packs, sounds, shaders, and other community-made content.</p>
   <div className="creator-directory-summary"><Users size={16}/>{creators.length} creator profiles</div>
   {creators.length?<div className="creator-directory-grid">{creators.map(profile=><article className="creator-directory-card" key={profile.id}>{profile.avatar_url?<Image className="creator-directory-avatar creator-directory-avatar-image" src={profile.avatar_url} alt={profile.display_name||profile.username} width={48} height={48} unoptimized/>:<div className="creator-directory-avatar">{(profile.display_name||"C").trim().charAt(0).toUpperCase()}</div>}<div className="creator-directory-copy"><h2>{profile.display_name||profile.username}</h2><span>@{profile.username}</span><p>{profile.bio||"Community creator sharing original gaming content."}</p><div className="creator-directory-meta"><Package size={14}/>{counts.get(profile.id)||0} published {(counts.get(profile.id)||0)===1?"listing":"listings"}</div></div><Link className="creator-directory-open" href={"/u/"+profile.username} aria-label={"View "+(profile.display_name||profile.username)+" profile"}><ArrowUpRight size={18}/></Link></article>)}</div>:<div className="empty-results">No creator profiles are public yet. Approved creators will appear here.</div>}
   <div className="creator-directory-cta"><div><strong>Have something to publish?</strong><p>Apply for a creator account and share your work with the community.</p></div><Link className="button primary" href="/creators/apply">Become a creator <ArrowUpRight size={16}/></Link></div>
  </section>
 </main>;
}
