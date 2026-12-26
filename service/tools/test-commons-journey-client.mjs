import assert from 'node:assert/strict';
import {createLounge} from '../src/commons-lounge.js';
import {runPhotoSequence,composePhotoSheet,fitPhoto} from '../src/commons-photo-studio.js';

import {readFileSync} from 'node:fs';
import {makeIndexes,validPoint,traversable} from '../src/commons-core.js';
import {gamePlaces,emptyGame,applyGameAction} from '../src/commons-game-core.js';
import {makeGuidePeople} from '../src/commons-guide-people.js';
const originalFetch=globalThis.fetch;
const requests=[],states=[],notices=[];
let now=1000,failed=false;
const version='journey-fixture',peer={id:'peer',character:'elder-woman',heldItem:'storyway-set'};
globalThis.fetch=async(url,options)=>{
 const data=JSON.parse(options.body);
 requests.push({url,data});
 if(failed)throw Error('temporary loss');
 const answer=data.action==='leave'?{left:true}:{id:'traveler',version,peers:[peer],
  ...(data.action==='join'?{token:'fixture-token'}:{})};
 return new Response(JSON.stringify(answer),{status:data.action==='join'?201:200});
};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const self={floor:'2F',x:0,z:0,yaw:0,pose:'idle',jump:0,color:2,character:'child-girl',heldItem:''};
const station=createLounge({version,getSelf:()=>self,clock:()=>now,random:()=>0,onStatus:s=>states.push(s),notify:s=>notices.push(s)});
try{
 const data=name=>JSON.parse(readFileSync(new URL('../public/data/commons/'+name+'.json',import.meta.url),'utf8')),hall=data('hall'),architecture=data('architecture'),custom=data('custom'),indexes=makeIndexes(hall,architecture,custom),places=gamePlaces(hall,custom,indexes),guides=makeGuidePeople(hall,indexes,places);assert.equal(guides.length,2);for(const guide of guides){const place=places.find(p=>p.id===guide.id),distance=Math.hypot(guide.x-place.point[0],guide.z-place.point[2]);assert(distance>=1.2&&distance<=2.5);assert(validPoint(indexes[guide.floor],guide.x,guide.z));assert(traversable(indexes[guide.floor],[guide.x,guide.z],[place.point[0],place.point[2]]));assert.equal(guide.yaw,Math.atan2(place.point[0]-guide.x,-(place.point[2]-guide.z)));}

 const shop=places.find(p=>p.id==='rail-block');
 Object.assign(self,{x:shop.point[0],z:shop.point[2]});
 station.join();await flush();
 assert(station.connected);assert.equal(requests[0].data.character,self.character);
 const grant={requestId:crypto.randomUUID(),kind:'claim',target:shop.id};
 const state=applyGameAction(emptyGame(),grant,self,places,indexes).state;
 self.heldItem=state.heldItem;
 assert.equal(self.heldItem,'rail-block');
 const before=structuredClone(state);
 failed=true;station.update(now+=1500,false);await flush();
 assert(!station.connected);assert.equal(states.at(-1),'reconnecting');
 assert.deepEqual(station.peers(),[]);
 failed=false;station.update(now+=3000,false);await flush();
 assert(station.connected);
 assert.equal(station.peers()[0].heldItem,peer.heldItem);
 assert.deepEqual(requests[2].data,requests[1].data);
 assert.equal(requests[2].data.heldItem,self.heldItem);
 assert.deepEqual(state,before,'reconnection cannot change the passport');
 self.character='elder-man';
 station.update(now+=1500,false);await flush();
 assert.equal(requests.at(-1).data.character,self.character);
 const countdown=[],captured=[],frames=await runPhotoSequence({count:4,wait:async()=>{},capture:i=>{captured.push(i);return {width:800,height:600,index:i};},onCountdown:(n,i)=>countdown.push([n,i])});assert.equal(frames.length,4);assert.deepEqual(captured,[0,1,2,3]);assert.equal(countdown.filter(([n])=>n==='찰칵!').length,4);
 let current=true,count=0;const cancelled=await runPhotoSequence({count:4,wait:async()=>{current=false;},capture:()=>{count++;},isCurrent:()=>current});assert.equal(cancelled,null);assert.equal(count,0);
 self.photos=frames;
 station.update(now+=6500,false);await flush();
 await station.leave();
 for(const {data,url} of requests){
  assert.equal(url,'/api/commons/lounge');
  for(const key of ['room','requestId','game','inventory','stamps','photos','receipts']){
   assert(!(key in data));
  }
 }
 assert.deepEqual(notices,[]);
 const draws=[],canvas=()=>({width:0,height:0,getContext:()=>({fillRect(){},fillText(){},drawImage:(...args)=>draws.push(args)})});const sheet=composePhotoSheet(frames,{title:'서울역 네컷',date:new Date('2026-11-06'),canvas});assert.equal(sheet.width,720);assert.equal(draws.length,4);assert.equal(draws[0][0],frames[0]);assert.equal(draws[3][0],frames[3]);assert(draws.every(d=>Math.abs(d[3]/d[4]-4/3)<1e-9),'all source frames keep their aspect ratio');assert.throws(()=>composePhotoSheet(frames.slice(0,3),{canvas}),/모두/);
 const scaled=fitPhoto({width:2560,height:1440},{canvas});assert.equal(scaled.width,1280);assert.equal(scaled.height,720);assert.throws(()=>fitPhoto({width:0,height:0},{canvas}),/준비/);
 console.log('PASS: guide positions, display-only reconnect, preserved rewards, local photo composition, four shots and cancellation.');
}finally{await station.leave();globalThis.fetch=originalFetch;}
