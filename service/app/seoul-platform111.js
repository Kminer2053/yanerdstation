import {connectDepartures} from './seoul-departure-board.js';
import config from './seoul-platform111.json' with {type:'json'};
export const PLATFORM111=Object.freeze(config);
// Both floors look at the same physical ribbon. Only its two content slots vary.
export const PLATFORM111_SURFACES=Object.freeze([config.media,config.tids]);
export const platform111VisibleOnFloor=floor=>config.enabled && config.visibleFloors.includes(floor);
export const platform111Surface=value=>PLATFORM111_SURFACES.find(s=>[s.id,s.alias,s.slotKey].includes(value));
export function isPlatform111Slot(slot){return slot?.site_id===config.site &&
  (PLATFORM111_SURFACES.some(s=>s.slotKey===slot.slot_key||s.alias===slot.slot_alias) || slot.target_asset_id===config.id);}
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function platform111Spans(surface,layout=config){
  const scale=layout.length/config.length;
  let total=0;const result=[];
  for(let i=1;i<layout.points.length;i++){
    const a=layout.points[i-1],b=layout.points[i],length=distance(a,b),lo=Math.max(total,surface.start*scale),hi=Math.min(total+length,surface.end*scale);
    if(hi-lo>1e-7){const at=s=>a.map((n,k)=>n+(b[k]-n)*(s-total)/length);
      result.push({a:at(lo),b:at(hi),start:lo/scale,end:hi/scale,physicalLength:hi-lo,normal:[(b[1]-a[1])/length,-(b[0]-a[0])/length,0]});}
    total+=length;
  }return result;
}
export function platform111SurfaceCenter(surface,layout=config){
  const s=(surface.start+surface.end)/2,span=platform111Spans(surface,layout).find(p=>p.start<=s && p.end>=s);
  const t=(s-span.start)/(span.end-span.start);
  return span.a.map((n,k)=>n+(span.b[k]-n)*t+(k===2?layout.height/2:0));
}
// Unit square -> photographed quadrilateral, in top-left image coordinates.
// Sampling the actual photo avoids inventing timetable text during image repair.
export function platform111Homography(q){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
  return [[x1-x0+g*x1,x3-x0+h*x3,x0],[y1-y0+g*y1,y3-y0+h*y3,y0],[g,h,1]];
}
// Frozen inventory uses hashed keys. Public editor approvals may arrive with
// their alias instead. If both identifiers are present, both must agree.
export function approvedPanelImages(replacements=[]){
  const find=surface=>replacements.find(item=>{
    const slot=item?.slot;
    return item?.image_url && item.is_active!==false &&
      (!item.review_status||item.review_status==='approved') &&
      (item.slot_key===surface.slotKey||item.slot_key===surface.alias) &&
      (!slot?.site_id||slot.site_id===config.site) &&
      (!slot?.target_asset_id||slot.target_asset_id===config.id) &&
      (!slot?.target_surface_id||slot.target_surface_id===surface.id) &&
      (!slot?.slot_alias||slot.slot_alias===surface.alias) &&
      (!slot?.slot_key||slot.slot_key===surface.slotKey||slot.slot_key===surface.alias);
  })?.image_url||'';
  const media=find(config.media),tids=find(config.tids);
  const path=url=>new URL(url,'https://seoul.yanerdstation.kr').pathname;
  // A media URL must never double as a train timetable, even with a new signature.
  const duplicate=!!tids && [media,config.media.image].some(url=>url&&path(url)===path(tids));
  return {[config.media.id]:media,[config.tids.id]:duplicate?'':tids};
}

export async function createPlatform111(C,viewer,site){
  const layout=config;
  if(!config.enabled || site!==config.site)return null;
  const frame=C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(...layout.origin));
  const world=p=>C.Matrix4.multiplyByPoint(frame,new C.Cartesian3(...p),new C.Cartesian3());
  const collection=viewer.scene.primitives.add(new C.PrimitiveCollection());
  const source=new C.CustomDataSource(layout.id);await viewer.dataSources.add(source);
  const properties={facilityAssetId:config.id,targetAssetId:config.id,floor:layout.floor,surveyed:false};
  const records=[];
  for(const surface of PLATFORM111_SURFACES){
    // Do not start an asynchronous URL texture in the slot used by the
    // changing timetable. Cesium can complete the old URL after the canvas
    // has been uploaded, leaving the photograph visible for a whole minute.
    const loadFallback=surface===config.tids&&typeof Image!=='undefined'&&C.Material.DefaultImageId;
    const fallback=loadFallback?C.Material.DefaultImageId:surface.image;
    const material=new C.Material({fabric:{
      type:'Platform111FieldPhoto',
      uniforms:{image:fallback,scaleU:1,scaleV:1},
      source:`czm_material czm_getMaterial(czm_materialInput materialInput){
        czm_material m=czm_getDefaultMaterial(materialInput);
        vec2 uv=(materialInput.st-0.5)*vec2(scaleU,scaleV)+0.5;
        vec3 rgb=texture(image,clamp(uv,vec2(0.0),vec2(1.0))).rgb;
        bool inside=all(greaterThanEqual(uv,vec2(0.0)))&&all(lessThanEqual(uv,vec2(1.0)));
        m.diffuse=inside?czm_gammaCorrect(rgb):vec3(0.01);m.alpha=1.0;return m;
      }`}});
    records.push({surface,material,fallback,url:'',request:0});
    for(const [index,span] of platform111Spans(surface,layout).entries()){
      const {a,b,normal}=span,corners=[a,b,b.map((n,k)=>n+(k===2?layout.height:0)),a.map((n,k)=>n+(k===2?layout.height:0))].map(world);
      const edge1=C.Cartesian3.subtract(corners[1],corners[0],new C.Cartesian3()),edge2=C.Cartesian3.subtract(corners[3],corners[0],new C.Cartesian3());
      const n=C.Cartesian3.normalize(C.Cartesian3.cross(edge1,edge2,new C.Cartesian3()),new C.Cartesian3());
      const u0=(span.start-surface.start)/(surface.end-surface.start),u1=(span.end-surface.start)/(surface.end-surface.start);
      const geometry=new C.Geometry({attributes:{
        position:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values:new Float64Array(corners.flatMap(p=>[p.x,p.y,p.z]))}),
        normal:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,componentsPerAttribute:3,values:new Float32Array(Array.from({length:4},()=>[n.x,n.y,n.z]).flat())}),
        st:new C.GeometryAttribute({componentDatatype:C.ComponentDatatype.FLOAT,componentsPerAttribute:2,values:new Float32Array([u0,0,u1,0,u1,1,u0,1])})},
        indices:new Uint16Array([0,1,2,0,2,3]),primitiveType:C.PrimitiveType.TRIANGLES,boundingSphere:C.BoundingSphere.fromPoints(corners)});
      const entity=new C.Entity({id:`${layout.id}:${surface.id}:${index}`,name:`${config.label} · ${surface.label}`,
        properties:{...properties,targetSurfaceId:surface.id,replacementSlot:surface.alias,replacementSlotKey:surface.slotKey}});
      collection.add(new C.Primitive({geometryInstances:new C.GeometryInstance({geometry,id:entity}),
        appearance:new C.MaterialAppearance({material,materialSupport:C.MaterialAppearance.MaterialSupport.TEXTURED,flat:true,faceForward:true,closed:false,translucent:false}),asynchronous:false}));
      // Keep the backing inside the photographed display silhouette.
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      const rotation=C.Matrix4.multiply(frame,C.Matrix4.fromRotationTranslation(C.Matrix3.fromRotationZ(angle)),new C.Matrix4());
      const orientation=C.Quaternion.fromRotationMatrix(C.Matrix4.getMatrix3(rotation,new C.Matrix3()));
      const center=a.map((v,k)=>(v+b[k])/2-normal[k]*(layout.depth/2+.015));
      source.entities.add({id:`${entity.id}:back`,name:config.label,properties,position:world([center[0],center[1],center[2]+layout.height/2]),orientation,
        box:{dimensions:new C.Cartesian3(span.physicalLength+.003,layout.depth,layout.height),material:C.Color.fromCssColorString('#12191c'),shadows:C.ShadowMode.DISABLED}});
    }
  }
  let disposed=false;
  let activeBoard=null;
  function setImage(record,image){
    record.approved=image;
    if(record.surface===config.tids&&activeBoard)image=activeBoard;
    const {surface,material}=record;
    // Preserve the aspect of older approved canvases even if they were
    // prepared for the previous estimated panel height.
    const panelRatio=(surface.end-surface.start)/config.height;
    const imageRatio=image?(image.naturalWidth||image.width)/(image.naturalHeight||image.height):panelRatio;
    material.uniforms.scaleU=Math.max(1,panelRatio/imageRatio);
    material.uniforms.scaleV=Math.max(1,imageRatio/panelRatio);
    material.uniforms.image=image||record.fallback;
    viewer.scene.requestRender();
  }
  const board=records.find(r=>r.surface===config.tids);
  let photo;
  if(board.fallback!==board.surface.image){
    photo=new Image();
    photo.onload=()=>{
      if(disposed)return;
      board.fallback=photo;
      if(!activeBoard&&!board.approved)setImage(board,null);
    };
    photo.src=board.surface.image;
  }
  const stop=connectDepartures(canvas=>{
    activeBoard=canvas;
    setImage(board,board.approved||null);
  },photo);
  return {source,collection,
    setVisible(show){
      if(disposed)return;
      source.show=collection.show=!!show;
      viewer.scene.requestRender();
    },
    setReplacements(replacements=[]){
      if(disposed)return;
      const images=approvedPanelImages(replacements);
      for(const record of records){
        const url=images[record.surface.id];
        if(url===record.url)continue;
        record.url=url;
        const request=++record.request;
        setImage(record,null);
        if(!url)continue;
        const image=new Image();
        image.crossOrigin='anonymous';
        image.onload=()=>{
          if(disposed||request!==record.request)return;
          // A mislabelled long advertising strip cannot fill the TIDS slot.
          if(record.surface===config.tids&&image.naturalWidth/image.naturalHeight>4) return;
          setImage(record,image);
        };
        image.onerror=()=>{
          if(disposed||request!==record.request)return;
          record.url='';
          setImage(record,null);
        };
        image.src=url;
      }
    },
    surfacePosition(id,extra=0){const p=platform111SurfaceCenter(platform111Surface(id)||config.media,layout);p[2]+=extra;return world(p);},
    focus(id,duration=.7){const surface=platform111Surface(id)||config.media,isTids=surface===config.tids;
      const center=isTids?this.surfacePosition(surface.id):world(layout.focusCenter||[39,53,config.points[0][2]+config.height/2]);
      viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
      viewer.camera.flyToBoundingSphere(new C.BoundingSphere(center,isTids?10:49),{duration,
        offset:new C.HeadingPitchRange(C.Math.toRadians(isTids?170:145),isTids?-.08:-.32,isTids?24:104)});return true;},
    destroy(){
      if(disposed)return;
      disposed=true;stop();
      records.forEach(r=>r.request++);
      viewer.dataSources.remove(source,true);
      viewer.scene.primitives.remove(collection);
    }
  };
}
