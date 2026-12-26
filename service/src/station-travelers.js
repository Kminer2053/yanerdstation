// Lightweight, illustrative local travellers. No dependency on the multiplayer
// presence list or live ridership data. Coordinates are local metres on each floor.
import * as T from 'three';
import { groundAt, traversable } from './commons-core.js';

const TAU = 2 * Math.PI;
const { sin, cos, atan2, hypot, sqrt } = Math;
// A route is [start x,z, end x,z, initial distance fraction]. Shorter entries
// are waiting figures at a counter or looking up at the departure board.
const paths = [
  [-16,17.8,36,17.8,.35], [12,26,12,-3,.47], [18.2,13.9,1.1],
  [39,10.5,11,10.5,.5], [11,-.4,-21,-.4,.26], [-7.6,-2,-7.6,25,.54],
  [18,23.8,-13,23.8,.3], [5.9,16.1,-.4], [27,25,27,0,.28],
  [48,2.1,-12,2.1,.52], [40,7.7,1.8], [7,36,7,19,.44],
  [-6,20,29,20,.64], [-14,21,-14,-2,.7], [23,8,23,25,.45],
  [-5.6,25.8,2.8], [-2.35,25.5,-2.94], [7.25,15.9,-.71],
  [-12,4,-2.26], [13.5,-3.85,.05], [18.9,-4.6,-.1],
  [-16,-2,38,-2,.42], [38,0,38,22,.83], [49,15.4,13,15.4,.39],
  [-24,23.25,-6,23.25,.5], [-4.65,16,-4.65,1.4,.42], [14.2,-2,14.2,30,.73],
  [33,25,2.7], [34.2,24.8,2.5], [30.3,26.5,3.04],
  [2,25.1,29,25.1,.58], [26.5,4.5,51,4.5,.52], [46,10,-.55],
  [44,13,12,13,.71], [17,12,17,29,.83], [21,6.5,.8], [8.5,1.92,.75],
  [31,1,31,23,.22], [38,21.7,5,21.7,.48], [16.9,9.6,1.64],
  [37.65,23.42,2.31], [36.78,23.8,2.45], [46.8,18.15,2.52],
];


// Service areas outside the central forecourt. Each segment is checked against
// its own floor at startup. A future wall or shop can invalidate a route
// without invalidating the rest of the crowd.
const west = [
  [-28,1.2,-47,1.2,.63], [-29.6,-3.5,-.16], [-36,-3.9,.05],
  [-46,-8,-46,20,.78], [-44,6,-19,6,.69], [-25,24,-25,-2,.3],
  [-23.4,24.9,2.7], [-27,25.2,3.08], [-20,14.8,-64,14.8,.33],
  [-20,11.85,-64,11.85,.8], [-47,19.3,-22,19.3,.32],
  [-54,22,-54,7,.74], [-57,20.4,.43], [-51,23.7,2.99],
  [-70,17.2,-35,17.2,.22], [-78,8.2,-38,8.2,.46],
  [-77,6.2,-55,6.2,.86], [-61.1,5.4,.59], [-60,18,-60,9,.44],
  [-70,18,-70,2,.68], [-75.3,4.2,-.1], [-78.5,14.9,-1.28],
  [-67.2,2,-67.2,16,.37], [-59.4,-10.1,-.38], [-60,-10,-49,-10,.43],
  [-82,23.4,2.86], [-74.8,21.5,.4], [-89,14,-89,3,.66],
  [-80,-15,-80,-4,.6], [-92,39,-92,61,.64], [-90,57.2,3.04],
  [-82.2,4,-82.2,-8,.58], [-73.8,10,-73.8,19,.87],
];
const concourse = [
  [-40,12,-40,55,.42], [-36,55,-36,7,.31], [-42,46.5,-1.2],
  [-47.6,56.7,-.23], [-49,54,-33,54,.34], [-40.5,57.2,3.1],
  [-44,58,14,58,.42], [-14,56.75,-42,56.75,.54],
  [-30.1,60.4,2.64], [-24.4,59.2,2.99], [-17.3,60,3.02],
  [4,56,24,56,.68], [3.9,58.8,.21], [12,58.7,2.92],
  [7.8,24,7.8,55,.5], [10.8,49,10.8,35,.47], [14,57,14,31,.62],
  [10.9,44,.08], [13.8,30.7,-1.04], [19.7,47.85,-.16],
  [9,50.3,27,50.3,.25], [45,52,14,52,.18], [36,54.4,6,54.4,.49],
  [22.6,56.8,2.8], [27.3,55.9,2.8], [34.9,55.2,-2.68], [46,51.8,-2.5],
  [51.2,47.9,.33], [54,49.4,42,49.4,.34], [4.5,26.4,-.34],
];
const east = [
  [29.6,-11,29.6,16,.4], [27.6,-6,.24], [36.3,-3.5,-.4],
  [42.1,-16.7,-1.17], [44,16,44,-22,.7], [55,-41,55,14,.61],
  [51,10,51,-16,.76], [65,-1,16,-1,.39], [67,3.35,27,3.35,.13],
  [61,8.7,45,8.7,.57], [62,11.2,2.4], [64.9,6.4,.25], [67.8,1.8,.95],
  [54.5,13.86,3.07], [52,13.5,2.56], [59,7.3,-1.5],
  [60,-14,60,12,.44], [41,-22.2,55,-22.2,.47], [41.6,-26.9,-1.28],
  [47,-24.8,.59], [48,-38,48,-8,.42], [53,-29.8,-.31],
  [44,-38.5,55,-38.5,.36], [50.9,-46.3,.58], [54.5,-58,-.71],
  [52,-45,52,-104,.43], [61,-82,61,-24,.49], [54,-31,54,-78,.83],
  [45,-100,60,-100,.34], [58,-64,77,-64,.25], [87,-31,65,-31,.43],
  [74,-65,74,-7,.28], [68,-17,68,-71,.84], [81,-10,81,-49,.34],
  [93,-38,93,-10,.82], [109,-4,94,-4,.58], [81,10,96,10,.18],
  [74,23,74,13,.45], [55,25.3,46,25.3,.7], [56.2,21.9,.68],
];
const upper = [
  [-40,-8,-14,-8,.52], [-38.5,-8.7,.32], [-35.6,-7.6,-.3],
  [-30.5,-6.9,-.2], [-27,2,-27,-6,.65], [-44,-4,-24,-4,.42],
  [-24,.4,-44,.4,.22], [-43.4,-9,-43.4,7,.56], [-47,6.5,-.7],
  [-40,2.2,-10,2.2,.74], [-35,5.4,-.18], [-30.4,8.5,-.1],
  [-14,8,-30,8,.38], [-24,5.4,-5,5.4,.5], [-15.7,3.2,-.6],
  [-12,-7.8,-.31], [-8.8,-3.2,-1.12], [-10.25,10,-10.25,-18,.49],
  [-6,-3,-6,35,.64], [-11.4,15.6,.06], [-4.1,27.4,.04],
  [-3.5,21,-3.5,-1,.58], [-2.1,13.4,-.53], [-4,35.5,-.64],
  [-8.1,22.3,3.07], [-13,-20,0,-20,.54], [-2.8,-12,2.42],
  [-7,1,23,1,.46], [21,3.8,-5,3.8,.7], [4,8,22,8,.48],
  [5.3,-7.3,.44], [11,-7.9,-.28], [10,10,10,-6,.31], [18.2,-8.8,.12],
  [14,-5.1,23,-5.1,.57], [22.7,-2.1,.99], [20,-6.4,20,10,.66],
  [27.5,-15.6,-.7], [47,-26.4,55,-26.4,.4], [44.2,-21.9,-.91],
  [52,-38,52,-29,.31], [48,-33.2,2.97]
];

const MAX_PEOPLE=44;
const smooth=(a,b,x)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};

// Use ordered coverage instead of alpha blending. Skin, hair and clothing keep
// depth writes and the normal instanced render + reflection passes.
export function applyTravelFade(program){
  program.vertexShader='attribute float crowdVisibility; varying float travelCoverage;\n'+
    program.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n travelCoverage=crowdVisibility;');
  program.fragmentShader='varying float travelCoverage;\n'+
    program.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(travelCoverage < .999){
        float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
        if(travelCoverage<=threshold) discard;
      }
    `);
}

const coats = [0x33485e,0xca9963,0x9d3d31,0x2a403d,0xe1d6bd,0x414654,0x746156,0x56738c,0x432934,0x968c87,0x242731,0x485547,0x98624d,0xdbc6ac];
const pants = [0x232530,0x433a37,0x3a536b,0x31333b,0x625a51,0x2b303a];
const skin = [0xd09d7a,0xedbe96,0xd79f7b,0xdaa784,0x996750,0xf1c7aa];
const hair = [0x211c1d,0x392d29,0x2d2222,0x463330,0x251e1c,0x625347];
const luggage = [0xa95637,0x759092,0x495166,0x8c6248,0xb5aaaa,0xd5a143,0x346d73];
const dark = 0x21242c, sole = 0xe3dac7;

// Horizontal sections of each silhouette, bottom to top. The last component
// shifts the profile towards the front (-Z) or back, e.g. toe box and chin.
function loft(rows, sides=8, exponent=1) {
  const vertices=[], faces=[];
  const shaped=u=>Math.sign(u)*Math.pow(Math.abs(u),exponent);
  rows.forEach(([y,x,z,offset=0],i)=>{
    for(let j=0;j<sides;j++){
      const angle=(j+.5)*TAU/sides;
      vertices.push(x*shaped(cos(angle)),y,z*shaped(sin(angle))+offset);
      if(!i)continue;
      const a=(i-1)*sides+j, b=(i-1)*sides+(j+1)%sides;
      faces.push(a,a+sides,b,b,a+sides,b+sides);
    }
  });
  const k=(rows.length-1)*sides;
  for(let j=1;j<sides-1;j++) faces.push(0,j,j+1,k,k+j+1,k+j);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

function makeContactTexture(){
  const edge=48, b=new Uint8Array(edge*edge*4);
  for(let i=0;i<edge*edge;i++){
    const u=(i%edge+.5)/edge*2-1,v=(Math.floor(i/edge)+.5)/edge*2-1;
    b.set([255,255,255,Math.round(255*Math.max(0,1-u*u-v*v)**2)],i*4);
  }
  const map=new T.DataTexture(b,edge,edge);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}


// Keep right-of-way deterministic across devices. Static visitors have
// priority, followed by moving visitors in authored order. A walker predicts
// collisions only against segments close enough to cross their own lane.
function floorPlan(ix, routes) {
  if(!ix)return [];
  const plan=[];
  for(const [id,[x,z,endX,endZ,fraction]] of routes.entries()){
    const walks=fraction!==undefined;
    const X=walks?endX:x, Z=walks?endZ:z;
    if(!traversable(ix,[x,z],[X,Z]))continue;
    const length=walks?hypot(X-x,Z-z):0;
    plan.push({
      x,z,id,walks,length,ux:walks?(X-x)/length:0,uz:walks?(Z-z)/length:0,
      minX:Math.min(x,X),maxX:Math.max(x,X),minZ:Math.min(z,Z),maxZ:Math.max(z,Z),
      yaw:walks?atan2(X-x,z-Z):endX, start:walks?fraction*length:0,
      speed:1.03+((id*13)%11)*.043, size:.922+((id*7)%11)*.013,
      width:.93+((id*11)%9)*.021,coat:coats[id%coats.length],
      pants:pants[(id*5+1)%pants.length],hair:hair[(id*7+3)%hair.length],
      skin:skin[(id*5)%skin.length],bag:luggage[(id*3)%luggage.length],
      rolling:id%4===0||id%6===1,phone:!walks&&id%2===0,
      pack:id%4===2||id%7===4,scarf:id%4===1||id%7===2,
      px:x,pz:z,delay:0,offset:0,pace:1,opacity:0,turn:-endX,
      vx:0,vz:0,cycle:0,gain:0,near:[],priority:0,
    });
  }
  plan.sort((a,b)=>Number(a.walks)-Number(b.walks));
  for(let i=0;i<plan.length;i++){
    const a=plan[i];
    if(!a.walks)continue;
    for(let j=0;j<i;j++){
      const b=plan[j];
      if(a.maxX+3>b.minX&&b.maxX+3>a.minX&&a.maxZ+3>b.minZ&&b.maxZ+3>a.minZ)a.near.push(b);
    }
  }
  return plan;
}

function move(p,time,dt,ix){
  const run=p.length/p.speed, half=run+3.8;
  const t=((time+p.start/p.speed-p.delay)%(half*2)+2*half)%(2*half);
  const local=t%half, reverse=t>=half;
  const dist=reverse?Math.max(0,p.length-local*p.speed):Math.min(p.length,local*p.speed);
  const x=p.x+p.ux*dist, z=p.z+p.uz*dist;
  const direction=(reverse?-1:1)*(local<run?p.speed:0);
  const vx=p.ux*direction,vz=p.uz*direction;
  let side=0, pace=1;
  for(const q of p.near){
    const dx=x-q.px, dz=z-q.pz;
    if(Math.abs(dx)>3||Math.abs(dz)>3)continue;
    const sx=vx-q.vx, sz=vz-q.vz;
    const approach=-(dx*sx+dz*sz)/(sx*sx+sz*sz+.001);
    const lead=Math.max(0,Math.min(.95,approach));
    const across=-(dx+sx*lead)*p.uz+(dz+sz*lead)*p.ux;
    const clearance=p.rolling||q.rolling?1.08:.84;
    const gap=hypot(dx+sx*lead,dz+sz*lead);
    if(gap>clearance+.26)continue;
    // Yield at crossing paths before entering the intersection. Sidestep
    // people looking at shop windows or waiting for a train.
    if(approach>0 && q.walks && (p.ux*q.uz||p.uz*q.ux) && q.vx*q.vx+q.vz*q.vz>.21){
      const ahead=-(dx*vx+dz*vz);
      if(ahead>0)pace=Math.min(pace,.1+.9*smooth(.55,clearance+.22,gap));
    }else{
      const offset=(across<0?-1:1)*(clearance+.10-Math.abs(across))*
        (1-smooth(clearance,clearance+.26,gap));
      if(Math.abs(offset)>Math.abs(side))side=offset;
    }
  }
  p.pace+=(pace-p.pace)*Math.min(1,dt*9);
  p.delay+=dt*(1-p.pace);
  const changed=p.offset+(side-p.offset)*Math.min(1,dt*(side?6:3));
  p.offset=Math.abs(changed)<.007?0:changed;
  p.px=x-p.uz*p.offset;
  p.pz=z+p.ux*p.offset;
  // Never move sideways through a booth or the edge of a raised walkway.
  if(p.offset && !traversable(ix,[x,z],[p.px,p.pz])){
    p.offset=0;p.px=x;p.pz=z;
  }
  p.vx=vx*p.pace;p.vz=vz*p.pace;
  p.turn=-p.yaw+Math.PI*((reverse?1:0)+smooth(.95,2.6,local-run));
  p.gain=p.pace*Math.max(0,Math.min(1,local*3.8,(run-local)*3.8));
  p.cycle=local*p.speed/(1.33*p.size);
}

function clearance(p,eye,self,ix){
  const dx=p.px-eye.x,dz=p.pz-eye.z;
  let coverage=smooth(.75,1.95,hypot(dx,dz));
  if(self){
    const ax=self.x-eye.x,az=self.z-eye.z;
    // The full-height entry portrait needs a clear foreground, including
    // the suitcase and outstretched hand. Do not fade a near traveller into it.
    if(self.opening){
      const d2=ax*ax+az*az;
      const cameraDepth=dx*ax+dz*az;
      if(dx*dx+dz*dz<16||cameraDepth<=d2)return 0;
      if((p.px-self.x)**2+(p.pz-self.z)**2<5.76)return 0;
    }
    // In first person keep a little more personal space. A nearby passing
    // traveller would otherwise fill the entire height of a portrait screen.
    if(ax*ax+az*az<.04)coverage*=smooth(3.1,4.2,hypot(dx,dz));
    // Keep the avatar, walking route and camera-to-player sightline clear.
    const t=Math.max(0,Math.min(1,(dx*ax+dz*az)/(ax*ax+az*az+.0001)));
    coverage*=smooth(.64,1.34,hypot(dx-t*ax,dz-t*az));
    coverage*=smooth(1.12,2.05,hypot(p.px-self.x,p.pz-self.z));
    if(self.inTransit)coverage=0;
  }
  // Reserve the actual guide and photo positions, even on a floor transition.
  if(ix.floor==='2F'){
    if(p.px<8&&p.px>-10.6){
      if(p.pz>53.4)coverage*=smooth(1.6,2.6,hypot(p.px+8,p.pz-56))*smooth(.86,1.52,hypot(p.px+4,p.pz-60));
      else coverage*=smooth(.86,1.52,hypot(p.px-2,p.pz-16));
    }
    if(p.pz<-18)coverage*=smooth(1.7,2.85,hypot(p.px-40,p.pz+24));
  }else if(ix.floor==='3F')coverage*=smooth(1.65,2.8,hypot(p.px+12,p.pz+2));
  for(const q of p.near){
    if(Math.abs(p.px-q.px)<1&&Math.abs(p.pz-q.pz)<1)coverage*=smooth(.47,.98,hypot(p.px-q.px,p.pz-q.pz));
  }
  return coverage;
}

export function createTravelers({scene,hall,index,indexes,low=false}){
  const group=new T.Group();
  group.name='central-travelers';
  scene.add(group);
  const downstairs=indexes?.['2F']||index, upstairs=indexes?.['3F'];
  const plans={
    '2F':floorPlan(downstairs,[...paths,...west,...concourse,...east]),
    '3F':floorPlan(upstairs,upper),
  };
  // Looking over the gallery should not empty the concourse below.
  for(const p of plans['2F'])p.deck=downstairs;
  for(const p of plans['3F'])p.deck=upstairs;
  const gallery=plans['3F'].concat(plans['2F']);
  const visible=[], forward=new T.Vector3();
  let lastTime, lastFloor;
  const meshes=[];
  const cloth=new T.MeshStandardMaterial({roughness:.84,metalness:0});
  cloth.onBeforeCompile=applyTravelFade;
  const footMap=makeContactTexture();
  const shade=new T.MeshBasicMaterial({map:footMap,color:0x141625,depthWrite:false,
    transparent:true,opacity:.48,polygonOffset:true,polygonOffsetUnits:-3});
  shade.onBeforeCompile=applyTravelFade;
  function batch(name,geometry,n,material=cloth){
    const capacity=MAX_PEOPLE*n;
    geometry.setAttribute('crowdVisibility',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
    const m=new T.InstancedMesh(geometry,material,capacity);
    m.name='passenger:'+name;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.frustumCulled=false;
    m.count=0;
    meshes.push(m);
    group.add(m);
    return m;
  }
  const coat=batch('outerwear',loft([
    [-.06,.178,.126],[-.042,.187,.132],[.145,.168,.115],[.35,.193,.132,-.015],
    [.46,.201,.121,-.021],[.5,.174,.105,-.025],[.549,.084,.082,-.021]
  ],10,.85),1);
  const longCoat=batch('overcoat',loft([
    [-.241,.201,.173],[-.222,.205,.17],[.006,.191,.138],
    [.145,.168,.115],[.35,.193,.132,-.015],[.46,.201,.121,-.021],
    [.5,.174,.105,-.025],[.549,.084,.082,-.021]
  ],10,.85),1);
  const head=batch('face',loft([
    [-.117,.043,.053,-.034],[-.074,.083,.09,-.012],
    [.006,.094,.103],[.074,.088,.091],[.108,.05,.063]
  ],10),1);
  const crown=batch('hair',loft([
    [-.086,.08,.064,.052],[-.01,.104,.082,.039],[.052,.106,.115,.001],
    [.10,.090,.105,-.006],[.136,.044,.051,-.003]
  ],10),1);
  const limb=batch('limbs',loft([[-.56,.67,.68],[-.46,.89,.94],
    [.28,1,1],[.46,.98,1],[.562,.66,.65]],7),8);
  const boot=batch('shoe',loft([
    [0,.054,.135,-.052],[.045,.056,.14,-.052],[.077,.054,.13,-.05],
    [.119,.049,.061,.002]
  ],8,.75),2);
  const oval=batch('details',new T.SphereGeometry(1,7,5),20);
  const box=batch('trim',new T.BoxGeometry(),16);
  const pack=batch('bags',loft([
    [-.5,.4,.39],[-.452,.5,.5],[.426,.5,.5],[.5,.385,.4]
  ],8,.32),3);
  const contact=batch('shadow',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),5,shade);
  const matrix=new T.Matrix4(), rotation=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
  const translation=new T.Vector3(), scale=new T.Vector3(), tint=new T.Color();
  let x,y,z,turn,c,s,h,coverage,upperShift=0;
  function put(m,color,u,v,w,a,b,d,rx=0,ry=0,rz=0){
    u+=upperShift;
    translation.set(x+h*(u*c+w*s), y+h*v, z+h*(w*c-u*s));
    rotation.setFromEuler(euler.set(rx,ry+turn,rz));
    scale.set(a*h,b*h,d*h);
    matrix.compose(translation,rotation,scale);
    const i=m.count++;
    m.setMatrixAt(i,matrix);
    m.geometry.attributes.crowdVisibility.array[i]=coverage;
    if(m!==contact)m.setColorAt(i,tint.setHex(color));
  }
  function bone(u,v,w,u2,v2,w2,r,color){
    const du=u2-u,dv=v2-v,dw=w2-w;
    put(limb,color,(u+u2)/2,(v+v2)/2,(w+w2)/2,r,hypot(du,dv,dw),r,
        atan2(-dw,-dv),0,atan2(du,hypot(dv,dw)));
  }
  function draw(p,time,ix,lite){
    x=p.px;z=p.pz;y=groundAt(ix,x,z)+.018;h=p.size;
    turn=p.turn;c=cos(turn);s=sin(turn);
    const close=p.sq<(lite?10:17)**2;
    const {cycle,gain}=p;
    // Shift the torso towards the planted foot. Do not shift the shoes
    // or the route itself. Let an unoccupied arm follow the shoulder.
    const step=cos(TAU*cycle)*gain,weight=sin(TAU*cycle)*gain;
    const idle=(1-gain)*sin(time*(.77+.04*(p.id%7))+p.id*2.39);
    const sway=-.028*weight+.013*idle;
    const armSwing=cos(TAU*cycle-.13)*gain;
    const shoulderTurn=(p.rolling?.05:.092)*armSwing;
    const bagSide=.35+.012*weight;
    const breath=sin(time*1.95+p.id)*.0038;
    const hip=.942-.031*gain-.043*step*step;
    const top=hip+breath, width=p.width;
    const phone=p.phone, long=p.id%5===2, cap=p.id%7===3;
    put(contact,0,0,.012,.02,1.32,1,1.08);
    if(!lite&&ix.floor==='2F')put(contact,0,-.66*c+.42*s,.012,-.66*s-.42*c,.62,1,2.38,0,1.006-turn);
    put(oval,p.pants,sway*.5,hip-.009,0,.171,.104,.124);
    upperShift=sway;
    put(long?longCoat:coat,p.coat,0,top,0,width,1,1,-.025*gain,shoulderTurn,-sway*.45);

    put(oval,p.skin,0,top+.55,-.031,.063,.095,.068);
    const hy=top+.678,hz=-.046-.025*gain-(phone?.04:0);
    const tilt=phone?-.35:(!p.walks?(.093+.05*sin(time*.7+p.id)):.024);
    const glance=sin(time*(.57+.05*(p.id%6))+p.id)*.17+.035*weight;
    put(head,p.skin,0,hy,hz,1,1,1,tilt,glance);
    put(crown,p.hair,0,hy,hz,.99,1,1,tilt,glance);
    if(long)put(oval,p.hair,0,hy-.074,hz+.077,.117,.195,.077);
    if(p.id%5===1)put(oval,p.hair,0,hy+.075,hz+.108,.061,.068,.067);
    if(cap){
      put(oval,p.bag,0,hy+.088,hz,.116,.081,.123);
      put(oval,p.bag,0,hy+.054,hz-.108,.099,.013,.09);
    }
    if(close){
      put(oval,p.skin,-.10*sin(glance),hy-.016+.105*sin(tilt),hz-.102*cos(tilt),.016,.022,.021);
      for(const side of [-1,1]){
        put(oval,dark,side*.039-.10*sin(glance),hy+.002+.10*sin(tilt),hz-.097*cos(tilt)+side*.039*-sin(glance),.008,.009,.009);
        put(oval,p.skin,side*.093,hy-.019,hz,.015,.031,.019);
      }
      put(box,dark,0,top+.236,-.135,.009,.492,.009,-.049);
      put(oval,p.coat,0,top+.515,-.025,.118,.048,.125);
    }
    if(p.scarf){
      put(oval,p.bag,0,top+.514,-.025,.141,.059,.135);
      put(box,p.bag,.069,top+.38,-.151,.076,.304,.023,0,0,-.195);
    }
    if(p.pack){
      put(pack,p.bag,0,top+.276,.188,.295,.417,.193);
      put(pack,dark,0,top+.204,.289,.234,.157,.059);
      for(const sign of [-1,1])put(box,p.bag,sign*.133,top+.33,-.12,.039,.327,.027,-.12,0,sign*.061);
    }
    upperShift=0;
    for(const side of [-1,1]){
      // Inverse-kinematics knees. During stance the sole travels backwards
      // at the exact walking speed, keeping it planted in world space.
      const phase=(cycle+(side>0?.5:0))%1;
      const swing=Math.max(0,phase*2-1);
      const footZ=gain*.3325*(phase<.5?phase*4-1:cos(swing*Math.PI))+.052*side*(1-gain);
      const lift=.111*sin(swing*Math.PI)**2*gain, ankle=.093+lift;
      const v=hip-ankle, length=hypot(v,footZ), bend=sqrt(Math.max(0,.429**2-length**2/4));
      const kneeY=(hip+ankle)/2-bend*footZ/length, kneeZ=footZ/2-bend*v/length;
      const u=side*.097;
      bone(u+sway*.5,hip,0,u,kneeY,kneeZ,.091,p.pants);
      bone(u,kneeY,kneeZ,u,ankle,footZ,.075,p.pants);
      put(boot,p.id%3?dark:sole,u,lift,footZ,1,1,1,-lift*1.5);
      if(close)put(box,sole,u,lift+.012,footZ-.051,.104,.021,.277,-lift*1.5);
      put(contact,0,u,.016,footZ-.051,.39,1,.52);
      const pull=side>0&&p.rolling, read=phone&&side<0;
      const sh=side*.193*width+sway, elbow=side*.24*width+sway*.78;
      const reach=pull?.28:read?-.351:-armSwing*side*.225-.075;
      const wristY=pull?.956:read?top+.373:top-.139+.058*step*step;
      const wristX=read?-.115:pull?bagSide:side*.259+sway*.62;
      const elbowZ=read?-.064:pull?.156:reach*.46+.058;
      if(close)put(oval,p.coat,sh*.938,top+.421,-.018,.084,.091,.097);
      bone(sh,top+.439,-.018-side*.20*shoulderTurn,elbow,top+.142,elbowZ,.076,p.coat);
      bone(elbow,top+.142,elbowZ,wristX,wristY,reach,.065,p.coat);
      put(oval,p.skin,wristX,wristY-.025,reach,.041,.073,.046);
      if(read){
        put(box,dark,wristX,wristY+.061,reach-.018,.084,.157,.017,-.39);
        put(box,0x9ac8d6,wristX,wristY+.066,reach-.005,.073,.135,.01,-.39);
      }
    }
    if(p.rolling){
      put(pack,p.bag,bagSide,.316,.516,.336,.485,.238,-.365);
      put(contact,0,bagSide,.014,.607,.635,1,.51);
      for(const side of [-1,1]){
        put(box,0xa7a8ad,bagSide+.064*side,.704,.372,.013,.477,.013,-.365);
        put(oval,dark,bagSide+.119*side,.055,.61,.028,.053,.053);
      }
      put(box,dark,bagSide,.929,.28,.172,.031,.035);
      if(close)for(let i=-2;i<=2;i++)put(box,p.bag,bagSide+.054*i,.355,.628,.021,.383,.018,-.365);
    }
  }


  function update(time,camera,lite=low,night=0,self=null){
    if(!group.visible)return;
    const eye=camera.position, floor=self?.floor||(eye.y>(hall.floors['3F']?.height??6.1)?'3F':'2F');
    const plan=floor==='3F'?gallery:plans['2F'];
    camera.getWorldDirection(forward);
    const halfView=Math.atan(Math.tan(camera.fov*Math.PI/360)*camera.aspect);
    const fresh=lastFloor!==floor||!(time>=lastTime)||time-lastTime>1;
    const dt=fresh?0:Math.min(.12,time-lastTime);
    lastTime=time;lastFloor=floor;
    shade.opacity=.48-.11*night;
    for(const m of meshes)m.count=0;
    visible.length=0;
    const radius=lite?43:63;
    const limit=lite?15:38;
    for(const p of plan){
      const ix=p.deck;
      if(fresh){p.offset=0;p.delay=0;p.opacity=0;p.pace=1;}
      if(p.walks)move(p,time,dt,ix);
      const sq=(eye.x-p.px)**2+(eye.z-p.pz)**2;
      if(sq>=radius*radius){p.opacity=0;continue;}
      const below=floor==='3F'&&ix===downstairs;
      if(below&&(p.pz<13.7||p.px>56||p.px< -47)){p.opacity=0;continue;}
      const cover=clearance(p,eye,below?null:self,ix);
      p.coverage=cover*(1-smooth(radius-10,radius,sqrt(sq)));
      if(p.coverage<.015){p.opacity=0;continue;}
      // The previous frame's selection gets a small preference to keep
      // otherwise equidistant people from swapping in and out every frame.
      // Spend the existing instance budget first on travellers the visitor
      // can actually see, especially on narrow phones.
      const front=(p.px-eye.x)*forward.x+(p.pz-eye.z)*forward.z;
      const side=Math.abs((p.px-eye.x)*forward.z-(p.pz-eye.z)*forward.x);
      const angle=Math.atan2(side,front);
      p.priority=(sq+(below?36:0)+1120*smooth(halfView,halfView+.32,angle))*(p.opacity>.25?.80:1);
      p.sq=sq;
      visible.push(p);
    }
    visible.sort((a,b)=>a.priority-b.priority);
    let drawn=0;
    for(let i=0;i<visible.length;i++){
      const p=visible[i];
      p.opacity=fresh?Number(i<limit):Math.min(1,Math.max(0,p.opacity+(i<limit?dt*2.1:-dt*2.8)));
      coverage=p.opacity*p.coverage;
      if(coverage<.015||drawn>=Math.min(limit+6,MAX_PEOPLE))continue;
      draw(p,time,p.deck,lite);
      drawn++;
    }
    for(const m of meshes){
      m.visible=m.count>0;
      if(!m.visible)continue;
      // Send just the live prefix of each batch. Reserved capacity never
      // changes on a quality switch, avoiding reallocations during gameplay.
      for(const a of [m.instanceMatrix,m.instanceColor,m.geometry.attributes.crowdVisibility]){
        if(!a)continue;
        a.clearUpdateRanges();a.addUpdateRange(0,m.count*a.itemSize);a.needsUpdate=true;
      }
    }
  }
  function dispose(){
    group.removeFromParent();
    for(const m of meshes){m.geometry.dispose();m.dispose();}
    cloth.dispose();shade.dispose();footMap.dispose();
  }
  return {group,update,dispose};
}
