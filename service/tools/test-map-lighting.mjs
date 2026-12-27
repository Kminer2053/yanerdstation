import assert from 'node:assert/strict';
import {createMapLighting} from '../src/map-lighting.js';
import {stationSun} from '../src/seoul-clock.js';

// Exercise clock ownership and the button independently of WebGL.
globalThis.document = new EventTarget();
globalThis.window = new EventTarget();
const label = {};
document.createElement = () => ({
  setAttribute(key, value) { this[key] = value; },
  querySelector: () => label, remove() {}
});
let now = Date.parse('2026-12-21T17:08:45+09:00');
Date.now = () => now;
const timers = new Set();
globalThis.setTimeout = (fn, delay) => {
  const task = {fn, delay};
  timers.add(task);
  return task;
};
globalThis.clearTimeout = task => timers.delete(task);
const data = {date:'2026-07-18', hour:12, analysis:false};
let button, current, instant, pauses = 0;
const clock = createMapLighting({
  before:{before(control){ button=control; }},
  data:()=>data, apply:(sun,t)=>{current=sun;instant=t;}, pause:()=>pauses++
});
clock.refresh();
assert.equal(instant,now);
assert.equal(label.textContent,'17:08 · 노을');
assert.equal(button['aria-pressed'],'true');
assert.equal(data.hour,12);
assert.equal(timers.size,1);
assert.equal([...timers][0].delay,15000);
now += 15000;
[...timers][0].fn();
assert.equal(current.time,'17:09');
assert.equal(timers.size,1);
document.hidden = true;
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(timers.size,0);
now += 3600000;
document.hidden = false;
document.dispatchEvent(new Event('visibilitychange'));
assert.equal(current.label,'야간');
assert.equal(current.time,'18:09');
data.hour = 18.15;
clock.followData();
assert.deepEqual(current,stationSun(Date.parse('2026-07-18T18:09:00+09:00')));
assert.equal(instant,Date.parse('2026-07-18T18:09:00+09:00'));
assert.equal(button['aria-pressed'],'false');
assert.equal(timers.size,0);
window.dispatchEvent(new Event('pageshow'));
assert.equal(timers.size,0);
button.onclick();
assert.equal(instant,now);
assert.equal(pauses,1);
assert.equal(data.hour,18.15);
assert.equal(current.label,'야간');
data.analysis = true;
data.hour = 23.95;
clock.followData();
assert.equal(current.time,'23:57');
assert(button.hidden);
assert.equal(timers.size,0);
data.analysis = false;
clock.refresh();
assert(!button.hidden);
assert.equal(current.time,'18:09');
assert.equal(timers.size,1);
data.hour=8.5;
clock.followData();
assert.equal(current.time,'08:30');
assert.equal(instant,Date.parse('2026-07-18T08:30:00+09:00'));
clock.followNow();
assert.equal(instant,now);
assert.equal(button['aria-pressed'],'true');
assert.equal(timers.size,1);
clock.destroy();
window.dispatchEvent(new Event('pageshow'));
assert.equal(timers.size,0);
console.log('PASS 서울 조명 자동, 분 경계, 탭 복귀, 기준일 시각, 수동 복귀, 분석과 방문 모드 분리');
