import {PointLight} from 'three';
import {avatarStyle} from './commons-avatar-styles.js';

// A local copy at the same spot as the opening portrait. The active floor,
// pose, travel party and published outfit belong to the game, never the draft.
export function createFittingLens(scene, camera, actors, canvas) {
 const lamp=new PointLight('#ffeacf',12,5,2);
 scene.add(lamp);
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 const axes=['height','span','pan','turn'];
 let input,box,current,goal,origin,elapsed=0,last=-Infinity;
 const measure=()=>{box=input.view.getBoundingClientRect()};
 const observer=new ResizeObserver(measure);
 const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
 function update(next){
  if(!input){observer.observe(next.view);observer.observe(canvas)}
  input=next;measure();
  const style=avatarStyle({character:input.character});
  const head=['hair','hairStyle','skin','glasses','moustache','hat'].includes(input.field);
  const upper=['coat','shirt','scarf','accent'].includes(input.field);
  const lower=['shoes','trousers','skirt'].includes(input.field);
  const bag=['carry','bag'].includes(input.field);
  // Each view spans a fraction of this particular traveller's height.
  let height=.49,span=1.13,pan=0,turn=.10;
  if(head){height=.792;span=.605;turn=.02}
  if(upper){height=.63;span=.87}
  if(lower){height=.295;span=.72;turn=.18}
  if(bag&&style.backpack){height=.59;span=.96;turn=2.86}
  if(bag&&style.luggage){height=.295;span=.72;pan=-.204;turn=.04}
  if(bag&&style.handbag){height=.41;span=.78;turn=.33}
  if(input.field==='accent'&&style.hat!=='none'){height=.76;span=.72}
  origin=current;
  goal={height,span,pan,turn:input.angle??turn};
  if(current)goal.turn=current.turn+wrap(goal.turn-current.turn);
  if(!current||calm.matches||input.instant)current=goal;
  elapsed=0;
 }
 function place(time,dt,low,dirty){
  if(!dirty&&current===goal&&(calm.matches||time-last<(low?1/12:1/24)-.001))return;
  if(current!==goal){
   elapsed+=dt;
   const r=Math.min(1,elapsed/.44),k=r*r*(3-2*r);
   current=r===1?goal:Object.fromEntries(axes.map(a=>[a,origin[a]+(goal[a]-origin[a])*k]));
  }
  last=time;
  const {character}=input,{height,span,pan,turn}=current;
  const actor={character,id:'fitting',self:true,opening:true,x:10,y:0,z:20,floor:'2F',color:0,
   yaw:1.9-Math.PI+turn,pose:'idle',moving:false,jump:0,heldItem:''};
  const h=actors.height(actor);
  const width=canvas.clientWidth,screen=canvas.clientHeight;
  if(!width||!screen||!box.width||!box.height)return;
  const midX=box.x+box.width*.5,midY=box.y+box.height*.5;
  const visible=Math.min(box.height,box.width*1.16);
  const length=h*span*screen/visible;
  const range=Math.max(1.45,h*span*1.33);
  const sn=Math.sin(1.9),cs=Math.cos(1.9);
  const x=actor.x+cs*pan*h,z=actor.z+sn*pan*h,y=h*height;
  camera.fov=360/Math.PI*Math.atan(length/(2*range));
  camera.setViewOffset(width,screen,width*.5-midX,screen*.5-midY,width,screen);
  camera.position.set(x-range*sn,y+.057*range,z+range*cs);
  camera.lookAt(x,y,z);
  lamp.position.set(actor.x-1.18,h+.74,actor.z-1.42);
  actors.update([actor],calm.matches?.4:time);
  return actor;
 }
 return {update,place,angle:()=>current?.turn??0,dispose(){
   observer.disconnect();lamp.removeFromParent();lamp.dispose();
 }};
}
