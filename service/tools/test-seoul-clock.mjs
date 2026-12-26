import assert from 'node:assert/strict';
import {stationSun} from '../src/seoul-clock.js';
import {travelLighting} from '../src/commons-environment.js';
const at=t=>stationSun(Date.parse(t+'+09:00'));
const winter=at('2026-12-21T12:00'),summer=at('2026-06-21T12:00');
assert(winter.sunrise>7.5 && winter.sunrise<8 && winter.sunset>17 && winter.sunset<17.5);
assert(summer.sunrise>5 && summer.sunrise<5.5 && summer.sunset>19.6 && summer.sunset<20.2);
assert.equal(winter.label,'한낮');
assert.equal(at('2026-12-21T07:52').label,'아침');
assert.equal(at('2026-12-21T17:08').label,'노을');
assert.equal(at('2026-12-21T18:00').label,'야간');
assert.equal(at('2026-06-21T18:00').label,'한낮');
assert.equal(stationSun(Date.parse('2026-12-20T15:00Z')).time,'00:00');
assert.equal(stationSun(Date.parse('2026-12-20T14:59Z')).time,'23:59');
for(const date of ['2026-12-21','2026-06-21','2028-02-29','2026-03-21','2026-09-23']){
  const start=Date.parse(date+'T00:00:00+09:00');
  let prev;
  for(let i=0;i<1440;i++){
    const sun=stationSun(start+i*60000);
    const {passage}=travelLighting('auto',start+i*60000);
    assert(Number.isFinite(passage.x)&&passage.z>0&&passage.power>=0&&passage.power<=1);
    if(sun.hour<=sun.sunrise||sun.hour>=sun.sunset)assert.equal(passage.power,0);
    if(sun.hour>sun.sunrise+.5&&sun.hour<sun.sunset-.5)assert.equal(passage.power,1);
    assert(sun.lightHour>=0&&sun.lightHour<24);
    assert(sun.warmth>=0&&sun.warmth<=1&&sun.darkness>=0&&sun.darkness<=1);
    if(prev){
      assert(sun.lightHour>prev.lightHour);
      for(const field of ['warmth','darkness'])assert(Math.abs(sun[field]-prev[field])<.035);
    }
    prev=sun;
  }
}
const visiting=time=>Date.parse('2026-12-21T'+time+':00+09:00');
const morning=travelLighting('auto',visiting('07:52'));
const later=travelLighting('auto',visiting('07:53'));
assert.equal(morning.label,'아침');
assert.equal(morning.dx,later.dx);
assert.equal(morning.passage.x,later.passage.x);
assert(morning.passage.power<later.passage.power);
assert(morning.passage.x>0&&travelLighting('auto',visiting('16:00')).passage.x<0);
assert(travelLighting('auto',visiting('12:30')).passage.z>
       travelLighting('auto',Date.parse('2026-06-21T12:30:00+09:00')).passage.z);
assert.notEqual(morning.darkness,later.darkness);
assert(morning.dx<travelLighting('auto',visiting('17:08')).dx);
for(const [selection,label] of Object.entries({morning:'아침',noon:'한낮',golden:'노을',night:'야간'})){
  for(const time of ['00:00','12:15','23:59']){
    const manual=travelLighting(selection,visiting(time));
    assert.equal(manual.label,label);
    assert.equal(manual.clock.time,time);
    assert.equal(manual.darkness,selection==='night'?1:0);
    assert.equal(manual.passage.power,selection==='night'?0:1);
    assert.deepEqual(manual.passage,travelLighting(selection,visiting('00:00')).passage);
  }
}
assert.equal(travelLighting('unknown',visiting('00:00')).selection,'auto');
console.log('PASS 서울 날짜·일출과 일몰·심야·윤일·7,200분 연속 변화');
