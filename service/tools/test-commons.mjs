import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import sharp from 'sharp';
import hall from '../public/data/commons/hall.json' with {type:'json'};
import architecture from '../public/data/commons/architecture.json' with {type:'json'};
import custom from '../public/data/commons/custom.json' with {type:'json'};
import {TRAIN_MATES,TRAIN_MATES_WEST_ENTRANCE} from '../app/seoul-train-mates.js';
import {SPAWN,walkIndex,makeIndexes,validPoint,groundAt,traversable,slide,pathTo,nearestCell,relocationNode,routeAcross,directedConnections,travelDuration,sampleTravel} from '../src/commons-core.js';
const baseIndexes=Object.fromEntries(['2F','3F'].map(floor=>[floor,walkIndex(hall.walk,[],floor)])),indexes=makeIndexes(hall,architecture,custom),baseIndex=baseIndexes['2F'],ix=indexes['2F'];assert(validPoint(baseIndex,0,0));assert.equal(hall.walk.points.length,3762);assert.equal(hall.facades.length,59);assert.equal(hall.facilities.length,61);assert(!JSON.stringify(hall).includes('sales_krw'));
assert(fs.statSync('public/data/commons/hall-atlas.webp').size<1_000_000);assert(fs.statSync('public/data/commons/hall.json').size<1_000_000);
assert.equal(hall.walk.floors.filter(f=>f==='2F').length,3137);assert.equal(hall.walk.floors.filter(f=>f==='3F').length,625);assert.equal(new Set(hall.walk.pointIds).size,hall.walk.points.length);assert.equal(new Set(hall.facilities.map(f=>f.id)).size,61);
for(const floor of ['2F','3F']){const metadata=hall.floors[floor],index=indexes[floor],spawn=metadata.spawn;assert(validPoint(index,spawn[0],spawn[2]));assert.equal(groundAt(index,spawn[0],spawn[2]),spawn[1]);assert.equal(index.nodes.length,metadata.pointCount);assert(index.nodes.every(i=>hall.walk.floors[i]===floor));assert.equal(relocationNode(hall,indexes,metadata.spawnPointId).floor,floor);}
assert(groundAt(indexes['3F'],0,0)-groundAt(ix,0,0)>6,'overlapping x/z cells preserve their distinct floor heights');assert.equal(relocationNode(hall,indexes,'unknown-node'),null);assert.deepEqual(pathTo(ix,hall.floors['2F'].spawnNode,hall.floors['3F'].spawnNode),[],'same-floor routes cannot silently switch storeys');
const interFloorRoute=routeAcross(hall,indexes,'2F',...SPAWN,'3F',0,0);assert(interFloorRoute&&interFloorRoute.connections.length>0);assert(interFloorRoute.connections.every(c=>hall.connections.some(source=>source.id===c.id)));assert.equal(hall.connections.length,10);
for(const connection of hall.connections){for(const endpoint of [connection.from,connection.to]){assert(validPoint(indexes[endpoint.floor],endpoint.point[0],endpoint.point[2]));assert.equal(relocationNode(hall,indexes,hall.walk.pointIds[endpoint.node]).node,endpoint.node,'every registered floor-link endpoint remains outside solid bodies');}const variants=directedConnections(hall).filter(c=>c.id===connection.id);assert.equal(variants.length,connection.direction==='both'?2:1);}
// Use the actual source-box polygons in isolated navigation fixtures. Actual hall
// grid nodes already exclude these interiors, so fixtures ensure the solid rule
// also rejects future nodes placed inside a body instead of relying on missing cells.
const polygonArea=polygon=>Math.abs(polygon.reduce((sum,p,i)=>{const q=polygon[(i+1)%polygon.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
for(const floor of ['2F','3F']){
 const footprints=custom.footprintsByFloor[floor];assert.equal(footprints.length,custom.totals.footprintPolygons[floor]);assert(footprints.length>0);for(const polygon of footprints){assert(polygon.length>=3);assert(polygon.every(p=>p.length===2&&p.every(Number.isFinite)));assert(polygonArea(polygon)>0);}
 const polygon=[...footprints].sort((a,b)=>polygonArea(b)-polygonArea(a))[0],center=polygon.reduce((sum,p)=>[sum[0]+p[0]/polygon.length,sum[1]+p[1]/polygon.length],[0,0]),height=hall.floors[floor].height,id='SOLID-INTERIOR-'+floor,fixture={floors:{[floor]:{height}},walk:{step:2,points:[[center[0],height,center[1]]],edges:[[]],floors:[floor],pointIds:[id]}};
 const shellOnly=makeIndexes(fixture,{}, {...custom,footprintsByFloor:{}}),filled=makeIndexes(fixture,{},custom);assert(validPoint(shellOnly[floor],...center),'the actual body centre lies beyond its thin boundary lines');assert(relocationNode(fixture,shellOnly,id));assert(!validPoint(filled[floor],...center),'filled source boxes reject an interior coordinate');assert.equal(relocationNode(fixture,filled,id),null,'a registered node inside an actual solid body cannot be a relocation destination');
}
// TRAIN MATES is an open shell. Check its real photographed west doorway and
// interior against the custom collision data with a dense isolated walk fixture;
// this tests the shell without claiming the original hall grid covers its interior.
const trainAsset=custom.assets.find(a=>a.id===TRAIN_MATES.id),westPhoto=custom.photos.find(p=>p.id==='TRAIN-MATES-LEFT-S01'),frontPhoto=custom.photos.find(p=>p.id==='TRAIN-MATES-FRONT-S01:body');assert(trainAsset&&westPhoto&&frontPhoto);
const doorFraction=(TRAIN_MATES.depth/2-TRAIN_MATES_WEST_ENTRANCE.centerY)/TRAIN_MATES.depth,west=westPhoto.positions,door=[west[0]+(west[3]-west[0])*doorFraction,west[2]+(west[5]-west[2])*doorFraction],inward=[(frontPhoto.positions[3]-frontPhoto.positions[0])/TRAIN_MATES.width,(frontPhoto.positions[5]-frontPhoto.positions[2])/TRAIN_MATES.width],outsideDoor=door.map((v,i)=>v-inward[i]*.6),insideDoor=door.map((v,i)=>v+inward[i]*.8);
const step=.25,trainPoints=[],trainRows=new Map();for(let x=-64;x<=-50;x+=step)for(let z=-3;z<=7;z+=step){trainRows.set(Math.round(x/step)+','+Math.round(z/step),trainPoints.length);trainPoints.push([x,0,z]);}
const trainEdges=trainPoints.map(p=>{const edges=[];for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++){if(!dx&&!dz)continue;const n=trainRows.get((Math.round(p[0]/step)+dx)+','+(Math.round(p[2]/step)+dz));if(n!==undefined)edges.push(n);}return edges;}),trainIndex=walkIndex({step,points:trainPoints,edges:trainEdges},custom.barriersByFloor['2F'],'2F',custom.footprintsByFloor['2F']);
for(const point of [door,outsideDoor,insideDoor,[trainAsset.position[0],trainAsset.position[2]]])assert(validPoint(trainIndex,...point),'actual TRAIN MATES doorway and open interior are not filled as a bounding box');assert(traversable(trainIndex,outsideDoor,insideDoor),'source doorway remains open across the actual wall plane');
const approved=JSON.parse(fs.readFileSync('public/data/jury-frozen/approved-facades.json','utf8')).replacements.filter(r=>r.is_active&&r.review_status==='approved'&&['2F','3F'].includes(r.slot.floor)),coverage=hall.facadeCoverage,facadeAliases=new Set(hall.facades.map(f=>f.alias));
assert.equal(approved.length,59);assert.equal(coverage.approvedRows,approved.length);assert.equal(facadeAliases.size,59);assert.equal(coverage.includedRows,59);assert.equal(coverage.included2F,hall.facades.filter(f=>f.floor==='2F').length);assert.equal(coverage.included3F,hall.facades.filter(f=>f.floor==='3F').length);
assert.deepEqual(coverage.noSurface,[],'every approved facade has either an explicit, recovered or approved-dimension surface');assert.equal(coverage.explicitRows+coverage.sourceRecoveredRows+coverage.slotDimensionRows,approved.length);
assert.deepEqual(coverage.outsideBounds,[]);assert.deepEqual([...facadeAliases].sort(),approved.map(r=>r.slot.slot_alias).sort(),'all 59 approved facades are restored exactly once');
const legacy=JSON.parse(fs.readFileSync('public/data/commons/hall-legacy-surfaces.json','utf8'));assert.equal(legacy.schema,2);assert.equal(Object.keys(legacy.sourceCounts).length,coverage.sourceRecoveredRows);
for(const [alias,counts] of Object.entries(legacy.sourceCounts)){assert(Number.isInteger(counts.expected)&&counts.expected>0);assert.equal(counts.recovered,counts.expected,alias+' preserves the complete original source component');assert.equal(legacy.surfaces[alias].length,counts.expected);assert(/^[a-f0-9]{20}$/.test(counts.signature));}
assert.equal(hall.facades.find(f=>f.alias==='F02WL072-S16').indices.length/3,4);assert.equal(hall.facades.find(f=>f.alias==='F02WL072-S17').indices.length/3,2);
const facadeDetails=new Set();let facadeDetailBytes=0;
for(const f of hall.facades){
 assert(f.positions.length%3===0&&f.positions.every(Number.isFinite));assert.equal(f.uv.length,f.positions.length/3*2);assert(f.uv.every(v=>Number.isFinite(v)&&v>=0&&v<=1));assert(f.indices.length%3===0&&f.indices.every(i=>Number.isInteger(i)&&i>=0&&i<f.positions.length/3));assert.equal(f.detailUV.length,f.uv.length);assert(f.detailUV.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 const detail=f.detailImage;assert(/^\/data\/commons\/facades\/[a-f0-9]{32}\.webp$/.test(detail.url));const file=fs.readFileSync('public'+detail.url),metadata=await sharp(file).metadata();assert.equal(file.length,detail.bytes);assert.equal(metadata.width,detail.width);assert.equal(metadata.height,detail.height);assert(metadata.width<=1536&&metadata.height<=1024);
 if(!facadeDetails.has(detail.url)){facadeDetails.add(detail.url);facadeDetailBytes+=file.length;}
}
assert.equal(facadeDetails.size,59,'each visible approved facade has its near-detail image');assert(facadeDetailBytes<3_000_000);assert.deepEqual(hall.visibleBounds,architecture.bounds);
// The observed shell is bounded, renderable and belongs to this exact lightweight hall.
assert.equal(architecture.hallVersion,hall.version);assert.deepEqual(architecture.origin,hall.origin);assert.equal(architecture.bounds.length,6);assert(architecture.bounds.every(Number.isFinite));
const binary=fs.readFileSync('public'+architecture.url),atlas=fs.readFileSync('public'+architecture.texture),atlasMetadata=await sharp(atlas).metadata();
assert.equal(binary.length,architecture.totals.binaryBytes);assert(binary.length<8_000_000);assert(architecture.totals.visibleTriangles<=180_000);assert.equal(architecture.groups.length,16);assert.equal(architecture.schema,2);assert(architecture.models.some(m=>m.model==='F02WD001'),'the source WD window type is retained in the full station');
assert(!architecture.models.some(m=>m.model==='F03FC025'),'the retired 3F evacuation map is absent from the Commons shell');
assert(architecture.models.some(m=>m.model==='F03FC009'),'the separate 3F emergency exit sign is retained');
assert.equal(atlas.length,architecture.atlas.bytes);assert(atlas.length<2_000_000);assert.equal(atlasMetadata.width,architecture.atlas.width);assert.equal(atlasMetadata.height,architecture.atlas.height);assert(atlasMetadata.width<=2048&&atlasMetadata.height<=2048);assert(architecture.atlas.gpuBytesWithMipmaps<24_000_000);
assert.equal(architecture.version,createHash('sha256').update(binary).update(atlas).update(JSON.stringify({metadata:architecture.groups,barriers:architecture.barriers,barriersByFloor:architecture.barriersByFloor})).digest('hex').slice(0,12),'geometry, texture and both floors\' collision versions must agree');
assert.equal(architecture.detailVersion,createHash('sha256').update(JSON.stringify(architecture.detailPages)).digest('hex').slice(0,12));assert(fs.statSync('public/data/commons/architecture.json').size<1_000_000,'near-detail ranges keep the full imported manifest compact');
for(const required of ['columns','roof','floors'])assert(architecture.groups.some(g=>g.kind===required),'observed shell includes '+required);
let renderedTriangles=0;
for(const group of architecture.groups){
 assert.equal(group.name,group.floor+':'+group.kind);assert(['2F','3F','4F','RF'].includes(group.floor));assert.equal(group.roofContext,!['2F','3F'].includes(group.floor));
 for(const attribute of ['positions','uv','indices']){const descriptor=group[attribute];assert(Number.isInteger(descriptor.byteOffset)&&descriptor.byteOffset>=0&&descriptor.byteOffset%4===0);assert(Number.isInteger(descriptor.count)&&descriptor.count>0);assert(descriptor.byteOffset+descriptor.count*4<=binary.length);}
 assert.equal(group.positions.count,group.vertexCount*3);assert.equal(group.uv.count,group.vertexCount*2);assert.equal(group.indices.count,group.triangleCount*3);renderedTriangles+=group.triangleCount;
 for(let n=0;n<group.positions.count;n++){const value=binary.readFloatLE(group.positions.byteOffset+n*4),axis=n%3;assert(Number.isFinite(value));assert(value>=architecture.bounds[axis]-.002&&value<=architecture.bounds[axis+3]+.002,'actual vertices stay inside the declared scene bounds');}
 for(let n=0;n<group.uv.count;n++){const value=binary.readFloatLE(group.uv.byteOffset+n*4);assert(Number.isFinite(value)&&value>=0&&value<=1);}
 for(let n=0;n<group.indices.count;n++)assert(binary.readUInt32LE(group.indices.byteOffset+n*4)<group.vertexCount,'all triangles reference existing vertices');
}
assert.equal(renderedTriangles,architecture.totals.visibleTriangles);assert.deepEqual(architecture.barriers,[]);assert.equal(architecture.totals.barrierSegments,0);assert.equal(architecture.totals.totalBarrierSegments,Object.values(architecture.barriersByFloor).reduce((sum,lines)=>sum+lines.length,0));
for(const floor of ['2F','3F']){assert.equal(architecture.barrierHeights[floor],hall.floors[floor].height+1);assert.equal(architecture.barriersByFloor[floor].length,architecture.totals.barrierSegmentsByFloor[floor]);assert(architecture.barriersByFloor[floor].length>0);for(const barrier of architecture.barriersByFloor[floor]){assert.equal(barrier.length,4);assert(barrier.every(Number.isFinite));for(let n=0;n<4;n++)assert(barrier[n]>=architecture.bounds[n%2?2:0]-.002&&barrier[n]<=architecture.bounds[n%2?5:3]+.002);}}
const groupsByName=new Map(architecture.groups.map(g=>[g.name,g])),claimed=new Map(architecture.groups.map(g=>[g.name,new Uint8Array(g.indices.count)])),detailIds=new Set();let detailBytes=0,detailTriangles=0;
for(const page of architecture.detailPages){
 assert(!detailIds.has(page.id));detailIds.add(page.id);assert(/^\/data\/commons\/detail\/[a-f0-9]{24}\.webp$/.test(page.url));assert.equal(page.bounds.length,4);assert(page.bounds.every(Number.isFinite));assert(page.bounds[0]<=page.bounds[2]&&page.bounds[1]<=page.bounds[3]);assert(page.tile.left>=0&&page.tile.top>=0&&page.tile.size>0&&page.tile.left+page.tile.size<=architecture.atlas.width&&page.tile.top+page.tile.size<=architecture.atlas.height);
 const file=fs.readFileSync('public'+page.url),metadata=await sharp(file).metadata();assert.equal(file.length,page.bytes);assert.equal(metadata.width,page.width);assert.equal(metadata.height,page.height);assert(metadata.width<=1024&&metadata.height<=1024);detailBytes+=file.length;const partGroups=new Set();
 for(const part of page.parts){
  assert.equal('indices' in part,false,'the manifest stores compact index-buffer ranges');assert(!partGroups.has(part.group));partGroups.add(part.group);const group=groupsByName.get(part.group);assert(group);let previousEnd=-1;
  for(const [offset,count] of part.ranges){
   assert(Number.isInteger(offset)&&offset>=0&&offset%3===0);assert(Number.isInteger(count)&&count>0&&count%3===0);assert(offset>previousEnd&&offset+count<=group.indices.count);previousEnd=offset+count-1;detailTriangles+=count/3;
   for(let n=offset;n<offset+count;n++){
    assert.equal(claimed.get(group.name)[n],0,'a source triangle belongs to exactly one near-detail page');claimed.get(group.name)[n]=1;
    const i=binary.readUInt32LE(group.indices.byteOffset+n*4),x=binary.readFloatLE(group.positions.byteOffset+i*12),z=binary.readFloatLE(group.positions.byteOffset+i*12+8);assert(i<group.vertexCount);assert(x>=page.bounds[0]-.002&&x<=page.bounds[2]+.002&&z>=page.bounds[1]-.002&&z<=page.bounds[3]+.002);
    const u=(binary.readFloatLE(group.uv.byteOffset+i*8)*architecture.atlas.width-page.tile.left)/page.tile.size,v=((1-binary.readFloatLE(group.uv.byteOffset+i*8+4))*architecture.atlas.height-page.tile.top)/page.tile.size;assert(u>=-.0001&&u<=1.0001&&v>=-.0001&&v<=1.0001,'base atlas UVs invert into the original image without cropping');
   }
  }
 }
}
assert.equal(detailIds.size,architecture.detailStats.pages);assert.equal(detailBytes,architecture.detailStats.bytes);assert(detailBytes<10_000_000);assert.equal(detailTriangles,architecture.detailStats.triangles);assert.equal(detailTriangles,architecture.totals.texturedTriangles,'near-detail ranges cover every original-image triangle exactly once');
const blocked=[999,999];assert(!validPoint(baseIndex,...blocked));assert(!traversable(baseIndex,[0,0],blocked));assert.deepEqual(slide(baseIndex,0,0,999,999),[0,0]);
assert(validPoint(ix,...SPAWN));const start=nearestCell(ix,...SPAWN),neighbor=hall.walk.edges[start].find(i=>traversable(ix,SPAWN,[hall.walk.points[i][0],hall.walk.points[i][2]]));assert.notEqual(neighbor,undefined,'spawn has a genuinely traversable exit');const point=hall.walk.points[neighbor];assert(pathTo(ix,start,neighbor).length===2);assert(traversable(ix,SPAWN,[point[0],point[2]]));
function findBarrierCrossing(index,base,lines){
 for(const [ax,az,bx,bz] of lines){
  const dx=bx-ax,dz=bz-az,length=Math.hypot(dx,dz);if(length<.01)continue;
  for(const fraction of [.5,.25,.75])for(const offset of [.3,.5,.75]){
   const x=ax+dx*fraction,z=az+dz*fraction,from=[x-dz/length*offset,z+dx/length*offset],to=[x+dz/length*offset,z-dx/length*offset];
   if(validPoint(index,...from)&&validPoint(index,...to)&&traversable(base,from,to)&&!traversable(index,from,to))return {from,to};
  }
 }
}
const barrierCrossing=findBarrierCrossing(ix,baseIndex,architecture.barriersByFloor['2F']);
assert(barrierCrossing,'observed geometry blocks travel through intermediate walls even when both endpoints are walkable');
const sourceGeometryIndexes=makeIndexes(hall,architecture),additionalCollisionCases=[];
const upperBarrierCrossing=findBarrierCrossing(indexes['3F'],baseIndexes['3F'],architecture.barriersByFloor['3F']);assert(upperBarrierCrossing,'upper-floor source geometry has its own collision slice');additionalCollisionCases.push({floor:'3F',kind:'upper source geometry',...upperBarrierCrossing});
for(const floor of ['2F','3F']){const crossing=findBarrierCrossing(indexes[floor],sourceGeometryIndexes[floor],custom.barriersByFloor[floor]);assert(crossing,'new '+floor+' structures add collisions beyond the original geometry');additionalCollisionCases.push({floor,kind:'approved custom structures',...crossing});}

// Collision and travel decisions belong to local navigation. The public
// station receives display positions only, never breadcrumbs or game actions.
for(const {floor,from,to,kind} of [{floor:'2F',kind:'source',...barrierCrossing},...additionalCollisionCases]){
 const [x,z]=slide(indexes[floor],...from,to[0]-from[0],to[1]-from[1]);
 assert(Math.hypot(x-to[0],z-to[1])>.01,kind+' must block a wall crossing');
 assert(traversable(indexes[floor],from,[x,z]),kind+' must leave a safe slide');
}
// An endpoint can be walkable while the straight line to it crosses a missing edge/wall.
let curved;
for(const target of ix.nodes){
 const end=hall.walk.points[target];if(Math.hypot(end[0]-SPAWN[0],end[2]-SPAWN[1])>=18||traversable(ix,SPAWN,[end[0],end[2]]))continue;
 const route=pathTo(ix,start,target);if(route.length<3||route.length>32)continue;
 let length=0,segmentsValid=true;
 for(let k=1;k<route.length;k++){const from=[route[k-1][0],route[k-1][2]],to=[route[k][0],route[k][2]];length+=Math.hypot(to[0]-from[0],to[1]-from[1]);if(!traversable(ix,from,to))segmentsValid=false;}
 if(segmentsValid&&length<18){curved={end,route:route.map(p=>[p[0],p[2]]),length};break;}
}
assert(curved,'the hall fixture must contain a valid detour around a non-traversable straight line');

assert(!traversable(ix,SPAWN,curved.route.at(-1)));
for(const [i,to] of curved.route.entries()){
 if(!i)continue;
 const from=curved.route[i-1];
 const via=slide(ix,...from,to[0]-from[0],to[1]-from[1]);
 assert(Math.hypot(via[0]-to[0],via[1]-to[1])<.002,'a legal detour must remain traversable');
}
const remoteNode=ix.nodes.map(i=>relocationNode(hall,indexes,hall.walk.pointIds[i])).find(n=>n&&Math.abs(n.point[0])>100);
assert(remoteNode,'full-floor navigation is not truncated by the old 100-metre limit');
const directed=directedConnections(hall);
for(const link of hall.connections){
 const reverse=directed.find(c=>c.id===link.id&&c.from.floor===link.to.floor);
 if(link.direction==='both')assert.deepEqual(reverse.actualpath,[...link.actualpath].reverse());
 else assert.equal(reverse,undefined,'forward-only travel cannot be reversed');
}
for(const c of directed){
 const path=c.actualpath;
 const length=path.reduce((sum,p,i)=>sum+(i?Math.hypot(...p.map((v,k)=>v-path[i-1][k])):0),0);
 const durationMs=travelDuration(path);
 assert(Math.abs(durationMs-Math.max(2500,Math.min(9000,length/3.4*1000)))<=1);
 for(const rate of [1,2,4]){
  const travel={path,durationMs:durationMs/rate};
  const xyz=t=>{const p=sampleTravel(travel,t*travel.durationMs);return [p.x,p.y,p.z];};
  assert.deepEqual(xyz(0),path[0]);
  assert(xyz(1).every((v,i)=>Math.abs(v-path.at(-1)[i])<1e-6));
  let prev=xyz(0);
  for(let i=1;i<=60;i++){
   const next=xyz(i/60);
   assert(Math.hypot(...next.map((v,j)=>v-prev[j]))<=length/60+1e-6);
   prev=next;
  }
 }
}
// Keep the main suite's server bundle and API regressions in npm test:commons.
await build({entryPoints:['server/commons.js'],bundle:true,write:false,format:'esm',platform:'node',logLevel:'silent'});
await import('./test-commons-lounge.mjs');
console.log('서울역 구조·아틀라스 예산·층별 충돌·우회 경로·방향별 층간 이동 및 공용 접속 검증 완료');
