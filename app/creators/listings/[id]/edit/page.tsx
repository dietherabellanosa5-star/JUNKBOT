"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Save, Plus } from "lucide-react";
import { getSupabaseBrowserClient } from "../../../../../lib/supabase/client";

type Category = { id: string; name: string };
type Listing = { id: string; creator_id: string; category_id: string | null; title: string; short_description: string; description: string; compatibility: string; supported_platforms: string[]; status: string };
const compatibilityOptions = [
  { value: "junkbot_viewer", label: "JunkBot Viewer" },
  { value: "roblox_studio_asset", label: "Roblox Studio asset" },
  { value: "external_resource", label: "External resource" },
  { value: "documentation", label: "Documentation" },
];
function makeSlug(value: string) { return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80); }

export default function EditCreatorListingPage() {
  const params = useParams<{ id: string }>();
  const listingId = params.id;
  const [categories,setCategories]=useState<Category[]>([]);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [status,setStatus]=useState("");
  const [title,setTitle]=useState("");
  const [shortDescription,setShortDescription]=useState("");
  const [description,setDescription]=useState("");
  const [categoryId,setCategoryId]=useState("");
  const [compatibility,setCompatibility]=useState("junkbot_viewer");
  const [platforms,setPlatforms]=useState("");

  useEffect(()=>{
    let active=true;
    async function load(){
      const supabase=getSupabaseBrowserClient();
      if(!supabase){if(active){setError("Supabase is not configured yet.");setLoading(false);}return;}
      const {data:{user}}=await supabase.auth.getUser();
      if(!user){if(active){setError("Sign in to edit this listing.");setLoading(false);}return;}
      const [profileResult,listingResult,categoryResult]=await Promise.all([
        supabase.from("profiles").select("role").eq("id",user.id).maybeSingle(),
        supabase.from("listings").select("id,creator_id,category_id,title,short_description,description,compatibility,supported_platforms,status").eq("id",listingId).eq("creator_id",user.id).maybeSingle(),
        supabase.from("categories").select("id,name").eq("is_active",true).order("sort_order")
      ]);
      if(!active)return;
      if(profileResult.data?.role!=="creator"&&profileResult.data?.role!=="admin"){setError("Approved creator access is required.");}
      else if(listingResult.error||!listingResult.data){setError("Listing not found or you do not have permission to edit it.");}
      else if(!["draft","rejected"].includes(listingResult.data.status)){setError("Only draft or rejected listings can be edited here.");}
      else{
        const item=listingResult.data as Listing;
        setTitle(item.title);setShortDescription(item.short_description);setDescription(item.description);
        setCategoryId(item.category_id||"");setCompatibility(item.compatibility);
        setPlatforms((item.supported_platforms||[]).join(", "));setStatus(item.status);
      }
      if(categoryResult.error)setError("Could not load categories. Check the database migrations.");
      else setCategories((categoryResult.data||[]) as Category[]);
      setLoading(false);
    }
    void load();return()=>{active=false;};
  },[listingId]);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();setError("");setMessage("");
    const supabase=getSupabaseBrowserClient();if(!supabase){setError("Supabase is not configured.");return;}
    const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Your session expired. Sign in again.");return;}
    setSaving(true);
    const {data,error:updateError}=await supabase.from("listings").update({
      category_id:categoryId||null,slug:makeSlug(title),title:title.trim(),
      short_description:shortDescription.trim(),description:description.trim(),
      compatibility,supported_platforms:platforms.split(",").map(x=>x.trim()).filter(Boolean)
    }).eq("id",listingId).eq("creator_id",user.id).in("status",["draft","rejected"]).select("id").maybeSingle();
    setSaving(false);
    if(updateError||!data){setError(updateError?.code==="23505"?"That listing URL is already in use. Change the title slightly.":"Could not update this listing. It may have changed status or your permissions may have changed.");return;}
    setMessage("Listing draft updated. It remains private until submitted and approved.");
  }

  return <main className="library-page">
    <header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/creators/dashboard"><ArrowLeft size={16}/> Creator dashboard</Link></header>
    <section className="section apply-section">
      <div className="section-kicker">CREATOR CENTER · {status.toUpperCase()}</div>
      <h1 className="library-title">Edit listing</h1>
      <p className="library-subtitle">Update the details of your private draft. This does not publish or submit it.</p>
      {loading?<div className="empty-results">Checking listing access...</div>:error?<div className="notice-panel">{error}</div>:<form className="creator-form" onSubmit={submit}>
        <label>Listing title<input required minLength={3} maxLength={90} value={title} onChange={e=>setTitle(e.target.value)}/></label>
        <label>Short description <span>Up to 180 characters</span><input maxLength={180} value={shortDescription} onChange={e=>setShortDescription(e.target.value)}/></label>
        <label>Full description<textarea required minLength={10} maxLength={12000} rows={7} value={description} onChange={e=>setDescription(e.target.value)}/></label>
        <label>Category<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label>Compatibility<select value={compatibility} onChange={e=>setCompatibility(e.target.value)}>{compatibilityOptions.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>
        <label>Supported platforms<input value={platforms} onChange={e=>setPlatforms(e.target.value)} placeholder="Android, Windows"/></label>
        <button className="button primary" type="submit" disabled={saving||!categoryId}><Save size={16}/>{saving?"Saving...":"Save changes"}</button>
        {error&&<p className="form-status" role="alert">{error}</p>}
        {message&&<p className="form-status" role="status">{message}</p>}
      </form>}
      <p className="library-disclaimer">Version uploads and moderation submission remain separate steps. Only approved, scanned content can be published.</p>
    </section>
  </main>;
}
