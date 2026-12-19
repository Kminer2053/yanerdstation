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
float beam(vec3 p,float softness) {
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
uniform bool glassWall;
uniform bool mapped;
uniform float opacity;
uniform float signPhase;
uniform sampler2D skylineArt;
uniform float artMix;
uniform float travel;
uniform float repeatImage;
uniform float kind;
uniform sampler2D occlusion;
uniform sampler2D stone;
uniform sampler2D peopleShadow;
uniform sampler2D mirror;
uniform bool polished;
uniform mat4 reflectionMatrix;
`+daylight+/*glsl*/`
float noise(vec2 p){
  vec2 f=fract(p);f=f*f*(3.-2.*f);vec2 i=floor(p);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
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
  vec3 sky=mix(vec3(.51,.88,1.38),vec3(1.72,1.97,2.23),1.-smoothstep(.1,.64,ray.y));
  sky=mix(sky,mix(vec3(2.65,.95,.35),vec3(.16,.26,.61),smoothstep(.01,.58,ray.y)),sunset);
  sky=mix(sky,vec3(.038,.183,.49),smoothstep(.11,.62,ray.y)*.78);
  sky*=.55+.24*air;
  sky=mix(sky,vec3(1.6,1.39,1.29),cloudMass);
  sky+=sunlight()*(.044/(distSun*distSun+.011)+21.*exp(-1120.*distSun*distSun));
  sky=mix(sky,mix(vec3(.052,.096,.225),vec3(.003,.012,.044),smoothstep(-.1,.64,ray.y)),night);
  vec2 skyline=vec2((u+ray.x*32.)*.168,y+ray.y*13.);
  float h=hash(vec2(floor(skyline.x),3.))*12.+10.;
  float tower=step(skyline.y,h)*step(.075,fract(skyline.x));
  float panes=band(fract(skyline.x*9.),.23,.83,.09)*band(fract(skyline.y*1.88),.17,.67,.085);
  float lit=step(.59,hash(floor(skyline*vec2(9.,1.88))))*panes;
  sky=mix(sky,mix(vec3(.34,.381,.42)*(.84+.14*panes),vec3(.012,.021,.053)+lit*vec3(.53,.32,.16),night),tower*.89);
  sky*=.8+.28*paneTint;
  sky+=.11*pow(1.-abs(dot(norm,ray)),2.);
  vec3 steelColor=mix(vec3(.067,.084,.116),vec3(.013,.019,.03),night);
  return mix(sky,steelColor*(1.2-.8*steel),max(frame,steel));
}
void main(){
  vec3 p=world,ray=normalize(p-cameraPosition);
  vec3 n=normalize(normalW);
  if(dot(n,ray)>0.)n=-n;
  vec2 q=radial(p);
  float r=length(q),u=atan(q.x,q.y)*152.7;
  float y=p.y, depth=length(p-cameraPosition);
  float facing=max(0.,dot(n,normalize(sunVector)));
  float sunlightAt=beam(p,0.);
  float openHall=smoothstep(124.,134.,r)*(1.-smoothstep(146.,153.,r));
  float direct=sunlightAt*(.35+.65*smoothstep(121.,133.,r));
  vec2 uvOcclusion=(p.xz+vec2(32.,16.))/vec2(112.,56.);
  vec3 shadow=texture2D(occlusion,uvOcclusion).rgb;
  float clear=1.-shadow.r*.58-shadow.g*.31;
  vec3 cool=mix(vec3(.24,.329,.46),vec3(.14,.19,.28),sunset);
  vec3 indirect=mix(cool,vec3(.065,.096,.178),night);
  vec3 lit=indirect*(.64+.53*openHall+.22*n.y);
  vec3 amb=mix(vec3(.145,.114,.093),vec3(.156,.095,.052),night);
  float led=smoothstep(123.,152.,r)*band(u,12.,94.,9.)*exp(-abs(y-7.)*.13);
  vec3 accent=mix(vec3(.65,.27,.12),vec3(.08,.44,.92),smoothstep(0.,1.,cos(u*.23)*.55+.5));
  vec3 displayLight=mix(accent,vec3(.19,.64,.86),signPhase);
  vec3 spill=textureLod(skylineArt,vec2((108.-u)/99.+travel,.52),5.).rgb;
  displayLight=mix(displayLight,spill*1.22+vec3(.185,.046,.108),artMix);
  lit+=displayLight*led*(.36+night*.83);
  vec3 col=vec3(0.);
  if(kind==1.){
    vec2 stoneUV=p.xz/.9;
    vec3 sampleTile=texture2D(stone,p.xz*.53).rgb;
    float seam=max(lineAA(stoneUV.x,.0038),lineAA(stoneUV.y,.0038));
    float tile=hash(floor(stoneUV));
    float veins=grain(p.xz*.15);
    float value=(.155+tile*.032+sampleTile.r*.213+veins*.026);
    vec3 albedo=value*vec3(.99,.97,.94)*(1.-.47*seam);
    float spec=pow(1.-abs(ray.y),3.);
    vec3 base=indirect*(.61+.52*openHall)+amb*.40;
    vec2 po=(p.xz+vec2(13.,6.))/vec2(80.,40.);
    float silhouettes=polished?texture2D(peopleShadow,po).r:0.;
    base+=sunlight()*direct*(1.-shadow.b)*(1.-.96*silhouettes)*3.85;
    base*=1.-.24*silhouettes*(1.-night);
    base+=displayLight*led*(.42+night*.95);
    base+=vec3(.36,.205,.096)*exp(-.34*abs(r-120.));
    col=albedo*base*clear;
    if(polished){
      vec4 proj=reflectionMatrix*vec4(p.x,0.,p.z,1.);
      vec2 screen=proj.xy/proj.w*.5+.5;
      vec2 shift=(sampleTile.gb-.5)*vec2(.005,.010)+vec2(0.,(veins-.5)*.009);
      float lod=clamp(1.21+.58*abs(ray.y)+seam+1.8*(veins-.5),.4,4.);
      vec3 refl=textureLod(mirror,screen+shift,lod).rgb;
      refl+=textureLod(mirror,screen-shift,lod+1.12).rgb*.44;
      col+=refl*(.145+.175*spec)*(.84+.42*sampleTile.r)*(1.-.84*seam)*(.5+.5*clear);
    }else{
      col+=displayLight*(.023+spec*.095)*(.57+night)*led;
    }
  }else{
    vec3 albedo=tint;
    if(mapped)albedo*=texture2D(imageMap,st).rgb;
    float contact=mix(clear,1.,smoothstep(0.,.75,y));
    col=albedo*(lit+amb*(.5-.32*n.y)+sunlight()*facing*direct*3.2)*contact;
    if(kind==4.||kind==6.){
      if(kind==6.){
        vec3 baseImage=texture2D(imageMap,vec2(st.x*repeatImage,st.y)).rgb;
        vec3 art=texture2D(skylineArt,vec2(st.x+travel,st.y)).rgb;
        albedo=mix(baseImage,art*1.05,artMix);
      }
      col=albedo*(1.54+.36*night)+vec3(.009,.014,.023);
      col*=1.-.18*max(lineAA(st.x*204.,.038),lineAA(st.y*7.,.043));
    }else if(kind==5.){
      col=albedo*(vec3(.36,.39,.44)*(1.-.6*night)+amb*.87+direct*sunlight()*1.31)*contact;
      col+=albedo*albedo*vec3(.40,.32,.24)*(.65+.7*night);
    }else if(y>20.43 && abs(n.y)>.64 && r>116. && r<155.){
      float a=atan(q.x,q.y);
      float seam=max(lineAA((a-.019)/.021,.014),lineAA(r/2.,.018));
      float strip=lineAA(r*3.7,.09);
      float slat=lineAA((a-.013)/.065,.014);
      col=(indirect*.75+amb*.47+sunlight()*.061)*(.73-.32*seam-.17*strip-.41*slat);
      col+=vec3(1.,.72,.39)*pow(max(0.,cos((a-.031)*96.)),22.)*pow(abs(cos((r-136.)*.41)),32.)*.27;
    }else if(glassWall && y>10.26 && abs(n.y)<.45 &&
      (r>149.2 || (p.x>57. && r>118.) || (r<120.5 && (y>18.1||y<14.4)))){
      col=windowPane(p,ray,n,p.x>57.&&r<149.2?r+74.:u);
    }else if(kind==2. && y>17.45){
      float rim=pow(1.-abs(dot(n,ray)),2.);
      col=mix(vec3(.029,.068,.12),vec3(.48,.52,.55),smoothstep(.034,.46,albedo.g))*(lit+amb*.42+.35*sunlight()*facing)+rim*vec3(.07,.085,.11);
    }else if(n.y<-.8&&y>3.45&&y<6.2){
      vec2 tile=p.xz/1.35;
      float grid=max(lineAA(tile.x,.006),lineAA(tile.y,.006));
      float bulb=length((fract(tile/2.)-.5)*2.7);
      col=vec3(.12,.113,.108)*(1.-.32*grid)*(.7+grain(p.xz*.11)*.2);
      col+=vec3(1.,.72,.40)*(.25*exp(-bulb*3.8)+5.*(1.-smoothstep(.068,.115,bulb)));
    }else if(kind==2.){
      col+=max(albedo-.48,0.)*amb*.15;
      if(y<.16)col*=.85;
      if(y<3.48&&p.x>52.&&p.z<0.&&albedo.r>.42)col*=1.-night*.87;
    }
  }
  float fog=1.-exp(-depth*.00187);
  vec3 haze=mix(mix(vec3(.54,.67,.85),vec3(.55,.495,.452),sunset),vec3(.056,.097,.158),night);
  float halo=pow(max(0.,dot(ray,normalize(sunVector))),11.);
  col=mix(col,haze,fog)+sunlight()*halo*(.04+fog*.21);
  // Integrate scattered sunlight through the projected clerestory openings.
  if(polished&&night<.5&&cameraPosition.y>0.&&depth>2.){
    float scatter=0.;
    float range=min(depth,36.);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
    for(int i=0;i<8;++i){
      vec3 s=cameraPosition+ray*((float(i)+jitter)*.125*range);
      scatter+=beam(s,.28)*smoothstep(127.,136.,length(radial(s)));
    }
    col+=sunlight()*scatter*range*(.00025+.00062*halo);
  }
  gl_FragColor=vec4(col,opacity);
  #include <colorspace_fragment>
}`;

// Rasterize contact and projected occluder masks once. These are generated
// from the existing surfaces in metres; no downloaded light maps.
export function occluders(meshes,low,dir){
  const pixels=low?8:16,w=pixels*112,h=pixels*56;
  function make(){const c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d')}
  const base=make(),sun=make(),combined=make();
  for(const ctx of [base,sun]){
    ctx.setTransform(pixels,0,0,pixels,32*pixels,16*pixels);
    ctx.lineWidth=.078;ctx.strokeStyle=ctx.fillStyle='white';
  }
  for(const o of meshes){
    const geom=o.geometry, pos=geom.attributes.position.array,idx=geom.index?.array;
    const vertex=i=>(idx?idx[i]:i)*3;
    const tri=(ctx,a,b,c,dx,dz)=>{
      ctx.beginPath();ctx.moveTo(pos[a]-pos[a+1]*dx,pos[a+2]-pos[a+1]*dz);
      ctx.lineTo(pos[b]-pos[b+1]*dx,pos[b+2]-pos[b+1]*dz);
      ctx.lineTo(pos[c]-pos[c+1]*dx,pos[c+2]-pos[c+1]*dz);ctx.closePath();ctx.fill();ctx.stroke();
    };
    for(let j=0;j<(idx?.length||pos.length/3);j+=3){
      const a=vertex(j),b=vertex(j+1),c=vertex(j+2);
      if(pos[a]<-39||pos[a]>94||pos[a+2]<-25||pos[a+2]>50)continue;
      const min=Math.min(pos[a+1],pos[b+1],pos[c+1]),max=Math.max(pos[a+1],pos[b+1],pos[c+1]);
      if(max<.16||min>9.5)continue;
      if(min<.49)tri(base,a,b,c,0,0);
      tri(sun,a,b,c,dir.x,dir.z);
    }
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
