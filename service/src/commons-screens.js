import {connectDepartures} from '../app/seoul-departure-board.js';
import * as T from 'three';
import {
  PLATFORM111, PLATFORM111_SURFACES, platform111Spans, platform111VisibleOnFloor,
} from '../app/seoul-platform111.js';

// Match the Cesium mesh one span at a time. The UV origin is at the corner
// end, so the departure display is always on the right when facing the wall.
function panelGeometry(surface,origin){
  const positions=[],uv=[],indices=[];
  const scale=1/(surface.end-surface.start);
  for(const span of platform111Spans(surface)){
    const offset=positions.length/3;
    const {a,b}=span;
    for(const [point,height] of [[a,0],[b,0],[b,PLATFORM111.height],[a,PLATFORM111.height]]){
      positions.push(point[0]-origin.east0,point[2]-origin.up0+height,origin.north0-point[1]);
    }
    const u0=(span.start-surface.start)*scale,u1=(span.end-surface.start)*scale;
    uv.push(u0,0,u1,0,u1,1,u0,1);
    indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export async function createCommonsScreens(scene,hall,onChange){
  const loader=new T.TextureLoader();
  const meshes=[],textures=[];
  let disposed=false,stop,live;
  function dispose(){
    if(disposed)return;
    disposed=true;stop?.();live?.dispose();
    for(const mesh of meshes){
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for(const texture of textures)texture.dispose();
  }
  try{
    // No carousel or shared texture between the two independent surfaces.
    const results=await Promise.allSettled(PLATFORM111_SURFACES.map(s=>loader.loadAsync(s.image)));
    for(const item of results)if(item.status==='fulfilled')textures.push(item.value);
    const failure=results.find(item=>item.status==='rejected');
    if(failure)throw failure.reason;
    for(const [i,surface] of PLATFORM111_SURFACES.entries()){
      const texture=textures[i];
      texture.colorSpace=T.SRGBColorSpace;
      texture.anisotropy=4;
      const material=new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,toneMapped:false,
        polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
      const mesh=new T.Mesh(panelGeometry(surface,hall.origin),material);
      mesh.renderOrder=2;
      mesh.userData={floor:PLATFORM111.floor,assetId:PLATFORM111.id,surfaceId:surface.id};
      meshes.push(mesh);
      scene.add(mesh);
    }
    const panel=meshes.find(o=>o.userData.surfaceId===PLATFORM111.tids.id);
    const base=panel.material,photo=base.map;
    stop=connectDepartures(canvas=>{
      const previous=live;
      live=canvas?new T.CanvasTexture(canvas):null;
      if(live){live.colorSpace=T.SRGBColorSpace;live.anisotropy=4}
      base.map=live||photo;
      if(panel.material.uniforms?.imageMap)panel.material.uniforms.imageMap.value=base.map;
      previous?.dispose();onChange?.();
    },photo.image);
    return {
      meshes,
      setVisibility(floor){
        if(disposed)return;
        const show=platform111VisibleOnFloor(floor);
        if(meshes.every(mesh=>mesh.visible===show))return;
        for(const mesh of meshes)mesh.visible=show;
        onChange?.();
      },
      dispose,
    };
  }catch(error){
    dispose();
    throw error;
  }
}
