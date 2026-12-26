import {createGreeting} from './commons-greeting.js';
import {storywayLink} from './commons-storyway.js';
import {createPassport} from './commons-passport.js';
import {emptyGame,cleanGame,applyGameAction,nearGamePlace,ITEMS} from './commons-game-core.js';
import {baseTraveler,validTraveler,DEFAULT_AVATAR_ID} from './commons-avatar-styles.js';
import {createWardrobe} from './commons-wardrobe.js';
import {createPhotoStudio} from './commons-photo-studio.js';
import {createJourneyScope} from './commons-journey-scope.js';
import {destinationModeLabel} from './commons-navigation.js';
const CHARACTERS=[['child-boy','꼬마 소년','가벼운 첫걸음'],['child-girl','꼬마 소녀','발견하는 즐거움'],['adult-man','청년 여행자','오늘은 조금 느리게'],['adult-woman','여성 여행자','설렘을 가방에'],['elder-man','할아버지','여유로운 서울 나들이'],['elder-woman','할머니','함께 남기는 추억']];
const $=id=>document.getElementById(id);
export function rememberedCharacter(storage=globalThis.localStorage){try{const id=storage?.getItem('station-one-character');return validTraveler(id)?id:DEFAULT_AVATAR_ID;}catch{return DEFAULT_AVATAR_ID;}}
const artwork=(id,productImage)=>{const div=document.createElement('div');div.className='item-art '+id;if(id==='storyway-set'&&productImage){const img=document.createElement('img');img.src=productImage;img.alt='코레일유통 구운란사이';div.append(img);}else if(id==='rail-block'){div.innerHTML='<span class="toy-engine"><i></i><b>TRAIN</b></span><span class="toy-rail"></span>';}else div.innerHTML='<span class="egg-pack"><i></i><i></i></span><span class="soda-can">칠성<br><b>사이다</b></span>';return div;};
function characterButton(id,name,note,onChoose){const b=document.createElement('button');b.type='button';b.dataset.character=id;b.className='character-card';b.setAttribute('aria-label',name+' 선택');b.innerHTML='<span class="mini-avatar '+id+'" aria-hidden="true"><i class="mini-hair"></i><i class="mini-head"></i><i class="mini-body"></i><i class="mini-arm left"></i><i class="mini-arm right"></i><i class="mini-leg left"></i><i class="mini-leg right"></i><i class="mini-case"></i></span>';const label=document.createElement('b'),small=document.createElement('small');label.textContent=name;small.textContent=note;b.append(label,small);b.addEventListener('click',()=>onChoose(id));return b;}
export function createAdventureUI({self,places,indexes,presence,world,clearInput,goTo,onNotice,getDestinationMode=()=> 'walk',productImage='',storage=globalThis.sessionStorage}){
 let solo=emptyGame(),state=emptyGame(),connected=false,busy=false,near=null,lastPeople=[],lastTime=0,signature='',renderedState='',disposed=false;const journey=createJourneyScope();
 try{solo=cleanGame(storage?.getItem('station-one-solo-passport'));}catch{}state=solo;
 const save=()=>{try{storage?.setItem('station-one-solo-passport',JSON.stringify(solo));}catch{}};
 function equipVisual(){self.heldItem=state.heldItem;world.invalidate();}
 function chooseCharacter(id){if(!validTraveler(id))return;self.character=id;try{localStorage.setItem('station-one-character',id);}catch{}for(const b of document.querySelectorAll('[data-character]'))b.setAttribute('aria-pressed',String(b.dataset.character===baseTraveler(id)));$('character-name').textContent=CHARACTERS.find(c=>c[0]===baseTraveler(id))?.[1]||'나의 여행자';world.invalidate();}
 const greeting=createGreeting({world,dialog:$('staff-dialog'),name:$('staff-name'),speaker:$('staff-speaker'),line:$('staff-line')});
 const wardrobe=createWardrobe(CHARACTERS,self,chooseCharacter,clearInput);
 for(const container of [$('welcome-characters'),$('traveller-characters')]){
  for(const c of CHARACTERS)container.append(characterButton(...c,id=>chooseCharacter(wardrobe.saved(id))));
 }
 chooseCharacter(self.character);wardrobe.portraits();
 const passport=createPassport({places,goTo,closePanels,openBag:()=>panel('bag-panel'),onNotice});
 function closePanels(){
  clearInput();
  passport.close();
  for(const id of ['bag-panel','facility-panel','facility-info'])$(id).hidden=true;
 }
 function panel(id){
  const opening=$(id).hidden;
  closePanels();render();
  if(!opening)return;
  if(id==='passport-panel')passport.open();else $(id).hidden=false;
 }
 function render(){
  if(disposed)return;
  const moveLabel=destinationModeLabel(getDestinationMode());
  const key=JSON.stringify([connected,busy,[...state.inventory].sort(),[...state.stamps].sort(),state.heldItem,moveLabel]);if(key===renderedState)return;renderedState=key;
  passport.render({state,connected,busy,mode:getDestinationMode(),moveLabel});
  $('bag-count').textContent=state.inventory.length;
  $('bag-items').replaceChildren();
  for(const item of Object.values(ITEMS)){
   const owned=state.inventory.includes(item.id),held=state.heldItem===item.id,target=places.find(p=>p.item===item.id),card=document.createElement('article');
   card.className='bag-item'+(owned?' owned':' locked');card.append(artwork(item.id,productImage));
   const body=document.createElement('div'),h=document.createElement('h3'),p=document.createElement('p'),button=document.createElement('button');
   h.textContent=item.name;p.textContent=owned?item.description:item.id==='rail-block'?'TRAIN MATES를 찾아 여행 소품을 받아 보세요.':'스토리웨이에서 만나는 구운란과 사이다.';
   button.textContent=owned?(held?'가방에 넣기':'손에 들기'):moveLabel;
   button.disabled=busy||!owned&&!target;
   if(owned)button.setAttribute('aria-pressed',String(held));else button.setAttribute('aria-label',(target?.name||item.name)+' · '+moveLabel);
   button.addEventListener('click',async()=>{if(owned){try{await act('equip',held?'':item.id);}catch(e){onNotice(e.message);}}else if(target){closePanels();await goTo(target);}});
   body.append(h,p,storywayLink(item.id),button);
   if(held){const tag=document.createElement('span');tag.className='equipped-tag';tag.textContent='지금 들고 있어요';body.prepend(tag);}
   card.append(body);$('bag-items').append(card);
  }
  $('held-label').hidden=!state.heldItem;$('held-label').textContent=state.heldItem?'손에 든 소품 · '+ITEMS[state.heldItem].short:'';signature='';equipVisual();
 }
 async function act(kind,target,frames){
  if(busy)throw Error('잠깐만요. 여행 기록을 남기고 있어요.');busy=true;clearInput();render();const action={requestId:crypto.randomUUID(),kind,target,...(frames===undefined?{}:{frames})};
  try{let result;if(connected){result=await presence.act(action);}else{const applied=applyGameAction(solo,action,self,places,indexes);solo=applied.state;state=solo;save();result=applied.result;}render();if(kind!=='greet')onNotice(result.message);return result;}finally{busy=false;render();}
 }
 const photos=createPhotoStudio({getAvatar:()=>({...self}),capture:(place,index,pose)=>world.captureFrame({self:{...self,pose},people:lastPeople.map(p=>p.self?{...self,pose}:p),time:lastTime,pose,lookAt:place.lookAt,photoView:place.photoView}),onAward:(place,frames,scope)=>{journey.assert(scope);return act('photo',place.id,frames);},onNotice,onComplete:()=>{$('last-photo').hidden=false;}});
 function showReward(id){const item=ITEMS[id];if(!item)return;$('reward-art').replaceChildren(artwork(id,productImage));$('reward-name').textContent=item.name+' 획득!';$('reward-note').textContent=id==='rail-block'?'작은 철도를 손에 들었어요. 한정선과 선상통로 계단에서 인증샷을 남겨 보세요.':'여행엔 작은 간식이 빠질 수 없죠. 구운란사이와 함께 다음 장소로 떠나 보세요.';$('reward-more').replaceChildren(storywayLink(id));$('reward-dialog').showModal();}
 async function interact(){
  if(!near||busy)return;const place=near;clearInput();
  if(place.kind==='photo'){if(place.requires&&(!state.inventory.includes(place.requires)||state.heldItem!==place.requires)){onNotice('가방에서 철도블럭을 손에 든 뒤 사진을 찍어 주세요.');panel('bag-panel');return;}photos.open(place,journey.capture());return;}
  try{
   const visit=journey.capture();
   await act(place.kind==='staff'?'greet':place.kind,place.id);
   if(disposed||journey.capture().version!==visit.version)return;
   if(place.kind==='staff'){
    // Room acknowledgement can arrive after a move or a panel change.
    if(document.querySelector('dialog[open]')||!nearGamePlace(place,self,indexes))return;
    closePanels();
    greeting.open(place,lastTime,[...state.stamps]);
   }else if(place.item)showReward(place.item);
  }catch(e){onNotice(e.message);}
 }
 $('passport-open').addEventListener('click',()=>panel('passport-panel'));$('passport-hud-open').addEventListener('click',()=>panel('passport-panel'));$('bag-open').addEventListener('click',()=>panel('bag-panel'));$('nearby-action').addEventListener('click',interact);$('traveller-open').addEventListener('click',()=>{clearInput();$('traveller-dialog').showModal();});$('last-photo').addEventListener('click',()=>{clearInput();photos.openLast();});$('staff-missions').addEventListener('click',()=>{$('staff-dialog').close();panel('passport-panel');});$('reward-continue').addEventListener('click',()=>$('reward-dialog').close());
 for(const b of document.querySelectorAll('[data-game-close]'))b.addEventListener('click',()=>{if(b.dataset.gameClose==='passport-panel')passport.close();else $(b.dataset.gameClose).hidden=true;});
 const key=e=>{if(e.code!=='KeyE'||e.repeat||e.target?.closest?.('input,select,textarea,[contenteditable=true],button,a')||document.querySelector('dialog[open]'))return;if(near){e.preventDefault();interact();}};window.addEventListener('keydown',key);
 render();
 return {
  stageGreeting:(people,time)=>greeting.stage(people,time),
  update({available,people,time}){lastPeople=people;lastTime=time;near=available?places.filter(p=>nearGamePlace(p,self,indexes)).sort((a,b)=>Math.hypot(self.x-a.point[0],self.z-a.point[2])-Math.hypot(self.x-b.point[0],self.z-b.point[2]))[0]||null:null;const key=(near?.id||'')+':'+busy+':'+state.heldItem;if(key===signature)return;signature=key;$('nearby-prompt').hidden=!near;document.body.dataset.gameNear=String(!!near);if(near){$('nearby-name').textContent=near.name;$('nearby-note').textContent=near.kind==='staff'?'역무원과 이야기하고 여행을 시작해요.':near.kind==='photo'?near.frames===4?'서울 명소 프레임 · 캐릭터 또는 셀카 촬영':'철도블럭과 함께 남기는 한 장':state.inventory.includes(near.item)?'여행 소품은 가방에서 다시 꺼낼 수 있어요.':'매장에서 특별한 여행 소품을 받아요.';$('nearby-action').textContent=busy?'기록하는 중…':near.kind==='staff'?'말 걸기 · E':near.kind==='photo'?near.frames===4?'네컷사진 찍기 · E':'인증샷 · E':state.inventory.includes(near.item)?'다시 받기 · E':'소품 받기 · E';$('nearby-action').disabled=busy;}},
  setConnected(on){const changed=journey.update(on,presence.id());if(connected===on&&!changed)return;greeting.stop();connected=on;state=on?emptyGame():solo;render();},
  receive(raw){if(!connected||disposed)return;state=cleanGame(raw);render();},
  refreshDestinationMode:render,
  getState:()=>structuredClone(state),
  dispose(){disposed=true;greeting.stop();wardrobe.dispose();photos.dispose();window.removeEventListener('keydown',key);},
 };
}
