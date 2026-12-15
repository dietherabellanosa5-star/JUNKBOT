"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock3, ShieldCheck, XCircle, FileText, Plus, Layers, Send } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Application = { id:string; display_name:string; status:"pending"|"approved"|"rejected"; reviewer_note:string|null; created_at:string };
type Listing = { id:string; title:string; slug:string; status:string; updated_at:string; rejection_reason:string|null };
type Appeal = {id:string;listing_id:string;reason:string;status:string;admin_note:string;created_at:string};
type ModerationEvent = {id:string;event_type:"warning"|"suspension"|"suspension_lifted";reason:string;expires_at:string|null;created_at:string};

export default function CreatorDashboardPage(){
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [role,setRole]=useState("user");
  const [applications,setApplications]=useState<Application[]>([]);
  const [listings,setListings]=useState<Listing[]>([]);
  const [appeals,setAppeals]=useState<Appeal[]>([]);
  const [moderationEvents,setModerationEvents]=useState<ModerationEvent[]>([]);
  const [appealReasons,setAppealReasons]=useState<Record<string,string>>({});
  const [submitting,setSubmitting]=useState("");

  const load=useCallback(async()=>{
    const supabase=getSupabaseBrowserClient();
    if(!supabase){setError("Supabase is not configured yet.");setLoading(false);return;}
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setError("Sign in to view your creator dashboard.");setLoading(false);return;}
    const [profileResult,applicationResult,listingResult,appealResult,moderationResult]=await Promise.all([
      supabase.from("profiles").select("role").eq("id",user.id).maybeSingle(),
      supabase.from("creator_applications").select("id,display_name,status,reviewer_note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
      supabase.from("listings").select("id,title,slug,status,updated_at,rejection_reason").eq("creator_id",user.id).order("updated_at",{ascending:false}),
      supabase.from("creator_appeals").select("id,listing_id,reason,status,admin_note,created_at").eq("creator_id",user.id).order("created_at",{ascending:false}),
      supabase.from("creator_moderation_events").select("id,event_type,reason,expires_at,created_at").eq("creator_id",user.id).order("created_at",{ascending:false}).limit(50)
    ]);
    if(profileResult.error||applicationResult.error||listingResult.error||appealResult.error||moderationResult.error)setError("Could not load all dashboard information. Confirm the database migrations and access policies are installed.");
    else{setRole(profileResult.data?.role||"user");setApplications((applicationResult.data||[]) as Application[]);setListings((listingResult.data||[]) as Listing[]);setAppeals((appealResult.data||[]) as Appeal[]);setModerationEvents((moderationResult.data||[]) as ModerationEvent[]);setError("");}
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  async function submitAppeal(id:string){
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in before submitting an appeal.");return;}
    const reason=appealReasons[id]||"";if(reason.trim().length<20){setError("Appeals need at least 20 characters explaining the decision you want reviewed.");return;}
    setSubmitting("appeal-"+id);setError("");setNotice("");
    const {error:appealError}=await supabase.from("creator_appeals").insert({listing_id:id,creator_id:user.id,reason});
    if(appealError)setError(appealError.message||"Could not submit appeal. You may already have an open appeal.");
    else{setNotice("Appeal submitted for administrator review.");setAppealReasons(old=>({...old,[id]:""}));const {data}=await supabase.from("creator_appeals").select("id,listing_id,reason,status,admin_note,created_at").eq("creator_id",user.id).order("created_at",{ascending:false});setAppeals((data||[]) as Appeal[]);}
    setSubmitting("");
  }

  async function submitListing(id:string){
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    setSubmitting(id);setError("");setNotice("");
    const {error:submitError}=await supabase.rpc("submit_listing_for_review",{p_listing_id:id});
    if(submitError){setError(submitError.message||"Submission failed. Confirm migration 0010 is installed and all files passed scanning.");}
    else{setNotice("Listing submitted for administrator review. It is not public until approved.");setListings(old=>old.map(item=>item.id===id?{...item,status:"pending_review"}:item));}
    setSubmitting("");
  }

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Back home</Link></header>
    <section className="section creator-dashboard">
      <div className="section-kicker">CREATOR CENTER</div>
      <h1 className="library-title">Your dashboard</h1>
      <p className="library-subtitle">Track your creator application and manage your listings.</p><div className="dashboard-panel-actions"><Link className="text-link" href="/creators/profile/edit">Edit public creator profile</Link></div>
      {loading?<div className="empty-results">Loading your dashboard...</div>:error&&listings.length===0&&applications.length===0?<div className="notice-panel">{error}</div>:<>
        <div className="dashboard-role"><ShieldCheck size={18}/><span>Account role: <strong>{role}</strong></span></div>
        {moderationEvents.length>0&&<section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Account notices</h2><span className="dashboard-count">{moderationEvents.length}</span></div>{moderationEvents.map(event=><article className="dashboard-item" key={event.id}><div><strong>{event.event_type==="warning"?"Creator warning":event.event_type==="suspension"?"Creator suspension":"Suspension lifted"}</strong><small>{new Date(event.created_at).toLocaleString()}{event.expires_at?" · Expires "+new Date(event.expires_at).toLocaleString():""}</small><p>{event.reason}</p></div><span className={"status-pill "+(event.event_type==="suspension"?"rejected":event.event_type==="warning"?"pending":"approved")}>{event.event_type.replace(/_/g," ")}</span></article>)}</section>}
        {moderationEvents.some(event=>event.event_type==="suspension"&&(!event.expires_at||new Date(event.expires_at)>new Date())&&!moderationEvents.some(lift=>lift.event_type==="suspension_lifted"&&new Date(lift.created_at)>new Date(event.created_at)))&&<div className="notice-panel admin-error"><strong>Creator account restriction</strong><p>Your account has an active suspension. New uploads and listing submissions are disabled until the suspension expires or is lifted.</p></div>}
        <div className="dashboard-columns">
          <section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Creator applications</h2><Link className="text-link" href="/creators/apply">Apply</Link></div>
            {applications.length===0?<p className="dashboard-muted">You have not submitted an application yet.</p>:<div className="dashboard-list">{applications.map(app=><article className="dashboard-item" key={app.id}><div><strong>{app.display_name}</strong><small>Submitted {new Date(app.created_at).toLocaleDateString()}</small>{app.reviewer_note&&<p>Reviewer note: {app.reviewer_note}</p>}</div><span className={"status-pill "+app.status}>{app.status==="approved"?<ShieldCheck size={13}/>:app.status==="rejected"?<XCircle size={13}/>:<Clock3 size={13}/>} {app.status}</span></article>)}</div>}
          </section>
          <section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Your listings</h2><div className="dashboard-panel-actions"><span className="dashboard-count">{listings.length}</span>{(role==="creator"||role==="admin")&&<Link className="text-link" href="/creators/listings/new"><Plus size={14}/> New listing</Link>}</div></div>
            {role!=="creator"&&role!=="admin"?<p className="dashboard-muted">Publishing tools unlock after your creator application is approved.</p>:listings.length===0?<p className="dashboard-muted">No listings yet. Create your first private draft to get started.</p>:<div className="dashboard-list">{listings.map(item=><article className="dashboard-item" key={item.id}><div><strong>{item.title}</strong><small>Updated {new Date(item.updated_at).toLocaleDateString()}</small>{item.status==="rejected"&&item.rejection_reason&&<p className="listing-rejection-note">Moderator feedback: {item.rejection_reason}</p>}{["rejected","removed"].includes(item.status)&&<div className="appeal-box"><strong>Appeal this decision</strong>{appeals.filter(a=>a.listing_id===item.id).map(a=><p className="dashboard-muted" key={a.id}>Appeal: {a.status}{a.admin_note?" · "+a.admin_note:""}</p>)}{!appeals.some(a=>a.listing_id===item.id&&["open","reviewing"].includes(a.status))&&<><textarea rows={3} maxLength={3000} value={appealReasons[item.id]||""} onChange={e=>setAppealReasons(old=>({...old,[item.id]:e.target.value}))} placeholder="Explain why you believe this decision should be reviewed (20–3000 characters)."/><button className="text-link dashboard-submit" disabled={submitting==="appeal-"+item.id||((appealReasons[item.id]||"").trim().length<20)} onClick={()=>void submitAppeal(item.id)}><Send size={14}/>{submitting==="appeal-"+item.id?"Submitting appeal...":"Submit appeal"}</button></>}</div> }{["rejected","removed"].includes(item.status)&&<Link className="text-link" href={`/creators/listings/${item.id}/appeal`}>Open appeal page</Link>}{["draft","rejected"].includes(item.status)&&<div className="dashboard-panel-actions"><Link className="text-link" href={"/creators/listings/"+item.id+"/edit"}>Edit listing</Link><Link className="text-link" href={"/creators/listings/"+item.id+"/versions"}><Layers size={14}/> Versions & files</Link><button className="text-link dashboard-submit" disabled={submitting===item.id} onClick={()=>void submitListing(item.id)}><Send size={14}/>{submitting===item.id?"Submitting...":"Submit for review"}</button></div>}</div><span className={"status-pill "+(item.status==="published"?"approved":item.status==="rejected"?"rejected":"pending")}><FileText size={13}/>{item.status.replace("_"," ")}</span></article>)}</div>}
          </section>
        </div>
      </>}
      {error&&!(listings.length===0&&applications.length===0)&&<p className="form-status" role="alert">{error}</p>}
      {notice&&<p className="form-status" role="status">{notice}</p>}
      <p className="library-disclaimer">Submission checks require version files with valid clean scan attestations. Only administrators can publish a listing. Appeals are available for rejected or removed listings.</p>
    </section>
  </main>;
}
