"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,RefreshCw,ShieldAlert,ShieldCheck,AlertTriangle} from "lucide-react";
import {getSupabaseBrowserClient} from "../../../lib/supabase/client";
type Creator={id:string;username:string|null;display_name:string;created_at:string};
type Event={id:string;creator_id:string;event_type:string;reason:string;expires_at:string|null;created_at:string};
export default function AdminCreatorsPage(){
 const [creators,setCreators]=useState<Creator[]>([]);const [events,setEvents]=useState<Event[]>([]);
 const [query,setQuery]=useState("");const [selected,setSelected]=useState("");const [reason,setReason]=useState("");const [expiry,setExpiry]=useState("7");
 const [busy,setBusy]=useState(false);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const supabase=getSupabaseBrowserClient();
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in with an administrator account.");setLoading(false);return;}
  const {data,error:e}=await supabase.from("profiles").select("id,username,display_name,created_at").eq("role","creator").order("created_at",{ascending:false}).limit(200);
  if(e){setError("Could not load creators. Check administrator permissions.");setLoading(false);return;}
  setCreators((data||[]) as Creator[]);
  const {data:history,error:h}=await supabase.from("creator_moderation_events").select("id,creator_id,event_type,reason,expires_at,created_at").order("created_at",{ascending:false}).limit(200);
  if(h)setError("Creator list loaded, but moderation history could not be loaded. Confirm migration 0015.");
  setEvents((history||[]) as Event[]);setLoading(false);
 },[supabase]);
 useEffect(()=>{void load();},[load]);
 const activeSuspended=(id:string)=>{const rows=events.filter(x=>x.creator_id===id);const latest=rows.find(x=>x.event_type==="suspension");const lift=rows.find(x=>x.event_type==="suspension_lifted");return !!latest&&(!latest.expires_at||new Date(latest.expires_at)>new Date())&&(!lift||new Date(lift.created_at)<new Date(latest.created_at));};
 async function submit(kind:"warning"|"suspension"|"suspension_lifted"){
  if(!supabase||!selected)return;
  if(reason.trim().length<5){setError("Enter a reason with at least 5 characters.");return;}
  setBusy(true);setError("");setNotice("");
  const expires=kind==="suspension"&&expiry!=="0"?new Date(Date.now()+Number(expiry)*86400000).toISOString():null;
  const {error:e}=await supabase.rpc("admin_record_creator_moderation",{p_creator_id:selected,p_event_type:kind,p_reason:reason.trim(),p_expires_at:expires});
  if(e)setError(e.message||"Could not save creator moderation action.");
  else{setNotice(kind==="warning"?"Warning recorded.":kind==="suspension"?"Creator suspension applied.":"Suspension lifted.");setReason("");await load();}
  setBusy(false);
 }
 const visible=creators.filter(x=>(x.display_name+" "+(x.username||"")+" "+x.id).toLowerCase().includes(query.toLowerCase()));
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/listings">Listings</Link><Link className="creator-link" href="/admin/reports">Reports & appeals</Link><Link className="creator-link" href="/admin/audit">Audit log</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">TRUST & SAFETY</div><h1 className="library-title">Creator warnings & suspensions</h1><p className="library-subtitle">Record warnings, temporarily suspend creator uploads and publishing, or lift an active suspension. Every action is recorded in the audit log.</p>
 <div className="admin-toolbar"><span>{creators.length} approved creator accounts</span><button className="filter-chip" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 <input className="admin-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search creator name, username, or account ID"/>
 {loading?<p className="admin-message">Loading creator accounts...</p>:<div className="application-list">{visible.map(x=><article className="application-card" key={x.id}><div className="application-top"><div><span className="feature-kind">CREATOR ACCOUNT</span><h2>{x.display_name}</h2><p>@{x.username||"no-username"} · {x.id}</p></div><span className={activeSuspended(x.id)?"status-pill rejected":"status-pill approved"}>{activeSuspended(x.id)?"Suspended":"Active"}</span></div><p className="dashboard-muted">Joined {new Date(x.created_at).toLocaleDateString()} · {events.filter(e=>e.creator_id===x.id).length} moderation records</p><button className="text-link" onClick={()=>{setSelected(x.id);setReason("");setNotice("");}}>{selected===x.id?"Selected":"Manage account"}</button>{selected===x.id&&<div className="appeal-box"><label className="review-note">Reason<textarea rows={3} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Document the policy issue and relevant context (5–2000 characters)."/></label><label className="review-note">Suspension duration<select value={expiry} onChange={e=>setExpiry(e.target.value)}><option value="1">1 day</option><option value="7">7 days</option><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option><option value="0">Indefinite</option></select></label><div className="review-actions"><button className="button secondary" disabled={busy} onClick={()=>void submit("warning")}><AlertTriangle size={15}/> Record warning</button><button className="button reject" disabled={busy} onClick={()=>void submit("suspension")}><ShieldAlert size={15}/> Suspend creator</button>{activeSuspended(x.id)&&<button className="button primary" disabled={busy} onClick={()=>void submit("suspension_lifted")}><ShieldCheck size={15}/> Lift suspension</button>}</div><p className="dashboard-muted">Warnings do not restrict account access. Suspensions block creator uploads and listing submissions. An indefinite suspension remains active until lifted.</p></div>}</article>)}</div>}
 {visible.length===0&&!loading&&<div className="empty-results">No matching creators found.</div>}
 {error&&<p className="form-status" role="alert">{error}</p>}{notice&&<p className="form-status" role="status">{notice}</p>}
 <section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Recent creator moderation history</h2><span className="dashboard-count">{events.length}</span></div>{events.length===0?<p className="dashboard-muted">No warnings or suspensions recorded.</p>:events.slice(0,30).map(e=><article className="dashboard-item" key={e.id}><div><strong>{creators.find(c=>c.id===e.creator_id)?.display_name||"Creator account"} · {e.event_type.replace(/_/g," ")}</strong><small>{new Date(e.created_at).toLocaleString()}{e.expires_at?" · Expires "+new Date(e.expires_at).toLocaleString():""}</small><p>{e.reason}</p></div></article>)}</section>
 <p className="library-disclaimer">Suspension controls apply to creator uploads and new listing submissions; they do not delete published listings or disable ordinary user accounts.</p></section></main>;
}
