import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createFloorViewControl, floorView, insideHall, hallShell, hallShellRules} from '../app/seoul-floor-view.js';

const file=name=>readFileSync(new URL('../'+name,import.meta.url));
const view=(floor,overrides={})=>floorView({site:'S202103',floor,paired:true,...overrides});
for(const floor of ['2F','3F']){
  const pair=view(floor);
  assert.deepEqual(pair.floors,['2F','3F']);
  assert(pair.active && pair.available && !pair.translucent);
  assert.deepEqual(view(floor,{paired:false}),{floors:[floor],active:false,available:true,translucent:false});
  for(const override of [{site:'S201801'},{placement:true}]){
    const v=view(floor,override);
    assert.deepEqual(v.floors,[floor]);
    assert(!v.active&&!v.available);
  }
}
for(const floor of ['1F','B1','4F'])assert.deepEqual(view(floor).floors,[floor]);
for(const requested of [['3F'],['1F','2F'],['2F','3F'],['B1','1F','2F','3F']]){
  const route=view('2F',{requested});
  assert.deepEqual(route.floors,requested);
  assert.equal(route.translucent,requested.length>1);
  assert(!route.active&&!route.available);
}

// Exercise the exact control and both user actions without opening a server.
const oldDocument=globalThis.document;
try {
  globalThis.document={createElement:()=>({
    attrs:{},dataset:{},children:[],
    setAttribute(k,v){this.attrs[k]=v;},
    append(child){this.children.push(child);},
    addEventListener(type,fn){this[type]=fn;}
  })};
  let node,selected;
  const draw=createFloorViewControl({before(el){node=el;}},value=>{selected=value;draw(view('2F',{paired:value}));});
  draw(view('2F'));
  assert.equal(node.hidden,false);
  assert.deepEqual(node.children.map(b=>b.attrs['aria-pressed']),['false','true']);
  node.children[0].click(); assert.equal(selected,false);
  assert.deepEqual(node.children.map(b=>b.attrs['aria-pressed']),['true','false']);
  node.children[1].click(); assert.equal(selected,true);
  draw(view('1F')); assert.equal(node.hidden,true);
}finally{if(oldDocument)globalThis.document=oldDocument;else delete globalThis.document;}

// The two levels overlap horizontally but keep their original vertical separation.
const hall=JSON.parse(file('public/data/commons/hall.json'));
const samples=hall.walk.points.filter(([x,,z])=>x===12&&z===12).map(p=>p[1]).sort((a,b)=>a-b);
assert(samples.length===2&&samples[1]-samples[0]>6&&samples[1]-samples[0]<6.3);
const shell=JSON.parse(file('public/data/commons/architecture.json'));
const buffer=file('public/data/commons/architecture.bin');
for(const [level,model] of hallShell){
  assert(shell.groups.some(g=>g.floor===level&&g.models.includes(model)&&
    ['roof','walls','floors','columns'].includes(g.kind)));
}
assert.equal(new Set(hallShell.map(e=>e.join('/'))).size,21);
assert(hallShellRules.every(([key,show])=>show&&key.includes('${MODEL_NAME}')&&key.includes('${FLOOR}')));
for(const h of [36.19+1.65,42.32+1.65])assert(insideHall(h));
assert(!insideHall(47));assert(insideHall(47,true));assert(!insideHall(47.45,true));
assert(!insideHall(240,true));assert(!insideHall(28));
for(const floor of view('2F').floors){
  const group=shell.groups.find(g=>g.floor===floor&&g.kind==='floors');
  const coords=new Float32Array(buffer.buffer,buffer.byteOffset+group.positions.byteOffset,group.positions.count);
  const heights=[...coords].filter((v,i)=>i%3===1);
  assert(Math.abs(Math.max(...heights)-hall.floors[floor].height)<.06);
}
const source=file('app/app.js').toString();
assert.equal(source.match(/await createPlatform111\(/g)?.length,1);
assert.match(source,/if\(view.translucent\)styleDefinition.color/);
assert.match(source,/markerFloors\(\).*\[state.floor\]/);
console.log('서울역 입체·단층 전환, 경로·관리 계층 분리, 바닥 높이, 플랫폼111 단일 렌더 검증 통과');
