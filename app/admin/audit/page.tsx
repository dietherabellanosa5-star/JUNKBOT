"use client";
import { useCallback,useEffect,useState } from "react";
import Link from "next/link";
import { ArrowLeft,RefreshCw,History,ShieldCheck } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Action={id:string;admin_id:string;listing_id:string|null;report_id:string|null;action:string;notes:string;created_at:string};
type Profile={id:string;display_name:string;username:string|null};
type Listing={id:string;title:string;slug:string};
export default function AdminAuditPage(){
 const [items,setItems]=useState<Action[]>([]);const [profiles,setProfiles]=useState<Record<string,Profile>>({});const [listings,setListings]=useState<Record<string,Listing>>({});
 const [loading,setLoading]=useState(true);const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");const supabase=getSupabaseBrowserClient();
  if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in with an administrator account.");setLoading(false);return;}
  const {data,error:e}=await supabase.from("moderation_actions").select("id,admin_id,listing_id,report_id,action,notes,created_at").order("created_at",{ascending:false}).limit(200);
  if(e){setError("Could not load the audit log. Confirm administrator permissions and migration 0001.");setLoading(false);return;}
  const rows=(data||[]) as Action[];setItems(rows);
  const adminIds=[...new Set(rows.map(x=>x.admin_id))];const listingIds=[...new Set(rows.map(x=>x.listing_id).filter((x):x is string=>!!x))];
  const [p,l]=await Promise.all([
   adminIds.length?supabase.from("profiles").select("id,display_name,username").in("id",adminIds):Promise.resolve({data:[],error:null}),
   listingIds.length?supabase.from("listings").select("id,title,slug").in("id",listingIds):Promise.resolve({data:[],error:null})
  ]);
  if(p.error||l.error)setError("Audit entries loaded, but some names could not be resolved.");
  setProfiles(Object.fromEntries(((p.data||[]) as Profile[]).map(x=>[x.id,x])));
  setListings(Object.fromEntries(((l.data||[]) as Listing[]).map(x=>[x.id,x])));
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/listings">Listing moderation</Link><Link className="creator-link" href="/admin/reports">Reports & appeals</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">TRUST & SAFETY</div><h1 className="library-title">Moderation audit log</h1><p className="library-subtitle">A read-only record of administrator decisions across listings, reports, copyright concerns, and creator appeals.</p><div className="admin-toolbar"><span>{items.length} recent actions · newest first</span><button className="filter-chip" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 {loading?<p className="admin-message">Loading audit history...</p>:error&&items.length===0?<div className="notice-panel admin-error"><ShieldCheck size={18}/><p>{error}</p></div>:items.length===0?<div className="empty-results">No moderation actions have been recorded.</div>:<div className="application-list">{items.map(x=><article className="application-card" key={x.id}><div className="application-top"><div><span className="feature-kind"><History size={13}/> {x.action.replace(/_/g," ").toUpperCase()}</span><h2>{x.listing_id?(listings[x.listing_id]?.title||"Listing record"):x.report_id?"Report case":"Platform action"}</h2><p>Administrator: {profiles[x.admin_id]?.display_name||profiles[x.admin_id]?.username||x.admin_id.slice(0,8)} · {new Date(x.created_at).toLocaleString()}</p></div></div>{x.notes?<p className="application-message">{x.notes}</p>:<p className="dashboard-muted">No decision notes were recorded.</p>}<div className="upload-meta"><span>Action ID: {x.id.slice(0,8)}</span>{x.listing_id&&<span>Listing ID: {x.listing_id.slice(0,8)}</span>}{x.report_id&&<span>Report ID: {x.report_id.slice(0,8)}</span>}</div></article>)}</div>}
 {error&&items.length>0&&<p className="form-status" role="alert">{error}</p>}<p className="library-disclaimer">This page does not allow editing or deleting audit entries. Access is restricted by the database administrator policy.</p></section></main>;
}
