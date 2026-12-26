import {createConcourse} from './commons-concourse.js';
import {createWindowLight} from './commons-window-light.js';
import {optics} from './commons-optics.js';
import {lightTravelers} from './commons-traveler-light.js';
import {atmosphere,shadows} from './station-atmosphere.js';
import * as T from 'three';
import { surfaceVS,surfaceFS,granite,occluders,daylight } from './station-materials.js';
import { createTravelers,applyTravelFade } from './station-travelers.js';

const fullscreen=/*glsl*/`
varying vec2 tex;
void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const uniform=value=>({value});
export function createLight(ctx, initialLow=false){
  const {scene,camera,renderer,shells,shops,pavement,roof,floor,ambient,sun,customWorld,hall,indexes,screens,signs}=ctx;
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const target=(w,h)=>new T.WebGLRenderTarget(w,h,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true});
  const reflected=new T.PerspectiveCamera(),matrix=new T.Matrix4(),forward=new T.Vector3();
  const originals=new Map(),hidden=new Map(),ground=new Set([floor,...shells.filter(o=>o.userData.kind==='floors')]);
  const maskSources=[...shells.filter(o=>o.userData.kind!=='floors'),...customWorld.meshes,roof];
  const dir=new T.Vector3(.9,1,.57);
  const ribbon=screens.meshes.find(m=>m.userData.surfaceId==='media-ribbon');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const shared={lightField:uniform(null),shadowCenter:uniform(new T.Vector2()),screenLight:uniform(ribbon.material.map),level:uniform(0),inMirror:uniform(false),peopleShadow:uniform(null),night:uniform(0),sunset:uniform(1),sunVector:uniform(dir),passage:uniform(new T.Vector3()),occlusion:uniform(null),stone:uniform(granite()),mirror:uniform(null),polished:uniform(false),reflectionMatrix:uniform(matrix)};
  const finalScene=new T.Scene(),quadCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const finalMat=new T.ShaderMaterial({uniforms:{source:uniform(null),gain:uniform(1),night:shared.night,grade:uniform(0),focus:uniform(0),pixel:uniform(new T.Vector2()),lens:uniform(new T.Vector2()),clipPlanes:uniform(new T.Vector2()),depthMap:uniform(null)},vertexShader:fullscreen,fragmentShader:optics,depthTest:false,depthWrite:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),finalMat);
  // A reflection on the lip of the opening. It peaks only as the viewing
  // angle crosses the specular lobe, never on an animation timer.
  const glint=new T.Vector3(),spark=uniform(0);
  finalMat.uniforms.opening=uniform(glint);
  finalMat.uniforms.spark=spark;
  function projectOpening(passage,enabled){
    spark.value=0;
    const eye=camera.position;
    if(!enabled||!passage.power||eye.z<42||eye.z>=64||eye.y>9)return;
    const dx=eye.x-3.82,dz=64-eye.z;
    const offset=Math.atan2(dx,dz)-passage.x*.55;
    const glancing=Math.exp(-offset*offset*3.4);
    if(glancing<.01)return;
    // Project onto the far side of the opening so the depth test includes
    // the full truss and its signs, even from eye level.
    glint.set(3.82-11.2*passage.x,4.35,78.22).applyMatrix4(camera.matrixWorldInverse);
    const distance=-glint.z;
    if(distance<2)return;
    glint.applyMatrix4(camera.projectionMatrix);
    if(Math.max(Math.abs(glint.x),Math.abs(glint.y))>=1)return;
    const smooth=(value,lo,hi)=>{const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));return t*t*(3-2*t)};
    const inView=1-smooth(Math.max(Math.abs(glint.x),Math.abs(glint.y)),.76,1);
    glint.set(glint.x*.5+.5,glint.y*.5+.5,distance);
    spark.value=passage.power*inView*smooth(dz,1.5,4)*(1-smooth(dz,14,22))
      *(.19*glancing+.81*Math.exp(-offset*offset*78));
  }
  quad.frustumCulled=false;finalScene.add(quad);
  let mainRT=null,mirrorRT=null,lastMask='',isOn=false,dim=initialLow,lastMirror=-10;
  const people=createTravelers({scene,hall,indexes,index:indexes['2F'],low:dim});
  const actors=scene.children.filter(o=>o.isInstancedMesh&&/^avatar:(head|coat|hips|skirt|legs|shoes|arms|case|bag|backpack|hair)$/.test(o.name));
  const glass=createWindowLight(renderer,shared);
  const concourse=createConcourse(scene,{hall,shells,customWorld,screens,signs,shared});
  const lead=lightTravelers(scene,shared);
  const cast=shadows(renderer,people,shared,actors),effects=atmosphere(scene,shared);
  effects.group.visible=people.group.visible=false;
  const size=new T.Vector2();
  const fabric=people.group.children[0].material;
  fabric.onBeforeCompile=program=>{
    program.uniforms.sunVector=shared.sunVector;
    program.uniforms.passage=shared.passage;
    program.uniforms.night=shared.night;
    program.uniforms.sunset=shared.sunset;
    program.vertexShader='varying vec3 coatPosition;\n'+program.vertexShader.replace('#include <project_vertex>', `
      coatPosition=(instanceMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>
    `);
    program.fragmentShader='varying vec3 coatPosition;\n'+daylight+program.fragmentShader.replace('#include <opaque_fragment>',`
      float sunbeam=beam(coatPosition,.055)*(1.-night);
      vec3 eye=normalize(cameraPosition-coatPosition);
      float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
      float backlight=max(0.,dot(-eye,lightDirection(coatPosition)));
      outgoingLight*=.77+.44*sunbeam;
      outgoingLight+=rim*(sunlight()*(.021+sunbeam*(.067+.18*backlight))+night*vec3(.066,.101,.134));
      outgoingLight+=night*vec3(.006,.009,.016);
      #include <opaque_fragment>
    `);
    applyTravelFade(program);
  };
  const origSky=scene.background,origSun=sun.position.clone(),origSunColor=sun.color.clone(),origAmbient=ambient.color.clone();
  function adapt(o,kind){
    if(originals.has(o))return;
    const m=o.material;
    const replacement=new T.ShaderMaterial({uniforms:{...shared,imageMap:uniform(m.map||null),mapped:uniform(!!m.map),tint:uniform(m.color),
        kind:uniform(kind),opacity:uniform(m.opacity),
        wallSurface:uniform(o.name.endsWith(':walls')||(!o.name&&o.renderOrder===1))},vertexShader:surfaceVS,fragmentShader:surfaceFS,
        transparent:m.transparent,depthWrite:m.depthWrite,side:m.side,polygonOffset:m.polygonOffset,
        polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits});
    originals.set(o,{m,replacement,kind});
    o.material=replacement;
  }

  function hide(o){
    if(!hidden.has(o))hidden.set(o,o.visible);
    o.visible=false;
  }
  function enable(){
    for(const o of ground)adapt(o,1);
    for(const o of [...shells,roof])adapt(o,2);
    for(const o of shops)adapt(o,5);
    for(const o of customWorld.meshes)adapt(o,o.material.map?5:2);
    for(const o of screens.meshes)adapt(o,4);
    for(const o of signs.group.children)adapt(o,o.material.map?5:2);
    hide(pavement);
    isOn=true;
  }
  function reset(){
    if(!isOn)return;
    for(const [o,{m,replacement}] of originals){o.material=m;replacement.dispose()}
    for(const [o,show] of hidden)o.visible=show;
    hidden.clear();originals.clear();isOn=false;lastMirror=-10;
    ambient.intensity=2.4;sun.intensity=2.1;sun.color.copy(origSunColor);sun.position.copy(origSun);ambient.color.copy(origAmbient);
    scene.background=origSky;people.group.visible=false;
  }
  function recycle(){
    mainRT?.dispose();mirrorRT?.dispose();mainRT=mirrorRT=null;
    shared.mirror.value=finalMat.uniforms.source.value=finalMat.uniforms.depthMap.value=null;
  }
  const noonSun=new T.Color(0xfff0d6),warmSun=new T.Color(0xffc387),nightSun=new T.Color(0xffc99d);
  const daylightSky=new T.Color(0xd9ebff),nightSky=new T.Color(0x9ac2ff);
  function draw(time,{classic=false,low=false,lighting,grade,self,floorId='2F',crowd=true,photo=false,portrait=false}={}){
    const level=hall.floors[floorId].height;
    if(level!==shared.level.value||photo)lastMirror=-10;
    shared.level.value=level;
    concourse.group.visible=lead.mesh.visible=effects.group.visible=!classic;
    if(!classic)lead.update(level);
    if(classic){
      reset();
      // Keep the overhead map legible at night, without re-enabling mirrors.
      const {warmth,darkness}=lighting;
      sun.color.copy(origSunColor).lerp(warmSun,warmth).lerp(nightSun,darkness);
      sun.intensity=2.1-1.15*darkness;
      ambient.color.copy(origAmbient).lerp(nightSky,darkness);
      ambient.intensity=2.4-.65*darkness;
      people.group.visible=false;renderer.render(scene,camera);return;
    }
    if(!isOn)enable();
    if(dim!==low){dim=low;lastMirror=-10;recycle()}
    const {dx,dz,warmth:sunset,darkness:night,gain}=lighting;
    if(shared.night.value!==night||shared.sunset.value!==sunset)lastMirror=-10;
    dir.set(dx,1,dz);
    const {passage}=lighting;
    shared.passage.value.set(passage.x,passage.power,passage.z);
    glass.update(!dim&&night<.995);
    concourse.update(time,grade);
    const key=[dx,dz,dim,level,passage.x,passage.z].join('/');
    if(lastMask!==key){
      shared.occlusion.value?.dispose();shared.occlusion.value=occluders(maskSources,dim,dir,level,passage);lastMask=key;
    }
    shared.night.value=night;shared.sunset.value=sunset;
    sun.color.copy(noonSun).lerp(warmSun,sunset).lerp(nightSun,night);sun.position.copy(dir);
    sun.intensity=3.8-2.44*night;ambient.intensity=1.62-.47*night;
    ambient.color.copy(daylightSky).lerp(nightSky,night);
    for(const o of scene.children){
      if(o.isGroup&&!o.name) for(const mesh of o.children)if(mesh.isMesh&&mesh.material.map)adapt(mesh,mesh.renderOrder===3?5:2);
    }
    for(const [mesh,record] of originals){
      if(!mesh.parent?.parent&&mesh.parent!==scene){
        record.replacement.dispose();originals.delete(mesh);continue;
      }
    }
    people.group.visible=crowd&&!photo;
    if(people.group.visible)people.update(time,camera,dim,night,self);
    renderer.getDrawingBufferSize(size);
    // Texel snap keeps shadows from shimmering when the player turns.
    shared.shadowCenter.value.set(Math.round(camera.position.x),Math.round(camera.position.z));
    cast.update(dim,people.group.visible,grade);
    effects.update(time,size.y,dim||reduced);
    const w=size.x,h=size.y;
    // Keep the MSAA allocation bounded on large / high-DPI displays.
    const samples=dim||grade===1||w*h>4_000_000?0:Math.min(w*h<=1_750_000?4:2,renderer.capabilities.maxSamples);
    const withDepth=grade>=2&&hdr;
    if(mainRT&&(mainRT.samples!==samples||!!mainRT.depthTexture!==withDepth)){mainRT.dispose();mainRT=null}
    if(!mainRT){
      mainRT=target(w,h);
      mainRT.samples=samples;
      if(withDepth)mainRT.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);
    }
    mainRT.setSize(w,h);
    const scale=Math.min(1,[0,512,768,1152][grade]/Math.max(w,h));
    if(!dim){
      if(!mirrorRT)mirrorRT=target(1,1);
      if(mirrorRT.width!==Math.ceil(w*scale)||mirrorRT.height!==Math.ceil(h*scale))lastMirror=-10;
      mirrorRT.setSize(Math.ceil(w*scale),Math.ceil(h*scale));
      if(time-lastMirror>(grade===3?.015:grade===2?.031:.05)||time<lastMirror){
        lastMirror=time;
        reflected.copy(camera,false);reflected.position.y=2*level-camera.position.y;
        forward.set(0,0,-1).applyQuaternion(camera.quaternion);forward.y*=-1;
        reflected.up.set(0,-1,0);reflected.lookAt(forward.add(reflected.position));reflected.updateMatrixWorld();
        matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
        shared.mirror.value=null;
        const hiddenFloor=[...ground].filter(o=>o.visible);
        for(const o of hiddenFloor)o.visible=false;
        shared.inMirror.value=true;
        renderer.setRenderTarget(mirrorRT);renderer.render(scene,reflected);
        for(const o of hiddenFloor)o.visible=true;
        shared.inMirror.value=false;
      }
    }
    shared.mirror.value=mirrorRT?.texture||null;shared.polished.value=!dim;
    const post=finalMat.uniforms;
    post.gain.value=gain;
    post.pixel.value.set(1/w,1/h);
    post.clipPlanes.value.set(camera.near,1-camera.near/camera.far);
    const tan=Math.tan(camera.fov*Math.PI/360);
    post.lens.value.set(camera.aspect*tan,tan);
    post.grade.value=withDepth?grade:0;
    post.depthMap.value=mainRT.depthTexture;
    post.focus.value=portrait?Math.hypot(camera.position.x-self.x,camera.position.z-self.z):0;
    renderer.setRenderTarget(mainRT);renderer.render(scene,camera);
    projectOpening(passage,withDepth&&!portrait&&!reduced&&floorId==='2F');
    finalMat.uniforms.source.value=mainRT.texture;
    renderer.setRenderTarget(null);renderer.render(finalScene,quadCam);
    if(photo)lastMirror=-10;
  }
  return {draw,reset,dispose(){reset();glass.dispose();concourse.dispose();lead.dispose();cast.dispose();effects.dispose();people.dispose();recycle();shared.stone.value.dispose();shared.occlusion.value?.dispose();quad.geometry.dispose();finalMat.dispose();}};
}
