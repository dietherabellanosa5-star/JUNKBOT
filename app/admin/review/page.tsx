"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, RefreshCw, ShieldAlert, X } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Application={id:string;user_id:string;display_name:string;portfolio_url:string|null;content_types:string[];message:string;status:string;created_at:string};
export default function AdminReviewPage(){
 const [items,setItems]=useState<Application[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notes,setNotes]=useState<Record<string,string>>({});const [busy,setBusy]=useState("");
 async function load(){
  const supabase=getSupabaseBrowserClient();if(!supabase){setError("Supabase is not configured. Add the project URL and public anon key.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in with an administrator account to access this page.");setLoading(false);return;}
  const {data,error}=await supabase.from("creator_applications").select("id,user_id,display_name,portfolio_url,content_types,message,status,created_at").eq("status","pending").order("created_at",{ascending:true});
  if(error)setError("Could not load the review queue. Confirm that migrations are applied and this account has admin access.");else{setItems((data||[]) as Application[]);setError("");}
  setLoading(false);
 }
 useEffect(()=>{void load();},[]);
 async function review(id:string,decision:"approved"|"rejected"){
  const supabase=getSupabaseBrowserClient();if(!supabase)return;
  setBusy(id);const {error}=await supabase.rpc("review_creator_application",{application_id:id,decision,note:notes[id]||""});
  if(error)setError("Review action failed. Check admin permissions and confirm migration 0003 is installed.");
  else setItems(old=>old.filter(item=>item.id!==id));
  setBusy(""); 
 }
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/listings">Listings</Link><Link className="creator-link" href="/admin/uploads">Quarantine</Link><Link className="creator-link" href="/admin/reports">Reports & appeals</Link><Link className="creator-link" href="/admin/creators">Creator controls</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">PLATFORM ADMINISTRATION</div><h1 className="library-title">Creator review queue</h1><p className="library-subtitle">Review creator applications. Approval grants creator account status; it does not bypass content moderation.</p><div className="admin-toolbar"><span>{items.length} pending {items.length===1?"application":"applications"}</span><button className="filter-chip" onClick={()=>{setLoading(true);void load();}}><RefreshCw size={14}/> Refresh</button></div>
 {loading?<p className="admin-message">Loading review queue...</p>:error?<div className="notice-panel admin-error"><ShieldAlert size={19}/><p>{error}</p></div>:items.length===0?<div className="empty-results">No pending creator applications.</div>:<div className="application-list">{items.map(item=><article className="application-card" key={item.id}><div className="application-top"><div><span className="feature-kind">CREATOR APPLICATION</span><h2>{item.display_name}</h2><p>{new Date(item.created_at).toLocaleDateString()}</p></div><span className="pending-pill">Pending</span></div><div className="application-types">{item.content_types.map(type=><span key={type}>{type}</span>)}</div><p className="application-message">{item.message}</p>{item.portfolio_url&&<a className="text-link" href={item.portfolio_url} target="_blank" rel="noreferrer">Open portfolio ↗</a>}<label className="review-note">Reviewer note (optional)<textarea rows={2} maxLength={1000} value={notes[item.id]||""} onChange={e=>setNotes(old=>({...old,[item.id]:e.target.value}))} placeholder="Internal review note"/></label><div className="review-actions"><button disabled={busy===item.id} className="button primary" onClick={()=>void review(item.id,"approved")}><Check size={16}/> Approve creator</button><button disabled={busy===item.id} className="button reject" onClick={()=>void review(item.id,"rejected")}><X size={16}/> Reject</button></div></article>)}</div>}
 </section></main>;
}
