// Sculpt once in local coordinates, reuse the same buffers across the room,
// wardrobe and photo booth. Per-vertex hues give soft occlusion in the seams
// without texture downloads, a shadow atlas, or an extra draw for every detail.
import * as T from 'three';

const {sin,cos,PI,abs,pow,exp,sign}=Math;
const warp=(x,n)=>sign(x)*pow(abs(x),n);
function rings(count,sides,sample){
  const xyz=[],colors=[],indices=[];
  for(let i=0;i<count;i++)for(let j=0;j<sides;j++){
    const k=i*sides+j,l=i*sides+(j+1)%sides;
    const [x,y,z,r=1,g=r,b=r]=sample(i,j*2*PI/sides,j);
    xyz.push(x,y,z);colors.push(r,g,b);
    if(i)indices.push(k-sides,l-sides,k,l-sides,l,k);
  }
  const top=(count-1)*sides;
  for(let i=1;i<sides-1;i++)indices.push(0,i+1,i,top,top+i,top+i+1);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

// Each section is [height, half-width, half-depth, z offset, brightness].
// Forward points towards -Z, as it does for the walking rig.
export function profile(rows,sides=16,power=1){
  return rings(rows.length,sides,(i,a)=>{
    const [y,x,z,centre=0,light=1]=rows[i];
    return [x*warp(sin(a),power),y,centre+z*warp(cos(a),power),light];
  });
}

export function faceSculpt(){
  const rows=[
    [-.209,.033,.04,-.047],[-.202,.084,.095,-.041],[-.18,.137,.142,-.024],
    [-.148,.175,.161,-.018],[-.11,.202,.177,-.012],[-.071,.219,.187,-.01],
    [-.045,.224,.192,-.007],[-.024,.224,.194,-.005],[.015,.222,.198],
    [.055,.219,.196],[.096,.213,.191],[.14,.202,.179],[.182,.175,.155],
    [.213,.141,.12],[.232,.083,.077],[.24,.036,.03]
  ];
  return rings(rows.length,36,(i,a)=>{
    const [y,w,d,c=0]=rows[i],x=w*warp(sin(a),.895),z=d*warp(cos(a),.895)+c;
    const blush=z<0?exp(-(((abs(x)-.124)/.046)**2+((y+.052)/.032)**2)):0;
    const socket=z<0?exp(-(((abs(x)-.082)/.064)**2+((y-.019)/.053)**2)):0;
    const shade=.99-.3*socket-.27*Math.max(0,Math.min(1,(y-.063)*12))-.25*Math.max(0,(-.143-y)*15);
    return [x,y,z,shade+.31*blush,shade-.42*blush,shade-.17*blush];
  });
}

// Tuck the hairline behind the ears and wrap the nape continuously; the colour
// bands follow the direction of the comb rather than a world-space axis.
export function crown(){
  return rings(14,40,(i,a)=>{
    const u=i/13,fore=(1-cos(a))*.5;
    const t=(1-u*.985)*(2.32-1.29*fore**3+.06*sin(3*a));
    const line=15*a+.8*sin(t*2+a),track=sin(line);
    const r=sin(t)*(1+.016*track);
    const light=.63+.53*u+.26*track+.58*exp(-(((t-.88-.11*sin(a))/.206)**2));
    return [.245*r*sin(a),.008+.266*cos(t),.008+.231*r*cos(a),light];
  });
}

export function sweptLock(){
  return rings(10,10,(i,a)=>{
    const t=i/9,y=2*t-1;
    const r=[.11,.5,.73,.92,1,.99,.97,.86,.68,.21][i];
    const hue=.57+.58*t+.24*cos(a*3+t*2)+.44*exp(-(((t-.62)/.155)**2));
    return [sin(a)*r-.15*y*y,y,cos(a)*r+.12*y*y,hue];
  });
}

// Convex eye, embedded iris and dark upper rim, all in one batch. Concentric
// sections avoid a stack of coplanar decals at portrait and map distances.
export function iris(){
  const rows=[
    [-1.08,.015,.003],[-1.04,.42,.023],[-1.01,.62,.063],
    [-.964,.69,.28],[-.919,.75,.055],[-.891,.79,.023],
    [-.88,.815,.62],[-.75,.923,.98],[-.47,1,.84],
    [-.43,1.017,.07],[.08,.91,.084],[.6,.4,.6]
  ];
  return rings(rows.length,18,(i,a)=>{
    const [z,r,hue]=rows[i],y=cos(a)*r;
    const light=i>=2&&i<=4?hue*(.86-.85*y):hue*(.968-.216*y);
    const brown=i<6||i===9||i===10;
    return [-r*sin(a),y,z,light,brown?light*.47:light,brown?light*.31:light*.97];
  });
}

// A small smiling mouth with rounded corners, an upper tooth line and a
// coloured lower lip. The cross section follows the curvature of the face.
export function smile(){
  const pos=[],idx=[],hues=[];
  const rows=[[.004,.07,.014,.012],[.001,.1,.022,.02],
    [0,1,.94,.85],[-.009,1,.87,.78],[-.010,.119,.022,.02],
    [-.024,.112,.013,.02],[-.026,.65,.095,.086],[-.034,.86,.15,.15],
    [-.036,.17,.019,.018],[-.04,.2,.029,.022]];
  const width=14;
  for(let i=0;i<rows.length;i++)for(let j=0;j<=width;j++){
    const [y,r,g,b]=rows[i],t=2*j/width-1,k=i*(width+1)+j;
    pos.push(t*.046,y*(1-.97*t*t)-.007*(1-t*t),.006*t*t);
    hues.push(r,g,b);
    if(i&&j)idx.push(k-width-2,k-width-1,k,k-width-2,k,k-1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(hues,3));
  geo.setIndex(idx);geo.computeVertexNormals();return geo;
}

export function fieldJacket(){
  const rows=[
    [-.31,.205,.148,.6],[-.303,.245,.168,.79],[-.293,.248,.17,1.07],
    [-.28,.244,.169,.72],[-.267,.246,.17,1.03],[-.205,.243,.166,.95],
    [-.13,.229,.162,.89],[-.065,.224,.163,1.02],[.05,.224,.166,1.04],
    [.13,.234,.172,1.05],[.186,.247,.169,.85],[.208,.255,.17,.96],
    [.244,.248,.166,.92],[.278,.218,.147,.84],[.31,.136,.102,.53],
  ];
  return rings(rows.length,24,(i,a)=>{
    const [y,w,d,hue]=rows[i],s=sin(a*7+y*4);
    const fold=(1-Math.abs(y)/.33)*s;
    return [(w+.006*fold)*warp(sin(a),.88),y,(d+.005*fold)*warp(cos(a),.88),hue+.122*fold];
  });
}

// Taper from the shoulder to a gathered cuff. The coordinates span three
// radii just like the pose rig's limb convention. Grooves catch grazing light.
export function sleeve(){
  return profile([[-1.49,.12,.12,0,.66],[-1.3,.79,.79,0,.61],[-1.04,.95,.94,0,.9],
    [-.76,1.02,1.04,0,.97],[-.57,.98,.95,0,.77],[-.36,1.06,1.05,0,1.06],
    [.26,1.1,1.1],[.68,1.14,1.14],[1.06,1.04,1.04],[1.37,.71,.71],[1.5,.25,.25]],10);
}
