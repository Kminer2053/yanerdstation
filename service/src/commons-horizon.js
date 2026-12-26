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
float shash(vec2 q){vec3 a=fract(vec3(q.xyx)*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
float sm(vec2 q){
 vec2 v=floor(q),u=fract(q);u=u*u*(3.-2.*u);
 return mix(mix(shash(v),shash(v+vec2(1.,0.)),u.x),mix(shash(v+vec2(0.,1.)),shash(v+1.),u.x),u.y);
}
float field(vec2 a){
 float s=0.,c=.55;
 for(int i=0;i<4;i++){if(!detail&&i==2) break;s+=sm(a)*c;a=mat2(1.8,1.,-1.,1.8)*a+13.73;c*=.492;}
 return s;
}
vec3 landscape(vec3 ray){
 float y=ray.y;
 vec3 sky=mix(vec3(1.42,1.72,1.9),vec3(.113,.51,1.11),smoothstep(-.067,.235,y));
 float fog=field(ray.xz/(max(.055,y+.095))*vec2(2.35,4.1)+vec2(71.3,54.8));
 sky=mix(sky,vec3(2.,2.08,2.16),smoothstep(.46,.74,fog)*smoothstep(.0,.12,y)*.96);
 float a=atan(ray.x,ray.z);
 float low=1.-smoothstep(-.01,.34,y);
 float dusk=evening*(.46+.54*exp(-2.6*abs(a-east*.35)));
 sky=mix(sky,mix(vec3(.15,.255,.61),vec3(2.8,1.03,.41),low),dusk*.87);
 sky=mix(sky,mix(vec3(.005,.014,.06),vec3(.078,.122,.236),low),darkness);
 if(y>.16)return sky;
 for(int i=0;i<3;i++){
   float f=float(i);
   float h=.079-.032*f+(.45-field(vec2(a*4.91+f*28.3,1.)))*.118;
   vec3 color=mix(vec3(.50,.786,1.064),vec3(.27,.446,.576),f*.5);
   color=mix(color,color*vec3(1.38,.737,.644),dusk);
   color=mix(color,vec3(.037,.065,.137)*(1.-.3*f),darkness);
   sky=mix(sky,color,1.-smoothstep(h-.005,h+.005,y));
 }
 // Low-contrast skyline beyond the railway. No identified landmark.
 for(int i=0;i<2;i++){
   float t=float(i);
   float u=(a+(cameraPosition.x*ray.z-cameraPosition.z*ray.x)*(i==0?.00128:.00257))*(i==0?42.:22.)+33.*t;
   float id=floor(u);
   float h=shash(vec2(id,12.+t))*.069-.026-.035*t;
   float m=(1.-smoothstep(h-.002,h+.001,y))*smoothstep(.08,.12,fract(u));
   float b=shash(vec2(id,7.))*.29-.12*t;
   vec3 walls=vec3(.31,.451,.57)+b+.16*step(.72,fract(u));
   float win=smoothstep(.2,.4,fract(u*7.))*(1.-smoothstep(.69,.85,fract(u*7.)))
            *smoothstep(.24,.49,fract(y*148.))*(1.-smoothstep(.57,.82,fract(y*148.)));
   float on=step(.61,shash(floor(vec2(u*7.,y*148.))));
   walls*=mix(vec3(1.),vec3(1.22,.69,.61),dusk);
   walls=mix(walls,walls*vec3(.051,.073,.12)+vec3(1.15,.64,.24)*win*on,darkness);
   sky=mix(sky,walls+.074*win*(1.-darkness),m*smoothstep(-.105,-.025,y));
 }
 // Platform level below the deck, low detail through distance haze.
 if(y<-.001){
   float d=(-7.8-cameraPosition.y)/y;
   vec2 g=cameraPosition.xz+ray.xz*d;
   float run=g.x-.043*g.y;
   float f=abs(mod(run+2.45,4.9)-2.45);
   float twin=abs(f-.718);
   float edge=smoothstep(.04,.12+.001*d,twin);
   vec3 yard=vec3(.155,.218,.258)*(.91+.21*sm(g*.91));
   yard+=.16*(1.-edge)+.029*step(.71,fract(g.y*1.44))*(1.-smoothstep(.86,1.04,f));
   yard+=.058*sm(g*.26);
   yard*=1.-.47*smoothstep(6.5,7.,mod(run+8.,19.6))*(1.-smoothstep(8.9,9.3,mod(run+8.,19.6)));
   float w=mod(run+8.,19.6);
   if(w<7.){
    float val=mix(.94,.61,step(3.4,w))-.14*step(6.38,w);
    vec3 roof=vec3(.601,.732,.83)*(val+.06*fract(g.y*.28)-.026*cos(run*24.));
    roof+=.12*(1.-smoothstep(.0,.21,abs(w-3.4)));
    if(mod(g.y,36.)<6.2&&abs(w-3.4)<.81)roof*=vec3(.63,.76,.81);
    yard=roof;
   }
   yard*=mix(vec3(1.),vec3(1.46,.74,.47),dusk);
   float lamps=exp(-3.8*abs(w-6.64)-.36*abs(mod(g.y,16.)-8.));
   yard=mix(yard,yard*vec3(.055,.084,.166)+lamps*vec3(1.32,.75,.27),darkness);
   sky=mix(sky,yard,(1.-smoothstep(56.,180.,d))*.92);
 }
 return sky;
}
void main(){
 vec3 ray=normalize(wp-cameraPosition);
 float weight=outside?smoothstep(31.,43.,cameraPosition.z)*smoothstep(-.46,.04,ray.z):0.;
 vec3 col=texture2D(original,st).rgb*tint;
 if(weight>0.)col=mix(col,landscape(ray),weight);
 gl_FragColor=vec4(col,1.);
 #include <colorspace_fragment>
}
`;
