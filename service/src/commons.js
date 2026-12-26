import {storywayLink} from './commons-storyway.js';
import './commons.css';
import './commons-navigation.css';
import './commons-wardrobe.css';
import './commons-welcome.css';
import './commons-passport.css';
import {PALETTE,SPAWN,makeIndexes,validPoint,groundAt,slide,traversable,nearestCell,shortAngle,directedConnections,relocationNode,sampleTravel,travelDuration} from './commons-core.js';
import {createCommonsWorld} from './commons-world.js';
import {createLounge} from './commons-lounge.js';
import {createPresence} from './commons-presence.js';
import {gamePlaces,gameRoomVersion} from './commons-game-core.js';
import {createAdventureUI,rememberedCharacter} from './commons-adventure.js';
import {makeGuidePeople} from './commons-guide-people.js';
import {createWalkSpeed,makeWalkControls} from './commons-walk-speed.js';
import {createWalkNavigation,createDestinationPreference,destinationModeLabel} from './commons-navigation.js';
import {orbitPerson,viewPersonFront,movementFromCamera} from './commons-camera-controls.js';
import {boardNotice} from '../app/seoul-departure-board.js';
import {PLATFORM111_MEDIA} from '../app/platform111-slides.js';
const $=id=>document.getElementById(id),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),floorLabel=f=>f==='2F'?'2층':f==='3F'?'3층':f;
$('platform111-credit').innerHTML=PLATFORM111_MEDIA.creditHtml;
const self={id:'self',self:true,floor:'2F',x:SPAWN[0],y:0,z:SPAWN[1],yaw:1.78,cameraYaw:1.78,pitch:-.31,color:0,character:rememberedCharacter(),heldItem:'',pose:'idle',jump:0,moving:false,travel:null};
let lounge,hall,architecture,custom,indexes,world,presence,navigation,adventure,gameSpots=[],guides=[],places=[],entered=false,overview=true,npcsOn=true,selected=null,selectedPosition=null,nearConnection=null,connections=[],moveBusy=false,connectionPending=false,cameraFollow=true,frontView=false,moveRequest=0,listFloor='all',jumpAt=-10,poseUntil=0,toastTimer,room=null,raf=0;
const keys=new Set(),stick={x:0,y:0,pointer:null},look={pointer:null,x:0,y:0,startX:0,startY:0},remote=new Map(),labels=new Map();
const invitation=new URLSearchParams(location.search).get('room'),invite=/^[a-f0-9]{24}$/.test(invitation||'')?invitation:null;
const destinationPreference=createDestinationPreference();
const walkSpeed=createWalkSpeed(),walkControls=makeWalkControls(walkSpeed);
walkControls.mount($('passport-speed'));
const elapsed=(travel,now)=>travel?(travel.elapsedMs||0)+Math.max(0,now-(travel.receivedAt??now)):0;
const travelling=()=>!!self.travel&&elapsed(self.travel,performance.now())<self.travel.durationMs;
const blocked=()=>!entered||overview||moveBusy||travelling()||!!document.querySelector('dialog[open]')||!$('travel-tools').hidden||document.hidden;
function toast(message){$('toast').textContent=message;$('toast').classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('on'),4500);}
function clearInput(){keys.clear();stick.x=stick.y=0;stick.pointer=null;$('stick').style.transform='';look.pointer=null;}
const travelTools = $('travel-tools');
const toolsToggle = $('tools-toggle');

function setTravelToolsOpen(open, returnFocus = false) {
 if(open&&world)syncGraphics();
 travelTools.hidden = !open;
 toolsToggle.setAttribute('aria-expanded', String(open));
 toolsToggle.setAttribute('aria-label', open ? '여행 도구 닫기' : '여행 도구 열기');
 if (open) {
  clearInput();
  $('pose-menu').hidden = true;
  $('pose-open').setAttribute('aria-expanded', 'false');
 }
 if (returnFocus) toolsToggle.focus({preventScroll: true});
}

toolsToggle.addEventListener('click', () => setTravelToolsOpen(travelTools.hidden));
travelTools.addEventListener('click', event => {
 if (!event.target.closest('button')) return;
 setTravelToolsOpen(false, true);
}, true);
document.addEventListener('pointerdown', event => {
 if (!travelTools.hidden && !event.target.closest('.toolbar')) setTravelToolsOpen(false);
});
document.addEventListener('keydown', event => {
 if (event.key !== 'Escape' || travelTools.hidden) return;
 event.preventDefault();
 event.stopPropagation();
 setTravelToolsOpen(false, true);
}, true);
document.addEventListener('focusin', event => {
 if (!travelTools.hidden && !event.target.closest('.toolbar')) setTravelToolsOpen(false);
});

let scenery=false,returnTip;
function setScenery(on){
 if(!entered||!world)return;
 scenery=on;world.setScenery(on);
 $('commons').classList.toggle('scenery',on);
 $('scenery-toggle').setAttribute('aria-pressed',String(on));
 const tip=$('scenery-tip');
 clearTimeout(returnTip);tip.hidden=!on;
 if(on){
  setTravelToolsOpen(false);
  $('scene').focus({preventScroll:true});
  returnTip=setTimeout(()=>tip.hidden=true,2300);
 }
}
$('scenery-toggle').onclick=()=>setScenery(!scenery);
document.addEventListener('keydown',e=>{
 if(!entered||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
 if(scenery&&e.code==='Escape'){e.preventDefault();setScenery(false);return}
 if(e.code==='KeyH'&&!document.querySelector('dialog[open]')){
  e.preventDefault();setScenery(!scenery);
 }
});
document.addEventListener('toggle',e=>{
 if(scenery&&e.target.matches?.('dialog[open]'))setScenery(false);
},true);
function markOrbit(){cameraFollow=false;frontView=false;const front=$('front-view');if(front){front.setAttribute('aria-pressed','false');front.innerHTML='☺ <span>내 정면 보기</span>';}}
function updateFloorControls(){
 for(const b of document.querySelectorAll('[data-floor]')){b.setAttribute('aria-pressed',String(b.dataset.floor===self.floor));b.disabled=moveBusy||travelling()||!world;}
 const graphics=world?.graphics;
 if(graphics)$('world-label').textContent=floorLabel(self.floor)+' · '+graphics.periodLabel+' · '+gradeNames[graphics.grade];
}
function view(on){overview=on;document.body.dataset.overview=String(on);world?.setOverview(on);$('view-toggle').innerHTML=on?'♙ <span>산책 시점</span>':'▧ <span>공간 조망</span>';clearInput();}
function start(){if(!world||!adventure)return;entered=true;document.body.dataset.entered='true';view(false);$('scene').focus({preventScroll:true});}
function pose(name){if(blocked())return;self.pose=name;poseUntil=performance.now()+(name==='sit'?86400_000:2400);world.invalidate();$('pose-menu').hidden=true;$('pose-open').setAttribute('aria-expanded','false');}
function jump(){if(blocked()||performance.now()-jumpAt<700)return;jumpAt=performance.now();self.pose='idle';}
function publicStatus(phase,count){
 const enabled=phase!=='off';
 const pending={joining:'연결 중…',waiting:'입장 대기',reconnecting:'재연결 중'}[phase];
 $('lounge-switch').textContent=enabled?'혼자 여행으로 전환':'함께 여행하기';
 $('lounge-info').textContent=phase==='waiting'?'지금은 만원이에요. 여행을 계속하면 빈자리가 날 때 자동으로 연결해요.':
   phase==='reconnecting'?'여행을 계속하세요. 연결이 돌아오면 다른 여행자가 다시 보여요.':
   phase==='joined'?'지금 공용 서울역에 나를 포함해 '+count+'명이 있어요. 같은 층에서 가까운 여행자 다섯 명까지 보여요.':
   '시간 제한 없이 다른 여행자를 만나요. 서로의 캐릭터와 역 안의 위치가 보여요.';
 if(!room){
   $('connection').textContent=enabled?(pending?'여행 중':'함께 여행 중'):'혼자 둘러보기';
   $('open-room').textContent=enabled?(pending||(count===1?'접속 1명':'함께 '+count+'명')):(entered?'여행 모드':'친구 초대');
 }
 if(!enabled||pending)remote.clear();
 world?.invalidate();
}
function roomState(state){
 if(state.connected)lounge?.leave();
 $('lounge-panel').hidden=!!state.connected||!entered;
 adventure?.setConnected(!!state.connected);
 room=state.room||null;$('connection').textContent=state.connected?(state.moving?'이동 위치 확인 중':state.failed?'연결 지연 · 이동 대기':`함께 ${state.count}명`):'혼자 둘러보기';$('open-room').textContent=state.connected?'초대·공유방':(entered?'여행 모드':'친구 초대');$('join-room').hidden=state.connected;$('joined-controls').hidden=!state.connected;
 if(state.connected){$('invite-link').value=location.origin+location.pathname+'?room='+state.room;$('invite-note').textContent='방 종료 '+new Date(state.expiresAt).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'})+' · 이 링크를 공유하면 같은 방으로 입장합니다.';}
 else{$('invite-note').textContent=invite?'초대받은 서울역 공유방으로 입장합니다.':'새 공유방을 만들고 초대 링크를 나눌 수 있어요.';remote.clear();}
 world?.invalidate();
}
function openRoom(){clearInput();$('lounge-panel').hidden=!!room||!entered;$('room-error').textContent='';$('join-room').textContent=invite?'초대받은 방에 입장':'공유방 만들기';$('room-dialog').showModal();}
function onReconcile(position,floor,travel){
 if(navigation?.active&&!connectionPending)navigation.cancel('reconciled');
 const fromFloor=self.floor;self.floor=floor;self.x=position[0];self.z=position[1];self.y=groundAt(indexes[floor],self.x,self.z);self.jump=0;self.pose='idle';self.moving=false;jumpAt=-10;
 self.travel=travel?{...travel,receivedAt:performance.now(),fromFloor,toFloor:floor}:null;
 clearInput();world.setFloor(floor);world.invalidate();updateFloorControls();
}
async function moveNode(id,{enterWalkView=true,mode=destinationPreference.mode,message,face,faceSize,label,missionId}={}){
 if(moveBusy||travelling())return false;const target=relocationNode(hall,indexes,id);if(!target){toast('이 지점은 구조물과 겹쳐 이동할 수 없어요. 다른 보행 지점을 선택해 주세요.');return false;}
 const request=++moveRequest;
 clearInput();
 if(mode==='route'){
  navigation.cancel('route-preview');
  const route=world.routeTo(self.floor,self.x,self.z,{floor:target.floor,access:target.point});
  if(!route){toast('현재 위치에서 이어진 경로가 없어요. 다른 목적지를 선택해 주세요.');return false;}
  if(enterWalkView)start();
  toast(route.distance<.01?'이미 선택한 보행 지점에 있어요.':route.connections.length?'경로를 표시했어요. 층간 연결 앞에서 이동 버튼을 누르세요.':'현재 위치에서 목적지까지 경로를 표시했어요.');
  return false;
 }
 let reached;
 if(mode==='teleport'){
  moveBusy=true;
  updateFloorControls();
  world.clearRoute();
  try{reached=await navigation.teleport(target.id,move=>presence.moveTo(move));}
  catch(error){toast(error.message||'등록된 보행 지점으로 이동하지 못했어요.');return false;}
  finally{moveBusy=false;updateFloorControls();}
  if(reached&&enterWalkView)start();
 }else{
  if(enterWalkView)start();
  reached=await navigation.start({...target,missionId,label:label||'선택한 장소'});
 }
 if(request!==moveRequest)return false;
 if(!reached){if(!navigation.active)toast('걷기를 멈췄어요. 이어진 길을 확인하고 다시 출발할 수 있어요.');return false;}
 if(Array.isArray(face)&&Number.isFinite(face[0])&&Number.isFinite(face[2])&&Math.hypot(face[0]-self.x,face[2]-self.z)>.01){self.yaw=Math.atan2(face[0]-self.x,-(face[2]-self.z));self.pitch=0;if(cameraFollow||mode==='teleport'&&frontView)viewPersonFront(self,frontView);world.frameFacility(faceSize);world.invalidate();}if(message)toast(message);return true;
}
function refreshDestinationControls(){
 $('passport-pace').hidden=destinationPreference.mode!=='walk';
 for(const control of document.querySelectorAll('[data-destination-mode]'))control.value=destinationPreference.mode;
 const button=$('facility-move');
 if(!button.disabled)button.textContent=destinationModeLabel(destinationPreference.mode);
 $('confirm-position').textContent=destinationModeLabel(destinationPreference.mode);
 adventure?.refreshDestinationMode();
}
function requestPosition(id){
 if(!overview||moveBusy||travelling())return;const target=relocationNode(hall,indexes,id);if(!target){toast('구조물과 겹치지 않는 보행 지점을 선택해 주세요.');return;}
 selectedPosition=id;clearInput();$('position-label').textContent=floorLabel(target.floor)+' · 선택한 보행 지점';$('position-dialog').showModal();$('confirm-position').focus();
}
function nodeForFacility(f){
 const floor=f.floor||'2F',ix=indexes[floor];if(!ix)return null;
 if(Number.isInteger(f.accessNode)&&hall.walk.floors[f.accessNode]===floor){const n=relocationNode(hall,indexes,hall.walk.pointIds[f.accessNode]);if(n)return n;}
 const p=f.access||f.point;if(!p)return null;const node=nearestCell(ix,p[0],p[2]);if(node<0||Math.hypot(hall.walk.points[node][0]-p[0],hall.walk.points[node][2]-p[2])>8)return null;
 return relocationNode(hall,indexes,hall.walk.pointIds[node]);
}
function collectPlaces(){
 const map=new Map(hall.facilities.map(f=>[f.id,{...f}]));
 for(const asset of custom.assets||[]){const old=map.get(asset.facilityId);if(old){old.assetId=asset.id;if(!old.access&&asset.access){old.access=asset.access;old.accessNode=asset.accessNode;}continue;}
  if(!indexes[asset.floor])continue;const id='asset:'+asset.id;map.set(id,{id,assetId:asset.id,name:asset.name,floor:asset.floor,category:'등록 구조물',point:asset.position,access:asset.access,accessNode:asset.accessNode,reference:asset.reference,notes:asset.notes||'현재화 작업으로 등록된 시설입니다.',products:[]});
 }
 places=[...map.values()];
}
function showFacility(id){
 if(id.startsWith('asset:')){const asset=custom.assets?.find(a=>a.id===id.slice(6));if(asset?.facilityId&&places.some(f=>f.id===asset.facilityId))id=asset.facilityId;}
 const f=places.find(f=>f.id===id);if(!f){toast('이 시설의 안내 정보는 아직 등록되지 않았어요.');return;}
 selected=f;clearInput();$('facility-panel').hidden=true;$('facility-info').hidden=false;$('facility-floor').textContent='SEOUL STATION · '+floorLabel(f.floor);$('facility-name').textContent=f.name;$('facility-notes').textContent=f.notes||'기준본에 등록된 시설입니다.';
 const photo=hall.facades.find(p=>p.facilityId===f.id)||(custom.photos||[]).find(p=>p.facilityId===f.id||p.assetId===f.assetId);$('facility-photo').hidden=!photo;if(photo)$('facility-photo').src=photo.detailImage?.url||photo.sourceImage;
 $('facility-facts').replaceChildren();for(const [term,value]of [['층',floorLabel(f.floor)],['분류',f.category],['영업시간',f.hours],['시설 ID',f.id.startsWith('asset:')?null:f.id]]){if(!value)continue;const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=term;dd.textContent=value;$('facility-facts').append(dt,dd);}
 $('facility-products').replaceChildren();if(f.products?.length){const ul=document.createElement('ul');for(const p of f.products){const li=document.createElement('li');li.textContent=p.name+(p.price_text?' · '+p.price_text:p.price?' · '+Number(p.price).toLocaleString('ko-KR')+'원':'');ul.append(li);}$('facility-products').append(ul);}
 const offer=gameSpots.find(p=>p.facilityId===f.id&&p.kind==='claim');
 if(offer)$('facility-products').append(storywayLink(offer.item));
 const target=nodeForFacility(f);$('facility-move').disabled=!target;$('facility-move').textContent=target?destinationModeLabel(destinationPreference.mode):'이동할 보행 지점이 등록되지 않았어요';
 const focus=f.reference?.focus;$('facility-precise').hidden=!f.reference;if(f.reference){const params=new URLSearchParams({site:'S202103',floor:f.floor,catalogFocus:'1',lon:f.reference.lon,lat:f.reference.lat,height:f.reference.height,...(f.alias?{imageId:f.alias}:{}),label:f.name,...Object.fromEntries(Object.entries(focus||{}).filter(([,v])=>['string','number'].includes(typeof v)))});$('facility-precise').href='/app/?'+params;}
}
function renderFacilityList(){
 $('facility-list').replaceChildren();for(const f of places.filter(f=>listFloor==='all'||f.floor===listFloor).sort((a,b)=>a.floor.localeCompare(b.floor)||a.name.localeCompare(b.name,'ko'))){const b=document.createElement('button');b.className='place-row';const span=document.createElement('span'),small=document.createElement('small'),arrow=document.createElement('span');span.textContent=f.name;small.textContent=floorLabel(f.floor)+' · '+(f.category||'등록 시설');span.append(small);arrow.textContent='↗';b.append(span,arrow);b.addEventListener('click',()=>showFacility(f.id));$('facility-list').append(b);}
}
function closestConnection(){
 if(blocked())return null;let best=null,distance=1.8;
 for(const c of connections){if(c.from.floor!==self.floor)continue;const p=c.from.point,d=Math.hypot(self.x-p[0],self.z-p[2]);if(d<=distance&&traversable(indexes[self.floor],[self.x,self.z],[p[0],p[2]])&&validPoint(indexes[c.to.floor],c.to.point[0],c.to.point[2])){best=c;distance=d;}}
 return best;
}
async function travelConnection(c,fast){
 if(!c||moveBusy||travelling())return false;clearInput();moveBusy=true;connectionPending=true;updateFloorControls();
 try{const travel={id:c.id,path:c.actualpath,elapsedMs:0,durationMs:travelDuration(c.actualpath)/(fast?.rate??1)};await presence.moveTo({floor:c.to.floor,point:c.to.point,move:{kind:'connection',id:c.id},travel,fast});toast(floorLabel(c.to.floor)+'으로 계단·연결 통로를 따라 이동합니다.');return true;}
 catch(e){toast(e.message||'층간 연결 위치를 다시 확인해 주세요.');return false;}
 finally{moveBusy=false;connectionPending=false;updateFloorControls();}
}
async function rideConnection(){const c=closestConnection();if(!c)return;navigation.cancel('manual-connection');await travelConnection(c);}
function connectionUI(now){
 const ride=closestConnection();if(ride?.id!==nearConnection?.id||ride?.to.floor!==nearConnection?.to.floor){nearConnection=ride;if(ride){$('ride-name').textContent=ride.type==='stairs'?'계단':ride.type==='elevator'?'엘리베이터':'에스컬레이터';$('ride-floor').textContent='등록 연결 · '+floorLabel(ride.from.floor)+' → '+floorLabel(ride.to.floor);}}
 $('connection-prompt').hidden=!ride||!!navigation?.target?.missionId;const travel=travelling();$('travel-status').hidden=!travel&&!moveBusy;if(travel)$('travel-status').textContent=floorLabel(self.floor)+'으로 이동 중 · '+Math.max(1,Math.ceil((self.travel.durationMs-elapsed(self.travel,now))/1000))+'초';else if(moveBusy)$('travel-status').textContent='이동 위치를 확인하고 있어요…';
 if($('walking-prompt'))$('walking-prompt').hidden=!navigation?.active||travel||moveBusy;
}
function renderLabels(people){
 const positions=world.labels(people),byId=new Map(people.map(p=>[p.id,p])),visible=new Set();for(const p of positions){if(p.self)continue;visible.add(p.id);let el=labels.get(p.id);if(!el){const person=byId.get(p.id);el=document.createElement('span');el.className='name-label'+(p.npc?' npc':'')+(person?.npcRole==='staff'?' staff':'');el.textContent=person?.npcRole==='staff'?'✦ 서울역 역무원':p.npc?'모의 산책자':'여행자 '+p.id.slice(-4).toUpperCase();$('name-labels').append(el);labels.set(p.id,el);}el.hidden=!p.visible;el.style.left=p.x+'px';el.style.top=p.y+'px';}
 for(const [id,el]of labels)if(!visible.has(id)){el.remove();labels.delete(id);}
}
function initNpc(){
 guides=makeGuidePeople(hall,indexes,gameSpots);

}
function visualPerson(person,now){
 if(!person.travel)return person;const sampled=sampleTravel(person.travel,elapsed(person.travel,now));return sampled?{...person,...sampled,moving:true,jump:0,inTransit:true}:person;
}
let previous=0,stepTime=0;
function frame(now){
 raf=requestAnimationFrame(frame);if(document.hidden){previous=now;return;}const dt=Math.min(.05,Math.max(0,(now-previous)/1000));previous=now;const time=now/1000;
 if(self.travel&&elapsed(self.travel,now)>=self.travel.durationMs){const last=sampleTravel(self.travel,self.travel.durationMs);if(last)self.yaw=last.yaw;self.travel=null;world.invalidate();updateFloorControls();}
 let dx=0,dz=0;if(!blocked()&&presence.canMove()){
  const forward=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-stick.y,side=(keys.has('KeyD')?1:0)-(keys.has('KeyA')?1:0)+stick.x;
  if(keys.has('ArrowLeft')||keys.has('ArrowRight'))markOrbit();if(keys.has('ArrowLeft'))orbitPerson(self,-dt*1.8);if(keys.has('ArrowRight'))orbitPerson(self,dt*1.8);
  const speed=keys.has('ShiftLeft')||keys.has('ShiftRight')?3.4:2.6;
  if(!navigation.active)[dx,dz]=movementFromCamera(self,forward,side,dt*speed);
 }
 const rate=navigation.target?.missionId?walkSpeed.rate:1;
 const oldX=self.x,oldZ=self.z;navigation.tick(dt,{paused:!entered||moveBusy||!!document.querySelector('dialog[open]'),canMove:presence.canMove(),inTransit:travelling()});const ix=indexes[self.floor],[x,z]=dx||dz?slide(ix,self.x,self.z,dx,dz):[self.x,self.z];self.moving=Math.hypot(x-oldX,z-oldZ)>.0001;self.x=x;self.z=z;self.y=groundAt(ix,x,z);if((dx||dz)&&self.moving)self.yaw=Math.atan2(x-oldX,-(z-oldZ));self.yaw=Math.atan2(Math.sin(self.yaw),Math.cos(self.yaw));if(navigation.active&&cameraFollow)self.cameraYaw+=shortAngle(self.cameraYaw,self.yaw)*Math.min(1,dt*4*Math.sqrt(rate));
 if(self.moving||now>poseUntil)self.pose='idle';const age=(now-jumpAt)/1000;self.jump=!travelling()&&age>=0&&age<.65?Math.sin(age/.65*Math.PI)*.55:0;
 if(self.moving||self.travel)stepTime+=dt*rate;
 self.stepTime=stepTime;
 if(!self.travel)presence.record(self.x,self.z,self.floor);presence.update(now);lounge.update(now);
 const people=[visualPerson(self,now)],alive=new Set();for(const p of lounge.active?lounge.peers():presence.peers(now)){
  if(p.publicGuest){
   if(p.floor!==self.floor)continue;
   // Interpolate ordinary walking without pulling an avatar across a wall.
   // A floor change or a long discontinuity starts a fresh observation.
   let r=remote.get(p.id);
   if(!r||r.floor!==p.floor){
    r={...p,moving:false};remote.set(p.id,r);
   }
   alive.add(p.id);
   if(r.receivedAt!==p.receivedAt){
    const distance=Math.hypot(p.x-r.x,p.z-r.z);
    const duration=distance<.02||distance>17||!traversable(indexes[p.floor],[r.x,r.z],[p.x,p.z])
     ?0:Math.min(1450,Math.max(220,distance*365));
    const origin={x:r.x,z:r.z,yaw:r.yaw};
    Object.assign(r,p,{origin,duration});
   }
   const u=r.duration?clamp((now-r.receivedAt)/r.duration,0,1):1;
   if(r.origin){
    r.x=r.origin.x+(p.x-r.origin.x)*u;r.z=r.origin.z+(p.z-r.origin.z)*u;
    r.yaw=r.origin.yaw+shortAngle(r.origin.yaw,p.yaw)*Math.min(1,u*3);
    r.y=groundAt(indexes[p.floor],r.x,r.z);
   }
   r.moving=u<1;r.pose=r.moving?'idle':p.pose;
   r.jump=p.pose==='jump'?.4*Math.sin(Math.PI*clamp((now-p.receivedAt)/650,0,1)):0;
   if(Math.hypot(r.x-self.x,r.z-self.z)>.72&&!guides.some(g=>g.floor===r.floor&&Math.hypot(r.x-g.x,r.z-g.z)<.56))people.push(r);
   continue;
  }
  alive.add(p.id);let r=remote.get(p.id);if(!r||r.floor!==p.floor){r={...p,y:p.y??groundAt(indexes[p.floor],p.x,p.z)};remote.set(p.id,r);}const gap=Math.hypot(r.x-p.x,r.z-p.z);r.x+=(p.x-r.x)*Math.min(1,dt*6);r.z+=(p.z-r.z)*Math.min(1,dt*6);r.y=p.y??groundAt(indexes[p.floor],p.x,p.z);r.yaw+=shortAngle(r.yaw,p.yaw)*Math.min(1,dt*7);r.color=p.color;r.character=p.character;r.heldItem=p.heldItem||'';r.pose=p.pose;r.moving=gap>.05;r.jump=p.pose==='jump'?.28:0;r.travel=p.travel?{...p.travel,receivedAt:p.receivedAt,fromFloor:Object.keys(hall.floors).sort((a,b)=>Math.abs(hall.floors[a].height-p.travel.path[0][1])-Math.abs(hall.floors[b].height-p.travel.path[0][1]))[0],toFloor:p.floor}:null;const peer=visualPerson(r,now);
  if(Math.hypot(peer.x-people[0].x,peer.z-people[0].z)>.72||Math.abs(peer.y-people[0].y)>1.8)people.push(peer);
 }for(const id of remote.keys())if(!alive.has(id))remote.delete(id);
 people.push(...guides.filter(p=>p.floor===self.floor));
 const greeting=adventure?.stageGreeting(people,time);
 const active=!!greeting||self.moving||self.jump>0||self.pose==='wave'||!!self.travel||people.some(p=>!p.self&&(p.moving||p.pose==='wave'||p.pose==='jump'||p.travel));
 try{world.tick({self:people[0],people,time,dt,active,opening:!entered});
  if(!entered)return;
  renderLabels(people);connectionUI(now);adventure.update({available:!blocked()&&!navigation.active&&presence.canMove(),people,time});}catch(e){cancelAnimationFrame(raf);lounge?.leave();presence.leave();$('loading').hidden=false;$('loading-note').textContent='3D 화면을 계속 그리지 못했어요. 다시 불러와 주세요.';$('retry').hidden=false;console.error('서울역 렌더링 실패',e);}
}
function inputs(){
 const isTyping=e=>e.target?.closest?.('input,textarea,select,[contenteditable=true]');
 window.addEventListener('keydown',e=>{if(isTyping(e)||blocked()||(['Enter','Space'].includes(e.code)&&e.target?.closest?.('button,a,[role=button]')))return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','Digit1','Digit2','Digit3','Digit4','Enter','KeyV'].includes(e.code))e.preventDefault();if(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown'].includes(e.code)&&navigation.active){moveRequest++;navigation.cancel('manual');}keys.add(e.code);if(!e.repeat){if(e.code==='KeyV')$('front-view').click();if(e.code==='Space')jump();if(e.code==='Enter')rideConnection();if(e.code==='Digit1')pose('wave');if(e.code==='Digit2')pose('bow');if(e.code==='Digit3')pose('cheer');if(e.code==='Digit4')pose('sit');}});
 window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',clearInput);document.addEventListener('visibilitychange',clearInput);
 const canvas=world.canvas;
 canvas.addEventListener('pointerdown',e=>{if(scenery&&(moveBusy||travelling())){setScenery(false);return}if(!entered||moveBusy||travelling()||document.querySelector('dialog[open]')||look.pointer!==null||e.button!==0)return;look.pointer=e.pointerId;look.x=look.startX=e.clientX;look.y=look.startY=e.clientY;canvas.setPointerCapture(e.pointerId);canvas.focus?.();});
 canvas.addEventListener('pointermove',e=>{if(look.pointer!==e.pointerId)return;if(!overview){markOrbit();orbitPerson(self,(e.clientX-look.x)*.006);self.pitch=clamp(self.pitch+(e.clientY-look.y)*.003,-.6,.9);world.invalidate();}look.x=e.clientX;look.y=e.clientY;});
 const up=e=>{if(look.pointer!==e.pointerId)return;if(Math.hypot(e.clientX-look.startX,e.clientY-look.startY)<7){if(scenery)setScenery(false);else world.pick(e.clientX,e.clientY);}look.pointer=null;};canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',()=>look.pointer=null);
 canvas.addEventListener('wheel',e=>{if(!entered||moveBusy||travelling())return;e.preventDefault();world.setDistance(e.deltaY*.004);},{passive:false});
 const pad=$('move-pad'),moveStick=e=>{if(stick.pointer!==e.pointerId)return;const r=pad.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,n=Math.max(1,Math.hypot(x,y)/32);stick.x=x/n/32;stick.y=y/n/32;$('stick').style.transform=`translate(${x/n}px,${y/n}px)`;};
 pad.addEventListener('pointerdown',e=>{if(blocked()||stick.pointer!==null)return;moveRequest++;navigation.cancel('manual');e.preventDefault();stick.pointer=e.pointerId;pad.setPointerCapture(e.pointerId);moveStick(e);});pad.addEventListener('pointermove',moveStick);const release=e=>{if(e.pointerId===stick.pointer){stick.pointer=null;stick.x=stick.y=0;$('stick').style.transform='';}};pad.addEventListener('pointerup',release);pad.addEventListener('pointercancel',release);
}
function initNavigation(){
 const prompt=document.createElement('aside');prompt.id='walking-prompt';prompt.className='walking-prompt';prompt.hidden=true;prompt.setAttribute('aria-label','목적지까지 걷기');const caption=document.createElement('span'),stop=document.createElement('button');stop.type='button';stop.textContent='걷기 멈추기';const speed=document.createElement('div');
 speed.id='walking-speed';speed.className='walk-speed';speed.setAttribute('role','group');speed.setAttribute('aria-label','이동 중 걷기 속도');
 walkControls.mount(speed);
 prompt.append(caption,speed,stop);$('commons').append(prompt);stop.onclick=()=>{moveRequest++;navigation.cancel('manual');toast('걷기를 멈췄어요. 직접 움직이거나 다른 목적지를 고를 수 있어요.');};
 const front=document.createElement('button');front.id='front-view';front.type='button';front.title='V 키 또는 이 버튼으로 내 캐릭터의 정면을 봅니다. 화면 드래그는 시점만 회전합니다.';front.setAttribute('aria-label','내 캐릭터 정면 보기');front.setAttribute('aria-pressed','false');front.innerHTML='☺ <span>내 정면 보기</span>';$('view-toggle').before(front);front.onclick=()=>{if(moveBusy||travelling())return;setFirst(false);view(false);frontView=!frontView;cameraFollow=!frontView;viewPersonFront(self,frontView);front.setAttribute('aria-pressed',String(frontView));front.innerHTML=frontView?'↶ <span>뒤에서 보기</span>':'☺ <span>내 정면 보기</span>';world.invalidate();};
 navigation=createWalkNavigation({
  hall,indexes,getSelf:()=>self,getRate:()=>walkSpeed.rate,
  recordStep:(x,z,floor,fast)=>presence.record(x,z,floor,fast),
  onConnection:travelConnection,onRoute:plan=>world.showRoute(plan),
  onState:state=>{
   prompt.hidden=!state.active;
   speed.hidden=!state.target?.missionId;
   if(state.active){
    if(state.target.missionId){
     clearTimeout(toastTimer);
     $('toast').classList.remove('on');
    }
    caption.textContent=state.target.label+'까지 경로를 따라 걷는 중';
   }
   if(state.arrived)world.clearRoute();
  }
 });
}
async function boot(){
 try{
  const responses=await Promise.all(['/data/commons/hall.json','/data/commons/architecture.json','/data/commons/custom.json'].map(url=>fetch(url,{cache:'no-cache'})));if(responses.some(r=>!r.ok))throw Error('공간 자료를 불러오지 못했어요.');[hall,architecture,custom]=await Promise.all(responses.map(r=>r.json()));if(architecture.hallVersion!==hall.version||custom.hallVersion!==hall.version)throw Error('공간 자료의 버전이 다릅니다. 새로 열어 주세요.');indexes=makeIndexes(hall,architecture,custom);$('revision').textContent=hall.revision;
  const spawn=hall.floors['2F'].spawn;self.x=spawn[0];self.y=spawn[1];self.z=spawn[2];collectPlaces();connections=directedConnections(hall);gameSpots=gamePlaces(hall,custom,indexes);
  world=await createCommonsWorld({host:$('scene'),hall,architecture,custom,indexes,onFacility:showFacility,onPosition:requestPosition,onError:toast,onStats:s=>{syncGraphics();$('stats').textContent=`${s.renders} 렌더/초 · 화면 루프 ${s.fps}Hz\n${s.drawCalls} draw calls · ${s.triangles.toLocaleString()} 삼각형\n텍스처 ${s.textures} · 도형 ${s.geometries}\n${floorLabel(self.floor)} · ${self.moving?'이동':'정지'} · (${self.x.toFixed(1)}, ${self.z.toFixed(1)})m\n정지 중에는 필요할 때만 렌더링`;}});
  world.setFloor(self.floor);world.setOverview(false);syncGraphics();lounge=createLounge({version:gameRoomVersion(hall,architecture,custom),getSelf:()=>self,notify:toast,onStatus:publicStatus});presence=createPresence({version:gameRoomVersion(hall,architecture,custom),getSelf:()=>self,canTraverse:(floor,from,to)=>traversable(indexes[floor],from,to),onState:roomState,onReconcile,onNotice:toast,onGame:game=>adventure?.receive(game)});initNavigation();adventure=createAdventureUI({self,places:gameSpots,indexes,presence,world,clearInput,goTo:p=>moveNode(p.pointId,{missionId:p.id,mode:destinationPreference.mode,face:p.lookAt,faceSize:[4,0,3],label:p.name}),getDestinationMode:()=>destinationPreference.mode,onNotice:toast,productImage:'/assets/commons/guunran-sai-item.png'});initNpc();inputs();renderFacilityList();updateFloorControls();refreshDestinationControls();
  roomState({connected:false});publicStatus('off',0);
  previous=performance.now();
  world.tick({self,people:[self],time:previous/1000,dt:0,active:true,opening:true});
  document.body.dataset.ready='true';
  $('loading').hidden=true;
  for(const id of ['start','solo-start','welcome-dress','open-room'])$(id).disabled=false;
  raf=requestAnimationFrame(frame);if(invite)openRoom();
 }catch(e){$('loading-note').textContent=e.message||'이 기기에서 3D 공간을 준비하지 못했어요.';$('retry').hidden=false;}
}
$('solo-start').addEventListener('click',()=>{start();lounge.leave();publicStatus('off',0);});
$('start').addEventListener('click',()=>{start();if(entered&&!room)lounge.join();});
$('lounge-switch').addEventListener('click',()=>{
 if(!entered||room)return;
 $('room-dialog').close();
 if(lounge.active){lounge.leave();toast('혼자 여행으로 전환했어요.');}
 else{
  if($('toast').textContent==='혼자 여행으로 전환했어요.'){
   clearTimeout(toastTimer);$('toast').classList.remove('on');
  }
  lounge.join();
 }
});
$('retry').addEventListener('click',()=>location.reload());$('open-room').addEventListener('click',openRoom);
$('join-room').addEventListener('click',async()=>{
 const b=$('join-room'),resume=lounge.active;
 b.disabled=true;$('lounge-switch').disabled=true;$('room-error').textContent='';
 try{
  // Free this player's public slot before an invitation uses the same quota.
  if(resume)await Promise.race([lounge.leave(),new Promise(resolve=>setTimeout(resolve,1500))]);
  await presence.join(invite,self.color);
  $('room-dialog').close();start();toast('공유방에 입장했어요. 초대 링크를 나눠 보세요.');
 }catch(e){
  $('room-error').textContent=e.message;
  if(resume&&!room)lounge.join();
 }finally{b.disabled=false;$('lounge-switch').disabled=false;}
});
$('leave-room').addEventListener('click',()=>{presence.leave();$('room-dialog').close();toast('공유방에서 나왔어요. 혼자 산책을 계속할 수 있어요.');});
$('copy-link').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('invite-link').value);toast('초대 링크를 복사했어요.');}catch{$('invite-link').select();toast('링크를 선택했어요. 복사해서 공유해 주세요.');}});
PALETTE.forEach((c,i)=>{const b=document.createElement('button');b.style.background=c;b.setAttribute('aria-label','아바타 색상 '+(i+1));b.setAttribute('aria-pressed',String(i===0));b.addEventListener('click',()=>{if(room){toast('공유방을 나간 뒤 색상을 바꿀 수 있어요.');return;}self.color=i;for(const [j,el]of [...$('colors').children].entries())el.setAttribute('aria-pressed',String(i===j));world?.invalidate();});$('colors').append(b);});
for(const b of document.querySelectorAll('[data-close]'))b.addEventListener('click',()=>$(b.dataset.close).hidden=true);
for(const b of document.querySelectorAll('[data-close-dialog]'))b.addEventListener('click',()=>$(b.dataset.closeDialog).close());
for(const id of ['about-open','help-open'])$(id).addEventListener('click',()=>{clearInput();$('help-dialog').showModal();});
for(const b of document.querySelectorAll('[data-floor]'))b.addEventListener('click',()=>{const f=b.dataset.floor,p=hall.floors[f].spawn,node=nearestCell(indexes[f],p[0],p[2]);if(node>=0)moveNode(hall.walk.pointIds[node],{enterWalkView:!overview,label:floorLabel(f)+' 시작 위치',message:floorLabel(f)+' 시작 위치에 도착했어요.'});});
for(const b of document.querySelectorAll('[data-list-floor]'))b.addEventListener('click',()=>{listFloor=b.dataset.listFloor;for(const button of document.querySelectorAll('[data-list-floor]'))button.setAttribute('aria-pressed',String(button===b));renderFacilityList();});
$('confirm-position').addEventListener('click',async()=>{const b=$('confirm-position');b.disabled=true;const id=selectedPosition;$('position-dialog').close();try{await moveNode(id,{message:'선택한 보행 위치로 이동했어요.'});}finally{b.disabled=false;}});
$('facilities-open').addEventListener('click',()=>{$('facility-info').hidden=true;$('facility-panel').hidden=!$('facility-panel').hidden;clearInput();});
for(const control of document.querySelectorAll('[data-destination-mode]'))control.addEventListener('change',()=>{destinationPreference.set(control.value);refreshDestinationControls();});
$('facility-move').addEventListener('click',async()=>{const facility=selected,target=facility&&nodeForFacility(facility),asset=facility&&custom.assets.find(a=>a.id===facility.assetId),focus=facility?.reference?.focus,size=asset?.size||[focus?.surfaceWidth,0,focus?.surfaceHeight],mode=destinationPreference.mode;if(!target)return;$('facility-info').hidden=true;await moveNode(target.id,{mode,face:asset?.position||facility.point,faceSize:size,label:facility.name,message:facility.name+(mode==='teleport'?' · 순간이동으로 도착했어요.':' · 걸어서 도착했어요.')});});
$('ride-connection').addEventListener('click',rideConnection);
$('view-toggle').addEventListener('click',()=>{if(!moveBusy&&!travelling())view(!overview);});
const gradeNames=['경량','표준','고화질','최고 화질'];
const qualityNotes={
 auto:'움직임이 부드러우면 화질을 높이고, 화면이 끊기면 해상도와 반사를 조절합니다.',
 full:'반사와 그림자를 가장 정밀하게 표시합니다. 고성능 기기에서는 해상도도 높아집니다. 끊김이 있으면 자동을 선택하세요.',
 eco:'바닥 반사와 움직이는 그림자를 줄이고 초당 약 30회까지 화면을 그립니다.'
};
function setFirst(on){
 if(on){frontView=false;$('front-view').setAttribute('aria-pressed','false');$('front-view').innerHTML='☺ <span>내 정면 보기</span>'}
 self.pitch=on?0:-.35;
 world.setGraphics({first:on});
 $('eye-view').setAttribute('aria-pressed',String(on));
 $('eye-label').textContent=on?'캐릭터 시점으로':'1인칭으로 보기';
}
$('eye-view').onclick=()=>{if(!travelling()&&!moveBusy){view(false);setFirst(!world.graphics.first)}};
$('tids-view').onclick=async()=>{
 if(moveBusy||travelling())return;
 const floor=self.floor,up=floor==='3F',portrait=innerWidth<innerHeight,node=nearestCell(indexes[floor],12,up?(portrait?10:12):(portrait?8:14));
 if(node<0)return;
 for(const id of ['facility-info','facility-panel','bag-panel','passport-panel'])$(id).hidden=true;
 const ok=await moveNode(hall.walk.pointIds[node],{mode:'teleport',label:'플랫폼111'});
 if(!ok)return;
 view(false);setFirst(true);cameraFollow=true;
 // Aim between the two endpoint bearings. The panel curves toward us on
 // its left, so the physical midpoint clips a few pixels on narrow phones.
 const left=Math.atan2(21.01-self.x,28.35-self.z);
 const right=Math.atan2(2.24-self.x,31.63-self.z);
 self.cameraYaw=self.yaw=Math.PI-(left+right)/2;
 self.pitch=-Math.atan2(6.79-self.y-1.6,Math.hypot(self.x-11.63,self.z-30.23));
 world.invalidate();
 toast('열차행선안내 · '+boardNotice());
};
function syncGraphics(){
 const v=world.graphics;
 $('station-now').textContent=v.seoulTime+' · '+v.autoLabel;
 $('period-label').textContent=(v.period==='auto'?v.seoulTime+' ':'')+v.periodLabel+' · '+gradeNames[v.grade];
 $('render-state').textContent=gradeNames[v.grade]+' · '+v.width+' × '+v.height;
 $('quality-note').textContent=qualityNotes[v.quality];
 for(const b of document.querySelectorAll('[data-period]'))b.setAttribute('aria-pressed',String(b.dataset.period===v.period));
 for(const b of document.querySelectorAll('[data-quality]'))b.setAttribute('aria-pressed',String(b.dataset.quality===v.quality));
 updateFloorControls();
}
$('light-toggle').onclick=()=>{clearInput();syncGraphics();$('graphics-dialog').showModal()};
for(const b of document.querySelectorAll('[data-period],[data-quality]'))b.onclick=()=>{
 world.setGraphics(b.dataset.period?{period:b.dataset.period}:{quality:b.dataset.quality});
 syncGraphics();$('graphics-dialog').close();
 if(overview)view(false);
};
$('npc-toggle').addEventListener('click',()=>{
 npcsOn=!npcsOn;world.setGraphics({crowd:npcsOn});$('npc-toggle').setAttribute('aria-pressed',String(npcsOn));
 $('npc-toggle').innerHTML='♙ <span>모의 산책자 '+(npcsOn?'켬':'끔')+'</span>';
});
$('stats-toggle').addEventListener('click',()=>{$('stats').hidden=!$('stats').hidden;$('stats-toggle').setAttribute('aria-expanded',String(!$('stats').hidden));});
$('jump').addEventListener('pointerdown',e=>{e.preventDefault();jump();});$('jump').addEventListener('click',jump);$('wave').addEventListener('click',()=>pose('wave'));
$('pose-open').addEventListener('click',()=>{$('pose-menu').hidden=!$('pose-menu').hidden;$('pose-open').setAttribute('aria-expanded',String(!$('pose-menu').hidden));});for(const b of document.querySelectorAll('[data-pose]'))b.addEventListener('click',()=>pose(b.dataset.pose));
window.addEventListener('pagehide',()=>{cancelAnimationFrame(raf);navigation?.cancel('dispose');adventure?.dispose();lounge?.leave();presence?.dispose();world?.dispose();},{once:true});
boot();
