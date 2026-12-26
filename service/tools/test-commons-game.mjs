import {dressTraveler,avatarStyle} from '../src/commons-avatar-styles.js';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import hall from '../public/data/commons/hall.json' with {type:'json'};
import architecture from '../public/data/commons/architecture.json' with {type:'json'};
import custom from '../public/data/commons/custom.json' with {type:'json'};
import {makeIndexes,walkIndex,validPoint,traversable,routeAcross,SPAWN} from '../src/commons-core.js';
import {gamePlaces,emptyGame,cleanGame,gameView,nearGamePlace,validGameAction,applyGameAction,GAME_STAMPS,gameRoomVersion} from '../src/commons-game-core.js';
import {commonsApi} from '../server/commons.js';

const sourceHash=()=>createHash('sha256').update(JSON.stringify({hall,architecture,custom})).digest('hex'),beforeSource=sourceHash(),indexes=makeIndexes(hall,architecture,custom),places=gamePlaces(hall,custom,indexes),place=id=>places.find(p=>p.id===id),person=p=>({floor:p.floor,x:p.point[0],z:p.point[2]}),action=(kind,target,frames)=>({requestId:crypto.randomUUID(),kind,target,...(frames!==undefined?{frames}:{})});
assert.equal(places.length,8);assert.equal(new Set(places.map(p=>p.id)).size,8);
for(const p of places){assert(validPoint(indexes[p.floor],p.point[0],p.point[2]));assert.equal(hall.walk.pointIds[p.node],p.pointId);assert.deepEqual(hall.walk.points[p.node],p.point);assert(routeAcross(hall,indexes,'2F',...SPAWN,p.floor,p.point[0],p.point[2]),p.id+' must be reachable from spawn');assert.equal(p.source.surveyed,false);}
assert.deepEqual(place('staff-center').point,hall.facilities.find(f=>f.id===place('staff-center').facilityId).access);assert.deepEqual(place('staff-corridor').point,[-6,0,60],'missing booth access is snapped in front of its actual photographed face');
for(const id of ['staff-center','staff-corridor','rail-block','fourcuts']){const p=place(id);assert(p.source.photoIds.length>0);for(const id of p.source.photoIds)assert(custom.photos.some(photo=>photo.id===id&&photo.assetId===p.source.assetId));}
const stair=hall.connections.find(c=>c.id===place('photo-stairs').facilityId);assert.equal(stair.type,'stairs');assert.equal(stair.from.floor,'2F');assert.equal(stair.to.floor,'3F');assert.deepEqual(place('photo-stairs').point,stair.from.point);assert.equal(place('photo-stairs').source.model,'F02MV002');assert.equal(place('photo-stairs').source.intermediateTreads,17);assert(Math.hypot(stair.from.point[0]-place('staff-corridor').point[0],stair.from.point[2]-place('staff-corridor').point[2])<12);
assert.throws(()=>gamePlaces({...hall,connections:hall.connections.filter(c=>c.id!==stair.id)},custom,indexes),/도달 가능한/,'do not invent replacement stairs if the registered source disappears');
const blocked=walkIndex({step:2,points:[[0,0,0],[2,0,0]],floors:['2F','2F'],edges:[[1],[0]],pointIds:['a','b']},[[1,-1,1,1]],'2F');assert(!nearGamePlace({floor:'2F',point:[2,0,0],radius:3.4},{floor:'2F',x:0,z:0},{'2F':blocked}),'a nearby target across a wall is not a valid interaction');
for(const property of ['travel','inTransit'])assert(!nearGamePlace(place('rail-block'),{...person(place('rail-block')),[property]:true},indexes));
let solo=emptyGame();const perform=(kind,id,frames)=>{const input=JSON.stringify(solo),old=solo,out=applyGameAction(solo,action(kind,id,frames),person(place(id)),places,indexes);assert.equal(JSON.stringify(old),input,'actions do not mutate the previous state');solo=out.state;return out;};
assert.throws(()=>applyGameAction(solo,action('photo','photo-hanjeongseon',1),person(place('photo-hanjeongseon')),places,indexes),/철도블럭/);
perform('greet','staff-center');const claim=perform('claim','rail-block'),claimAction=claim.state.receipts.at(-1).action;perform('photo','photo-hanjeongseon',1);perform('photo','photo-stairs',1);perform('claim','storyway-center');assert.equal(solo.heldItem,'storyway-set');
const replay=applyGameAction(solo,claimAction,person(place('storyway-center')),places,indexes);assert.equal(replay.state.heldItem,'storyway-set','an old request retry cannot change later equipped items');assert.equal(replay.state.receipts.length,solo.receipts.length);assert.throws(()=>applyGameAction(solo,{...claimAction,kind:'equip',target:'rail-block'},person(place('rail-block')),places,indexes),/같은 요청/);
assert.throws(()=>perform('photo','fourcuts',3),/네 장/);perform('photo','fourcuts',4);assert.deepEqual([...solo.stamps].sort(),[...GAME_STAMPS].sort());assert.deepEqual(solo.inventory,['rail-block','storyway-set']);assert.equal(gameView(solo).receipts,undefined);assert.equal(cleanGame('{broken').inventory.length,0);
for(const [item,message]of [['rail-block','철도블럭을 손에 들었어요.'],['storyway-set','구운란사이를 손에 들었어요.']])assert.equal(applyGameAction(solo,action('equip',item),person(place('rail-block')),places,indexes).result.message,message);
for(const invalid of [{...action('claim','rail-block'),inventory:['rail-block']},{...action('claim','rail-block'),frames:99},{...action('claim','rail-block'),requestId:'invalid'}])assert(!validGameAction(invalid));assert.throws(()=>applyGameAction(emptyGame(),action('equip','rail-block'),person(place('rail-block')),places,indexes),/획득한/);

const sqlite=new DatabaseSync(':memory:');for(const name of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync('drizzle/'+name,'utf8'));
const prepare=sql=>{let values=[];return {bind(...v){values=v;return this;},async first(){return sqlite.prepare(sql).get(...values)||null;},async all(){return {results:sqlite.prepare(sql).all(...values)};},run(){return {meta:sqlite.prepare(sql).run(...values)};}};};
const DB={prepare,async batch(commands){sqlite.exec('BEGIN');try{const result=commands.map(c=>c.run());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
let now=1793923200000;
const origin='https://game.test',version=gameRoomVersion(hall,architecture,custom);
async function send(member,display,expected=200){
 const headers={Origin:origin,'Content-Type':'application/json'};
 if(member)headers.Authorization='Bearer '+member.token;
 const message={action:member?'sync':'join',version,pose:'idle',yaw:0,color:0,character:'elder-woman',heldItem:'',
   ...person(place('rail-block')),...(member?{id:member.id}:{}),...display};
 const res=await commonsApi(new Request(origin+'/api/commons/lounge',{method:'POST',headers,body:JSON.stringify(message)}),{DB},now);
 assert.equal(res.status,expected);
 const data=await res.json();
 assert(!('game' in data));
 for(const peer of data.peers||[]){
  for(const k of ['inventory','stamps','game_state','game','receipts','token','token_hash','photos'])assert(!(k in peer));
 }
 return data;
}
const stored=id=>JSON.parse(sqlite.prepare('SELECT game_state FROM commons_players WHERE id=?').get(id).game_state);
const immutable={id:'unchanged',revision:17,saved:'synthetic',body:'{"approved":"preserve"}',operation:'original-operation'};
sqlite.prepare('INSERT INTO workbench (id,revision,saved_at,body,operation_id) VALUES (?,?,?,?,?)').run(immutable.id,immutable.revision,immutable.saved,immutable.body,immutable.operation);
try{
 // Passport actions are entirely local, including while peers reconnect.
 const fresh=emptyGame(),rail=place('rail-block'),atShop=person(rail);
 const grant=action('claim','rail-block');
 const collect=(state,where)=>applyGameAction(state,grant,where,places,indexes);
 for(const where of [person(place('fourcuts')),{...atShop,inTransit:true},{...atShop,travel:{}}]){
  assert.throws(()=>collect(fresh,where),/가까이/);
 }
 assert.deepEqual(fresh,emptyGame());
 const acquired=collect(fresh,atShop).state;
 assert.deepEqual(collect(acquired,atShop).state,acquired,'a duplicate pickup is idempotent');
 const persisted=cleanGame(JSON.stringify(acquired));
 assert.deepEqual(persisted,acquired);
 const off=applyGameAction(persisted,action('equip',''),atShop,places,indexes).state;
 assert.throws(()=>applyGameAction(off,action('photo','photo-stairs',1),person(place('photo-stairs')),places,indexes),/철도블럭/);
 const photo=action('photo','photo-stairs',1);
 assert.throws(()=>applyGameAction(persisted,photo,person(place('fourcuts')),places,indexes),/가까이/);
 const stairStamp=applyGameAction(persisted,photo,person(place('photo-stairs')),places,indexes).state;
 assert.deepEqual(stairStamp.stamps,['rail-block','photo-stairs']);
 assert.equal(stairStamp.heldItem,'rail-block');
 assert.deepEqual(cleanGame(JSON.stringify(solo)),solo);
 const damaged=cleanGame({...solo,heldItem:'fake',inventory:['fake','rail-block','rail-block'],stamps:['missing','briefing','briefing']});
 assert.equal(damaged.heldItem,'');assert.deepEqual(damaged.inventory,['rail-block']);assert.deepEqual(damaged.stamps,['briefing']);

 // Only what a neighboring player sees can reach the public station.
 const traveler=await send(null,{heldItem:persisted.heldItem},201);
 assert.deepEqual(stored(traveler.id),{heldItem:'rail-block'});
 const observer=await send(null,{character:'child-boy'},201);
 const visible=observer.peers.find(p=>p.id===traveler.id);
 assert.equal(visible.character,'elder-woman');assert.equal(visible.heldItem,'rail-block');
 assert.deepEqual(stored(observer.id),{heldItem:''});
 now+=1450;
 for(const patch of [{game:grant},{inventory:solo.inventory},{photos:['local']},{npcRole:'staff'},{character:'staff'}]){
  await send(traveler,patch,400);
 }
 assert.deepEqual(stored(traveler.id),{heldItem:'rail-block'});
 const look=dressTraveler('adult-woman',{hat:3,scarf:2,glasses:2,carry:3,coat:7});
 const neighbor=hall.walk.edges[rail.node].map(n=>hall.walk.points[n]).find(p=>traversable(indexes['2F'],[atShop.x,atShop.z],[p[0],p[2]]));
 assert(neighbor);
 await send(traveler,{x:neighbor[0],z:neighbor[2],character:look,heldItem:persisted.heldItem});
 const seen=await send(observer,{character:'child-boy'});
 const dressed=seen.peers.find(p=>p.id===traveler.id);
 assert.equal(dressed.heldItem,'rail-block');assert.equal(dressed.character,look);
 assert.equal(avatarStyle(dressed).hat,'beanie');assert.equal(avatarStyle(dressed).backpack,true);
 now+=1450;
 await send(traveler,{character:look+'x'},400);
 const next=dressTraveler('child-boy',{hat:2,carry:2});
 await send(traveler,{character:next,heldItem:solo.heldItem});
 const changed=(await send(observer,{})).peers.find(p=>p.id===traveler.id);
 assert.equal(changed.character,next);assert.equal(changed.heldItem,'storyway-set');
 const saved=JSON.stringify(solo);
 now+=20_000;await send(traveler,{},410);
 const returned=await send(null,{character:next,heldItem:cleanGame(saved).heldItem},201);
 assert.notEqual(returned.id,traveler.id);
 assert.deepEqual(stored(returned.id),{heldItem:'storyway-set'});
 assert.deepEqual(cleanGame(saved).stamps,solo.stamps);
 assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM audit').get().n,0);
 assert.deepEqual({...sqlite.prepare('SELECT * FROM workbench').get()},{id:immutable.id,revision:immutable.revision,saved_at:immutable.saved,body:immutable.body,operation_id:immutable.operation});
 assert.equal(sourceHash(),beforeSource);
 console.log('서울역 8개 장소·6개 미션·층과 벽·사진 조건·여권 복원·소품 및 아바타 공유·업무 데이터 보존 검증 완료');
}finally{sqlite.close();}
