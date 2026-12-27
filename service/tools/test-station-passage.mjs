import assert from 'node:assert/strict';
import {travelLighting} from '../src/commons-environment.js';
import {glintStrength,passageBeam,passageGlow,passageLandscape} from '../src/station-passage.js';
import {seoulSpatialLight} from '../app/seoul-spatial-light.js';
import {drawPassageShadow} from '../app/passage-shadow.js';

for(const part of [passageBeam,passageGlow,passageLandscape])assert(seoulSpatialLight.includes(part));
const light=h=>travelLighting('auto',Date.parse('2026-07-18T00:00:00+09:00')+h*3600000);
const morning=light(8.5).passage,evening=light(19.5).passage,night=light(22).passage;
assert(morning.x>0&&evening.x<0);
assert(light(19.5).warmth>light(12.5).warmth);
assert(glintStrength(10,1.65,58,morning)>.8);
assert.equal(glintStrength(10,1.65,58,night),0);
assert.equal(glintStrength(10,1.65,58,evening),0);
assert.equal(glintStrength(10,1.65,12,morning),0);
assert.equal(glintStrength(10,40,58,morning),0);

// Confirm that the projected geometry moves, and that the same morning
// after a night produces the original mask without stale projected vertices.
function projection(passage){
  const faces=[];
  let start;
  const ctx={
    save(){},restore(){},setTransform(){},fillRect(){},beginPath(){},fill(){},stroke(){},
    moveTo(x,y){start=[x,y];},lineTo(x,y){start.push(x,y);},
    closePath(){assert(start.every(Number.isFinite));faces.push(start);}
  };
  drawPassageShadow({width:768,height:320,getContext:()=>ctx},passage);
  return faces;
}
const early=projection(morning);
assert(early.length>0);
assert.notDeepEqual(early,projection(evening));
assert.equal(projection(night).length,0);
assert.deepEqual(early,projection(morning));
console.log('PASS 선상통로 광원과 원경 공유, 방향별 반짝임, 지붕 투영과 야간 전환');
