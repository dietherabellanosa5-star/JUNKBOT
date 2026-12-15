"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock3, ShieldCheck, XCircle, FileText, Plus, Layers } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Application = { id:string; display_name:string; status:"pending"|"approved"|"rejected"; reviewer_note:string|null; created_at:string };
type Listing = { id:string; title:string; slug:string; status:string; updated_at:string };

export default function CreatorDashboardPage(){
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [role,setRole]=useState("user");
  const [applications,setApplications]=useState<Application[]>([]);
  const [listings,setListings]=useState<Listing[]>([]);

  useEffect(()=>{
    let active=true;
    async function load(){
      const supabase=getSupabaseBrowserClient();
      if(!supabase){if(active){setError("Supabase is not configured yet.");setLoading(false);}return;}
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user){if(active){setError("Sign in to view your creator dashboard.");setLoading(false);}return;}
      const [profileResult,applicationResult,listingResult]=await Promise.all([
        supabase.from("profiles").select("role").eq("id",user.id).maybeSingle(),
        supabase.from("creator_applications").select("id,display_name,status,reviewer_note,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
        supabase.from("listings").select("id,title,slug,status,updated_at").eq("creator_id",user.id).order("updated_at",{ascending:false})
      ]);
      if(!active)return;
      if(profileResult.error||applicationResult.error||listingResult.error){setError("Could not load all dashboard information. Confirm the database migrations and access policies are installed.");}
      else{setRole(profileResult.data?.role||"user");setApplications((applicationResult.data||[]) as Application[]);setListings((listingResult.data||[]) as Listing[]);}
      setLoading(false);
    }
    void load();
    return ()=>{active=false;};
  },[]);

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Back home</Link></header>
    <section className="section creator-dashboard">
      <div className="section-kicker">CREATOR CENTER</div>
      <h1 className="library-title">Your dashboard</h1>
      <p className="library-subtitle">Track your creator application and manage your published work.</p>
      {loading?<div className="empty-results">Loading your dashboard...</div>:error?<div className="notice-panel">{error}</div>:<>
        <div className="dashboard-role"><ShieldCheck size={18}/><span>Account role: <strong>{role}</strong></span></div>
        <div className="dashboard-columns">
          <section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Creator applications</h2><Link className="text-link" href="/creators/apply">Apply</Link></div>
            {applications.length===0?<p className="dashboard-muted">You have not submitted an application yet.</p>:<div className="dashboard-list">{applications.map(app=><article className="dashboard-item" key={app.id}><div><strong>{app.display_name}</strong><small>Submitted {new Date(app.created_at).toLocaleDateString()}</small>{app.reviewer_note&&<p>Reviewer note: {app.reviewer_note}</p>}</div><span className={"status-pill "+app.status}>{app.status==="approved"?<ShieldCheck size={13}/>:app.status==="rejected"?<XCircle size={13}/>:<Clock3 size={13}/>} {app.status}</span></article>)}</div>}
          </section>
          <section className="dashboard-panel"><div className="dashboard-panel-head"><h2>Your listings</h2><div className="dashboard-panel-actions"><span className="dashboard-count">{listings.length}</span>{(role==="creator"||role==="admin")&&<Link className="text-link" href="/creators/listings/new"><Plus size={14}/> New listing</Link>}</div></div>
            {role!=="creator"&&role!=="admin"?<p className="dashboard-muted">Publishing tools unlock after your creator application is approved.</p>:listings.length===0?<p className="dashboard-muted">No listings yet. Create your first private draft to get started.</p>:<div className="dashboard-list">{listings.map(item=><article className="dashboard-item" key={item.id}><div><strong>{item.title}</strong><small>Updated {new Date(item.updated_at).toLocaleDateString()}</small>{["draft","rejected"].includes(item.status)&&<div className="dashboard-panel-actions"><Link className="text-link" href={"/creators/listings/"+item.id+"/edit"}>Edit listing</Link><Link className="text-link" href={"/creators/listings/"+item.id+"/versions"}><Layers size={14}/> Versions & files</Link></div> }</div><span className="status-pill pending"><FileText size={13}/>{item.status.replace("_"," ")}</span></article>)}</div>}
          </section>
        </div>
      </>}
      <p className="library-disclaimer">This dashboard reads only your own application and listing records. It does not grant creator permissions or publish files.</p>
    </section>
  </main>;
}
