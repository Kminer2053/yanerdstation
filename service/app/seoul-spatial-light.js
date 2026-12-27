import {passageBeam,passageLandscape,passageGlow} from '../src/station-passage.js';

// One existing, depth-aware full-screen pass. Work in the same metric frame as
// Commons: X east, Y up, Z south. Keep photographs and ticket text in scene colour.
export const seoulSpatialLight=/*glsl*/`
uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform sampler2D coverage;
uniform mat4 eyeToLocal;
uniform vec4 bounds;
uniform float daylight;
uniform float sunset;
uniform float night;
uniform float quality;
uniform vec2 solarSlope;
uniform vec3 passage;
uniform sampler2D passageShade;
uniform float passageWarmth,passageNight,passageFlash;
in vec2 v_textureCoordinates;
float band(float x,float a,float b,float f){
  return smoothstep(a-f,a+f,x)*(1.-smoothstep(b-f,b+f,x));
}
float noiseAt(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float ruled(float x,float width){
  float aa=max(.0001,.55*fwidth(x));
  float m=max(aa,width);
  return (1.-smoothstep(m-aa,m+aa,abs(fract(x+.5)-.5)))*min(1.,width/aa);
}
float mullion(float u,float thick,float fuzz){
  return smoothstep(thick-fuzz,thick+fuzz,abs(fract(u+.5)-.5));
}
// Trace a ray to the circular clerestory. Limit daylight to the measured
// glazing band. The lower outlet gallery has an opaque wall and no sky.
float windowLight(vec3 p,vec2 q){
  float b=dot(q,solarSlope);
  float a=dot(solarSlope,solarSlope);
  float h=(sqrt(max(0.,b*b+a*(152.7*152.7-dot(q,q))))-b)/a;
  vec2 windowPoint=q+h*solarSlope;
  float phase=atan(windowPoint.x,windowPoint.y)*152.7;
  float y=p.y+h;
  float light=band(y,10.4,20.,.23)*band(phase,-62.,93.,.45);
  light*=mullion((phase-2.9)/9.9,.023,.012)*mullion((phase-2.9)/2.475,.022,.023);
  return light*mullion((y-11.5)/2.47,.03,.03)*step(0.,h);
}
vec3 localPoint(vec3 eye){
  vec3 enu=(eyeToLocal*vec4(eye,1.)).xyz;
  return vec3(enu.x+4.,enu.z-8.98928,60.-enu.y);
}
vec3 eyePoint(vec2 uv,float z){
  vec4 a=czm_windowToEyeCoordinates(uv*czm_viewport.zw+czm_viewport.xy,z);
  return a.xyz/a.w;
}
// Horizon occlusion from the existing depth texture. Reject silhouettes
// farther than the metre-scale search radius to avoid outlines around signs.
float shadeTap(vec3 eye,vec3 n,vec2 delta,float radius){
  vec2 uv=v_textureCoordinates+delta;
  float z=texture(depthTexture,uv).r;
  vec3 d=eyePoint(uv,z)-eye;
  float size=max(.001,length(d));
  return max(0.,dot(n,d)/size-.065)*(1.-smoothstep(.12*radius,radius,size));
}
float ambientContact(vec3 eye,vec3 n,float distanceToEye){
  if(quality<.5||distanceToEye>160.)return 0.;
  vec2 delta=1./czm_viewport.zw*clamp(czm_viewport.w*.16/max(.25,-eye.z),1.7,11.);
  float radius=.95+.024*distanceToEye;
  vec2 u=vec2(delta.x,0.),v=vec2(0.,delta.y);
  float occ=shadeTap(eye,n,u,radius)+shadeTap(eye,n,v,radius)+shadeTap(eye,n,-u,radius)+shadeTap(eye,n,-v,radius);
  if(quality>1.5){
    u=delta*vec2(.41,.41);v=delta*vec2(-.41,.41);
    occ+=shadeTap(eye,n,u,radius)+shadeTap(eye,n,v,radius)+shadeTap(eye,n,-u,radius)+shadeTap(eye,n,-v,radius);
    occ*=.62;
  }
  return min(.43,occ*.23);
}
vec2 screenAt(vec3 p){
  vec4 clip=czm_projection*vec4(p,1.);
  return clip.xy/max(.001,clip.w)*.5+.5;
}
float visibleEdge(vec2 uv){
  vec2 margin=min(uv,vec2(1.)-uv);
  return min(margin.x,margin.y);
}
// Only nearby geometry can occlude this patch of direct sunlight. Never turn
// a depth discontinuity or a roof across the hall into a projected silhouette.
float sunlightContact(vec3 eye,vec2 slope){
  vec3 light=transpose(mat3(eyeToLocal))*vec3(slope.x,-slope.y,1.);
  float occluded=0.;
  for(int i=1;i<=5;i++){
    float t=float(i);
    vec3 ray=eye+light*t*t*.089;
    vec2 uv=screenAt(ray);
    if(visibleEdge(uv)<.006)break;
    vec3 hit=eyePoint(uv,texture(depthTexture,uv).r);
    float separation=hit.z-ray.z;
    float intensity=smoothstep(.013,.05,separation)*(1.-smoothstep(.14,.28+t*.17,separation));
    occluded=max(occluded,intensity*(1.-t*.072));
  }
  return 1.-occluded*.78;
}
// Reflect only colours from visible geometry. A short bisection after
// crossing the depth buffer keeps the reflected lines continuous on a floor.
vec3 floorReflection(vec3 eye,vec3 up,float roughness){
  vec3 ray=reflect(normalize(eye),up);
  float previous=0.;
  for(int i=0;i<10;i++){
    float j=float(i);
    float t=.35+j*.38+j*j*.28;
    vec3 along=eye+ray*t;
    vec2 uv=screenAt(along);
    if(visibleEdge(uv)<.006)break;
    vec3 hit=eyePoint(uv,texture(depthTexture,uv).r);
    if(hit.z<along.z){previous=t;continue;}
    if(hit.z-along.z>1.1+j*.85)break;
    for(int k=0;k<3;k++){
      float m=(previous+t)*.5;
      vec3 trial=eye+ray*m;
      vec2 candidate=screenAt(trial);
      vec3 objectPoint=eyePoint(candidate,texture(depthTexture,candidate).r);
      if(objectPoint.z>=trial.z){t=m;hit=objectPoint;uv=candidate;}
      else previous=m;
    }
    float distanceError=hit.z-(eye+ray*t).z;
    float height=dot(hit-eye,up);
    float f=smoothstep(.006,.12,visibleEdge(uv))*smoothstep(.08,.37,height)*(1.-smoothstep(16.,29.,t));
    f*=1.-smoothstep(.28,1.26,distanceError);
    vec2 offset=vec2(.002,.004)*(.8+roughness);
    vec3 c=texture(colorTexture,uv).rgb*.4+texture(colorTexture,uv+offset).rgb*.3+texture(colorTexture,uv-offset).rgb*.3;
    return (c*c-.10)*f;
  }
  return vec3(0.);
}
float cloudAt(vec2 p){
  vec2 uv=fract(p);uv=uv*uv*(3.-2.*uv);p=floor(p);
  return mix(mix(noiseAt(p),noiseAt(p+vec2(1.,0.)),uv.x),
             mix(noiseAt(p+vec2(0.,1.)),noiseAt(p+1.),uv.x),uv.y);
}
float zAt(vec2 uv){
  float z=texture(depthTexture,uv).r;
  return z<=.000001||z>=.999999?10000.:-eyePoint(uv,z).z;
}
${passageLandscape}
${passageBeam}
${passageGlow}
float throughTruss(vec3 p){
  vec2 foot=p.xz-p.y*passage.xz;
  vec2 uv=vec2((foot.x+48.)/96.,(76.-foot.y)/40.);
  return 1.-texture(passageShade,uv).r;
}
vec3 highlight(vec3 cam,vec2 uv,float depth){
  if(passageFlash<.001||depth<.9)return vec3(0.);
  vec3 d=vec3(3.82-11.2*passage.x,4.35,78.22)-cam;
  vec3 eye=transpose(mat3(eyeToLocal))*vec3(d.x,-d.z,d.y);
  if(eye.z> -2.)return vec3(0.);
  vec2 o=screenAt(eye);
  float margin=visibleEdge(o);
  if(margin<=0.)return vec3(0.);
  float amount=passageFlash*smoothstep(0.,.12,margin)*smoothstep(.9,4.,depth);
  amount*=visibleOpening(vec3(o,-eye.z),1./czm_viewport.zw);
  return openingGlow(uv,o,czm_viewport.z/czm_viewport.w,amount);
}
// Commons does its tone mapping after drawing the sky. Only convert the
// new linear pixels here; the map photographs are already in display space.
vec3 displaySky(vec3 c){
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  return pow(clamp(c,0.,1.),vec3(.45455));
}
void main(){
  vec2 uv=v_textureCoordinates;
  vec4 source=texture(colorTexture,uv);
  float z=texture(depthTexture,uv).r;
  vec3 cam=localPoint(vec3(0.));
  float walk=band(cam.y,-.2,10.8,1.2)*band(cam.x,-51.,47.,6.)*band(cam.z,37.,75.,6.);
  if(z<=.000001||z>=.999999){
    if(walk>0.){
      vec3 enuRay=normalize(mat3(eyeToLocal)*eyePoint(uv,.5));
      vec3 ray=vec3(enuRay.x,enuRay.z,-enuRay.y);
      float weight=walk*smoothstep(-.46,.04,ray.z);
      if(weight>0.){
        vec3 sky=landscape(ray,cam,passageWarmth,passageNight,passage.x,quality>.5);
        sky+=highlight(cam,uv,10000.);
        source.rgb=mix(source.rgb,displaySky(sky),weight);
      }
    }
    out_FragColor=source;return;
  }
  vec3 eye=eyePoint(uv,z),p=localPoint(eye);
  vec3 n=normalize(cross(dFdx(eye),dFdy(eye)));
  vec3 up=vec3(eyeToLocal[0].z,eyeToLocal[1].z,eyeToLocal[2].z);
  if(dot(n,eye)>0.)n=-n;
  vec2 enu=vec2(p.x-4.,60.-p.z);
  vec2 tc=(enu-bounds.xy)/bounds.zw;
  if(any(lessThan(tc,vec2(0.)))||any(greaterThan(tc,vec2(1.)))||p.y<-.25||p.y>23.){
    // The far steelwork beyond the floor polygon still participates in
    // the depth test. Avoid clipping the star at the 2F footprint edge.
    if(p.z>68.&&walk>0.&&passageFlash>.001){
      vec3 glint=highlight(cam,uv,-eye.z);
      source.rgb+=(1.-source.rgb)*(1.-exp(-glint*2.))*walk;
    }
    out_FragColor=source;return;
  }
  vec2 mask=texture(coverage,tc).rg;
  float dist=length(eye);
  float occlusion=ambientContact(eye,n,dist);
  float top=dot(n,up);
  vec2 q=p.xz+vec2(10.3,118.);
  float r=length(q);
  float phase=atan(q.x,q.y)*152.7;
  float hall=band(p.x,-52.,78.,8.)*band(p.z,-25.,35.,6.);
  float openHall=hall*smoothstep(117.,132.,r);
  float overhead=(1.-openHall)*max(.1,mask.r);
  float level=p.y>6.03?6.124:0.;
  float deck=1.-smoothstep(.04,.17,abs(p.y-level));
  vec3 col=source.rgb;
  float chroma=max(col.r,max(col.g,col.b))-min(col.r,min(col.g,col.b));
  float stoneMask=1.-smoothstep(.08,.23,chroma);
  vec3 sun=mix(vec3(1.,.89,.69),vec3(1.,.58,.27),sunset);
  float farField=smoothstep(35.,125.,dist);
  float floorZone=level>.5?max(mask.r,mask.g):mask.g;
  float ground=deck*smoothstep(.82,.98,top)*floorZone;
  float apron=band(p.z,40.,70.,4.)*band(p.x,-41.,32.,3.)*(1.-farField);
  vec3 sideColor=mix(vec3(1.,.91,.69),vec3(1.,.51,.19),passageWarmth);
  vec3 sideDir=transpose(mat3(eyeToLocal))*normalize(vec3(passage.x,-passage.z,1.));
  float direct=sideBeam(p,.03)*apron;
  if(direct>.001)direct*=mix(.066,1.,throughTruss(p));
  if(quality>1.5&&direct>.02&&dist<34.)direct*=sunlightContact(eye,passage.xz);
  if(ground>.01){
    float beam=daylight*(1.-farField)*openHall*windowLight(p,q);
    if(quality>1.5&&beam>.02&&dist<34.)beam*=sunlightContact(eye,solarSlope);
    vec2 tile=p.xz/.90;
    float seam=max(ruled(tile.x,.006),ruled(tile.y,.006));
    float fleck=noiseAt(floor(p.xz*120.));
    float grain=noiseAt(floor(tile))-.5;
    float shine=pow(1.-abs(dot(normalize(eye),up)),3.);
    vec3 neutral=mix(vec3(.795,.843,.91),vec3(.515,.565,.715),night);
    neutral=mix(neutral,vec3(.93,.88,.81),overhead);
    vec3 diffuse=mix(col,col*neutral,stoneMask);
    diffuse+=vec3(.018,.026,.048)*openHall;
    diffuse*=1.+stoneMask*(1.-farField)*(.039*grain+.025*(fleck-.5)-.24*seam);
    diffuse+=sun*beam*(.3+.24*col);
    if(apron>0.){
      float spec=pow(max(0.,dot(reflect(normalize(eye),up),sideDir)),42.);
      diffuse+=sideColor*direct*(.17+.32*col+.18*spec);
      diffuse+=mix(vec3(.052,.084,.135),vec3(.13,.062,.024),passageWarmth)
              *apron*smoothstep(42.,63.,p.z)*(1.-passageNight)*(.5+shine);
    }
    diffuse+=sun*sunset*openHall*.087;
    diffuse+=vec3(.10,.053,.022)*exp(-abs(r-120.)*.3);
    float strip=band(phase,10.,95.,8.)*smoothstep(131.,150.,r);
    diffuse+=strip*vec3(.016,.027,.067)*(.42+shine+.7*night);
    if(quality>1.5&&dist<36.&&ground>.6){
      diffuse+=floorReflection(eye,up,fleck)*(.15+.22*shine)*stoneMask;
    }
    col=mix(col,diffuse,ground);
  }else{
    // Wall shading remains tied to the building while the camera turns.
    vec3 sourceDir=transpose(mat3(eyeToLocal))*normalize(vec3(.55,-.39,.78));
    float relief=dot(n,sourceDir);
    float neutral=stoneMask*(1.-smoothstep(.62,.96,dot(col,vec3(.30,.60,.10))));
    float indirect=1.-.27*night;
    vec3 lamp=mix(vec3(.91,.94,1.),vec3(1.,.938,.815),overhead);
    vec3 shaded=col*lamp*(.91+.14*relief+.085*top)*indirect;
    shaded+=sun*daylight*openHall*.18*windowLight(p,q);
    shaded+=sideColor*direct*(.08+.31*max(0.,dot(n,sideDir)));
    col=mix(col,shaded,neutral*(1.-farField*.3));
    if(p.y>9.52&&p.y<20.21&&hall>.2&&abs(top)<.25&&r>149.3&&r<154.2){
      float pane=smoothstep(.24,.51,source.g)*(1.-smoothstep(.17,.33,chroma));
      vec2 glass=vec2((phase-2.9)/2.475,(p.y-11.5)/2.47);
      float frame=max(ruled(glass.x,.017),ruled(glass.y,.017));
      float f=clamp(.5+(p.y-15.)*.10,.0,1.);
      vec3 sky=mix(mix(vec3(1.,.956,.86),vec3(.54,.732,.955),f),
                   mix(vec3(1.,.737,.435),vec3(.563,.534,.793),f),sunset);
      if(quality>.5){
        vec3 sight=(p-localPoint(vec3(0.)))/max(.1,dist);
        vec2 layer=sight.xz*vec2(2.4,3.1)/max(.21,.14+sight.y);
        float cloud=.56*cloudAt(layer)+.29*cloudAt(layer*2.15)+.15*cloudAt(layer*5.);
        sky=mix(sky,vec3(1.,.93,.845),smoothstep(.39,.74,cloud)*.91);
        sky+=vec3(1.,.68,.36)*pow(max(0.,dot(sight,normalize(vec3(solarSlope.x,1.,solarSlope.y)))),29.)*.43;
      }
      sky=mix(sky,vec3(.072,.137,.258),night);
      col=mix(col,sky*(.927+.12*noiseAt(floor(glass)))*(1.-frame*.31),pane*.82);
    }
    if(top<-.84&&p.y>3.46&&p.y<6.14){
      vec2 tile=p.xz/1.35;
      float grid=max(ruled(tile.x,.006),ruled(tile.y,.006));
      float bulb=length((fract(tile*.5)-.5)*2.7);
      col=col*(.91-.17*grid)+vec3(1.,.78,.52)*(.15*exp(-bulb*3.8)+.75*(1.-smoothstep(.061,.109,bulb)));
    }
  }
  vec3 fog=mix(vec3(.655,.734,.805),vec3(.105,.16,.25),night);
  float haze=(1.-exp(-dist*.0022))*.58;
  col=mix(col*(1.-occlusion),fog,haze*(.45+.55*stoneMask));
  // Retain the exact plate colours, photos, directional markings and data
  // overlays. Modify only muted architectural surfaces surrounding them.
  float ledFront=band(p.y,3.86,9.76,.06)*step(143.,r)*(1.-step(.54,abs(top)));
  float sidePanel=band(p.x,1.23,2.35,.16)*band(p.z,14.,33.,.12)*band(p.y,3.52,6.29,.12);
  float keep=max(max(ledFront,sidePanel),smoothstep(.25,.48,chroma)*.94);
  if(walk>0.&&apron>0.&&quality>1.5&&passage.y>0.&&dist>2.){
    vec3 ray=(p-cam)/dist;
    float lengthM=min(dist,24.),scatter=0.;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<6;i++){
      vec3 at=cam+ray*((float(i)+jitter)*(lengthM/6.));
      scatter+=sideBeam(at,.23)*throughTruss(at);
    }
    col+=sideColor*scatter*(lengthM/6.)*.009*apron*walk;
  }
  if(walk>0.&&passageFlash>.001){
    vec3 glint=highlight(cam,uv,-eye.z);
    col+=(1.-col)*(1.-exp(-glint*2.))*walk;
  }
  col=mix(col,source.rgb,keep);
  out_FragColor=vec4(clamp(col,0.,1.),source.a);
}`;
