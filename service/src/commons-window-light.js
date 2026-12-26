import * as T from 'three';
import {daylight} from './station-materials.js';

// Parallel rays through the actual arc of glass. Every point along one ray
// shares a coordinate on the ground, so cache the expensive curved-window
// intersection once per solar step instead of ray tracing it for every pixel.
export function createWindowLight(renderer,shared) {
  const scene=new T.Scene(),camera=new T.Camera();
  const pass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{sunVector:shared.sunVector,passage:shared.passage},depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:daylight+`
      varying vec2 at;
      void main(){
        vec2 floorPoint=at*vec2(176.,80.)-vec2(88.,42.);
        float light=beam(vec3(floorPoint.x,0.,floorPoint.y),.012);
        gl_FragColor=vec4(light,0.,0.,1.);
      }`
  }));
  pass.frustumCulled=false;scene.add(pass);
  let target,lastX,lastZ;
  return {
    update(active){
      if(!active){
        target?.dispose();target=null;shared.lightField.value=null;return;
      }
      const {x,z}=shared.sunVector.value;
      if(target&&lastX===x&&lastZ===z)return;
      if(!target)target=new T.WebGLRenderTarget(2048,960,{depthBuffer:false,format:T.RedFormat,
        minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true});
      const previous=renderer.getRenderTarget();
      renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(previous);
      shared.lightField.value=target.texture;
      lastX=x;lastZ=z;
    },
    dispose(){target?.dispose();pass.geometry.dispose();pass.material.dispose()}
  };
}
