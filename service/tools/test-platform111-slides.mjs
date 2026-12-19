// Regression coverage for the fixed, independent photographs in both viewers.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {PLATFORM111_MEDIA} from '../app/platform111-slides.js';
import {PLATFORM111 as config,approvedPanelImages,createPlatform111} from '../app/seoul-platform111.js';
import {createCommonsScreens} from '../src/commons-screens.js';
import './build-commons-screens.mjs';

const {media,tids}=config;
assert.equal(PLATFORM111_MEDIA.images['2F'],'/assets/seoul-platform111/station-media.webp');
assert.equal(PLATFORM111_MEDIA.images['3F'],PLATFORM111_MEDIA.images['2F']);
assert.equal(PLATFORM111_MEDIA.departures,'/assets/seoul-platform111/station-tids.webp');
assert.match(PLATFORM111_MEDIA.creditHtml,/실시간 정보가 아닙니다/);
assert.equal(config.observedAt,'2026-09-11');
for(const name of ['app/seoul-platform111.js','app/platform111-slides.js','src/commons-screens.js']){
  const text=fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.doesNotMatch(text,/acquirePlatform(Slides|Film)|photo-panorama|message\.webp|setTimeout|setInterval|\.mp4|\.webm/);
}

// Match explicit aliases as well as the historic hashed keys. Inconsistent
// identity, repeated ad URLs and drafts must never reach the right-hand panel.
const ad={slot_key:media.slotKey,image_url:'/images/ad.webp?a=1'};
const board={slot_key:tids.slotKey,image_url:'/images/timetable.webp'};
const resolve=updates=>approvedPanelImages(updates)[tids.id];
assert.equal(approvedPanelImages([ad])[media.id],ad.image_url);
assert.equal(resolve([ad]),'');
assert.equal(resolve([ad,board]),board.image_url);
assert.equal(resolve([{...board,slot_key:tids.alias,slot:{site_id:config.site,slot_alias:tids.alias}}]),board.image_url);
assert.equal(resolve([{...board,slot:{slot_alias:media.alias}}]),'');
assert.equal(resolve([{...board,slot:{target_surface_id:media.id}}]),'');
assert.equal(resolve([{...board,slot:{site_id:'wrong'}}]),'');
assert.equal(resolve([{...board,is_active:false}]),'');
assert.equal(resolve([{...board,review_status:'draft'}]),'');
assert.equal(resolve([{...board,image_url:media.image}]),'');
assert.equal(resolve([ad,{...board,image_url:'/images/ad.webp?a=2'}]),'');

// A small in-memory Cesium fixture exercises the actual geometry and the
// asynchronous approval callbacks without a remote imagery or map connection.
class Obj {constructor(fields){Object.assign(this,fields)}}
class Collection {
  items=[];
  add(value){this.items.push(value);return value}
  remove(value){this.items=this.items.filter(o=>o!==value)}
}
const C={
  Cartesian3:class extends T.Vector3{
    static fromDegrees(...p){return new this(...p)}
    static subtract(x,y,out){return out.subVectors(x,y)}
    static cross(x,y,out){return out.crossVectors(x,y)}
    static normalize(x,out){return out.copy(x).normalize()}
  },
  Transforms:{eastNorthUpToFixedFrame:()=>null},
  Matrix4:class{
    static multiplyByPoint(m,p,out){return out.copy(p)}
    static multiply(){}
    static fromRotationTranslation(){}
    static getMatrix3(){}
  },
  Matrix3:class{static fromRotationZ(){}},
  Quaternion:{fromRotationMatrix:()=>null},
  PrimitiveCollection:Collection,CustomDataSource:class{entities=new Collection()},
  GeometryAttribute:Obj,Geometry:Obj,GeometryInstance:Obj,Entity:Obj,Primitive:Obj,
  Material:class{constructor({fabric}){this.uniforms=fabric.uniforms}},
  MaterialAppearance:class extends Obj{static MaterialSupport={}},
  BoundingSphere:{fromPoints:()=>null},Color:{fromCssColorString:v=>v},
  ComponentDatatype:{},PrimitiveType:{},ShadowMode:{},
};
const viewer={scene:{primitives:new Collection(),requestRender(){}},dataSources:new Collection()};
assert.equal(await createPlatform111(C,viewer,'another-station'),null);
const cesium=await createPlatform111(C,viewer,config.site);
const materials=new Map();
for(const primitive of cesium.collection.items){
  const id=primitive.geometryInstances.id.properties.targetSurfaceId;
  materials.set(id,primitive.appearance.material.uniforms);
}
assert.equal(materials.size,2);
const left=materials.get(media.id),right=materials.get(tids.id);
assert.equal(left.image,media.image);
assert.equal(right.image,tids.image);
const pending=[],realImage=globalThis.Image;
globalThis.Image=class{constructor(){pending.push(this)}naturalWidth=1800;naturalHeight=522};
try{
  cesium.setVisible(false);assert.equal(cesium.collection.show,false);
  cesium.setVisible(true);assert.equal(cesium.collection.show,true);
  cesium.setReplacements([ad]);pending[0].onload();
  assert.equal(left.image.src,ad.image_url);assert.equal(right.image,tids.image);
  cesium.setReplacements([ad,board]);
  const stale=pending.at(-1);
  cesium.setReplacements([ad]);
  stale.onload();assert.equal(right.image,tids.image);
  cesium.setReplacements([board]);
  const tooWide=pending.at(-1);
  tooWide.naturalWidth=4096;tooWide.naturalHeight=245;tooWide.onload();
  assert.equal(right.image,tids.image);
  cesium.setReplacements([]);cesium.setReplacements([board]);
  pending.at(-1).onload();assert.equal(right.image.src,board.image_url);
  cesium.setReplacements([ad]);pending.at(-1).onerror();
  assert.equal(left.image,media.image);assert.equal(right.image,tids.image);
  cesium.setReplacements([ad]);const late=pending.at(-1);
  cesium.destroy();cesium.destroy();late.onload();
  assert.equal(left.image,media.image);
  assert.equal(viewer.dataSources.items.length+viewer.scene.primitives.items.length,0);
}finally{
  if(realImage)globalThis.Image=realImage;else delete globalThis.Image;
}

// Exercise real Three meshes with offline texture handles. A floor change
// must not move either surface or switch it to an advertising texture.
const scene=new T.Scene();
const origin={east0:-4,north0:60,up0:8.98928};
const previous=T.TextureLoader.prototype.loadAsync;
const loaded=[],released=[];
T.TextureLoader.prototype.loadAsync=async url=>{
  const texture=new T.Texture();
  texture.name=url;texture.addEventListener('dispose',()=>released.push(url));loaded.push(url);
  return texture;
};
try{
  const panel=await createCommonsScreens(scene,{origin});
  assert.equal(scene.children.length,2);
  assert.deepEqual(loaded,[media.image,tids.image]);
  for(const floor of ['2F','3F','1F','3F','2F']){
    panel.setVisibility(floor);
    for(const [index,mesh] of panel.meshes.entries()){
      const surface=[media,tids][index];
      assert.equal(mesh.visible,floor!=='1F');
      assert.equal(mesh.name,'');assert.equal(mesh.userData.assetId,config.id);
      assert.equal(mesh.userData.surfaceId,surface.id);
      assert.equal(mesh.material.map.name,surface.image);
      const {uv,position}=mesh.geometry.attributes;
      assert.equal(uv.getX(0),0);assert.equal(uv.getX(uv.count-2),1);
      const source=cesium.collection.items.filter(p=>p.geometryInstances.id.properties.targetSurfaceId===surface.id);
      assert.equal(position.count,source.length*4);
      for(let i=0;i<position.count;i++){
        const attr=source[Math.floor(i/4)].geometryInstances.geometry.attributes;
        const [x,y,z]=attr.position.values.slice(i%4*3,i%4*3+3);
        assert.ok(Math.abs(position.getX(i)-(x-origin.east0))<1e-5);
        assert.ok(Math.abs(position.getY(i)-(z-origin.up0))<1e-5);
        assert.ok(Math.abs(position.getZ(i)-(origin.north0-y))<1e-5);
        assert.ok(Math.abs(uv.getX(i)-attr.st.values[(i%4)*2])<1e-6);
        assert.equal(uv.getY(i),attr.st.values[(i%4)*2+1]);
      }
    }
  }
  panel.dispose();panel.dispose();
  assert.equal(scene.children.length,0);assert.deepEqual(released,loaded);
  T.TextureLoader.prototype.loadAsync=function(url){
    if(url===tids.image)throw Error('missing departure image');
    return Promise.resolve(new T.Texture());
  };
  await assert.rejects(createCommonsScreens(scene,{origin}),/missing departure/);
  assert.equal(scene.children.length,0);
}finally{T.TextureLoader.prototype.loadAsync=previous}
console.log('PASS: two field photos, no playback, Cesium/Three coordinates and UVs match, isolated approvals, reset and disposal.');
