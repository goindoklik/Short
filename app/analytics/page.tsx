"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type ContentMetric={type:string;views:number;estimatedMinutesWatched:number;averageViewDuration:number;averageViewPercentage:number;subscribersGained:number;subscribersLost:number};
type Report={connected:boolean;channel:{title:string|null;id:string|null};period:{startDate:string;endDate:string};totals:{views:number;estimatedMinutesWatched:number;averageViewDuration:number;averageViewPercentage:number;subscribersGained:number;subscribersLost:number};byContentType:ContentMetric[];dataAvailable:boolean};
let sb:SupabaseClient|null=null;
function client(){if(!sb&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)sb=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return sb;}
const dateValue=(d:Date)=>{const p=(n:number)=>String(n).padStart(2,"0");return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;};
const fmt=(n:number)=>new Intl.NumberFormat("id-ID",{maximumFractionDigits:1}).format(n||0);
const duration=(n:number)=>{if(!n)return "0 detik";const m=Math.floor(n/60),s=Math.round(n%60);return m?`${m} mnt ${s} dtk`:`${s} dtk`;};
export default function AnalyticsPage(){
 const [report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(""),[start,setStart]=useState(()=>{const d=new Date();d.setDate(d.getDate()-28);return dateValue(d);}),[end,setEnd]=useState(()=>dateValue(new Date()));
 const load=useCallback(async()=>{
  const db=client();if(!db){setError("Konfigurasi Supabase belum tersedia.");return;}
  const {data}=await db.auth.getSession();const token=data.session?.access_token;if(!token){setError("Silakan masuk kembali.");return;}
  setLoading(true);setError("");
  try{const response=await fetch(`/api/youtube/analytics?startDate=${start}&endDate=${end}`,{headers:{authorization:"Bearer "+token}});
   const result=await response.json();if(!response.ok)throw new Error(result.error||"Gagal memuat Analytics.");setReport(result as Report);
  }catch(e){setError(e instanceof Error?e.message:"Gagal memuat Analytics.");setReport(null);}finally{setLoading(false);}
 },[start,end]);
 useEffect(()=>{load();},[load]);
 const metrics=report?.totals;
 return <main className="shortsPage"><div className="shortsWrap">
  <header className="shortsTop"><div><Link href="/" className="editorBack">← Dashboard</Link><div className="eyebrow">KUBANG KATA · PERFORMA CHANNEL</div><h1>YouTube Analytics</h1><p className="sub">{report?.channel?.title||"Ringkasan performa channel YouTube"}</p></div><button className="shortsButton" onClick={load} disabled={loading}>{loading?"Memuat…":"↻ Perbarui data"}</button></header>
  <section className="panel"><div className="studioEditFields"><label>Dari tanggal<input type="date" value={start} max={end} onChange={e=>setStart(e.target.value)}/></label><label>Sampai tanggal<input type="date" value={end} min={start} max={dateValue(new Date())} onChange={e=>setEnd(e.target.value)}/></label></div></section>
  {error&&<section className="panel"><p className="shortError">{error}</p><p className="sub">Jika baru menambahkan izin Analytics, buka menu Video Shorts lalu hubungkan ulang channel YouTube.</p></section>}
  {metrics&&<><div className="stats">
   <article className="stat"><span>Views</span><strong>{fmt(metrics.views)}</strong><small>Semua jenis konten</small></article>
   <article className="stat"><span>Waktu tonton</span><strong>{fmt(metrics.estimatedMinutesWatched)}</strong><small>Menit</small></article>
   <article className="stat"><span>Rata-rata durasi tonton</span><strong>{duration(metrics.averageViewDuration)}</strong><small>Per penayangan</small></article>
   <article className="stat"><span>Subscriber bersih</span><strong>{fmt(metrics.subscribersGained-metrics.subscribersLost)}</strong><small>+{fmt(metrics.subscribersGained)} / −{fmt(metrics.subscribersLost)}</small></article>
  </div>
  <section className="panel"><div className="panelHead"><div><h2>Performa berdasarkan jenis konten</h2><p>Angka langsung dari YouTube Analytics API.</p></div></div>
   {!report?.dataAvailable?<div className="shortEmpty">Belum ada data Analytics pada rentang tanggal ini.</div>:<div className="studioTableWrap"><table className="studioTable"><thead><tr><th>Jenis konten</th><th>Views</th><th>Waktu tonton</th><th>Rata-rata durasi</th><th>Retensi rata-rata</th><th>Subscriber bersih</th></tr></thead><tbody>{report.byContentType.map(row=><tr key={row.type}><td>{row.type==="SHORTS"?"Shorts":row.type==="VIDEO_ON_DEMAND"?"Video panjang":row.type}</td><td>{fmt(row.views)}</td><td>{fmt(row.estimatedMinutesWatched)} mnt</td><td>{duration(row.averageViewDuration)}</td><td>{fmt(row.averageViewPercentage)}%</td><td>{fmt(row.subscribersGained-row.subscribersLost)}</td></tr>)}</tbody></table></div>}
  </section>
  <p className="sub">Catatan: data YouTube dapat tertunda. CTR thumbnail belum ditampilkan karena metrik impresi/CTR tidak tersedia pada laporan channel standar yang dipakai halaman ini.</p></>}
  <footer>KUBANG KATA · ANALYTICS</footer>
 </div></main>;
}
