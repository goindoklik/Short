type Env={OPENAI_API_KEY:string;KUBANG_CHAT_TOKEN:string;KUBANG_USER_ID?:string;SUPABASE_URL?:string;NEXT_PUBLIC_SUPABASE_URL?:string;SUPABASE_ANON_KEY?:string;NEXT_PUBLIC_SUPABASE_ANON_KEY?:string;};
const j=(v:any,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{"content-type":"application/json","cache-control":"no-store"}});
export async function onRequest({request,env}:{request:Request;env:Env}){
 if(request.method!=="POST")return j({error:"Method not allowed"},405);
 if(!env.OPENAI_API_KEY||!env.KUBANG_CHAT_TOKEN)return j({error:"Tambahkan OPENAI_API_KEY dan KUBANG_CHAT_TOKEN di Cloudflare."},503);
 const bearer=request.headers.get("authorization")||"";const supabaseUrl=env.SUPABASE_URL||env.NEXT_PUBLIC_SUPABASE_URL;const anonKey=env.SUPABASE_ANON_KEY||env.NEXT_PUBLIC_SUPABASE_ANON_KEY;if(!bearer.startsWith("Bearer "))return j({error:"Token sesi tidak dikirim oleh halaman Kubang AI. Muat ulang halaman dan masuk kembali."},401);if(!supabaseUrl||!anonKey)return j({error:"Konfigurasi verifikasi login belum lengkap di Cloudflare. Pastikan SUPABASE_URL atau NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_ANON_KEY atau NEXT_PUBLIC_SUPABASE_ANON_KEY tersedia untuk Functions."},503);
 const verified=await fetch(supabaseUrl+"/auth/v1/user",{headers:{apikey:anonKey,authorization:bearer}});if(!verified.ok)return j({error:"Token sesi ditolak Supabase. Keluar lalu masuk kembali ke Kubang Short."},401);const verifiedUser=await verified.json() as {id?:string};if(!env.KUBANG_USER_ID||verifiedUser.id!==env.KUBANG_USER_ID)return j({error:"Akses AI hanya tersedia untuk akun pemilik Kubang Short."},403);
 const {messages}=await request.json() as {messages:any[]};
 const tools=[{type:"function",function:{name:"list_shorts",description:"Melihat daftar video Shorts yang tersimpan",parameters:{type:"object",properties:{},required:[]}}},{type:"function",function:{name:"diagnose_cloudflare",description:"Memeriksa keberadaan variabel konfigurasi Cloudflare tanpa menampilkan nilainya",parameters:{type:"object",properties:{},required:[]}}}, {type:"function",function:{name:"create_short",description:"Membuat catatan Short baru",parameters:{type:"object",properties:{title:{type:"string"},description:{type:"string"},hashtags:{type:"string"},tags:{type:"string"}},required:["title"]}}},{type:"function",function:{name:"update_short",description:"Mengubah metadata atau status Short berdasarkan ID",parameters:{type:"object",properties:{id:{type:"string"},title:{type:"string"},description:{type:"string"},hashtags:{type:"string"},tags:{type:"string"},stage:{type:"string"}},required:["id"]}}}];
 const api="https://kubangshort.pages.dev/api/shorts";
 const call=async(method:string,body?:any,id?:string)=>fetch(api+(id?"?id="+encodeURIComponent(id):""),{method,headers:{authorization:"Bearer "+env.KUBANG_CHAT_TOKEN,"content-type":"application/json"},...(body?{body:JSON.stringify(body)}:{})}).then(async r=>r.json());
 const msgs=[{role:"system",content:"Anda adalah asisten Kubang Kata di panel Kubang Short. Berbahasa Indonesia, singkat. Anda bisa melihat, membuat catatan, dan mengedit metadata video melalui tools. Jangan mengklaim render video atau publikasi YouTube bisa dilakukan. Jangan menghapus video atau menerbitkan video. Untuk update status Terbit, jelaskan itu hanya label status, bukan upload YouTube. Jika daftar video, gunakan tool."},...messages];
 try{
  for(let n=0;n<4;n++){
   const res=await fetch("https://api.openai.com/v1/chat/completions",{method:"POST",headers:{authorization:"Bearer "+env.OPENAI_API_KEY,"content-type":"application/json"},body:JSON.stringify({model:"gpt-4o-mini",messages:msgs,tools,tool_choice:"auto"})});
   if(!res.ok)return j({error:"AI API gagal",detail:await res.text()},502);
   const data:any=await res.json(),m=data.choices?.[0]?.message;if(!m)return j({error:"Respons AI kosong"},502);msgs.push(m);
   if(!m.tool_calls)return j({reply:m.content||"Siap."});
   for(const tc of m.tool_calls){let args={};try{args=JSON.parse(tc.function.arguments||"{}")}catch{}
    let result:any;
    if(tc.function.name==="diagnose_cloudflare"){const d=await fetch("https://kubangshort.pages.dev/api/config-check",{headers:{authorization:"Bearer "+env.KUBANG_CHAT_TOKEN}}).then(r=>r.json());return j({reply:"Pemeriksaan Cloudflare: "+JSON.stringify(d.variables||d)});}
        if(tc.function.name==="list_shorts"){
      result=await call("GET");
      if(result&&Array.isArray((result as any).shorts)&&(result as any).shorts.length===0)return j({reply:"Daftar Shorts Anda masih kosong. Belum ada video yang tersimpan. Anda bisa membuat Short baru kapan saja."});
    }
    else if(tc.function.name==="create_short")result=await call("POST",{...args,stage:"Ide"});
    else if(tc.function.name==="update_short"){const {id,...patch}=args as any;result=await call("PATCH",patch,id);}
    else result={error:"Tool tidak dikenal"};
    if(result&&typeof result==="object"&&"error" in result)return j({error:String((result as any).error),missing:Array.isArray((result as any).missing)?(result as any).missing:undefined,source:"shorts_api"},503);
    msgs.push({role:"tool",tool_call_id:tc.id,content:JSON.stringify(result)});
   }
  }
  return j({reply:"Saya belum dapat menyelesaikan langkah tersebut. Coba perintah yang lebih sederhana."});
 }catch(e){return j({error:e instanceof Error?e.message:"Internal error"},500)}
}