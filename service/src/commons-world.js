import {createWalkCamera} from './commons-walk-camera.js';
import {createCommonsQuality} from './commons-render-quality.js';
import {travelLighting} from './commons-environment.js';
import {createPassage,passageDetails} from './commons-passage.js';
import {createHorizon} from './commons-horizon.js';
import {createFittingLens} from './commons-fitting.js';
import {createEntryPortrait} from './commons-welcome.js';
import {createLight} from './station-light.js';
import {createTicketSigns} from './commons-ticket-signs.js';
import * as T from 'three';
import {validPoint,nearestCell,routeAcross} from './commons-core.js';
import {createDetailStreaming} from './commons-textures.js';
import {createCommonsScreens} from './commons-screens.js';
import {createCustomWorld} from './commons-custom.js';
import {createConnectionMarkers} from './commons-connections.js';
import {createCameraCollision} from './commons-camera-collision.js';
import {createAvatarBatch} from './commons-avatars.js';
import {captureCommonsFrame,hidePhotoGuides} from './commons-photo.js';
import {createRouteDisplay} from './commons-route-display.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function geometry(positions,uv,indices){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(indices)g.setIndex(Array.isArray(indices)?indices:new T.BufferAttribute(indices,1));g.computeVertexNormals();return g;}
function pattern(ceiling=false){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const c=canvas.getContext('2d');c.fillStyle=ceiling?'#d7d9d2':'#c8c9bd';c.fillRect(0,0,512,512);
 const n=ceiling?10:6,s=512/n;c.strokeStyle=ceiling?'#bfc5bf':'#abb4aa';c.lineWidth=1;
 for(let i=0;i<n;i++){c.beginPath();c.moveTo(i*s,0);c.lineTo(i*s,512);c.stroke();c.beginPath();c.moveTo(0,i*s);c.lineTo(512,i*s);c.stroke();}
 if(ceiling){const glow=c.createRadialGradient(256,256,10,256,256,100);glow.addColorStop(0,'#ffffff');glow.addColorStop(.4,'#f5fcff');glow.addColorStop(1,'#d7d9d200');c.fillStyle=glow;c.fillRect(156,156,200,200);c.fillStyle='#97a4a0';c.fillRect(228,228,56,56);c.fillStyle='#fcffff';c.fillRect(233,233,46,46);}
 else{for(let i=0;i<1100;i++){const x=(i*137.3)%512,y=(i*83.67)%512;c.fillStyle=i%2?'#fff1':'#5361520e';c.fillRect(x,y,1.5,1.5);}c.strokeStyle='#d4d6c9';c.lineWidth=5;c.strokeRect(0,0,512,512);}
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;return texture;
}
function skyCanvas(sunset=false){
 const c=document.createElement('canvas');c.width=1024;c.height=512;const ctx=c.getContext('2d'),g=ctx.createLinearGradient(0,0,0,512);
 g.addColorStop(0,sunset?'#586a8b':'#71abd0');g.addColorStop(.55,sunset?'#ebbe9c':'#d1e6ec');g.addColorStop(1,sunset?'#f0d8b7':'#ecf0e7');ctx.fillStyle=g;ctx.fillRect(0,0,1024,512);
 for(let i=0;i<32;i++){const x=(i*193.7)%1024,y=110+(i*53)%160;const cloud=ctx.createRadialGradient(x,y,2,x,y,90);cloud.addColorStop(0,sunset?'#ffedda66':'#ffffff88');cloud.addColorStop(1,'#ffffff00');ctx.fillStyle=cloud;ctx.save();ctx.translate(0,y*.5);ctx.scale(1,.5);ctx.fillRect(x-95,y-95,190,190);ctx.restore();}
 return c;
}
export async function createCommonsWorld({host,hall,architecture,custom,indexes,onFacility,onPosition,onError,onStats}){
 let currentFloor='2F',index=indexes[currentFloor];
 const mobile=matchMedia('(max-width:760px), (pointer:coarse)').matches;
 const renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
 const quality=createCommonsQuality({mobile,hdr:renderer.extensions.has('EXT_color_buffer_float'),cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,
   maxTextureSize:Math.min(renderer.capabilities.maxTextureSize,renderer.getContext().getParameter(renderer.getContext().MAX_RENDERBUFFER_SIZE))});
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;host.append(renderer.domElement);
 const scene=new T.Scene();scene.background=new T.Color('#dce7e4');scene.fog=new T.Fog('#dce7e4',140,500);
 const camera=new T.PerspectiveCamera(58,1,.07,1200),look=new T.Vector3(),desired=new T.Vector3();camera.position.set(18,19,26);look.set(0,.8,0);camera.lookAt(look);
 const ambient=new T.HemisphereLight('#f5faf4','#9d9581',2.4),sun=new T.DirectionalLight('#fff4db',2.1);sun.position.set(-20,40,8);scene.add(ambient,sun);
 // Blend once per change of sunlight, without adding a per-pixel shader pass.
 const daySky=skyCanvas(),eveningSky=skyCanvas(true);
 const blendCanvas=document.createElement('canvas');
 blendCanvas.width=daySky.width;blendCanvas.height=daySky.height;
 const blend=blendCanvas.getContext('2d'),skyMap=new T.CanvasTexture(blendCanvas);
 skyMap.colorSpace=T.SRGBColorSpace;
 let skyWarmth=-1;
 const horizon=createHorizon(skyMap);scene.add(horizon.sky);
 const floorTexture=pattern(),floor=new T.Mesh(new T.PlaneGeometry(hall.extent[2]-hall.extent[0]+15,hall.extent[3]-hall.extent[1]+15),new T.MeshStandardMaterial({map:floorTexture,roughness:.92,color:'#dce0d5'}));floor.rotation.x=-Math.PI/2;floor.position.set((hall.extent[0]+hall.extent[2])/2,-.025,(hall.extent[1]+hall.extent[3])/2);floorTexture.repeat.set((hall.extent[2]-hall.extent[0]+15)/3.6,(hall.extent[3]-hall.extent[1]+15)/3.6);scene.add(floor);
 const ceilingPositions=hall.ceilings.flat(2),ceilingUV=hall.ceilings.flatMap(t=>t.flatMap(p=>[p[0]/6,p[2]/6]));
 const roof=new T.Mesh(geometry(ceilingPositions,ceilingUV),new T.MeshBasicMaterial({map:pattern(true),side:T.DoubleSide,color:'#f6f7ed',toneMapped:false}));scene.add(roof);
 const pavement=new T.InstancedMesh(new T.BoxGeometry(1.95,.012,1.95),new T.MeshStandardMaterial({color:'#d6d8c9',roughness:1,transparent:true,opacity:.26}),hall.walk.points.length),dummy=new T.Object3D();
 hall.walk.points.forEach((p,i)=>{dummy.position.set(p[0],p[1]-.012,p[2]);dummy.rotation.set(0,0,0);dummy.scale.set(1,1,1);dummy.updateMatrix();pavement.setMatrixAt(i,dummy.matrix);});scene.add(pavement);
 const pointCloud=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({color:'#498e77',size:3,sizeAttenuation:false,transparent:true,opacity:.75,depthWrite:false}));scene.add(pointCloud);
 // Load the merged two-floor architectural shell without original tile payloads.
 const shellResponse=await fetch(architecture.url+'?v='+architecture.version);if(!shellResponse.ok)throw Error('서울역 건축 형상을 불러오지 못했어요.');const shellBytes=await shellResponse.arrayBuffer(),shells=[];
 const architectureTexture=architecture.texture?await new T.TextureLoader().loadAsync(architecture.texture+'?v='+architecture.version):null;if(architectureTexture){architectureTexture.colorSpace=T.SRGBColorSpace;architectureTexture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());}
 for(const group of architecture.groups){const positions=new Float32Array(shellBytes,group.positions.byteOffset,group.positions.count),indices=new Uint32Array(shellBytes,group.indices.byteOffset,group.indices.count),uv=group.uv?new Float32Array(shellBytes,group.uv.byteOffset,group.uv.count):null,material=new T.MeshStandardMaterial({...group.material,map:uv?architectureTexture:null,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1,depthWrite:!group.material.transparent});const g=geometry(positions,uv,indices);if(group.kind==='floors'){const tileUV=[];for(let i=0;i<positions.length;i+=3)tileUV.push(positions[i]/3.6/floorTexture.repeat.x,positions[i+2]/3.6/floorTexture.repeat.y);g.setAttribute('uv',new T.Float32BufferAttribute(tileUV,2));material.map=floorTexture;material.color.set('#dce0d5');}const mesh=new T.Mesh(g,material);mesh.name=group.name;mesh.userData={floor:group.floor,kind:group.kind,roofContext:group.roofContext};scene.add(mesh);shells.push(mesh);}
 const texture=await new T.TextureLoader().loadAsync(hall.atlas+'?v='+hall.version);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
 const shops=[];for(const floor of Object.keys(hall.floors)){const positions=[],uv=[],triangles=[],pickIds=[];for(const f of hall.facades.filter(f=>f.floor===floor)){const offset=positions.length/3;positions.push(...f.positions);uv.push(...f.uv);triangles.push(...f.indices.map(i=>i+offset));for(let i=0;i<f.indices.length/3;i++)pickIds.push(f.facilityId);}const mesh=new T.Mesh(geometry(positions,uv,triangles),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));mesh.renderOrder=2;mesh.userData={floor,pickIds};scene.add(mesh);shops.push(mesh);}
 const actors=createAvatarBatch(scene,{onChange:()=>dirty=true}),ray=new T.Raycaster(),pointer=new T.Vector2();
 let lastTick=null,entry=null,entryDraw=-10,fitting=null;
 const routeDisplay=createRouteDisplay(scene);let overview=true,overviewZoom=1,dirty=true,distance=3.72,disposed=false,lastStats=0,renderCount=0,frames=0,lastActorState='',snapCamera=false;
 const obscured=new Set();
 function inView(p){
   if(p.floor&&p.floor!==currentFloor)return false;
   if(p.self||overview)return true;
   // Keep the guide at the actual mission point, but never draw a head
   // through the lens. Different enter/exit radii avoid blinking at turns.
   const distance=Math.hypot(p.x-camera.position.x,p.z-camera.position.z);
   const near=p.npc?(options.first?1.02:2.15):.94;
   if(distance<near+(obscured.has(p.id)?.25:0)){
     obscured.add(p.id);return false;
   }
   obscured.delete(p.id);return true;
 }
 const savedEye=new T.Vector3(),savedRotation=new T.Quaternion();
 const sight=new T.Vector3(),projected=new T.Vector3(),detailRayEnd=new T.Vector3(),detailRayHit=new T.Vector3();let detailFocus=null,detailFocusAt=-10;
 const customWorld=await createCustomWorld({scene,custom,onChange:()=>dirty=true});
 const passage=createPassage({scene,shells,architecture,renderer,onChange:()=>dirty=true});
 const details=createDetailStreaming({scene,renderer,hall:{...hall,facades:[...hall.facades,...custom.photos]},architecture:passageDetails(architecture),shells,mobile,onChange:()=>dirty=true});
 const screens=await createCommonsScreens(scene,hall,()=>dirty=true);
 const signs=await createTicketSigns(scene);
 let scenery=false;
 const options={quality:'auto',period:'auto',crowd:true,first:false};
 const skyTint=new T.Color(),skyDay=new T.Color(0xffffff),skyNight=new T.Color(0x152747);
 let lighting,minute=-1;
 function updateLighting(force=false){
   const now=Date.now(),stamp=Math.floor(now/60000);
   if(!force&&minute===stamp)return;
   minute=stamp;
   lighting=travelLighting(options.period,now);
   if(force||options.period==='auto'){
     if(skyWarmth!==lighting.warmth){
       skyWarmth=lighting.warmth;
       blend.globalAlpha=1;blend.drawImage(daySky,0,0);
       if(skyWarmth){blend.globalAlpha=skyWarmth;blend.drawImage(eveningSky,0,0)}
       skyMap.needsUpdate=true;
     }
     horizon.update(lighting,skyTint.copy(skyDay).lerp(skyNight,lighting.darkness));
     dirty=true;
   }
 }
 updateLighting(true);
 const style=createLight({scene,camera,renderer,shells,shops,pavement,roof,floor,ambient,sun,customWorld,hall,indexes,screens,signs},quality.low);
 let lastDraw=-10;
 renderer.info.autoReset=false;
 function draw(time,self,photo=false){
   renderer.info.reset();
   horizon.view(overview,quality.low);
   passage.update(camera,overview,lighting);
   const guides=(scenery||fitting)?scene.children.filter(o=>o.visible&&(o.name==='walking-route'||o.name.startsWith('commons-connection-'))):[];
   for(const guide of guides)guide.visible=false;
   try{
     style.draw(time,{classic:overview,lighting,grade:quality.level,low:quality.low,floorId:currentFloor,crowd:options.crowd,self,photo,portrait:!!(entry||fitting)&&!photo});
   }finally{for(const guide of guides)guide.visible=true}
   lastDraw=time;
 }
 const markers=createConnectionMarkers(scene,hall);
 const walkCamera=createWalkCamera();
 const cameraCollision=createCameraCollision([...shells,roof,...shops,...customWorld.meshes],{maxDistance:25});
 actors.setProductTexture('/assets/commons/guunran-sai-package.png','/assets/commons/guunran-sai-can.png').catch(()=>{});
 const ceilingAt=(x,z,min)=>{let height=Infinity;for(const [a,b,c] of hall.ceilings){if(Math.min(a[1],b[1],c[1])<min)continue;const det=(b[2]-c[2])*(a[0]-c[0])+(c[0]-b[0])*(a[2]-c[2]);if(Math.abs(det)<1e-8)continue;const u=((b[2]-c[2])*(x-c[0])+(c[0]-b[0])*(z-c[2]))/det,v=((c[2]-a[2])*(x-c[0])+(a[0]-c[0])*(z-c[2]))/det;if(u>=0&&v>=0&&u+v<=1)height=Math.min(height,u*a[1]+v*b[1]+(1-u-v)*c[1]);}return height;};
 const applyVisibility=()=>{signs.setVisibility(currentFloor,overview);roof.visible=!overview&&currentFloor==='2F';floor.visible=!overview||currentFloor==='2F';pavement.visible=false;pointCloud.visible=overview;for(const mesh of shells)mesh.visible=!overview||mesh.userData.floor===currentFloor&&mesh.userData.kind!=='roof';for(const mesh of shops)mesh.visible=!overview||mesh.userData.floor===currentFloor;customWorld.setVisibility(currentFloor,overview);markers.setFloor(currentFloor,overview);screens.setVisibility?.(currentFloor,overview);routeDisplay.setFloor(currentFloor,overview);pointCloud.geometry.dispose();pointCloud.geometry=new T.BufferGeometry().setFromPoints(index.nodes.filter(i=>{const p=hall.walk.points[i];return validPoint(index,p[0],p[2]);}).map(i=>{const p=hall.walk.points[i];return new T.Vector3(p[0],p[1]+.06,p[2]);}));dirty=true;};
 applyVisibility();
 let pixelRatio;
 const resize=()=>{const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
   pixelRatio=window.devicePixelRatio;
   const ratio=quality.ratio(w,h,pixelRatio);
   const canvas=renderer.domElement;
   if(canvas.width!==Math.floor(w*ratio)||canvas.height!==Math.floor(h*ratio)||renderer.getPixelRatio()!==ratio){
     renderer.setDrawingBufferSize(w,h,ratio);
   }
   const aniso=Math.min([2,4,8,8][quality.level],renderer.capabilities.getMaxAnisotropy());
   for(const t of [texture,architectureTexture,...screens.meshes.map(m=>m.material.uniforms?.imageMap?.value||m.material.map)]){
     if(t&&t.anisotropy!==aniso){t.anisotropy=aniso;t.needsUpdate=true}
   }
   quality.reset();
   camera.aspect=w/h;camera.fov=w<h?(options.first?Math.min(99,Math.max(72,Math.atan(.52/camera.aspect)*360/Math.PI)):72):58;camera.updateProjectionMatrix();dirty=true;};const observer=new ResizeObserver(resize);observer.observe(host);resize();
 // Only change the displayed layers. Leave the walking index and route intact.
 function showStudioFloor(){
   const floor=currentFloor,wasOverview=overview;
   try{currentFloor='2F';overview=false;applyVisibility()}
   finally{currentFloor=floor;overview=wasOverview}
 }
 const resume=()=>{
   quality.reset();lastStats=frames=renderCount=0;
   if(!document.hidden){updateLighting(true);dirty=true}
 };
 document.addEventListener('visibilitychange',resume);
 const contextLost=e=>{e.preventDefault();onError?.('3D 그래픽 연결이 중단되었습니다. 페이지를 다시 열어 주세요.');};renderer.domElement.addEventListener('webglcontextlost',contextLost);
 return {
  fitTraveler(draft){
   if(disposed)return;
   if(draft){
    if(!fitting){
     entry?.light(false);
     fitting=createFittingLens(scene,camera,actors,renderer.domElement);
     if(overview||currentFloor!=='2F')showStudioFloor();
    }
    fitting.update(draft);
   }else if(fitting){
    fitting.dispose();fitting=null;entry?.light(true);
    if(overview||currentFloor!=='2F')applyVisibility();
    quality.reset();snapCamera=true;lastActorState='';
   }
   dirty=true;
  },
  fittingAngle(){return fitting?.angle()??0},
  get canvas(){return renderer.domElement;},
  setProductTexture(url,canUrl){return actors.setProductTexture(url,canUrl);},
  captureFrame(options={}){if(disposed)throw Error('닫힌 공간에서는 사진을 찍을 수 없어요.');const previous=overview;let restoreGuides=()=>{};try{if(previous){overview=false;applyVisibility();}restoreGuides=hidePhotoGuides(scene);return captureCommonsFrame({renderer,scene,camera,actors,...lastTick,...options,renderFrame:()=>draw(lastTick.time,lastTick.self,true),clip:(...args)=>cameraCollision.clip(...args)});}finally{quality.reset();restoreGuides();overview=previous;if(previous)applyVisibility();dirty=true;}},
  setFloor(floor){if(!indexes[floor])return;currentFloor=floor;index=indexes[floor];applyVisibility();snapCamera=true;},
  setOverview(on){if(on)style.reset();overview=on;applyVisibility();if(!on)snapCamera=true;},
  setScenery(on){scenery=on;dirty=true;},
  setDistance(change){if(overview)overviewZoom=clamp(overviewZoom+change*.1,.4,1.8);else distance=clamp(distance+change,2.5,8);dirty=true;},
  frameFacility(size){if(Array.isArray(size)&&size.every(Number.isFinite)){distance=clamp(Math.max(size[0],size[2]*1.5)*.75,5.3,8);snapCamera=true;dirty=true;}},
  get graphics(){return {...options,low:quality.low,grade:quality.level,boost:quality.boost,
    width:renderer.domElement.width,height:renderer.domElement.height,
    periodLabel:lighting.label,seoulTime:lighting.clock.time,autoLabel:lighting.clock.label};},
  setGraphics(patch){
   if(['auto','morning','noon','golden','night'].includes(patch.period)){
     options.period=patch.period;updateLighting(true);quality.reset();
   }
   if(['auto','eco','full'].includes(patch.quality)){
     options.quality=patch.quality;quality.setMode(patch.quality);resize();
   }
   if(typeof patch.first==='boolean'){options.first=patch.first;snapCamera=true;resize()}
   if(typeof patch.crowd==='boolean')options.crowd=patch.crowd;
   dirty=true;
  },
  pick(x,y){const box=renderer.domElement.getBoundingClientRect();pointer.set((x-box.left)/box.width*2-1,-(y-box.top)/box.height*2+1);ray.setFromCamera(pointer,camera);const hit=ray.intersectObjects(shops.filter(m=>m.visible))[0],other=customWorld.pick(ray);if(other&&(!hit||other.distance<hit.distance)){onFacility?.(other.facilityId||'asset:'+other.assetId);return;}if(hit&&hit.object.userData.pickIds[hit.faceIndex]){onFacility?.(hit.object.userData.pickIds[hit.faceIndex]);return;}if(overview){const p=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-hall.floors[currentFloor].height),new T.Vector3());if(p){const n=nearestCell(index,p.x,p.z);if(n>=0&&Math.hypot(hall.walk.points[n][0]-p.x,hall.walk.points[n][2]-p.z)<2.3)onPosition?.(hall.walk.pointIds[n]);}}},
  showRoute(plan){routeDisplay.show(plan);dirty=true;},
  clearRoute(){routeDisplay.clear();dirty=true;},
  routeTo(floor,x,z,facility){if(!facility?.access)return false;const plan=routeAcross(hall,indexes,floor,x,z,facility.floor||floor,facility.access[0],facility.access[2]);if(!plan)return false;routeDisplay.show(plan);dirty=true;return plan;},
  tick({self,people,time,dt,active,opening=false}){
   if(disposed)return;
   if(pixelRatio!==window.devicePixelRatio)resize();
   updateLighting();lastTick={self,people,time};let unsettled=false;
   if(fitting){
    const floor=currentFloor,wasOverview=overview,fov=camera.fov;
    savedEye.copy(camera.position);savedRotation.copy(camera.quaternion);
    try{
     const portrait=fitting.place(time,dt,quality.low,dirty);
     if(!portrait)return;
     currentFloor='2F';overview=false;
     draw(time,portrait);dirty=false;
    }finally{
     currentFloor=floor;overview=wasOverview;
     camera.position.copy(savedEye);camera.quaternion.copy(savedRotation);
     camera.fov=fov;camera.clearViewOffset();
    }
    return;
   }
   if(opening){
    if(!entry)entry=createEntryPortrait(renderer.domElement,p=>actors.height(p),scene);
    const paused=!!document.querySelector('dialog[open]');
    const reduced=entry.reduced();
    // Reserve full frame rate for gameplay. Let a paused scene go idle.
    if(!dirty&&!entry.active()&&(paused||reduced||time-entryDraw<(quality.low?1/20:1/30)-.001))return;
    const portrait=entry.compose(camera,desired,look,self,Math.min(.08,time-entryDraw),paused);
    entryDraw=time;
    camera.position.copy(desired);camera.lookAt(look);
    actors.update([portrait],time);
    draw(time,portrait);dirty=false;
    return;
   }
   if(entry){walkCamera.enter(time);quality.reset();entry.dispose();entry=null;snapCamera=true;dirty=true}
   if(overview){const f=hall.floors[currentFloor],e=f.extent,w=e[2]-e[0],d=e[3]-e[1],cx=(e[0]+e[2])/2,cz=(e[1]+e[3])/2,halfFov=Math.min(camera.fov*Math.PI/360,Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect)),range=Math.hypot(w,d)/2/Math.sin(halfFov)*1.04*overviewZoom;desired.set(.25,.95,.48).normalize().multiplyScalar(range).add(new T.Vector3(cx,f.height,cz));look.set(cx,f.height,cz);}
   else if(options.first&&!self.inTransit){
    const yaw=self.cameraYaw??self.yaw,eye=(self.y||0)+Math.min(1.68,Math.max(1.12,actors.height(self)*.95))+(self.jump||0);
    desired.set(self.x,eye,self.z);
    look.set(self.x+Math.sin(yaw),eye-Math.tan(self.pitch),self.z-Math.cos(yaw));
    snapCamera=true;
   }
   else if(self.inTransit){
    desired.set(self.x,(self.y||0)+1.55,self.z);look.set(self.x+Math.sin(self.yaw)*2,(self.y||0)+1.4,self.z-Math.cos(self.yaw)*2);
   }else{
    const maxD=self.greetingDistance??distance;let d=maxD;const yaw=Number.isFinite(self.cameraYaw)?self.cameraYaw:self.yaw;
    for(let r=.6;r<=maxD;r+=.3){const x=self.x-Math.sin(yaw)*r,z=self.z+Math.cos(yaw)*r;if(!validPoint(index,x,z)){d=Math.max(.6,r-.25);break;}}
    unsettled=walkCamera.place({camera,desired,look,self,time,dt,distance:d,clip:cameraCollision.clip,ceilingAt,snap:snapCamera});
   }
   if(overview||self.inTransit||options.first){
    if(snapCamera)camera.position.copy(desired);
    unsettled=camera.position.distanceToSquared(desired)>.00003;
    camera.position.lerp(desired,Math.min(1,dt*9));
   }
   snapCamera=false;camera.lookAt(look);
   const state=people.map(p=>[p.id,p.floor,p.x.toFixed(3),(p.y||0).toFixed(3),p.z.toFixed(3),p.yaw.toFixed(3),p.pose,p.color,p.character,p.heldItem,p.npcRole,(p.jump||0).toFixed(3)].join(',')).join('|');if(state!==lastActorState){dirty=true;lastActorState=state;}
   const closeCamera=!overview&&Math.hypot(camera.position.x-self.x,camera.position.z-self.z)<1.1;
   for(const id of obscured)if(!people.some(p=>p.id===id))obscured.delete(id);
   const cast=people.filter(p=>inView(p)&&(!p.self||!overview&&!closeCamera));
   const priority=p=>p.self?2:p.npcRole==='staff'?1:0;
   actors.update(cast.sort((a,b)=>priority(b)-priority(a)),time,{camera,grade:quality.level});
   frames++;
   if(!overview&&time-detailFocusAt>=.6){detailFocusAt=time;detailRayEnd.copy(look).sub(camera.position).normalize().multiplyScalar(16).add(camera.position);detailFocus=cameraCollision.clip(camera.position,detailRayEnd,detailRayHit)?{x:detailRayHit.x,y:detailRayHit.y,z:detailRayHit.z}:null;}
   details.update(camera.position,time,overview,currentFloor,self.inTransit,detailFocus,quality.level);markers.update(camera);routeDisplay.update(time);
   const showingDialog=!!document.querySelector('dialog[open]');
   const animate=!overview&&options.crowd&&!showingDialog;
   // Auto measures only continuous play. A deliberate frame cap is reserved
   // for the manual lightweight setting, so faster phones can upgrade again.
   if(quality.sample(time,!overview&&!document.hidden&&!showingDialog&&(active||unsettled||animate)))resize();
   if((active||actors.animating||unsettled||dirty||animate)&&(options.quality!=='eco'||time-lastDraw>.031||time<lastDraw)){
     draw(time,self);renderCount++;dirty=false;
   }
   if(!lastStats)lastStats=time;
   if(time-lastStats>1){const elapsed=time-lastStats;
    onStats?.({fps:Math.round(frames/elapsed),drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,geometries:renderer.info.memory.geometries,renders:Math.round(renderCount/elapsed),detailTextures:details.count(),mobile});lastStats=time;frames=renderCount=0;}
  },
  labels(people){
   if(scenery||fitting)return [];
   const positions=people.map(p=>{
    sight.set(p.x,(p.y||0)+actors.height(p)+.16+(p.jump||0),p.z);
    projected.copy(sight).project(camera);
    const visible=!p.self&&!obscured.has(p.id)&&(!p.floor||p.floor===currentFloor)
      &&projected.z>-1&&projected.z<1&&Math.abs(projected.x)<1&&Math.abs(projected.y)<1
      &&Math.hypot(p.x-camera.position.x,p.z-camera.position.z)<23
      &&(overview||!cameraCollision.clip(camera.position,sight,detailRayHit));
    return {id:p.id,x:(projected.x*.5+.5)*host.clientWidth,y:(-projected.y*.5+.5)*host.clientHeight,visible,npc:p.npc,self:p.self,depth:projected.z};
   });
   // Keep a distant sign from crossing a closer traveller's head.
   for(const label of positions){
    if(!label.visible)continue;
    if(positions.some(front=>front.depth<label.depth&&front.depth>0&&
       (front.visible||(front.self&&!options.first&&!overview))&&
       Math.abs(front.x-label.x)<72&&label.y>front.y-17&&label.y<front.y+92))label.visible=false;
   }
   return positions;
  },
  invalidate(){dirty=true;},
  dispose(){disposed=true;skyMap.dispose();document.removeEventListener('visibilitychange',resume);fitting?.dispose();entry?.dispose();observer.disconnect();passage.dispose();style.dispose();signs.dispose();renderer.domElement.removeEventListener('webglcontextlost',contextLost);routeDisplay.dispose();cameraCollision.dispose();screens.dispose();markers.dispose();customWorld.dispose();details.dispose();actors.dispose();pointCloud.geometry.dispose();pointCloud.material.dispose();scene.traverse(o=>{if(o.isMesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){m.map?.dispose();m.dispose();}}});renderer.dispose();renderer.domElement.remove();},
 };
}
