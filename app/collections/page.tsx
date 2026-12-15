"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, FolderPlus, Folder, Trash2, BookmarkPlus } from "lucide-react";
import { getSupabaseBrowserClient } from "../../lib/supabase/client";

type Collection = { id:string; name:string; description:string; created_at:string };
type SavedListing = { id:string; slug:string; title:string; short_description:string };
type CollectionItem = { collection_id:string; listing_id:string; listings:SavedListing };

export default function CollectionsPage() {
  const [collections,setCollections]=useState<Collection[]>([]);
  const [items,setItems]=useState<CollectionItem[]>([]);
  const [saved,setSaved]=useState<SavedListing[]>([]);
  const [name,setName]=useState("");
  const [description,setDescription]=useState("");
  const [selected,setSelected]=useState<Record<string,string>>({});
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");

  const load=useCallback(async()=>{
    const supabase=getSupabaseBrowserClient();
    if(!supabase){setError("Account service is not configured yet.");setLoading(false);return;}
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError||!user){setError("Sign in to create and manage collections.");setLoading(false);return;}
    const [collectionResult,itemResult,savedResult]=await Promise.all([
      supabase.from("collections").select("id,name,description,created_at").eq("user_id",user.id).order("created_at",{ascending:false}),
      supabase.from("collection_items").select("collection_id,listing_id,listings!inner(id,slug,title,short_description)"),
      supabase.from("favorites").select("listings!inner(id,slug,title,short_description)").eq("user_id",user.id)
    ]);
    if(collectionResult.error||itemResult.error||savedResult.error){setError("Could not load collections. Confirm migration 0013 is installed.");}
    else{
      setCollections((collectionResult.data||[]) as Collection[]);
      setItems((itemResult.data||[]) as unknown as CollectionItem[]);
      setSaved((savedResult.data||[]).map((x:any)=>x.listings).filter(Boolean));
      setError("");
    }
    setLoading(false);
  },[]);
  useEffect(()=>{void load();},[load]);

  async function createCollection(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    const {data:{user}}=await supabase.auth.getUser();if(!user){setError("Sign in to create a collection.");return;}
    if(!name.trim())return;
    setBusy("create");setError("");setMessage("");
    const {error:insertError}=await supabase.from("collections").insert({user_id:user.id,name:name.trim(),description:description.trim()});
    if(insertError)setError(insertError.code==="23505"?"You already have a collection with that name.":"Could not create collection. Try another name.");
    else{setName("");setDescription("");setMessage("Collection created.");await load();}
    setBusy("");
  }

  async function addListing(collectionId:string){
    const listingId=selected[collectionId];if(!listingId)return;
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    setBusy(collectionId);setError("");setMessage("");
    const {error:insertError}=await supabase.from("collection_items").insert({collection_id:collectionId,listing_id:listingId});
    if(insertError)setError(insertError.code==="23505"?"That listing is already in this collection.":"Could not add this listing.");
    else{setMessage("Listing added to collection.");setSelected(old=>({...old,[collectionId]:""}));await load();}
    setBusy("");
  }

  async function removeItem(collectionId:string,listingId:string){
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    setBusy(collectionId+listingId);setError("");setMessage("");
    const {error:removeError}=await supabase.from("collection_items").delete().eq("collection_id",collectionId).eq("listing_id",listingId);
    if(removeError)setError("Could not remove this listing.");
    else{setItems(old=>old.filter(x=>!(x.collection_id===collectionId&&x.listing_id===listingId)));setMessage("Listing removed.");}
    setBusy("");
  }

  async function deleteCollection(id:string){
    if(!window.confirm("Delete this collection? Saved listings themselves will not be deleted."))return;
    const supabase=getSupabaseBrowserClient();if(!supabase)return;
    setBusy(id);setError("");setMessage("");
    const {error:deleteError}=await supabase.from("collections").delete().eq("id",id);
    if(deleteError)setError("Could not delete this collection.");
    else{setCollections(old=>old.filter(x=>x.id!==id));setItems(old=>old.filter(x=>x.collection_id!==id));setMessage("Collection deleted.");}
    setBusy("");
  }

  return <main className="library-page"><header className="topbar"><Link className="brand" href="/"><span className="brand-mark">J</span><span>Junk<span className="brand-accent">Bot</span></span></Link><div className="detail-nav"><Link className="creator-link" href="/favorites">Saved listings</Link><Link className="creator-link" href="/history">Download history</Link><Link className="creator-link" href="/library">Browse library</Link></div></header>
    <section className="section"><div className="section-kicker"><Folder size={13}/> YOUR LIBRARY</div><h1 className="library-title">Collections</h1><p className="library-subtitle">Organize your saved community content into personal groups.</p>
      <form className="collection-create" onSubmit={createCollection}><h2><FolderPlus size={17}/> New collection</h2><input value={name} onChange={e=>setName(e.target.value)} maxLength={40} placeholder="Collection name" required/><textarea value={description} onChange={e=>setDescription(e.target.value)} maxLength={240} rows={2} placeholder="Description (optional)"/><button className="button primary" type="submit" disabled={busy==="create"||!name.trim()}>{busy==="create"?"Creating...":"Create collection"}</button></form>
      {error&&<p className="form-status" role="alert">{error}</p>}{message&&<p className="form-status" role="status">{message}</p>}
      {loading?<div className="empty-results">Loading collections...</div>:collections.length?<div className="collections-grid">{collections.map(collection=>{const collectionItems=items.filter(x=>x.collection_id===collection.id);const available=saved.filter(x=>!collectionItems.some(i=>i.listing_id===x.id));return <article className="collection-card" key={collection.id}><div className="collection-card-head"><div><h2><Folder size={17}/>{collection.name}</h2><p>{collection.description||"No description"}</p></div><button className="icon-button" type="button" onClick={()=>void deleteCollection(collection.id)} disabled={busy===collection.id} aria-label={"Delete "+collection.name}><Trash2 size={16}/></button></div><span className="collection-count">{collectionItems.length} saved {collectionItems.length===1?"listing":"listings"}</span>
        {collectionItems.map(entry=><div className="collection-entry" key={entry.listing_id}><Link href={"/content/"+entry.listings.slug}>{entry.listings.title}</Link><button type="button" className="collection-remove" onClick={()=>void removeItem(collection.id,entry.listing_id)} disabled={busy===collection.id+entry.listing_id}>Remove</button></div>)}
        {saved.length?<div className="collection-add"><select value={selected[collection.id]||""} onChange={e=>setSelected(old=>({...old,[collection.id]:e.target.value}))}><option value="">Choose a saved listing...</option>{available.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}</select><button className="button secondary" type="button" onClick={()=>void addListing(collection.id)} disabled={!selected[collection.id]||busy===collection.id}><BookmarkPlus size={14}/> Add</button></div>:<p className="collection-hint">Save listings first, then add them here.</p>}
      </article>})}</div>:<div className="empty-results">No collections yet. Create one above, then add listings from your saved items.</div>}
    </section>
  </main>;
}
