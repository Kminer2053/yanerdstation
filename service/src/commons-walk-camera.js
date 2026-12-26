// Orbit about the traveller, keeping the line of travel parallel with the lens.
// Collision is always checked from the original pivot, not the offset sightline.
import {Vector3} from 'three';

const clamp = (v,min,max)=>Math.max(min,Math.min(max,v));
export function createWalkCamera(){
  const shoulder = new Vector3(), pivot = new Vector3();
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let reveal = -10, pace = 0;
  return {
    enter(time){ reveal=time; pace=0; },
    place({camera,desired,look,self,time,dt,distance,clip,ceilingAt,snap}){
      const yaw=self.cameraYaw??self.yaw, sx=Math.sin(yaw), cz=Math.cos(yaw);
      const ground=self.y||0;
      const mobile=clamp((1.13-camera.aspect)/.51,0,1);
      const room=clamp((distance-1.25)/1.9,0,1);
      const entering=still.matches||self.moving?0:Math.max(0,1-(time-reveal)/1.35)**3;
      if(self.moving||still.matches)reveal=-10;
      // A small pull back while walking leaves room for turns. No head bob.
      pace+=((self.moving&&!still.matches?1:0)-pace)*(1-Math.exp(-dt*4.3));
      const range=distance*(1+room*(pace*.067-entering*.18));
      const off=room*range*(.176-.131*mobile)*(1+.25*entering);
      shoulder.set(-cz*off,0,-sx*off);
      pivot.set(self.x,ground+1.22-self.pitch*.86+(self.jump||0)*.25,self.z);
      desired.set(self.x-sx*range,ground+1.47+range*.135+self.pitch*2.16-.32*entering,self.z+cz*range).add(shoulder);
      desired.y=clamp(desired.y,ground+1.11,ceilingAt(desired.x,desired.z,ground+1.85)-.22);
      clip(pivot,desired,desired);
      if(snap)camera.position.copy(desired);
      const unsettled=camera.position.distanceToSquared(desired)>.00003||entering>0;
      camera.position.lerp(desired,1-Math.exp(-dt*11));
      clip(pivot,camera.position,camera.position);
      look.copy(pivot).addScaledVector(shoulder,clamp(camera.position.distanceTo(pivot)/range,0,1));
      return unsettled;
    }
  };
}
