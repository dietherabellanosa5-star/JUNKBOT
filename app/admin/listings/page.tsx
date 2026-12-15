"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ShieldAlert, Check, X } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Listing={id:string;title:string;slug:string;description:string;short_description:string;compatibility:string;supported_platforms:string[];creator_id:string;created_at:string};
type Profile={id:string;display_name:string;username:string|null};
type Version={id:string;listing_id:string;version:string;changelog:string};
type FileRow={id:string;listing_id:string;version_id:string;original_filename:string;size_bytes:number;scan_status:string;malware_scan_status:string;archive_inspection_status:string;scan_engine:string|null;scan_engine_version:string|null;scan_completed_at:string|null};
export default function AdminListingsPage(){
 const [items,setItems]=useState<Listing[]>([]);const [profiles,setProfiles]=useState<Record<string,Profile>>({});const [versions,setVersions]=useState<Version[]>([]);const [files,setFiles]=useState<FileRow[]>([]);
 const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [reasons,setReasons]=useState<Record<string,string>>({});const [busy,setBusy]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");const supabase=getSupabaseBrowserClient();
  if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in with an administrator account.");setLoading(false);return;}
  const {data:rows,error:queryError}=await supabase.from("listings").select("id,title,slug,description,short_description,compatibility,supported_platforms,creator_id,created_at").eq("status","pending_review").order("created_at",{ascending:true});
  if(queryError){setError("Could not load pending listings. Check admin permissions and migration 0010.");setLoading(false);return;}
  const listings=(rows||[]) as Listing[];setItems(listings);
  const ids=listings.map(x=>x.id);const creatorIds=[...new Set(listings.map(x=>x.creator_id))];
  if(ids.length){
   const [p,v,f]=await Promise.all([
    supabase.from("profiles").select("id,display_name,username").in("id",creatorIds),
    supabase.from("listing_versions").select("id,listing_id,version,changelog").in("listing_id",ids).order("created_at",{ascending:true}),
    supabase.from("listing_files").select("id,listing_id,version_id,original_filename,size_bytes,scan_status,malware_scan_status,archive_inspection_status,scan_engine,scan_engine_version,scan_completed_at").in("listing_id",ids).order("created_at",{ascending:true})
   ]);
   if(p.error||v.error||f.error)setError("Some review details could not be loaded. Check the admin RLS policies.");
   setProfiles(Object.fromEntries(((p.data||[]) as Profile[]).map(x=>[x.id,x])));setVersions((v.data||[]) as Version[]);setFiles((f.data||[]) as FileRow[]);
  }else{setProfiles({});setVersions([]);setFiles([]);}
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 async function decide(id:string,decision:"published"|"rejected"){
  const supabase=getSupabaseBrowserClient();if(!supabase)return;
  if(decision==="rejected"&&!reasons[id]?.trim()){setError("Add a rejection reason before rejecting a listing.");return;}
  setBusy(id);setError("");setNotice("");
  const {error:rpcError}=await supabase.rpc("moderate_listing",{p_listing_id:id,p_decision:decision,p_reason:reasons[id]||""});
  if(rpcError)setError(rpcError.message||"Moderation action failed. Confirm migration 0010 and admin role.");
  else{setNotice(decision==="published"?"Listing published.":"Listing rejected and returned to its creator.");setItems(old=>old.filter(x=>x.id!==id));}
  setBusy(""); 
 }
 const ready=(id:string)=>{const rows=files.filter(f=>f.listing_id===id&&f.scan_status!=="rejected");return rows.length>0&&rows.every(f=>f.scan_status==="clean"&&f.malware_scan_status==="clean"&&!!f.scan_engine&&!!f.scan_engine_version&&!!f.scan_completed_at&&((/\.(zip|mcpack|mcaddon)$/i.test(f.original_filename)&&f.archive_inspection_status==="passed")||(!/\.(zip|mcpack|mcaddon)$/i.test(f.original_filename)&&f.archive_inspection_status==="not_required")));};
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/uploads">Upload quarantine</Link><Link className="creator-link" href="/admin/reports">Reports & appeals</Link><Link className="creator-link" href="/admin/audit">Audit log</Link><Link className="creator-link" href="/admin/creators">Creator controls</Link><Link className="creator-link" href="/admin/review">Creator applications</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">PLATFORM ADMINISTRATION</div><h1 className="library-title">Listing moderation</h1><p className="library-subtitle">Review creator submissions, compatibility details, version records, and scanner attestations.</p><div className="admin-toolbar"><span>{items.length} pending listings</span><button className="filter-chip" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 {loading?<p className="admin-message">Loading submissions...</p>:error&&items.length===0?<div className="notice-panel admin-error"><ShieldAlert size={19}/><p>{error}</p></div>:items.length===0?<div className="empty-results">No listings are waiting for review.</div>:<div className="application-list">{items.map(item=>{const itemVersions=versions.filter(v=>v.listing_id===item.id);const itemFiles=files.filter(f=>f.listing_id===item.id);return <article className="application-card" key={item.id}><div className="application-top"><div><span className="feature-kind">SUBMITTED LISTING</span><h2>{item.title}</h2><p>By {profiles[item.creator_id]?.display_name||"Creator"} · {new Date(item.created_at).toLocaleDateString()}</p></div><span className="pending-pill">Pending review</span></div><p className="application-message">{item.short_description}</p><p className="application-message">{item.description}</p><div className="upload-meta"><span>{item.compatibility.replace(/_/g," ")}</span><span>{item.supported_platforms.join(", ")||"Platforms not specified"}</span><span>{itemVersions.length} versions</span><span>{itemFiles.length} files</span></div>{itemVersions.map(v=><div className="moderation-version" key={v.id}><strong>Version {v.version}</strong><p>{v.changelog||"No changelog"}</p>{itemFiles.filter(f=>f.version_id===v.id).map(f=><div className="moderation-file" key={f.id}><span>{f.original_filename} · {(f.size_bytes/1048576).toFixed(2)} MB</span><span className={f.scan_status==="clean"?"scan-clean":"scan-pending"}>{f.scan_status} / {f.malware_scan_status} / {f.archive_inspection_status}</span><small>{f.scan_engine?f.scan_engine+" "+(f.scan_engine_version||""):"No scanner attestation"}{f.scan_completed_at?" · "+new Date(f.scan_completed_at).toLocaleString():""}</small></div>)}</div>)}<div className={ready(item.id)?"upload-warning scan-ready":"upload-warning"}><ShieldAlert size={16}/><span>{ready(item.id)?"All files have valid clean scan attestations. Check content and compatibility before publishing.":"Publishing is blocked until every file has a valid clean malware and required archive scan attestation."}</span></div><label className="review-note">Decision note / rejection reason<textarea rows={2} maxLength={1000} value={reasons[item.id]||""} onChange={e=>setReasons(old=>({...old,[item.id]:e.target.value}))} placeholder="Explain the decision or required changes."/></label><div className="review-actions"><button disabled={busy===item.id||!ready(item.id)} className="button primary" onClick={()=>void decide(item.id,"published")}><Check size={16}/>{busy===item.id?"Saving...":"Approve & publish"}</button><button disabled={busy===item.id||!reasons[item.id]?.trim()} className="button reject" onClick={()=>void decide(item.id,"rejected")}><X size={16}/>Reject listing</button></div></article>})}</div>}
 {error&&items.length>0&&<p className="form-status" role="alert">{error}</p>}{notice&&<p className="form-status" role="status">{notice}</p>}
 </section></main>;
}
