import fs from 'node:fs';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {makeIndexes,validPoint} from '../src/commons-core.js';
import {ticketSignMeshes} from '../app/seoul-ticket-signs.js';

const resource=file=>new URL('../public'+file,import.meta.url);
const read=name=>JSON.parse(fs.readFileSync(resource('/data/commons/'+name+'.json'),'utf8'));
const ix=makeIndexes(read('hall'),read('architecture'),read('custom'))['2F'];
const meshes=ticketSignMeshes();
const machine=meshes.find(m=>m.image?.endsWith('/machine.webp'));
assert.equal(machine.positions.length,12*12,'both banks of six station terminals');
let faces=0,length=0,samples=0;
for(const {positions,uv,image} of meshes){
  if(image){
    const meta=await sharp(fs.readFileSync(resource(image))).metadata();
    assert(!meta.exif&&!meta.xmp&&!meta.iptc);
  }
  for(let i=0;i<positions.length;i+=12){
    const [a,b,c,d]=[0,3,6,9].map(k=>positions.slice(i+k,i+k+3));
    if(image?.endsWith('/side-panel.webp')){
      const width=Math.hypot(b[0]-a[0],b[2]-a[2]),height=d[1]-a[1];
      const span=uv[i/12*8+2]-uv[i/12*8];
      assert(Math.abs(width/height-3*span)<.00003);
      if(faces)assert(Math.abs(a[2]+length-31.44)<.0001);
      faces++;length+=a[2]-b[2];
    }
    if(Math.min(a[1],b[1],c[1],d[1])>1.8)continue;
    for(let u=0;u<=120;u++)for(let v=0;v<=32;v++){
      const point=k=>a[k]+(b[k]-a[k])*u/120+(d[k]-a[k])*v/32;
      if(point(1)>1.8)continue;
      const x=point(0),z=point(2);samples++;
      assert(!validPoint(ix,x,z),'Display overlaps floor at '+[x,z]);
    }
  }
}
assert.equal(faces,3);
assert(length>16.7);
console.log('PASS: 12 terminals; '+length.toFixed(2)+' m continuous side display, '+samples+' walkable-area checks');
