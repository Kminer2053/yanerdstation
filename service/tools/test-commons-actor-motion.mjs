import assert from 'node:assert/strict';
import * as T from 'three';
import {actorMotion,footMotion} from '../src/commons-actor-motion.js';
import {AVATAR_IDS,avatarStyle} from '../src/commons-avatar-styles.js';
import {createAvatarBatch} from '../src/commons-avatars.js';

const scene=new T.Scene(), batch=createAvatarBatch(scene);
const player={id:'me',self:true,floor:'2F',x:0,y:0,z:0,character:'adult-woman',yaw:0,pose:'idle'};
const view={grade:3,camera:new T.PerspectiveCamera()};
const at=(name,i=0)=>{
  const mesh=scene.getObjectByName('avatar:'+name);
  const mat=new T.Matrix4();
  mesh.getMatrixAt(i,mat);
  return new T.Vector3().setFromMatrixPosition(mat);
};
const height=avatarStyle(player).height;
const previous=[null,null];
let maxSlip=0,samples=0,armSamples=0;
for(let i=0;i<=240;i++){
  const t=i/30,p={...player,z:-1.36*t,moving:true};
  batch.update([p],t,view);
  for(const side of [0,1]){
    const foot=at('shoes',side);
    const down=Math.abs(foot.y-.076*height)<1e-6;
    if(down&&previous[side]){
      maxSlip=Math.max(maxSlip,foot.distanceTo(previous[side]));
      samples++;
    }
    previous[side]=down?foot:null;
  }
  const leftForward=at('shoes',0).z-p.z+.055*height;
  if(i>6&&Math.abs(leftForward)>.22){
    assert((at('hands',0).z-p.z+.06*height)*leftForward<0,'free arm opposes its leg');
    armSamples++;
  }
  // Contact between the wrist and a rigid handle is tested after all
  // rotations have been applied. The handle is the cross-bar of the case.
  const soft=scene.getObjectByName('avatar:soft');
  const wrist=at('hands',2);
  let d=Infinity;
  for(let j=0;j<soft.count;j++) d=Math.min(d,wrist.distanceTo(at('soft',j)));
  assert(d<1e-5,'right hand stays on handle');
}
assert(samples>200&&maxSlip<.00001,'stance foot stays anchored to the platform');
assert(armSamples>45);
const oldBag=at('case');
batch.update([{...player,z:-10.88,yaw:.65}],8.033,view);
assert(batch.animating&&oldBag.distanceTo(at('case'))>.01);
for(let i=2;i<30;i++)batch.update([{...player,z:-10.88,yaw:.65}],8+i/30,view);
assert(!batch.animating);
// In neutral stance, the knee should soften the leg, without a crouch.
batch.update([player],10,view);
const kneeZ=2*at('legs',0).z;
assert(kneeZ<-.012&&kneeZ>-.08,'relaxed standing posture');
for(let i=0;i<4;i++)assert(Math.abs(at('case-wheels',i).y-.036*height)<1e-6);
const stationary=at('hands',2);
batch.update([{...player,pose:'wave'}],10);
assert(at('hands',2).y>stationary.y+.6,'instant wave in a still');
batch.update([player],10.033,view);
assert(at('hands',2).distanceTo(stationary)<.002,'snapshot does not contaminate the live performance');
for(const id of AVATAR_IDS){
  const h=avatarStyle({character:id}).height;
  for(const speed of [1.36,2.6,3.4,4.6,5.2,10.4]){
    let m,prev=null;
    for(let i=0;i<200;i++){
      const t=i/60,x=speed*t;
      m=actorMotion(m,{...player,character:id,x,moving:true,yaw:Math.PI/2},h,t);
      const sole=footMotion(m,1);
      const contact=sole.lift<1e-9;
      if(contact&&prev!==null)assert(Math.abs(x-sole.z*h-prev)<1e-6);
      prev=contact?x-sole.z*h:null;
      assert(Number.isFinite(sole.pitch)&&sole.lift>=0);
    }
    if(speed===2.6)assert.equal(m.run,0,'normal walk for every height');
    if(speed===4.6)assert.equal(m.run,1,'full running gait');
    const reset=actorMotion(m,{...player,character:id,x:90,pose:'wave'},h,0);
    assert(reset.wave===1&&reset.travel===0&&reset.lag===0,'time rewind does not replay the old gesture');
  }
}
// Accelerating or braking must never slide a planted shoe, even between
// steps. Check both feet at three frame rates on all six body scales.
for(const id of AVATAR_IDS)for(const fps of [24,60,120]){
  const h=avatarStyle({character:id}).height;
  let m,x=0,air=0;
  const contacts=new Map();
  for(let i=0;i<=fps*3;i++){
    const t=i/fps, speed=2.6+2*Math.min(1,Math.max(0,(t-.5)*5),Math.max(0,(2-t)*5));
    x+=speed/fps;
    m=actorMotion(m,{...player,character:id,x,moving:true},h,t);
    if(!i)continue;
    assert(m.animating);
    for(const side of [-1,1]){
      const sole=footMotion(m,side);
      if(sole.lift>1e-9)contacts.delete(side);
      else{
        const pos=x-sole.z*h;
        if(contacts.has(side))assert(Math.abs(contacts.get(side)-pos)<1e-6,'stance stays anchored while changing pace');
        contacts.set(side,pos);
      }
    }
    if(t<.5||t>2.6)assert(contacts.size,'walking has continuous support');
    if(t>1&&t<1.8&&!contacts.size)air++;
  }
  assert(air>fps*.15,'running has a flight phase');
}
// Check the rendered joints, including the prop hand and the case handle.
const wrists=[];
for(const speed of [2.6,4.6]){
  let high=0;
  for(let i=0;i<72;i++){
    const t=i/60;
    batch.update([{...player,id:'pace'+speed,z:-speed*t,moving:true}],20+t,view);
    high=Math.max(high,at('hands',0).y/height);
    const grip=at('hands',2);
    const soft=scene.getObjectByName('avatar:soft');
    assert(Array.from({length:soft.count},(_,j)=>at('soft',j)).some(v=>v.distanceTo(grip)<1e-5));
  }
  wrists.push(high);
}
assert(wrists[1]>wrists[0]+.18,'running folds the elbow and lifts the free hand');
for(let i=0;i<60;i++){
  const t=i/60;
  batch.update([{...player,id:'block',heldItem:'rail-block',moving:true,z:-4.6*t}],22+t,view);
  assert(Math.abs(at('block-body').distanceTo(at('hands',0))/height-Math.hypot(.155,.045))<1e-5,'block stays in hand while running');
}
let m=actorMotion(null,player,height,0);
const target={...player,pose:'wave',talking:true,lookYaw:1.2};
m=actorMotion(m,target,height,.03);
assert.equal(m.wave,0);
m=actorMotion(m,target,height,.18);
assert(m.wave>0&&m.wave<1&&m.look>0&&m.look<=.62&&m.talk>.8);
const weight=m.wave;
m=actorMotion(m,{...player,pose:'bow'},height,.19);
assert.equal(m.wave,weight,'interrupted wave has no hand pop');
m=actorMotion(m,{...player,pose:'bow'},height,.54);
assert.equal(m.bow,1);
batch.dispose();
console.log('PASS: contact frames',samples,'max planted slip (m)',maxSlip,
  'contralateral samples',armSamples,'six traveller scales, 24/60/120 fps pace changes, walking, running, 4x, bag and prop grip, interrupted gestures and rewind.');
