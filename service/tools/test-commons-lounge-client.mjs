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
 const client=createLounge({version,getSelf:()=>me,onStatus:(...s)=>events.push(s),notify:s=>notices.push(s),clock:()=>now});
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
 step(6200);quiet();assert(!client.active);
 client.join();client.join();step(6200);
 assert.deepEqual(events,[['joining',0]]);
 const start=expectAction('join');quiet();
 assert.equal(start.body.heldItem,'');
 await respond(start,ok('first',[],true),201);
 assert.deepEqual(client.peers(),[]);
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
 assert.deepEqual(client.peers(),[{...friend,publicGuest:true,receivedAt:t.at()}]);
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
 expectAction('leave','first');quiet();
 assert(!client.active);assert.equal(t.notices.length,1);assert.deepEqual(me,before);
 assert.deepEqual(events.at(-1),['off',0]);
 client.leave();step(30000);quiet();

 for(const [status,data] of [[429,{}],[503,{}],[410,{}],[409,{}],[201,{id:'first',version,peers:[]}],
   [201,{...ok('first',[],true),version:'other'}],[201,{...ok('first',[],true),peers:null}]]){
  const f=fixture(),initial=structuredClone(f.me);
  f.client.join();await respond(expectAction('join'),data,status);
  assert(!f.client.active);assert.deepEqual(f.client.peers(),[]);assert.equal(f.notices.length,1);
  assert.deepEqual(f.events.at(-1),['off',0]);assert.deepEqual(f.me,initial);
  if(status===201&&data.token)expectAction('leave','first');
  f.step(6200);quiet();
 }
 const timeout=fixture();timeout.client.join();
 const slow=expectAction('join');
 slow.opts.signal.addEventListener('abort',()=>slow.reject(Error('timed out')));
 assert.equal(alarms.size,1);alarms.values().next().value();await flush();
 assert(!timeout.client.active);assert.equal(timeout.notices.length,1);quiet();

 const retry=fixture();await enter(retry,[friend]);retry.me.moving=true;retry.step(1500);
 await respond(expectAction('sync','first'),{retryAfterMs:1900},429);
 assert(retry.client.active);assert.equal(retry.notices.length,0);
 retry.step(1800);quiet();retry.step(400);
 await respond(expectAction('sync','first'),ok('first',[friend]));
 retry.step(1600);await respond(expectAction('sync','first'),{},410);
 expectAction('leave','first');assert(!retry.client.active);assert.deepEqual(retry.client.peers(),[]);
 assert.equal(retry.notices.length,1);quiet();

 const failure=fixture();await enter(failure,[friend]);failure.step(6200);
 expectAction('sync','first').reject(Error('offline'));await flush();
 expectAction('leave','first');assert(!failure.client.active);assert.equal(failure.notices.length,1);
 assert.deepEqual(failure.me.game.stamps,['briefing']);failure.step(6200);quiet();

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
 console.log('PASS: lounge fallback, timeout, idle and moving cadence, 6.2s heartbeat, peer arrivals, retry, display-only payloads, hidden-tab expiry and late response isolation.');
}finally{
 Object.assign(globalThis,original);
}
