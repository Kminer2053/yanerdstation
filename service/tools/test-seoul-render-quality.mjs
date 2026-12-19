import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderProfile} from '../app/seoul-render-quality.js';

const pc={cores:10,memory:16,ratio:2},phone={...pc,touch:true,ratio:3};
assert.deepEqual(renderProfile(1130,538,pc),{grade:2,scale:1.28});
assert.deepEqual(renderProfile(393,528,phone),{grade:1,scale:1.35});
assert.equal(renderProfile(393,528,{...phone,memory:4}).grade,0);
assert.equal(renderProfile(1130,538,{...pc,cores:4}).grade,0);
for(const device of [pc,phone]){
  const levels=[0,1,2].map(stress=>renderProfile(1920,1080,{...device,stress}));
  assert.ok(levels[0].scale>levels[1].scale&&levels[1].scale>levels[2].scale);
  assert.equal(levels[2].grade,0);
}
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
console.log('PASS: desktop/mobile lighting budgets, pressure steps and animated single-primitive commuter meshes.');
