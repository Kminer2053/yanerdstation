import * as T from 'three';
import {createAvatarBatch} from './commons-avatars.js';
import {avatarStyle,WARDROBE,validTraveler,baseTraveler,wardrobeChoices,dressTraveler} from './commons-avatar-styles.js';

const panels=[
 ['얼굴',['hairStyle','hair','skin','glasses','moustache']],
 ['옷',['coat','shirt','skirt','trousers','shoes']],
 ['소품',['carry','bag','hat','scarf','accent']],
];
const palette='모래,아이보리,겨자,벽돌,장미,보라,하늘,청록,올리브,남색,먹색,밤색';
const labels={
 hairStyle:['머리 모양','짧은 머리,가르마,단발,올림머리,양 갈래,반백'],
 hair:['머리색','검정,고동,적갈,갈색,금발,회색,은빛,보라',true],
 skin:['피부색','살구,모래,호두,캐러멜,밤,코코아',true],
 glasses:['안경','벗기,쓰기'],moustache:['콧수염','없음,있음'],
 coat:['겉옷',palette,true],shirt:['이너',palette,true],
 skirt:['하의','바지,치마'],trousers:['하의 색',palette,true],shoes:['신발',palette,true],
 carry:['여행 가방','없음,캐리어,백팩,핸드백'],bag:['가방 색',palette,true],
 hat:['모자','없음,볼캡,비니'],scarf:['목도리','없음,두르기'],accent:['포인트 색',palette,true],
};
const $=id=>document.getElementById(id);
function button(label,active,fn){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(active));b.onclick=fn;return b;
}

// One on-demand context for all 12 cards and the fitting room. No animation
// loop is kept running while the visitor walks around the station.
function makePreview(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 renderer.domElement.setAttribute('aria-label','꾸민 여행자 3D 미리보기');
 const scene=new T.Scene(),batch=createAvatarBatch(scene);
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,20);
 const key=new T.DirectionalLight('#fff5da',2.45),rim=new T.DirectionalLight('#ffdda2',2.1);
 key.position.set(-3,5,-3);rim.position.set(2,3,4);
 scene.add(key,rim,new T.HemisphereLight('#fffaf2','#bcb7ae',1.68));
 function draw(character,yaw,mini=false){
  const h=avatarStyle({character}).height;
  const scale=mini?1.48*h:1.17*h;
  renderer.setSize(mini?152:500,mini?152:560,false);
  camera.top=scale;camera.bottom=-scale;camera.left=-scale*(mini?1:500/560);camera.right=-camera.left;
  const target=h*(mini?.90:1.02);
  camera.position.set(0,target+.42,-5);camera.lookAt(0,target,0);camera.updateProjectionMatrix();
  batch.update([{id:'display',x:0,y:0,z:0,yaw,character,color:0,pose:'idle',moving:false}],.4);
  renderer.render(scene,camera);
 }
 return {draw,element:renderer.domElement,dispose(){
   batch.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
 }};
}

export function createWardrobe(characters,self,choose,clearInput){
 const dialog=$('wardrobe'),base=$('dress-base'),view=$('mannequin'),picks=$('dress-picks');
 const key=id=>'station-one-wardrobe-v1-'+id;
 const localLooks=new Map();
 const saved=id=>{if(localLooks.has(id))return localLooks.get(id);try{
   const value=localStorage.getItem(key(id));
   if(validTraveler(value)&&baseTraveler(value)===id)return value;
 }catch{}return id};
 if(typeof document.createElement('canvas').getContext!=='function'||!dialog)return {saved,portraits(){},dispose(){}};
 let preview=null,draft,tab=0,yaw=-.22,drag=null,frame=0,ended=false;
 function model(){return preview||=makePreview()}
 function release(){preview?.dispose();preview=null}
 function portraits(only){
  if(ended||dialog.open)return;
  try{
   for(const [id] of characters){
    if(only&&only!==id)continue;
    const custom=saved(id);
    model().draw(custom,-.24,true);
    for(const b of document.querySelectorAll('[data-character="'+id+'"]')){
     const img=document.createElement('canvas');img.width=img.height=152;
     img.className='travel-portrait';img.setAttribute('aria-hidden','true');
     img.getContext('2d').drawImage(preview.element,0,0);
     b.querySelector('.mini-avatar,.travel-portrait')?.replaceWith(img);
     b.classList.toggle('tailored',custom!==id);
    }
   }
  }catch{/* The CSS portraits remain available on graphics-limited devices. */}
  finally{release()}
 }
 function show(){
  if(!dialog.open)return;
  try{
   const avatar=model();
   if(!view.contains(avatar.element))view.replaceChildren(avatar.element);
   avatar.draw(draft,yaw);
  }catch{view.textContent='미리보기를 열 수 없어요. 설정은 저장할 수 있습니다.'}
 }
 function turn(angle){
  yaw=angle;cancelAnimationFrame(frame);frame=requestAnimationFrame(show);
 }
 function controls(){
  $('dress-tabs').replaceChildren(...panels.map(([label],i)=>button(label,i===tab,()=>{
   tab=i;controls();picks.scrollTop=0;$('dress-tabs').children[i].focus();
  })));
  const choices=wardrobeChoices(draft),style=avatarStyle({character:draft});
  const preset=avatarStyle({character:baseTraveler(draft)});
  const previous=picks.scrollTop;
  picks.replaceChildren(...panels[tab][1].map(field=>{
   const [name,names,isColor]=labels[field];
   const row=document.createElement('fieldset'),legend=document.createElement('legend'),options=document.createElement('div');
   row.dataset.field=field;legend.textContent=name;row.append(legend,options);
   const values=WARDROBE[field],labelsList=names.split(',');
   const current=values.indexOf(style[field])+1;
   const hasInheritedColor=isColor&&!values.includes(preset[field]);
   if(hasInheritedColor)labelsList.unshift('기본');
   for(const [index,label] of labelsList.entries()){
    const i=index+(hasInheritedColor?0:1);
    const b=button(label,current===i,()=>{
     choices[field]=i;draft=dressTraveler(draft,choices);show();controls();
     picks.querySelector('[data-field="'+field+'"] [aria-pressed="true"]')?.focus({preventScroll:true});
    });
    b.setAttribute('aria-label',name+' '+label);b.title=label;
    if(isColor){
     b.className='dye';b.textContent='';
     b.style.setProperty('--dye',i?values[i-1]:preset[field]);
     b.style.setProperty('--check',new T.Color(i?values[i-1]:preset[field]).getHSL({}).l>.44?'#1d362e':'white');
    }
    options.append(b);
   }
   return row;
  }));
  picks.scrollTop=previous;
 }
 function open(){
  clearInput();draft=self.character;tab=0;yaw=-.22;base.value=baseTraveler(draft);
  dialog.showModal();controls();picks.scrollTop=0;show();
 }
 for(const [id,name] of characters)base.append(new Option(name,id));
 base.onchange=()=>{draft=saved(base.value);controls();show()};
 $('welcome-dress').onclick=open;$('travel-dress').onclick=open;
 $('turn-left').onclick=()=>turn(yaw-Math.PI/4);
 $('turn-right').onclick=()=>turn(yaw+Math.PI/4);
 $('turn-front').onclick=()=>turn(0);
 view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);drag={x:e.clientX,yaw,id:e.pointerId}};
 view.onpointermove=e=>{if(drag&&drag.id===e.pointerId)turn(drag.yaw+(e.clientX-drag.x)*.018)};
 view.onlostpointercapture=()=>{drag=null};
 $('dress-reset').onclick=()=>{draft=base.value;controls();turn(-.22)};
 $('dress-x').onclick=()=>dialog.close();
 $('dress-save').onclick=()=>{
  const id=baseTraveler(draft);
  localLooks.set(id,draft);
  try{localStorage.setItem(key(id),draft)}catch{}
  choose(draft);dialog.close();
  if($('traveller-dialog').open)$('traveller-dialog').close();
  portraits(id);
 };
 dialog.addEventListener('close',()=>{if(!dialog.open){cancelAnimationFrame(frame);drag=null;release()}});
 return {saved,portraits(){frame=requestAnimationFrame(()=>portraits())},dispose(){ended=true;cancelAnimationFrame(frame);release()}};
}
