"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@supabase/supabase-js";

type ShortItem = { id:string; title:string; description:string|null; video_url:string|null; thumbnail_url:string|null; created_at:string };
const supabase = () => {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url&&key?createClient(url,key):null;
};

export default function ShortBaruPage(){
  const [items,setItems]=useState<Array<ShortItem & {video:string;thumbnail:string}>>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const db=supabase();if(!db)throw new Error("Koneksi database belum tersedia.");
      const {data:auth,error:authError}=await db.auth.getUser();
      if(authError||!auth.user)throw new Error("Silakan masuk terlebih dahulu.");
      const {data,error:queryError}=await db.from("shorts").select("id,title,description,video_url,thumbnail_url,created_at").eq("editor_source","editor").order("created_at",{ascending:false});
      if(queryError)throw queryError;
      const result=await Promise.all((data||[]).map(async(row)=>{
        let video="",thumbnail="";
        if(row.video_url){const {data:s}=await db.storage.from("short-videos").createSignedUrl(row.video_url,3600);video=s?.signedUrl||"";}
        if(row.thumbnail_url){const {data:s}=await db.storage.from("short-thumbnails").createSignedUrl(row.thumbnail_url,3600);thumbnail=s?.signedUrl||"";}
        return {...row,video,thumbnail};
      }));
      setItems(result as typeof items);
    }catch(e){setError(e instanceof Error?e.message:"Gagal memuat Short baru.");}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{load();},[load]);
  return <main style={{minHeight:"100vh",padding:"28px 18px 60px",background:"var(--background, #0b1020)",color:"var(--foreground, #fff)"}}>
    <div style={{maxWidth:1180,margin:"0 auto"}}>
      <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap",marginBottom:26}}>
        <div><Link href="/" style={{color:"inherit",textDecoration:"none",opacity:.75}}>← Dashboard</Link><div className="eyebrow" style={{marginTop:14}}>KUBANG KATA · HASIL EDITOR</div><h1 style={{fontSize:"clamp(28px,4vw,42px)",margin:"8px 0"}}>Short baru</h1><p className="sub">Semua hasil dari Editor tersimpan dan terkumpul di sini.</p></div>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}><Link href="/editor" className="shortsButton">＋ Buat Short</Link><button className="shortsButton secondary" onClick={load} disabled={loading}>Muat ulang</button></div>
      </header>
      {error&&<p className="shortError">{error}</p>}
      {loading?<p className="shortEmpty">Memuat hasil editor…</p>:items.length===0?<section className="shortEmpty" style={{padding:40,textAlign:"center"}}><h2>Belum ada Short baru</h2><p>Setiap video yang berhasil dibuat dari Editor akan otomatis muncul di sini.</p><Link href="/editor" className="shortsButton">Buka Editor</Link></section>:
      <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fill,minmax(min(100%,290px),1fr))",gap:18}}>
        {items.map(item=><article key={item.id} style={{border:"1px solid rgba(148,163,184,.22)",borderRadius:16,overflow:"hidden",background:"rgba(148,163,184,.07)"}}>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,padding:10}}>
            <div style={{aspectRatio:"9/16",background:"#111827",borderRadius:10,overflow:"hidden"}}>{item.video?<video src={item.video} controls playsInline preload="metadata" style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<div className="shortEmpty">Video belum tersedia</div>}</div>
            <div style={{aspectRatio:"9/16",background:"#111827",borderRadius:10,overflow:"hidden"}}>{item.thumbnail?<img src={item.thumbnail} alt={"Thumbnail "+item.title} style={{width:"100%",height:"100%",objectFit:"cover"}}/>:<div className="shortEmpty">Thumbnail belum dibuat</div>}</div>
          </div>
          <div style={{padding:"4px 14px 16px"}}><small style={{opacity:.65}}>{new Date(item.created_at).toLocaleString("id-ID")}</small><h3 style={{fontSize:17,margin:"7px 0"}}>{item.title||"Tanpa judul"}</h3><p style={{fontSize:13,opacity:.75,lineHeight:1.5,display:"-webkit-box",WebkitLineClamp:3,WebkitBoxOrient:"vertical",overflow:"hidden"}}>{item.description||"Belum ada deskripsi."}</p>
            {item.video&&<a href={item.video} download className="shortsButton secondary" style={{display:"inline-flex",textDecoration:"none",marginTop:8}}>↓ Download MP4</a>}
            {item.thumbnail&&<a href={item.thumbnail} download className="shortsButton secondary" style={{display:"inline-flex",textDecoration:"none",marginTop:8,marginLeft:8}}>↓ Thumbnail</a>}
          </div>
        </article>)}
      </section>}
    </div>
  </main>;
}
