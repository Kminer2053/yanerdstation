import assert from 'node:assert/strict';
import {Vector3,PerspectiveCamera} from 'three';
import {createWalkCamera} from '../src/commons-walk-camera.js';

const motion={matches:false};
globalThis.matchMedia=()=>motion;
const camera=new PerspectiveCamera(58,1.6,.07,1200);
const look=new Vector3(),desired=new Vector3();
const self={x:10,z:20,y:0,yaw:1.78,pitch:-.31};
let obstacle=false;
const clip=(start,end,out)=>{
  if(obstacle&&start.distanceTo(end)>1.3)out.lerpVectors(start,end,1.3/start.distanceTo(end));
  return obstacle;
};
const rig=createWalkCamera();
function place(time,snap=true){
  rig.place({camera,desired,look,self,time,dt:.016,distance:3.72,clip,ceilingAt:()=>6,snap});
  camera.lookAt(look);camera.updateMatrixWorld();
  return new Vector3(self.x,1,self.z).project(camera);
}
rig.enter(1);
place(1);
const start=camera.position.clone();
const shot=place(3);
assert(shot.x>.12&&shot.x<.28,'wide camera leaves the aisle open');
assert(start.distanceTo(camera.position)>.2);
camera.aspect=.46;camera.fov=72;camera.updateProjectionMatrix();
const phone=place(4);
assert(Math.abs(phone.x)<.16,'narrow view centres the traveller');
const wheel=new Vector3(.61,0,.74).applyAxisAngle(new Vector3(0,1,0),-self.yaw)
  .add(new Vector3(self.x,0,self.z)).project(camera);
assert(Math.abs(wheel.x)<.94&&Math.abs(wheel.y)<.94,'suitcase fits inside portrait safe area');
motion.matches=true;
rig.enter(5);place(5);
const calm=camera.position.clone();
place(7);
assert(calm.distanceTo(camera.position)<1e-6);
obstacle=true;
place(8,false);
assert(camera.position.distanceTo(new Vector3(self.x,1.22-self.pitch*.86,self.z))<=1.300001);
console.log('PASS: sightline, portrait, reduced motion and shoulder camera clearance');
