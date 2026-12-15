"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Upload, Plus, RefreshCw } from "lucide-react";
import PreviewManager from "./preview-manager";
import { getSupabaseBrowserClient } from "../../../../../lib/supabase/client";

type Version = { id:string; version:string; changelog:string; min_app_version:string|null; created_at:string };
type UploadRow = { id:string; version_id:string; original_filename:string; size_bytes:number; scan_status:string; created_at:string; malware_scan_status:string|null; archive_inspection_status:string|null; scanner_attempts:number|null; scan_completed_at:string|null }; 
function scanLabel(status:string){
  if(status==="clean")return {label:"Approved by scanner",tone:"approved",detail:"Automated checks passed. This file may be included when the listing is approved."};
  if(status==="rejected")return {label:"Rejected",tone:"rejected",detail:"This file did not pass automated checks or was rejected by moderation. Replace it with a corrected file."};
  return {label:"Waiting for scan",tone:"pending",detail:"The file is private and cannot be downloaded while it waits for automated checks."};
}
const MAX_BYTES=50*1024*1024;

export default function ListingVersionsPage(){
  const params=useParams<{id:string}>();
  const listingId=params.id;
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [versions,setVersions]=useState<Version[]>([]);
  const [uploads,setUploads]=useState<UploadRow[]>([]);
  const [version,setVersion]=useState("");
  const [changelog,setChangelog]=useState("");
  const [minVersion,setMinVersion]=useState("");
  const [selectedVersion,setSelectedVersion]=useState("");
  const [file,setFile]=useState<File|null>(null);
  const [savingVersion,setSavingVersion]=useState(false);
  const [uploading,setUploading]=useState(false);

  async function refresh(){
    const supabase=getSupabaseBrowserClient();
    if(!supabase){setError("Supabase is not configured.");setLoading(false);return;}
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setError("Sign in to manage versions.");setLoading(false);return;}
    const {data:listing,error:listingError}=await supabase.from("listings").select("id,status,creator_id").eq("id",listingId).eq("creator_id",user.id).maybeSingle();
    if(listingError||!listing){setError("Listing not found or you do not have permission.");setLoading(false);return;}
    if(!["draft","rejected"].includes(listing.status)){setError("Versions can only be managed while a listing is a draft or rejected.");setLoading(false);return;}
    const [v,f]=await Promise.all([
      supabase.from("listing_versions").select("id,version,changelog,min_app_version,created_at").eq("listing_id",listingId).order("created_at",{ascending:false}),
      supabase.from("listing_files").select("id,version_id,original_filename,size_bytes,scan_status,created_at,malware_scan_status,archive_inspection_status,scanner_attempts,scan_completed_at").eq("listing_id",listingId).order("created_at",{ascending:false})
    ]);
    if(v.error||f.error)setError("Could not load version records. Check database migrations and policies.");
    else{
      const versionRows=(v.data||[]) as Version[];
      setVersions(versionRows);setUploads((f.data||[]) as UploadRow[]);
      if(!selectedVersion&&versionRows[0])setSelectedVersion(versionRows[0].id);
    }
    setLoading(false);
  }
  useEffect(()=>{void refresh();},[listingId]);

  async function addVersion(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");
    const supabase=getSupabaseBrowserClient();if(!supabase){setError("Supabase is not configured.");return;}
    setSavingVersion(true);
    const {data,error:insertError}=await supabase.from("listing_versions").insert({
      listing_id:listingId,version:version.trim(),changelog:changelog.trim(),min_app_version:minVersion.trim()||null
    }).select("id").single();
    setSavingVersion(false);
    if(insertError){setError(insertError.code==="23505"?"That version number already exists for this listing.":"Could not create the version. Check that the listing is still a draft.");return;}
    setVersion("");setChangelog("");setMinVersion("");setSelectedVersion(data.id);
    setNotice("Version created. You can now attach a file to it.");await refresh();
  }

  async function uploadFile(e:FormEvent<HTMLFormElement>){
    e.preventDefault();setError("");setNotice("");
    if(!file){setError("Choose a file first.");return;}
    if(file.size<1||file.size>MAX_BYTES){setError("Choose a file between 1 byte and 50 MB.");return;}
    if(!selectedVersion){setError("Create or select a version first.");return;}
    setUploading(true);
    const body=new FormData();body.set("file",file);body.set("listingId",listingId);body.set("versionId",selectedVersion);
    try{
      const response=await fetch("/api/creator/uploads",{method:"POST",body});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Upload failed.");
      setNotice("Upload stored in private quarantine. It is not downloadable until the scanner approves it.");
      setFile(null);
      const input=document.getElementById("listing-version-file") as HTMLInputElement|null;if(input)input.value="";
      await refresh();
    }catch(err){setError(err instanceof Error?err.message:"Upload failed.");}
    finally{setUploading(false);}
  }

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/creators/dashboard"><ArrowLeft size={16}/> Creator dashboard</Link></header>
    <section className="section apply-section">
      <div className="section-kicker">CREATOR CENTER · VERSION MANAGEMENT</div>
      <h1 className="library-title">Versions & files</h1>
      <p className="library-subtitle">Create version records and upload compatible files into private quarantine.</p>
      {loading?<div className="empty-results">Loading versions...</div>:error&&versions.length===0&&uploads.length===0?<div className="notice-panel">{error}</div>:<>
        <PreviewManager listingId={listingId} />
        <div className="dashboard-panel">
          <div className="dashboard-panel-head"><h2>Create a version</h2></div>
          <form className="creator-form" onSubmit={addVersion}>
            <label>Version number<input required maxLength={40} value={version} onChange={e=>setVersion(e.target.value)} placeholder="1.0.0"/></label>
            <label>Changelog<textarea rows={4} maxLength={4000} value={changelog} onChange={e=>setChangelog(e.target.value)} placeholder="What changed in this release?"/></label>
            <label>Minimum app/viewer version <span>Optional</span><input maxLength={40} value={minVersion} onChange={e=>setMinVersion(e.target.value)} placeholder="1.0.0"/></label>
            <button className="button primary" disabled={savingVersion}><Plus size={16}/>{savingVersion?"Creating...":"Create version"}</button>
          </form>
        </div>
        <div className="dashboard-panel">
          <div className="dashboard-panel-head"><h2>Upload a version file</h2></div>
          <form className="creator-form" onSubmit={uploadFile}>
            <label>Version<select required value={selectedVersion} onChange={e=>setSelectedVersion(e.target.value)}><option value="">Select a version</option>{versions.map(v=><option key={v.id} value={v.id}>{v.version}</option>)}</select></label>
            <label>File <span>ZIP, MCPACK, MCADDON, MCWORLD, RBXM, RBXMX, RBXL, RBXLX, LUA, LUAU, PNG, JPG, WEBP, OGG, MP3, WAV, GLB · maximum 50 MB</span><input id="listing-version-file" type="file" required onChange={e=>setFile(e.target.files?.[0]||null)}/></label>
            {file&&<p className="dashboard-muted">Selected: {file.name} · {(file.size/1024/1024).toFixed(2)} MB</p>}
            <button className="button primary" disabled={uploading||!file||!selectedVersion}><Upload size={16}/>{uploading?"Uploading...":"Upload to quarantine"}</button>
          </form>
        </div>
        <div className="dashboard-panel">
          <div className="dashboard-panel-head"><h2>Existing versions and uploads</h2><button className="button secondary" type="button" onClick={()=>{setLoading(true);void refresh();}}><RefreshCw size={14}/> Refresh</button></div>
          {versions.length===0?<p className="dashboard-muted">No versions created yet.</p>:<div className="dashboard-list">{versions.map(v=><article className="dashboard-item" key={v.id}><div><strong>Version {v.version}</strong><small>{v.changelog||"No changelog provided"} · {new Date(v.created_at).toLocaleDateString()}</small></div><span className="status-pill pending">{uploads.filter(f=>f.version_id===v.id).length} files</span></article>)}</div>}
          {uploads.length>0&&<div className="dashboard-list">{uploads.map(f=>{const scan=scanLabel(f.scan_status);return <article className="dashboard-item" key={f.id}><div><strong>{f.original_filename}</strong><small>{(f.size_bytes/1024/1024).toFixed(2)} MB · Uploaded {new Date(f.created_at).toLocaleDateString()}</small><small>{scan.detail}</small>{f.scan_status==="clean"&&<small>Malware: {f.malware_scan_status||"verified"} · Archive: {f.archive_inspection_status||"not required"}{f.scan_completed_at?" · Checked "+new Date(f.scan_completed_at).toLocaleString():""}</small>}{f.scan_status==="quarantined"&&<small>Scan attempts: {f.scanner_attempts??0} of 5</small>}</div><span className={"status-pill "+scan.tone}>{scan.label}</span></article>})}</div>}
        </div>
      </>}
      {error&&versions.length>0&&<p className="form-status" role="alert">{error}</p>}
      {notice&&<p className="form-status" role="status">{notice}</p>}
      <p className="library-disclaimer">Files remain private and quarantined. This page does not approve scans, submit listings, or publish downloads. The scanner must be deployed and verified separately.</p>
    </section>
  </main>;
}
