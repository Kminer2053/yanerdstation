import * as T from 'three';
import {ticketSignMeshes} from '../app/seoul-ticket-signs.js';

// The same local metre geometry as the Cesium view, without a second layout.
export async function createTicketSigns(scene){
  const group=new T.Group(),loader=new T.TextureLoader();
  group.name='station-signs';
  const sources=ticketSignMeshes();
  const images=sources.filter(source=>source.image);
  const textures=new Map();
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    group.removeFromParent();
    for(const mesh of group.children){
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    for(const texture of textures.values())texture.dispose();
    textures.clear();
  }
  try{
    const loaded=await Promise.allSettled(images.map(({image})=>loader.loadAsync(image)));
    for(const [i,result] of loaded.entries()){
      if(result.status!=='fulfilled')continue;
      result.value.colorSpace=T.SRGBColorSpace;
      result.value.anisotropy=4;
      textures.set(images[i].image,result.value);
    }
    const failure=loaded.find(entry=>entry.status==='rejected');
    if(failure)throw failure.reason;
    for(const {positions,indices,uv,color,image} of sources){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const material=new T.MeshBasicMaterial({
        ...(image?{map:textures.get(image)}:{color}),side:T.DoubleSide,toneMapped:false,
        polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
      });
      const mesh=new T.Mesh(geometry,material);
      mesh.name='station-signs';
      mesh.userData.floor=image?.endsWith('/upper-gate.webp')?'3F':'2F';
      mesh.raycast=()=>{}; // Leave the original facility targets selectable.
      mesh.renderOrder=2;
      group.add(mesh);
    }
    scene.add(group);
    return {group,dispose,setVisibility(floor,overview){
      for(const m of group.children)m.visible=!overview||m.userData.floor===floor;
    }};
  }catch(error){dispose();throw error;}
}
