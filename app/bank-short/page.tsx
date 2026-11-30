"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Category = "Kehidupan" | "Renungan" | "Bijak";
type Item = { id:string; category:Category; quote_text:string; background_path:string; background_name:string; music_path:string; music_name:string; created_at:string };
let cached:SupabaseClient|null=null;
function db(){if(!cached&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)cached=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return cached;}
const categories:Category[]=["Kehidupan","Renungan","Bijak"];

export default function BankShortPage(){
 const [category,setCategory]=useState<Category>("Kehidupan");
 const [items,setItems]=useState<Item[]>([]);
 const [quote,setQuote]=useState("");
 const [background,setBackground]=useState<File|null>(null);
 const [music,setMusic]=useState<File|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
  const client=db();if(!client){setError("Konfigurasi Supabase belum tersedia.");setLoading(false);return;}
  const {data:auth}=await client.auth.getUser();if(!auth.user){setError("Silakan masuk melalui dashboard terlebih dahulu.");setLoading(false);return;}
  const {data,error}=await client.from("bank_short_items").select("id,category,quote_text,background_path,background_name,music_path,music_name,created_at").order("created_at",{ascending:true});
  if(error)setError(error.message);else setItems((data||[]) as Item[]);
  setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 const visible=items.filter(x=>x.category===category);
 async function addItem(){
  const client=db();if(!client)return;
  if(!quote.trim()||!background||!music){setError("Lengkapi teks kata bijak, background video, dan musik latar.");return;}
  const {data:auth}=await client.auth.getUser();if(!auth.user){setError("Sesi login tidak ditemukan.");return;}
  setSaving(true);setError("");
  const base=auth.user.id+"/"+crypto.randomUUID();
  const bgPath=base+"-background-"+background.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const musicPath=base+"-music-"+music.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  try{
   const {error:bgError}=await client.storage.from("bank-short-assets").upload(bgPath,background,{contentType:background.type||"video/mp4",upsert:false});
   if(bgError)throw bgError;
   const {error:musicError}=await client.storage.from("bank-short-assets").upload(musicPath,music,{contentType:music.type||"audio/mpeg",upsert:false});
   if(musicError){await client.storage.from("bank-short-assets").remove([bgPath]);throw musicError;}
   const {data:row,error:insertError}=await client.from("bank_short_items").insert({user_id:auth.user.id,category,quote_text:quote.trim(),background_path:bgPath,background_name:background.name,music_path:musicPath,music_name:music.name}).select("id,category,quote_text,background_path,background_name,music_path,music_name,created_at").single();
   if(insertError){await client.storage.from("bank-short-assets").remove([bgPath,musicPath]);throw insertError;}
   setItems(old=>[...old,row as Item]);setQuote("");setBackground(null);setMusic(null);
   const bgInput=document.getElementById("bank-bg") as HTMLInputElement|null;const musicInput=document.getElementById("bank-music") as HTMLInputElement|null;if(bgInput)bgInput.value="";if(musicInput)musicInput.value="";
  }catch(e){setError(e instanceof Error?e.message:"Gagal menyimpan antrean Bank Short.");}
  setSaving(false);
 }
 async function removeItem(item:Item){
  if(!confirm("Hapus antrean ini dari Bank Short?"))return;
  const client=db();if(!client)return;setBusy(item.id);setError("");
  const {error}=await client.from("bank_short_items").delete().eq("id",item.id);
  if(error)setError(error.message);else{await client.storage.from("bank-short-assets").remove([item.background_path,item.music_path]);setItems(old=>old.filter(x=>x.id!==item.id));}
  setBusy("");
 }
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG KATA · CONTENT STUDIO</div><h1>Bank Short</h1><p className="sub">Antrean bahan video berdasarkan kategori.</p></div><div className="shortsActions"><Link href="/shorts" className="shortsButton secondary">Video Shorts</Link><button className="shortsButton secondary" onClick={()=>{setLoading(true);load();}}>Muat ulang</button></div></header>
  <section className="studioPanel">
   <div className="bankTabs">{categories.map(name=><button key={name} className={category===name?"bankTab active":"bankTab"} onClick={()=>setCategory(name)}>{name}<span>{items.filter(x=>x.category===name).length}</span></button>)}</div>
   <div className="bankAddPanel">
    <div className="bankAddHeading"><div><b>Tambah antrean {category}</b><small>Satu baris berisi teks, satu video background, dan satu musik latar.</small></div></div>
    <label className="bankField">Kata bijak<textarea value={quote} onChange={e=>setQuote(e.target.value)} placeholder="Masukkan teks kata bijak. Satu baris akan tampil bergantian dalam video." rows={3}/></label>
    <div className="bankFileGrid">
     <label className="bankField">Background video<input id="bank-bg" type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>setBackground(e.target.files?.[0]||null)}/><small>{background?.name||"MP4, WebM, MOV"}</small></label>
     <label className="bankField">Musik latar<input id="bank-music" type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac,.mp3,.wav,.m4a,.aac" onChange={e=>setMusic(e.target.files?.[0]||null)}/><small>{music?.name||"MP3, WAV, M4A, AAC"}</small></label>
    </div>
    <button className="shortsButton" disabled={saving} onClick={addItem}>{saving?"Menyimpan…":"＋ Tambah ke Bank Short"}</button>
   </div>
   {error&&<p className="shortError">{error}</p>}
   <div className="bankTableTitle"><b>{category}</b><span>{visible.length} antrean</span></div>
   {loading?<div className="shortEmpty">Memuat Bank Short…</div>:visible.length===0?<div className="shortEmpty">Belum ada antrean untuk kategori {category}.</div>:
   <div className="studioTableWrap"><table className="studioTable bankTable"><thead><tr><th>No</th><th>Kata bijak</th><th>Background</th><th>Musik</th><th>Aksi</th></tr></thead><tbody>{visible.map((item,index)=><tr key={item.id}><td>{index+1}</td><td className="bankQuote">{item.quote_text}</td><td><span className="bankFileName">▣ {item.background_name}</span></td><td><span className="bankFileName">♫ {item.music_name}</span></td><td><div className="bankActions"><Link className="shortsButton bankMake" href={"/bank-short/render?id="+encodeURIComponent(item.id)}>Buat MP4</Link><button className="studioDelete" disabled={busy===item.id} title="Hapus antrean" onClick={()=>removeItem(item)}>×</button></div></td></tr>)}</tbody></table></div>}
  </section>
  <p className="editorFootnote">Antrean yang berhasil dibuat menjadi MP4 akan otomatis dipindahkan ke Video Shorts. Jika proses gagal, antrean tetap tersimpan di Bank Short.</p>
 </div></main>;
}
