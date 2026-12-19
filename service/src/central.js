import {DefaultLoadingManager} from 'three';
import {createLight} from './central-light.js';
import {createCommonsWorld} from './commons-world.js';
import {makeIndexes,slide,validPoint,traversable} from './commons-core.js';
import {PLATFORM111_MEDIA} from '../app/platform111-slides.js';

const $=id=>document.getElementById(id);
const all=s=>Array.from(document.querySelectorAll(s));
const clamp=(x,a,b)=>Math.min(b,Math.max(x,a));
const scenes=[
  {name:'중앙 맞이방',a:[10.6,1.72,19.8,39,5.74,17.5],b:[19.6,1.78,17.8,42,6.35,18.3]},
  {name:'플랫폼111',a:[17,1.66,12,37,6.1,24],b:[24,1.62,12,31,5.95,26]},
  {name:'안내센터',a:[18.6,1.75,21.8,3,3.1,18.1],b:[12.5,1.62,20,4,2.7,16.5]},
];
const flags={classic:false,period:'golden',quality:'auto',low:false};
const handheld=matchMedia('(pointer:coarse), (max-width: 760px)');
let current=0,touring=false,seconds=0,step=0,walkTime=0,heading=0,pitch=0,x,y,z;
let fps=0,frames=[],last=0,elapsed=0,slow=0,loadingFrames=0;
let freeze=false,paint=0,lastPaint=-1;
let world,ctx,index,aim=null,stick=null,axisX=0,axisY=0;
const keys=new Set();
const modes=all('[data-mode]'),qualities=all('[data-quality]');
const press=(btn,v)=>btn.setAttribute('aria-pressed',String(v));
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
function setPose([px,py,pz,tx,ty,tz]){
  x=px;y=py;z=pz;
  heading=Math.atan2(tx-x,z-tz);pitch=Math.atan2(ty-y,Math.hypot(tx-x,tz-z));
}
function resetPose(id,animate=true){
  current=(id+scenes.length)%scenes.length;seconds=0;
  const s=scenes[current];setPose(s.a);$('home').textContent=s.name;
  if(animate&&!reduced)$('space').animate([{opacity:.48},{opacity:1}],{duration:310});
}
function beginTour(v){
  touring=v;press($('tour'),v);
  $('tour').querySelector('span').textContent=v?'산책 정지':'자동 산책';
  $('tour').querySelector('path').setAttribute('d',v?'M6 5h3v14H6ZM15 5h3v14h-3Z':'M6 4v16l13-8Z');
  if(v){if(flags.classic)compare(false);resetPose(current)}
}
function interrupt(){if(touring)beginTour(false)}
function compare(v){
  if(v)interrupt();flags.classic=v;
  press($('compare'),v);$('compare').querySelector('span').textContent=v?'새 화면':'기존 화면';
  modes.forEach(b=>press(b,!v&&b.dataset.mode===flags.period));adjustScale();
}
function lighting(period){
  flags.period=period;compare(false);
}
function adjustScale(){
  paint++;
  const width=$('space').clientWidth,height=$('space').clientHeight;
  const budget=flags.low?620000:2400000;
  const ratio=flags.classic?Math.min(devicePixelRatio,width<=650?1.25:1.5):
    Math.min(devicePixelRatio,flags.low?1.18:1.75,Math.sqrt(budget/(width*height)));
  ctx.renderer.setPixelRatio(ratio);
  ctx.camera.fov=width<height?74:58;
  ctx.camera.updateProjectionMatrix();slow=0;loadingFrames=0;frames=[];fps=0;
}
function quality(value){
  flags.quality=value;
  flags.low=value==='eco'||(value==='auto'&&(handheld.matches||navigator.deviceMemory<=4||navigator.hardwareConcurrency<=4));
  qualities.forEach(b=>press(b,b.dataset.quality===value));
  compare(false);showMeter();
}
function showMeter(){
  const desc=flags.classic?'기존 화면':flags.low?'경량 · 여행객 14명, 바닥 반사 생략, 초당 약 30장 목표':'고화질 · 여행객 42명, 바닥 반사 적용';
  $('meter').textContent=desc+(fps?' · '+fps+' fps':'');
}
function clear(){
  keys.clear();axisX=axisY=0;aim=stick=null;$('stick').firstElementChild.style.transform='';
}
function bind(){
  $('prev').onclick=()=>resetPose(current-1);
  $('next').onclick=()=>resetPose(current+1);
  $('home').onclick=()=>resetPose(current);
  $('tour').onclick=()=>beginTour(!touring);
  $('compare').onclick=()=>compare(!flags.classic);
  $('more').onclick=()=>{clear();showMeter();$('options').showModal()};
  $('close').onclick=()=>$('options').close();
  $('options').onclick=e=>{if(e.target===$('options')&&!(e.offsetX>=0&&e.offsetY>=0&&e.offsetX<e.target.clientWidth&&e.offsetY<e.target.clientHeight))e.target.close()};
  $('clean').onclick=()=>{$('options').close();document.body.classList.add('clean')};
  $('hide').onclick=()=>document.body.classList.add('clean');
  $('reveal').onclick=()=>document.body.classList.remove('clean');
  $('credits').innerHTML=PLATFORM111_MEDIA.creditHtml;
  $('credits').querySelectorAll('a').forEach(a=>{a.target='_blank';a.rel='noreferrer'});
  modes.forEach(b=>b.onclick=()=>lighting(b.dataset.mode));
  qualities.forEach(b=>b.onclick=()=>quality(b.dataset.quality));
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||$('options').open)return;
    const key=e.key.toLowerCase();
    if(['w','s','a','d','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
      e.preventDefault();interrupt();keys.add(key);
    }
    if(e.repeat)return;
    if(key==='h')document.body.classList.toggle('clean');
    if(key==='escape'){interrupt();document.body.classList.remove('clean')}
    if(key==='c')compare(!flags.classic);
    if(key==='r')resetPose(current);
    if(['1','2','3'].includes(key))lighting(['noon','golden','night'][+key-1]);
  });
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur',clear);
  window.addEventListener('resize',()=>{if(flags.quality==='auto'&&handheld.matches)flags.low=true;adjustScale()});
  document.addEventListener('visibilitychange',()=>{clear();last=0;frames=[]});
  const drag=$('space'),pad=$('stick');
  drag.onpointerdown=e=>{
    if(aim||e.button!==0)return;interrupt();drag.setPointerCapture(e.pointerId);
    aim={id:e.pointerId,x:e.clientX,y:e.clientY,heading,pitch};
  };
  drag.onpointermove=e=>{
    if(aim?.id!==e.pointerId)return;
    const factor=2.65/Math.max(420,Math.min(innerWidth,innerHeight));
    heading=aim.heading-(e.clientX-aim.x)*factor;
    pitch=clamp(aim.pitch+(e.clientY-aim.y)*factor,-1.1,1.3);
  };
  drag.onlostpointercapture=()=>{aim=null};
  pad.onpointerdown=e=>{
    if(stick)return;interrupt();const box=pad.getBoundingClientRect();pad.setPointerCapture(e.pointerId);
    stick={id:e.pointerId,x:box.left+box.width/2,y:box.top+box.height/2,r:box.width*.36};pad.onpointermove(e);
  };
  pad.onpointermove=e=>{
    if(stick?.id!==e.pointerId)return;
    const dx=e.clientX-stick.x,dy=e.clientY-stick.y,len=Math.max(stick.r,Math.hypot(dx,dy));
    axisX=dx/len;axisY=-dy/len;
    pad.firstElementChild.style.transform='translate('+axisX*stick.r+'px,'+-axisY*stick.r+'px)';
  };
  pad.onlostpointercapture=()=>{stick=null;axisX=axisY=0;pad.firstElementChild.style.transform=''};
}
function update(dt){
  if(touring){
    seconds+=dt;
    if(seconds>=10)resetPose(current+1);
    const t=seconds/10,{a,b}=scenes[current],u=t*t*(3-2*t);
    setPose(a.map((v,k)=>v+(b[k]-v)*u));return;
  }
  const down=(a,b)=>Number(keys.has(a)||keys.has(b));
  const forward=down('w','arrowup')-down('s','arrowdown')+axisY;
  const side=down('d','arrowright')-down('a','arrowleft')+axisX;
  const s=Math.sin(heading),c=Math.cos(heading);
  const speed=dt*3/Math.max(1,Math.hypot(forward,side));
  if(side||forward){
    const next=slide(index,x,z,(s*forward+c*side)*speed,(-c*forward+s*side)*speed);
    if(next[0]>=-11&&next[0]<=58&&next[1]>=-3.5&&next[1]<=30){
      step+=Math.hypot(next[0]-x,next[1]-z);[x,z]=next;
    }
  }
  walkTime+=(Number(!!(side||forward))-walkTime)*Math.min(dt*8,1);
}
function simulate(now){
  const secs=last?(now-last)/1000:0;last=now;
  if(document.hidden)return;
  if($('options').open&&lastPaint===paint)return;
  lastPaint=paint;
  const dt=$('options').open?0:Math.min(.066,secs);elapsed+=dt;update(dt);
  const self={x,y:0,z,yaw:heading,pitch:0,floor:'2F',inTransit:true};
  world.tick({self,time:elapsed,dt,active:true,people:[]});
  if(secs>0&&secs<.5){
    frames.push(secs);loadingFrames++;
    if(frames.length>=30){
      fps=Math.round(frames.length/frames.reduce((a,b)=>a+b,0));
      if(flags.quality==='auto'&&!flags.low&&!flags.classic&&loadingFrames>75){
        slow=fps<32?slow+1:0;
        if(slow>=2){flags.low=true;adjustScale()}
      }
      frames=[];
    }
  }
}
function frame(t){
  if(freeze||(flags.low&&last&&t-last<31)){requestAnimationFrame(frame);return}
  try{simulate(t)}catch(e){fail(e);return}
  requestAnimationFrame(frame);
}
function stats(){
  return {...flags,current,x,z,pitch,heading,fps,touring,buffer:[world.canvas.width,world.canvas.height],
    textures:ctx.renderer.info.memory.textures,geometry:ctx.renderer.info.memory.geometries,
    scroll:document.body.scrollWidth>innerWidth,valid:validPoint(index,x,z),
    routes:scenes.map(({a,b})=>traversable(index,[a[0],a[2]],[b[0],b[2]]))};
}
async function bench(){
  const times=[];let prev,stamp=last;
  for(let i=0;i<115;i++){
    while(stamp===last)await new Promise(requestAnimationFrame);
    const timestamp=last;stamp=last;
    if(i>=25)times.push(timestamp-prev);
    prev=timestamp;
  }
  times.sort((a,b)=>a-b);
  return {...stats(),meanFps:+(times.length*1000/times.reduce((a,b)=>a+b,0)).toFixed(1),median:times[45],p95:times[85]};
}
function openArchive(){
  const node=$('archive');
  if(!node)return path=>fetch(path);
  const {data,images}=JSON.parse(node.textContent);
  node.remove();
  DefaultLoadingManager.setURLModifier(url=>{
    const image=images[url.split('?')[0]];
    if(!image)throw Error('체험 파일에 없는 이미지 '+url);
    return 'data:image/webp;base64,'+image;
  });
  return async path=>{
    const compressed=data[path.split('?')[0]];
    if(!compressed)throw Error('공간 데이터가 없습니다.');
    const bytes=Uint8Array.from(atob(compressed),c=>c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')));
  };
}
async function start(){
  const readAsset=openArchive();
  const [hall,architecture,custom]=await Promise.all(['hall','architecture','custom'].map(n=>readAsset('/data/commons/'+n+'.json').then(r=>r.json())));
  if(architecture.hallVersion!==hall.version||custom.hallVersion!==hall.version)throw Error('자료 버전 불일치');
  const indexes=makeIndexes(hall,architecture,custom);index=indexes['2F'];
  resetPose(0,false);
  world=await createCommonsWorld({host:$('space'),hall,architecture,custom,indexes,readAsset,onError:fail,configureScene(context){
    ctx=context;quality('auto');
    const light=createLight(ctx,flags.low);
    return {render({time}){
      const eye=y+(reduced?0:Math.sin(step*7)*.026*walkTime);
      ctx.camera.position.set(x,eye,z);
      ctx.camera.lookAt(x+Math.sin(heading),eye+Math.tan(pitch),z-Math.cos(heading));
      light.draw(time,flags);
    },dispose:light.dispose};
  }});
  world.setOverview(false);bind();
  simulate(performance.now());$('load').hidden=true;requestAnimationFrame(frame);
  if(new URLSearchParams(location.search).has('qa')){
    window.hallQA={ready:true,view(...a){
      interrupt();setPose(a);if(a[7]!==undefined)quality(a[7]?'eco':'full');
      if(a[6]!==undefined)lighting(['golden','noon','night'][a[6]]);if(a[8])compare(true);
    },stats,bench,
      capture(id,period,offset,t,classic=false){
        freeze=true;flags.low=false;flags.quality='full';flags.period=period;flags.classic=classic;
        const {a,b}=scenes[id],u=offset;
        setPose(a.map((v,k)=>v+(b[k]-v)*u));
        elapsed=t;last=0;walkTime=0;simulate(performance.now());
        return world.canvas.toDataURL('image/jpeg',.96).split(',')[1];
      }
    };
    if(location.search.includes('bare')){document.body.classList.add('clean');$('reveal').hidden=true}
  }
}
function fail(e){
  console.error(e);$('load').hidden=false;$('load').querySelector('progress').hidden=true;
  $('status').textContent='3D 화면을 열 수 없습니다. 그래픽 가속과 WebGL 2를 지원하는 최신 브라우저에서 다시 열어 주세요.';
}
start().catch(fail);
