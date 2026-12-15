"use client";
import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
import {Bell} from "lucide-react";
import {getSupabaseBrowserClient} from "../lib/supabase/client";

export default function NotificationBell(){
 const [count,setCount]=useState(0);
 const [ready,setReady]=useState(false);
 const load=useCallback(async()=>{
  const supabase=getSupabaseBrowserClient();
  if(!supabase){setCount(0);setReady(true);return;}
  const {data:{user}}=await supabase.auth.getUser();
  if(!user){setCount(0);setReady(true);return;}
  const {count,error}=await supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null);
  if(!error)setCount(count||0);
  setReady(true);
 },[]);
 useEffect(()=>{
  void load();
  const supabase=getSupabaseBrowserClient();
  if(!supabase)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{void load();});
  const onFocus=()=>{void load();};
  window.addEventListener("focus",onFocus);
  return()=>{subscription.unsubscribe();window.removeEventListener("focus",onFocus);};
 },[load]);
 return <Link className="notification-bell-link" href="/notifications" aria-label={ready?("Notifications, "+count+" unread"):"Notifications"} title="Notifications"><Bell size={17}/>{count>0&&<span className="notification-bell-count">{count>99?"99+":count}</span>}</Link>;
}
