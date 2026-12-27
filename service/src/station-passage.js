// Shared by the station map and the walkable scene. Metres from the same
// station origin, X east, Y above the 2F deck, Z south. Scenery only.
const smooth=(value,lo,hi)=>{const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));return t*t*(3-2*t)};
export function glintStrength(x,y,z,passage){
    if(!passage.power||z<42||z>=64||y>9)return 0;
    const dx=x-3.82,dz=64-z;
    const offset=Math.atan2(dx,dz)-passage.x*.55;
    const glancing=Math.exp(-offset*offset*3.4);
    if(glancing<.01)return 0;
    return passage.power*smooth(dz,1.5,4)*(1-smooth(dz,14,22))
      *(.19*glancing+.81*Math.exp(-offset*offset*78));
}

export const passageBeam=/*glsl*/`
float sideBeam(vec3 p,float softness){
  // A ray must clear the underside of the end of the actual canopy.
  float height=p.y+(78.22-p.z)/max(.01,passage.z);
  float edge=1.-smoothstep(10.98-softness,11.33+softness,height);
  return edge*passage.y*band(p.z,40.,69.,1.1)*band(p.x,-41.,32.,2.);
}
`;

export const passageGlow=/*glsl*/`
float visibleOpening(vec3 center,vec2 pixelSize){
    // Occlude the glint behind signs, beams and people. Several depth
    // samples around the source soften the edge as a column passes.
    vec2 o=center.xy;
    vec2 px=pixelSize*3.;
    vec2 range=center.zz-vec2(.77,.03);
    return .4*smoothstep(range.x,range.y,zAt(o))
      +.15*(smoothstep(range.x,range.y,zAt(o+px))+smoothstep(range.x,range.y,zAt(o-px))
          +smoothstep(range.x,range.y,zAt(o+vec2(px.x,-px.y)))+smoothstep(range.x,range.y,zAt(o-vec2(px.x,-px.y))));
}
vec3 openingGlow(vec2 tex,vec2 o,float aspect,float amount){
    vec2 delta=(tex-o)*vec2(aspect,1.);
    float radius=length(delta);
    if(amount>.001&&radius<.8){
      vec2 axis=normalize(vec2(1.-2.*o.x,-.62));
      float along=dot(delta,axis);
      float slant=dot(delta,vec2(-axis.y,axis.x))/(.089+max(0.,along));
      float spread=.345*exp(-slant*slant*11.)+.40*exp(-pow(abs(slant-.17)*26.,2.))
                  +.19*exp(-pow(abs(slant+.34)*16.,2.));
      float veil=spread*exp(-3.15*radius)*smoothstep(-.055,.058,along);
      float star=0.;
      for(int i=0;i<4;i++){
        float a=.785398*float(i)+.091;
        float crossD=abs(dot(delta,vec2(sin(a),cos(a))));
        star+=exp(-crossD/(.00096+.007*radius))*exp(-radius*(i==2?17.:33.));
      }
      float shine=exp(-radius*radius*1200.)+.135*exp(-radius*radius*60.);
      vec3 gold=vec3(1.,.77,.44);
      return amount*(1.-smoothstep(.5,.8,radius))*(gold*veil*1.68
        +vec3(1.,.89,.69)*(star*1.6+shine*2.25+exp(-radius*radius*9500.)*4.85));
    }
    return vec3(0.);
}
`;

export const passageLandscape=/*glsl*/`
float shash(vec2 q){vec3 a=fract(vec3(q.xyx)*vec3(.1031,.11369,.13787));a+=dot(a,a.yzx+19.19);return fract((a.x+a.y)*a.z);}
float sm(vec2 q){
 vec2 v=floor(q),u=fract(q);u=u*u*(3.-2.*u);
 return mix(mix(shash(v),shash(v+vec2(1.,0.)),u.x),mix(shash(v+vec2(0.,1.)),shash(v+1.),u.x),u.y);
}
float field(vec2 a,bool highDetail){
 float s=0.,c=.55;
 for(int i=0;i<4;i++){if(!highDetail&&i==2) break;s+=sm(a)*c;a=mat2(1.8,1.,-1.,1.8)*a+13.73;c*=.492;}
 return s;
}
vec3 landscape(vec3 ray,vec3 stationEye,float warmth,float dark,float eastSlope,bool detailed){
 float y=ray.y;
 vec3 sky=mix(vec3(1.42,1.72,1.9),vec3(.113,.51,1.11),smoothstep(-.067,.235,y));
 float fog=field(ray.xz/(max(.055,y+.095))*vec2(2.35,4.1)+vec2(71.3,54.8),detailed);
 sky=mix(sky,vec3(2.,2.08,2.16),smoothstep(.46,.74,fog)*smoothstep(.0,.12,y)*.96);
 float a=atan(ray.x,ray.z);
 float low=1.-smoothstep(-.01,.34,y);
 float dusk=warmth*(.46+.54*exp(-2.6*abs(a-eastSlope*.35)));
 sky=mix(sky,mix(vec3(.15,.255,.61),vec3(2.8,1.03,.41),low),dusk*.87);
 sky=mix(sky,mix(vec3(.005,.014,.06),vec3(.078,.122,.236),low),dark);
 if(y>.16)return sky;
 for(int i=0;i<3;i++){
   float f=float(i);
   float h=.079-.032*f+(.45-field(vec2(a*4.91+f*28.3,1.),detailed))*.118;
   vec3 color=mix(vec3(.50,.786,1.064),vec3(.27,.446,.576),f*.5);
   color=mix(color,color*vec3(1.38,.737,.644),dusk);
   color=mix(color,vec3(.037,.065,.137)*(1.-.3*f),dark);
   sky=mix(sky,color,1.-smoothstep(h-.005,h+.005,y));
 }
 // Low-contrast skyline beyond the railway. No identified landmark.
 for(int i=0;i<2;i++){
   float t=float(i);
   float u=(a+(stationEye.x*ray.z-stationEye.z*ray.x)*(i==0?.00128:.00257))*(i==0?42.:22.)+33.*t;
   float id=floor(u);
   float h=shash(vec2(id,12.+t))*.069-.026-.035*t;
   float m=(1.-smoothstep(h-.002,h+.001,y))*smoothstep(.08,.12,fract(u));
   float b=shash(vec2(id,7.))*.29-.12*t;
   vec3 walls=vec3(.31,.451,.57)+b+.16*step(.72,fract(u));
   float win=smoothstep(.2,.4,fract(u*7.))*(1.-smoothstep(.69,.85,fract(u*7.)))
            *smoothstep(.24,.49,fract(y*148.))*(1.-smoothstep(.57,.82,fract(y*148.)));
   float on=step(.61,shash(floor(vec2(u*7.,y*148.))));
   walls*=mix(vec3(1.),vec3(1.22,.69,.61),dusk);
   walls=mix(walls,walls*vec3(.051,.073,.12)+vec3(1.15,.64,.24)*win*on,dark);
   sky=mix(sky,walls+.074*win*(1.-dark),m*smoothstep(-.105,-.025,y));
 }
 // Platform level below the deck, low detail through distance haze.
 if(y<-.001){
   float d=(-7.8-stationEye.y)/y;
   vec2 g=stationEye.xz+ray.xz*d;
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
   yard=mix(yard,yard*vec3(.055,.084,.166)+lamps*vec3(1.32,.75,.27),dark);
   sky=mix(sky,yard,(1.-smoothstep(56.,180.,d))*.92);
 }
 return sky;
}
`;
