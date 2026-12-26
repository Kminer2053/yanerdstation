import * as T from 'three';
import {daylight} from './station-materials.js';

// Draw all moving silhouettes into one small, unlit mask. Each instance shares
// the animated body transform with the main view, including legs and luggage.
export function shadows(renderer,people,shared,actors){
  const scene=new T.Scene(),cam=new T.Camera();
  const mat=new T.ShaderMaterial({
    uniforms:{sunVector:shared.sunVector,passage:shared.passage,level:shared.level,shadowCenter:shared.shadowCenter},
    vertexShader:`uniform vec2 shadowCenter;uniform vec3 sunVector;uniform vec3 passage;uniform float level;attribute float crowdVisibility;
      void main(){
        vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
        vec2 slope=p.z>39.6?passage.xz:sunVector.xz;
        vec2 uv=(p.xz-slope*(p.y-level)-shadowCenter)/40.+.5;
        if(crowdVisibility<.42||abs(instanceMatrix[3].y-level)>2.75)uv=vec2(-2.);
        gl_Position=vec4(uv*2.-1.,0.,1.);
      }`,
    fragmentShader:'void main(){gl_FragColor=vec4(1.);}',side:T.DoubleSide,depthTest:false,depthWrite:false});
  const pairs=people.group.children.filter(m=>m.isInstancedMesh&&!m.material.transparent).map(m=>{
    const proxy=new T.InstancedMesh(m.geometry,mat,1);
    proxy.instanceMatrix=m.instanceMatrix;proxy.frustumCulled=false;
    scene.add(proxy);return [m,proxy];
  });
  // Use the same animated transforms as the player and companions.
  const avatarMat=mat.clone();
  avatarMat.uniforms=mat.uniforms;
  avatarMat.vertexShader=mat.vertexShader.replace('attribute float crowdVisibility;', '')
    .replace('crowdVisibility<.42||', '');
  for(const source of actors){
    const proxy=new T.InstancedMesh(source.geometry,avatarMat,1);
    proxy.instanceMatrix=source.instanceMatrix;proxy.frustumCulled=false;
    scene.add(proxy);pairs.push([source,proxy]);
  }
  let rt;
  return {update(dim,crowd,grade){
    if(dim||shared.night.value>=.995){shared.peopleShadow.value=null;rt?.dispose();rt=null;return}
    const width=grade===3?2048:grade===2?1536:1024;
    if(!rt)rt=new T.WebGLRenderTarget(width,width,{depthBuffer:false,format:T.RedFormat});
    rt.setSize(width,width);
    const before=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
    for(const [src,proxy] of pairs)proxy.count=(proxy.material===mat&&!crowd)||!src.visible?0:src.count;
    renderer.setRenderTarget(rt);renderer.setClearColor(0x000000,1);renderer.render(scene,cam);
    renderer.setClearColor(before,alpha);renderer.setRenderTarget(null);shared.peopleShadow.value=rt.texture;
  },dispose(){for(const [,m] of pairs)m.dispose();avatarMat.dispose();mat.dispose();rt?.dispose()}};
}

export function atmosphere(scene,shared){
  const group=new T.Group();group.name='central-lighting';scene.add(group);
  const pos=[],colors=[],index=[];
  // Warm pendant luminaires and the exposed rails just below the steel trusses.
  const block=(x,y,z,l,h,b,angle,r,g,blue)=>{
    const start=pos.length/3,cs=Math.cos(angle),sn=Math.sin(angle);
    for(let i=0;i<8;i++){
      const dx=(i&1?1:-1)*l*.5,dz=(i&2?1:-1)*b*.5;
      pos.push(x+dx*cs+dz*sn,y+(i&4?1:-1)*h*.5,z+dz*cs-dx*sn);
      const fac=i&4?.57:1;
      colors.push(r*fac,g*fac,blue*fac)
    }
    for(const j of [0,1,2,2,1,3,4,6,5,6,7,5,1,5,3,3,5,7,2,3,6,6,3,7,0,2,4,4,2,6,0,4,1,1,4,5])index.push(start+j);
  };
  const lights=[];
  for(const a of [-.3132,-.2459,-.1783,-.1113,-.0465,.0213,.088,.1498,.2103,.2704,.3398,.4119,.4838,.55,.618]){
    for(const r of [123,132,141,149]){
      const x=r*Math.sin(a)-10.3,z=r*Math.cos(a)-118;
      block(x,17.84,z,.072,1.4,.08,a,.13,.16,.2);
      block(x,17.17,z,.55,.17,.44,a,.08,.1,.13);
      block(x,17.073,z,.46,.04,.36,a,6,4.4,2.7);
      lights.push(x,17.03,z);
    }
    for(let k=0;k<3;k++){
      const r=135.5,angle=a+.017*(k+1);
      block(r*Math.sin(angle)-10.3,20.28,r*Math.cos(angle)-118,.09,.24,32.3,angle,.13,.17,.21);
    }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(index);
  const fixture=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));group.add(fixture);
  const time={value:0},height={value:960};
  function points(array,dust){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(array,3));
    const mat=new T.ShaderMaterial({uniforms:{time,height,night:shared.night,sunset:shared.sunset,sunVector:shared.sunVector,passage:shared.passage},
      vertexShader:daylight+`
        uniform float time;
        uniform float height;
        varying float amp;
        void main(){
          vec3 p=position;
          `+(dust?`
          p+=vec3(.34*sin(p.z+time*.42),.49*cos(p.x+time*.32),.24*sin(p.y+time*.25));
          amp=beam(p,.2)*(1.-night)*.72*(1.-smoothstep(3.,16.,distance(cameraPosition,p)));
          `:`amp=.87+.47*night;`)+`
          vec4 view=modelViewMatrix*vec4(p,1.);
          gl_Position=projectionMatrix*view;
          gl_PointSize=clamp(height*`+(dust?'.012':'3.7')+`/max(.6,-view.z),1.,`+(dust?'4.':'175.')+`);
        }`,
      fragmentShader:`varying float amp;
        void main(){
          float q=2.*length(gl_PointCoord-.5);
          gl_FragColor=vec4(vec3(1.,.67,.31)*amp*`+(dust?'(1.-smoothstep(.12,1.,q))':'pow(max(0.,1.-q),4.)')+`,1.);
        }`,depthWrite:false,transparent:true,blending:T.AdditiveBlending});
    const o=new T.Points(g,mat);o.frustumCulled=false;group.add(o);return o;
  }
  points(lights,false);
  const dust=[];let seed=317;const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  for(let i=0;i<2250;i++)dust.push(rand()*56,rand()*11,rand()*30);
  for(let i=0;i<430;i++)dust.push(rand()*62-34,rand()*8,rand()*11+56);
  const mote=points(dust,true);
  return {group,update(t,h,low){time.value=t;height.value=h;mote.visible=!low&&shared.night.value<.995;},
    dispose(){group.removeFromParent();for(const m of group.children){m.geometry.dispose();m.material.dispose()}}};
}
