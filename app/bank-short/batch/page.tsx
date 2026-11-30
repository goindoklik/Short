"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {createClient} from "@supabase/supabase-js";
type Item={id:string;category:string;quote_text:string;background_path:string|null;music_path:string|null;title:string|null};
function client(){const u=process.env.NEXT_PUBLIC_SUPABASE_URL,k=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;return u&&k?createClient(u,k):null;}
export default function BatchPage(){
 const [items,setItems]=useState<Item[]>([]),[queue,setQueue]=useState<Item[]>([]),[index,setIndex]=useState(0),[running,setRunning]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(""),[logs,setLogs]=useState<string[]>([]);
 const load=useCallback(async()=>{const db=client();if(!db){setError("Konfigurasi Supabase tidak tersedia.");setLoading(false);return;}const {data:auth}=await db.auth.getUser();if(!auth.user){setError("Silakan masuk terlebih dahulu.");setLoading(false);return;}const {data,error}=await db.from("bank_short_items").select("id,category,quote_text,background_path,music_path,title").order("created_at",{ascending:true});if(error)setError(error.message);else setItems((data||[]) as Item[]);setLoading(false);},[]);
 useEffect(()=>{load();},[load]);
 useEffect(()=>{function onMessage(e:MessageEvent){if(e.origin!==window.location.origin||e.data?.type!=="kubang-batch-result")return;const current=queue[index];if(!current||e.data.id!==current.id)return;setLogs(old=>[...old,(e.data.success?"✓ ":"✕ ")+(current.title||current.quote_text.slice(0,60))+(e.data.success?"":" — "+(e.data.message||"gagal"))]);setIndex(i=>i+1);}window.addEventListener("message",onMessage);return()=>window.removeEventListener("message",onMessage);},[queue,index]);
 useEffect(()=>{if(running&&index>=queue.length){setRunning(false);}},[running,index,queue.length]);
 const ready=items.filter(x=>x.background_path&&x.music_path);
 function start(){if(!ready.length)return;setQueue(ready);setIndex(0);setLogs([]);setRunning(true);}
 function stop(){setRunning(false);}
 const current=running?queue[index]:null;
 return <main className="shortsPage"><div className="shortsWrap"><header className="shortsTop"><div><Link href="/bank-short" className="editorBack">← Bank Short</Link><div className="eyebrow">KUBANG KATA · PRODUKSI</div><h1>Produksi Massal MP4</h1><p className="sub">Render draft siap produksi secara berurutan.</p></div></header>
 <section className="studioPanel"><div className="panelHead"><div><h2>Antrian produksi</h2><p>{ready.length} draft siap · {items.length-ready.length} belum lengkap</p></div><button className="shortsButton secondary" onClick={()=>{setLoading(true);load();}} disabled={running}>Muat ulang</button></div>
 {loading?<p>Memuat antrean…</p>:error?<p className="shortError">{error}</p>:<><p>Setiap video diproses satu per satu. Tab ini harus tetap terbuka. Jika ada kegagalan, draft tersebut tetap berada di Bank Short dan proses mencoba lanjut ke item berikutnya.</p><div style={{display:"flex",gap:12,flexWrap:"wrap",margin:"18px 0"}}><button className="shortsButton" disabled={!ready.length||running} onClick={start}>▶ Mulai Produksi {ready.length} MP4</button><button className="shortsButton secondary" disabled={!running} onClick={stop}>Hentikan antrean</button></div><p><b>Progres:</b> {running?Math.min(index+1,queue.length):index} / {running?queue.length:logs.length}</p><div style={{height:8,background:"var(--border,#e5e7eb)",borderRadius:8,overflow:"hidden"}}><div style={{height:"100%",width:((running?index:logs.length)/(running?queue.length:ready.length||1)*100)+"%",background:"var(--accent,#16a34a)"}}/></div><ul style={{marginTop:16}}>{ready.map((x,i)=><li key={x.id} style={{marginBottom:8}}>{i+1}. {x.title||x.quote_text.slice(0,80)} — {x.category}</li>)}</ul></>}
 {logs.length>0&&<div style={{marginTop:20}}><h3>Catatan hasil</h3>{logs.map((l,i)=><p key={i}>{l}</p>)}</div>}
 {running&&current&&<div style={{marginTop:20}}><h3>Sedang memproses {index+1} dari {queue.length}</h3><p>{current.title||current.quote_text}</p><iframe key={current.id} title="Render MP4 batch" allow="autoplay" src={"/bank-short/render?id="+encodeURIComponent(current.id)+"&auto=1"} style={{width:"100%",height:520,border:"1px solid #ddd",borderRadius:12}}/></div>}
 {!running&&logs.length>0&&<p style={{marginTop:16}}>Antrean selesai atau dihentikan. {logs.length} hasil tercatat.</p>}
 </section></div></main>;
}
