"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type ShortRow = {
  id:string; title:string; description:string|null; hashtags:string|null; tags:string|null;
  stage:string; video_url:string|null; thumbnail_url?:string|null; notes?:string|null; created_at:string;
  scheduled_at?:string|null; published_at?:string|null; youtube_video_id?:string|null; youtube_url?:string|null; playlist?:string|null;
};
type Draft = {title:string;description:string;hashtags:string;tags:string;playlist:string};
let client:SupabaseClient|null=null;
function supabase(){if(!client&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return client;}
const tabs=["Semua","Draf","Siap Upload","Terjadwal","Dipublikasikan"];
function category(stage:string){if(stage==="Terbit")return "Dipublikasikan";if(stage==="Terjadwal")return "Terjadwal";if(stage==="Siap Upload")return "Siap Upload";return "Draf";}
function date(value?:string|null){return value?new Date(value).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"}):"—";}
function localDateTime(value?:string|null){if(!value)return "";const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function dateTime(value?:string|null){return value?new Date(value).toLocaleString("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";}

export default function ShortsPage(){
 const [rows,setRows]=useState<ShortRow[]>([]);
 const [urls,setUrls]=useState<Record<string,string>>({});
 const [thumbnailUrls,setThumbnailUrls]=useState<Record<string,string>>({});
 const [scheduleDrafts,setScheduleDrafts]=useState<Record<string,string>>({});
 const [drafts,setDrafts]=useState<Record<string,Draft>>({});
 const [busy,setBusy]=useState<string>("");
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [tab,setTab]=useState("Semua");
 const [search,setSearch]=useState("");
 const [selected,setSelected]=useState<string[]>([]);
 const [editing,setEditing]=useState<string|null>(null);
 const [preview,setPreview]=useState<string|null>(null);
 const [youtubeConnected,setYoutubeConnected]=useState(false);
 const [youtubeChannel,setYoutubeChannel]=useState("");
 const load=useCallback(async()=>{
  const db=supabase();if(!db){setError("Konfigurasi Supabase belum tersedia.");setLoading(false);return;}
  const {data:auth}=await db.auth.getUser();if(!auth.user){setError("Silakan masuk melalui dashboard terlebih dahulu.");setLoading(false);return;}
  const {data:sessionData}=await db.auth.getSession();
  if(sessionData.session?.access_token){const status=await fetch("/api/youtube/status",{headers:{authorization:"Bearer "+sessionData.session.access_token}});const statusData=await status.json().catch(()=>({}));setYoutubeConnected(!!statusData.connected);setYoutubeChannel(statusData.channel_title||"");}
  const {data,error:queryError}=await db.from("shorts").select("id,title,description,hashtags,tags,stage,video_url,thumbnail_url,notes,scheduled_at,published_at,youtube_video_id,youtube_url,playlist,created_at").order("created_at",{ascending:false});
  if(queryError){setError(queryError.message);setLoading(false);return;}
  const list=(data||[]) as ShortRow[];setRows(list);
  const nextDrafts:Record<string,Draft>={};const nextUrls:Record<string,string>={};const nextThumbs:Record<string,string>={};const nextSchedules:Record<string,string>={};
  await Promise.all(list.map(async item=>{
   nextDrafts[item.id]={title:item.title||"",description:item.description||"",hashtags:item.hashtags||"",tags:item.tags||"",playlist:item.playlist||"Kehidupan"};
   nextSchedules[item.id]=localDateTime(item.scheduled_at);
   if(item.video_url){const {data:signed}=await db.storage.from("short-videos").createSignedUrl(item.video_url,3600);if(signed?.signedUrl)nextUrls[item.id]=signed.signedUrl;}
   if(item.thumbnail_url){const {data:signed}=await db.storage.from("short-thumbnails").createSignedUrl(item.thumbnail_url,3600);if(signed?.signedUrl)nextThumbs[item.id]=signed.signedUrl;}
  }));
  setDrafts(nextDrafts);setUrls(nextUrls);setThumbnailUrls(nextThumbs);setScheduleDrafts(nextSchedules);setSelected(old=>old.filter(id=>list.some(row=>row.id===id)));setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 const filtered=useMemo(()=>rows.filter(row=>(tab==="Semua"||category(row.stage)===tab)&&[row.title,row.description||"",row.hashtags||"",row.tags||""].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,tab,search]);
 function change(id:string,key:keyof Draft,value:string){setDrafts(old=>({...old,[id]:{...old[id],[key]:value}}));}
 async function save(id:string){
  const db=supabase();if(!db)return;const item=drafts[id];if(!item?.title.trim()){setError("Judul video wajib diisi.");return;}
  setBusy(id);setError("");
  const {error:saveError}=await db.from("shorts").update({title:item.title.trim(),description:item.description||null,hashtags:item.hashtags||null,tags:item.tags||null,playlist:item.playlist||null,updated_at:new Date().toISOString()}).eq("id",id);
  if(saveError)setError(saveError.message);else{setRows(old=>old.map(row=>row.id===id?{...row,...item}:row));setEditing(null);}
  setBusy("");
 }
 async function saveSchedule(id:string){
  const db=supabase();if(!db)return;const value=scheduleDrafts[id]||"";const row=rows.find(item=>item.id===id);if(!row)return;
  const scheduledAt=value?new Date(value).toISOString():null;
  if(value&&new Date(value).getTime()<=Date.now()){setError("Jadwal harus diatur pada waktu yang akan datang.");return;}
  const stage=value?"Terjadwal":(row.stage==="Terjadwal"?"Siap Upload":row.stage);
  setBusy(id);setError("");
  const {error:e}=await db.from("shorts").update({scheduled_at:scheduledAt,stage,updated_at:new Date().toISOString()}).eq("id",id);
  if(e)setError(e.message);else{setRows(old=>old.map(item=>item.id===id?{...item,scheduled_at:scheduledAt,stage}:item));}
  setBusy("");
 }
 async function generateThumbnail(row:ShortRow){
  const db=supabase();if(!db)return;
  setBusy("thumb-"+row.id);setError("");
  let metadataSaved=false;
  try{
   const {data:sessionData,error:sessionError}=await db.auth.getSession();
   if(sessionError||!sessionData.session?.access_token)throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
   const currentTitle=drafts[row.id]?.title||row.title;
   const sourceText=(row.notes||drafts[row.id]?.description||row.description||currentTitle||"").slice(0,5000);
   if(!row.notes&&!drafts[row.id]?.description&&!row.description&&/^Short Baru/i.test(currentTitle))throw new Error("Isi kata-kata bijak atau deskripsi video belum tersedia. Lengkapi detail video terlebih dahulu agar AI dapat membuat thumbnail dan metadata yang sesuai.");
   const headers={"content-type":"application/json",authorization:"Bearer "+sessionData.session.access_token};

   const metadataResponse=await fetch("/api/short-metadata",{method:"POST",headers,body:JSON.stringify({text:sourceText,title:currentTitle})});
   const metadata=await metadataResponse.json();
   if(!metadataResponse.ok)throw new Error(metadata.error||"AI gagal membuat judul, deskripsi, hashtag, dan tag.");
   const nextDraft:Draft={...drafts[row.id],title:metadata.title,description:metadata.description,hashtags:metadata.hashtags,tags:metadata.tags,playlist:drafts[row.id]?.playlist||"Kehidupan"};
   const {error:metadataError}=await db.from("shorts").update({title:nextDraft.title,description:nextDraft.description,hashtags:nextDraft.hashtags,tags:nextDraft.tags,updated_at:new Date().toISOString()}).eq("id",row.id);
   if(metadataError)throw metadataError;
   metadataSaved=true;
   setDrafts(old=>({...old,[row.id]:nextDraft}));
   setRows(old=>old.map(item=>item.id===row.id?{...item,...nextDraft}:item));

   const response=await fetch("/api/thumbnail",{method:"POST",headers,body:JSON.stringify({text:sourceText,title:nextDraft.title})});
   const result=await response.json();
   if(!response.ok)throw new Error((result.error||"AI gagal membuat gambar thumbnail.")+" Judul, deskripsi, hashtag, dan tag sudah berhasil dibuat dan disimpan.");
   const binary=atob(result.image);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
   const imageBlob=new Blob([bytes],{type:"image/png"});
   const image=new Image();image.src=URL.createObjectURL(imageBlob);await image.decode();
   const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1920;
   const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas tidak tersedia.");
   const scale=Math.max(canvas.width/image.width,canvas.height/image.height);const w=image.width*scale;const h=image.height*scale;
   ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
   URL.revokeObjectURL(image.src);
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Gagal menyiapkan file thumbnail.")),"image/png"));
   const {data:auth}=await db.auth.getUser();if(!auth.user)throw new Error("Sesi login berakhir.");
   const path=auth.user.id+"/"+row.id+"-"+Date.now()+".png";
   const {error:uploadError}=await db.storage.from("short-thumbnails").upload(path,blob,{contentType:"image/png",cacheControl:"3600",upsert:false});
   if(uploadError)throw uploadError;
   const {error:updateError}=await db.from("shorts").update({thumbnail_url:path,updated_at:new Date().toISOString()}).eq("id",row.id);
   if(updateError){await db.storage.from("short-thumbnails").remove([path]);throw updateError;}
   if(row.thumbnail_url&&row.thumbnail_url!==path)await db.storage.from("short-thumbnails").remove([row.thumbnail_url]);
   const {data:signed}=await db.storage.from("short-thumbnails").createSignedUrl(path,3600);
   setRows(old=>old.map(item=>item.id===row.id?{...item,thumbnail_url:path}:item));
   if(signed?.signedUrl)setThumbnailUrls(old=>({...old,[row.id]:signed.signedUrl}));
  }catch(error){const message=error instanceof Error?error.message:"Gagal membuat thumbnail dan metadata.";setError(metadataSaved&&!message.includes("sudah berhasil dibuat dan disimpan")?message+" Metadata video sudah tersimpan.":message);}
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
  const thumbnails=targets.map(row=>row.thumbnail_url).filter(Boolean) as string[];
  if(files.length)await db.storage.from("short-videos").remove(files);
  if(thumbnails.length)await db.storage.from("short-thumbnails").remove(thumbnails);
  setRows(old=>old.filter(row=>!ids.includes(row.id)));setSelected([]);setBusy("");
 }
 async function connectYoutube(){const db=supabase();if(!db)return;const {data}=await db.auth.getSession();if(!data.session?.access_token){setError("Silakan masuk kembali.");return;}setBusy("youtube-connect");setError("");try{const response=await fetch("/api/youtube/connect",{method:"POST",headers:{authorization:"Bearer "+data.session.access_token}});const result=await response.json();if(!response.ok)throw new Error(result.error||"Gagal memulai koneksi YouTube.");window.location.assign(result.url);}catch(error){setError(error instanceof Error?error.message:"Gagal menghubungkan YouTube.");setBusy("");}}
 async function uploadYoutube(row:ShortRow){const db=supabase();if(!db)return;const {data}=await db.auth.getSession();if(!data.session?.access_token){setError("Silakan masuk kembali.");return;}setBusy("youtube-"+row.id);setError("");try{const response=await fetch("/api/youtube/upload",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+data.session.access_token},body:JSON.stringify({id:row.id})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Gagal mengirim video ke YouTube.");setRows(old=>old.map(item=>item.id===row.id?{...item,youtube_video_id:result.youtube_video_id,youtube_url:result.youtube_url,stage:"Terjadwal"}:item));setError([result.thumbnail_warning,result.playlist_warning].filter(Boolean).join(" "));}catch(error){setError(error instanceof Error?error.message:"Upload ke YouTube gagal.");}setBusy("");}
 function toggle(id:string){setSelected(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 const allSelected=filtered.length>0&&filtered.every(row=>selected.includes(row.id));
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG SHORT · CONTENT STUDIO</div><h1>Daftar Short</h1><p className="sub">Kelola video, detail publikasi, dan status konten dalam satu tempat.</p></div><div className="shortsActions"><span className="youtubeConnection">{youtubeConnected?"YouTube terhubung"+(youtubeChannel?" · "+youtubeChannel:""):"YouTube belum terhubung"}</span><button className="shortsButton secondary" disabled={busy==="youtube-connect"} onClick={connectYoutube}>{youtubeConnected?"Hubungkan ulang":"Hubungkan YouTube"}</button><Link href="/editor" className="shortsButton">＋ Buat Short</Link><button className="shortsButton secondary" onClick={()=>{setLoading(true);load();}}>Muat ulang</button></div></header>
  {error&&<p className="shortError">{error}</p>}
  <section className="studioPanel">
   <div className="studioTabs">{tabs.map(name=><button key={name} className={tab===name?"studioTab active":"studioTab"} onClick={()=>setTab(name)}>{name}<span>{name==="Semua"?rows.length:rows.filter(row=>category(row.stage)===name).length}</span></button>)}</div>
   <div className="studioToolbar"><input aria-label="Cari konten" placeholder="Cari judul, deskripsi, hashtag, atau tag…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{filtered.length} video</span>{selected.length>0&&<button className="shortsButton danger" disabled={busy==="bulk"} onClick={()=>remove(selected)}>Hapus pilihan ({selected.length})</button>}</div>
   {loading?<div className="shortEmpty">Memuat daftar Short…</div>:filtered.length===0?<div className="shortEmpty">{rows.length===0?"Belum ada video Short. Buat video dari Studio Video, lalu hasilnya akan tersimpan otomatis di sini.":"Tidak ada konten yang cocok dengan pencarian atau filter ini."}</div>:
   <div className="studioTableWrap"><table className="studioTable"><thead><tr><th className="checkCol"><input type="checkbox" aria-label="Pilih semua" checked={allSelected} onChange={()=>setSelected(allSelected?selected.filter(id=>!filtered.some(row=>row.id===id)):[...new Set([...selected,...filtered.map(row=>row.id)])])}/></th><th>Video</th><th>Visibilitas</th><th>Tanggal</th><th></th></tr></thead><tbody>{filtered.map(row=><Fragment key={row.id}><tr>
    <td><input type="checkbox" aria-label={`Pilih ${row.title}`} checked={selected.includes(row.id)} onChange={()=>toggle(row.id)}/></td>
    <td><div className="studioVideoCell"><button className="studioThumb" onClick={()=>setPreview(row.id)} aria-label="Preview video">{thumbnailUrls[row.id]?<img src={thumbnailUrls[row.id]} alt="Thumbnail Short"/>:urls[row.id]?<video src={urls[row.id]} muted preload="metadata"/>:<span>▶</span>}</button><div className="studioVideoText"><button className="studioTitle" onClick={()=>setEditing(editing===row.id?null:row.id)}>{row.title||"Tanpa judul"}</button><small>{row.description||"Belum ada deskripsi"}</small><div className="studioRowActions"><button onClick={()=>setPreview(row.id)}>Preview</button><button onClick={()=>setEditing(editing===row.id?null:row.id)}>Edit detail</button>{urls[row.id]&&<a href={urls[row.id]} download={`kubang-short-${row.id}.mp4`}>Download</a>}{row.youtube_url&&<a href={row.youtube_url} target="_blank" rel="noreferrer">Lihat di YouTube</a>}{(!row.youtube_video_id||row.thumbnail_url)&&<button disabled={busy==="youtube-"+row.id||!youtubeConnected} onClick={()=>uploadYoutube(row)}>{busy==="youtube-"+row.id?"Mengirim…":row.youtube_video_id?"Kirim Thumbnail & Playlist":"Kirim ke YouTube"}</button>}</div></div></div>
    </td>
    <td><select className="studioStatus" value={row.stage} disabled={busy===row.id} onChange={e=>changeStage(row.id,e.target.value)}>{["Ide","Produksi","Subtitle","Siap Upload","Terjadwal","Terbit"].map(stage=><option key={stage}>{stage}</option>)}</select></td>
    <td><span className="studioDate">{row.scheduled_at?date(row.scheduled_at):date(row.published_at||row.created_at)}</span><small className="studioDateSub">{row.published_at?"Tanggal terbit":row.scheduled_at?dateTime(row.scheduled_at):"Dibuat"}</small></td>
    <td><button className="studioDelete" title="Hapus Short" onClick={()=>remove([row.id])}>⋮</button></td>
   </tr>{editing===row.id&&<tr className="studioEditorRow"><td colSpan={5}><div className="studioEditLayout"><div className="studioEditForm"><div className="studioEditFields"><label>Judul<input value={drafts[row.id]?.title||""} onChange={e=>change(row.id,"title",e.target.value)}/></label><label>Deskripsi<textarea value={drafts[row.id]?.description||""} onChange={e=>change(row.id,"description",e.target.value)}/></label><label>Hashtag<input value={drafts[row.id]?.hashtags||""} onChange={e=>change(row.id,"hashtags",e.target.value)} placeholder="#shorts #katabijak"/></label><label>Tag<input value={drafts[row.id]?.tags||""} onChange={e=>change(row.id,"tags",e.target.value)} placeholder="kata bijak, motivasi, kehidupan"/></label><label>Playlist<select value={drafts[row.id]?.playlist||"Kehidupan"} onChange={e=>change(row.id,"playlist",e.target.value)}><option value="Kehidupan">Kehidupan</option><option value="Kata Bijak">Kata Bijak</option><option value="Renungan">Renungan</option></select></label></div><div className="thumbnailTools"><div><b>Thumbnail AI</b><small>{thumbnailUrls[row.id]?"Thumbnail sudah dibuat. Bisa dibuat ulang kapan saja.":"Buat sampul visual otomatis dari isi kata-kata bijak."}</small></div><button className="shortsButton secondary" disabled={busy==="thumb-"+row.id} onClick={()=>generateThumbnail(row)}>{busy==="thumb-"+row.id?"Membuat thumbnail & metadata…":thumbnailUrls[row.id]?"✨ Buat Ulang Thumbnail + Metadata":"✨ Buat Thumbnail AI"}</button></div><label>Jadwal terbit<input type="datetime-local" value={scheduleDrafts[row.id]||""} onChange={e=>setScheduleDrafts(old=>({...old,[row.id]:e.target.value}))}/></label><div className="studioEditActions"><button className="shortsButton" disabled={busy===row.id} onClick={()=>save(row.id)}>{busy===row.id?"Menyimpan…":"Simpan detail"}</button><button className="shortsButton secondary" disabled={busy===row.id} onClick={()=>saveSchedule(row.id)}>Simpan jadwal</button><button className="shortsButton secondary" onClick={()=>setEditing(null)}>Tutup</button></div></div><aside className="studioVideoPreview"><b>Preview Video</b>{urls[row.id]?<video src={urls[row.id]} controls playsInline preload="metadata"/>:<div className="studioThumbnailEmpty"><span>▶</span><small>Video belum tersedia</small></div>}</aside><aside className="studioThumbnailPreview"><b>Preview Thumbnail</b>{thumbnailUrls[row.id]?<img src={thumbnailUrls[row.id]} alt={`Preview thumbnail ${row.title}`}/>:<div className="studioThumbnailEmpty"><span>▧</span><small>Thumbnail belum tersedia</small></div>}<small>{thumbnailUrls[row.id]?"Tampilan thumbnail yang akan digunakan.":"Buat thumbnail AI untuk melihat hasilnya di sini."}</small></aside></div></td></tr>}</Fragment>)}</tbody></table></div>}
  </section>
  {preview&&<div className="studioModal" onClick={()=>setPreview(null)}><div className="studioModalContent" onClick={e=>e.stopPropagation()}><button className="studioModalClose" onClick={()=>setPreview(null)}>×</button>{urls[preview]?<video src={urls[preview]} controls autoPlay playsInline/>:<p>File video tidak tersedia.</p>}<strong>{rows.find(row=>row.id===preview)?.title}</strong></div></div>}
  <footer>KUBANG SHORT · CONTENT STUDIO</footer>
 </div></main>;
}
