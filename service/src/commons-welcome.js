import {PointLight} from 'three';
// A portrait framed inside the playable scene. Only the camera and a copy of
// the selected actor move; the starting cell and the shared room never do.
export function createEntryPortrait(canvas,actorHeight,scene){
 const key=new PointLight(0xffeed9,13,5,2);
 scene.add(key);
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 let elapsed=0,sincePick=0,angle=0,pointer=null,lastId;
 function drag(e){
  if(!pointer||e.pointerId!==pointer.id)return;
  angle=pointer.angle+(e.clientX-pointer.x)*.012;
 }
 function down(e){
  if(pointer||e.button!==0)return;
  pointer={id:e.pointerId,x:e.clientX,angle};
  canvas.setPointerCapture(e.pointerId);
 }
 function up(){pointer=null}
 canvas.addEventListener('pointerdown',down);
 canvas.addEventListener('pointermove',drag);
 canvas.addEventListener('lostpointercapture',up);
 return {
  active:()=>!!pointer,
  reduced:()=>calm.matches,
  compose(camera,desired,look,person,dt,paused){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   const portrait=(w<=760&&h>=w)||w/h<=.81;
   const size=actorHeight(person);
   if(!paused&&!calm.matches)elapsed+=dt;
   if(lastId!==person.character){
    lastId=person.character;sincePick=elapsed;angle=0;
   }
   const age=elapsed-sincePick;
   const pan=.061*Math.sin(elapsed*.31);
   const heading=(portrait?1.89:1.86)+pan;
   const scale=portrait?Math.max(.23,Math.min(.45,1-415/h)):Math.min(.59,.459+w/h*.064);
   const dz=(size+.085)/(2*scale*Math.tan(camera.fov*Math.PI/360));
   const wave=age>.38&&age<1.62;
   const range=dz*(1+.026*Math.cos(elapsed*.32));
   const centreX=portrait?.505:Math.min(.746,Math.max(.665,.93-.144*w/h));
   const centreY=portrait?.50:Math.max(.38,.46-16/h);
   const offset=(centreX-.5)*2*range*Math.tan(camera.fov*Math.PI/360)*camera.aspect;
   const baseHeight=(person.y||0)+size*.5;
   const tilt=.13;
   const elevation=baseHeight+(centreY-.5)*((size+.085)/scale);
   const sin=Math.sin(heading),cos=Math.cos(heading);
   desired.set(person.x-range*sin-offset*cos,elevation-range*tilt,person.z+range*cos-offset*sin);
   look.set(desired.x+range*sin,elevation,desired.z-range*cos);
   const facing=Math.atan2(desired.x-person.x,person.z-desired.z);
   key.position.set(person.x+Math.sin(facing-.56)*1.8,person.y+size*.90+.9,person.z-Math.cos(facing-.56)*1.8);
   const yaw=facing+.18+angle;
   return {...person,opening:true,pose:wave?'wave':'idle',yaw,heldItem:'',moving:false,jump:0};
  },
  dispose(){
   key.removeFromParent();key.dispose();
   canvas.removeEventListener('pointerdown',down);
   canvas.removeEventListener('pointermove',drag);
   canvas.removeEventListener('lostpointercapture',up);
   pointer=null;
  }
 };
}
