import assert from 'node:assert/strict';
import {seoulSchedule,summarizeRoutes,discoverStations,getStations} from '../server/seoul-tago.js';
import {plannedDepartures} from '../app/seoul-departures.js';
import {scheduleCanvas} from '../app/seoul-departure-board.js';
import reference from '../server/data/seoul-tago-reference.json' with {type:'json'};

const at=text=>Date.parse(text+'+09:00');
const plan=async text=>plannedDepartures(await seoulSchedule({},at(text)));
const opening=await plan('2026-12-20T00:00:00');
assert.deepEqual(opening.examples,[]);
const offline=await seoulSchedule({},at('2026-12-20T11:47:00'));
assert.equal(offline.feed,'api-snapshot');assert.deepEqual(offline.refresh,['offline']);
assert.deepEqual(offline.trains.filter(t=>t.scheduledAt.includes('T12:16')).map(t=>t.number),['33','215']);
assert.deepEqual(opening.trains.slice(0,2).map(t=>[t.number,t.destination]),[['201','진주'],['251','포항']]);
assert.equal(opening.trains[0].scheduledAt,'2026-12-20T05:03:00+09:00');
assert.equal((await plan('2026-12-20T05:03:59')).trains[0].number,'201');
assert.equal((await plan('2026-12-20T05:04:00')).trains[0].number,'801');
assert.equal((await plan('2026-12-20T23:49:58')).trains[1].scheduledAt,'2026-12-21T05:03:00+09:00');
assert.equal((await plan('2026-12-20T23:50:00')).trains[0].basis,'2026-12-21');
assert.deepEqual((await plan('2026-12-23T08:10:00')).examples,['2026-12-21']);
assert.deepEqual((await plan('2026-12-26T08:10:00')).examples,['2026-12-20']);
for(const [i,date] of reference.dates.entries()){
 const expected=reference.services.filter(t=>t[4]&(1<<i));
 assert.equal(expected.length,[188,171][i]);assert.equal(new Set(expected.map(row=>row[2])).size,expected.length);
 for(let minute=0;minute<1440;minute++){
   const now=at(date+'T00:00:00')+minute*60000;
   const data=plannedDepartures(await seoulSchedule({},now));
   assert(data&&data.trains.length===10);
   for(const t of data.trains){
     assert(Date.parse(t.scheduledAt)>=now);
     assert(!('platform' in t||'delayMinutes' in t||'status' in t));
   }
 }
}
const row={depplacename:'서울',arrplacename:'대전',depplandtime:20261220051300,arrplandtime:20261220061800,trainno:1,traingradename:'KTX'};
const longer={...row,arrplacename:'부산',arrplandtime:20261220075000,trainno:'001'};
// The directory and the journey response both spell 여수엑스포 as 여수EXPO.
const yeosu={...row,trainno:'00501',arrplacename:'여수EXPO',arrplandtime:20261220083500};
for(const arrPlaceName of ['여수EXPO','여수EXPO역','여수엑스포']){
 const services=summarizeRoutes('2026-12-20',[{target:'여수엑스포',items:[{...yeosu,arrplacename:arrPlaceName}]}]);
 assert.equal(services.length,1);
 assert.equal(services[0].destination,'여수엑스포');
}
const result=summarizeRoutes('2026-12-20',[{target:'대전',items:[row]},{target:'부산',items:[longer,{...longer,trainno:0},{...longer,depplacename:'광명'}]}]);
assert.equal(result.length,1);assert.equal(result[0].destination,'부산');assert.equal(result[0].number,'1');
assert.deepEqual(summarizeRoutes('2026-12-21',[{target:'대전',items:[row]}]),[]);
const fetch0=globalThis.fetch,oldLog=console.error;
const dirs=Array.from(new Set(reference.services.map(t=>t[3])));
const env={TAGO_SERVICE_KEY:'test%2Bvalue%3D'};
const byId=new Map((await getStations()).map(([target,id])=>[id,target]));
assert.equal(byId.size,dirs.length);
assert.equal(byId.get('NAT041993'),'여수엑스포');
let calls=0;
try{
 globalThis.fetch=async (input,options)=>{
  assert.equal(options.redirect,'manual');
  const url=new URL(input);
  calls++;
  assert.equal(url.host,'apis.data.go.kr');assert.equal(url.searchParams.get('serviceKey'),'test+value=');
  let items=[];
  if(url.pathname.endsWith('GetCtyCodeList'))items=[{citycode:21,cityname:'부산'}];
  else if(url.pathname.endsWith('GetCtyAcctoTrainSttnList'))items=dirs.map((nodename,i)=>({nodename:nodename==='여수엑스포'?'여수EXPO':nodename,nodeid:'NAT1000'+i}));
  else{
    assert.equal(url.searchParams.get('depPlaceId'),'NAT010000');
    const target=byId.get(url.searchParams.get('arrPlaceId'));assert(target);
    if(target==='대전')items=[row];if(target==='부산')items=[longer];if(target==='여수엑스포')items=[yeosu];
  }
  return Response.json({response:{header:{resultCode:'00'},body:{items:{item:items.length===1?items[0]:items},totalCount:items.length}}});
 };
 const lookup=await discoverStations(env.TAGO_SERVICE_KEY);
 assert.equal(lookup.find(([name])=>name==='여수엑스포')[1],'NAT1000'+dirs.indexOf('여수엑스포'));
 assert.equal(calls,2);calls=0;
 const events=[];
 console.error=(s)=>events.push(s);
 const batch=await Promise.all([1,2,3].map(()=>seoulSchedule(env,at('2026-12-20T05:00:00'))));
 assert(batch.every(b=>b.trains[0].destination==='부산'&&!b.trains[0].basis));
 assert(batch.every(b=>b.trains[1].destination==='여수엑스포'&&b.trains[1].number==='501'&&!b.trains[1].basis));
 assert(!JSON.stringify(batch).includes('test+value'));
 assert.equal(calls,dirs.length*2);
 assert(batch.every(b=>b.feed==='mixed'));
 assert.deepEqual(events.splice(0),['TAGO schedule unavailable: empty']);
 globalThis.fetch=async (input,options)=>{
  assert.equal(options.redirect,'manual');
  const url=new URL(input);
   const rows=url.searchParams.get('arrPlaceId')==='NAT014445'?Array.from({length:10},(_,i)=>({
     ...longer,trainno:String(100+i),depplandtime:20261222050000+100*i,arrplandtime:20261222075000+100*i
   })):[];
   return Response.json({response:{header:{resultCode:'00'},body:{items:{item:rows},totalCount:rows.length}}});
 };
 const fresh=await seoulSchedule(env,at('2026-12-22T04:59:00'));
 assert.equal(fresh.feed,'api');assert.equal(fresh.trains.length,10);
 assert(fresh.trains.every(t=>!t.basis));assert.equal(fresh.referenceOnly,false);
 globalThis.fetch=async url=>{throw Error('통신 실패 '+url)};
 const ref=await seoulSchedule(env,at('2026-12-23T08:00:00'));
 globalThis.fetch=async (url,options)=>{
   assert.equal(options.redirect,'manual');
   return Response.redirect('https://redirect.invalid/ignore',302);
 };
 const redirected=await seoulSchedule(env,at('2026-12-24T08:00:00'));
 assert.deepEqual(redirected.refresh,['redirect']);
 assert(!JSON.stringify(redirected).includes('redirect.invalid'));
 console.error=oldLog;
 assert.deepEqual(events,['TAGO schedule unavailable: transport','TAGO schedule unavailable: redirect']);
 assert.equal(ref.feed,'reference');assert.deepEqual(ref.refresh,['transport']);
 assert.equal(ref.trains[0].basis,'2026-12-21');
 assert(ref.referenceOnly&&ref.trains.every(t=>t.referenceOnly));
 assert.equal((await seoulSchedule({},at('2026-12-20T12:00:00'))).referenceOnly,false);
 const written=[],pictures=[],slots=[];
 globalThis.document={createElement:()=>({getContext:()=>({fillText:s=>written.push(s),fillRect(){},
   drawImage:(...args)=>pictures.push(args),roundRect:(...args)=>slots.push(args),
   save(){},restore(){},beginPath(){},clip(){}})})};
 const background={width:1800,height:522};
 const face=scheduleCanvas(opening,background);
 assert.deepEqual(pictures[0],[background,0,0,1800,522]);
 assert(pictures.slice(1).every(args=>args.at(-3)+args.at(-1)<484),'출입구 안내 띠는 원본을 유지한다');
 assert.equal(slots.length,10);
 assert(slots.every(([x,y,w,h])=>x>0&&x+w<=1800&&y>=225&&y+h<484));
 assert(written.includes('현재시간')&&written.includes('12/20')&&written.includes('일요일'));
 assert(written.includes('방면')&&written.includes('역 안내')&&!written.includes('승차 중'));
 assert.equal(face.width,1800);assert.equal(face.height,522);
 assert(written.some(s=>s.includes('실시간 아님'))&&written.includes('진주')&&written.includes('포항'));
 assert(!written.some(s=>s==='타는 곳 미정'||s==='승차 중'));
 scheduleCanvas(plannedDepartures(ref,at('2026-12-23T08:00:00')));
 assert(written.some(s=>s.includes('참고 시간표 · 2026.12.21 기준')));
}finally{console.error=oldLog;globalThis.fetch=fetch0;delete globalThis.document}
console.log('PASS: TAGO 359편, 2,880분 전수검사, 자정·익일·시간표 기준일, 방면 중복, 서버 캐시와 오류 대체');
