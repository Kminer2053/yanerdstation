// node tools/build-commons-architecture.mjs /path/to/catalog-workspace --passage [--check]
// Reuse the station's original glTF triangle positions and *unwrapped* UVs.
// This is display geometry. The clipped base shell still owns collision,
// picking, shadows, movement bounds and the multiplayer room version.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

const steel=new Set(['F01PL003','F01PL004','F01PL005','F01MV017','F01MV018','F01MV020','F02PL002','F03PL001','F03CL001','F03CL008','F03CL009','F03CL010']);
const fabric=new Set(['F01MV005','F01MV010','F01FL006','F01FL008','F02CL008','F03CL002','F03CL003','F01CL002','F02FC089','F02FC090','F02FC016']);
const dir='public/data/commons/';
const key=point=>point.map(x=>Math.round(1000*x)).join(',');
export function createPassagePack(){
 const parts=new Map(),sourceModels=new Set();
 const includes=model=>steel.has(model)||fabric.has(model);
 const below=(floor,model)=>floor==='1F'&&includes(model);
 // The same column series also supports the ticket hall. Leave those bays
 // and the separate AEDs outside this passage in their original groups.
 const inDeck=(model,points)=>includes(model)&&points.some(p=>p[2]>(steel.has(model)?60:model==='F02FC016'?52:0));
 function add(model,xyz,uv,tex){
   if(!inDeck(model,xyz))return;
   const type=steel.has(model)?'steel':model;
   if(!parts.has(type))parts.set(type,{type,tex,vertices:new Map(),xyz:[],uv:[],faces:new Set(),index:[]});
   const part=parts.get(type);
   if(type!=='steel')assert.equal(tex?.key,part.tex?.key,model);
   sourceModels.add(model);
   for(let j=1;j<xyz.length-1;j++){
     const face=[0,j,j+1],keys=face.map(i=>key(xyz[i]));
     const k=keys.slice().sort().join('|');
     if(part.faces.has(k)||new Set(keys).size<3)continue;
     part.faces.add(k);
     for(const i of face){
       const st=type==='steel'?[]:uv[i];
       assert(st?.every(Number.isFinite),model);
       const id=key(xyz[i])+'|'+st.map(v=>v.toFixed(6)).join(',');
       if(!part.vertices.has(id)){
         part.vertices.set(id,part.vertices.size);
         part.xyz.push(...xyz[i].map(v=>Math.round(v*1000)/1000));
         part.uv.push(...st);
       }
       part.index.push(part.vertices.get(id));
     }
   }
 }
 function write(groups,check){
   const meta=JSON.parse(fs.readFileSync(dir+'architecture.json','utf8'));
   const old=fs.readFileSync(dir+'architecture.bin');
   const replaced={},pages=new Map(),chunks=[],meshes=[];
   function save(file,bytes,root=dir){
     if(check)assert(fs.readFileSync(root+file).equals(bytes),file+' needs rebuilding');
     else fs.writeFileSync(root+file,bytes);
   }
   // Validate the index offsets against the exact published shell. The
   // renderer can swap only these groups and leave every other face intact.
   for(const group of groups.values()){
     const data=meta.groups.find(g=>g.name===group.name);
     if(!data)continue;
     assert.equal(group.faces.length*3,data.indices.count,group.name);
     const ranges=[];
     for(const [i,f] of group.faces.entries()){
       if(!inDeck(f.model,f.points))continue;
       for(let j=0;j<3;j++){
         const offset=data.positions.byteOffset+12*old.readUInt32LE(data.indices.byteOffset+4*(i*3+j));
         assert.equal(key(f.points[j]),key([0,4,8].map(d=>old.readFloatLE(offset+d))),f.model);
       }
       const r=ranges.at(-1);
       if(r&&r[0]+r[1]===i*3)r[1]+=3;else ranges.push([i*3,3]);
       if(!steel.has(f.model)&&!pages.has(f.model)){
         const page=meta.detailPages.find(p=>p.parts.some(q=>q.group===group.name&&q.ranges?.some(([start,n])=>i*3>=start&&i*3<start+n)));
         if(page)pages.set(f.model,page.url);
       }
     }
     if(ranges.length)replaced[group.name]=ranges;
   }
   let offset=0;
   function append(array){
     const start=offset,b=Buffer.from(array.buffer);
     chunks.push(b);offset+=b.length;
     if(offset%4){chunks.push(Buffer.alloc(2));offset+=2;}
     return start;
   }
   for(const part of parts.values()){
     const {type,tex,xyz,uv,index,vertices}=part;
     assert(vertices.size<=65535);
     let url=pages.get(type);
     if(type!=='steel'&&!url){
       const ext=tex.file.endsWith('.png')?'png':'jpg';
       assert(tex.file.endsWith('.'+ext));
       const file='passage-'+type+'.'+ext;
       save(file,fs.readFileSync(tex.file));
       url='/data/commons/'+file;
     }
     meshes.push({type,url,count:vertices.size,position:append(new Float32Array(xyz)),
       uv:uv.length?append(new Float32Array(uv)):null,indices:append(new Uint16Array(index)),length:index.length});
   }
   assert.equal(sourceModels.size,steel.size+fabric.size);
   const bytes=Buffer.concat(chunks);
   const version=createHash('sha256').update(bytes).digest('hex').slice(0,12);
   const manifest={version,shell:meta.version,attribution:meta.attribution,models:[...sourceModels].sort(),replaced,meshes};
   save('passage.bin',bytes);
   save('commons-passage.json',Buffer.from(JSON.stringify(manifest)),'src/');
   console.log(JSON.stringify({bytes:bytes.length,version,meshes:meshes.map(m=>[m.type,m.length/3,m.url])}));
 }
 return {includes,add,write,below};
}
