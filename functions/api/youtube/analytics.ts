import { adminRequest, googleAccessToken, json, userFromRequest, type YoutubeEnv } from "../../_shared/youtube";

const validDate=(value:string|null)=>!!value&&/^\\d{4}-\\d{2}-\\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value+"T00:00:00Z"));
export async function onRequest({request,env}:{request:Request;env:YoutubeEnv}) {
  if(request.method!=="GET")return json({error:"Method not allowed"},405);
  const user=await userFromRequest(request,env);
  if(!user)return json({error:"Sesi login tidak valid. Silakan masuk kembali."},401);
  const url=new URL(request.url);
  const endDate=url.searchParams.get("endDate");
  const startDate=url.searchParams.get("startDate");
  if(!validDate(startDate)||!validDate(endDate)||startDate!>endDate!)return json({error:"Rentang tanggal tidak valid. Gunakan YYYY-MM-DD."},400);
  const span=(Date.parse(endDate!+"T00:00:00Z")-Date.parse(startDate!+"T00:00:00Z"))/86400000;
  if(span>365)return json({error:"Rentang laporan maksimal 365 hari."},400);
  try{
    const rows=await adminRequest(env,"youtube_oauth_tokens?user_id=eq."+encodeURIComponent(user.id)+"&select=refresh_token,channel_title,channel_id&limit=1") as Array<{refresh_token:string;channel_title:string|null;channel_id:string|null}>;
    if(!rows.length)return json({error:"Hubungkan channel YouTube terlebih dahulu.",connected:false},409);
    const accessToken=await googleAccessToken(env,rows[0].refresh_token);
    const params=new URLSearchParams({
      ids:"channel==MINE",startDate:startDate!,endDate:endDate!,
      dimensions:"creatorContentType",
      metrics:"views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost",
    });
    const response=await fetch("https://youtubeanalytics.googleapis.com/v2/reports?"+params.toString(),{headers:{authorization:"Bearer "+accessToken}});
    const report=await response.json() as {columnHeaders?:Array<{name:string}>;rows?:Array<Array<string|number>>;error?:{message?:string;errors?:Array<{reason?:string}>}};
    if(!response.ok){
      const message=report.error?.message||"YouTube Analytics gagal mengambil data.";
      return json({error:response.status===403?"Google menolak akses Analytics. Pastikan YouTube Analytics API aktif di Google Cloud dan hubungkan ulang channel YouTube untuk menyetujui izin Analytics. Detail: "+message:message},response.status);
    }
    const headers=(report.columnHeaders||[]).map(x=>x.name);
    const data=(report.rows||[]).map(values=>Object.fromEntries(headers.map((name,index)=>[name,values[index]])));
    const total=(key:string)=>data.reduce((sum,row)=>sum+Number(row[key]||0),0);
    const views=total("views"),watchMinutes=total("estimatedMinutesWatched");
    return json({
      connected:true,channel:{title:rows[0].channel_title, id:rows[0].channel_id},
      period:{startDate,endDate},
      totals:{
        views,estimatedMinutesWatched:watchMinutes,
        averageViewDuration:views?watchMinutes*60/views:0,
        averageViewPercentage:views?data.reduce((sum,row)=>sum+Number(row.averageViewPercentage||0)*Number(row.views||0),0)/views:0,
        subscribersGained:total("subscribersGained"),subscribersLost:total("subscribersLost"),
      },
      byContentType:data.map(row=>({
        type:row.creatorContentType,views:Number(row.views||0),
        estimatedMinutesWatched:Number(row.estimatedMinutesWatched||0),
        averageViewDuration:Number(row.averageViewDuration||0),
        averageViewPercentage:Number(row.averageViewPercentage||0),
        subscribersGained:Number(row.subscribersGained||0),subscribersLost:Number(row.subscribersLost||0),
      })),
      dataAvailable:!!report.rows?.length,
    });
  }catch(error){return json({error:error instanceof Error?error.message:"Gagal mengambil Analytics YouTube."},500);}
}
