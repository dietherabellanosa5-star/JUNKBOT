"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Bell, Check, Circle } from "lucide-react";
import { getSupabaseBrowserClient } from "../../lib/supabase/client";

type Notice = { id:string; title:string; message:string; created_at:string; read_at:string|null; href:string; notification_type:string; listings:{slug:string;title:string}|null };

export default function NotificationsPage(){
  const [items,setItems]=useState<Notice[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState("");

  const load=useCallback(async()=>{
    const supabase=getSupabaseBrowserClient();
    if(!supabase){setError("Account service is not configured yet.");setLoading(false);return;}
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setError("Sign in to view your notifications.");setLoading(false);return;}
    const {data,error:queryError}=await supabase.from("notifications")
      .select("id,title,message,created_at,read_at,notification_type,href,listings(slug,title)")
      .eq("user_id",user.id).order("created_at",{ascending:false}).limit(100);
    if(queryError)setError("Could not load notifications. Confirm migrations 0014 and 0016 are installed.");
    else{setItems((data||[]) as unknown as Notice[]);setError("");}
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  async function markRead(id:string){
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    setBusy(id);
    const {error:updateError}=await supabase.rpc("mark_notification_read",{p_notification_id:id});
    if(updateError)setError("Could not update notification status.");
    else setItems(old=>old.map(item=>item.id===id?{...item,read_at:new Date().toISOString()}:item));
    setBusy("");
  }

  async function markAllRead(){
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    const unread=items.filter(item=>!item.read_at);
    if(!unread.length)return;
    setBusy("all");
    const {data:{user}}=await supabase.auth.getUser();
    if(!user){setError("Sign in to update notifications.");setBusy("");return;}
    const now=new Date().toISOString();
    const {error:updateError}=await supabase.rpc("mark_all_notifications_read");
    if(updateError)setError("Could not mark all notifications as read.");
    else setItems(old=>old.map(item=>({...item,read_at:item.read_at||now})));
    setBusy("");
  }

  const unread=items.filter(item=>!item.read_at).length;
  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/favorites">Saved</Link><Link className="creator-link" href="/collections">Collections</Link><Link className="creator-link" href="/history">History</Link><Link className="creator-link" href="/library">Browse library</Link></div></header>
    <section className="section"><div className="section-kicker"><Bell size={13}/> YOUR LIBRARY</div><div className="notifications-heading"><div><h1 className="library-title">Notifications</h1><p className="library-subtitle">{unread} unread updates</p></div><button className="button secondary" type="button" onClick={()=>void markAllRead()} disabled={!unread||busy==="all"}><Check size={14}/>{busy==="all"?"Updating...":"Mark all read"}</button></div>
      {error&&<div className="notice-panel">{error}</div>}
      {loading?<div className="empty-results">Loading notifications...</div>:items.length?<div className="notifications-list">{items.map(item=><article className={item.read_at?"notification-row":"notification-row unread"} key={item.id}><div className="notification-indicator">{item.read_at?<Check size={15}/>:<Circle size={10} fill="currentColor"/>}</div><div className="notification-content"><Link href={item.href&&item.href!=="/notifications"?item.href:(item.listings?.slug?"/content/"+item.listings.slug:"/notifications")}>{item.title}</Link><p>{item.message}</p><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString("en-PH",{dateStyle:"medium",timeStyle:"short"})}</time></div>{!item.read_at&&<button className="notification-mark" type="button" onClick={()=>void markRead(item.id)} disabled={busy===item.id}>Mark read</button>}</article>)}</div>:!error?<div className="empty-results">No notifications yet. Updates about saved listings and moderation decisions will appear here.</div>:null}
    </section>
  </main>;
}
