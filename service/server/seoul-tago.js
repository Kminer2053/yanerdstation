// Source 15098552 is an origin/destination timetable, not a live TIDS.
// Keep credentials and queries entirely on the server. Never invent a track,
// a delay, a terminal or a service on a date no one has actually verified.
import reference from './data/seoul-tago-reference.json' with {type:'json'};

const ROOT='https://apis.data.go.kr/1613000/TrainInfo/';
const day=86400000, kst=9*3600000;
const calendar=ms=>new Date(ms+kst).toISOString().slice(0,10);
const compact=s=>s.replaceAll('-','');
// Use one display name for station directory and journey responses.
const name=s=>String(s||'').trim().replace(/역$/,'').replace(/^여수EXPO$/i,'여수엑스포');
const field=(row,key)=>row[key.toLowerCase()]??row[key];
const directions=new Set(reference.services.map(row=>row[3]));
const regions=/^(부산|경남|경상남|대구|경북|경상북|충북|충청북|대전|전북|전라북|전남|전라남|경기|강원|광주)/;

function scheduled(day,text){return day+'T'+text+':00+09:00'}
function cleanKind(s){
  const kind=String(s??'').trim().replace(/\s*\([AB]-type\)$/i,'');
  return kind.length<=16&&/^[가-힣A-Za-z0-9 .·()\-]+$/.test(kind)?kind:null;
}
function tagoTime(v){
  const s=String(v??'');
  if(!/^\d{14}$/.test(s))return null;
  const iso=s.slice(0,4)+'-'+s.slice(4,6)+'-'+s.slice(6,8)+'T'+s.slice(8,10)+':'+s.slice(10,12)+':'+s.slice(12)+'+09:00';
  const ms=Date.parse(iso);
  if(!Number.isFinite(ms)||new Date(ms+kst).toISOString().slice(0,19)!==iso.slice(0,19))return null;
  return iso;
}
export function summarizeRoutes(date,groups){
  const byNo=new Map();
  for(const {target,items} of groups){
    for(const item of items){
      const number=String(field(item,'trainNo')??'').trim().replace(/^0+(?=\d)/,'');
      const destination=name(field(item,'arrPlaceName'));
      const dep=tagoTime(field(item,'depPlandTime')),arr=tagoTime(field(item,'arrPlandTime'));
      const kind=cleanKind(item.traingradename??item.trainGradeName??item.trainGradeNm);
      if(name(field(item,'depPlaceName'))!=='서울'||!directions.has(target)||destination!==target||
         !dep?.startsWith(date+'T')||!arr||arr<=dep||Date.parse(arr)-Date.parse(dep)>day||
         !kind||!/^\d{1,6}$/.test(number)||Number(number)===0)continue;
      const key=dep+'/'+number;
      const prior=byNo.get(key);
      // A train bound for Busan is also returned by a Daejeon query. Use
      // the furthest confirmed stop and identify it as a direction.
      if(!prior||prior.arr<arr)byNo.set(key,{number,kind,destination,scheduledAt:dep,arr});
    }
  }
  return Array.from(byNo.values(),({arr,...t})=>t)
    .sort((a,b)=>a.scheduledAt.localeCompare(b.scheduledAt)||Number(a.number)-Number(b.number));
}

async function query(op,key,params,signal){
  const url=new URL(ROOT+op);
  const decoded=key.includes('%')?decodeURIComponent(key):key;
  url.search=new URLSearchParams({serviceKey:decoded,_type:'json',...params}).toString();
  const r=await fetch(url,{signal,headers:{Accept:'application/json'},redirect:'error',cache:'no-store'});
  if(!r.ok||Number(r.headers.get('content-length'))>512000)throw Error('출발 정보 응답 오류');
  const {response}=await r.json();
  const code=String(response?.header?.resultCode);
  if(!['0','00','0000'].includes(code))throw Error('열차정보 응답 오류');
  const body=response.body;
  const items=body?.items?.item;
  const list=Array.isArray(items)?items:items?[items]:[];
  if(!body||Number(body.totalCount)>list.length||list.length>500)throw Error('시간표 일부 누락');
  return list;
}
async function bounded(list,task){
  const out=[];let n=0;
  await Promise.all(Array.from({length:Math.min(5,list.length)},async()=>{
    while(n<list.length){const i=n++;out[i]=await task(list[i])}
  }));
  return out;
}

async function getStations(key,signal){
  const cities=await query('GetCtyCodeList',key,{},signal);
  const codes=Array.from(new Set(cities.filter(c=>regions.test(field(c,'cityName')))
    .map(c=>String(field(c,'cityCode'))).filter(c=>/^\d{1,4}$/.test(c))));
  if(!codes.length||codes.length>20)throw Error('도시 코드 확인 필요');
  const groups=await bounded(codes,cityCode=>query('GetCtyAcctoTrainSttnList',key,{cityCode,pageNo:1,numOfRows:500},signal));
  const stations=new Map();
  for(const station of groups.flat()){
    const target=name(field(station,'nodeName')),id=String(field(station,'nodeId'));
    if(directions.has(target)&&/^[A-Z0-9]{6,16}$/.test(id))stations.set(target,id);
  }
  if(!Array.from(directions).every(dest=>stations.has(dest)))throw Error('일부 방면의 역 코드 확인 필요');
  return Array.from(stations);
}

// A daily result is shared across viewers and never includes upstream URLs,
// secrets, fare details or any query string supplied by the visitor.
const memory=new Map(),pending=new Map();
async function cached(label,ttl,task){
  if(pending.has(label))return pending.get(label);
  const worker=async()=>{
    const old=memory.get(label);
    if(old&&old.until>Date.now())return old.data;
    const cache=globalThis.caches?.default;
    const request=new Request('https://seoul.yanerdstation.kr/_cache/tago-v1/'+label);
    try{
      const hit=await cache?.match(request);
      if(hit){const data=await hit.json();memory.set(label,{data,until:Date.now()+60000});return data}
    }catch{}
    let data;
    try{data=await task()}catch{data=null}
    const seconds=data?ttl:600;
    memory.set(label,{data,until:Date.now()+seconds*1000});
    if(memory.size>8)memory.delete(memory.keys().next().value);
    try{await cache?.put(request,Response.json(data,{headers:{'Cache-Control':'public, max-age='+seconds}}))}catch{}
    return data;
  };
  const p=worker().finally(()=>pending.delete(label));pending.set(label,p);return p;
}
async function direct(date,key){
  return cached('date-'+date,21600,async()=>{
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),4800);
    try{
      const stations=await cached('stations',86400,()=>getStations(key,abort.signal));
      if(!stations)return null;
      const groups=await bounded(stations,async([target,arrPlaceId])=>({target,items:await query(
        'GetStrtpntAlocFndTrainInfo',key,{depPlaceId:'NAT010000',arrPlaceId,depPlandTime:compact(date),numOfRows:200,pageNo:1},abort.signal)}));
      const rows=summarizeRoutes(date,groups);
      return rows.length?rows:null;
    }finally{clearTimeout(timer);abort.abort()}
  });
}
function referenceDay(date){
  const weekend=[6,0].includes(new Date(date+'T00:00:00Z').getUTCDay());
  const i=weekend?0:1;
  return reference.services.filter(row=>row[4]&(1<<i)).map(([t,kind,number,destination])=>({
    kind,number,destination,scheduledAt:scheduled(date,t),basis:reference.dates[i],referenceOnly:date!==reference.dates[i],
  }));
}
export async function seoulSchedule(env,now=Date.now()){
  const today=calendar(now),tomorrow=calendar(now+day),key=env?.TAGO_SERVICE_KEY?.trim();
  const rows=async date=>{
    const api=key?await direct(date,key):null;
    return api?.length?api:referenceDay(date);
  };
  const future=t=>Date.parse(t.scheduledAt)>=Math.floor(now/60000)*60000;
  let trains=(await rows(today)).filter(future).slice(0,10);
  if(trains.length<10)trains.push(...(await rows(tomorrow)).slice(0,10-trains.length));
  return {mode:'schedule',source:'TAGO',station:'서울',direction:'departure',asOf:new Date(now).toISOString(),referenceOnly:trains.some(t=>t.referenceOnly),trains};
}
