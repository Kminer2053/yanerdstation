import {PointLight} from 'three';
// A portrait framed inside the playable scene. Only the camera and a copy of
// the selected actor move; the starting cell and the shared room never do.
export function createEntryPortrait(canvas,actorHeight,scene){
 const key=new PointLight(0xffeed9,13,5,2);
 scene.add(key);
 const host=canvas.parentElement;
 host.setAttribute('aria-describedby','entry-gesture');
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 let elapsed=0,sincePick=0,angle=0,pointer=null,lastId,changed=true;
 let viewWidth=0,viewHeight=0,scale=.5,centreY=.46;
 // Re-measure the free portrait area only on resize, including phone safe areas.
 function fit(w,h,portrait){
  if(viewWidth===w&&viewHeight===h)return;
  viewWidth=w;viewHeight=h;
  if(portrait){
   const top=document.querySelector('.entry-story').getBoundingClientRect().bottom;
   const bottom=document.querySelector('.entry-selector').getBoundingClientRect().top;
   scale=Math.max(.2,Math.min(.47,(bottom-top-32)/h));
   centreY=(top+bottom)/(2*h);
  }else{
   scale=h<560?.445:Math.min(.59,.49+w/h*.052);
   centreY=h<560?.404:.435;
  }
 }
 // The same drag distance turns the traveller on phones and wide displays.
 const turnDistance=()=>Math.max(182,Math.min(390,canvas.clientWidth*.52));
 function drag(e){
  if(!pointer||e.pointerId!==pointer.id)return;
  angle=pointer.angle+(e.clientX-pointer.x)*Math.PI/turnDistance();
 }
 function down(e){
  if(pointer||e.button!==0)return;
  pointer={id:e.pointerId,x:e.clientX,angle};
  canvas.setPointerCapture(e.pointerId);
 }
 function up(){pointer=null}
 function keyTurn(event){
  if(event.code!=='ArrowLeft'&&event.code!=='ArrowRight')return;
  event.preventDefault();changed=true;angle+=event.code==='ArrowLeft'?-.22:.22;
 }
 host.addEventListener('keydown',keyTurn);
 canvas.addEventListener('pointerdown',down);
 canvas.addEventListener('pointermove',drag);
 canvas.addEventListener('lostpointercapture',up);
 return {
  light(on){key.intensity=on?13:0},
  active:()=>!!pointer||changed,
  reduced:()=>calm.matches,
  compose(camera,desired,look,person,dt,paused){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const portrait=(w<=760&&h>=w)||w/h<=.81;
   const size=actorHeight(person);
   if(!paused&&!calm.matches)elapsed+=dt;
   if(lastId!==person.character){
    lastId=person.character;sincePick=elapsed;angle=0;
   }
   // Arc from a high, wider establishing angle to the selected face.
   // Respect reduced motion and keep UI gestures available throughout.
   const age=elapsed-sincePick;
   const arc=calm.matches?0:(1-Math.min(1,elapsed/2.65))**3;
   const pan=.115*Math.sin(elapsed*.24);
   const heading=(portrait?1.90:1.82)+pan+.32*arc;
   changed=false;fit(w,h,portrait);
   const dz=(size+.085)/(2*scale*Math.tan(camera.fov*Math.PI/360));
   const wave=age>.33&&age<1.8;
   const range=dz*(1+.018*Math.cos(elapsed*.32)+.21*arc);
   const centreX=portrait?.508:.70;
   const offset=(centreX-.5)*2*range*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
   const baseHeight=(person.y||0)+size*.5;
   const tilt=(portrait?-.018:.019)-.23*arc;
   const elevation=baseHeight+(centreY-.5)*((size+.085)/scale);
   const sin=Math.sin(heading),cos=Math.cos(heading);
   desired.set(person.x-range*sin-offset*cos,elevation-range*tilt,person.z+range*cos-offset*sin);
   look.set(desired.x+range*sin,elevation,desired.z-range*cos);
   const facing=Math.atan2(desired.x-person.x,person.z-desired.z);
   key.position.set(person.x+Math.sin(facing-.56)*1.8,person.y+size*.90+.9,person.z-Math.cos(facing-.56)*1.8);
   const yaw=facing+.14+angle+.04*Math.sin(elapsed*.8);
   return {...person,opening:true,pose:wave?'wave':'idle',yaw,heldItem:'',moving:false,jump:0};
  },
  dispose(){
   key.removeFromParent();key.dispose();
   host.removeEventListener('keydown',keyTurn);
   host.removeAttribute('aria-describedby');
   canvas.removeEventListener('pointerdown',down);
   canvas.removeEventListener('pointermove',drag);
   canvas.removeEventListener('lostpointercapture',up);
   pointer=null;
  }
 };
}
