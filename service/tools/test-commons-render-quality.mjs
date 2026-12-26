import assert from 'node:assert/strict';
import {createCommonsQuality} from '../src/commons-render-quality.js';

const phone = {mobile:true, cores:6, memory:8, maxTextureSize:8192};
function simulation(device=phone) {
  const q = createCommonsQuality(device);
  let time = 0;
  function step(seconds, drawing=true) {
    const before = q.level;
    const changed = q.sample(time += seconds, drawing);
    assert.equal(changed, q.level !== before);
    assert.ok(Math.abs(q.level - before) <= 1);
    assert.equal(q.low, q.level === 0);
    return changed;
  }
  function run(fps, seconds, drawing=true) {
    const changes = [];
    for (let i = 0; i < fps * seconds; i++) {
      if (step(1 / fps, drawing)) changes.push(q.level);
    }
    return changes;
  }
  return {q, step, run};
}

{
  const {q, run} = simulation();
  assert.equal(q.level, 2);
  assert.deepEqual(run(60, 6), [3]);
  assert.equal(q.ratio(393, 852, 3), 3);
  assert.deepEqual(run(20, 7), [2, 1]);
  assert.equal(q.low, false, 'keep reflections through both resolution cuts');
  assert.deepEqual(run(20, 6), [0]);
  assert.deepEqual(run(60, 25), [1, 2, 3], 'a settled scene can recover fully');
}
{
  const {q, run} = simulation({...phone, cores:2, memory:2});
  assert.equal(q.low, true);
  assert.deepEqual(run(30, 5), [], 'a refresh cap needs a longer observation');
  assert.deepEqual(run(30, 24), [1, 2, 3], 'smooth capped phones can still reach full effects');
  assert.ok(q.ratio(393, 852, 3) > 2);
  assert.ok(q.ratio(3840, 2160, 3) ** 2 * 3840 * 2160 <= 1_800_001);
}
{
  const {q, run, step} = simulation();
  assert.deepEqual(run(60, 3), []);
  assert.deepEqual(run(120, 60, false), [], 'no promotion from idle or capped entry frames');
  assert.deepEqual(run(10, 2), []);
  step(90); // sleeping tab
  assert.deepEqual(run(10, 2), []);
  q.reset(); // photo or a resize
  assert.deepEqual(run(10, 2), []);
  assert.equal(q.level, 2);
  assert.equal(q.sample(NaN, true), false);
  assert.equal(q.sample(-1, true), false);
  assert.deepEqual(run(60, 2), []);
  assert.deepEqual(run(1, 8, false), []);
  assert.equal(q.level, 2);
}
{
  const {q, run} = simulation();
  assert.deepEqual(run(90, 5), [3]);
  assert.deepEqual(run(18, 4), [2]);
  assert.deepEqual(run(60, 19), [], 'a failed promotion delays another expensive probe');
  assert.deepEqual(run(60, 14), [3]);
  q.setMode('eco');
  assert.deepEqual(run(120, 90), []);
  assert.equal(q.low, true);
  q.setMode('full');
  assert.deepEqual(run(12, 60), []);
  assert.equal(q.level, 3);
  q.setMode('auto');
  assert.deepEqual(run(60, 6), [3]);
  q.setMode('auto');
  q.setMode('unknown');
  assert.equal(q.level, 3, 'reapplying settings preserves adaptation');
}
{
  const {q, step} = simulation();
  for (let i = 0; i < 260; i++) step(i % 4 === 0 ? .062 : .014);
  assert.ok(q.level < 2, 'repeated stutter counts even with a high mean frame rate');
}
{
  const q = createCommonsQuality({maxTextureSize:2048});
  q.setMode('full');
  assert.equal(q.ratio(1920, 1080, 1), 1);
  assert.equal(q.ratio(8192, 600, 3), .25);
  assert.equal(q.ratio(600, 8192, 3), .25);
  assert.equal(q.ratio(0, NaN, undefined), 1);
  const pc = createCommonsQuality();
  pc.setMode('full');
  for (const [w,h] of [[1, 1], [1366, 768], [2048, 2732], [5120, 2880], [8192, 768]]) {
    const ratio = pc.ratio(w,h,4);
    assert.ok(ratio > 0 && ratio <= 3);
    assert.ok(ratio ** 2 * w * h <= 4_000_001);
    assert.ok(Math.max(w,h) * ratio <= 4096);
  }
}
console.log('PASS: adaptive commons rendering, mobile recovery, stutter, idle, capture, refresh caps, manual modes and GPU limits.');

// Check the two resolution probes independently of the four feature tiers.
{
  const fast={cores:10,memory:8,hdr:true,maxTextureSize:16384};
  const q=createCommonsQuality(fast);
  let time=0;
  const run=(fps,seconds,active=true)=>{
    for(let f=0;f<seconds*fps;f++){
      q.sample(time+=1/fps,active);
      q.ratio(1440,900,1);
    }
  };
  run(60,15);
  assert.equal(q.level,3);
  assert.equal(q.boost,2);
  assert.equal(q.ratio(1440,900,1),1.35);
  assert.equal(q.ratio(3840,2160,1),1,'allow a 4K panel to reach native resolution');
  run(12,30,false);
  assert.equal(q.boost,2,'idle time must not change the pixel budget');
  run(37,4);
  assert.equal(q.boost,1);
  assert.equal(q.level,3,'shed excess pixels before trimming lighting');
  run(60,15);
  assert.equal(q.boost,1,'do not repeatedly retry under pressure');
  run(60,20);
  assert.equal(q.boost,2);
  run(19,15);
  assert(q.level<3);
  assert.equal(q.boost,0);
  q.setMode('full');
  assert(q.ratio(8192,4320,2)**2*8192*4320<=8294401);
  q.setMode('eco');
  assert.equal(q.boost,0);
  for(const options of [{...fast,memory:4},{...fast,hdr:false},{...fast,maxTextureSize:2048}]){
    const limited=createCommonsQuality(options);
    limited.setMode('full');
    assert.equal(limited.boost,0);
    assert(limited.ratio(3840,2160,2)<1);
  }
  const phone=createCommonsQuality({...fast,mobile:true});
  phone.setMode('full');
  assert(phone.ratio(1366,1024,3)**2*1366*1024<=4000001);
}
console.log('PASS: sustained supersampling, 4K bounds, mobile memory, recovery and fallback.');
