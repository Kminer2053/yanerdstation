// Lightweight, illustrative local travellers. No dependency on the multiplayer
// presence list or live ridership data. Coordinates are metres in the 2F hall.
import * as T from 'three';
import { groundAt, traversable } from './commons-core.js';

const TAU = 2 * Math.PI;
const { sin, cos, atan2, hypot, sqrt } = Math;
// A route is [start x,z, end x,z, initial distance fraction]. Shorter entries
// are waiting figures at a counter or looking up at the departure board.
const paths = [
  [-16,17.8,36,17.8,.35], [12,26,12,-3,.47], [18.2,13.9,1.1],
  [39,10.5,11,10.5,.5], [11,-.4,-21,-.4,.26], [-7.6,-2,-7.6,25,.54],
  [18,23.8,-13,23.8,.3], [4.8,16,-.15], [27,25,27,0,.28],
  [48,2.1,-12,2.1,.52], [40,7.7,1.8], [7,36,7,19,.44],
  [-6,20,29,20,.64], [-14,21,-14,-2,.7], [23,8,23,25,.45],
  [-4.4,25.6,3.0], [-3.35,25.5,-2.94], [3.3,15.9,.23],
  [-12,4,-2.26], [12,-3.85,.05], [18.9,-4.6,-.1],
  [-16,-2,38,-2,.42], [38,0,38,22,.83], [49,15.4,13,15.4,.39],
  [-21,22.9,-3,22.9,.5], [-4.65,16,-4.65,1.4,.42], [14.2,-2,14.2,30,.73],
  [33,25,2.7], [34.2,24.8,2.5], [30.3,26.5,3.04],
  [2,25.1,29,25.1,.58], [26.5,4.5,51,4.5,.52], [46,10,-.55],
  [44,13,12,13,.71], [17,12,17,29,.83], [21,6.5,.8], [8.5,1.92,.75],
  [31,1,31,23,.22], [38,21.7,5,21.7,.48], [16.9,9.6,1.64],
  [37.65,23.42,2.31], [36.78,23.8,2.45], [46.8,18.15,2.52],
];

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

export function createTravelers({scene,hall,index,low=false}){
  const group=new T.Group();
  group.name='central-travelers';
  scene.add(group);
  const passengers=paths.flatMap(([x,z,endX,endZ,fraction],id)=>{
    const walks=fraction!==undefined;
    if(!traversable(index,[x,z],walks?[endX,endZ]:[x,z]))return [];
    const length=walks?hypot(endX-x,endZ-z):0;
    return [{
      x,z,id,walks,length,ux:walks?(endX-x)/length:0,uz:walks?(endZ-z)/length:0,
      yaw:walks?atan2(endX-x,z-endZ):endX,
      start:walks?fraction*length:0,speed:1.03+((id*13)%11)*.043,
      size:.922+((id*7)%11)*.013, width:.93+((id*11)%9)*.021,
      coat:coats[id%coats.length],pants:pants[(id*5+1)%pants.length],
      hair:hair[(id*7+3)%hair.length],skin:skin[(id*5)%skin.length],
      bag:luggage[(id*3)%luggage.length],
      rolling:id%4===0||id%6===1,phone:!walks&&id%2===0,
      pack:id%4===2||id%7===4,scarf:id%4===1||id%7===2,
    }];
  });
  // Keep the foreground crossing, the ticket machines and the departure
  // board occupied even when reducing the crowd on small devices.
  const mobileIds=new Set([0,1,2,3,6,8,10,12,14,27,28,32,38,40]);
  const smallCrowd=passengers.filter(p=>mobileIds.has(p.id));
  const meshes=[];
  const cloth=new T.MeshStandardMaterial({roughness:.84,metalness:0});
  const footMap=makeContactTexture();
  const shade=new T.MeshBasicMaterial({map:footMap,color:0x141625,depthWrite:false,
    transparent:true,opacity:.48,polygonOffset:true,polygonOffsetUnits:-3});
  function batch(name,geometry,n,material=cloth){
    const m=new T.InstancedMesh(geometry,material,paths.length*n);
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
  const oval=batch('details',new T.SphereGeometry(1,7,5),16);
  const box=batch('trim',new T.BoxGeometry(),24);
  const pack=batch('bags',loft([
    [-.5,.4,.39],[-.452,.5,.5],[.426,.5,.5],[.5,.385,.4]
  ],8,.32),4);
  const contact=batch('shadow',new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),6,shade);
  const matrix=new T.Matrix4(), rotation=new T.Quaternion(), euler=new T.Euler(0,0,0,'YXZ');
  const translation=new T.Vector3(), scale=new T.Vector3(), tint=new T.Color();
  let x,y,z,turn,c,s,h;
  function put(m,color,u,v,w,a,b,d,rx=0,ry=0,rz=0){
    translation.set(x+h*(u*c+w*s), y+h*v, z+h*(w*c-u*s));
    rotation.setFromEuler(euler.set(rx,ry+turn,rz));
    scale.set(a*h,b*h,d*h);
    matrix.compose(translation,rotation,scale);
    const i=m.count++;
    m.setMatrixAt(i,matrix);
    if(m!==contact)m.setColorAt(i,tint.setHex(color));
  }
  function bone(u,v,w,u2,v2,w2,r,color){
    const du=u2-u,dv=v2-v,dw=w2-w;
    put(limb,color,(u+u2)/2,(v+v2)/2,(w+w2)/2,r,hypot(du,dv,dw),r,
        atan2(-dw,-dv),0,atan2(du,hypot(dv,dw)));
  }
  function draw(p,time,eye,lite){
    // Ease to a standstill, turn to survey the hall and set off again.
    const run=p.length/p.speed, pause=3.8, half=run+pause;
    const t=(time+p.start/p.speed)%(half*2), back=t>=half, local=t%half;
    const progress=Math.min(1,Math.max(0,(local-run-.95)/1.65));
    const f=progress*progress*(3-2*progress);
    const dist=p.walks?(back?Math.max(0,p.length-local*p.speed):Math.min(p.length,local*p.speed)):0;
    x=p.x+dist*p.ux;
    z=p.z+dist*p.uz;
    const sq=(eye.x-x)**2+(eye.z-z)**2;
    if(sq<2.12||sq>(lite?46:68)**2)return;
    const close=sq<(lite?10:17)**2;
    y=groundAt(index,x,z)+.018;h=p.size;
    turn=-p.yaw+(p.walks?Math.PI*(back?1+f:f):0);
    c=cos(turn);s=sin(turn);
    const gain=p.walks?Math.max(0,Math.min(1,local*3.8,(run-local)*3.8)):0;
    const cycle=local*p.speed/(1.33*h);
    const step=cos(TAU*cycle)*gain;
    const breath=sin(time*1.95+p.id)*.0038;
    const hip=.942-.031*gain-.043*step*step;
    const top=hip+breath, width=p.width;
    const phone=p.phone, long=p.id%5===2, cap=p.id%7===3;
    put(contact,0,0,.012,.02,1.32,1,1.08);
    if(!lite)put(contact,0,-.66*c+.42*s,.012,-.66*s-.42*c,.62,1,2.38,0,1.006-turn);
    put(long?longCoat:coat,p.coat,0,top,0,width,1,1,-.025*gain);
    put(oval,p.pants,0,hip-.009,0,.171,.104,.124);

    put(oval,p.skin,0,top+.55,-.031,.063,.095,.068);
    const hy=top+.678,hz=-.046-.025*gain-(phone?.04:0);
    const tilt=phone?-.35:(!p.walks?(.093+.05*sin(time*.7+p.id)):.024);
    const glance=sin(time*.71+p.id)*.18;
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
    for(const side of [-1,1]){
      // Inverse-kinematics knees. During stance the sole travels backwards
      // at the exact walking speed, keeping it planted in world space.
      const phase=(cycle+(side>0?.5:0))%1;
      const swing=Math.max(0,phase*2-1);
      const footZ=gain*.3325*(phase<.5?phase*4-1:cos(swing*Math.PI))+.052*side*(1-gain);
      const lift=.145*sin(swing*Math.PI)*gain, ankle=.093+lift;
      const v=hip-ankle, length=hypot(v,footZ), bend=sqrt(Math.max(0,.429**2-length**2/4));
      const kneeY=(hip+ankle)/2-bend*footZ/length, kneeZ=footZ/2-bend*v/length;
      const u=side*.097;
      bone(u,hip,0,u,kneeY,kneeZ,.091,p.pants);
      bone(u,kneeY,kneeZ,u,ankle,footZ,.075,p.pants);
      put(boot,p.id%3?dark:sole,u,lift,footZ,1,1,1,-lift*1.5);
      if(close)put(box,sole,u,lift+.012,footZ-.051,.104,.021,.277,-lift*1.5);
      put(contact,0,u,.016,footZ-.051,.39,1,.52);
      const pull=side>0&&p.rolling, read=phone&&side<0;
      const sh=side*.193*width, elbow=side*.24*width;
      const reach=pull?.28:read?-.351:-step*side*.225-.075;
      const wristY=pull?.956:read?top+.373:top-.139+.058*step*step;
      const wristX=read?-.115:pull?.35:side*.259;
      const elbowZ=read?-.064:pull?.156:reach*.46+.058;
      if(close)put(oval,p.coat,sh*.938,top+.421,-.018,.084,.091,.097);
      bone(sh,top+.439,-.018,elbow,top+.142,elbowZ,.076,p.coat);
      bone(elbow,top+.142,elbowZ,wristX,wristY,reach,.065,p.coat);
      put(oval,p.skin,wristX,wristY-.025,reach,.041,.073,.046);
      if(read){
        put(box,dark,wristX,wristY+.061,reach-.018,.084,.157,.017,-.39);
        put(box,0x9ac8d6,wristX,wristY+.066,reach-.005,.073,.135,.01,-.39);
      }
    }
    if(p.rolling){
      put(pack,p.bag,.35,.316,.516,.336,.485,.238,-.365);
      put(contact,0,.35,.014,.607,.635,1,.51);
      for(const side of [-1,1]){
        put(box,0xa7a8ad,.35+.064*side,.704,.372,.013,.477,.013,-.365);
        put(oval,dark,.35+.119*side,.055,.61,.028,.053,.053);
      }
      put(box,dark,.35,.929,.28,.172,.031,.035);
      if(close)for(let i=-2;i<=2;i++)put(box,p.bag,.35+.054*i,.355,.628,.021,.383,.018,-.365);
    }
  }

  function update(time,camera,lite=low,night=0){
    if(!group.visible)return;
    shade.opacity=.48-.11*night;
    for(const m of meshes)m.count=0;
    for(const person of lite?smallCrowd:passengers)draw(person,time,camera.position,lite);
    for(const m of meshes){
      m.instanceMatrix.needsUpdate=true;
      if(m.instanceColor)m.instanceColor.needsUpdate=true;
    }
  }
  function dispose(){
    group.removeFromParent();
    for(const m of meshes){m.geometry.dispose();m.dispose();}
    cloth.dispose();shade.dispose();footMap.dispose();
  }
  return {group,update,dispose};
}
