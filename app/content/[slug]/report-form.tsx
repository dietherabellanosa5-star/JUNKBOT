"use client";
import { useState } from "react";
import { Flag, Send } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../lib/supabase/client";

export default function ReportForm({listingId}:{listingId:string}){
 const [open,setOpen]=useState(false);const [reason,setReason]=useState("other");const [details,setDetails]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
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
 return <section className="report-panel"><button className="text-link" onClick={()=>setOpen(v=>!v)}><Flag size={15}/> Report this listing</button>{open&&<div className="report-form"><label>Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="spam">Spam</option><option value="malware_or_unsafe_file">Unsafe or suspicious file</option><option value="copyright">Copyright concern</option><option value="misleading">Misleading description</option><option value="inappropriate">Inappropriate content</option><option value="other">Other</option></select></label><label>Details<textarea value={details} onChange={e=>setDetails(e.target.value)} maxLength={3000} rows={4} placeholder="Describe the issue. Do not include passwords or private information."/></label><button className="button primary" disabled={busy} onClick={()=>void submit()}><Send size={15}/>{busy?"Submitting...":"Submit report"}</button></div>}{message&&<p className="form-status" role="status">{message}</p>}</section>;
}
