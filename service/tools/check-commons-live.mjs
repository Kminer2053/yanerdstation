// Start npm run preview:commons, then choose 함께 여행하기 at /commons/.
// node tools/check-commons-live.mjs http://127.0.0.1:4210
// The former second argument is accepted for old scripts but never sent.
import assert from 'node:assert/strict';
import hall from '../public/data/commons/hall.json' with {type:'json'};
import architecture from '../public/data/commons/architecture.json' with {type:'json'};
import custom from '../public/data/commons/custom.json' with {type:'json'};
import {SPAWN,makeIndexes,nearestCell} from '../src/commons-core.js';
import {gameRoomVersion} from '../src/commons-game-core.js';
import {dressTraveler} from '../src/commons-avatar-styles.js';

const [origin,legacyId]=process.argv.slice(2);
if(origin!=='http://127.0.0.1:4210'||(legacyId!==undefined&&!/^[a-f0-9]{24}$/.test(legacyId))){
  throw Error('로컬 미리보기 주소 http://127.0.0.1:4210 을 지정하세요.');
}
const indexes=makeIndexes(hall,architecture,custom);
const version=gameRoomVersion(hall,architecture,custom);
const outfit=dressTraveler('adult-man',{coat:3,glasses:2,hat:3});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function location(floor,x,z){
  const point=hall.walk.points[nearestCell(indexes[floor],x,z)];
  assert(point,floor+' 보행 지점을 찾지 못했습니다.');
  return {floor,x:point[0],z:point[2]};
}
const start=location('2F',SPAWN[0]+2,SPAWN[1]);
const landing=hall.floors['3F'].spawn;
const upstairs=location('3F',landing[0],landing[2]);
const finish=location('2F',SPAWN[0]+4,SPAWN[1]+1);

let member;
async function post(action,display={}){
  const response=await fetch(origin+'/api/commons/lounge',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(3000),
    headers:{Origin:origin,'Content-Type':'application/json',...(member?{Authorization:'Bearer '+member.token}:{})},
    body:JSON.stringify({action,...(member?{id:member.id}:{}),...display})
  });
  assert.equal(response.status,action==='join'?201:200,'공용 서울역 '+action+' 실패 ('+response.status+')');
  return response.json();
}
function check(snapshot,display){
  assert(snapshot.id===member.id&&snapshot.version===version,'참가자와 공간 버전을 확인하세요.');
  assert(Number.isInteger(snapshot.count)&&snapshot.count>=2,'미리보기 화면에서 함께 여행하기로 먼저 입장한 후 탭을 열어 두세요.');
  assert(snapshot.peers.length<=Math.min(6,snapshot.count),'주변 여행자 수가 올바르지 않습니다.');
  assert(snapshot.peers.every(p=>p.floor===display.floor&&!('token' in p)&&!('game' in p)),'같은 층의 공개 정보만 받을 수 있습니다.');
  const self=snapshot.peers.find(p=>p.id===member.id);
  assert(self,'표시 목록에서 내 캐릭터를 찾지 못했습니다.');
  for(const field of ['x','z','yaw','pose','character','heldItem','color'])assert.equal(self[field],display[field],field+' 불일치');
}

const display={version,...start,color:1,character:'adult-man',yaw:0,pose:'wave',heldItem:''};
try{
  member=await post('join',display);
  assert(member.id&&member.token,'임시 참가자 접속 정보가 없습니다.');
  check(member,display);
  console.log('공용 서울역에 시험 참가자가 입장했습니다. 현재 '+member.count+'명입니다.');
  // The public station sends display snapshots only. Floor changes happen
  // in the game, and the server receives the resulting position.
  for(let i=1;i<=45;i++){
    await sleep(1250);
    if(i===7)Object.assign(display,{character:outfit,heldItem:'rail-block',pose:'idle'});
    if(i===15)Object.assign(display,upstairs,{yaw:.6,pose:'bow'});
    if(i===23)display.pose='idle';
    if(i===31)Object.assign(display,finish,{yaw:1.2,pose:'wave'});
    if(i===39)Object.assign(display,{pose:'idle',heldItem:''});
    const snapshot=await post('sync',display);
    check(snapshot,display);
    if(i%15===0)console.log('공용 위치 동기화 '+i+'/45회 · '+display.floor+' · 접속 '+snapshot.count+'명');
  }
  console.log('2층과 3층의 위치·의상·소품·인사를 확인했습니다.');
}catch(error){
  console.error('멀티플레이 확인 실패. '+error.message);
  process.exitCode=1;
}finally{
  if(member?.token){
    try{
      assert((await post('leave')).left);
      console.log('시험 참가자가 퇴장했습니다.');
    }catch{
      console.error('퇴장을 확인하지 못했습니다. 전송이 중단된 접속은 자동 만료됩니다.');
      process.exitCode=1;
    }
  }
}
