"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,Save,UserRound} from "lucide-react";
import {getSupabaseBrowserClient} from "../../../../lib/supabase/client";

export default function EditCreatorProfilePage(){
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [displayName,setDisplayName]=useState(""),[username,setUsername]=useState("");
 const [bio,setBio]=useState(""),[avatarUrl,setAvatarUrl]=useState("");
 useEffect(()=>{let active=true;(async()=>{
  const supabase=getSupabaseBrowserClient();
  if(!supabase){if(active){setError("Profile editing is unavailable because Supabase is not configured.");setLoading(false);}return;}
  const {data:{user},error:authError}=await supabase.auth.getUser();
  if(authError||!user){if(active){setError("Sign in to edit your creator profile.");setLoading(false);}return;}
  const {data,error:profileError}=await supabase.from("profiles").select("display_name,username,bio,avatar_url,role").eq("id",user.id).maybeSingle();
  if(!active)return;
  if(profileError||!data){setError("Could not load your profile.");setLoading(false);return;}
  if(!["creator","admin"].includes(data.role)){setError("Creator profile editing is available after your creator application is approved.");setLoading(false);return;}
  setDisplayName(data.display_name||"");setUsername(data.username||"");setBio(data.bio||"");setAvatarUrl(data.avatar_url||"");setLoading(false);
 })();return()=>{active=false;};},[]);
 async function save(){
  const supabase=getSupabaseBrowserClient();if(!supabase)return;
  const name=displayName.trim(),handle=username.trim(),description=bio.trim(),avatar=avatarUrl.trim();
  if(name.length<2||name.length>60){setError("Display name must be between 2 and 60 characters.");return;}
  if(!/^[a-zA-Z0-9_]{3,24}$/.test(handle)){setError("Username must be 3–24 characters using letters, numbers, or underscores.");return;}
  if(description.length>500){setError("Bio must be 500 characters or fewer.");return;}
  if(avatar){try{const url=new URL(avatar);if(url.protocol!=="https:")throw new Error();}catch{setError("Profile picture URL must be a valid HTTPS link.");return;}}
  setSaving(true);setError("");setNotice("");
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setError("Your session expired. Sign in again.");setSaving(false);return;}
  const {error:updateError}=await supabase.from("profiles").update({display_name:name,username:handle,bio:description,avatar_url:avatar||null}).eq("id",user.id);
  if(updateError)setError(updateError.code==="23505"?"That username is already taken.":updateError.message||"Could not save your profile.");
  else setNotice("Your creator profile has been updated.");
  setSaving(false);
 }
 return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><Link className="creator-link" href="/creators/dashboard"><ArrowLeft size={16}/> Creator dashboard</Link></header>
 <section className="section creator-profile-editor"><div className="section-kicker"><UserRound size={14}/> CREATOR SETTINGS</div><h1 className="library-title">Edit your profile</h1><p className="library-subtitle">Update the public details visitors see on your creator page.</p>
 {loading?<div className="empty-results">Loading profile...</div>:<div className="creator-editor-panel">
 <label>Display name<input value={displayName} maxLength={60} onChange={e=>setDisplayName(e.target.value)} placeholder="Your creator name"/></label>
 <label>Username<input value={username} maxLength={24} onChange={e=>setUsername(e.target.value)} placeholder="creator_name"/><small>3–24 letters, numbers, or underscores. Your profile URL uses this username.</small></label>
 <label>Profile picture URL<input value={avatarUrl} onChange={e=>setAvatarUrl(e.target.value)} placeholder="https://example.com/avatar.png" inputMode="url"/><small>Use a direct HTTPS image link. Leave blank to use your initial avatar.</small></label>
 {avatarUrl.trim()&&/^https:\/\//i.test(avatarUrl.trim())&&<div className="creator-editor-avatar-preview"><img src={avatarUrl.trim()} alt="Profile picture preview" referrerPolicy="no-referrer"/><span>Preview</span></div>}
 <label>Creator bio<textarea value={bio} maxLength={500} rows={5} onChange={e=>setBio(e.target.value)} placeholder="Tell the community what you make..."/><small>{bio.length}/500 characters</small></label>
 <div className="creator-editor-actions"><button className="button primary" disabled={saving} onClick={()=>void save()}><Save size={16}/>{saving?"Saving...":"Save profile"}</button><Link className="button secondary" href={username?"/u/"+username:"/creators/dashboard"}>View profile</Link></div>
 {error&&<p className="form-status" role="alert">{error}</p>}{notice&&<p className="form-status" role="status">{notice}</p>}
 </div>}
 </section></main>;
}
