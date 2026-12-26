import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {commonsApi} from '../server/commons.js';
import {createLounge} from '../src/commons-lounge.js';
import {createWalkNavigation} from '../src/commons-navigation.js';
import {makeIndexes,SPAWN,travelDuration,relocationNode,validPoint,directedConnections} from '../src/commons-core.js';
import {gamePlaces,gameRoomVersion} from '../src/commons-game-core.js';
import {WALK_METERS_PER_SECOND} from '../src/commons-walk-speed.js';

const read=n=>JSON.parse(fs.readFileSync(new URL('../public/data/commons/'+n+'.json',import.meta.url),'utf8'));
const hall=read('hall'),architecture=read('architecture'),custom=read('custom');
const indexes=makeIndexes(hall,architecture,custom),places=gamePlaces(hall,custom,indexes);
const version=gameRoomVersion(hall,architecture,custom),links=directedConnections(hall);
const db=new DatabaseSync(':memory:');
for(const f of fs.readdirSync(new URL('../drizzle/',import.meta.url)).filter(f=>f.endsWith('.sql')).sort()){
 db.exec(fs.readFileSync(new URL('../drizzle/'+f,import.meta.url),'utf8'));
}
const DB={prepare(sql){
 let args=[];
 return {bind(...v){args=v;return this;},async first(){return db.prepare(sql).get(...args)||null;},
  async all(){return {results:db.prepare(sql).all(...args)};},run(){return {meta:db.prepare(sql).run(...args)};}};
},async batch(commands){
 db.exec('BEGIN');
 try{const result=commands.map(c=>c.run());db.exec('COMMIT');return result;}
 catch(e){db.exec('ROLLBACK');throw e;}
}};

let now=1000,rate=1;
const oldFetch=globalThis.fetch,origin='https://walk.test',requests=[],unexpected=[],transfers=[];
const pending=[];
const flush=async()=>{
 await Promise.all(pending.splice(0));
 await new Promise(resolve=>setImmediate(resolve));
};
globalThis.fetch=(url,options)=>{
 const task=handle(url,options);pending.push(task);return task;
};
async function handle(url,options){
 const data=JSON.parse(options.body);
 requests.push({url,data});
 const response=await commonsApi(new Request(origin+url,{...options,headers:{...options.headers,Origin:origin}}),{DB},1793923200000+now);
 if(!response.ok)unexpected.push({status:response.status,data:await response.clone().json()});
 return response;
}
const self={floor:'2F',x:SPAWN[0],z:SPAWN[1],y:0,yaw:Math.PI,pose:'idle',jump:0,character:'adult-woman',color:0,heldItem:''};
const peer={...self,character:'child-girl'};
const client=actor=>createLounge({version,getSelf:()=>actor,clock:()=>now,
 notify:message=>unexpected.push({message}),onStatus:phase=>{if(['reconnecting','waiting'].includes(phase))unexpected.push({phase});}});
const station=client(self),observer=client(peer);
function placeTraveler({floor,point,travel=null}){
 assert(validPoint(indexes[floor],point[0],point[2]));
 Object.assign(self,{x:point[0],z:point[2],y:point[1],floor,travel,moving:false});
}
const nav=createWalkNavigation({
 hall,indexes,getSelf:()=>self,getRate:()=>rate,
 onConnection(c,fast){
  assert(links.some(l=>l.id===c.id&&l.from.floor===self.floor&&l.to.floor===c.to.floor));
  assert(Math.hypot(self.x-c.from.point[0],self.z-c.from.point[2])<.003);
  assert.equal(fast?.rate??1,rate);transfers.push(rate);
  const durationMs=travelDuration(c.actualpath)/rate;
  placeTraveler({...c.to,travel:{until:now+durationMs,path:c.actualpath}});
  return true;
 },
});
async function step(ms){
 now+=ms;
 if(self.travel&&now>=self.travel.until)self.travel=null;
 const prev=[self.x,self.z],inTransit=!!self.travel;
 self.moving=nav.tick(ms/1000,{canMove:station.connected,inTransit});
 if(inTransit)assert.deepEqual([self.x,self.z],prev);
 if(self.moving)assert(Math.hypot(self.x-prev[0],self.z-prev[1])<=WALK_METERS_PER_SECOND*rate*Math.min(.05,ms/1000)+.003);
 const sent=requests.length;
 station.update(now,false);
 if(inTransit)assert.equal(requests.length,sent,'no partial floor transfers are sent');
 observer.update(now,false);
 await flush();
 assert(station.connected&&observer.connected);
}
try{
 assert(!station.connected);
 station.join();await flush();observer.join();await flush();
 assert(station.connected&&observer.connected);
 assert.equal(observer.peers()[0].character,self.character);
 for(const initial of [1,2,4]){
  for(const place of places){
   rate=initial;
   const arrival=nav.start(initial===1?place:{...place,missionId:place.id});
   let frames=0;
   while(nav.active&&frames++<50_000){
    if(place.id==='rail-block'&&frames===53)rate=1;
    if(place.id==='rail-block'&&frames===93)rate=initial;
    await step(initial===1?1000/60:50);
   }
   assert(frames<50_000,place.name);
   assert.equal(await arrival,true,place.name);
   assert.equal(self.floor,place.floor);
   assert(Math.hypot(self.x-place.point[0],self.z-place.point[2])<.003);
   // Both idle peers poll slowly. Publish the final point and let the
   // stationary observer refresh, including after changing floors.
   await step(6100);await step(6100);
   const visible=observer.peers();
   if(self.floor===peer.floor){
    assert.equal(visible.length,1);
    assert.deepEqual([visible[0].x,visible[0].z],[self.x,self.z]);
   }else assert.equal(visible.length,0);
   assert.deepEqual(unexpected,[]);
  }
  assert(transfers.includes(initial),'every speed crosses a registered floor link');
 }
 const walking=nav.start(places[0]);assert(nav.active);
 assert.equal(await nav.teleport('unknown-node',()=>assert.fail('invalid point')),false);assert(nav.active);
 for(const place of [places[0],places.find(p=>p.id==='rail-block'),places.find(p=>p.floor==='3F')]){
  const target=relocationNode(hall,indexes,place.pointId);
  assert.equal(await nav.teleport(place.pointId,placeTraveler),true);
  assert.equal(self.floor,target.floor);assert.equal(self.travel,null);
  assert.deepEqual([self.x,self.z],[target.point[0],target.point[2]]);
  await step(6100);
 }
 assert.equal(await walking,false,'teleport cancels the preceding walk');
 await station.leave();await observer.leave();
 assert.equal(db.prepare('SELECT COUNT(*) n FROM commons_players').get().n,0);
 for(const {url,data} of requests){
  assert.equal(url,'/api/commons/lounge');
  for(const field of ['room','path','move','travel','fastWalk','game','inventory','stamps','missionId']){
   assert(!(field in data),'movement and mission details stay local');
  }
  if(data.action!=='leave')assert(validPoint(indexes[data.floor],data.x,data.z));
 }
 const syncs=requests.filter(r=>r.data.action==='sync').length;
 assert(syncs>50);assert.equal(requests.filter(r=>r.data.action==='join').length,2);
 assert.deepEqual(unexpected,[]);
 console.log(JSON.stringify({pass:true,destinations:places.length,publicSyncs:syncs,rates:[1,2,4],teleports:3,registeredConnections:transfers.length,network:false}));
}finally{nav.cancel();await station.leave();await observer.leave();globalThis.fetch=oldFetch;db.close();}
