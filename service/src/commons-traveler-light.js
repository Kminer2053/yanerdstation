import * as T from 'three';
import {daylight} from './station-materials.js';

// The wardrobe and the in-game traveler share materials. Only the station
// renderer supplies this side/key light. Keep product labels and eyes unlit.
export function lightTravelers(scene,shared){
  const actors=scene.children.filter(o=>o.isInstancedMesh&&o.name.startsWith('avatar:'));
  const lit=new Set();
  function light(program){
    const {sunVector,sunset,night,passage}=shared;
    Object.assign(program.uniforms,{sunVector,sunset,night,passage});
    program.vertexShader='varying vec3 subject;\n'+program.vertexShader.replace('#include <project_vertex>',`
      subject=(instanceMatrix*vec4(transformed,1.)).xyz;
      #include <project_vertex>
    `);
    program.fragmentShader='varying vec3 subject;\n'+daylight+program.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 nW=transformNormalByInverseViewMatrix(normal,viewMatrix);
      vec3 toEye=normalize(cameraPosition-subject);
      vec3 sky=normalize(vec3(.24,.44,.79));
      vec3 lamp=normalize(vec3(-.63,.72,-.14));
      float edge=pow(1.-abs(dot(nW,toEye)),3.);
      float direct=beam(subject,.08)*(1.-night);
      float rim=pow(max(0.,dot(nW,sky)),2.);
      float bounce=max(0.,dot(nW,lamp));
      float glass=smoothstep(121.,135.,length(radial(subject)));
      vec3 warm=vec3(1.,.68,.39),blue=vec3(.26,.55,1.);
      vec3 rimColor=mix(vec3(.64,.84,1.),warm,sunset);
      outgoingLight*=.82+.63*direct+.13*glass;
      outgoingLight+=diffuseColor.rgb*(warm*bounce*(.46+night*.18)+blue*rim*(.16+.38*night));
      outgoingLight+=edge*(mix(rimColor,blue,night)*(.028+rim*(.24+glass*.36))
                    +warm*.135*bounce+sunlight()*direct*.19);
      #include <opaque_fragment>
    `);
  }
  for(const actor of actors){
    const m=actor.material;
    if(m.isMeshStandardMaterial&&!lit.has(m)){lit.add(m);m.onBeforeCompile=light}
  }
  // Use the animated shoe and wheel centres, including step and jump height.
  // One instanced decal draw for all participants. No extra shadow camera.
  const feet=actors.filter(o=>o.name==='avatar:shoes'||o.name==='avatar:case-wheels');
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.ShaderMaterial({vertexShader:`
      varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*viewMatrix*instanceMatrix*vec4(position,1.);}
    `,fragmentShader:`
      varying vec2 v;
      void main(){float d=dot(v,v);gl_FragColor=vec4(.003,.002,.008,.79*exp(-4.4*d)+.14*exp(-2.*d));}
    `,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}),
    feet.reduce((n,m)=>n+m.instanceMatrix.count,0));
  mesh.name='sole-contact';mesh.frustumCulled=false;mesh.count=0;scene.add(mesh);
  const m=new T.Matrix4(),yAxis=new T.Vector3(0,1,0),pos=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion();
  return {
    mesh,
    update(level){
      mesh.count=0;
      for(const batch of feet){
        if(!batch.visible)continue;
        const wheel=batch.name.endsWith('wheels');
        for(let i=0;i<batch.count;i++){
          batch.getMatrixAt(i,m);
          const e=m.elements, lift=e[13]-level-(wheel ? .036 : .076);
          if(lift>.21||lift<-.14)continue;
          const spread=1.-Math.max(0,lift)*3.;
          pos.set(e[12],level+.011,e[14]);
          q.setFromAxisAngle(yAxis,Math.atan2(e[8],e[10]));
          scale.set((wheel ? .22 : .43)*spread,1,(wheel ? .26 : .63)*spread);
          mesh.setMatrixAt(mesh.count++,m.compose(pos,q,scale));
        }
      }
      mesh.instanceMatrix.needsUpdate=true;
    },
    dispose(){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()}
  };
}
