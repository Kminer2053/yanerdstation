// Architectural trim, in the local metre frame of the Commons export. The
// original surfaces still own all artwork, picking, collision and wayfinding.
import * as T from 'three';
import {daylight} from './station-materials.js';

const vertexShader=/* glsl */`
attribute vec4 finish;
varying vec4 metal;
varying vec3 world;
void main(){
  metal=finish;
  world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}`;

const fragmentShader=daylight+/* glsl */`
uniform bool inMirror;
uniform float level;
uniform sampler2D screenLight;
varying vec4 metal;
varying vec3 world;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(inMirror&&world.y<level-.04)discard;
  vec3 v=normalize(cameraPosition-world);
  vec3 r=reflect(-v,n);
  vec3 key=lightDirection(world);
  float f=pow(1.-clamp(dot(v,n),0.,1.),3.);
  float sun=beam(world,.12)*max(0.,dot(n,key));
  float high=smoothstep(10.,20.,world.y);
  float grazing=pow(max(0.,dot(r,key)),42.);
  vec3 sky=mix(vec3(.42,.53,.69),vec3(.105,.149,.22),night);
  vec3 fill=sky*(.64+.33*n.y)+vec3(.113,.093,.069)*(1.-n.y);
  vec3 diffuse=fill+sunlight()*sun*2.8;
  // Bands of warm light on the bevels; the colour along the sill comes
  // from the existing LED picture, never from an extra copy of its pixels.
  vec2 arc=radial(world);
  float u=atan(arc.x,arc.y)*152.7;
  vec3 led=textureLod(screenLight,vec2(clamp((95.-u)/92.,.02,.98),.47),5.).rgb;
  vec3 spill=led*band(u,23.,96.,10.)*smoothstep(124.,150.,length(arc))*(1.-high);
  vec3 spec=sky*(.095+.70*smoothstep(.18,.73,r.y))+spill*.32;
  spec+=vec3(.63,.46,.28)*smoothstep(.88,.99,r.y);
  spec+=sunlight()*grazing*(.20+1.8*sun);
  vec3 col=metal.rgb*(diffuse+.34*spill)+spec*(metal.a+f*.20);
  float haze=1.-exp(-length(cameraPosition-world)*.00187);
  col=mix(col,mix(vec3(.54,.67,.85),vec3(.056,.097,.158),night),haze);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

const anodized=[.09,.13,.18,.13], dark=[.023,.036,.056,.055], rubber=[.012,.018,.025,.01];
const steel=[.32,.37,.42,.38], satin=[.54,.54,.515,.18], porcelain=[.82,.79,.73,.075];

// One indexed mesh for the principal sections, one for the small fittings.
// Extrude a rectangular or chamfered profile along any line in a facade.
// Flat face normals are reconstructed in the shader so edges share vertices.
function batch(){
  const xyz=[],finishes=[],index=[];
  function plane(x,z,xx,zz){
    const length=Math.hypot(xx-x,zz-z),dx=(xx-x)/length,dz=(zz-z)/length;
    function rail(a,b,c,d,depth,width,thickness,finish,bevel=0){
      const span=Math.hypot(c-a,d-b);
      if(span<.0001)return;
      const du=(b-d)/span,dy=(c-a)/span;
      const w=width*.5,h=thickness*.5,t=Math.min(bevel,w*.8,h*.8);
      const section=t?[
        [-w+t,-h],[w-t,-h],[w,-h+t],[w,h-t],[w-t,h],[-w+t,h],[-w,h-t],[-w,-h+t],
      ]:[[-w,-h],[w,-h],[w,h],[-w,h]];
      const start=xyz.length/3,count=section.length;
      for(const [u,y] of [[a,b],[c,d]]){
        for(const [s,v] of section){
          xyz.push(x+dx*(u+du*s)-dz*(depth+v),y+dy*s,z+dz*(u+du*s)+dx*(depth+v));
          finishes.push(...finish);
        }
      }
      for(let i=0;i<count;i++){
        const j=start+i,k=start+(i+1)%count;
        index.push(j,k,k+count,j,k+count,j+count);
      }
      for(let i=1;i<count-1;i++){
        index.push(start,start+i+1,start+i,start+count,start+count+i,start+count+i+1);
      }
    }
    return {length,rail};
  }
  function build(material,name){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('finish',new T.Float32BufferAttribute(finishes,4));
    geo.setIndex(index);
    const mesh=new T.Mesh(geo,material);
    mesh.name=name;
    mesh.raycast=()=>{};
    return mesh;
  }
  return {plane,build};
}

// Two nested outer glazing runs are separated by a deep setback at 16.38 m.
// Intersect the shader's mullion angles with each actual wall segment. Never
// infer glazing on the opaque inner wall or the third-floor shop fronts.
function clerestory(shells,main,detail){
  const walls=shells.find(o=>o.name==='4F:walls')?.geometry.attributes.position;
  if(!walls)return;
  const bands=[
    {anchor:11.439,min:152.5,max:153.3,base:11.44,top:16.378,rows:[11.50,13.97]},
    {anchor:20.97,min:150.9,max:151.8,base:16.986,top:20.86,rows:[18.91,20.76]},
  ];
  for(const {anchor,min,max,base,top,rows} of bands){
    const all=[];
    for(let i=0;i<walls.count;i++){
      if(Math.abs(walls.getY(i)-anchor)>.015)continue;
      const x=walls.getX(i),z=walls.getZ(i),r=Math.hypot(x+10.3,z+118);
      if(r<min||r>max)continue;
      const u=Math.atan2(x+10.3,z+118)*152.7;
      if(u>-49&&u<96)all.push({x,z,r,u});
    }
    // Match the inner skin at each seam, ignoring the parallel outer skin.
    const path=[];
    for(const p of all.sort((a,b)=>a.u-b.u)){
      const last=path.at(-1);
      if(!last||p.u-last.u>.16)path.push(p);
      else if(p.r<last.r)path[path.length-1]=p;
    }
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i];
      if(b.u-a.u>8)continue;
      const {length,rail}=main.plane(a.x,a.z,b.x,b.z);
      for(const y of rows){
        const major=y===11.5;
        rail(0,y,length,y,-.046,major?.136:.105,.137,anodized);
        detail.plane(a.x,a.z,b.x,b.z).rail(0,y-.034,length,y-.034,-.121,.018,.018,steel);
      }
      // Rolled edge on the existing spandrel, not a new horizontal partition.
      const seam=base===11.44?top:base;
      rail(0,seam,length,seam,-.055,.084,.157,dark,.014);
      for(let n=Math.ceil((a.u-2.9)/2.475);2.9+2.475*n<b.u;n++){
        const angle=(2.9+2.475*n)/152.7;
        const l=a.r*Math.sin(angle-a.u/152.7),r=b.r*Math.sin(b.u/152.7-angle);
        const u=length*l/(l+r),major=n%4===0;
        rail(u,base,u,top,major?-.109:-.054,major?.193:.087,major?.246:.136,anodized,.012);
        if(major)detail.plane(a.x,a.z,b.x,b.z).rail(u,base,u,top,-.234,.105,.018,steel,.004);
      }
    }
  }
}

// Each octagonal support marks the plane of a load-bearing roof truss. Keep
// the surveyed unequal spacing instead of imposing a regular grid on the arc.
function trusses(shells,main,detail){
  const p=shells.find(o=>o.name==='4F:columns')?.geometry.attributes.position;
  if(!p)return;
  const angles=[];
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<20.9)continue;
    const dx=p.getX(i)+10.3,dz=p.getZ(i)+118;
    if(Math.hypot(dx,dz)>150.7)angles.push(Math.atan2(dx,dz));
  }
  const supports=[];
  for(const a of angles.sort((a,b)=>a-b)){
    const last=supports.at(-1);
    if(!last||a-last[0]>.006)supports.push([a]);
    else last.push(a);
  }
  // Heights measured at the nodes of the bottom chord of RF:roof.
  const joints=[[124.86,18.568],[128.40,18.241],[133.48,18.023],[139.49,18.07],[144.51,18.397]];
  for(const support of supports){
    const a=support.reduce((s,v)=>s+v,0)/support.length;
    if(a<-.318||a>.574)continue;
    const dx=Math.sin(a),dz=Math.cos(a);
    const frame=main.plane(-10.3,-118,dx-10.3,dz-118);
    const trim=detail.plane(-10.3,-118,dx-10.3,dz-118);
    for(let i=0;i<joints.length;i++){
      const [u,y]=joints[i];
      // Mounting collars along the beam, with the narrow steel lower flange.
      frame.rail(u-.155,y,u+.155,y,0,.345,.41,anodized,.036);
      if(i){
        const [v,h]=joints[i-1];
        trim.rail(v,h-.132,u,y-.132,0,.038,.285,steel,.009);
      }
    }
    frame.rail(149.94,20.71,151.2,20.71,0,.22,.55,anodized,.027);
    frame.rail(150.05,20.67,151.12,19.59,0,.12,.21,anodized);
  }
}

// All source quads are laid out lower-left, lower-right, upper-right,
// upper-left. Work from each world-space surface rather than a second set
// of asset positions, including when the departure texture switches to TAGO.
function quads(mesh,visit){
  const p=mesh.geometry.attributes.position;
  for(let i=0;i+3<p.count;i+=4){
    const args=[p.getX(i),p.getZ(i),p.getX(i+1),p.getZ(i+1)];
    if(Math.hypot(args[2]-args[0],args[3]-args[1])<.001)continue;
    visit(args,p.getY(i),p.getY(i+3),i/4,p.count/4);
  }
}

function displays(screens,signs,main,detail){
  for(const mesh of screens.meshes){
    quads(mesh,(args,low,high)=>{
      const {length:w,rail}=main.plane(...args),trim=detail.plane(...args);
      // The two image slots share one housing. No upright over the join.
      for(const edge of [low-.056,high+.056]){
        rail(0,edge,w,edge,-.04,.107,.17,dark,.014);
        trim.rail(0,edge-.026,w,edge-.026,.048,.013,.012,steel);
      }
      rail(0,low-.497,w,low-.497,.004,.052,.16,anodized,.009);
    });
  }
  for(const mesh of signs.group.children){
    const src=mesh.material.map?.image?.src;
    if(!src)continue;
    const name=src.split('/').pop().split('?')[0];
    quads(mesh,(args,low,high,i,count)=>{
      const {length:w,rail}=main.plane(...args),trim=detail.plane(...args);
      if(name==='machine.webp'){
        // Trim outside the twelve terminal faces. The two small reveals
        // align with the display surround and drawer in the 108x252 photo.
        for(const x of [-.009,w+.009])rail(x,low,x,high,-.005,.018,.053,steel,.005);
        rail(0,low+.028,w,low+.028,.005,.055,.026,rubber);
        const y=high-(high-low)*169/252;
        rail(0,y,w,y,.019,.026,.064,satin,.007);
        const left=w*5/108,right=w*62/108,bottom=high-(high-low)*102/252,top=high-(high-low)*8/252;
        for(const x of [left-.005,right+.005])trim.rail(x,bottom,x,top,.004,.010,.013,anodized);
        for(const y of [bottom-.005,top+.005])trim.rail(left,y,right,y,.004,.010,.013,anodized);
        trim.rail(.015,low+.072,w-.015,low+.072,.003,.008,.009,steel);
      }else if(['ticket-sign.webp','ticket-window.webp','side-panel.webp','side-korail.webp'].includes(name)){
        for(const y of [low-.015,high+.015])rail(0,y,w,y,.003,.029,.05,anodized,.006);
        if(i===0)rail(-.013,low,-.013,high,.003,.025,.05,anodized,.006);
        if(i===count-1)rail(w+.013,low,w+.013,high,.003,.025,.05,anodized,.006);
        trim.rail(0,low-.025,w,low-.025,.032,.009,.009,steel);
      }
    });
  }
}

function mezzanine(shells,customWorld,main,detail){
  // The cap sections and supports in the reviewed guardrail are independent
  // solids, each exported as a six-quad box. Only dress the handrail itself.
  for(const mesh of customWorld.meshes){
    if(!mesh.userData.pickRanges.some(r=>r.assetId==='SEOUL-3F-OPENING-GUARDRAIL-01'))continue;
    quads(mesh,(args,low,high,i)=>{
      if(i%6||high-low<.043||high-low>.047)return;
      const {length:w,rail}=main.plane(...args);
      rail(0,high+.001,w,high+.001,-.027,.017,.069,steel,.006);
      detail.plane(...args).rail(0,low+.004,w,low+.004,-.027,.009,.062,anodized);
    });
  }
  // Take the lower edge of each vertical 3F slab face, so the reveals
  // follow the little return by the stairs as well as the curved balcony.
  const slab=shells.find(o=>o.name==='3F:floors')?.geometry;
  if(!slab?.index)return;
  const p=slab.attributes.position;
  for(let i=0;i<slab.index.count;i+=3){
    const edge=[];
    let rises=false;
    for(let corner=0;corner<3;corner++){
      const v=slab.index.getX(i+corner),x=p.getX(v),y=p.getY(v),z=p.getZ(v);
      if(y>6.1)rises=true;
      if(y>4.83&&y<4.87&&x>1.6&&x<31.6&&z>-2.3&&z<14.1)edge.push([x,y,z]);
    }
    if(!rises||edge.length!==2)continue;
    const [[x,y,z],[xx,yy,zz]]=edge;
    const {length:w,rail}=main.plane(x,z,xx,zz);
    rail(0,y+.049,w,yy+.049,.007,.094,.04,steel,.008);
    rail(0,y+1.243,w,yy+1.243,.009,.045,.05,anodized,.006);
    const trim=detail.plane(x,z,xx,zz);
    const n=Math.ceil(w/1.42);
    for(let j=0;j<n;j++){
      const u=w*j/n,h=y+(yy-y)*j/n;
      trim.rail(u,h+.098,u,h+1.22,.005,.011,.016,dark);
    }
    trim.rail(0,y+.117,w,yy+.117,.009,.014,.028,dark);
  }
}

function informationCentre(customWorld,main,detail){
  for(const mesh of customWorld.meshes){
    if(!mesh.material.map)continue;
    const ranges=mesh.userData.pickRanges.filter(r=>r.assetId==='SEOUL-2F-INFORMATION-CENTER-01');
    // The photo mesh uses the asset pick ranges, in triangle units.
    quads(mesh,(args,low,high,i)=>{
      if(!ranges.some(r=>2*i>=r.start&&2*i<r.start+r.count))return;
      const {length:w,rail}=main.plane(...args),trim=detail.plane(...args);
      if(low>3){
        rail(0,high+.013,w,high+.013,-.063,.026,.143,satin,.006);
        for(const x of [-.012,w+.012])rail(x,low,x,high,-.063,.024,.143,satin,.006);
        return;
      }
      // Follow the photographed seam at the base and the lip of the canopy.
      rail(0,low+.029,w,low+.029,.004,.056,.028,steel,.009);
      rail(0,high-.047,w,high-.047,.012,.092,.112,porcelain,.022);
      if(args[2]-args[0]>10){
        // South face. Pixel positions correspond to the existing 1536x351
        // cropped photo, not the uncropped image that includes the roof sign.
        const y=v=>high-v*(high-low)/351;
        rail(w*.024,y(247),w*.976,y(247),.077,.13,.198,porcelain,.026);
        rail(w*.044,y(65),w*.957,y(65),.046,.072,.138,satin,.014);
        for(const x of [156,358,581,815,1029,1180,1380]){
          const u=w*x/1536;
          rail(u,y(239),u,y(68),.011,.029,.05,satin,.006);
          trim.rail(u-.008,y(239),u-.008,y(68),.037,.006,.004,steel);
        }
        trim.rail(w*.026,y(254),w*.974,y(254),.075,.015,.157,steel);
      }else if(Math.abs(args[3]-args[1])>9){
        const y=v=>high-v*(high-low)/512;
        // Return air grille and recessed handle. Leave the i, lettering and
        // the whole display area below the grille untouched.
        for(let n=0;n<21;n++){
          const v=y(96+n*9.02);
          trim.rail(w*.193,v,w*.486,v,.012,.024,.032,satin,.006);
        }
        trim.rail(w*.66,y(331),w*.66,y(305),.019,.035,.042,steel,.01);
      }
    });
  }
}

export function createConcourse(scene,{shells,customWorld,screens,signs,shared}){
  const main=batch(),detail=batch();
  clerestory(shells,main,detail);
  trusses(shells,main,detail);
  displays(screens,signs,main,detail);
  mezzanine(shells,customWorld,main,detail);
  informationCentre(customWorld,main,detail);
  const group=new T.Group();
  group.name='commons-concourse';
  const material=new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,
    uniforms:{sunVector:shared.sunVector,passage:shared.passage,night:shared.night,sunset:shared.sunset,
      inMirror:shared.inMirror,level:shared.level,screenLight:shared.screenLight}});
  const profiles=main.build(material,'concourse:profiles'),fittings=detail.build(material,'concourse:fittings');
  group.add(profiles,fittings);
  scene.add(group);
  return {group,update(_time,grade){fittings.visible=grade>=2;},
    dispose(){group.removeFromParent();profiles.geometry.dispose();fittings.geometry.dispose();material.dispose();}};
}
