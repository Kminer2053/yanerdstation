import assert from 'node:assert/strict';
import {publicDepartures,MAX_AGE} from '../app/seoul-departures.js';
import {stationBoard} from '../server/seoul-departures.js';
import {boardNotice,connectDepartures,photoNotice} from '../app/seoul-departure-board.js';

const iso=ms=>new Date(ms).toISOString(),now=Date.now();
const train={kind:'TEST',destination:'시험',number:'TC01',scheduledAt:iso(now+120000),platform:'2',debug:'discard'};
const input={station:'서울',direction:'departure',observedAt:iso(now),trains:[train],privateField:'discard'};
for(const fields of [{station:'용산'},{direction:'arrival'},{observedAt:iso(now-MAX_AGE)},{observedAt:iso(now+9000)},{observedAt:'not a date'},{trains:[train,train]},{trains:[]}]){
  assert.equal(publicDepartures({...input,...fields},now),null);
}
for(const fields of [{status:'departed'},{number:'<svg>'},{kind:[]},{delayMinutes:-1},{destination:'https://example.com'},{scheduledAt:'23:45'},{platformPublished:true,platform:'<b>'}])
 assert.equal(publicDepartures({...input,trains:[{...train,...fields}]},now),null);
const board=publicDepartures(input);
assert.equal(board.trains[0].platform,null);assert(!JSON.stringify(board).includes('discard'));
assert.equal(publicDepartures({...input,trains:[{...train,platformPublished:true}]}).trains[0].platform,'2');
const many=Array.from({length:15},(_,i)=>({...train,number:'T'+i,scheduledAt:iso(now+60000*i)})).reverse();
const ten=publicDepartures({...input,trains:many});
assert.equal(ten.trains.length,10);assert.equal(ten.trains[0].number,'T0');
const original=globalThis.fetch;
const path='https://example.invalid/api/seoul/departures';
const url='https://feed.invalid/board';
const ask=async(env={})=>(await stationBoard(new Request(path+'?station=other'),env)).json();
try{
 let count=0;
 globalThis.fetch=async(what,init)=>{
   assert.equal(String(what),url);assert.equal(init.redirect,'error');
   assert.equal(init.headers.Authorization,'Bearer test-only');
   count++;return Response.json(input);
 };
 const plan=await ask();assert.equal(plan.mode,'schedule');assert.equal(plan.source,'TAGO');assert.equal(count,0);
 assert.equal((await stationBoard(new Request(path,{method:'POST'}),{})).status,405);
 assert.equal(await stationBoard(new Request(path+'-other'),{}),null);
 assert.equal((await ask({SEOUL_TIDS_URL:'http://feed.invalid/'})).mode,'photo');
 const env={SEOUL_TIDS_URL:url,SEOUL_TIDS_TOKEN:'test-only'};
 const [x,y]=await Promise.all([ask(env),ask(env)]);
 assert.equal(count,1);assert.equal(x.mode,'live');assert.deepEqual(x,y);assert.equal(x.trains[0].platform,null);
 globalThis.fetch=async()=>Response.json({...input,observedAt:iso(now-100000)});
 assert.equal((await ask({SEOUL_TIDS_URL:url+'/expired'})).mode,'photo');
 globalThis.fetch=async()=>{throw Error('offline')};
 assert.equal((await ask({SEOUL_TIDS_URL:url+'/error'})).mode,'photo');
 const doc=new EventTarget();doc.hidden=false;
 const written=[];
 doc.createElement=()=>({getContext:()=>({fillText:s=>written.push(s),createLinearGradient:()=>({addColorStop(){}}),fillRect(){}})});
 globalThis.document=doc;globalThis.window={location:{protocol:'https:'}};
 globalThis.fetch=async()=>Response.json(x);
 let current;
 const stop=connectDepartures(canvas=>{current=canvas});
 try{
  assert.match(boardNotice(),/시간표를 확인 중/);
  assert.notEqual(boardNotice(),photoNotice);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(current.width,1800);assert.equal(current.height,522);
  assert(written.includes('타는 곳 미정'));assert.notEqual(boardNotice(),photoNotice);
  doc.hidden=true;doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(current,null);assert.equal(boardNotice(),photoNotice);
  globalThis.fetch=async()=>Response.json({...x,observedAt:iso(now-150000)});
  doc.hidden=false;doc.dispatchEvent(new Event('visibilitychange'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(current,null);assert.equal(boardNotice(),photoNotice);
 }finally{stop()}
}finally{globalThis.fetch=original;delete globalThis.window;delete globalThis.document}
console.log('PASS: 서울 출발만 허용, 비공개 승강장 제외, 최대 10편, 만료·오류 복귀, 미설정 시 외부 호출 없음');
