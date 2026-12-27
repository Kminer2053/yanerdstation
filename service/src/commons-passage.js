import * as T from 'three';
import pack from './commons-passage.json' with {type:'json'};

// The same shell is also used by navigation, the multiplayer server and the
// original 3D map. Swap only its *rendered* faces, never the original buffers.
export function outsideRanges(ranges,removed=[]){
  let result=ranges;
  for(const [at,size] of removed){
    const end=at+size;
    result=result.flatMap(([a,n])=>{
      if(a+n<=at||a>=end)return [[a,n]];
      const keep=[];
      if(a<at)keep.push([a,at-a]);
      if(a+n>end)keep.push([end,a+n-end]);
      return keep;
    });
  }
  return result;
}

// Source detail pages can be shared with unrelated walls. Keep their other
// ranges in the normal streaming budget, even when a sheet is also used here.
export function passageDetails(architecture){
  if(architecture.version!==pack.shell)return architecture;
  const detailPages=architecture.detailPages.map(page=>{
    const parts=page.parts.map(part=>part.ranges?
      {...part,ranges:outsideRanges(part.ranges,pack.replaced[part.group])}:part)
      .filter(p=>p.indices||p.ranges.length);
    return {...page,parts};
  }).filter(p=>p.parts.length);
  return {...architecture,detailPages};
}

function remainder(original,removed){
  const g=new T.BufferGeometry(),source=original.index.array;
  for(const [name,attr] of Object.entries(original.attributes))g.setAttribute(name,attr);
  const kept=outsideRanges([[0,source.length]],removed);
  const index=new Uint32Array(kept.reduce((n,r)=>n+r[1],0));
  let pos=0;
  for(const [start,length] of kept){
    index.set(source.subarray(start,start+length),pos);pos+=length;
  }
  g.setIndex(new T.BufferAttribute(index,1));
  return g;
}

export function createPassage({scene,shells,architecture,renderer,onChange}){
  const group=new T.Group();group.name='seoul-platform-canopies';group.visible=false;
  const swaps=[],textures=[],light=new T.Vector4();
  const loader=new T.TextureLoader();
  let stopped=false,loading=false,ready=false,retry=0;
  function release(){
    for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose();}
    group.clear();
    for(const map of textures)map.dispose();
    textures.length=0;
    for(const {mesh,original,cut} of swaps){mesh.geometry=original;cut.dispose();}
    swaps.length=0;
  }
  async function load(){
    loading=true;
    try{
      const res=await fetch('/data/commons/passage.bin?v='+pack.version);
      if(!res.ok)throw Error('passage geometry');
      const bytes=await res.arrayBuffer();
      if(stopped)return;
      const maps=await Promise.allSettled(pack.meshes.map(({url})=>url?loader.loadAsync(url):null));
      for(const item of maps)if(item.value)textures.push(item.value);
      if(stopped||maps.some(m=>m.status==='rejected'))throw Error('passage materials');
      for(const [j,m] of pack.meshes.entries()){
        const map=maps[j].value;
        const g=new T.BufferGeometry();
        g.setAttribute('position',new T.BufferAttribute(new Float32Array(bytes,m.position,3*m.count),3));
        g.setIndex(new T.BufferAttribute(new Uint16Array(bytes,m.indices,m.length),1));
        if(map){
          map.colorSpace=T.SRGBColorSpace;
          map.wrapS=map.wrapT=T.RepeatWrapping;
          map.flipY=false; // Source glTF, not the inverted service atlas.
          map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
          g.setAttribute('uv',new T.BufferAttribute(new Float32Array(bytes,m.uv,2*m.count),2));
        }
        const material=new T.ShaderMaterial({
          side:T.DoubleSide,vertexShader,fragmentShader,
          uniforms:{sun:{value:light},panel:{value:map},finish:{value:finishes[m.type]}}
        });
        const mesh=new T.Mesh(g,material);mesh.name=m.type;group.add(mesh);
      }
      for(const mesh of shells){
        const remove=pack.replaced[mesh.name];
        if(remove)swaps.push({mesh,original:mesh.geometry,cut:remainder(mesh.geometry,remove)});
      }
      scene.add(group);ready=true;onChange();
    }catch{
      // Keep the complete lightweight model on screen if a request failed.
      release();retry=Date.now()+30000;
    }finally{loading=false;}
  }
  return {
    update(camera,overview,lighting){
      if(stopped||architecture.version!==pack.shell)return;
      const near=!overview&&camera.position.z>25;
      if(!ready){
        if(near&&!loading&&Date.now()>=retry)void load();
        return;
      }
      if(near!==group.visible){
        for(const {mesh,original,cut} of swaps)mesh.geometry=near?cut:original;
        group.visible=near;
      }
      const {warmth,darkness,passage}=lighting;
      light.set(passage.x,passage.power,warmth,darkness);
    },
    dispose(){stopped=true;scene.remove(group);release();}
  };
}

const finishes={F01FL006:6,F01FL008:7,F01MV005:8,F01MV010:8,steel:0,F02CL008:1,F03CL002:2,F03CL003:2,F01CL002:3,F02FC089:4,F02FC090:5,F02FC016:4};
const vertexShader=/*glsl*/`
varying vec3 p;
varying vec2 st;
void main(){
  p=position;
  st=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const fragmentShader=/*glsl*/`
varying vec3 p;
varying vec2 st;
uniform sampler2D panel;
uniform vec4 sun;
uniform float finish;
void main(){
  vec3 axis=normalize(vec3(sun.x,1.,2.));
  vec3 ray=normalize(p-cameraPosition);
  float depth=length(p-cameraPosition);
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  if(dot(n,ray)>0.)n=-n;
  float rim=pow(1.-clamp(abs(dot(n,ray)),0.,1.),3.);
  float warm=sun.z,dark=sun.w;
  vec3 gold=mix(vec3(1.,.93,.81),vec3(1.,.52,.22),warm);
  vec3 sky=mix(vec3(.65,.798,1.),vec3(.094,.157,.325),dark);
  float yard=smoothstep(63.,86.,p.z);
  float under=1.-smoothstep(-2.,.6,p.y);
  float spill=exp(-.055*abs(p.z-63.));
  vec3 lamps=vec3(1.,.736,.473)*(.15+.51*dark)*spill;
  float facing=max(0.,dot(axis,n));
  vec3 light=sky*(.42+.28*n.y)+lamps+gold*sun.y*(.065+.38*facing);
  vec3 color;
  if(finish<.5){
    // Hard normals keep each measured face of the diagonal steel distinct.
    float reflection=pow(max(0.,dot(reflect(ray,n),axis)),18.);
    vec3 enamel=mix(vec3(.063,.074,.104),vec3(.235,.248,.268),smoothstep(0.,.45,n.y+.55));
    float arch=smoothstep(3.8,8.7,p.y);
    float edge=pow(clamp(1.-abs(dot(ray,n)),0.,1.),6.);
    color=enamel*(light+.055)*(1.-.33*arch)+sky*rim*.047+gold*reflection*.24*sun.y;
    color+=edge*(sky+lamps)*.034;
    color*=.76+.24*smoothstep(-8.05,-7.55,p.y);
  }else{
    vec3 paint=texture2D(panel,st).rgb;
    float luma=dot(paint,vec3(.21,.72,.07));
    if(finish<2.5){
      // Use only the photographed glazing for transmitted light. No
      // replacement downlights on this section of the curved metal roof.
      float pane=smoothstep(.46,.79,luma);
      float reveal=smoothstep(.025,.19,luma);
      float spec=pow(max(0.,dot(reflect(ray,n),axis)),8.);
      color=paint*(light*1.12+sky*.155+.075)*(.8+.2*reveal);
      color+=pane*(sky*.96+gold*(1.+.35*spec)*sun.y+lamps*.29);
      color+=rim*sky*.037;
    }else if(finish<3.5){
      color=paint*(.33*light+.07*sky+.035);
    }else if(finish<4.5){
      color=paint*(vec3(.72,.77,.85)+lamps*.32);
    }else if(finish<5.5){
      color=paint*(light+.12)+rim*(sky*.14+lamps*.22);
      color+=gold*sun.y*.037*pow(max(0.,dot(reflect(ray,n),axis)),20.);
    }else if(finish<7.5){
      // Real island faces and repeated sleeper texture at the lower track level.
      float strips=smoothstep(.35,.94,n.y);
      vec3 fill=sky*.46+lamps*.37+gold*sun.y*.08;
      color=paint*fill*(.53+.47*strips);
      color+=pow(luma,3.)*rim*sky*.13;
    }else{
      float base=smoothstep(-.02,.32,p.y);
      float edge=pow(1.-clamp(abs(dot(n,ray)),0.,1.),4.);
      color=paint*(light*.70+vec3(.085,.076,.069))*(.68+.32*base)+.055*sky*edge;
      color+=vec3(1.,.77,.43)*dark*.083*max(0.,n.y);
    }
  }
  float mist=1.-exp(-max(0.,depth-16.)*.0046);
  vec3 air=mix(vec3(.51,.704,.96),vec3(1.,.554,.315),warm);
  air=mix(air,vec3(.024,.049,.11),dark);
  // Reflected light on the lower island edges. The open track bed stays
  // cool at night, while the pools under the canopy follow the bay spacing.
  if(under>0.&&dark>0.){
    float pools=pow((.5+.5*cos((p.z+.09*p.x)*.46))*(.5+.5*cos((p.x-.043*p.z-1.8)*.63)),2.);
    color+=vec3(.22,.137,.074)*dark*under*pools*(.1+.9*max(0.,n.y))*(finish==7. ? .16 : 1.);
  }
  color=mix(color,air,mist*(.48+.23*yard+.1*under));
  gl_FragColor=vec4(color,1.);
}`;
