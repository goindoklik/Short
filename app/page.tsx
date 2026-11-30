"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type Channel = { id:string; name:string; youtube_url:string|null };
type Short = { id:string; title:string; description:string|null; hashtags:string|null; channel_id:string|null; stage:string; subtitle_url:string|null; thumbnail_url:string|null; video_url:string|null; scheduled_at:string|null; published_at:string|null; created_at:string };
let sb:SupabaseClient|null=null;
function client(){if(!sb&&process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)sb=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);return sb;}

export default function Home(){
 const [user,setUser]=useState<any>(null),[ready,setReady]=useState(false),[email,setEmail]=useState(""),[password,setPassword]=useState(""),[authMode,setAuthMode]=useState("login"),[error,setError]=useState("");
 const [channels,setChannels]=useState<Channel[]>([]),[shorts,setShorts]=useState<Short[]>([]);
 const [section,setSection]=useState("Dashboard");
 useEffect(()=>{const c=client();if(!c){setReady(true);return;}c.auth.getSession().then(({data})=>{setUser(data.session?.user||null);setReady(true)});const {data}=c.auth.onAuthStateChange((_e,s)=>setUser(s?.user||null));return()=>data.subscription.unsubscribe();},[]);
 async function refresh(){const c=client();if(!c||!user)return;const [a,b]=await Promise.all([c.from("channels").select("id,name,youtube_url").order("created_at"),c.from("shorts").select("id,title,description,hashtags,channel_id,stage,subtitle_url,thumbnail_url,video_url,scheduled_at,published_at,created_at").order("created_at",{ascending:false})]);if(a.error)setError(a.error.message);else setChannels(a.data||[]);if(b.error)setError(b.error.message);else setShorts(b.data||[]);}
 useEffect(()=>{if(user)refresh();},[user]);
 async function auth(){const c=client();if(!c)return;setError("");const r=authMode==="login"?await c.auth.signInWithPassword({email,password}):await c.auth.signUp({email,password});if(r.error)setError(r.error.message);else if(r.data.user)setUser(r.data.user);}
 if(!ready)return <div className="loginWrap">Memuat…</div>;
 if(!client())return <div className="loginWrap"><div className="loginCard"><div className="brandIcon">S</div><h1>Short Manager</h1><p>Tambahkan environment variables Supabase di Cloudflare Pages.</p><p><code>NEXT_PUBLIC_SUPABASE_URL</code><br/><code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code></p></div></div>;
 if(!user)return <div className="loginWrap"><div className="loginCard"><div className="brandIcon">S</div><h1>Short Manager</h1><p>Kelola produksi video untuk satu channel YouTube.</p><label>Email</label><input value={email} onChange={e=>setEmail(e.target.value)} type="email" placeholder="email@domain.com"/><label>Password</label><input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Password"/><button className="primary full" onClick={auth}>{authMode==="login"?"Masuk":"Daftar"}</button><button className="ghost full" onClick={()=>setAuthMode(authMode==="login"?"signup":"login")}>{authMode==="login"?"Buat akun baru":"Kembali ke login"}</button>{error&&<p className="error">{error}</p>}</div></div>;
 return <main className="shell"><aside className="sidebar"><div className="brand"><div className="brandIcon">S</div><div>SHORT<small>CREATOR WORKSPACE</small></div></div><div className="sideLabel">WORKSPACE</div>{[["▦","Dashboard"],["▣","Video Shorts"],["▤","Bank Short"],["✦","Kubang AI"]].map(([icon,label])=>label==="Video Shorts"?<Link key={label} href="/shorts" className="nav"><span>{icon}</span>{label}</Link>:label==="Kubang AI"?<Link key={label} href="/ai" className="nav"><span>{icon}</span>{label}</Link>:label==="Bank Short"?<Link key={label} href="/bank-short" className="nav"><span>{icon}</span>{label}</Link>:<button key={label} className={section===label?"nav active":"nav"} onClick={()=>setSection(label)}><span>{icon}</span>{label}</button>)}<div className="sideBottom"><div className="userChip"><div className="avatar">{user.email?.slice(0,2).toUpperCase()}</div><div>{user.email}<small>Creator</small></div></div><button className="nav" onClick={()=>client()?.auth.signOut()}>⇥ Keluar</button></div></aside>
 <section className="main"><header><div><span className="eyebrow">CREATOR STUDIO / {section.toUpperCase()}</span><h1>{section}</h1><p className="sub">Kelola produksi video untuk satu channel YouTube.</p></div></header>
 <div className="stats"><article className="stat"><span>Total video</span><strong>{shorts.length}</strong><small>Konten tersimpan</small></article><article className="stat"><span>Dalam produksi</span><strong>{shorts.filter(x=>["Produksi","Subtitle"].includes(x.stage)).length}</strong><small>Proses pengerjaan</small></article><article className="stat"><span>Siap upload</span><strong>{shorts.filter(x=>x.stage==="Siap Upload").length}</strong><small>Konten siap publikasi</small></article><article className="stat"><span>Channel</span><strong>{channels.length}</strong><small>Channel terkelola</small></article></div>
<footer>SHORT · Creator workspace</footer>{error&&<div className="toast">{error}</div>}</section></main>;
}
