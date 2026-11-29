"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type ShortRow = {
  id:string; title:string; description:string|null; hashtags:string|null; tags:string|null;
  stage:string; video_url:string|null; created_at:string;
};
let client:SupabaseClient|null=null;
function supabase(){if(!client&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return client;}

export default function ShortsPage(){
 const [rows,setRows]=useState<ShortRow[]>([]);
 const [urls,setUrls]=useState<Record<string,string>>({});
 const [drafts,setDrafts]=useState<Record<string,{title:string;description:string;hashtags:string;tags:string}>>({});
 const [busy,setBusy]=useState<string>("");
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const load=useCallback(async()=>{
  const db=supabase();if(!db){setError("Konfigurasi Supabase belum tersedia.");setLoading(false);return;}
  const {data:auth}=await db.auth.getUser();if(!auth.user){setError("Silakan masuk melalui dashboard terlebih dahulu.");setLoading(false);return;}
  const {data,error:queryError}=await db.from("shorts").select("id,title,description,hashtags,tags,stage,video_url,created_at").order("created_at",{ascending:false});
  if(queryError){setError(queryError.message);setLoading(false);return;}
  const list=(data||[]) as ShortRow[];setRows(list);
  const nextDrafts:Record<string,{title:string;description:string;hashtags:string;tags:string}>={};
  const nextUrls:Record<string,string>={};
  await Promise.all(list.map(async item=>{
   nextDrafts[item.id]={title:item.title||"",description:item.description||"",hashtags:item.hashtags||"",tags:item.tags||""};
   if(item.video_url){
    const {data:signed}=await db.storage.from("short-videos").createSignedUrl(item.video_url,3600);
    if(signed?.signedUrl)nextUrls[item.id]=signed.signedUrl;
   }
  }));
  setDrafts(nextDrafts);setUrls(nextUrls);setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 function change(id:string,key:"title"|"description"|"hashtags"|"tags",value:string){
  setDrafts(old=>({...old,[id]:{...old[id],[key]:value}}));
 }
 async function save(id:string){
  const db=supabase();if(!db)return;const item=drafts[id];if(!item?.title.trim()){setError("Judul video wajib diisi.");return;}
  setBusy(id);setError("");
  const {error:saveError}=await db.from("shorts").update({title:item.title.trim(),description:item.description||null,hashtags:item.hashtags||null,tags:item.tags||null,updated_at:new Date().toISOString()}).eq("id",id);
  if(saveError)setError(saveError.message);else setRows(old=>old.map(row=>row.id===id?{...row,...item}:row));
  setBusy(""); 
 }
 async function remove(id:string){
  if(!confirm("Hapus Short ini beserta file MP4-nya?"))return;
  const db=supabase();if(!db)return;const row=rows.find(x=>x.id===id);setBusy(id);setError("");
  const {error:deleteError}=await db.from("shorts").delete().eq("id",id);
  if(deleteError){setError(deleteError.message);setBusy("");return;}
  if(row?.video_url)await db.storage.from("short-videos").remove([row.video_url]);
  setRows(old=>old.filter(x=>x.id!==id));setBusy("");
 }
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG SHORT · LIBRARY</div><h1>Daftar Short</h1><p className="sub">Semua video hasil produksi tersimpan di sini.</p></div><div className="shortsActions"><Link href="/editor" className="shortsButton secondary">＋ Buat Short</Link><button className="shortsButton" onClick={load}>Muat ulang</button></div></header>
  {error&&<p className="shortError">{error}</p>}
  {loading?<div className="shortEmpty">Memuat daftar Short…</div>:rows.length===0?<div className="shortEmpty">Belum ada video Short. Buat video dari Studio Video, lalu hasilnya akan tersimpan otomatis di sini.</div>:<div className="shortsGrid">{rows.map(row=><article className="shortCard" key={row.id}>
   <div className="shortMedia">{urls[row.id]?<video src={urls[row.id]} controls playsInline preload="metadata"/>:<span>Video tidak tersedia</span>}</div>
   <div className="shortBody"><h3>{drafts[row.id]?.title||row.title}</h3><div className="shortMeta">{new Date(row.created_at).toLocaleString("id-ID")} · {row.stage}</div>
    <div className="shortEdit">
     <label>Judul<input value={drafts[row.id]?.title||""} onChange={e=>change(row.id,"title",e.target.value)} placeholder="Judul video"/></label>
     <label>Deskripsi<textarea value={drafts[row.id]?.description||""} onChange={e=>change(row.id,"description",e.target.value)} placeholder="Deskripsi untuk YouTube"/></label>
     <label>Hashtag<input value={drafts[row.id]?.hashtags||""} onChange={e=>change(row.id,"hashtags",e.target.value)} placeholder="#shorts #katabijak"/></label>
     <label>Tag<input value={drafts[row.id]?.tags||""} onChange={e=>change(row.id,"tags",e.target.value)} placeholder="kata bijak, motivasi, kehidupan"/></label>
    </div>
    <div className="shortEditActions"><button className="shortsButton" disabled={busy===row.id} onClick={()=>save(row.id)}>{busy===row.id?"Menyimpan…":"Simpan detail"}</button>{urls[row.id]&&<a className="shortsButton secondary" href={urls[row.id]} download={`kubang-short-${row.id}.mp4`}>Unduh MP4</a>}</div>
    <div className="shortEditActions"><button className="shortsButton secondary" disabled={busy===row.id} onClick={()=>remove(row.id)}>Hapus Short</button></div>
   </div>
  </article>)}</div>}
 </div></main>;
}
