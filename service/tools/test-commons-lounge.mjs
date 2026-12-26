import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import hall from '../public/data/commons/hall.json' with {type:'json'};
import architecture from '../public/data/commons/architecture.json' with {type:'json'};
import custom from '../public/data/commons/custom.json' with {type:'json'};
import {gameRoomVersion,gamePlaces} from '../src/commons-game-core.js';
import {makeIndexes,SPAWN} from '../src/commons-core.js';
import {commonsApi} from '../server/commons.js';

const db=new DatabaseSync(':memory:');
for(const f of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+f,'utf8'));
let statements=0;
const DB={
 prepare(sql){
  let args=[];
  const statement=()=>{statements++;return db.prepare(sql);};
  return {
   bind(...values){args=values;return this;},
   async first(){return statement().get(...args)||null;},
   async all(){return {results:statement().all(...args)};},
   run(){return {meta:statement().run(...args)};},
  };
 },
 async batch(writes){
  db.exec('BEGIN');
  try{const out=writes.map(q=>q.run());db.exec('COMMIT');return out;}
  catch(e){db.exec('ROLLBACK');throw e;}
 },
};
const origin='https://station.test',version=gameRoomVersion(hall,architecture,custom);
const initial={action:'join',version,color:0,character:'adult-woman~1000203000008324',floor:'2F',x:SPAWN[0],z:SPAWN[1],yaw:0,pose:'idle',heldItem:''};
let now=1793520000000;
const call=(payload,token,{route='lounge',env={DB},method='POST',headers}={})=>commonsApi(
 new Request(origin+'/api/commons/'+route,{
  method,headers:{Origin:origin,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...headers},
  body:method==='GET'?undefined:JSON.stringify(payload),
 }),env,now);
async function check(promise,status=200){
 const r=await promise;
 assert.equal(r.status,status);
 assert.match(r.headers.get('Cache-Control'),/no-store/);
 const data=await r.json();
 if(status>=400)assert(!data.token&&!data.peers&&!data.id);
 return data;
}
const join=(patch={},status=201)=>check(call({...initial,...patch}),status);
const sync=(m,patch={},status=200)=>check(call({...initial,action:'sync',id:m.id,...patch},m.token),status);
const leave=(m,status=200)=>check(call({action:'leave',id:m.id},m.token),status);
const row=id=>db.prepare('SELECT * FROM commons_players WHERE id=?').get(id);
const rooms=()=>db.prepare('SELECT COUNT(*) n FROM commons_rooms').get().n;

try{
 // Retired clients must not create, update, leave or even read a membership.
 assert.equal(await commonsApi(new Request(origin+'/api/other'),{DB}),null);
 for(const route of ['join','sync','leave','room','lounge/join']){
  await check(call({color:1},null,{route}),404);
  await check(call(initial,null,{route,env:{COMMONS_DISABLED:'true'}}),404);
 }
 assert.equal(statements,0);
 await check(call(initial,null,{method:'GET'}),405);
 for(const data of [null,'','{','[]','false']){
  await check(commonsApi(new Request(origin+'/api/commons/lounge',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:data}),{DB},now),400);
 }
 await check(call(initial,null,{headers:{'Content-Type':'application/jsonp'}}),415);
 await check(call(initial,null,{headers:{'Content-Length':'2049'}}),413);
 await check(call(initial,null,{env:{DB:{prepare(){throw Error('unavailable');}}}}),503);
 await check(call(initial,null,{env:{}}),503);
 await check(call(initial,null,{env:{DB,COMMONS_DISABLED:'true'}}),503);
 assert.equal((await check(call(initial,null,{env:{DB,COMMONS_LOUNGE_DISABLED:'true'}}),503)).disabled,true);
 await check(call(initial,null,{headers:{Origin:'https://elsewhere.test'}}),403);
 await check(call(initial,null,{headers:{'Content-Type':'text/plain'}}),415);
 await join({character:'a'.repeat(2100)},413);
 await join({version:'older'},409);
 for(const v of [{action:'create'},{id:'x'},{room:'private'},{token:'123'},{game:{}},{path:[]},{color:99},{floor:'__proto__'},
  {character:'staff'},{floor:'1F'},{pose:'<b>'},{yaw:20},{x:'10'},{x:1e5},{z:null},{heldItem:'other'}])await join(v,400);
 assert.equal(rooms(),0);
 const a=await join(),b=await join({heldItem:'rail-block',pose:'jump'});
 assert.equal(a.version,version);assert.match(a.id,/^[0-9a-f]{24}$/);assert.match(a.token,/^[0-9a-f]{64}$/);
 assert.equal(b.peers.length,2);assert.equal(b.peers.find(p=>p.id===b.id).pose,'jump');
 assert.equal(b.count,2);
 assert.deepEqual(Object.keys(b).sort(),['count','id','peers','token','version']);
 for(const peer of b.peers)assert.deepEqual(Object.keys(peer).sort(),['character','color','floor','heldItem','id','pose','seenAt','x','y','yaw','z']);
 assert.notEqual(row(a.id).token_hash,a.token);
 assert.deepEqual(JSON.parse(row(b.id).game_state),{heldItem:'rail-block'});
 assert.equal(rooms(),0);
 await sync({id:a.id,token:b.token},{},401);
 await sync({id:b.id},{},401);
 await leave({id:b.id,token:a.token},401);
 await sync(a,{heldItem:'invalid'},400);
 const beforeInvalid=row(a.id);
 for(const patch of [
  {game:{kind:'greet'}},{stamps:[]},{photos:[]},{inventory:[]},{seq:1},{path:[]},
  {move:{kind:'node',id:'fourcuts'}},{fastWalk:{rate:4,id:'fourcuts'}},{room:'@lounge'},
  {npcRole:'staff'},{character:'staff'},{character:'adult-woman~1fffffffffffffff'},
  {x:999,z:999},{floor:'RF'},{floor:null},{floor:'__proto__'},{floor:['3F']},
 ])await sync(a,patch,400);
 assert.deepEqual(row(a.id),beforeInvalid);
 await sync(a,{version:'older'},409);
 now+=1199;
 assert.equal((await sync(a,{},429)).retryAfterMs,1);
 now++;
 const upper=gamePlaces(hall,custom,makeIndexes(hall,architecture,custom)).find(p=>p.id==='fourcuts').point;
 statements=0;
 const updated=await sync(a,{floor:'3F',x:upper[0],z:upper[2],pose:'wave',heldItem:'storyway-set'});
 assert.equal(statements,2);
 assert.equal(updated.peers.find(p=>p.id===a.id).y,upper[1]);
 assert.deepEqual(Object.keys(updated).sort(),['count','id','peers','version']);
 assert.equal(updated.count,2);
 assert.equal(updated.peers.length,1,'other floors count but do not receive the avatar');
 now+=1200;
 const runtime=await Promise.all([1,2].map(()=>call({...initial,action:'sync',id:a.id},a.token)));
 assert.deepEqual(runtime.map(r=>r.status).sort(),[200,429]);
 const visitors=await Promise.all(Array.from({length:6},()=>call(initial)));
 assert(visitors.every(r=>r.status===201));
 await leave(b);assert.equal(row(b.id),undefined);
 const c=await join();
 assert.equal(c.count,8);assert.equal(c.peers.length,6);
 assert(c.peers.some(p=>p.id===c.id),'snapshot always contains the caller');
 // A real-looking historical row never grants lounge access, even if the
 // caller has the matching former credential. These are in-memory fixtures.
 const old={id:'a'.repeat(24),room:'b'.repeat(24),token:'c'.repeat(64)};
 db.prepare('INSERT INTO commons_rooms (id,created_at,expires_at,scene_version) VALUES (?,?,?,?)')
   .run(old.room,now,now+1200000,version);
 const seed=db.prepare("INSERT INTO commons_players(id,room_id,token_hash,joined_at,last_seen,seq,x,z,yaw,pose,color) VALUES (?,?,?,?,?,0,10,20,0,'idle',0)");
 seed.run(old.id,old.room,createHash('sha256').update(old.token).digest('hex'),now,now);
 const legacy=row(old.id),roomBefore=db.prepare('SELECT * FROM commons_rooms').get();
 const countBefore=statements;
 for(const route of ['join','sync','leave'])await check(call({id:old.id,room:old.room,color:0},old.token,{route}),404);
 assert.equal(statements,countBefore);
 await sync(old,{},401);await leave(old,401);
 await join({room:old.room},400);
 now+=19_999;
 const visible=await sync(c);
 assert.equal(visible.peers.length,6);assert.equal(visible.count,8,'invitees are not public');
 now++;
 const d=await join();
 assert.equal(d.peers.length,2);assert.equal(row(a.id),undefined);
 assert.deepEqual(row(old.id),legacy,'public cleanup only removes public records');
 now+=20_000;await sync(d,{},410);
 const regular=await join();
 await sync(d,{},401); // a subsequent arrival already cleared the idle entry
 for(let i=0;i<240;i++){
  now+=6000;
  const status=await sync(regular);
  assert.equal(status.id,regular.id);assert.equal(status.count,1);
 }
 assert.equal((await join()).count,2,'24 min of continuous use survives new arrivals');
 assert(row(regular.id));await leave(regular);
 // Simultaneous arrivals can fill the global budget, not exceed it. The
 // response size is independent of crowd size and favors visible travelers.
 now+=21_000;
 // Even recently active legacy rows do not consume public seats.
 seed.run('former',old.room,'unused',now,now);
 const points=hall.walk.points.filter(([x,y,z],i)=>hall.walk.floors[i]==='2F'&&Math.hypot(x-initial.x,z-initial.z)>1)
   .map(([x,y,z])=>({x,z,d:Math.hypot(x-initial.x,z-initial.z)})).sort((a,b)=>a.d-b.d);
 const distinct=points.filter((p,i)=>!i||p.d>points[i-1].d).slice(0,7);
 assert.equal(distinct.length,7);
 const walkers=[];
 for(const {x,z} of distinct)walkers.push(await join({x,z}));
 const burst=await Promise.all(Array.from({length:95},()=>call(initial)));
 assert.equal(burst.filter(r=>r.status===201).length,93);
 assert.equal(burst.filter(r=>r.status===429).length,2);
 const observer=await burst.find(r=>r.status===201).json();
 now+=1500;
 const crowded=await sync(observer);
 assert.equal(crowded.count,100);
 assert.deepEqual(crowded.peers.map(p=>p.id).sort(),[observer.id,...walkers.slice(0,5).map(w=>w.id)].sort());
 await leave(observer);assert.equal((await join()).count,100);
 now+=20_000;
 assert.equal((await join()).count,1,'new arrival reclaims all idle public seats');
 assert.equal(rooms(),1);
 assert.deepEqual(db.prepare('SELECT * FROM commons_rooms').get(),roomBefore);
 assert.deepEqual(row(old.id),legacy);assert(row('former'));
 console.log('PASS: public-only endpoint, retired routes blocked without DB access, continuous 24 min, nearest 5, 100 public seats, atomic admission, idle cleanup, legacy isolation, two-statement heartbeat.');
}finally{db.close();}
