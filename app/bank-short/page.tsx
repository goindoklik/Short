"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Category = "Kehidupan" | "Renungan" | "Bijak";
type Playlist = "Kehidupan" | "Kata Bijak" | "Renungan";
type Item = {
 id:string; category:Category; quote_text:string; title:string|null; description:string|null;
 hashtags:string|null; tags:string|null; playlist:Playlist|null; status:string;
 background_path:string|null; background_name:string|null; music_path:string|null; music_name:string|null; created_at:string;
};
type Metadata = {title:string;description:string;hashtags:string;tags:string};
type EditDraft = Metadata & {playlist:Playlist};
let cached:SupabaseClient|null=null;
function db(){if(!cached&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)cached=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return cached;}
const categories:Category[]=["Kehidupan","Renungan","Bijak"];
const playlistFor=(category:Category):Playlist=>category==="Bijak"?"Kata Bijak":category;
const emptySlots=()=>Array.from({length:7},()=> "");

export default function BankShortPage(){
 const [category,setCategory]=useState<Category>("Kehidupan");
 const [items,setItems]=useState<Item[]>([]);
 const [slots,setSlots]=useState<string[]>(emptySlots());
 const [loading,setLoading]=useState(true),[generating,setGenerating]=useState(false),[busy,setBusy]=useState("");
 const [error,setError]=useState("");
 const [editing,setEditing]=useState<string|null>(null);
 const [drafts,setDrafts]=useState<Record<string,EditDraft>>({});
 const load=useCallback(async()=>{
  const client=db();if(!client){setError("Konfigurasi Supabase belum tersedia.");setLoading(false);return;}
  const {data:auth}=await client.auth.getUser();if(!auth.user){setError("Silakan masuk melalui dashboard terlebih dahulu.");setLoading(false);return;}
  const {data,error}=await client.from("bank_short_items").select("id,category,quote_text,title,description,hashtags,tags,playlist,status,background_path,background_name,music_path,music_name,created_at").order("created_at",{ascending:false});
  if(error)setError(error.message);else setItems((data||[]) as Item[]);
  setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 const visible=items.filter(x=>x.category===category);
 function changeSlot(index:number,value:string){setSlots(old=>old.map((x,i)=>i===index?value:x));}
 async function createDraft(){
  const client=db();if(!client)return;
  const quotes=slots.map(x=>x.trim());
  if(quotes.some(x=>!x)){setError("Isi ketujuh slot kata bijak terlebih dahulu.");return;}
  const {data:sessionData,error:sessionError}=await client.auth.getSession();
  const token=sessionData.session?.access_token;
  if(sessionError||!token){setError("Sesi login tidak ditemukan. Silakan masuk kembali.");return;}
  setGenerating(true);setError("");
  try{
   // Setiap slot diproses sendiri agar menghasilkan satu draft dan metadata masing-masing.
   const generated=await Promise.all(quotes.map(async(quote,index)=>{
    const response=await fetch("/api/short-metadata",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({text:quote,category})});
    const metadata=await response.json() as Metadata & {error?:string};
    if(!response.ok)throw new Error("Slot "+(index+1)+": "+(metadata.error||"Gagal membuat metadata."));
    return {quote,metadata};
   }));
   const {data:auth}=await client.auth.getUser();if(!auth.user)throw new Error("Sesi login berakhir. Masuk kembali.");
   const rows=generated.map(({quote,metadata})=>({
    user_id:auth.user!.id,category,quote_text:quote,title:metadata.title,description:metadata.description,
    hashtags:metadata.hashtags,tags:metadata.tags,playlist:playlistFor(category),status:"Draft"
   }));
   const {data:saved,error:insertError}=await client.from("bank_short_items").insert(rows)
    .select("id,category,quote_text,title,description,hashtags,tags,playlist,status,background_path,background_name,music_path,music_name,created_at");
   if(insertError)throw insertError;
   const savedItems=(saved||[]) as Item[];
   if(savedItems.length!==7)throw new Error("Tidak semua 7 draft berhasil tersimpan. Muat ulang Bank Short untuk memeriksa hasilnya.");
   setItems(old=>[...savedItems,...old]);setSlots(emptySlots());setEditing(null);
  }catch(e){setError(e instanceof Error?e.message:"Gagal membuat 7 draft Bank Short.");}
  finally{setGenerating(false);}
 }
 function startEdit(item:Item){
  setEditing(editing===item.id?null:item.id);
  setDrafts(old=>({...old,[item.id]:old[item.id]||{title:item.title||"",description:item.description||"",hashtags:item.hashtags||"",tags:item.tags||"",playlist:item.playlist||playlistFor(item.category)}}));
 }
 function changeDraft(id:string,key:keyof EditDraft,value:string){setDrafts(old=>({...old,[id]:{...old[id],[key]:value}}));}
 async function saveDraft(id:string){
  const client=db();if(!client)return;const draft=drafts[id];if(!draft?.title.trim()){setError("Judul wajib diisi.");return;}
  setBusy(id);setError("");
  const {error}=await client.from("bank_short_items").update({title:draft.title.trim(),description:draft.description,hashtags:draft.hashtags,tags:draft.tags,playlist:draft.playlist,updated_at:new Date().toISOString()}).eq("id",id);
  if(error)setError(error.message);else{setItems(old=>old.map(x=>x.id===id?{...x,...draft}:x));setEditing(null);}
  setBusy("");
 }
 async function uploadAsset(item:Item,kind:"background"|"music",file:File){
  const client=db();if(!client)return;
  const isVideo=kind==="background";
  const allowed=isVideo?["video/mp4","video/webm"]:["audio/mpeg","audio/mp4","audio/aac","audio/wav","audio/x-wav"];
  const max=isVideo?100:25;
  if(!allowed.includes(file.type)){setError(isVideo?"Gunakan video MP4 atau WebM.":"Gunakan musik MP3, M4A, AAC, atau WAV.");return;}
  if(file.size>max*1024*1024){setError("Ukuran file maksimal "+max+" MB.");return;}
  setBusy(item.id+":"+kind);setError("");
  const {data:auth}=await client.auth.getUser();if(!auth.user){setError("Sesi login tidak ditemukan.");setBusy("");return;}
  const ext=file.name.split(".").pop()?.toLowerCase()||(isVideo?"mp4":"mp3");
  const path=auth.user.id+"/"+item.id+"/"+kind+"-"+crypto.randomUUID()+"."+ext;
  const {error:uploadError}=await client.storage.from("bank-short-assets").upload(path,file,{contentType:file.type,cacheControl:"3600",upsert:false});
  if(uploadError){setError(uploadError.message);setBusy("");return;}
  const pathKey=isVideo?"background_path":"music_path",nameKey=isVideo?"background_name":"music_name";
  const previous=isVideo?item.background_path:item.music_path;
  const nextBackground=isVideo?path:item.background_path,nextMusic=isVideo?item.music_path:path;
  const status=nextBackground&&nextMusic?"Siap Produksi":"Draft";
  const update={ [pathKey]:path,[nameKey]:file.name,status,updated_at:new Date().toISOString() };
  const {error:updateError}=await client.from("bank_short_items").update(update).eq("id",item.id);
  if(updateError){await client.storage.from("bank-short-assets").remove([path]);setError(updateError.message);setBusy("");return;}
  if(previous)await client.storage.from("bank-short-assets").remove([previous]);
  setItems(old=>old.map(x=>x.id===item.id?{...x,[pathKey]:path,[nameKey]:file.name,status}:x));
  setBusy("");
 }
 async function removeItem(item:Item){
  if(!confirm("Hapus draft ini dari Bank Short?"))return;
  const client=db();if(!client)return;setBusy(item.id);setError("");
  const {error}=await client.from("bank_short_items").delete().eq("id",item.id);
  if(error)setError(error.message);else{const paths=[item.background_path,item.music_path].filter(Boolean) as string[];if(paths.length)await client.storage.from("bank-short-assets").remove(paths);setItems(old=>old.filter(x=>x.id!==item.id));}
  setBusy("");
 }
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG KATA · CONTENT STUDIO</div><h1>Bank Short</h1><p className="sub">Tulis 7 kata bijak, lengkapi metadata, background video, dan musik latar pada setiap draft.</p></div><div className="shortsActions"><Link href="/bank-short/batch" className="shortsButton">Produksi Massal MP4</Link><Link href="/shorts" className="shortsButton secondary">Video Shorts</Link><button className="shortsButton secondary" onClick={()=>{setLoading(true);load();}}>Muat ulang</button></div></header>
  <section className="studioPanel">
   <div className="bankTabs">{categories.map(name=><button key={name} className={category===name?"bankTab active":"bankTab"} onClick={()=>setCategory(name)}>{name}<span>{items.filter(x=>x.category===name).length}</span></button>)}</div>
   <div className="bankAddPanel">
    <div className="bankAddHeading"><div><b>7 Slot Kata Bijak · {category}</b><small>Satu slot untuk satu tampilan teks dalam video. Isi ketujuh slot sebelum membuat metadata.</small></div></div>
    <div className="bankQuoteSlots">{slots.slice(0,6).map((value,index)=><label className="bankField" key={index}>Slot {index+1}<textarea value={value} onChange={e=>changeSlot(index,e.target.value)} placeholder={"Masukkan kata bijak "+(index+1)+"…"} rows={2}/></label>)}</div>
    <div className="bankLastSlotRow"><label className="bankField">Slot 7<textarea value={slots[6]} onChange={e=>changeSlot(6,e.target.value)} placeholder="Masukkan kata bijak 7…" rows={2}/></label><button className="shortsButton bankAutoButton" disabled={generating} onClick={createDraft}>{generating?"Membuat metadata & menyimpan…":"✦ Buat Otomatis"}</button></div>
    <small className="bankLaterNote">Setiap draft dilengkapi background video dan musik latar secara terpisah.</small>
   </div>
   {error&&<p className="shortError">{error}</p>}
   <div className="bankTableTitle"><b>Draft {category}</b><span>{visible.length} draft</span></div>
   {loading?<div className="shortEmpty">Memuat Bank Short…</div>:visible.length===0?<div className="shortEmpty">Belum ada draft untuk kategori {category}.</div>:
    <div className="bankDraftList">{visible.map((item,index)=><article className="bankDraftCard" key={item.id}>
     <div className="bankDraftTop"><div><span className="bankDraftNumber">DRAFT {index+1}</span><h3>{item.title||"Draft tanpa judul"}</h3><p>{item.playlist||playlistFor(item.category)} · {new Date(item.created_at).toLocaleDateString("id-ID")}</p></div><span className="bankDraftStatus">{item.status||"Draft"}</span></div>
     <p className="bankDraftQuote">{item.quote_text}</p>
     <div className="bankDraftMeta"><div><b>Deskripsi</b><p>{item.description||"—"}</p></div><div><b>Hashtag</b><p>{item.hashtags||"—"}</p></div><div><b>Tag</b><p>{item.tags||"—"}</p></div></div>
     <div className="bankDraftActions"><button className="shortsButton secondary" onClick={()=>startEdit(item)}>{editing===item.id?"Tutup Edit":"Edit Metadata"}</button><button className="studioDelete" disabled={busy===item.id} title="Hapus draft" onClick={()=>removeItem(item)}>×</button></div>
     {editing===item.id&&<div className="bankDraftEditor">
      <label className="bankField">Judul<input value={drafts[item.id]?.title||""} onChange={e=>changeDraft(item.id,"title",e.target.value)}/></label>
      <label className="bankField">Deskripsi<textarea rows={4} value={drafts[item.id]?.description||""} onChange={e=>changeDraft(item.id,"description",e.target.value)}/></label>
      <label className="bankField">Hashtag<input value={drafts[item.id]?.hashtags||""} onChange={e=>changeDraft(item.id,"hashtags",e.target.value)}/></label>
      <label className="bankField">Tag<input value={drafts[item.id]?.tags||""} onChange={e=>changeDraft(item.id,"tags",e.target.value)}/></label>
      <label className="bankField">Playlist<select value={drafts[item.id]?.playlist||playlistFor(item.category)} onChange={e=>changeDraft(item.id,"playlist",e.target.value)}><option value="Kehidupan">Kehidupan</option><option value="Kata Bijak">Kata Bijak</option><option value="Renungan">Renungan</option></select></label>
      <button className="shortsButton" disabled={busy===item.id} onClick={()=>saveDraft(item.id)}>{busy===item.id?"Menyimpan…":"Simpan Perubahan"}</button>
     </div>}
     <div className="bankAssetPanel">
      <div className="bankAssetField"><div><b>Background video</b><small>{item.background_name||"Belum ditambahkan"} · MP4 / WebM · Maks. 100 MB</small></div><label className="shortsButton secondary bankUploadButton">{busy===item.id+":background"?"Mengunggah…":item.background_path?"Ganti Video":"Tambah Video"}<input type="file" accept="video/mp4,video/webm" disabled={!!busy} onChange={e=>{const f=e.target.files?.[0];if(f)uploadAsset(item,"background",f);e.currentTarget.value="";}}/></label></div>
      <div className="bankAssetField"><div><b>Musik latar</b><small>{item.music_name||"Belum ditambahkan"} · MP3 / M4A / WAV / OGG · Maks. 25 MB</small></div><label className="shortsButton secondary bankUploadButton">{busy===item.id+":music"?"Mengunggah…":item.music_path?"Ganti Musik":"Tambah Musik"}<input type="file" accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-wav" disabled={!!busy} onChange={e=>{const f=e.target.files?.[0];if(f)uploadAsset(item,"music",f);e.currentTarget.value="";}}/></label></div>
     </div>
     {item.background_path&&item.music_path?<div className="bankDraftActions"><Link className="shortsButton bankMake" href={"/bank-short/render?id="+encodeURIComponent(item.id)}>Lanjut Buat MP4 →</Link></div>:<small className="bankLaterNote">Lengkapi kedua aset untuk melanjutkan ke proses pembuatan MP4.</small>}
    </article>)}</div>}
   </section>
  <p className="editorFootnote">Draft tersimpan di Bank Short dan dapat diedit kapan saja. Kategori Bijak otomatis diarahkan ke playlist Kata Bijak. Draft tidak dipindahkan ke Video Shorts sampai proses produksi MP4 tersedia.</p>
 </div></main>;
}
