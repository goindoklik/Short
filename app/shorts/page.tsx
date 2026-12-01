"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type ShortRow = {
  id:string; title:string; description:string|null; hashtags:string|null; tags:string|null;
  stage:string; video_url:string|null; thumbnail_url?:string|null; notes?:string|null; created_at:string;
  scheduled_at?:string|null; published_at?:string|null; youtube_video_id?:string|null; youtube_url?:string|null; playlist?:string|null;
};
type Draft = {title:string;description:string;hashtags:string;tags:string;playlist:string;quote:string};
let client:SupabaseClient|null=null;
function supabase(){if(!client&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return client;}
const tabs=["Semua","Draf","Siap Upload","Terjadwal","Dipublikasikan","Sudah di YouTube"];
function category(stage:string){if(stage==="Terbit")return "Dipublikasikan";if(stage==="Terjadwal")return "Terjadwal";if(stage==="Siap Upload")return "Siap Upload";return "Draf";}
function date(value?:string|null){return value?new Date(value).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"}):"—";}
function localDateTime(value?:string|null){if(!value)return "";const d=new Date(value);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
function suggestedSchedule(playlist:string){const hour=playlist==="Kehidupan"?7:playlist==="Renungan"?12:19;const now=new Date();const target=new Date(now);target.setHours(hour,0,0,0);if(target.getTime()<=now.getTime())target.setDate(target.getDate()+1);const pad=(n:number)=>String(n).padStart(2,"0");return `${target.getFullYear()}-${pad(target.getMonth()+1)}-${pad(target.getDate())}T${pad(hour)}:00`;}
function dateTime(value?:string|null){return value?new Date(value).toLocaleString("id-ID",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit"}):"—";}

export default function ShortsPage(){
 const [rows,setRows]=useState<ShortRow[]>([]);
 const [urls,setUrls]=useState<Record<string,string>>({});
 const [audioUrls,setAudioUrls]=useState<Record<string,string>>({});
 const [assetNames,setAssetNames]=useState<Record<string,{background:string;audio:string}>>({});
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
  const nextDrafts:Record<string,Draft>={};const nextUrls:Record<string,string>={};const nextAudioUrls:Record<string,string>={};const nextThumbs:Record<string,string>={};const nextSchedules:Record<string,string>={};
  const nextAssetNames:Record<string,{background:string;audio:string}>={};
  if(list.length){
   const {data:assets}=await db.from("assets").select("short_id,file_url,name,asset_type").in("short_id",list.map(item=>item.id));
   await Promise.all((assets||[]).map(async asset=>{
    const current=nextAssetNames[asset.short_id]||{background:"",audio:""};
    if(asset.asset_type==="audio"){current.audio=asset.name||asset.file_url?.split("/").pop()||"Musik tersimpan";const {data:signed}=await db.storage.from("bank-short-assets").createSignedUrl(asset.file_url,3600);if(signed?.signedUrl)nextAudioUrls[asset.short_id]=signed.signedUrl;}
    if(asset.asset_type==="background_video")current.background=asset.name||asset.file_url?.split("/").pop()||"Background tersimpan";
    nextAssetNames[asset.short_id]=current;
   }));
  }
  await Promise.all(list.map(async item=>{
   nextDrafts[item.id]={title:item.title||"",description:item.description||"",hashtags:item.hashtags||"",tags:item.tags||"",playlist:item.playlist||"Kehidupan",quote:item.notes||""};
   nextSchedules[item.id]=localDateTime(item.scheduled_at)||suggestedSchedule(item.playlist||"Kehidupan");
   if(item.video_url){const {data:signed}=await db.storage.from("short-videos").createSignedUrl(item.video_url,3600);if(signed?.signedUrl)nextUrls[item.id]=signed.signedUrl;}
   if(item.thumbnail_url){const {data:signed}=await db.storage.from("short-thumbnails").createSignedUrl(item.thumbnail_url,3600);if(signed?.signedUrl)nextThumbs[item.id]=signed.signedUrl;}
  }));
  setDrafts(nextDrafts);setUrls(nextUrls);setAudioUrls(nextAudioUrls);setAssetNames(nextAssetNames);setThumbnailUrls(nextThumbs);setScheduleDrafts(nextSchedules);setSelected(old=>old.filter(id=>list.some(row=>row.id===id)));setLoading(false);
 },[]);
 useEffect(()=>{load();},[load]);
 const filtered=useMemo(()=>rows.filter(row=>(tab==="Semua"||(tab==="Sudah di YouTube"?!!(row.youtube_video_id||row.youtube_url):tab==="Terjadwal"?category(row.stage)==="Terjadwal"&&!row.youtube_video_id&&!row.youtube_url:category(row.stage)===tab))&&[row.title,row.description||"",row.notes||"",row.hashtags||"",row.tags||""].join(" ").toLowerCase().includes(search.toLowerCase())),[rows,tab,search]);
 function change(id:string,key:keyof Draft,value:string){setDrafts(old=>({...old,[id]:{...old[id],[key]:value}}));if(key==="playlist"&&!rows.find(row=>row.id===id)?.scheduled_at){setScheduleDrafts(old=>({...old,[id]:suggestedSchedule(value)}));}}
 async function save(id:string){
  const db=supabase();if(!db)return;const item=drafts[id];if(!item?.title.trim()){setError("Judul video wajib diisi.");return;}
  setBusy(id);setError("");
  const {error:saveError}=await db.from("shorts").update({title:item.title.trim(),description:item.description||null,hashtags:item.hashtags||null,tags:item.tags||null,playlist:item.playlist||null,notes:item.quote||null,updated_at:new Date().toISOString()}).eq("id",id);
  if(saveError)setError(saveError.message);else{setRows(old=>old.map(row=>row.id===id?{...row,...item,notes:item.quote||null}:row));setEditing(null);}
  setBusy("");
 }


 async function replaceSourceAsset(shortId:string,type:"background_video"|"audio",file:File){
  const db=supabase();if(!db)return;
  const label=type==="background_video"?"Background video":"Musik latar";
  setBusy("asset-"+shortId+"-"+type);setError("");
  try{
   const {data:auth}=await db.auth.getUser();if(!auth.user)throw new Error("Silakan masuk kembali.");
   const {data:oldAsset,error:findError}=await db.from("assets").select("id,file_url").eq("short_id",shortId).eq("asset_type",type).maybeSingle();
   if(findError)throw findError;
   const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
   const path=`${auth.user.id}/${shortId}-${crypto.randomUUID()}-${safeName}`;
   const {error:uploadError}=await db.storage.from("bank-short-assets").upload(path,file,{contentType:file.type||(type==="audio"?"audio/mpeg":"video/mp4"),cacheControl:"3600",upsert:false});
   if(uploadError)throw uploadError;
   let writeError;
   if(oldAsset){
    const result=await db.from("assets").update({name:file.name,file_url:path}).eq("id",oldAsset.id);
    writeError=result.error;
   }else{
    const result=await db.from("assets").insert({user_id:auth.user.id,short_id:shortId,asset_type:type,name:file.name,file_url:path});
    writeError=result.error;
   }
   if(writeError){await db.storage.from("bank-short-assets").remove([path]);throw writeError;}
   if(oldAsset?.file_url)await db.storage.from("bank-short-assets").remove([oldAsset.file_url]);
   setAssetNames(old=>({...old,[shortId]:{...(old[shortId]||{background:"",audio:""}),[type==="audio"?"audio":"background"]:file.name}}));
   if(type==="audio"){
    const {data:signed}=await db.storage.from("bank-short-assets").createSignedUrl(path,3600);
    if(signed?.signedUrl)setAudioUrls(old=>({...old,[shortId]:signed.signedUrl}));
   }
   setError(label+" berhasil disimpan untuk Short ini.");
  }catch(error){setError(error instanceof Error?error.message:"Gagal menyimpan "+label+".");}
  finally{setBusy("");}
 }

 async function downloadThumbnail(row:ShortRow){
  if(!row.thumbnail_url){setError("Thumbnail belum tersedia untuk Short ini.");return;}
  setBusy("thumb-download-"+row.id);setError("");
  try{
   let url=thumbnailUrls[row.id];
   if(!url){const db=supabase();if(!db)throw new Error("Koneksi database tidak tersedia.");const {data,error}=await db.storage.from("short-thumbnails").createSignedUrl(row.thumbnail_url,3600);if(error||!data?.signedUrl)throw new Error("Gagal mengakses Thumbnail.");url=data.signedUrl;}
   const response=await fetch(url);if(!response.ok)throw new Error("Gagal mengunduh Thumbnail.");
   const blob=await response.blob();const objectUrl=URL.createObjectURL(blob);
   const filename=(row.title||"thumbnail").replace(/[\\/:*?"<>|]/g,"-").replace(/\\s+/g," ").trim().slice(0,100)||"thumbnail";
   const link=document.createElement("a");link.href=objectUrl;link.download=filename+".png";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
  }catch(error){setError(error instanceof Error?error.message:"Gagal mengunduh Thumbnail.");}
  finally{setBusy("");}
 }
 async function downloadAllThumbnails(){
  const targets=rows.filter(row=>!!row.thumbnail_url);
  if(!targets.length){setError("Belum ada Thumbnail yang tersimpan.");return;}
  setBusy("zip");setError("");
  try{
   const encoder=new TextEncoder();
   const crc32=(bytes:Uint8Array)=>{let crc=0xffffffff;for(const byte of bytes){crc^=byte;for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}return (crc^0xffffffff)>>>0;};
   const u16=(v:number)=>[v&255,(v>>>8)&255],u32=(v:number)=>[v&255,(v>>>8)&255,(v>>>16)&255,(v>>>24)&255];
   const header=(parts:number[])=>new Uint8Array(parts);
   const asArrayBuffer=(bytes:Uint8Array):ArrayBuffer=>{const copy=new ArrayBuffer(bytes.byteLength);new Uint8Array(copy).set(bytes);return copy;};
   const localParts:ArrayBuffer[]=[];const centralParts:ArrayBuffer[]=[];let localSize=0,centralSize=0;const usedNames=new Set<string>();
   for(const row of targets){
    let url=thumbnailUrls[row.id];
    if(!url){const db=supabase();if(!db)throw new Error("Koneksi database tidak tersedia.");const {data,error}=await db.storage.from("short-thumbnails").createSignedUrl(row.thumbnail_url!,3600);if(error||!data?.signedUrl)throw new Error("Gagal mengakses Thumbnail: "+row.title);url=data.signedUrl;}
    const response=await fetch(url);if(!response.ok)throw new Error("Gagal mengunduh Thumbnail: "+row.title);
    const bytes=new Uint8Array(await response.arrayBuffer());const base=(row.title||"thumbnail").replace(/[\\/:*?"<>|]/g,"-").replace(/\\s+/g," ").trim().slice(0,100)||"thumbnail";
    let name=base+".png",n=2;while(usedNames.has(name.toLowerCase()))name=base+" ("+(n++)+").png";usedNames.add(name.toLowerCase());
    const nameBytes=encoder.encode(name),crc=crc32(bytes),now=new Date(),time=(now.getHours()<<11)|(now.getMinutes()<<5)|Math.floor(now.getSeconds()/2),date=((Math.max(1980,now.getFullYear())-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate();
    const localHeader=header([...u32(0x04034b50),...u16(20),...u16(0x0800),...u16(0),...u16(time),...u16(date),...u32(crc),...u32(bytes.length),...u32(bytes.length),...u16(nameBytes.length),...u16(0),...nameBytes]);
    localParts.push(asArrayBuffer(localHeader),asArrayBuffer(bytes));localSize+=localHeader.length+bytes.length;
    const centralHeader=header([...u32(0x02014b50),...u16(20),...u16(20),...u16(0x0800),...u16(0),...u16(time),...u16(date),...u32(crc),...u32(bytes.length),...u32(bytes.length),...u16(nameBytes.length),...u16(0),...u16(0),...u16(0),...u16(0),...u32(0),...u32(localSize-localHeader.length-bytes.length),...nameBytes]);
    centralParts.push(asArrayBuffer(centralHeader));centralSize+=centralHeader.length;
   }
   const endRecord=header([...u32(0x06054b50),...u16(0),...u16(0),...u16(targets.length),...u16(targets.length),...u32(centralSize),...u32(localSize),...u16(0)]);
   const archive=new Blob([...localParts,...centralParts,asArrayBuffer(endRecord)],{type:"application/zip"});
   const objectUrl=URL.createObjectURL(archive),link=document.createElement("a");link.href=objectUrl;link.download="Semua-Thumbnail-Kubang-Short.zip";document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(objectUrl),30000);
   setError("Berhasil menyiapkan ZIP berisi "+targets.length+" Thumbnail.");
  }catch(error){setError(error instanceof Error?error.message:"Gagal membuat ZIP Thumbnail.");}
  finally{setBusy("");}
 }

 async function renderQuoteOnly(row:ShortRow){
  const db=supabase();if(!db)return;
  const quote=(drafts[row.id]?.quote||"").trim();
  const sourceUrl=urls[row.id];
  const audioUrl=audioUrls[row.id];
  if(!quote){setError("Isi Teks Kata Bijak terlebih dahulu, lalu simpan detail.");return;}
  if(!sourceUrl||!row.video_url){setError("File MP4 sumber tidak tersedia. Muat ulang daftar Short lalu coba lagi.");return;}
  if(!audioUrl){setError("MP3 asli tidak ditemukan pada Short ini. MP3 harus disimpan saat produksi melalui Editor/Bank Short.");return;}
  if(typeof MediaRecorder==="undefined"||!HTMLCanvasElement.prototype.captureStream){setError("Browser belum mendukung render video. Gunakan Chrome atau Edge terbaru.");return;}
  setBusy("render-"+row.id);setError("Menyiapkan render teks, MP3 asli, dan background looping. MP4 asli tetap aman.");
  let mediaStream:MediaStream|null=null;let watchdog:number|null=null;let video:HTMLVideoElement|null=null;let audio:HTMLAudioElement|null=null;let audioContext:AudioContext|null=null;let raf=0;
  try{
   const {data:auth}=await db.auth.getUser();if(!auth.user)throw new Error("Sesi login berakhir. Silakan masuk kembali.");
   video=document.createElement("video");video.crossOrigin="anonymous";video.preload="auto";video.playsInline=true;video.muted=true;video.loop=true;video.src=sourceUrl;
   audio=new Audio();audio.crossOrigin="anonymous";audio.preload="auto";audio.loop=false;audio.src=audioUrl;
   await Promise.all([
    new Promise<void>((resolve,reject)=>{if(video!.readyState>=1)resolve();else{video!.onloadedmetadata=()=>resolve();video!.onerror=()=>reject(new Error("MP4 background sumber tidak dapat dibaca browser."));}}),
    new Promise<void>((resolve,reject)=>{audio!.onloadedmetadata=()=>resolve();audio!.onerror=()=>reject(new Error("MP3 asli tidak dapat dibaca browser."));})
   ]);
   if(!Number.isFinite(audio.duration)||audio.duration<=0)throw new Error("Durasi MP3 asli tidak valid.");
   const duration=audio.duration;
   await Promise.all([
    new Promise<void>((resolve,reject)=>{if(video!.readyState>=2)resolve();else{video!.oncanplay=()=>resolve();video!.onerror=()=>reject(new Error("Background gagal dimuat."));}}),
    new Promise<void>((resolve,reject)=>{if(audio!.readyState>=2)resolve();else{audio!.oncanplay=()=>resolve();audio!.onerror=()=>reject(new Error("MP3 gagal dimuat."));}})
   ]);
   const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1920;
   const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas tidak tersedia.");
   const canvasStream=canvas.captureStream(30);
   mediaStream=canvasStream;
   audioContext=new AudioContext();
   const audioSource=audioContext.createMediaElementSource(audio);
   const audioDestination=audioContext.createMediaStreamDestination();
   audioSource.connect(audioDestination);
   audioDestination.stream.getAudioTracks().forEach(track=>mediaStream!.addTrack(track));
   const mimeType=[
     "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
     "video/mp4",
     "video/webm;codecs=vp9,opus",
     "video/webm;codecs=vp8,opus",
     "video/webm"
    ].find(type=>MediaRecorder.isTypeSupported(type));
   if(!mimeType)throw new Error("Format rekaman tidak didukung browser.");
   const recorder=new MediaRecorder(mediaStream,{mimeType,videoBitsPerSecond:5000000});
   const chunks:BlobPart[]=[];
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   const stopped=new Promise<Blob>((resolve,reject)=>{recorder.onerror=()=>reject(new Error("Perekaman ulang gagal."));recorder.onstop=()=>resolve(new Blob(chunks,{type:mimeType}));});
   const lines=quote.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   await document.fonts.ready;
   const paint=()=>{
    const vw=video!.videoWidth||1080,vh=video!.videoHeight||1920,scale=Math.max(1080/vw,1920/vh),w=vw*scale,h=vh*scale;
    ctx.fillStyle="#000";ctx.fillRect(0,0,1080,1920);ctx.drawImage(video!, (1080-w)/2,(1920-h)/2,w,h);
    const shade=ctx.createLinearGradient(0,0,0,1920);shade.addColorStop(0,"rgba(0,0,0,.18)");shade.addColorStop(.35,"rgba(0,0,0,.38)");shade.addColorStop(.65,"rgba(0,0,0,.38)");shade.addColorStop(1,"rgba(0,0,0,.55)");ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
    const maxWidth=850;const wrapped:string[]=[];let currentLine="";
    ctx.font="600 68px Arial,sans-serif";
    for(const paragraph of lines){for(const word of paragraph.split(/\s+/)){const candidate=currentLine?currentLine+" "+word:word;if(ctx.measureText(candidate).width>maxWidth&&currentLine){wrapped.push(currentLine);currentLine=word;}else currentLine=candidate;}if(currentLine){wrapped.push(currentLine);currentLine="";}}
    const lineHeight=92,startY=960-((wrapped.length-1)*lineHeight)/2;
    ctx.save();ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="600 68px Arial,sans-serif";ctx.shadowColor="rgba(0,0,0,0.75)";ctx.shadowBlur=22;ctx.shadowOffsetY=5;ctx.fillStyle="#ffffff";
    wrapped.forEach((line,index)=>ctx.fillText(line,540,startY+index*lineHeight,maxWidth));ctx.restore();
    ctx.save();ctx.font="600 30px Arial,sans-serif";ctx.fillStyle="rgba(255,255,255,.8)";ctx.textAlign="center";ctx.fillText("KUBANG KATA",540,1780);ctx.restore();
   };
   video.pause();video.currentTime=0;audio.pause();audio.currentTime=0;
   await audioContext.resume();
   recorder.start(1000);
   await Promise.all([video.play(),audio.play()]);
   let startedAt=performance.now();
   const stopRecording=()=>{if(raf)cancelAnimationFrame(raf);if(recorder.state==="recording")recorder.stop();};
   audio.onended=stopRecording;
   const frame=(now:number)=>{if(!video)return;paint();const elapsed=(now-startedAt)/1000;if(elapsed<duration)raf=requestAnimationFrame(frame);else{cancelAnimationFrame(raf);stopRecording();}};
   raf=requestAnimationFrame(frame);
   watchdog=window.setTimeout(()=>{cancelAnimationFrame(raf);stopRecording();},(duration+5)*1000);
   const recorded=await stopped;if(watchdog!==null){clearTimeout(watchdog);watchdog=null;}
   video.pause();audio.pause();canvasStream.getTracks().forEach(t=>t.stop());mediaStream=null;
   if(audioContext&&audioContext.state!=="closed"){await audioContext.close();audioContext=null;}
   if(!recorded.size)throw new Error("Hasil render kosong.");
   let mp4:Blob;
   if(mimeType.startsWith("video/mp4"))mp4=new Blob([recorded],{type:"video/mp4"});
   else{
    setError("Perekaman selesai. Mengonversi video dan MP3 ke MP4...");
    const {createFFmpeg,fetchFile}=await import("@ffmpeg/ffmpeg");
    const ffmpeg=createFFmpeg({log:false,mainName:"main",corePath:"https://unpkg.com/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js"});
    try{await ffmpeg.load();ffmpeg.FS("writeFile","source.webm",await fetchFile(recorded));await ffmpeg.run("-y","-i","source.webm","-t",String(duration),"-c:v","libx264","-preset","ultrafast","-pix_fmt","yuv420p","-c:a","aac","-b:a","192k","-movflags","+faststart","render-text.mp4");const data=ffmpeg.FS("readFile","render-text.mp4");if(!data.length)throw new Error("Konversi tidak menghasilkan MP4.");mp4=new Blob([new Uint8Array(data).buffer as ArrayBuffer],{type:"video/mp4"});}finally{ffmpeg.exit();}
   }
   const validationUrl=URL.createObjectURL(mp4);
   try{
    const check=document.createElement("video");check.preload="metadata";check.src=validationUrl;
    await new Promise<void>((resolve,reject)=>{check.onloadedmetadata=()=>resolve();check.onerror=()=>reject(new Error("MP4 hasil render tidak dapat dibaca."));});
    if(check.videoWidth<=0||!Number.isFinite(check.duration)||check.duration<Math.max(1,duration*.8))throw new Error("Hasil render tidak lengkap: durasi/video tidak sesuai durasi MP3 asli. MP4 asli tidak diganti.");
    check.removeAttribute("src");check.load();
   }finally{URL.revokeObjectURL(validationUrl);}
   const newPath=auth.user.id+"/"+row.id+"-text-"+crypto.randomUUID()+".mp4";
   const {error:uploadError}=await db.storage.from("short-videos").upload(newPath,mp4,{contentType:"video/mp4",cacheControl:"3600",upsert:false});
   if(uploadError)throw uploadError;
   const {error:updateError}=await db.from("shorts").update({video_url:newPath,notes:quote,updated_at:new Date().toISOString()}).eq("id",row.id);
   if(updateError){await db.storage.from("short-videos").remove([newPath]);throw updateError;}
   if(row.video_url)await db.storage.from("short-videos").remove([row.video_url]);
   const {data:signed}=await db.storage.from("short-videos").createSignedUrl(newPath,3600);
   setRows(old=>old.map(item=>item.id===row.id?{...item,video_url:newPath,notes:quote}:item));
   if(signed?.signedUrl)setUrls(old=>({...old,[row.id]:signed.signedUrl}));
   setError("Berhasil! Kata bijak tampil di video, MP3 asli menjadi audio utama, dan background di-loop sampai durasi musik selesai.");
  }catch(err){setError("Render teks gagal: "+(err instanceof Error?err.message:"Terjadi kesalahan.")+" MP4 asli tetap dipertahankan.");}
  finally{if(watchdog!==null)clearTimeout(watchdog);if(mediaStream)mediaStream.getTracks().forEach(t=>t.stop());if(audioContext&&audioContext.state!=="closed")await audioContext.close();if(video){video.pause();video.removeAttribute("src");video.load();}if(audio){audio.pause();audio.removeAttribute("src");audio.load();}setBusy("");}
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
  try{
   const {data:sessionData,error:sessionError}=await db.auth.getSession();
   if(sessionError||!sessionData.session?.access_token)throw new Error("Sesi login tidak ditemukan. Silakan masuk kembali.");
   const currentTitle=drafts[row.id]?.title||row.title;
   const sourceText=(row.notes||drafts[row.id]?.description||row.description||currentTitle||"").slice(0,5000);
   if(!sourceText.trim())throw new Error("Isi kata-kata bijak atau deskripsi video belum tersedia untuk membuat thumbnail.");
   const headers={"content-type":"application/json",authorization:"Bearer "+sessionData.session.access_token};

   const response=await fetch("/api/thumbnail",{method:"POST",headers,body:JSON.stringify({text:sourceText,title:currentTitle})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"AI gagal membuat gambar thumbnail.");
   const binary=atob(result.image);const bytes=new Uint8Array(binary.length);for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
   const imageBlob=new Blob([bytes],{type:"image/png"});
   const imageUrl=URL.createObjectURL(imageBlob);
   try{
    const image=new Image();image.src=imageUrl;await image.decode();
    const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1920;
    const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas tidak tersedia.");
    const scale=Math.max(canvas.width/image.width,canvas.height/image.height);const w=image.width*scale;const h=image.height*scale;
    ctx.drawImage(image,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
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
   }finally{URL.revokeObjectURL(imageUrl);}
  }catch(error){setError(error instanceof Error?error.message:"Gagal membuat thumbnail.");}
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
   <div className="studioTabs">{tabs.map(name=><button key={name} className={tab===name?"studioTab active":"studioTab"} onClick={()=>setTab(name)}>{name}<span>{name==="Semua"?rows.length:name==="Sudah di YouTube"?rows.filter(row=>!!(row.youtube_video_id||row.youtube_url)).length:name==="Terjadwal"?rows.filter(row=>category(row.stage)==="Terjadwal"&&!row.youtube_video_id&&!row.youtube_url).length:rows.filter(row=>category(row.stage)===name).length}</span></button>)}</div>
   <div className="studioToolbar"><input aria-label="Cari konten" placeholder="Cari judul, deskripsi, hashtag, atau tag…" value={search} onChange={e=>setSearch(e.target.value)}/><span>{filtered.length} video</span>{rows.some(row=>!!row.thumbnail_url)&&<button className="shortsButton secondary" disabled={busy==="zip"} onClick={downloadAllThumbnails}>{busy==="zip"?"Menyiapkan ZIP…":"Unduh Semua Thumbnail (ZIP) · "+rows.filter(row=>!!row.thumbnail_url).length}</button>}{selected.length>0&&<button className="shortsButton danger" disabled={busy==="bulk"} onClick={()=>remove(selected)}>Hapus pilihan ({selected.length})</button>}</div>
   {loading?<div className="shortEmpty">Memuat daftar Short…</div>:filtered.length===0?<div className="shortEmpty">{rows.length===0?"Belum ada video Short. Buat video dari Studio Video, lalu hasilnya akan tersimpan otomatis di sini.":"Tidak ada konten yang cocok dengan pencarian atau filter ini."}</div>:
   <div className="studioTableWrap"><table className="studioTable"><thead><tr><th className="checkCol"><input type="checkbox" aria-label="Pilih semua" checked={allSelected} onChange={()=>setSelected(allSelected?selected.filter(id=>!filtered.some(row=>row.id===id)):[...new Set([...selected,...filtered.map(row=>row.id)])])}/></th><th>Video</th><th>Background video</th><th>Musik latar</th><th>Visibilitas</th><th>Tanggal</th><th></th></tr></thead><tbody>{filtered.map(row=><Fragment key={row.id}><tr>
    <td><input type="checkbox" aria-label={`Pilih ${row.title}`} checked={selected.includes(row.id)} onChange={()=>toggle(row.id)}/></td>
    <td><div className="studioVideoCell"><button className="studioThumb" onClick={()=>setPreview(row.id)} aria-label="Preview video">{thumbnailUrls[row.id]?<img src={thumbnailUrls[row.id]} alt="Thumbnail Short"/>:urls[row.id]?<video src={urls[row.id]} muted preload="metadata"/>:<span>▶</span>}</button><div className="studioVideoText"><button className="studioTitle" onClick={()=>setEditing(editing===row.id?null:row.id)}>{row.title||"Tanpa judul"}</button><small>{row.description||"Belum ada deskripsi"}</small><div className="studioRowActions"><button onClick={()=>setPreview(row.id)}>Preview</button><button onClick={()=>setEditing(editing===row.id?null:row.id)}>Edit detail</button>{urls[row.id]&&<a href={urls[row.id]} target="_blank" rel="noreferrer">Download</a>}{row.youtube_url&&<a href={row.youtube_url} target="_blank" rel="noreferrer">Lihat di YouTube</a>}{(!row.youtube_video_id||row.thumbnail_url)&&<button disabled={busy==="youtube-"+row.id||!youtubeConnected} onClick={()=>uploadYoutube(row)}>{busy==="youtube-"+row.id?"Mengirim…":row.youtube_video_id?"Kirim Thumbnail & Playlist":"Kirim ke YouTube"}</button>}</div></div></div>
    </td>
    <td><span className="studioDate">{assetNames[row.id]?.background||"—"}</span></td>
    <td><span className="studioDate">{assetNames[row.id]?.audio||"—"}</span></td>
    <td><select className="studioStatus" value={row.stage} disabled={busy===row.id} onChange={e=>changeStage(row.id,e.target.value)}>{["Ide","Produksi","Subtitle","Siap Upload","Terjadwal","Terbit"].map(stage=><option key={stage}>{stage}</option>)}</select></td>
    <td><span className="studioDate">{row.scheduled_at?date(row.scheduled_at):date(row.published_at||row.created_at)}</span><small className="studioDateSub">{row.published_at?"Tanggal terbit":row.scheduled_at?dateTime(row.scheduled_at):"Dibuat"}</small></td>
    <td><button className="studioDelete" title="Hapus Short" onClick={()=>remove([row.id])}>⋮</button></td>
   </tr>{editing===row.id&&<tr className="studioEditorRow"><td colSpan={7}><div className="studioEditLayout"><div className="studioEditForm"><div className="studioEditFields"><label>Judul<input value={drafts[row.id]?.title||""} onChange={e=>change(row.id,"title",e.target.value)}/></label><label>Deskripsi<textarea value={drafts[row.id]?.description||""} onChange={e=>change(row.id,"description",e.target.value)}/></label><label>Teks Kata Bijak<textarea value={drafts[row.id]?.quote||""} onChange={e=>change(row.id,"quote",e.target.value)} placeholder="Masukkan teks kata bijak untuk Short ini…"/></label><label>Hashtag<input value={drafts[row.id]?.hashtags||""} onChange={e=>change(row.id,"hashtags",e.target.value)} placeholder="#shorts #katabijak"/></label><label>Tag<input value={drafts[row.id]?.tags||""} onChange={e=>change(row.id,"tags",e.target.value)} placeholder="kata bijak, motivasi, kehidupan"/></label><label>Playlist<select value={drafts[row.id]?.playlist||"Kehidupan"} onChange={e=>change(row.id,"playlist",e.target.value)}><option value="Kehidupan">Kehidupan</option><option value="Kata Bijak">Kata Bijak</option><option value="Renungan">Renungan</option></select></label><label>Background video<small>{assetNames[row.id]?.background||"Belum ada file sumber tersimpan"}</small><input type="file" accept="video/mp4,video/webm,video/quicktime" disabled={busy==="asset-"+row.id+"-background_video"} onChange={e=>{const file=e.target.files?.[0];if(file)replaceSourceAsset(row.id,"background_video",file);e.currentTarget.value="";}}/><small>Pilih file sumber untuk menyimpan atau mengganti background video.</small></label><label>Musik latar<small>{assetNames[row.id]?.audio||"Belum ada file sumber tersimpan"}</small><input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,.mp3,.wav,.m4a,.aac" disabled={busy==="asset-"+row.id+"-audio"} onChange={e=>{const file=e.target.files?.[0];if(file)replaceSourceAsset(row.id,"audio",file);e.currentTarget.value="";}}/><small>Pilih file sumber untuk menyimpan atau mengganti musik latar.</small></label></div><div className="thumbnailTools" style={{marginTop:14}}><div><b>Render Teks ke Video</b><small>Tambahkan teks kata bijak ke MP4 yang sudah ada. Video dan audio sumber dipertahankan; proses ini terpisah dari Buat &amp; Unduh MP4.</small></div><button className="shortsButton" disabled={busy==="render-"+row.id||!urls[row.id]||!(drafts[row.id]?.quote||"").trim()} onClick={()=>renderQuoteOnly(row)}>{busy==="render-"+row.id?"Merender teks…":"Render Teks ke Video"}</button></div><div className="thumbnailTools"><div><b>Thumbnail AI</b><small>{thumbnailUrls[row.id]?"Thumbnail sudah dibuat. Anda bisa mengunduhnya atau membuat thumbnail baru kapan saja.":"Buat thumbnail baru tanpa mengubah detail publikasi."}</small></div><div className="studioRowActions">{thumbnailUrls[row.id]&&<button className="shortsButton secondary" disabled={busy==="thumb-download-"+row.id} onClick={()=>downloadThumbnail(row)}>{busy==="thumb-download-"+row.id?"Mengunduh…":"↓ Download Thumbnail"}</button>}<button className="shortsButton secondary" disabled={busy==="thumb-"+row.id} onClick={()=>generateThumbnail(row)}>{busy==="thumb-"+row.id?"Membuat thumbnail…":"✨ Buat Baru"}</button></div></div><label>Jadwal terbit<input type="datetime-local" value={scheduleDrafts[row.id]||""} onChange={e=>setScheduleDrafts(old=>({...old,[row.id]:e.target.value}))}/></label><div className="studioEditActions"><button className="shortsButton" disabled={busy===row.id} onClick={()=>save(row.id)}>{busy===row.id?"Menyimpan…":"Simpan detail"}</button><button className="shortsButton secondary" disabled={busy===row.id} onClick={()=>saveSchedule(row.id)}>Simpan jadwal</button><button className="shortsButton secondary" onClick={()=>setEditing(null)}>Tutup</button></div></div><aside className="studioVideoPreview"><b>Preview Video</b>{urls[row.id]?<video src={urls[row.id]} controls playsInline preload="metadata"/>:<div className="studioThumbnailEmpty"><span>▶</span><small>Video belum tersedia</small></div>}</aside><aside className="studioThumbnailPreview"><b>Preview Thumbnail</b>{thumbnailUrls[row.id]?<img src={thumbnailUrls[row.id]} alt={`Preview thumbnail ${row.title}`}/>:<div className="studioThumbnailEmpty"><span>▧</span><small>Thumbnail belum tersedia</small></div>}<small>{thumbnailUrls[row.id]?"Tampilan thumbnail yang akan digunakan.":"Buat thumbnail baru untuk melihat hasilnya di sini."}</small></aside></div></td></tr>}</Fragment>)}</tbody></table></div>}
  </section>
  {preview&&<div className="studioModal" onClick={()=>setPreview(null)}><div className="studioModalContent" onClick={e=>e.stopPropagation()}><button className="studioModalClose" onClick={()=>setPreview(null)}>×</button>{urls[preview]?<video src={urls[preview]} controls autoPlay playsInline/>:<p>File video tidak tersedia.</p>}<strong>{rows.find(row=>row.id===preview)?.title}</strong></div></div>}
  <footer>KUBANG SHORT · CONTENT STUDIO</footer>
 </div></main>;
}
