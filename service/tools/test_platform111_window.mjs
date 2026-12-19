import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {ticketSignMeshes} from '../app/seoul-ticket-signs.js';
import {
  PLATFORM111 as panel, PLATFORM111_SURFACES as surfaces, platform111Spans,
  platform111SurfaceCenter, platform111VisibleOnFloor, isPlatform111Slot,
} from '../app/seoul-platform111.js';

const near=(a,b,eps=1e-8)=>assert(Math.abs(a-b)<eps,`${a} != ${b}`);
assert.equal(panel.length,111);
assert.equal(panel.height,5.5);
assert.equal(panel.floor,'2F');
assert.deepEqual(panel.visibleFloors,['2F','3F']);
assert.deepEqual(surfaces.map(s=>[s.id,s.start,s.end]),[['media-ribbon',0,92],['departures-panel',92,111]]);
assert.deepEqual(['B1','1F','2F','3F','4F'].map(platform111VisibleOnFloor),[false,false,true,true,false]);

const spans=surfaces.flatMap(surface=>{
  const spans=platform111Spans(surface);
  near(spans[0].start,surface.start);
  near(spans.at(-1).end,surface.end,1e-5);
  assert(platform111SurfaceCenter(surface).every(Number.isFinite));
  assert(isPlatform111Slot({site_id:panel.site,slot_key:surface.slotKey}));
  assert(isPlatform111Slot({site_id:panel.site,slot_alias:surface.alias}));
  return spans;
});
near(spans.reduce((s,p)=>s+p.physicalLength,0),panel.length,1e-5);
for(let i=1;i<spans.length;i++){
  spans[i].a.forEach((v,k)=>near(v,spans[i-1].b[k]));
  near(spans[i].start,spans[i-1].end);
}
const app=fs.readFileSync(new URL('../app/app.js',import.meta.url),'utf8');
assert.equal(app.match(/await createPlatform111\(/g)?.length,1);
assert.doesNotMatch(app,/createPlatform111Window|platform111Window|window-3F/);
assert.match(app,/PLATFORM111\.visibleFloors\.some\(visibleFloor\)/);
assert.match(app,/platform111\?\.setVisible\(platform111Visible\)/);
assert.match(app,/platform111\?\.setReplacements\(vworld.approvedReplacements\)/);
assert.match(app,/visibleFloor\(OPENING_GUARDRAIL\.floor\)/);

// A second copy on the old 3F window bank put station walls between the
// terrace and the departure cards. Check the actual station geometries.
const read=name=>fs.readFileSync(new URL('../public/data/commons/'+name,import.meta.url));
const architecture=JSON.parse(read('architecture.json'));
const bytes=read('architecture.bin');
const hall=JSON.parse(read('hall.json'));
const custom=JSON.parse(read('custom.json'));
const groups=architecture.groups.map(g=>({
  name:g.name,
  positions:new Float32Array(bytes.buffer,bytes.byteOffset+g.positions.byteOffset,g.positions.count),
  indices:new Uint32Array(bytes.buffer,bytes.byteOffset+g.indices.byteOffset,g.indices.count),
}));
groups.push(...ticketSignMeshes().map(g=>({...g,name:'ticket-surround'})),...custom.groups.filter(g=>g.kind!=='glass'),...hall.facades,
  {name:'ceiling',positions:hall.ceilings.flat(2),indices:hall.ceilings.flat(1).map((_,i)=>i)});
const wall=new T.MeshBasicMaterial({side:T.DoubleSide});
const meshes=groups.map(({name,positions,indices})=>{
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  g.setIndex(Array.from(indices));g.computeBoundingSphere();
  const m=new T.Mesh(g,wall);m.name=name;m.updateMatrixWorld();return m;
});
const ray=new T.Raycaster();
const targets=platform111Spans(panel.tids).flatMap(({a,b})=>
  [.1,.5,.9].flatMap(t=>[.05,.5,.95].map(v=>new T.Vector3(
    a[0]+(b[0]-a[0])*t-hall.origin.east0,
    a[2]+(b[2]-a[2])*t+panel.height*v-hall.origin.up0,
    hall.origin.north0-a[1]-(b[1]-a[1])*t
  )))
);
const viewpoints=[[12,1.7,8],[12,1.7,14],[10,1.7,20],[12,1.7,16],[2,7.716,6],[2,7.716,12],[12,7.716,6],[12,7.732,10],[12,7.732,12]];
const counts=[];
for(const at of viewpoints){
  const eye=new T.Vector3(...at);
  const hits=[];
  for(const point of targets){
    ray.set(eye,point.clone().sub(eye).normalize());
    ray.far=point.distanceTo(eye)-.002;
    const hit=ray.intersectObjects(meshes,false)[0];
    if(hit){
      // Standing well back on the far left, the real 3F rail crosses
      // the *bottom edge*. No obstruction by old advertising is acceptable.
      if(at[0]===2&&at[2]===6){
        assert(hit.point.z>13&&hit.point.z<14&&hit.point.y<7.3&&point.y<4.5);
        assert(/^3F:(solid|details)/.test(hit.object.name));
      }
      hits.push(hit.object.name);
    }
  }
  counts.push({at,visible:targets.length-hits.length,total:targets.length,blocked:hits});
}
for(const mesh of meshes)mesh.geometry.dispose();
wall.dispose();
console.log(JSON.stringify({physicalLength:panel.length,spanCount:spans.length,departures:counts}));
for(const {at,total,visible} of counts){
  const rail=at[0]===2&&at[2]===6;
  assert(total-visible<=(rail?3:0),'Check departure screen visibility '+at.join(','));
}
