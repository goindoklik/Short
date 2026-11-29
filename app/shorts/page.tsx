"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type ShortRow = {
  id:string; title:string; description:string|null; hashtags:string|null; tags:string|null;
  stage:string; video_url:string|null; thumbnail_url?:string|null; created_at:string;
  scheduled_at?:string|null; published_at?:string|null;
};
type Draft = {title:string;description:string;hashtags:string;tags:string};
let client:SupabaseClient|null=null;
function supabase(){if(!client&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return client;}
const tabs=["Semua","Draf","Siap Upload","Terjadwal","Dipublikasikan"];
function category(stage:string){if(stage==="Terbit")return "Dipublikasikan";if(stage==="Terjadwal")return "Terjadwal";if(stage==="Siap Upload")return "Siap Upload";return "Draf";}
function date(value?:string|null){return value?new Date(value).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"}):"—";}

export default function ShortsPage(){
 const [rows,setRows]=useState<ShortRow[]>([]);
 const [urls,setUrls]=useState<Record<string,string>>({});
 const [drafts,setDrafts]=useState<Record<string,Draft>>({});
 const [busy,setBusy]=useState<string>("");
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [tab,setTab]=useState("Semua");
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<string[]>([]);
 const [editing,setEditing]=useState<string|null>(null);
 const [preview,setPreview]=useState<string|null>(null);
 const load=useCallback(async()=>{
  const db=supabase();if(!db){setError("Konfigurasi Supabase belum tersedia.");setLoading(false);return;}
  const {data:auth}=await db.auth.getUser();if(!auth.user){setError("Silakan masuk melalui dashboard terlebih dahulu.");setLoading(false);return;}
  const {data,error:queryError}=await db.from("shorts").select("id,title,description,hashtags,tags,stage,video_url,thumbnail_url,scheduled_at,published_at,created_at").order("created_at",{ascending:false});
  if(queryError){setError(queryError.message);setLoading(false);return;}
  const list=(data||[]) as ShortRow[];setRows(list);
  const nextDrafts:Record<string,Draft>={};const nextUrls:Record<string,string>={};
  await Promise.all(list.map(async item=>{
   nextDrafts[item.id]={title:item.title||"",description:item.description||"",hashtags:item.hashtags||"",tags:item.tags||""};
   if(item.video_url){const {data:signed}=await db.storage.from("short-videos").createSignedUrl(item.video_url,3600);if(signed?.signedUrl)nextUrls[item.id]=signed.signedUrl;}
  }));
  setDrafts(nextDrafts);setUrls(nextUrls);setSelected(old=>old.filter(id=>list.some(row=>row.id===id)));setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 const filtered=useMemo(()=>rows.filter(row=>(tab==="Semua"||category(row.stage)===tab)&&[row.title,row.description||"",row.hashtags||"",row.tags||""].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,tab,search]);
 function change(id:string,key:keyof Draft,value:string){setDrafts(old=>({...old,[id]:{...old[id],[key]:value}}));}
 async function save(id:string){
  const db=supabase();if(!db)return;const item=drafts[id];if(!item?.title.trim()){setError("Judul video wajib diisi.");return;}
  setBusy(id);setError("");
  const {error:saveError}=await db.from("shorts").update({title:item.title.trim(),description:item.description||null,hashtags:item.hashtags||null,tags:item.tags||null,updated_at:new Date().toISOString()}).eq("id",id);
  if(saveError)setError(saveError.message);else{setRows(old=>old.map(row=>row.id===id?{...row,...item}:row));setEditing(null);}
  setBusy("");
 }
 async function changeStage(id:string,stage:string){const db=supabase();if(!db)return;setBusy(id);const {error:e}=await db.from("shorts").update({stage,published_at:stage==="Terbit"?new Date().toISOString():null,updated_at:new Date().toISOString()}).eq("id",id);if(e)setError(e.message);else setRows(old=>old.map(row=>row.id===id?{...row,stage}:row));setBusy("");}
 async function remove(ids:string[]){
  if(!ids.length||!confirm(`Hapus ${ids.length} Short yang dipilih beserta file MP4-nya?`))return;
  const db=supabase();if(!db)return;setBusy("bulk");setError("");
  const targets=rows.filter(row=>ids.includes(row.id));
  const {error:e}=await db.from("shorts").delete().in("id",ids);
  if(e){setError(e.message);setBusy("");return;}
  const files=targets.map(row=>row.video_url).filter(Boolean) as string[];
  if(files.length)await db.storage.from("short-videos").remove(files);
  setRows(old=>old.filter(row=>!ids.includes(row.id)));setSelected([]);setBusy("");
 }
 function toggle(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 const allSelected=filtered.length>0&&filtered.every(row=>selected.includes(row.id));
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG SHORT · CONTENT STUDIO</div><h1>Daftar Short</h1><p className="sub">Kelola video, detail publikasi, dan status konten dalam satu tempat.</p></div><div className="shortsActions"><Link href="/editor" className="shortsButton">＋ Buat Short</Link><button className="shortsButton secondary" onClick={()=>{setLoading(true);load();}}>Muat ulang</button></div></header>
  {error&&<p className="shortError">{error}</p>}
  <section className="studioPanel">
   <div className="studioTabs">{tabs.map(name=><button key={name} className={tab===name?"studioTab active":"studioTab"} onClick={()=>setTab(name)}>{name}<span>{name==="Semua"?rows.length:rows.filter(row=>category(row.stage)===name).length}</span></button>)}</div>
   <div className="studioToolbar"><input aria-label="Cari konten" placeholder="Cari judul, deskripsi, hashtag, atau tag…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{filtered.length} video</span>{selected.length>0&&<button className="shortsButton danger" disabled={busy==="bulk"} onClick={()=>remove(selected)}>Hapus pilihan ({selected.length})</button>}</div>
   {loading?<div className="shortEmpty">Memuat daftar Short…</div>:filtered.length===0?<div className="shortEmpty">{rows.length===0?"Belum ada video Short. Buat video dari Studio Video, lalu hasilnya akan tersimpan otomatis di sini.":"Tidak ada konten yang cocok dengan pencarian atau filter ini."}</div>:
   <div className="studioTableWrap"><table className="studioTable"><thead><tr><th className="checkCol"><input type="checkbox" aria-label="Pilih semua" checked={allSelected} onChange={()=>setSelected(allSelected?selected.filter(id=>!filtered.some(row=>row.id===id)):[...new Set([...selected,...filtered.map(row=>row.id)])])}/></th><th>Video</th><th>Visibilitas</th><th>Tanggal</th><th>Penayangan</th><th></th></tr></thead><tbody>{filtered.map(row=><tr key={row.id}>
    <td><input type="checkbox" aria-label={`Pilih ${row.title}`} checked={selected.includes(row.id)} onChange={()=>toggle(row.id)}/></td>
    <td><div className="studioVideoCell"><button className="studioThumb" onClick={()=>setPreview(row.id)} aria-label="Preview video">{urls[row.id]?<video src={urls[row.id]} muted preload="metadata"/>:<span>▶</span>}</button><div className="studioVideoText"><button className="studioTitle" onClick={()=>setEditing(editing===row.id?null:row.id)}>{row.title||"Tanpa judul"}</button><small>{row.description||"Belum ada deskripsi"}</small><div className="studioRowActions"><button onClick={()=>setPreview(row.id)}>Preview</button><button onClick={()=>setEditing(editing===row.id?null:row.id)}>Edit detail</button>{urls[row.id]&&<a href={urls[row.id]} download={`kubang-short-${row.id}.mp4`}>Download</a>}</div></div></div>
     {editing===row.id&&<div className="studioEditForm"><label>Judul<input value={drafts[row.id]?.title||""} onChange={e=>change(row.id,"title",e.target.value)}/></label><label>Deskripsi<textarea value={drafts[row.id]?.description||""} onChange={e=>change(row.id,"description",e.target.value)}/></label><label>Hashtag<input value={drafts[row.id]?.hashtags||""} onChange={e=>change(row.id,"hashtags",e.target.value)} placeholder="#shorts #katabijak"/></label><label>Tag<input value={drafts[row.id]?.tags||""} onChange={e=>change(row.id,"tags",e.target.value)} placeholder="kata bijak, motivasi, kehidupan"/></label><div><button className="shortsButton" disabled={busy===row.id} onClick={()=>save(row.id)}>{busy===row.id?"Menyimpan…":"Simpan perubahan"}</button><button className="shortsButton secondary" onClick={()=>setEditing(null)}>Batal</button></div></div>}
    </td>
    <td><select className="studioStatus" value={row.stage} disabled={busy===row.id} onChange={e=>changeStage(row.id,e.target.value)}>{["Ide","Produksi","Subtitle","Siap Upload","Terjadwal","Terbit"].map(stage=><option key={stage}>{stage}</option>)}</select></td>
    <td><span className="studioDate">{date(row.published_at||row.scheduled_at||row.created_at)}</span><small className="studioDateSub">{row.published_at?"Tanggal terbit":row.scheduled_at?"Jadwal":"Dibuat"}</small></td>
    <td className="studioMuted">—</td><td><button className="studioDelete" title="Hapus Short" onClick={()=>remove([row.id])}>⋮</button></td>
   </tr>)}</tbody></table></div>}
  </section>
  {preview&&<div className="studioModal" onClick={()=>setPreview(null)}><div className="studioModalContent" onClick={e=>e.stopPropagation()}><button className="studioModalClose" onClick={()=>setPreview(null)}>×</button>{urls[preview]?<video src={urls[preview]} controls autoPlay playsInline/>:<p>File video tidak tersedia.</p>}<strong>{rows.find(row=>row.id===preview)?.title}</strong></div></div>}
  <footer>KUBANG SHORT · CONTENT STUDIO</footer>
 </div></main>;
}
