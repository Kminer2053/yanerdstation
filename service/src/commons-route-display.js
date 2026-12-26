import * as T from 'three';

// UVs are metres across and along the actual walk. Share the miter at each
// bend, so a corner has neither a gap nor two layers of translucent paint.
function ribbon(points,width,lift,start=0){
 const positions=[],uv=[],path=[];
 let distance=start;
 for(const p of points){
  const prev=path.at(-1);
  if(prev){
   const dx=p[0]-prev.p[0],dz=p[2]-prev.p[2],len=Math.hypot(dx,dz);
   if(len<.001)continue;
   prev.n=[-dz/len,dx/len];
   distance+=Math.hypot(len,p[1]-prev.p[1]);
  }
  path.push({p,d:distance});
 }
 if(path.length>1){
  const half=width*.5;
  for(let i=0;i<path.length;i++){
   const {p,n}=path[i],a=path[i-1]?.n||n,b=n||a;
   const scale=half/Math.max(.55,1+a[0]*b[0]+a[1]*b[1]);
   const dx=(a[0]+b[0])*scale,dz=(a[1]+b[1])*scale;
   path[i].left=[p[0]+dx,p[1]+lift,p[2]+dz];
   path[i].right=[p[0]-dx,p[1]+lift,p[2]-dz];
   if(i){
    const prev=path[i-1],next=path[i];
    positions.push(...prev.left,...prev.right,...next.left,...prev.right,...next.right,...next.left);
    uv.push(half,prev.d,-half,prev.d,half,next.d,-half,prev.d,-half,next.d,half,next.d);
   }
  }
 }
 return {positions,uv,distance};
}
export function routeRibbon(points,width,lift=.06){return ribbon(points,width,lift).positions;}

// Keep the direction marks anchored to the floor. Just the light travels,
// so even a paused frame or a reduced-motion setting shows which way to go.
const vertexShader=/* glsl */`
 varying vec2 walk;
 void main(){
  walk=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const fragmentShader=/* glsl */`
 varying vec2 walk;
 uniform float time, overview, marker;
 float stripe(float x,float r,float aa){
  return 1.-smoothstep(r-aa,r+aa,x);
 }
 void main(){
  vec3 amber=vec3(1.,.49,.035);
  vec3 gold=vec3(1.,.79,.28);
  vec3 ink=vec3(.006,.025,.059);
  vec3 light=vec3(1.,.96,.72);
  vec3 color;
  float alpha;
  if(marker>.5){
   float radius=length(walk-.5)*2.;
   float aa=clamp(fwidth(radius),.006,.14);
   float rim=stripe(abs(radius-.69),.14,aa);
   float pin=stripe(radius,.24,aa);
   float pulse=stripe(abs(radius-.69),.065,aa);
   color=mix(ink,amber,rim);
   color=mix(color,light,max(pulse,pin));
   alpha=max(stripe(radius,.85,aa)*.86,max(pulse,pin));
  }else{
   float across=abs(walk.x),along=walk.y;
   float aa=clamp(fwidth(walk.x)*.65,.002,.13);
   float farView=max(overview,smoothstep(.045,.20,fwidth(along)));
   float w=mix(.20,.49,farView);
   float edge=stripe(across,w+.035,aa);
   float band=stripe(abs(across-w+.023),.016+farView*.08,aa);
   float wash=.5+.5*cos((along-time*1.4)*1.20);
   wash=wash*wash*wash;
   float y=mod(along+.64,1.28)-.64;
   float v=abs(y+across*1.15-.10);
   float arrow=stripe(v,.058,clamp(fwidth(along)*.69,.003,.075))*stripe(across,.143,aa);
   arrow*=1.-farView;
   color=mix(ink,vec3(.168,.078,.014),wash*.38);
   color=mix(color,mix(amber,gold,wash),max(band,farView*stripe(across,w*.62,aa)));
   color=mix(color,mix(gold,light,wash),arrow);
   alpha=edge*mix(.74,.97,max(band,arrow));
   float halo=(1.-edge)*stripe(across,w+.14,.14)*.19*(.55+.45*wash);
   color=mix(color,amber,1.-edge);
   alpha+=halo;
  }
  gl_FragColor=vec4(color,alpha);
  #include <colorspace_fragment>
 }
`;
export function createRouteDisplay(scene){
 let root=null,floor='2F';
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 const time={value:0},overview={value:0};
 function mesh(geometry,marker=false){
  const material=new T.ShaderMaterial({
   vertexShader,fragmentShader,uniforms:{time,overview,marker:{value:marker?1:0}},
   side:T.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,
   polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4,
  });
  material.forceSinglePass=true;
  const item=new T.Mesh(geometry,material);
  item.renderOrder=marker?5:4;
  return item;
 }
 function clear(){
  if(!root)return;
  scene.remove(root);
  root.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose();}});
  root=null;
 }
 function visibility(){
  for(const group of root?.children||[])group.visible=group.userData.floor===floor||group.userData.toFloor===floor;
 }
 return {
  show(plan){
   clear();root=new T.Group();root.name='walking-route';
   let distance=0;
   for(const leg of plan.legs||[]){
    const group=new T.Group();
    group.userData={floor:leg.floor,toFloor:leg.connection?.to.floor};
    const data=ribbon(leg.points,1.28,.062,distance);
    distance=data.distance;
    if(data.positions.length){
     const geometry=new T.BufferGeometry();
     geometry.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
     geometry.setAttribute('uv',new T.Float32BufferAttribute(data.uv,2));
     group.add(mesh(geometry));
    }
    root.add(group);
   }
   const last=plan.legs?.at(-1)?.points.at(-1);
   if(last){
    const pin=mesh(new T.PlaneGeometry(1.34,1.34),true);
    pin.rotation.x=-Math.PI/2;
    pin.position.set(last[0],last[1]+.07,last[2]);
    root.children.at(-1).add(pin);
   }
   scene.add(root);visibility();
  },
  update(seconds){if(root)time.value=reduced?.matches||overview.value?0:seconds;},
  setFloor(next,onOverview=false){floor=next;overview.value=onOverview?1:0;visibility();},
  clear,dispose:clear,
 };
}
