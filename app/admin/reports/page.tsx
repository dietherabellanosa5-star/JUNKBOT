"use client";
import { useCallback,useEffect,useState } from "react";
import Link from "next/link";
import { ArrowLeft,RefreshCw,Flag,Copyright,MessageSquare,Check,X } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Report={id:string;listing_id:string;reporter_id:string;reason:string;details:string;status:string;created_at:string};
type CopyrightReport={id:string;listing_id:string;reporter_id:string;work_description:string;details:string;status:string;created_at:string;admin_note:string};
type Appeal={id:string;listing_id:string;creator_id:string;reason:string;status:string;created_at:string;admin_note:string};
export default function AdminReportsPage(){
 const [reports,setReports]=useState<Report[]>([]);const [copyrights,setCopyrights]=useState<CopyrightReport[]>([]);const [appeals,setAppeals]=useState<Appeal[]>([]);
 const [notes,setNotes]=useState<Record<string,string>>({});const [busy,setBusy]=useState("");const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");const supabase=getSupabaseBrowserClient();
  if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in with an administrator account.");setLoading(false);return;}
  const [r,c,a]=await Promise.all([
   supabase.from("reports").select("id,listing_id,reporter_id,reason,details,status,created_at").in("status",["open","reviewing"]).order("created_at",{ascending:true}).limit(100),
   supabase.from("copyright_reports").select("id,listing_id,reporter_id,work_description,details,status,created_at,admin_note").in("status",["open","reviewing"]).order("created_at",{ascending:true}).limit(100),
   supabase.from("creator_appeals").select("id,listing_id,creator_id,reason,status,created_at,admin_note").in("status",["open","reviewing"]).order("created_at",{ascending:true}).limit(100)
  ]);
  if(r.error||c.error||a.error)setError("Could not load all queues. Confirm migration 0011 and administrator permissions.");
  setReports((r.data||[]) as Report[]);setCopyrights((c.data||[]) as CopyrightReport[]);setAppeals((a.data||[]) as Appeal[]);setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 async function decide(kind:"report"|"copyright"|"appeal",id:string,status:string){
  const supabase=getSupabaseBrowserClient();if(!supabase)return;setBusy(id);setError("");setNotice("");
  const fn=kind==="report"?"review_listing_report":kind==="copyright"?"review_copyright_report":"review_creator_appeal";
  const args=kind==="appeal"?{p_appeal_id:id,p_status:status,p_notes:notes[id]||""}:{p_report_id:id,p_status:status,p_notes:notes[id]||""};
  const {error:e}=await supabase.rpc(fn,args);
  if(e)setError(e.message||"Could not save moderation decision.");
  else{setNotice("Moderation decision saved and audited.");if(kind==="report")setReports(v=>status==="reviewing"?v.map(x=>x.id===id?{...x,status}:x):v.filter(x=>x.id!==id));if(kind==="copyright")setCopyrights(v=>status==="reviewing"?v.map(x=>x.id===id?{...x,status}:x):v.filter(x=>x.id!==id));if(kind==="appeal")setAppeals(v=>status==="reviewing"?v.map(x=>x.id===id?{...x,status}:x):v.filter(x=>x.id!==id));}
  setBusy("");
 }
 const note=(id:string)=><label className="review-note">Moderator notes<textarea rows={2} maxLength={2000} value={notes[id]||""} onChange={e=>setNotes(v=>({...v,[id]:e.target.value}))} placeholder="Internal decision notes."/></label>;
 const actions=(kind:"report"|"copyright"|"appeal",id:string)=><div className="review-actions">{(kind==="appeal"?[["reviewing","Mark reviewing"],["accepted","Accept appeal"],["denied","Deny appeal"]]:[["reviewing","Mark reviewing"],["resolved","Resolve"],["dismissed","Dismiss"]]).map(([status,label])=><button key={status} className={"button "+(status==="dismissed"||status==="denied"?"reject":"secondary")} disabled={busy===id} onClick={()=>void decide(kind,id,status)}>{status==="accepted"||status==="resolved"?<Check size={14}/>:status==="denied"||status==="dismissed"?<X size={14}/>:<RefreshCw size={14}/>} {label}</button>)}</div>;
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/listings">Listing moderation</Link><Link className="creator-link" href="/admin/audit">Audit log</Link><Link className="creator-link" href="/admin/creators">Creator controls</Link><Link className="creator-link" href="/admin/uploads">Quarantine</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">TRUST & SAFETY</div><h1 className="library-title">Reports & appeals</h1><p className="library-subtitle">Review community reports, copyright concerns, and creator appeals. Every decision is written to the moderation audit log.</p><div className="admin-toolbar"><span>{reports.length+copyrights.length+appeals.length} active cases</span><button className="filter-chip" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 {loading?<p className="admin-message">Loading moderation queues...</p>:<div className="moderation-queues">
 <section className="dashboard-panel"><div className="dashboard-panel-head"><h2><Flag size={17}/> Content reports</h2><span className="dashboard-count">{reports.length}</span></div>{reports.length===0?<p className="dashboard-muted">No open content reports.</p>:reports.map(x=><article className="application-card" key={x.id}><div className="application-top"><div><span className="feature-kind">LISTING REPORT · {x.reason.replace(/_/g," ")}</span><h3>Listing {x.listing_id.slice(0,8)}</h3><p>Reporter {x.reporter_id.slice(0,8)} · {new Date(x.created_at).toLocaleString()}</p></div><span className="pending-pill">{x.status}</span></div><p className="application-message">{x.details||"No additional details provided."}</p>{note(x.id)}{actions("report",x.id)}</article>)}</section>
 <section className="dashboard-panel"><div className="dashboard-panel-head"><h2><Copyright size={17}/> Copyright concerns</h2><span className="dashboard-count">{copyrights.length}</span></div>{copyrights.length===0?<p className="dashboard-muted">No open copyright concerns.</p>:copyrights.map(x=><article className="application-card" key={x.id}><div className="application-top"><div><span className="feature-kind">COPYRIGHT CONCERN</span><h3>Listing {x.listing_id.slice(0,8)}</h3><p>Reporter {x.reporter_id.slice(0,8)} · {new Date(x.created_at).toLocaleString()}</p></div><span className="pending-pill">{x.status}</span></div><p className="application-message"><strong>Work identified:</strong> {x.work_description}</p><p className="application-message">{x.details}</p>{note(x.id)}{actions("copyright",x.id)}</article>)}</section>
 <section className="dashboard-panel"><div className="dashboard-panel-head"><h2><MessageSquare size={17}/> Creator appeals</h2><span className="dashboard-count">{appeals.length}</span></div>{appeals.length===0?<p className="dashboard-muted">No open creator appeals.</p>:appeals.map(x=><article className="application-card" key={x.id}><div className="application-top"><div><span className="feature-kind">CREATOR APPEAL</span><h3>Listing {x.listing_id.slice(0,8)}</h3><p>Creator {x.creator_id.slice(0,8)} · {new Date(x.created_at).toLocaleString()}</p></div><span className="pending-pill">{x.status}</span></div><p className="application-message">{x.reason}</p>{note(x.id)}{actions("appeal",x.id)}</article>)}</section>
 </div>}
 {error&&<p className="form-status" role="alert">{error}</p>}{notice&&<p className="form-status" role="status">{notice}</p>}
 <p className="library-disclaimer">Copyright concerns are community reports, not formal legal takedown notices. Reviewers should verify claims and follow applicable legal procedures before removing content.</p>
 </section></main>;
}
