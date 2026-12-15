"use client";
import { useState } from "react";
import Link from "next/link";
import { Flag, Send } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

export default function ReportForm({listingId}:{listingId:string}){
 const [open,setOpen]=useState(false);const [copyrightOpen,setCopyrightOpen]=useState(false);const [work,setWork]=useState("");const [copyrightDetails,setCopyrightDetails]=useState("");const [reason,setReason]=useState("other");const [details,setDetails]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
 async function submit(){
  const supabase=getSupabaseBrowserClient();if(!supabase){setMessage("Reporting is unavailable until the site is configured.");return;}
  setBusy(true);setMessage("");
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setMessage("Sign in before reporting content.");setBusy(false);return;}
  const {error}=await supabase.rpc("submit_listing_report",{p_listing_id:listingId,p_reason:reason,p_details:details});
  setMessage(error?error.message:"Report submitted for moderator review.");
  if(!error){setDetails("");setOpen(false);}
  setBusy(false);
 }
 async function submitCopyright(){
  const supabase=getSupabaseBrowserClient();if(!supabase)return;setBusy(true);setMessage("");
  const {data:{user}}=await supabase.auth.getUser();if(!user){setMessage("Sign in before submitting a copyright concern.");setBusy(false);return;}
  const {error}=await supabase.rpc("submit_copyright_report",{p_listing_id:listingId,p_work_description:work,p_details:copyrightDetails});
  setMessage(error?error.message:"Copyright concern sent for review.");if(!error){setWork("");setCopyrightDetails("");setCopyrightOpen(false);}setBusy(false);
 }
 return <section className="report-panel"><div className="dashboard-panel-actions"><button className="text-link" onClick={()=>setOpen(v=>!v)}><Flag size={15}/> Report this listing</button><button className="text-link" onClick={()=>setCopyrightOpen(v=>!v)}><Flag size={15}/> Report a copyright concern</button><Link className="text-link" href="/reports">Track my reports</Link></div>{copyrightOpen&&<div className="report-form"><label>Work you believe is being used</label><input value={work} onChange={e=>setWork(e.target.value)} maxLength={300} placeholder="Name or description of the work"/><label>Details</label><textarea value={copyrightDetails} onChange={e=>setCopyrightDetails(e.target.value)} maxLength={3000} rows={4} placeholder="Explain the concern and where it appears. Do not include private contact details."/><button className="button primary" disabled={busy||work.trim().length<5||copyrightDetails.trim().length<20} onClick={()=>void submitCopyright()}><Send size={15}/>{busy?"Submitting...":"Submit copyright concern"}</button><p className="library-disclaimer">This sends a community concern for review; it is not a formal legal takedown notice.</p></div>}{open&&<div className="report-form"><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="spam">Spam</option><option value="malware_or_unsafe_file">Unsafe or suspicious file</option><option value="copyright">Copyright concern</option><option value="misleading">Misleading description</option><option value="inappropriate">Inappropriate content</option><option value="other">Other</option></select></label><label>Details<textarea value={details} onChange={e=>setDetails(e.target.value)} maxLength={3000} rows={4} placeholder="Describe the issue. Do not include passwords or private information."/></label><button className="button primary" disabled={busy} onClick={()=>void submit()}><Send size={15}/>{busy?"Submitting...":"Submit report"}</button></div>}{message&&<p className="form-status" role="status">{message}</p>}</section>;
}
