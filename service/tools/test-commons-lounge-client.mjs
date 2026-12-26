import assert from 'node:assert/strict';
import {createLounge} from '../src/commons-lounge.js';

// The fake transport deliberately permits late replies after abort. No
// browser, network, storage, server or wall-clock delay is needed here.
const original={fetch,setTimeout,clearTimeout};
const requests=[],alarms=new Map();
const version='station-fixture';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const ok=(id='first',extra=[],join=false)=>({version,id,...(join?{token:'test-'+id}:{}),peers:[{id},...extra]});
const friend={id:'buddy',x:9,z:17,yaw:1,floor:'2F',pose:'idle',character:'adult-man',heldItem:''};
const respond=async(req,data,status=200)=>{
 req.resolve({ok:status>=200&&status<300,status,json:async()=>data});
 await flush();
};
globalThis.fetch=(url,opts)=>new Promise((resolve,reject)=>{
 const body=JSON.parse(opts.body);
 requests.push({url,opts,body,resolve,reject});
 if(body.action==='leave')resolve({ok:true});
});
globalThis.setTimeout=(fn,delay,...args)=>{
 if(delay!==3500)return original.setTimeout(fn,delay,...args);
 const id=Symbol('request timeout');alarms.set(id,fn);return id;
};
globalThis.clearTimeout=id=>{if(!alarms.delete(id))original.clearTimeout(id);};
function fixture(){
 const me={x:10,z:20,yaw:.6,floor:'2F',color:1,pose:'idle',character:'adult-woman',heldItem:'',jump:0,
   moving:false,travel:null,game:{stamps:['briefing']},invite:'private-link',photos:['local-only']};
 const events=[],notices=[];
 let now=100;
 const client=createLounge({version,getSelf:()=>me,onStatus:(...s)=>events.push(s),notify:s=>notices.push(s),clock:()=>now,random:()=>0});
 return {me,client,events,notices,at:()=>now,step(ms,hidden=false){now+=ms;client.update(now,hidden);}};
}
const expectAction=(action,id)=>{
 const req=requests.shift();assert(req,'missing '+action);
 assert.equal(req.url,'/api/commons/lounge');assert.equal(req.opts.method,'POST');
 assert.equal(req.opts.headers['Content-Type'],'application/json');
 assert.equal(req.body.action,action);assert.equal(req.body.id,id);
 assert.equal(req.opts.headers.Authorization,id?'Bearer test-'+id:undefined);
 if(action==='leave'){
  assert.deepEqual(req.body,{action,id});
  assert.equal(req.opts.keepalive,true);
 }else{
  assert.equal(req.opts.cache,'no-store');
  assert.deepEqual(Object.keys(req.body).sort(),['action','version','character','color','heldItem','pose','floor','x','z','yaw',...(id?['id']:[])].sort());
  assert.equal(req.body.version,version);
 }
 return req;
};
const quiet=()=>assert.deepEqual(requests.map(r=>r.body.action),[],'unexpected network request');
async function enter(test,peers=[],id='first'){
 test.client.join();
 await respond(expectAction('join'),ok(id,peers,true),201);
 assert(test.client.active);
 assert.deepEqual(test.events.at(-1),['joined',peers.length+1]);
}
try{
 const t=fixture();
 const {me,client,step,events}=t;
 client.online();step(6200);quiet();assert(!client.active&&!client.connected);
 client.join();client.join();step(6200);
 assert.deepEqual(events,[['joining',0]]);assert(!client.connected);
 const start=expectAction('join');quiet();
 assert.equal(start.body.heldItem,'');
 await respond(start,ok('first',[],true),201);
 assert.deepEqual(client.peers(),[]);assert(client.connected);
 assert.deepEqual(events.at(-1),['joined',1]);
 // Walking alone keeps the low-rate heartbeat. A second person becomes
 // visible on the next poll, with the local participant filtered out.
 me.moving=true;me.x++;
 step(1500);step(4400);quiet();
 step(300);
 const ping=expectAction('sync','first');
 assert.equal(ping.body.x,me.x);
 step(1600);quiet(); // no second in-flight request
 await respond(ping,ok('first',[friend]));
 assert.deepEqual(client.peers(),[{...friend,receivedAt:t.at()}]);
 assert.deepEqual(events.at(-1),['joined',2]);
 step(1300);quiet();step(200);
 await respond(expectAction('sync','first'),ok('first',[{...friend,x:11}]));
 assert.equal(client.peers()[0].x,11);
 assert.equal(events.length,3,'no status churn on position-only updates');
 me.moving=false;me.x+=.01;me.yaw+=.01;
 step(5900);quiet();step(300);
 await respond(expectAction('sync','first'),ok('first',[friend]));
 for(const change of [{x:12},{yaw:1.8},{jump:.15},{jump:0,pose:'wave'},{heldItem:'rail-block'},{character:'child-boy'}]){
  Object.assign(me,change);step(1500);
  const req=expectAction('sync','first');
  assert.equal(req.body.pose,me.jump?'jump':me.pose);
  assert.equal(req.body.heldItem,me.heldItem);
  assert.equal(req.body.character,me.character);
  await respond(req,ok('first',[friend]));
 }
 me.travel={};me.floor='3F';step(6200);quiet();
 me.travel=null;step(1);
 const floor=expectAction('sync','first');assert.equal(floor.body.floor,'3F');
 await respond(floor,ok());
 assert.deepEqual(client.peers(),[]);assert.deepEqual(events.at(-1),['joined',1]);
 me.heldItem='';step(1500);
 await respond(expectAction('sync','first'),ok());
 const before=structuredClone(me);
 step(6200,true);step(12000,true);quiet();step(1);
 await respond(expectAction('sync','first'),{...ok(),count:18});
 assert.deepEqual(events.at(-1),['joined',18]);
 step(65_000,true);quiet();step(1);
 assert.deepEqual(events.at(-1),['reconnecting',0]);
 await respond(expectAction('join'),ok('returned',[friend],true),201);
 assert(client.active);assert.equal(t.notices.length,0);assert.deepEqual(me,before);
 assert.deepEqual(events.at(-1),['joined',2]);
 client.leave();expectAction('leave','returned');step(30000);quiet();

 for(const [status,data] of [[503,{disabled:true}],[410,{}],[409,{}],[201,{id:'first',version,peers:[]}],
   [201,{...ok('first',[],true),version:'other'}],[201,{...ok('first',[],true),peers:null}]]){
  const f=fixture(),initial=structuredClone(f.me);
  f.client.join();await respond(expectAction('join'),data,status);
  assert(!f.client.active&&!f.client.connected);assert(!f.notices[0].includes('혼자'));assert.deepEqual(f.client.peers(),[]);assert.equal(f.notices.length,1);
  assert.deepEqual(f.events.at(-1),['off',0]);assert.deepEqual(f.me,initial);
  if(status===201&&data.token)expectAction('leave','first');
  f.step(6200);quiet();
 }
 const timeout=fixture();timeout.client.join();
 const slow=expectAction('join');
 slow.opts.signal.addEventListener('abort',()=>slow.reject(Error('timed out')));
 assert.equal(alarms.size,1);alarms.values().next().value();await flush();
 assert(timeout.client.active);assert.equal(timeout.notices.length,0);quiet();
 timeout.step(2999);quiet();timeout.step(1);
 await respond(expectAction('join'),{},503);
 timeout.step(5999);quiet();timeout.step(1);
 await respond(expectAction('join'),ok('back',[],true),201);
 assert.deepEqual(timeout.events.at(-1),['joined',1]);
 timeout.client.leave();expectAction('leave','back');

 const full=fixture();full.client.join();await respond(expectAction('join'),{},429);
 assert.deepEqual(full.events.at(-1),['waiting',0]);assert(!full.client.connected);
 full.client.online(); // a connectivity event must not bypass a capacity wait
 full.step(9999);quiet();full.step(1);
 await respond(expectAction('join'),ok('seat',[],true),201);
 assert.deepEqual(full.events.at(-1),['joined',1]);assert(full.client.connected);
 full.client.leave();expectAction('leave','seat');
 full.client.join();await respond(expectAction('join'),{},429);
 full.client.leave();full.step(120_000);quiet();

 // A transport failure before admission must not inflate the first capacity wait.
 const queued=fixture();queued.client.join();
 expectAction('join').reject(Error('offline'));await flush();
 queued.step(3000);await respond(expectAction('join'),{},503);
 queued.client.online();queued.step(1);await respond(expectAction('join'),{},429);
 queued.client.online();queued.step(9999);quiet();queued.step(1);
 await respond(expectAction('join'),{},429);
 queued.step(19999);quiet();queued.step(1);
 await respond(expectAction('join'),ok('seat',[],true),201);
 queued.client.leave();expectAction('leave','seat');

 // Both syncs were accepted but their responses timed out. At t=21 s the
 // original membership is still live even though the last ACK is >20 s old.
 for(const code of [200,401,410]){
  const lost=fixture();await enter(lost,[friend]);
  for(const gap of [6000,3000]){
   lost.step(gap);
   const pending=expectAction('sync','first');
   pending.opts.signal.addEventListener('abort',()=>pending.reject(Error('lost reply')));
   lost.step(3500);alarms.values().next().value();await flush();
   assert(!lost.client.connected);quiet();
  }
  lost.step(5000,true);lost.client.online();lost.step(0,true);quiet();lost.step(0);
  await respond(expectAction('sync','first'),code===200?{...ok(),count:100}:{},code);
  if(code!==200){
   // A stale token is dropped only on a definitive server response.
   lost.step(249);quiet();lost.step(1);
   await respond(expectAction('join'),ok('replacement',[],true),201);
  }else assert.deepEqual(lost.events.at(-1),['joined',100]);
  assert(lost.client.connected);assert.deepEqual(lost.me.game.stamps,['briefing']);
  assert.deepEqual(lost.notices,[]);lost.client.leave();
  expectAction('leave',code===200?'first':'replacement');quiet();
 }

 const retry=fixture();await enter(retry,[friend]);retry.me.moving=true;retry.step(1500);
 await respond(expectAction('sync','first'),{retryAfterMs:1900},429);
 assert(retry.client.active);assert.equal(retry.notices.length,0);
 retry.step(1800);quiet();retry.step(400);
 await respond(expectAction('sync','first'),ok('first',[friend]));
 retry.step(1600);await respond(expectAction('sync','first'),{},410);
 assert(retry.client.active);assert.deepEqual(retry.client.peers(),[]);
 assert.equal(retry.notices.length,0);quiet();
 retry.step(300);await respond(expectAction('join'),ok('second',[],true),201);
 retry.step(6200);await respond(expectAction('sync','second'),{},401);
 retry.step(300);await respond(expectAction('join'),ok('third',[],true),201);
 assert.deepEqual(retry.events.at(-1),['joined',1]);retry.client.leave();expectAction('leave','third');

 const failure=fixture();await enter(failure,[friend]);failure.step(6200);
 expectAction('sync','first').reject(Error('offline'));await flush();
 assert.deepEqual(failure.events.at(-1),['reconnecting',0]);assert.deepEqual(failure.client.peers(),[]);
 assert(!failure.client.connected);
 failure.client.online();failure.step(1,true);quiet();
 failure.step(1);await respond(expectAction('sync','first'),ok('first',[friend]));
 assert(failure.client.connected);
 assert.deepEqual(failure.events.at(-1),['joined',2]);
 assert.deepEqual(failure.me.game.stamps,['briefing']);
 failure.step(6200);await respond(expectAction('sync','first'),{},503);
 failure.client.leave();expectAction('leave','first');failure.step(60_000);quiet();

 const race=fixture();race.client.join();const lateJoin=expectAction('join');
 race.client.leave();assert(lateJoin.opts.signal.aborted);quiet();
 await enter(race,[friend],'new');
 await respond(lateJoin,ok('stale',[],true),201);expectAction('leave','stale');
 assert.equal(race.client.peers()[0].id,friend.id);
 race.step(6200);const lateSync=expectAction('sync','new');
 race.client.leave();race.client.leave();assert(lateSync.opts.signal.aborted);
 expectAction('leave','new');quiet();
 await enter(race,[],'last');
 await respond(lateSync,ok('new',[friend]));
 assert.deepEqual(race.client.peers(),[]);assert.deepEqual(race.events.at(-1),['joined',1]);
 assert.equal(race.notices.length,0);
 race.client.leave();expectAction('leave','last');quiet();
 assert.equal(alarms.size,0);
 console.log('PASS: public count, timeout, idle and moving cadence, visible retries, full station, lost replies, expired tokens, hidden-tab rejoin, tab closure, display-only payloads, late response isolation.');
}finally{
 Object.assign(globalThis,original);
}
