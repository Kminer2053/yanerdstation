import assert from 'node:assert/strict';
import fs from 'node:fs';
import {makeIndexes,SPAWN} from '../src/commons-core.js';
import {gamePlaces} from '../src/commons-game-core.js';
import {createWalkNavigation} from '../src/commons-navigation.js';
import {createWalkSpeed} from '../src/commons-walk-speed.js';

const memory=new Map(),storage={getItem:key=>memory.get(key),setItem:(key,value)=>memory.set(key,value)};
const preference=createWalkSpeed(storage);
assert.equal(preference.rate,1);
preference.set(2);
preference.set(9);
assert.equal(createWalkSpeed(storage).rate,2);
const blocked=createWalkSpeed({getItem(){throw Error();},setItem(){throw Error();}});
assert.equal(blocked.rate,1);
blocked.set(4);
assert.equal(blocked.rate,4);

const read=name=>JSON.parse(fs.readFileSync(new URL('../public/data/commons/'+name+'.json',import.meta.url),'utf8'));
const hall=read('hall'),custom=read('custom'),indexes=makeIndexes(hall,read('architecture'),custom);
const goal=gamePlaces(hall,custom,indexes).find(place=>place.id==='rail-block');
const mission={...goal,missionId:goal.id};
const spawn=()=>({floor:'2F',x:SPAWN[0],z:SPAWN[1]});
let self=spawn();
const nav=createWalkNavigation({hall,indexes,getSelf:()=>self,getRate:()=>preference.rate});
async function measure(target,rate){
 self=spawn();
 preference.set(rate);
 const reached=nav.start(target);
 assert(nav.active);
 for(const hold of [{paused:true},{canMove:false},{inTransit:true}]){
  assert.equal(nav.tick(.05,hold),false);
  assert.deepEqual(self,spawn());
 }
 let ticks=0;
 while(nav.active&&ticks<3000){nav.tick(.05);ticks++;}
 assert(!nav.active);
 assert.equal(await reached,true);
 assert(Math.hypot(self.x-target.point[0],self.z-target.point[2])<.003);
 return ticks;
}
const ordinary=await measure(mission,1);
for(const rate of [2,4]){
 const ticks=await measure(mission,rate);
 assert(Math.abs(ticks*rate-ordinary)<=rate,'arrival time scales with selected speed');
}
assert.equal(await measure(goal,4),ordinary,'walks outside the passport stay at 1×');
self=spawn();
const walk=nav.start(mission);
for(const rate of [4,1,2,4]){
 preference.set(rate);
 const {x,z}=self;
 nav.tick(.05);
 assert(Math.abs(Math.hypot(self.x-x,self.z-z)-.13*rate)<.002);
}
nav.cancel('manual');
assert.equal(await walk,false);
assert.equal(nav.tick(.05),false);
console.log('여권 배속과 도착 시간, 일시정지, 취소, 일반 보행 확인 완료');
