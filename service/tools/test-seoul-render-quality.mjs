import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderProfile,createRenderQuality} from '../app/seoul-render-quality.js';

const pc={cores:10,memory:16,ratio:2},phone={cores:4,memory:4,touch:true,ratio:3};
assert.deepEqual(renderProfile(1130,538,pc),{grade:2,scale:1.65});
assert.deepEqual(renderProfile(393,852,phone),{grade:1,scale:1.35});
assert.deepEqual(renderProfile(393,852,{...phone,level:6}),{grade:2,scale:3});
for(const [w,h] of [[393,852],[1130,538],[1920,1080],[3840,2160],[8192,1024]]){
  let last={grade:0,scale:0};
  for(let level=0;level<=6;level++){
    const p=renderProfile(w,h,{...phone,level});
    assert(p.grade>=last.grade&&p.scale>=last.scale);
    assert(p.scale>0&&p.scale<=3);
    assert(w*h*p.scale**2<=4500000&&Math.max(w,h)*p.scale<=4096);
    last=p;
  }
}

// Simulate each actual draw with a controlled clock. No wall-time sleeps,
// physical display or network are needed for the adaptation tests.
let now=0,onResize;
globalThis.performance={now:()=>now};
globalThis.document=new EventTarget();document.hidden=false;
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{hardwareConcurrency:4,deviceMemory:4}});
globalThis.devicePixelRatio=3;
globalThis.ResizeObserver=class {
  constructor(fn){onResize=fn;}
  observe(){}
  disconnect(){onResize=null;}
};
function hook(){
  const handlers=new Set();
  return {addEventListener(fn){handlers.add(fn);return ()=>handlers.delete(fn);},
    fire(){handlers.forEach(fn=>fn());},get size(){return handlers.size;}};
}
const canvas={clientWidth:393,clientHeight:852,dataset:{}};
const scene={canvas,preRender:hook(),postRender:hook()};
const viewer={scene,resolutionScale:1};
let ready=false;
const quality=createRenderQuality(viewer,{ready:()=>ready});
function draw(seconds,interval=16.67,cost=6){
  const stop=now+seconds*1000;
  while(now<stop){
    now+=interval-cost;scene.preRender.fire();
    now+=cost;scene.postRender.fire();
  }
}
function visibility(hidden){
  document.hidden=hidden;
  document.dispatchEvent(new Event('visibilitychange'));
}

draw(10);
assert.equal(quality.grade,1,'no upgrades while tiles are loading');
ready=true;
draw(14);
assert.equal(quality.grade,2);
assert.equal(canvas.dataset.seoulLight,'full');
assert.equal(viewer.resolutionScale,3,'native phone resolution');
draw(1.2,65);
assert.equal(viewer.resolutionScale,3,'short stalls do not degrade quality');
visibility(true);
draw(20,100);
visibility(false);
now+=120000;draw(.2);
assert.equal(viewer.resolutionScale,3,'background and resume do not cause demotion');
draw(11,65,21);
assert.equal(quality.grade,0,'persistent overload reduces expensive lighting');
assert.equal(viewer.resolutionScale,.75);
draw(4);
assert.equal(viewer.resolutionScale,.75,'cooldown prevents a quick rebound');
draw(25);
assert.equal(viewer.resolutionScale,3,'full recovery after sustained headroom');
ready=false;
canvas.clientWidth=3840;canvas.clientHeight=2160;onResize();draw(.1);
assert(3840*2160*viewer.resolutionScale**2<=4500000);
ready=true;
canvas.clientWidth=393;canvas.clientHeight=852;onResize();draw(.1);
assert.equal(viewer.resolutionScale,3);
devicePixelRatio=2;draw(.1);
assert.equal(viewer.resolutionScale,2,'a density change without resize is respected');
quality.dispose();
assert.equal(scene.preRender.size+scene.postRender.size,0);
assert.equal(onResize,null);
assert.equal(canvas.dataset.seoulLight,undefined);
assert.equal(viewer.resolutionScale,1);

viewer.useBrowserRecommendedResolution=false;
const capped=createRenderQuality(viewer);
draw(12,33.33,25);
assert.equal(capped.grade,1,'a busy renderer at 30 fps has no spare capacity');
draw(18,33.33,6);
assert.equal(capped.grade,2,'a steady 30 Hz display can still reach full lighting');
assert.equal(viewer.resolutionScale,1,'the renderer already multiplies by device DPR');
capped.dispose();

devicePixelRatio=1;
const single=createRenderQuality(viewer);
draw(4);
assert.equal(single.grade,2);
assert.equal(viewer.resolutionScale,1);
draw(4,40);
assert.equal(single.grade,1,'skip identical 1x profiles under pressure');
draw(15);
assert.equal(single.grade,1,'a failed promotion backs off for longer');
draw(10);
assert.equal(single.grade,2,'the failed promotion can be retried');
single.dispose();

for(let i=0;i<4;i++){
  const model=readFileSync(new URL('../public/assets/walk-crowd/person-'+i+'.glb',import.meta.url));
  assert.equal(model.toString('ascii',0,4),'glTF');
  assert.equal(model.readUInt32LE(8),model.byteLength);
  assert.ok(model.byteLength<60000);
  const g=JSON.parse(model.toString('utf8',20,20+model.readUInt32LE(12)));
  assert.equal(g.meshes[0].primitives.length,1);
  const part=g.meshes[0].primitives[0],attrs=part.attributes;
  const vertexCount=g.accessors[attrs.POSITION].count;
  for(const name of ['NORMAL','JOINTS_0','WEIGHTS_0','COLOR_0'])assert.equal(g.accessors[attrs[name]].count,vertexCount);
  assert.ok(vertexCount<1100);
  assert.ok(g.accessors[part.indices].count<=1600*3);
  assert.equal(g.skins[0].joints.length,13);
  assert.ok(g.animations[0].channels.length);
  for(const v of g.bufferViews)assert.ok(v.byteOffset+v.byteLength<=g.buffers[0].byteLength);
}
console.log('PASS: adaptive lighting, native DPR, draw pressure, cooldown, resume, recovery, buffer caps and animated commuter meshes.');
