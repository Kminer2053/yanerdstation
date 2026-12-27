import {passageGlow} from './station-passage.js';
// All effects operate on the current 3D frame, in scene-linear light. No
// additional scene draw or history buffer, including on a camera cut.
export const optics = /*glsl*/`
varying vec2 tex;
uniform sampler2D source;
uniform sampler2D depthMap;
uniform vec2 pixel;
uniform vec2 clipPlanes;
uniform vec2 lens;
uniform float gain;
uniform float night;
uniform float focus;
uniform float grade;
uniform vec3 opening;
uniform float spark;

float zAt(vec2 uv){
  return clipPlanes.x / (1.-texture2D(depthMap,uv).x * clipPlanes.y);
}
${passageGlow}
vec3 viewPoint(vec2 uv) {
  return vec3((uv*2.-1.)*lens,-1.)*zAt(uv);
}
vec3 nearestTangent(vec3 a,vec3 b) {
  return abs(a.z)<abs(b.z)?a:b;
}
// Use one-sided depth derivatives at silhouettes so a sign cannot cast a
// dark outline onto the distant wall. Distances and radius are in metres.
float contact(vec3 p, float jitter) {
  vec3 x=nearestTangent(viewPoint(tex+vec2(pixel.x,0))-p,p-viewPoint(tex-vec2(pixel.x,0)));
  vec3 y=nearestTangent(viewPoint(tex+vec2(0,pixel.y))-p,p-viewPoint(tex-vec2(0,pixel.y)));
  vec3 normal=cross(x,y);
  normal*=inversesqrt(max(dot(normal,normal),1.e-24));
  float rad=clamp(.16/(-p.z*lens.y*pixel.y),4.,54.);
  float phase=6.283185*jitter;
  vec2 axis=vec2(cos(phase),sin(phase));
  float occlusion=0.;
  const mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
  int count=grade>2.5?14:8;
  for(int i=0;i<14;i++){
    if(i>=count)break;
    float s=(float(i)+.5)/float(count);
    vec2 offset=floor(axis*(1.5+rad*s*s)+.5)*pixel;
    vec3 v=viewPoint(tex+offset)-p;
    float len2=dot(v,v);
    float horizon=max(0.,dot(v,normal)*inversesqrt(.00004+len2)-.085);
    occlusion+=horizon*max(0.,1.-len2*3.3);
    axis=turn*axis;
  }
  return 1.-min(.56,occlusion*(2.23/float(count)))*(1.-smoothstep(23.,50.,-p.z));
}
vec3 radiance(vec3 v){return max(v-.55,vec3(0.))/(1.+v*.22);}
void main(){
  vec3 col=texture2D(source,tex).rgb;
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  vec2 v=(tex-.5)*2.;
  float d=dot(v,v);
  if(grade>1.5){
    vec3 p=viewPoint(tex);
    if(p.z>-.01)p.z=-.01;
    if(p.z>-50.)col*=contact(p,grain);
    if(focus>0.){
      float defocus=smoothstep(.18,.91,1.-focus/(-p.z));
      // Keep foreground hair and handles crisp in the traveller picker.
      col=mix(col,textureLod(source,tex,2.65).rgb,.82*defocus);
    }else{
      vec3 laplace=col-textureLod(source,tex,1.22).rgb;
      col+=clamp(laplace,-col*.085,col*.12)*.55;
    }
  }
  vec3 fine=radiance(textureLod(source,tex,2.4).rgb);
  vec3 soft=radiance(textureLod(source,tex,4.05).rgb);
  vec3 wide=radiance(textureLod(source,tex,6.1).rgb);
  vec3 glow=fine*.12+soft*.22+wide*.23;
  col+=glow*(.91+.31*night);
  if(spark>.001){
    col+=openingGlow(tex,opening.xy,lens.x/lens.y,spark*visibleOpening(opening,pixel)*smoothstep(.9,4.,zAt(tex)));
  }
  col*=gain*(1.04-.165*d);
  // Roll off highlights without bleaching the ticket hall's coloured light.
  col=col*(2.51*col+.03)/(col*(2.43*col+.59)+.14);
  float lum=dot(col,vec3(.2126,.7152,.0722));
  col=mix(vec3(lum),col,1.075);
  col=col*(1.035-.035*col)+vec3(.002,.006,.012)*(1.-lum);
  gl_FragColor=vec4(clamp(col,0.,1.),1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(grain-.5)*.006;
}`;
