import {createPanorama} from './central-panorama.js';
import {createSigns} from './central-signs.js';
import {atmosphere,shadows} from './central-atmosphere.js';
import * as T from 'three';
import { surfaceVS,surfaceFS,granite,occluders,daylight } from './central-materials.js';
import { createTravelers } from './central-travelers.js';

const fullscreen=/*glsl*/`
varying vec2 tex;
void main(){tex=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const finish=/*glsl*/`
varying vec2 tex;
uniform sampler2D source;
uniform float gain;
uniform float night;
uniform bool low;
void main(){
  vec3 col=texture2D(source,tex).rgb;
  vec3 soft=textureLod(source,tex,3.6).rgb;
  vec3 wide=textureLod(source,tex,5.8).rgb;
  vec3 flare=max(soft-.78,vec3(0.))*.115+max(wide-.56,vec3(0.))*.11;
  vec2 v=(tex-.5)*2.;
  float d=dot(v,v);
  col=(col+flare)*gain*(1.02-.145*d);
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=mix(vec3(lum),col,1.065);
  col+=vec3(.004,.008,.014)*(1.-lum);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)*.009;
}`;
const uniform=value=>({value});
const lightSets={
  noon:[.48,.41,0,0,.98], golden:[.9,.57,1,0,1.03], night:[.90,.57,1,1,1.00]
};
export function createLight(ctx, initialLow=false){
  const {scene,camera,renderer,shells,shops,pavement,sky,roof,floor,ambient,sun,customWorld,hall,indexes}=ctx;
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const target=(w,h)=>new T.WebGLRenderTarget(w,h,{type:hdr?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true});
  const reflected=new T.PerspectiveCamera(),matrix=new T.Matrix4(),forward=new T.Vector3();
  const originals=new Map(),hidden=new Map(),ground=new Set([floor,...shells.filter(o=>o.name==='2F:floors')]);
  const maskSources=[...shells.filter(o=>o.name!=='2F:floors'),...customWorld.meshes,roof];
  const dir=new T.Vector3(.9,1,.57);
  const panorama=createPanorama();
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const shared={skylineArt:uniform(panorama.texture),travel:uniform(0),artMix:uniform(1),peopleShadow:uniform(null),night:uniform(0),sunset:uniform(1),sunVector:uniform(dir),occlusion:uniform(null),stone:uniform(granite()),signPhase:uniform(0),mirror:uniform(null),polished:uniform(false),reflectionMatrix:uniform(matrix)};
  const finalScene=new T.Scene(),quadCam=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const finalMat=new T.ShaderMaterial({uniforms:{source:uniform(null),gain:uniform(1),night:shared.night,low:uniform(initialLow)},vertexShader:fullscreen,fragmentShader:finish,depthTest:false,depthWrite:false});
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),finalMat);
  quad.frustumCulled=false;finalScene.add(quad);
  let mainRT=null,mirrorRT=null,lastMask='',isOn=false,dim=initialLow,mode='golden',lastMirror=-10;
  const people=createTravelers({scene,hall,index:indexes['2F'],low:dim});
  const cast=shadows(renderer,people,shared),effects=atmosphere(scene,shared),signs=createSigns(scene);
  const size=new T.Vector2();
  const fabric=people.group.children[0].material;
  fabric.onBeforeCompile=program=>{
    program.uniforms.sunVector=shared.sunVector;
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
      float backlight=max(0.,dot(-eye,normalize(sunVector)));
      outgoingLight*=.77+.44*sunbeam;
      outgoingLight+=rim*(sunlight()*(.021+sunbeam*(.067+.18*backlight))+night*vec3(.066,.101,.134));
      outgoingLight+=night*vec3(.006,.009,.016);
      #include <opaque_fragment>
    `);
  };
  const origSky=scene.background,origSun=sun.position.clone(),origSunColor=sun.color.clone(),origAmbient=ambient.color.clone();
  function adapt(o,kind){
    if(originals.has(o))return;
    const m=o.material;
    const replacement=new T.ShaderMaterial({uniforms:{...shared,imageMap:uniform(m.map||null),mapped:uniform(!!m.map),tint:uniform(m.color),
        kind:uniform(kind),opacity:uniform(m.opacity),repeatImage:uniform(1),
        glassWall:uniform(o.name.endsWith(':walls')||(!o.name&&o.renderOrder===1))},vertexShader:surfaceVS,fragmentShader:surfaceFS,
        transparent:m.transparent,depthWrite:m.depthWrite,side:m.side,polygonOffset:m.polygonOffset,
        polygonOffsetFactor:m.polygonOffsetFactor,polygonOffsetUnits:m.polygonOffsetUnits});
    originals.set(o,{m,replacement,kind});
    o.material=replacement;
  }
  const screens=scene.children.filter(o=>o.isMesh&&o.userData.floor&&!o.name&&!shops.includes(o));
  function hide(o){
    if(!hidden.has(o))hidden.set(o,o.visible);
    o.visible=false;
  }
  function enable(){
    for(const o of ground)adapt(o,1);
    for(const o of [...shells,roof])adapt(o,2);
    for(const o of shops)adapt(o,5);
    for(const o of customWorld.meshes)adapt(o,o.material.map?5:2);
    for(const o of screens)adapt(o,o===screens[0]?6:4);
    for(const o of scene.children)if(o.name.startsWith('commons-connection-')||o===pavement)hide(o);
    isOn=true;
  }
  function reset(){
    if(!isOn)return;
    for(const [o,{m,replacement,kind}] of originals){if((kind===4||kind===6)&&replacement.map)m.map=replacement.map;o.material=m;replacement.dispose()}
    for(const [o,show] of hidden)o.visible=show;
    hidden.clear();originals.clear();isOn=false;lastMirror=-10;
    ambient.intensity=2.4;sun.intensity=2.1;sun.color.copy(origSunColor);sun.position.copy(origSun);ambient.color.copy(origAmbient);
    scene.background=origSky;people.group.visible=false;
  }
  function recycle(){
    mainRT?.dispose();mirrorRT?.dispose();mainRT=mirrorRT=null;
    shared.mirror.value=finalMat.uniforms.source.value=null;
  }
  function draw(time,{classic=false,low=false,period='golden'}={}){
    signs.group.visible=effects.group.visible=!classic;
    if(classic){
      reset();people.group.visible=false;renderer.render(scene,camera);return;
    }
    if(!isOn)enable();
    if(dim!==low){dim=low;lastMirror=-10;recycle()}
    if(mode!==period){mode=period;lastMirror=-10}
    const [dx,dz,sunset,night,gain]=lightSets[mode];
    dir.set(dx,1,dz);
    const key=[dx,dz,dim].join('/');
    if(lastMask!==key){
      shared.occlusion.value?.dispose();shared.occlusion.value=occluders(maskSources,dim,dir);lastMask=key;
    }
    shared.night.value=night;shared.sunset.value=sunset;
    sun.color.set(night?0xffc99d:sunset?0xffc387:0xfff0d6);sun.position.copy(dir);
    sun.intensity=night?1.36:3.8;ambient.intensity=night?1.15:1.62;
    ambient.color.set(night?0x9ac2ff:0xd9ebff);
    for(const o of scene.children){
      if(o.isGroup&&!o.name) for(const mesh of o.children)if(mesh.isMesh&&mesh.material.map)adapt(mesh,mesh.renderOrder===3?5:2);
    }
    for(const [mesh,record] of originals){
      if(!mesh.parent?.parent&&mesh.parent!==scene){
        record.replacement.dispose();originals.delete(mesh);continue;
      }
      if(record.kind===4||record.kind===6){
        const next=record.replacement.map||record.m.map;
        record.replacement.uniforms.imageMap.value=next;
        if(mesh===screens[0]){
          record.replacement.uniforms.repeatImage.value=next.repeat.x;
          shared.signPhase.value=next.repeat.x>1?1:0;
        }
      }
    }
    const phase=time%26;
    shared.artMix.value=reduced?1:1-T.MathUtils.smoothstep(phase,11.4,12.8)+T.MathUtils.smoothstep(phase,24,25.8);
    shared.travel.value=reduced?0:(time*.004)%1;
    people.group.visible=true;people.update(time,camera,dim,night);
    renderer.getDrawingBufferSize(size);cast.update(dim);effects.update(time,size.y,dim);
    const w=size.x,h=size.y;
    if(!mainRT){
      mainRT=target(w,h);
      mainRT.samples=dim?0:Math.min(4,renderer.capabilities.maxSamples);
    }
    mainRT.setSize(w,h);
    const scale=Math.min(1,768/Math.max(w,h));
    if(!dim){
      if(!mirrorRT)mirrorRT=target(1,1);
      if(mirrorRT.width!==Math.ceil(w*scale)||mirrorRT.height!==Math.ceil(h*scale))lastMirror=-10;
      mirrorRT.setSize(Math.ceil(w*scale),Math.ceil(h*scale));
      if(time-lastMirror>.025||time<lastMirror){
        lastMirror=time;
        reflected.copy(camera,false);reflected.position.y*=-1;
        forward.set(0,0,-1).applyQuaternion(camera.quaternion);forward.y*=-1;
        reflected.up.set(0,-1,0);reflected.lookAt(forward.add(reflected.position));reflected.updateMatrixWorld();
        matrix.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
        shared.mirror.value=null;
        for(const o of ground)o.visible=false;
        renderer.setRenderTarget(mirrorRT);renderer.render(scene,reflected);
        for(const o of ground)o.visible=true;
      }
    }
    shared.mirror.value=mirrorRT?.texture||null;shared.polished.value=!dim;
    finalMat.uniforms.gain.value=gain;
    renderer.setRenderTarget(mainRT);renderer.render(scene,camera);
    finalMat.uniforms.source.value=mainRT.texture;
    renderer.setRenderTarget(null);renderer.render(finalScene,quadCam);
  }
  return {draw,dispose(){reset();panorama.dispose();cast.dispose();effects.dispose();signs.dispose();people.dispose();recycle();shared.stone.value.dispose();shared.occlusion.value?.dispose();quad.geometry.dispose();finalMat.dispose();}};
}
