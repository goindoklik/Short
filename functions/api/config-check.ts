type Env={KUBANG_CHAT_TOKEN?:string;SUPABASE_URL?:string;SUPABASE_SERVICE_ROLE_KEY?:string;KUBANG_USER_ID?:string;};
const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store"}});
export async function onRequest({request,env}:{request:Request;env:Env}){
 if(request.method!=="GET")return json({error:"Method not allowed"},405);
 if(request.headers.get("authorization")!==`Bearer ${env.KUBANG_CHAT_TOKEN||""}`)return json({error:"Unauthorized"},401);
 return json({diagnostic:true,variables:{SUPABASE_URL:!!env.SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY:!!env.SUPABASE_SERVICE_ROLE_KEY,KUBANG_USER_ID:!!env.KUBANG_USER_ID,KUBANG_CHAT_TOKEN:!!env.KUBANG_CHAT_TOKEN}});
}