import {passageLandscape} from './station-passage.js';
import * as T from 'three';

// The sky stays behind the original roof and trusses. The distant skyline,
// platform canopies and tracks are scenery, never selectable station data.
// Draw after opaque geometry so covered pixels skip the procedural shading.
export function createHorizon(map){
  const uniforms={
    original:{value:map},tint:{value:new T.Color()},evening:{value:0},
    darkness:{value:0},detail:{value:true},outside:{value:false},east:{value:0}
  };
  const material=new T.ShaderMaterial({
    uniforms,side:T.BackSide,depthWrite:false,fog:false,toneMapped:false,
    vertexShader:/*glsl*/`
      varying vec3 wp;
      varying vec2 st;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        wp=p.xyz;st=uv;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:horizon
  });
  const sky=new T.Mesh(new T.SphereGeometry(1000,24,12),material);
  sky.name='station-horizon';sky.renderOrder=500;
  return {sky,
    update(light,color){
      uniforms.tint.value.copy(color);
      uniforms.evening.value=light.warmth;
      uniforms.darkness.value=light.darkness;
      uniforms.east.value=light.passage.x;
    },
    view(overview,low){
      uniforms.outside.value=!overview;
      uniforms.detail.value=!low;
    }
  };
}

const horizon=/*glsl*/`
varying vec3 wp;
varying vec2 st;
uniform sampler2D original;
uniform vec3 tint;
uniform float evening,darkness,east;
uniform bool detail,outside;
${passageLandscape}
void main(){
 vec3 ray=normalize(wp-cameraPosition);
 float weight=outside?smoothstep(31.,43.,cameraPosition.z)*smoothstep(-.46,.04,ray.z):0.;
 vec3 col=texture2D(original,st).rgb*tint;
 if(weight>0.)col=mix(col,landscape(ray,cameraPosition,evening,darkness,east,detail),weight);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}
`;
