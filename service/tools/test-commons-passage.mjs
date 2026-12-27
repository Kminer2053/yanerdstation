import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,statSync} from 'node:fs';
import * as T from 'three';
import {outsideRanges,passageDetails} from '../src/commons-passage.js';
import pack from '../src/commons-passage.json' with {type:'json'};
import shell from '../public/data/commons/architecture.json' with {type:'json'};

const bytes=readFileSync('public/data/commons/passage.bin');
assert.equal(pack.shell,shell.version);
assert.equal(pack.version,createHash('sha256').update(bytes).digest('hex').slice(0,12));
const mismatch={...shell,version:'older'};
assert.equal(passageDetails(mismatch),mismatch);
const filtered=passageDetails(shell);
assert.equal(filtered.groups,shell.groups);
assert.deepEqual(outsideRanges([[0,12],[15,9]],[[3,3],[9,9]]),[[0,3],[6,3],[18,6]]);
for(const [name,cuts] of Object.entries(pack.replaced)){
  const group=shell.groups.find(g=>g.name===name);
  const total=group.indices.count;
  const kept=outsideRanges([[0,total]],cuts);
  assert.equal([...cuts,...kept].reduce((a,[,n])=>a+n,0),total);
  for(const page of filtered.detailPages)for(const part of page.parts){
    if(part.group===name&&part.ranges)assert.deepEqual(outsideRanges(part.ranges,cuts),part.ranges);
  }
}

let added=bytes.length;
const meshes=[],material=new T.MeshBasicMaterial({side:T.DoubleSide});
for(const m of pack.meshes){
  const pos=new Float32Array(bytes.buffer,bytes.byteOffset+m.position,3*m.count);
  const index=new Uint16Array(bytes.buffer,bytes.byteOffset+m.indices,m.length);
  assert(pos.every(Number.isFinite)&&index.every(i=>i<m.count),m.type);
  assert(m.length>0&&m.length%3===0,m.type);
  if(m.url){
    const size=statSync('public'+m.url).size;
    if(m.url.includes('/passage-'))added+=size;
    const uv=new Float32Array(bytes.buffer,bytes.byteOffset+m.uv,m.count*2);
    assert(uv.every(Number.isFinite),m.type);
    if(/^F03CL00[23]$/.test(m.type))assert(uv.some(v=>v>2),'Keep repeated panel UVs');
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeBoundingBox();
  const {min,max}=g.boundingBox;
  if(m.type==='F02CL008')assert(min.y>10.2&&max.y>11.6&&min.z<40&&max.z>78);
  if(m.type==='F01FL008')assert(max.y < -8&&max.z>250);
  const mesh=new T.Mesh(g,material);
  mesh.name=m.type;meshes.push(mesh);
}
assert(added<1600000);
// From the concourse, progressively raise the sight line over tracks 7/8.
const eye=new T.Vector3(2.8,1.76,55);
for(const [height,expected] of [[5,'steel'],[8,'steel'],[11,'F03CL002'],[20,'F02CL008']]){
  const aim=new T.Vector3(3,height,95).sub(eye).normalize();
  const hit=new T.Raycaster(eye,aim).intersectObjects(meshes,false)[0];
  assert.equal(hit?.object.name,expected,'line of sight at '+height);
}
console.log('Passage geometry, sight lines and material coverage OK.',added,'new bytes');
