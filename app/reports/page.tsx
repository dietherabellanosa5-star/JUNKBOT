"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,Flag,RefreshCw,Clock3,CheckCircle2,XCircle,Copyright} from "lucide-react";
import {getSupabaseBrowserClient} from "../../lib/supabase/client";

type CaseRow={id:string;listing_id:string;status:string;created_at:string;details:string;reason?:string;work_description?:string;admin_note?:string};
function StatusIcon({status}:{status:string}){
 if(status==="resolved"||status==="accepted")return <CheckCircle2 size={15}/>;
 if(status==="dismissed"||status==="denied")return <XCircle size={15}/>;
 return <Clock3 size={15}/>;
}
export default function MyReportsPage(){
 const [reports,setReports]=useState<CaseRow[]>([]);
 const [copyrights,setCopyrights]=useState<CaseRow[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  const supabase=getSupabaseBrowserClient();
  if(!supabase){setError("The reporting service is not configured.");setLoading(false);return;}
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user){setError("Sign in to view reports you have submitted.");setReports([]);setCopyrights([]);setLoading(false);return;}
  const [r,c]=await Promise.all([
   supabase.from("reports").select("id,listing_id,reason,details,status,created_at").eq("reporter_id",user.id).order("created_at",{ascending:false}).limit(100),
   supabase.from("copyright_reports").select("id,listing_id,work_description,details,status,created_at,admin_note").eq("reporter_id",user.id).order("created_at",{ascending:false}).limit(100)
  ]);
  if(r.error||c.error)setError("Could not load your reports. Confirm migration 0011 and your account permissions.");
  setReports((r.data||[]) as CaseRow[]);setCopyrights((c.data||[]) as CaseRow[]);setLoading(false);
 },[]);
 useEffect(()=>{void load();},[load]);
 const statusClass=(status:string)=>status==="resolved"||status==="accepted"?"approved":status==="dismissed"||status==="denied"?"rejected":"pending";
 const row=(item:CaseRow,kind:"report"|"copyright")=><article className="dashboard-item" key={item.id}><div><strong>{kind==="report"?"Content report":"Copyright concern"} · {kind==="report"?(item.reason||"other").replace(/_/g," "):item.work_description}</strong><small>Submitted {new Date(item.created_at).toLocaleString()} · Listing {item.listing_id.slice(0,8)}</small><p>{item.details}</p>{item.admin_note&&<p className="dashboard-muted">Moderator response: {item.admin_note}</p>}</div><span className={"status-pill "+statusClass(item.status)}><StatusIcon status={item.status}/>{item.status}</span></article>;
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/library"><ArrowLeft size={16}/> Back to library</Link></header><section className="section"><div className="section-kicker">TRUST & SAFETY</div><h1 className="library-title">My reports</h1><p className="library-subtitle">Track the status of content reports and copyright concerns you have submitted.</p><div className="admin-toolbar"><span>{reports.length+copyrights.length} submitted cases</span><button className="filter-chip" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> Refresh</button></div>{loading?<div className="empty-results">Loading your reports...</div>:<><section className="dashboard-panel"><div className="dashboard-panel-head"><h2><Flag size={17}/> Content reports</h2><span className="dashboard-count">{reports.length}</span></div>{reports.length?reports.map(item=>row(item,"report")):<p className="dashboard-muted">You have not submitted any content reports.</p>}</section><section className="dashboard-panel"><div className="dashboard-panel-head"><h2><Copyright size={17}/> Copyright concerns</h2><span className="dashboard-count">{copyrights.length}</span></div>{copyrights.length?copyrights.map(item=>row(item,"copyright")):<p className="dashboard-muted">You have not submitted any copyright concerns.</p>}</section></>}{error&&<p className="form-status" role="alert">{error}</p>}<p className="library-disclaimer">Reports are reviewed by JunkBot moderators. A submitted report does not automatically remove a listing. Copyright concerns are not formal legal takedown notices.</p></section></main>;
}
