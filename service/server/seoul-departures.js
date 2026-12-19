import {seoulSchedule} from './seoul-tago.js';
import {publicDepartures} from '../app/seoul-departures.js';
let recent=null;
async function load(env){
  // The upstream is chosen only by the operator. No visitor input or
  // authentication headers from the current user are ever forwarded.
  const url=new URL(env.SEOUL_TIDS_URL);
  if(url.protocol!=='https:'||url.username||url.password||url.hash)throw Error('주소 형식');
  const headers={Accept:'application/json'};
  if(env.SEOUL_TIDS_TOKEN)headers.Authorization='Bearer '+env.SEOUL_TIDS_TOKEN;
  const c=new AbortController(),timer=setTimeout(()=>c.abort(),4500);
  try{
    const r=await fetch(url,{headers,redirect:'error',signal:c.signal,cache:'no-store'});
    if(!r.ok||!/^application\/json\b/i.test(r.headers.get('content-type')||''))return null;
    const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    let body='',size=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>65536){await reader.cancel();return null}
      body+=decoder.decode(value,{stream:true});
    }
    return publicDepartures(JSON.parse(body+decoder.decode()));
  }finally{clearTimeout(timer)}
}
export async function stationBoard(request,env){
  const url=new URL(request.url);
  if(url.pathname!=='/api/seoul/departures')return null;
  if(request.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
  const json=data=>Response.json(data,{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(!env.SEOUL_TIDS_URL)return json(await seoulSchedule(env));
  if(!recent||recent.source!==env.SEOUL_TIDS_URL||Date.now()-recent.at>=15000){
    recent={source:env.SEOUL_TIDS_URL,at:Date.now(),result:load(env).catch(()=>null)};
  }
  const clean=publicDepartures(await recent.result);
  return json(clean?{mode:'live',...clean}:{mode:'photo',reason:'unavailable'});
}
