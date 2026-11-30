"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

type Item={id:string;category:"Kehidupan"|"Renungan"|"Bijak";quote_text:string;background_path:string;background_name:string;music_path:string;music_name:string};
function client(){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;return u&&k?createClient(u,k):null;}

export default function RenderBankShort(){
 const [item,setItem]=useState<Item|null>(null),[videoUrl,setVideoUrl]=useState(""),[audioUrl,setAudioUrl]=useState("");
 const [duration,setDuration]=useState(60),[loading,setLoading]=useState(true),[rendering,setRendering]=useState(false),[progress,setProgress]=useState(0),[status,setStatus]=useState("");
 const videoRef=useRef<HTMLVideoElement|null>(null);
 const autoStarted=useRef(false);
 function reportBatchFailure(id:string,message:string){if(new URLSearchParams(window.location.search).get("auto")==="1")window.parent.postMessage({type:"kubang-batch-result",id,success:false,message},"*");}
 useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.get("auto")==="1"&&item&&!loading&&!autoStarted.current){autoStarted.current=true;void makeMp4();}},[item,loading]);
 useEffect(()=>{let v="",a="",alive=true;const id=new URLSearchParams(window.location.search).get("id")||"";(async()=>{const db=client();if(!db||!id){const message="Data antrean tidak ditemukan.";setStatus(message);setLoading(false);if(id)reportBatchFailure(id,message);return;}
  const {data:row,error}=await db.from("bank_short_items").select("*").eq("id",id).single();if(error||!row){const message=error?.message||"Antrean tidak ditemukan.";setStatus(message);setLoading(false);reportBatchFailure(id,message);return;}
  const {data:bg,error:bgErr}=await db.storage.from("bank-short-assets").download(row.background_path);if(bgErr||!bg){const message=bgErr?.message||"Background video gagal dibaca.";setStatus(message);setLoading(false);reportBatchFailure(id,message);return;}
  const {data:music,error:musicErr}=await db.storage.from("bank-short-assets").download(row.music_path);if(musicErr||!music){const message=musicErr?.message||"Musik latar gagal dibaca.";setStatus(message);setLoading(false);reportBatchFailure(id,message);return;}
  v=URL.createObjectURL(bg);a=URL.createObjectURL(music);if(alive){setItem(row as Item);setVideoUrl(v);setAudioUrl(a);setLoading(false);}else{URL.revokeObjectURL(v);URL.revokeObjectURL(a);}
 })();return()=>{alive=false;if(v)URL.revokeObjectURL(v);if(a)URL.revokeObjectURL(a);};},[]);
 async function makeMp4(){
  const db=client();if(!db||!item||!videoUrl||!audioUrl)return;
  if(typeof MediaRecorder==="undefined"||!HTMLCanvasElement.prototype.captureStream){setStatus("Gunakan Chrome atau Edge versi terbaru untuk membuat MP4.");return;}
  setRendering(true);setProgress(0);setStatus("Menyiapkan bahan video…");
  let audioContext:AudioContext|null=null,stream:MediaStream|null=null;
  try{
   const video=videoRef.current;if(!video)throw new Error("Video background belum siap.");
   await new Promise<void>((resolve,reject)=>{if(video.readyState>=2)resolve();else{video.oncanplay=()=>resolve();video.onerror=()=>reject(new Error("Video background tidak dapat dibaca."));}});
   video.currentTime=0;await video.play();
   const audio=new Audio(audioUrl);audio.loop=true;audio.preload="auto";
   audioContext=new AudioContext();const source=audioContext.createMediaElementSource(audio);const destination=audioContext.createMediaStreamDestination();source.connect(destination);await audioContext.resume();
   const canvas=document.createElement("canvas");canvas.width=1080;canvas.height=1920;const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas tidak tersedia.");
   stream=canvas.captureStream(30);destination.stream.getAudioTracks().forEach(t=>stream?.addTrack(t));
   const mime=["video/mp4;codecs=avc1.42E01E,mp4a.40.2","video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(x=>MediaRecorder.isTypeSupported(x));if(!mime)throw new Error("Browser tidak mendukung format rekaman.");const recordsMp4=mime.startsWith("video/mp4");
   const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});const chunks:BlobPart[]=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   const stopped=new Promise<Blob>((resolve,reject)=>{recorder.onerror=()=>reject(new Error("Perekaman gagal."));recorder.onstop=()=>resolve(new Blob(chunks,{type:mime}));});
   const lines=item.quote_text.split("\n").map(x=>x.trim()).filter(Boolean);const start=performance.now();let frame=0,last=0;
   const draw=(now:number)=>{const elapsed=Math.min((now-start)/1000,duration);const w=video.videoWidth||1080,h=video.videoHeight||1920,scale=Math.max(1080/w,1920/h),dw=w*scale,dh=h*scale;
    ctx.fillStyle="#000";ctx.fillRect(0,0,1080,1920);ctx.drawImage(video,(1080-dw)/2,(1920-dh)/2,dw,dh);
    const shade=ctx.createLinearGradient(0,0,0,1920);shade.addColorStop(0,"rgba(0,0,0,.18)");shade.addColorStop(.5,"rgba(0,0,0,.34)");shade.addColorStop(1,"rgba(0,0,0,.55)");ctx.fillStyle=shade;ctx.fillRect(0,0,1080,1920);
    const seg=duration/lines.length,index=Math.min(Math.floor(elapsed/seg),lines.length-1),within=(elapsed-index*seg)/seg,alpha=Math.max(.15,Math.min(1,within*5,(1-within)*5));
    const words=lines[index].split(/\s+/),wrapped:string[]=[];let line="";ctx.font="600 68px Arial,sans-serif";for(const word of words){const next=line?line+" "+word:word;if(ctx.measureText(next).width>850&&line){wrapped.push(line);line=word;}else line=next;}if(line)wrapped.push(line);
    ctx.save();ctx.globalAlpha=alpha;ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="600 68px Arial,sans-serif";ctx.shadowColor="rgba(0,0,0,.75)";ctx.shadowBlur=22;ctx.fillStyle="#fff";const lh=92,y=960-(wrapped.length-1)*lh/2;wrapped.forEach((t,i)=>ctx.fillText(t,540,y+i*lh,850));ctx.restore();
    ctx.save();ctx.font="600 30px Arial,sans-serif";ctx.fillStyle="rgba(255,255,255,.8)";ctx.textAlign="center";ctx.fillText("KUBANG KATA",540,1780);ctx.restore();
    if(now-last>300){setProgress(Math.round(elapsed/duration*35));last=now;}if(elapsed<duration)frame=requestAnimationFrame(draw);else{cancelAnimationFrame(frame);recorder.stop();}
   };
   recorder.start(1000);await audio.play();frame=requestAnimationFrame(draw);setStatus("Merekam video dan musik…");const webm=await stopped;video.pause();audio.pause();stream.getTracks().forEach(t=>t.stop());await audioContext.close();audioContext=null;
   if(!webm.size)throw new Error("Hasil rekaman kosong.");
   let mp4:Blob;
   if(recordsMp4){setProgress(55);setStatus("Rekaman sudah berformat MP4. Menyiapkan file…");mp4=new Blob([webm],{type:"video/mp4"});}
   else{setStatus("Memuat mesin konversi MP4…");const {createFFmpeg,fetchFile}=await import("@ffmpeg/ffmpeg");const ffmpeg=createFFmpeg({log:false,mainName:"main",corePath:"https://unpkg.com/@ffmpeg/core-st@0.11.1/dist/ffmpeg-core.js"});
   try{ffmpeg.setProgress(({ratio}:{ratio:number})=>{if(Number.isFinite(ratio)){setProgress(Math.min(88,55+Math.round(ratio*33)));setStatus("Mengubah rekaman menjadi MP4… "+Math.round(ratio*100)+"%");}});await ffmpeg.load();setStatus("Mesin konversi siap. Mengubah rekaman…");ffmpeg.FS("writeFile","input.webm",await fetchFile(webm));await ffmpeg.run("-y","-i","input.webm","-t",String(duration),"-vf","scale=720:1280:flags=fast_bilinear","-r","24","-c:v","libx264","-preset","ultrafast","-crf","27","-threads","1","-pix_fmt","yuv420p","-c:a","aac","-b:a","128k","-movflags","+faststart","output.mp4");const data=ffmpeg.FS("readFile","output.mp4");if(!data.length)throw new Error("MP4 hasil konversi kosong.");mp4=new Blob([new Uint8Array(data).buffer as ArrayBuffer],{type:"video/mp4"});
   }finally{ffmpeg.exit();}}
    const {data:auth}=await db.auth.getUser();if(!auth.user)throw new Error("Sesi login berakhir. Masuk kembali.");
    const {data:session}=await db.auth.getSession();const token=session.session?.access_token;if(!token)throw new Error("Sesi login tidak ditemukan.");
    setStatus("Membuat judul dan metadata…");const metadataResponse=await fetch("/api/short-metadata",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+token},body:JSON.stringify({text:item.quote_text,title:item.quote_text.split("\n")[0]||"Kubang Kata"})});const metadata=await metadataResponse.json();if(!metadataResponse.ok)throw new Error(metadata.error||"Gagal membuat metadata.");
    const path=auth.user.id+"/"+crypto.randomUUID()+".mp4";setStatus("Menyimpan MP4 ke Video Shorts…");const {error:uploadError}=await db.storage.from("short-videos").upload(path,mp4,{contentType:"video/mp4",cacheControl:"3600",upsert:false});if(uploadError)throw uploadError;
    const playlist=item.category==="Bijak"?"Kata Bijak":item.category;const {error:insertError}=await db.from("shorts").insert({user_id:auth.user.id,title:metadata.title,description:metadata.description,hashtags:metadata.hashtags,tags:metadata.tags,notes:item.quote_text,playlist,stage:"Siap Upload",video_url:path});if(insertError){await db.storage.from("short-videos").remove([path]);throw insertError;}
    const {error:deleteError}=await db.from("bank_short_items").delete().eq("id",item.id);if(deleteError)throw new Error("MP4 sudah masuk Video Shorts, tetapi antrean Bank Short belum terhapus: "+deleteError.message);
    await db.storage.from("bank-short-assets").remove([item.background_path,item.music_path]);setProgress(100);setStatus("Berhasil! MP4 sudah masuk Video Shorts dan antrean ini telah dipindahkan dari Bank Short.");if(new URLSearchParams(window.location.search).get("auto")==="1")window.parent.postMessage({type:"kubang-batch-result",id:item.id,success:true},"*");
  }catch(e){const message="Proses gagal — antrean tetap tersimpan di Bank Short. "+(e instanceof Error?e.message:"Kesalahan tidak diketahui.");setStatus(message);if(new URLSearchParams(window.location.search).get("auto")==="1")window.parent.postMessage({type:"kubang-batch-result",id:item.id,success:false,message},"*");}
  finally{if(stream)stream.getTracks().forEach(t=>t.stop());if(audioContext&&audioContext.state!=="closed")await audioContext.close();setRendering(false);}
 }
 return <main className="editorShell"><header className="editorHeader"><div><Link href="/bank-short" className="editorBack">← Kembali ke Bank Short</Link><div className="eyebrow">KUBANG KATA · VIDEO CREATOR</div><h1>Buat MP4 dari Bank Short</h1><p className="sub">{item?item.category+" · "+item.background_name+" · "+item.music_name:"Memuat bahan antrean…"}</p></div><span className="editorFormat">YOUTUBE SHORTS · 9:16</span></header>
 {loading?<section className="panel editorPanel">Memuat bahan video…</section>:!item?<section className="panel editorPanel"><p>{status}</p></section>:<div className="editorGrid"><section className="panel editorPanel"><div className="panelHead"><div><h2>Kata bijak</h2><p>{item.quote_text.split("\n").filter(Boolean).length} baris teks</p></div></div><p style={{whiteSpace:"pre-wrap",lineHeight:1.8}}>{item.quote_text}</p><div className="panelHead" style={{marginTop:22}}><div><h2>Background video</h2><p>{item.background_name}</p></div></div><video ref={videoRef} src={videoUrl} controls muted loop playsInline style={{width:"100%",maxHeight:360,background:"#111",borderRadius:12}}/><div className="panelHead" style={{marginTop:22}}><div><h2>Musik latar</h2><p>{item.music_name}</p></div></div><audio src={audioUrl} controls style={{width:"100%"}}/></section><section className="panel editorPanel previewPanel"><div className="panelHead"><div><h2>Pengaturan MP4</h2><p>Format vertikal 9:16</p></div></div><label>Durasi video<select value={duration} onChange={e=>setDuration(Number(e.target.value))}><option value={30}>30 detik</option><option value={60}>60 detik</option><option value={90}>90 detik</option><option value={180}>3 menit</option></select></label><button className="primaryButton" disabled={rendering} onClick={makeMp4} style={{width:"100%",marginTop:20}}>{rendering?"Sedang membuat MP4…":"Buat MP4"}</button>{rendering&&<div style={{marginTop:14,height:8,background:"#e8e8ef",borderRadius:20,overflow:"hidden"}}><div style={{height:"100%",width:progress+"%",background:"#16a34a"}}/></div>}<p className="editorHint" role="status" style={{marginTop:14,lineHeight:1.7}}>{status}</p>{status.startsWith("Berhasil!")&&<Link href="/shorts" className="primaryButton" style={{display:"block",textAlign:"center",textDecoration:"none",marginTop:12}}>Buka Video Shorts</Link>}</section></div>}
 </main>;
}
