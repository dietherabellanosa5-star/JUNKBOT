"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, ShieldAlert, Trash2, FileArchive, FileAudio, FileImage, Box } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

type Upload = {
 id:string; listing_id:string; version_id:string; original_filename:string; mime_type:string;
 size_bytes:number; sha256:string|null; scan_status:string; created_at:string;
 malware_scan_status:string|null; archive_inspection_status:string|null;
 scan_engine:string|null; scan_engine_version:string|null; scan_completed_at:string|null;
 scanner_attempts:number; scanner_last_error:string|null; scanner_claimed_at:string|null;
 listings:{title:string;slug:string;creator_id:string}|null;
 listing_versions:{version:string}|null;
};
function formatBytes(n:number){return n<1024? n+" B":n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(1)+" MB";}
function FileIcon({type}:{type:string}){if(type.startsWith("image/"))return <FileImage/>;if(type.startsWith("audio/"))return <FileAudio/>;if(type==="model/gltf-binary")return <Box/>;return <FileArchive/>;}
export default function AdminUploadsPage(){
 const [items,setItems]=useState<Upload[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [notice,setNotice]=useState("");const [busy,setBusy]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");const supabase=getSupabaseBrowserClient();
  if(!supabase){setError("Supabase is not configured. Add the project URL and public anon key.");setLoading(false);return;}
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setError("Sign in with an administrator account to access this page.");setLoading(false);return;}
  const response=await fetch("/api/admin/uploads",{cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)setError(payload.error||"Could not load upload queue.");
  else setItems(payload.items||[]);
  setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 async function reject(item:Upload){
  if(!window.confirm("Reject this upload and remove its private stored file?"))return;
  setBusy(item.id);setError("");setNotice("");
  const response=await fetch("/api/admin/uploads",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({fileId:item.id})});
  const payload=await response.json().catch(()=>({}));
  if(payload.success){setNotice(payload.warning||payload.message||"Upload rejected.");await load();}
  else if(!response.ok)setError(payload.error||"Could not remove this upload.");
  setBusy("");
 }
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="dashboard-panel-actions"><Link className="creator-link" href="/admin/listings">Listing moderation</Link><Link className="creator-link" href="/admin/reports">Reports & appeals</Link><Link className="creator-link" href="/admin/review">Creator applications</Link><Link className="creator-link" href="/"><ArrowLeft size={16}/> Home</Link></div></header><section className="section admin-section"><div className="section-kicker">PLATFORM ADMINISTRATION</div><h1 className="library-title">Upload quarantine</h1><p className="library-subtitle">Inspect submitted file metadata. Quarantined files remain private and are never downloadable.</p><div className="admin-toolbar"><span>Showing {items.length} files (maximum 100)</span><button className="filter-chip" onClick={()=>void load()}><RefreshCw size={14}/> Refresh</button></div>
 {loading?<p className="admin-message">Loading upload queue...</p>:error?<div className="notice-panel admin-error"><ShieldAlert size={19}/><p>{error}</p></div>:items.length===0?<div className="empty-results">No quarantined or rejected uploads.</div>:<div className="application-list">{items.map(item=><article className="application-card upload-card" key={item.id}><div className="application-top"><div className="upload-file-title"><FileIcon type={item.mime_type}/><div><span className="feature-kind">{item.mime_type}</span><h2>{item.original_filename}</h2></div></div><span className={item.scan_status==="rejected"?"rejected-pill":"pending-pill"}>{item.scan_status}</span></div><div className="upload-meta"><span>{formatBytes(Number(item.size_bytes))}</span><span>Version {item.listing_versions?.version||"—"}</span><span>{new Date(item.created_at).toLocaleString()}</span></div><p className="upload-listing">Listing: <strong>{item.listings?.title||"Unknown listing"}</strong></p><p className="upload-hash">SHA-256: {item.sha256||"Not recorded"}</p><div className="upload-meta"><span>Malware: {item.malware_scan_status||"not started"}</span><span>Archive: {item.archive_inspection_status||"not started"}</span><span>Attempts: {item.scanner_attempts??0}/5</span><span>Scanner lease: {item.scanner_claimed_at?(Date.now()-new Date(item.scanner_claimed_at).getTime()<15*60*1000?"Active":"Expired"):"None"}</span></div>{item.scan_engine&&<p className="upload-hash">Scanner: {item.scan_engine} {item.scan_engine_version||""}{item.scan_completed_at? " · "+new Date(item.scan_completed_at).toLocaleString():""}</p>}{item.scanner_last_error&&<div className="notice-panel admin-error"><ShieldAlert size={16}/><p>Scanner detail: {item.scanner_last_error}</p></div>}{item.scan_status==="quarantined"&&<div className="upload-warning"><ShieldAlert size={16}/><span>This file remains private and unavailable for download until the scanner records a valid clean result. An error requires operator investigation.</span></div>}<div className="review-actions"><button disabled={busy===item.id} className="button reject" onClick={()=>void reject(item)}><Trash2 size={16}/>{busy===item.id?"Removing...":item.scan_status==="rejected"?"Retry file removal":"Reject & remove file"}</button></div></article>)}</div>}
 {notice&&<p className="form-status">{notice}</p>}
 </section></main>;
}
