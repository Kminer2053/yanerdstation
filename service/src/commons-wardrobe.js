import {garmentIcon} from './commons-wardrobe-art.js';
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

// An on-demand context for the small preset badges only.
function makePreview(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:'low-power'});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0,0);
 renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
 const scene=new T.Scene(),batch=createAvatarBatch(scene);
 const camera=new T.OrthographicCamera(-1,1,1,-1,.1,20);
 const key=new T.DirectionalLight('#fff5da',2.45),rim=new T.DirectionalLight('#ffdda2',2.1);
 key.position.set(-3,5,-3);rim.position.set(2,3,4);
 scene.add(key,rim,new T.HemisphereLight('#fffaf2','#bcb7ae',1.68));
 function draw(character,yaw){
  const h=avatarStyle({character}).height;
  const scale=1.48*h;
  renderer.setSize(152,152,false);
  camera.top=scale;camera.bottom=-scale;camera.left=-scale;camera.right=-camera.left;
  const target=h*.90;
  camera.position.set(0,target+.42,-5);camera.lookAt(0,target,0);camera.updateProjectionMatrix();
  batch.update([{id:'display',x:0,y:0,z:0,yaw,character,color:0,pose:'idle',moving:false}],.4);
  renderer.render(scene,camera);
 }
 return {draw,element:renderer.domElement,dispose(){
   batch.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();
 }};
}

export function createWardrobe(characters,self,choose,clearInput,world){
 const dialog=$('wardrobe'),base=$('dress-base'),view=$('mannequin'),picks=$('dress-picks');
 const key=id=>'station-one-wardrobe-v1-'+id;
 const localLooks=new Map();
 const saved=id=>{if(localLooks.has(id))return localLooks.get(id);try{
   const value=localStorage.getItem(key(id));
   if(validTraveler(value)&&baseTraveler(value)===id)return value;
 }catch{}return id};
 if(typeof document.createElement('canvas').getContext!=='function'||!dialog)return {saved,portraits(){},dispose(){}};
 let preview=null,draft,tab=0,field,angle,full,drag=null,frame=0,ended=false;
 function model(){return preview||=makePreview()}
 function release(){preview?.dispose();preview=null}
 function portraits(only){
  if(ended||dialog.open)return;
  try{
   for(const [id] of characters){
    if(only&&only!==id)continue;
    const custom=saved(id);
    model().draw(custom,-.24);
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
 function show(instant=false){
  if(!dialog.open)return;
  const label=full?'확대 보기':'전신 보기';
  $('dress-focus').querySelector('span').textContent=label;
  $('dress-focus').setAttribute('aria-label',label);
  world.fitTraveler({view,character:draft,field:full?null:field,angle,instant});
 }
 function focus(next){
  field=next;angle=null;full=false;controls();show();
 }
 function options(){
  const [name,names,isColor]=labels[field];
  const choices=wardrobeChoices(draft),style=avatarStyle({character:draft});
  const preset=avatarStyle({character:baseTraveler(draft)});
  const row=document.createElement('fieldset'),legend=document.createElement('legend'),list=document.createElement('div');
  row.dataset.field=field;row.append(legend,list);
  const values=WARDROBE[field],labelsList=names.split(',');
  const current=values.indexOf(style[field])+1;
  const hasInheritedColor=isColor&&!values.includes(preset[field]);
  if(hasInheritedColor)labelsList.unshift('기본');
  row.className=isColor?'palette':'styles';
  for(const [index,label] of labelsList.entries()){
   const i=index+(hasInheritedColor?0:1);
   const b=button(label,current===i,()=>{
    choices[field]=i;draft=dressTraveler(draft,choices);
    if(field==='carry')angle=null;
    options();show();
    picks.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
   });
   b.setAttribute('aria-label',name+' '+label);b.title=label;
   if(current===i)legend.textContent=name+' · '+label;
   if(isColor){
    b.className='dye';b.textContent='';
    b.style.setProperty('--dye',i?values[i-1]:preset[field]);
    b.style.setProperty('--check',new T.Color(i?values[i-1]:preset[field]).getHSL({}).l>.49?'#10283b':'white');
   }else b.insertAdjacentHTML('afterbegin',garmentIcon(field,i-1));
   list.append(b);
  }
  picks.replaceChildren(row);
 }
 function controls(){
  $('dress-tabs').replaceChildren(...panels.map(([label,fields],i)=>button(label,i===tab,()=>{
   tab=i;focus(fields[0]);$('dress-tabs').children[i].focus({preventScroll:true});
  })));
  $('dress-fields').replaceChildren(...panels[tab][1].map((id,i)=>{
   const b=button(labels[id][0],field===id,()=>{
    focus(id);$('dress-fields').children[i].focus({preventScroll:true});
   });
   b.dataset.field=id;b.insertAdjacentHTML('afterbegin',garmentIcon(id));return b;
  }));
  options();
 }
 function open(){
  clearInput();draft=self.character;tab=0;field='hairStyle';angle=null;full=true;
  base.value=baseTraveler(draft);
  dialog.showModal();controls();show();
 }
 for(const [id,name] of characters)base.append(new Option(name,id));
 base.onchange=()=>{draft=saved(base.value);full=true;angle=null;controls();show()};
 $('welcome-dress').onclick=open;$('travel-dress').onclick=open;
 $('turn-left').onclick=()=>{angle=(angle??world.fittingAngle())-Math.PI/4;show()};
 $('turn-right').onclick=()=>{angle=(angle??world.fittingAngle())+Math.PI/4;show()};
 $('turn-front').onclick=()=>{angle=0;show()};
 $('dress-focus').onclick=()=>{full=!full;angle=null;show()};
 view.onpointerdown=e=>{view.setPointerCapture(e.pointerId);drag={x:e.clientX,yaw:world.fittingAngle(),id:e.pointerId}};
 view.onpointermove=e=>{if(drag&&drag.id===e.pointerId){angle=drag.yaw+(e.clientX-drag.x)*.018;show(true)}};
 view.onlostpointercapture=()=>{drag=null};
 $('dress-reset').onclick=()=>{draft=base.value;full=true;angle=null;controls();show()};
 $('dress-x').onclick=()=>dialog.close();
 $('dress-save').onclick=()=>{
  const id=baseTraveler(draft);
  localLooks.set(id,draft);
  try{localStorage.setItem(key(id),draft)}catch{}
  choose(draft);dialog.close();
  if($('traveller-dialog').open)$('traveller-dialog').close();
  portraits(id);
 };
 dialog.addEventListener('close',()=>{if(!dialog.open){drag=null;world.fitTraveler(null);release()}});
 return {saved,portraits(){frame=requestAnimationFrame(()=>portraits())},dispose(){ended=true;cancelAnimationFrame(frame);release()}};
}
