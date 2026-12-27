import hall from '../public/data/commons/hall.json' with {type:'json'};
import architecture from '../public/data/commons/architecture.json' with {type:'json'};
import custom from '../public/data/commons/custom.json' with {type:'json'};
import {makeIndexes,groundAt,validPoint,POSES,PALETTE} from '../src/commons-core.js';
import {validTraveler} from '../src/commons-avatar-styles.js';
import {ITEM_IDS,gameRoomVersion} from '../src/commons-game-core.js';

const indexes=makeIndexes(hall,architecture,custom),version=gameRoomVersion(hall,architecture,custom);
const LOUNGE='@lounge', NEARBY_PLAYERS=5, MAX_PLAYERS=100, IDLE=20_000, SYNC_INTERVAL=1200;
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
const random=n=>Array.from(crypto.getRandomValues(new Uint8Array(n)),v=>v.toString(16).padStart(2,'0')).join('');
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),v=>v.toString(16).padStart(2,'0')).join('');
const playerId=s=>typeof s==='string'&&/^[a-f0-9]{24}$/.test(s);
async function body(request){
 if(request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw Object.assign(Error('JSON 요청만 허용합니다.'),{status:415});
 if(+(request.headers.get('Content-Length')||0)>2048)throw Object.assign(Error('요청이 너무 큽니다.'),{status:413});
 if(!request.body)throw Object.assign(Error('요청 형식을 확인하세요.'),{status:400});
 let bytes=0,text='';const decoder=new TextDecoder();for await(const chunk of request.body||[]){bytes+=chunk.byteLength;if(bytes>2048)throw Object.assign(Error('요청이 너무 큽니다.'),{status:413});text+=decoder.decode(chunk,{stream:true});}text+=decoder.decode();
 try{const v=JSON.parse(text);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{throw Object.assign(Error('요청 형식을 확인하세요.'),{status:400});}
}
// Only the public station shares display state. The passport, photos, and
// mission actions stay in the tab. Never read or update a legacy membership.
const loungeFields=['action','version','character','color','floor','x','z','yaw','pose','heldItem'];
async function loungeSnapshot(db,now,id,{floor,x,z}){
 // The count spans both public floors. Return only this player and a small
 // neighborhood, preferring visible travelers over people at the same spawn.
 const rows=await db.prepare(`
  WITH nearby AS (
   SELECT id,x,z,yaw,pose,color,floor,character,game_state,last_seen,
          (x-?)*(x-?)+(z-?)*(z-?) AS distance2
   FROM commons_players WHERE room_id=? AND last_seen>? AND floor=?
   ORDER BY (id=?) DESC, (distance2<=?) ASC, distance2, id LIMIT ?
  )
  SELECT id,x,z,yaw,pose,color,floor,character,json_extract(game_state,'$.heldItem') AS heldItem,last_seen AS seenAt,
         (SELECT COUNT(*) FROM commons_players WHERE room_id=? AND last_seen>?) AS total
  FROM nearby
 `).bind(x,x,z,z,LOUNGE,now-IDLE,floor,id,.72**2,NEARBY_PLAYERS+1,LOUNGE,now-IDLE).all();
 return {count:rows.results[0]?.total??0,
  peers:rows.results.map(({total,...peer})=>({...peer,y:groundAt(indexes[peer.floor],peer.x,peer.z)}))};
}
async function lounge(request,db,v,now,gate){
 const join=v.action==='join',leave=v.action==='leave';
 const allowed=leave?['action','id']:join?loungeFields:[...loungeFields,'id'];
 if((!join&&!leave&&v.action!=='sync')||(!join&&!playerId(v.id))||Object.keys(v).some(k=>!allowed.includes(k))){
  return json({error:'접속 정보를 확인하세요.'},400);
 }
 if(!leave){
  if(v.version!==version)return json({error:'공간 자료가 갱신되었습니다.'},409);
  if(!validTraveler(v.character)||!Number.isInteger(v.color)||v.color<0||v.color>=PALETTE.length||
    !['2F','3F'].includes(v.floor)||!Number.isFinite(v.x)||!Number.isFinite(v.z)||!validPoint(indexes[v.floor],v.x,v.z)||
    !Number.isFinite(v.yaw)||Math.abs(v.yaw)>Math.PI*2||!POSES.includes(v.pose)||
    (v.heldItem!==''&&!ITEM_IDS.includes(v.heldItem))){
   return json({error:'여행자의 모습과 위치를 확인하세요.'},400);
  }
 }
 const blocked=gate?.(v.action);
 if(blocked)return blocked;
 const token=join?random(32):request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 const denied=()=>json({error:'여행자 연결 정보를 확인하세요.'},401);
 if(!token)return denied();
 const tokenHash=await hash(token),id=join?random(12):v.id;
 if(leave){
  const removed=await db.prepare('DELETE FROM commons_players WHERE id=? AND room_id=? AND token_hash=?').bind(id,LOUNGE,tokenHash).run();
  return removed.meta.changes?json({left:true}):denied();
 }
 const display=[v.x,v.z,v.yaw,v.pose,v.color,v.floor,v.character,JSON.stringify({heldItem:v.heldItem})];
 if(join){
  // Reclaim idle public snapshots on demand and admit visitors atomically.
  const [,inserted]=await db.batch([
   db.prepare('DELETE FROM commons_players WHERE room_id=? AND last_seen<=?').bind(LOUNGE,now-IDLE),
   db.prepare(`
    INSERT INTO commons_players (id,room_id,token_hash,joined_at,last_seen,seq,x,z,yaw,pose,color,floor,character,game_state)
    SELECT ?,?,?,?,?,0,?,?,?,?,?,?,?,?
    WHERE (SELECT COUNT(*) FROM commons_players WHERE room_id=? AND last_seen>?)<?
   `).bind(id,LOUNGE,tokenHash,now,now,...display,LOUNGE,now-IDLE,MAX_PLAYERS)
  ]);
  if(!inserted.meta.changes)return json({error:'함께 여행할 수 있는 인원이 가득 찼습니다.'},429);
 }else{
  // A normal heartbeat needs only a guarded write and a small snapshot.
  // Read timing details only on a rejected update, never return them to peers.
  const updated=await db.prepare(`
   UPDATE commons_players SET x=?,z=?,yaw=?,pose=?,color=?,floor=?,character=?,game_state=?,last_seen=?
   WHERE id=? AND room_id=? AND token_hash=? AND last_seen>? AND last_seen<=?
  `).bind(...display,now,id,LOUNGE,tokenHash,now-IDLE,now-SYNC_INTERVAL).run();
  if(!updated.meta.changes){
   const current=await db.prepare('SELECT last_seen FROM commons_players WHERE id=? AND room_id=? AND token_hash=?').bind(id,LOUNGE,tokenHash).first();
   if(!current)return denied();
   if(current.last_seen<=now-IDLE)return json({error:'공용 공간에 다시 연결하세요.'},410);
   return json({error:'잠시 후 다시 연결하세요.',retryAfterMs:Math.max(1,current.last_seen+SYNC_INTERVAL-now)},429);
  }
 }
 return json({id,...(join?{token}:{}),version,...await loungeSnapshot(db,now,id,v)},join?201:200);
}
export async function commonsApi(request,env,now,gate){
 const {pathname,origin}=new URL(request.url);
 if(!pathname.startsWith('/api/commons/'))return null;
 if(pathname!=='/api/commons/lounge')return json({error:'지원하지 않는 요청입니다.'},404);
 if(env.COMMONS_DISABLED==='true'||env.COMMONS_LOUNGE_DISABLED==='true'){
  return json({error:'멀티플레이를 잠시 쉬고 있습니다.',disabled:true},503);
 }
 if(request.method!=='POST')return json({error:'POST 요청만 허용합니다.'},405);
 if(request.headers.get('Origin')!==origin)return json({error:'같은 사이트에서만 접속할 수 있습니다.'},403);
 if(!env.DB)return json({error:'연결을 준비하고 있습니다.'},503);
 let v;
 try{v=await body(request);}
 catch(e){return json({error:e.status?e.message:'요청 형식을 확인하세요.'},e.status||400);}
 try{return await lounge(request,env.DB,v,now??Date.now(),gate);}
 catch{return json({error:'멀티플레이 연결이 지연되고 있습니다.'},503);}
}
