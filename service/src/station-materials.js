// Metres in the station's local coordinate frame. The outer window wall follows
// an arc, centred behind the shops, so the light pattern bends along the hall.
import * as T from 'three';

export const surfaceVS = /*glsl*/`
varying vec3 world;
varying vec2 st;
varying vec3 normalW;
void main(){
  vec4 point=modelMatrix*vec4(position,1.);
  world=point.xyz; normalW=mat3(modelMatrix)*normal;
  st=uv;
  gl_Position=projectionMatrix*viewMatrix*point;
}`;

export const daylight = /*glsl*/`
uniform float night;
uniform float sunset;
uniform vec3 sunVector;
// Horizontal slope (xz) and daylight weight (y) for the south opening.
uniform vec3 passage;
float band(float x,float a,float b,float feather){
  return smoothstep(a-feather,a+feather,x)*(1.-smoothstep(b-feather,b+feather,x));
}
float lattice(float v,float thickness,float blur){
  float dist=abs(fract(v+.5)-.5);
  return smoothstep(thickness-blur,thickness+blur,dist);
}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
vec2 radial(vec3 p){return p.xz+vec2(10.3,118.);}
vec3 lightDirection(vec3 p){
  return normalize(p.z>39.6?vec3(passage.x,1.,passage.z):sunVector);
}
float sideBeam(vec3 p,float softness){
  // A ray must clear the underside of the end of the actual canopy.
  float height=p.y+(78.22-p.z)/max(.01,passage.z);
  float edge=1.-smoothstep(10.98-softness,11.33+softness,height);
  return edge*passage.y*band(p.z,40.,69.,1.1)*band(p.x,-41.,32.,2.);
}
float beam(vec3 p,float softness) {
  if(p.z>39.6)return sideBeam(p,softness);
  vec2 q=radial(p);
  vec2 slope=sunVector.xz;
  float b=dot(q,slope);
  float h=(sqrt(max(0.,b*b+dot(slope,slope)*(152.7*152.7-dot(q,q))))-b)/dot(slope,slope);
  float y=p.y+h;
  vec2 at=q+h*slope;
  float phase=atan(at.x,at.y)*152.7;
  float mask=band(y,10.45,19.96,.15+softness)*band(phase,-62.,93.,.15);
  mask*=lattice((phase-2.9)/9.9,.022,.015+softness*.12)*lattice((phase-2.9)/2.475,.021,.032+softness*.3);
  mask*=lattice((y-11.5)/2.47,.038,.031+softness*.3);
  return mask*step(0.,h);
}
vec3 sunlight(){return mix(vec3(1.,.9,.73),vec3(1.,.48,.16),sunset)*(1.-night);}
`;

export const surfaceFS = /*glsl*/`
varying vec3 world;
varying vec2 st;
varying vec3 normalW;
uniform sampler2D imageMap;
uniform vec3 tint;
uniform bool wallSurface;
uniform bool mapped;
uniform float opacity;
uniform float level;
uniform bool inMirror;
uniform sampler2D screenLight;
uniform float kind;
uniform sampler2D occlusion;
uniform sampler2D stone;
uniform sampler2D peopleShadow;
uniform sampler2D lightField;
uniform vec2 shadowCenter;
uniform sampler2D mirror;
uniform bool polished;
uniform mat4 reflectionMatrix;
`+daylight+/*glsl*/`
float noise(vec2 p){
  vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float glassMask(vec3 p,float mip){
  vec2 pos=p.xz-p.y*sunVector.xz;
  return textureLod(lightField,(pos+vec2(88.,42.))/vec2(176.,80.),mip).r;
}
float grain(vec2 p){return texture2D(stone,p).r;}
float lineAA(float v,float w){
  float f=max(.0001,fwidth(v)*.53);
  return (1.-smoothstep(max(f,w)-f,max(f,w)+f,abs(fract(v+.5)-.5)))*min(1.,w/f);
}
vec3 windowPane(vec3 p,vec3 ray,vec3 norm,float u){
  float y=p.y;
  vec2 glass=vec2((u-2.9)/2.475,(y-11.5)/2.47);
  float frame=max(lineAA(glass.x,.018),lineAA(glass.y,.023));
  float steel=max(lineAA(glass.x*.25,.010),lineAA(glass.y*.5,.014));
  float paneTint=hash(floor(glass));
  float distSun=distance(ray,normalize(sunVector));
  vec2 cloud=ray.xz/max(.085,ray.y+.16)*vec2(1.85,2.85);
  float cloudMass=smoothstep(.48,.88,.54*noise(cloud)+.3*noise(cloud*3.)+.16*noise(cloud*8.));
  float air=grain(ray.xy*1.7+ray.yz*.8);
  vec3 sky=mix(vec3(.235,.62,1.48),vec3(1.23,1.78,2.46),1.-smoothstep(.1,.64,ray.y));
  sky=mix(sky,mix(vec3(2.65,.95,.35),vec3(.16,.26,.61),smoothstep(.01,.58,ray.y)),sunset);
  sky=mix(sky,vec3(.014,.139,.44),smoothstep(.11,.62,ray.y)*.78);
  sky*=.52+.17*air;
  sky=mix(sky,vec3(1.6,1.39,1.29),cloudMass);
  sky+=sunlight()*(.044/(distSun*distSun+.011)+21.*exp(-1120.*distSun*distSun));
  sky=mix(sky,mix(vec3(.052,.096,.225),vec3(.003,.012,.044),smoothstep(-.1,.64,ray.y)),night);
  // The second (inside) face catches the bright truss above the glass.
  float edge=min(abs(fract(glass.x+.5)-.5),abs(fract(glass.y+.5)-.5));
  vec3 reflected=reflect(ray,norm);
  float ghost=pow(abs(cos(reflected.x*14.+reflected.z*17.+p.y*.65)),32.);
  float lintel=1.-smoothstep(.01,.19,edge);
  sky*=(.82+.26*paneTint)*(1.-.28*lintel);
  sky+=vec3(.077,.108,.182)*ghost*(.3+.22*night);
  sky+=vec3(.24,.17,.105)*pow(ghost,6.)*pow(abs(cos(p.y*.73+ray.x)),41.)*night;
  sky+=vec3(.005,.026,.038)*sin((p.y+u)*.12)*night;
  sky+=.11*pow(1.-abs(dot(norm,ray)),2.);
  vec3 steelColor=mix(vec3(.067,.084,.116),vec3(.013,.019,.03),night);
  return mix(sky,steelColor*(1.2-.8*steel),max(frame,steel));
}
void main(){
  vec3 p=world,ray=normalize(p-cameraPosition);
  vec3 n=dot(normalW,normalW)>.0001?normalize(normalW):normalize(cross(dFdx(p),dFdy(p)));
  if(dot(n,ray)>0.)n=-n;
  vec2 q=radial(p);
  float r=length(q),u=atan(q.x,q.y)*152.7;
  float y=p.y, depth=length(p-cameraPosition);
  if(inMirror&&y<level-.04)discard;
  float hallEdge=band(p.x,-52.,78.,8.)*band(p.z,-25.,35.,6.);
  float deck=y>=6.06?6.124:0.;
  vec3 lightDir=lightDirection(p);
  float facing=max(0.,dot(n,lightDir));
  float passageZone=band(p.z,40.,70.,4.)*band(p.x,-41.,32.,3.);
  float sunlightAt=night>=.995?0.:beam(p,.009)*max(hallEdge,passageZone);
  float openHall=smoothstep(124.,134.,r)*(1.-smoothstep(146.,153.,r));
  float direct=sunlightAt*(.35+.65*smoothstep(121.,133.,r));
  vec2 uvOcclusion=(p.xz+vec2(104.,112.))/vec2(224.,184.);
  vec3 shadow=texture2D(occlusion,uvOcclusion).rgb;
  float clear=1.-(shadow.r*.58+shadow.g*.31)*(1.-step(.25,abs(deck-level)));
  vec3 cool=mix(vec3(.194,.273,.374),vec3(.13,.173,.28),sunset);
  vec3 indirect=mix(cool,vec3(.053,.089,.176),night);
  vec3 lit=indirect*(.64+.53*openHall+.22*n.y);
  vec3 amb=mix(vec3(.145,.114,.093),vec3(.156,.095,.052),night);
  // Indirect colour comes from the photographed wall, including the warm and
  // cool patches in the actual panel. No artwork or lettering is generated.
  float led=smoothstep(123.,152.,r)*band(u,12.,97.,9.)*exp(-abs(y-6.79)*.13)*hallEdge;
  vec3 spill=textureLod(screenLight,vec2(clamp((95.-u)/92.,.02,.98),.47),5.).rgb;
  vec3 displayLight=mix(vec3(.05,.19,.48),spill*1.07+vec3(.04,.05,.075),smoothstep(24.,39.,u));
  // Warmer indirect light under the gallery, above the mezzanine and in
  // the covered passage to the stairs, where the main glazing cannot reach.
  float gallery=max(1.-hallEdge,1.-smoothstep(120.,133.,r));
  float pool=.5+.5*cos(p.x*1.16)*cos(p.z*1.16);
  vec3 overhead=vec3(.31,.244,.187)*gallery*(.62+.3*pool);
  // The soffit and actual pendant runs cast broad pools at their feet.
  float across=cos((u-3.18)*.628),along=cos((r-132.)*.698);
  float spots=pow(.5+.25*across+.25*along,4.)*openHall;
  overhead+=vec3(1.,.708,.409)*(.055+.27*night)*spots;
  overhead+=vec3(.88,.54,.32)*(.11+night*.25)*exp(-.8*abs(r-146.))*hallEdge;
  vec3 bounceSky=mix(vec3(.20,.255,.32),vec3(.39,.205,.091),sunset)
      *passageZone*smoothstep(41.,63.,p.z)*(1.-night);
  lit+=overhead+bounceSky;
  lit+=displayLight*led*(.36+night*.83);
  vec3 col=vec3(0.);
  if(kind==1.&&abs(n.y)>.78&&abs(y-deck)<.16){
    vec2 stoneUV=p.xz/.9;
    vec3 sampleTile=texture2D(stone,p.xz*.53).rgb;
    float seam=max(lineAA(stoneUV.x,.0038),lineAA(stoneUV.y,.0038));
    float tile=hash(floor(stoneUV));
    float veins=grain(p.xz*.15);
    float mineral=noise(p.xz*5.4);
    float value=(.139+tile*.031+sampleTile.r*.229+veins*.027+.023*mineral);
    float edge=max(lineAA(stoneUV.x-.006,.003),lineAA(stoneUV.y-.006,.003));
    value+=edge*.022;
    vec3 albedo=value*vec3(.99,.97,.94)*(1.-.47*seam);
    float spec=pow(1.-abs(ray.y),3.);
    vec3 base=indirect*(.61+.52*openHall)+amb*.40;
    vec2 po=(p.xz-shadowCenter)/40.+.5;
    float silhouettes=0.;
    if(polished&&night<.995&&abs(level-deck)<.25){
      vec2 stepUV=.72/vec2(textureSize(peopleShadow,0));
      silhouettes=.25*(texture2D(peopleShadow,po+stepUV).r+texture2D(peopleShadow,po-stepUV).r
        +texture2D(peopleShadow,po+vec2(stepUV.x,-stepUV.y)).r+texture2D(peopleShadow,po+vec2(-stepUV.x,stepUV.y)).r);
      silhouettes*=1.-smoothstep(.42,.50,max(abs(po.x-.5),abs(po.y-.5)));
    }
    base+=sunlight()*direct*(1.-shadow.b)*(1.-.98*silhouettes)*mix(2.28,4.6,passageZone);
    base*=1.-.39*silhouettes*(1.-night);
    base+=overhead*(1.-.33*passageZone*(1.-night))+bounceSky;
    base+=displayLight*led*(.42+night*.95);
    base+=vec3(.36,.205,.096)*exp(-.34*abs(r-120.));
    col=albedo*base*clear;
    if(polished&&abs(deck-level)<.25){
      vec4 proj=reflectionMatrix*vec4(p.x,level,p.z,1.);
      vec2 screen=proj.xy/proj.w*.5+.5;
      vec2 shift=(sampleTile.gb-.5)*vec2(.005,.010)+vec2(0.,(veins-.5)*.009);
      float wear=.43*mineral+.57*tile;
      shift+=vec2(.0015,.0042)*(wear-.5);
      float lod=clamp(1.65+.96*abs(ray.y)+seam+1.86*wear-.63*spec,.6,4.8);
      vec3 refl=textureLod(mirror,screen+shift,lod).rgb;
      vec2 spread=vec2(.0007,.003)*(1.+2.2*wear);
      refl=.48*refl+.26*textureLod(mirror,screen-shift-spread,lod+.73).rgb
                    +.26*textureLod(mirror,screen+spread,lod+.95).rgb;
      col+=refl*(.109+.223*spec+.061*night)*(.80+.45*sampleTile.r)*(.84+.29*wear)*(1.-.84*seam)*(.5+.5*clear);
      vec3 bounced=reflect(ray,vec3(0.,1.,0.));
      float glint=pow(max(0.,dot(bounced,lightDir)),42.);
      col+=sunlight()*direct*glint*(.38+.32*wear)*(1.-silhouettes);
    }else{
      col+=displayLight*(.023+spec*.095)*(.57+night)*led;
    }
  }else{
    vec3 albedo=tint;
    if(mapped)albedo*=texture2D(imageMap,st).rgb;
    float contact=mix(clear,1.,smoothstep(0.,.75,abs(y-deck)));
    col=albedo*(lit+amb*(.5-.32*n.y)+sunlight()*facing*direct*mix(3.2,1.88,passageZone))*contact;
    if(kind==4.){
      // Static pixels. No animation, repaint, repeat or LED-grid overlay.
      col=albedo*(1.04+.1*night)+vec3(.004,.006,.009);
    }else if(kind==5.){
      col=albedo*(vec3(.42,.44,.469)*(1.-.48*night)+amb*.87+direct*sunlight()*1.31)*contact;
      col+=albedo*albedo*vec3(.54,.445,.356)*(.69+night);
    }else if(y>20.43 && abs(n.y)>.64 && r>116. && r<155.){
      float a=atan(q.x,q.y);
      float seam=max(lineAA((a-.019)/.021,.014),lineAA(r/2.,.018));
      float strip=lineAA(r*3.7,.09);
      float slat=lineAA((a-.013)/.065,.014);
      float skylight=smoothstep(132.,154.,r);
      col=(indirect*.53+amb*.33+sunlight()*.055)*(.84-.28*seam-.19*strip-.37*slat);
      col*=.69+.86*skylight;
      col+=vec3(.12,.084,.051)*night*pow(.5+.5*cos((a-.021)*95.),5.);
      col+=vec3(1.,.72,.39)*pow(max(0.,cos((a-.031)*96.)),22.)*pow(abs(cos((r-136.)*.41)),32.)*.27;
    }else if(wallSurface && hallEdge>.05 && y>9.46 && abs(n.y)<.45 &&
      (r>149.2 || (p.x>57. && r>121.))){
      // Only the outer facade and its east return face the sky. The smaller
      // concentric wall is the opaque gallery over the third-floor shops.
      col=mix(col,windowPane(p,ray,n,p.x>57.&&r<149.2?r+74.:u),smoothstep(.05,.33,hallEdge)*smoothstep(9.46,10.3,y));
    }else if(wallSurface && abs(n.y)<.45 && r>117.9 && r<119.8 &&
      y>11.43 && y<20.21){
      // Carry the joints on the lower wall over Terarosa up the inside arc.
      // Keep the recessed outlet, its letters and the lower grilles intact.
      float arc=u*(118.75/152.7)-10.82;
      vec2 panel=vec2(arc/1.71,(y-11.46)/.77);
      float joint=max(lineAA(panel.x,.006),lineAA(panel.y,.011));
      float mottling=.975+.034*hash(floor(panel))+.026*grain(vec2(arc,y)*.75);
      vec3 tile=vec3(.565,.558,.545)*mottling*(1.-.57*joint);
      float reveal=max(lineAA((y-14.42)/3.763,.004),lineAA(arc/6.84,.0019));
      if(y>14.42 && y<18.18)tile=albedo;
      vec3 wash=lit+amb*(.5-.32*n.y)+sunlight()*facing*direct*3.2;
      float shade=.68+.32*smoothstep(0.,.60,20.21-y);
      col=tile*wash*contact*shade*(1.-.41*reveal);
    }else if(kind==2. && y>17.45){
      float rim=pow(1.-abs(dot(n,ray)),2.);
      col=mix(vec3(.014,.031,.057),vec3(.37,.425,.49),smoothstep(.034,.46,albedo.g))*(lit+amb*.42+.35*sunlight()*facing)+rim*vec3(.07,.085,.11);
    }else if(n.y<-.8&&((y>3.45&&y<6.2)||(y>8.9&&y<11.6))){
      vec2 tile=p.xz/1.35;
      float grid=max(lineAA(tile.x,.006),lineAA(tile.y,.006));
      float bulb=length((fract(tile/2.)-.5)*2.7);
      col=vec3(.12,.113,.108)*(1.-.32*grid)*(.7+grain(p.xz*.11)*.2);
      col+=vec3(1.,.72,.40)*(.25*exp(-bulb*3.8)+5.*(1.-smoothstep(.068,.115,bulb)));
    }else if(kind==2.){
      // Grazing highlights and reveals on the metal and stone shell.
      float edge=pow(1.-abs(dot(n,ray)),4.);
      float shine=pow(max(0.,dot(reflect(ray,n),lightDir)),24.);
      col+=edge*(indirect+displayLight*led*.56)*.145+shine*.095*sunlight()*direct;
      col+=max(albedo-.48,0.)*amb*.15;
      if(y<.16)col*=.85;
      if(y<3.48&&p.x>52.&&p.z<0.&&albedo.r>.42)col*=1.-night*.87;
    }
  }
  float fog=1.-exp(-max(0.,depth-5.)*.00241);
  if(kind==4.)fog=0.;
  vec3 haze=mix(mix(vec3(.45,.615,.86),vec3(.59,.45,.33),sunset),vec3(.056,.097,.158),night);
  float halo=pow(max(0.,dot(ray,lightDir)),6.);
  col=mix(col,haze,fog)+sunlight()*halo*(.04+fog*.21);
  // Sample the existing shadow mask along the visible ray, only in the
  // passage, and skip the mirror, screens, lightweight mode and night.
  if(polished&&!inMirror&&passage.y>0.&&passageZone>0.&&cameraPosition.z>34.&&kind!=4.&&depth>2.){
    float dist=min(depth,24.),scatter=0.;
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<6;i++){
      vec3 at=cameraPosition+ray*((float(i)+jitter)*(dist/6.));
      vec2 uv=(at.xz-(at.y-level)*passage.xz+vec2(104.,112.))/vec2(224.,184.);
      scatter+=sideBeam(at,.23)*(1.-texture2D(occlusion,uv).b);
    }
    col+=sunlight()*scatter*(dist/6.)*.013*passageZone*smoothstep(34.,42.,cameraPosition.z);
  }
  // Integrate scattered sunlight through the projected clerestory openings.
  if(polished&&!inMirror&&night<.995&&hallEdge>.2&&kind!=4.&&depth>2.){
    float scatter=0.;
    float range=min(depth,36.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<14;++i){
      vec3 s=cameraPosition+ray*((float(i)+jitter)*(range/14.));
      scatter+=glassMask(s,1.75)*smoothstep(127.,135.,length(radial(s)));
    }
    col+=sunlight()*scatter*range*(.000136+.0008*halo)*hallEdge;
  }
  gl_FragColor=vec4(col,opacity);
  #include <colorspace_fragment>
}`;

// Rasterize contact and projected occluder masks once. These are generated
// from the existing surfaces in metres; no downloaded light maps.
export function occluders(meshes,low,dir,level,passage){
  const pixels=low?4:8,w=pixels*224,h=pixels*184;
  function make(){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
  const base=make(),sun=make(),combined=make();
  for(const ctx of [base,sun]){
    ctx.setTransform(pixels,0,0,pixels,104*pixels,112*pixels);
    ctx.lineWidth=.078;ctx.strokeStyle=ctx.fillStyle='white';
  }
  // Restrict each projection to its own side of the concourse boundary.
  // Keep the existing hall shadows even when the low side light is long.
  for(const deck of [false,true]){
    const slope=deck?passage:dir,limit=level+(deck?11.8:9.5);
    const start=deck?39.6:-112,end=deck?72:39.6;
    sun.save();sun.beginPath();sun.rect(-104,start,224,end-start);sun.clip();
    for(const o of meshes){
      const geom=o.geometry, pos=geom.attributes.position.array,idx=geom.index?.array;
      const vertex=i=>(idx?idx[i]:i)*3;
      const tri=(ctx,a,b,c,dx,dz)=>{
        ctx.beginPath();ctx.moveTo(pos[a]-(pos[a+1]-level)*dx,pos[a+2]-(pos[a+1]-level)*dz);
        ctx.lineTo(pos[b]-(pos[b+1]-level)*dx,pos[b+2]-(pos[b+1]-level)*dz);
        ctx.lineTo(pos[c]-(pos[c+1]-level)*dx,pos[c+2]-(pos[c+1]-level)*dz);ctx.closePath();ctx.fill();ctx.stroke();
      };
      for(let j=0;j<(idx?.length||pos.length/3);j+=3){
        const a=vertex(j),b=vertex(j+1),c=vertex(j+2);

        const min=Math.min(pos[a+1],pos[b+1],pos[c+1]),max=Math.max(pos[a+1],pos[b+1],pos[c+1]);
        if(max<level+.16||min>limit)continue;
        if(deck&&Math.max(pos[a+2],pos[b+2],pos[c+2])<39.6)continue;
        if(!deck&&min<level+.49)tri(base,a,b,c,0,0);
        tri(sun,a,b,c,slope.x,slope.z);
      }
    }
    sun.restore();
  }
  const rgba=new Uint8Array(w*h*4);
  for(const [channel,src,blur] of [[0,base,.145],[1,base,1.25],[2,sun,.09]]){
    combined.clearRect(0,0,w,h);combined.filter='blur('+blur*pixels+'px)';
    combined.drawImage(src.canvas,0,0);
    const img=combined.getImageData(0,0,w,h).data;
    for(let j=0;j<img.length;j+=4)rgba[j+channel]=img[j+3];
  }
  const tex=new T.DataTexture(rgba,w,h);tex.magFilter=tex.minFilter=T.LinearFilter;tex.needsUpdate=true;return tex;
}
export function granite(){
  const size=512,pix=new Uint8Array(size*size*4);
  let seed=417;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216;
  for(let i=0;i<pix.length;i+=4){
    let v=rand();pix[i]=v<.08?12:v>.97?244:75+v*95;
    pix[i+1]=255*rand();pix[i+2]=255*rand();pix[i+3]=255;
  }
  const texture=new T.DataTexture(pix,size,size);
  texture.generateMipmaps=true;texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipMapLinearFilter;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.needsUpdate=true;return texture;
}
