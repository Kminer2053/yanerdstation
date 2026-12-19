// Display-only finishes on the existing 2F ticket bank. Never replace a
// facility, a catalogue hit target, the TIDS, or the walkable footprint.
import platform from './seoul-platform111.json' with {type:'json'};

const root='/assets/seoul-platform111/';
const ticket=root+'ticket-sign.webp';
const windowSign=root+'ticket-window.webp';
const machine=root+'machine.webp';
const porcelain='#e1ded8', reveal='#bdbdb8', navy='#062f55', counter='#0a1026';
const origin={east:-4,north:60,up:8.98928};
const toENU=([x,y,z])=>[x+origin.east,origin.north-z,y+origin.up];

// The source names and local metre coordinates here refer to the two
// decoded 2F:details banks, not to an estimated camera location.
// Rows run left to right for a visitor facing the ticket machines.
const fronts=[
  [[40.095,24.887],[39.425,25.092]], [[39.312,25.136],[38.643,25.341]],
  [[38.503,25.394],[37.833,25.599]], [[37.720,25.643],[37.051,25.848]],
  [[36.938,25.891],[36.269,26.096]],
  [[29.691,28.053],[29.022,28.258]], [[28.881,28.311],[28.212,28.516]],
  [[28.099,28.560],[27.430,28.765]], [[27.317,28.809],[26.647,29.014]],
  [[26.534,29.058],[25.865,29.263]],
];

export function ticketSignMeshes(){
  const meshes=new Map();
  function quad(finish,a,b,c,d,u0=0,u1=1){
    if(!meshes.has(finish))meshes.set(finish,{
      ...(finish.startsWith('#')?{color:finish}:{image:finish}),
      positions:[],uv:[],indices:[],
    });
    const mesh=meshes.get(finish), i=mesh.positions.length/3;
    mesh.positions.push(...a,...b,...c,...d);
    mesh.uv.push(u0,0,u1,0,u1,1,u0,1);
    mesh.indices.push(i,i+1,i+2,i,i+2,i+3);
  }

  // Align the surround to the actual row. Positive depth is toward visitors.
  const bank=(s,h,d)=>[40.095-.956067*s-.293147*d,h,24.887+.293147*s-.956067*d];
  const face=(finish,left,right,low,high,bottom,top=bottom)=>{
    quad(finish,bank(left,low,bottom),bank(right,low,bottom),bank(right,high,top),bank(left,high,top));
  };
  const returnFace=(s,low,high,front,back,finish)=>{
    quad(finish,bank(s,low,front),bank(s,low,back),bank(s,high,back),bank(s,high,front));
  };
  // IMG_6142, 2026-09-11. The sign is a single strip with five machines
  // on each side. The old separate bank at the staffed counter is outside it.
  const left=-.217,right=15.57;
  face(ticket,left,right,2.334,3.045,.253);
  face(porcelain,left,right,1.805,2.334,.055,.248);
  quad(reveal,bank(left,1.805,.055),bank(right,1.805,.055),bank(right,1.805,-.26),bank(left,1.805,-.26));
  for(const [a,b,d] of [[left,-.015,.043],[14.92,right,.215]]){
    face(navy,a,b,.025,1.805,d);
    face(navy,a,b,1.805,2.334,d+.006,.252);
    returnFace(a,.025,1.805,d,-.37,navy);
    returnFace(b,.025,1.805,d,-.37,navy);
  }
  for(const s of [left,right])returnFace(s,1.805,3.045,.253,-.29,navy);
  quad(reveal,bank(left,3.045,.253),bank(right,3.045,.253),bank(right,3.045,-.33),bank(left,3.045,-.33));

  // Clad the two redundant inner fronts. Keep each finish inside the
  // existing collision margins, including between the small metal posts.
  face(porcelain,4.032,10.789,.03,1.805,.019);
  face(porcelain,9.71,10.789,.03,1.805,.058);
  for(const [a,b,d] of [[5.49,5.82,.241],[6.43,6.76,.259],[7.43,7.77,.207],[8.38,8.72,.184],[9.24,9.58,.211]]){
    face(porcelain,a,b,.04,1.805,d);
    returnFace(a,.04,1.805,d,.019,porcelain);
    returnFace(b,.04,1.805,d,.019,porcelain);
    quad(porcelain,bank(a,1.805,.055),bank(b,1.805,.055),bank(b,1.805,d),bank(a,1.805,d));
  }
  for(const [[x,z],[xx,zz]] of fronts){
    const length=Math.hypot(xx-x,zz-z);
    const dx=-(zz-z)*.018/length,dz=(xx-x)*.018/length;
    const a=[x+dx,.012,z+dz],b=[xx+dx,.012,zz+dz];
    quad(machine,a,b,[b[0],1.796,b[2]],[a[0],1.796,a[2]]);
  }

  // The old projecting black displays and defocused lettering are on
  // separate wall facets. A narrow continuous return conceals their undersides.
  // Follow the same arc as PLATFORM111 while staying below its bottom edge.
  // The photographed LED face is 20 cm proud of the old mounting line.
  const arc=platform.points.map(([e,n])=>[e-origin.east,origin.north-n+.2]);
  const stations=[0];
  for(let i=1;i<arc.length;i++){
    const [x,z]=arc[i-1], [xx,zz]=arc[i];
    stations.push(stations[i-1]+Math.hypot(xx-x,zz-z));
  }
  function wall(s,h,inset){
    const i=Math.max(1,stations.findIndex(stop=>stop>=s)),[x,z]=arc[i-1],[xx,zz]=arc[i];
    const len=stations[i]-stations[i-1],u=(s-stations[i-1])/len;
    return [x+(xx-x)*u+(zz-z)*inset/len,h,z+(zz-z)*u-(xx-x)*inset/len];
  }
  const start=51.19,end=87.95,top=3.50;
  // Black sill visible under the LED, in front of the superseded timetable,
  // clock and advertising panels. Do not cover the shops below it.
  const edge=platform.points[0][2]-origin.up;
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1], b=stations[i], lip=-.215;
    quad('#101317',wall(a,3.49,lip),wall(b,3.49,lip),wall(b,edge+.012,lip),wall(a,edge+.012,lip));
    quad('#29292c',wall(a,3.49,lip),wall(b,3.49,lip),wall(b,3.49,1.47),wall(a,3.49,1.47));
  }
  for(const s of [0.001,110.996])quad('#101317',wall(s,3.49,-.215),wall(s,3.49,1.47),wall(s,edge,1.47),wall(s,edge,-.215));
  const breaks=[start,...stations.filter(t=>t>start&&t<end),71.07,end].sort((a,b)=>a-b);
  for(let i=1;i<breaks.length;i++){
    const a=breaks[i-1], b=breaks[i],base=b<=71.07?3.03:3.49;
    const inset=s=>Math.min(.406,.22+(end-s)*.045);
    const ll=wall(a,base,inset(a)),lr=wall(b,base,inset(b));
    quad(porcelain,ll,lr,wall(b,top,.245),wall(a,top,.245));
    quad(reveal,ll,lr,wall(b,base,1.47),wall(a,base,1.47));
  }
  for(const [s,base,d] of [[start,3.03,.406],[end,3.49,.22]]){
    quad(reveal,wall(s,base,d),wall(s,base,1.48),wall(s,top,1.48),wall(s,top,.245));
  }
  quad(reveal,wall(71.07,3.03,.406),wall(71.07,3.03,1.47),wall(71.07,3.49,1.47),wall(71.07,3.49,.406));

  // Keep the observed text "승차권 변경 · 반환" at its photographic aspect
  // ratio. Extend the plain navy backing only to the ends of the old fascia.
  const strip=[51.17,57.07,60.416,64.60,67.55,69.9];
  const point=(s,y)=>wall(s,y,.965);
  for(let i=1;i<strip.length;i++){
    const a=strip[i-1],b=strip[i],photo=a>=57.07&&b<=64.60;
    quad(photo?windowSign:counter,point(a,2.53),point(b,2.53),point(b,3.03),point(a,3.03),
      photo?(a-57.07)/7.53:0,photo?(b-57.07)/7.53:1);
    quad(counter,point(a,2.53),point(b,2.53),wall(b,2.53,1.42),wall(a,2.53,1.42));
  }
  for(const s of [strip[0],strip.at(-1)])
    quad(counter,point(s,2.53),wall(s,2.53,1.42),wall(s,3.03,1.42),point(s,3.03));

  // The 2F return is a separate straight panel, perpendicular to the main
  // ribbon. Only its far end is visible in IMG_6171. Keep the rest dark.
  const side=(z,y,offset)=>[1.741+(32.999-z)*.044/18.584+offset,y,z];
  quad('#101317',side(32.999,3.72,.012),side(14.415,3.72,.012),
    side(14.415,6.16,.012),side(32.999,6.16,.012));
  // Preserve 750:250 over 6.24 × 2.08 m. The corner wall hides z > 31.7.
  quad(root+'side-panel.webp',side(31.4,3.90,.026),side(25.16,3.90,.026),
    side(25.16,5.98,.026),side(31.4,5.98,.026));

  // Existing tilted 3F:details display, 18 mm forward of its front plane.
  // The two separate platform signs flanking the display remain untouched.
  quad(root+'upper-gate.webp',[-1.068,9.815,32.188],[-5.180,9.819,32.422],
    [-5.211,11.175,32.151],[-1.084,11.171,31.921]);
  return [...meshes.values()];
}

export async function createTicketSigns(C,viewer,site){
  if(site!==platform.site)return null;
  const frame=C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(...platform.origin));
  const world=p=>C.Matrix4.multiplyByPoint(frame,new C.Cartesian3(...toENU(p)),new C.Cartesian3());
  const collection=viewer.scene.primitives.add(new C.PrimitiveCollection());
  let disposed=false;
  function destroy(){
    if(disposed)return;
    disposed=true;
    viewer.scene.primitives.remove(collection);
  }
  try{
    for(const {image,color,positions,uv,indices} of ticketSignMeshes()){
      const corners=[],normals=[];
      for(let i=0;i<positions.length;i+=12){
        const [a,b,c,d]=[0,3,6,9].map(j=>world(positions.slice(i+j,i+j+3)));
        corners.push(a,b,c,d);
        const u=C.Cartesian3.subtract(b,a,new C.Cartesian3()),v=C.Cartesian3.subtract(d,a,new C.Cartesian3());
        const n=C.Cartesian3.normalize(C.Cartesian3.cross(u,v,new C.Cartesian3()),new C.Cartesian3());
        for(let k=0;k<4;k++)normals.push(n.x,n.y,n.z);
      }
      const geometry=new C.Geometry({attributes:{
        position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values:new Float64Array(corners.flatMap(p=>[p.x,p.y,p.z]))}),
        normal:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,componentsPerAttribute:3,values:new Float32Array(normals)}),
        st:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,componentsPerAttribute:2,values:new Float32Array(uv)}),
      },indices:new Uint16Array(indices),primitiveType:C.PrimitiveType.TRIANGLES,boundingSphere:C.BoundingSphere.fromPoints(corners)});
      const material=image?C.Material.fromType('Image',{image}):C.Material.fromType('Color',{color:C.Color.fromCssColorString(color)});
      collection.add(new C.Primitive({
        geometryInstances:new C.GeometryInstance({geometry}),
        appearance:new C.MaterialAppearance({material,materialSupport:C.MaterialAppearance.MaterialSupport.TEXTURED,flat:true,faceForward:true,closed:false,translucent:false}),
        asynchronous:false,allowPicking:false,
      }));
    }
    collection.show=false;
    return {destroy,setVisible(show){
      if(disposed||collection.show===Boolean(show))return;
      collection.show=Boolean(show);
      viewer.scene.requestRender();
    }};
  }catch(error){destroy();throw error;}
}
