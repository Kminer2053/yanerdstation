import * as T from 'three';
import {actorMotion,footMotion} from './commons-actor-motion.js';
import {profile,faceSculpt,crown,sweptLock,iris,smile,fieldJacket,sleeve} from './commons-avatar-sculpt.js';
import {avatarStyle} from './commons-avatar-styles.js';

export const AVATAR_CAPACITY=32;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const PI=Math.PI,Y=V(0,1,0);
const both=[-1,1], straight=[0,0,0];
const brass='#dfb977', metal='#9babb2', rubber='#252c35', ivory='#faf6e8';
function contactTexture(){
  const edge=32,bytes=new Uint8Array(edge*edge*4);
  for(let y=0;y<edge;y++)for(let x=0;x<edge;x++){
    const at=(y*edge+x)*4,r=Math.hypot((x+.5)/edge*2-1,(y+.5)/edge*2-1);
    bytes.set([35,47,43,Math.round(Math.max(0,1-r)**2*128)],at);
  }
  const texture=new T.DataTexture(bytes,edge,edge);texture.needsUpdate=true;return texture;
}

function softCase(){
  return profile([[-.5,.379,.335],[-.481,.464,.449],[-.431,.5,.5],[.431,.5,.5],[.481,.464,.449],[.5,.379,.335]],16,.39);
}

// Keep one reusable batch per shape and material. Small repeated hardware
// shares the same primitive even across props and across room participants.
export function createAvatarBatch(scene,{onChange=()=>{}}={}){
  const parts=new Map(), textures=new Set(), color=new T.Color(), shade=new T.Color();
  const pos=V(),size=V(),direction=V(),matrix=new T.Matrix4(),euler=new T.Euler();
  const worldRot=new T.Quaternion(),local=new T.Quaternion();
  const nodQ=new T.Quaternion(),turnQ=new T.Quaternion(),jointPos=V(),yawQ=new T.Quaternion(),leanQ=new T.Quaternion(),upperQ=new T.Quaternion(),jointQ=new T.Quaternion();
  const material=(roughness=.78,metalness=0)=>new T.MeshStandardMaterial({roughness,metalness});
  const sphere=(n=10,h=7)=>new T.SphereGeometry(1,n,h);
  const tile=()=>new T.BoxGeometry(1,1,1);
  const add=(name,g,max=1,m=material())=>{
    if(g.hasAttribute('color'))m.vertexColors=true;
    const mesh=new T.InstancedMesh(g,m,AVATAR_CAPACITY*max);
    mesh.name='avatar:'+name;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;scene.add(mesh);parts.set(name,mesh);return mesh;
  };
  add('coat',fieldJacket(),1,material(.92));
  add('hips',profile([[-.5,.434,.391],[-.411,.498,.477],[.184,.49,.5],[.5,.411,.419]],12,.7));
  add('skirt',profile([[-.19,.284,.209,0,.68],[-.173,.288,.218,0,1.13],[.074,.211,.158,0,.79],[.19,.181,.132,0,.59]]));
  add('head',faceSculpt(),1,material(.68));
  add('hair',crown(),1,material(.53));
  add('hair-volume',sphere(12,8),10,material(.58));
  add('waves',sweptLock(),30,material(.55));
  add('face',sphere(10,7),18);
  add('eyes',iris(),2,new T.MeshBasicMaterial());
  add('glints',sphere(7,5),6,new T.MeshBasicMaterial({toneMapped:false}));
  add('smile',smile(),1,new T.MeshBasicMaterial());
  add('glasses',new T.TorusGeometry(.065,.005,6,28),2,material(.25,.32));
  add('arms',sleeve(),4);
  add('legs',profile([[-1.5,.17,.17,0,.62],[-1.36,.8,.79,0,.72],[-1.21,.89,.93,0,.95],
    [-1.11,.88,.9,0,.75],[-1.02,.96,.92,0,1.04],[-.13,1.02,1.01],[.88,1.13,1.13],[1.26,1.01,1.02,0,.85],[1.5,.42,.42,0,.56]],10),4);
  add('shoes',profile([[-.50,.448,.477],[-.36,.505,.50],[.025,.493,.471],
    [.247,.412,.406,.053],[.482,.363,.294,.152]],14,.69),2);
  add('hands',sphere(),12);
  add('trim',tile(),64);add('piping',new T.CylinderGeometry(1,1,1,10),24);
  add('stitch',tile(),16,material(.48,.19));add('soft',softCase(),54);
  add('button',sphere(8,5),32,material(.46,.28));
  add('band',new T.TorusGeometry(1,.12,6,24),10);
  add('backpack',softCase());add('bag',softCase());
  add('case',softCase(),1,material(.45,.13));
  add('case-wheels',new T.CylinderGeometry(1,1,1,12),4,material(.69));
  add('cap',profile([[-.05,.208,.205],[-.026,.218,.214],[.040,.205,.196],[.095,.141,.132],[.12,.072,.068]],20));
  add('badge',sphere(),2,material(.34,.62));
  const shadowMap=contactTexture();textures.add(shadowMap);
  add('shadow',new T.PlaneGeometry(1,1),4,new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}));
  add('block-body',softCase(),1,material(.36));add('block-wheels',new T.CylinderGeometry(1,1,1,12),4);
  add('can',new T.CylinderGeometry(.064,.064,.25,20),1,material(.39,.26));
  const labelMaterial=()=>new T.MeshBasicMaterial({color:'#ffffff',side:T.DoubleSide});
  const canLabel=add('can-label',new T.PlaneGeometry(.12,.18),1,labelMaterial());
  add('eggs',sphere(12,9),2);add('package',softCase(),1,new T.MeshStandardMaterial({color:'#d9eee7',transparent:true,opacity:.24,roughness:.18,depthWrite:false}));
  const packageLabel=add('package-label',new T.PlaneGeometry(.19,.18),1,labelMaterial());
  let disposed=false,textureVersion=0;
  let p,h,sink,lean,bob,baseY,rightHand,detail;
  // Draw the same silhouette, held item and articulated gait in all rooms.
  // Keep the full finish on the player; drop hardware and small facial parts
  // only on distant peers. Transition bands prevent jitter on a cell boundary.
  const levels=new Map();
  const histories=new Map(),grip=V(),inverse=new T.Quaternion();
  let motion,shift,bagX,bagZ,handX,handY,handZ,animating=false;
  let stamp=0;
  function visibleDetail(actor,view){
    const eye=view?.camera?.position;
    if(!eye||actor.self)return 2;
    const range=[7,10,14,18][view.grade]??18;
    const dx=eye.x-actor.x,dy=eye.y-(actor.y||0)-1,dz=eye.z-actor.z;
    const d2=dx*dx+dy*dy+dz*dz;
    let record=levels.get(actor.id);
    if(!record){record={value:2,stamp};levels.set(actor.id,record)}
    const near=range*(record.value===2?1.08:.93);
    const far=range*(record.value===0?2.11:2.4);
    record.value=d2>far*far?0:d2>near*near?1:2;
    record.stamp=stamp;
    return record.value;
  }
  const tone=(base,value)=>shade.set(base).multiplyScalar(value).getHex();
  function put(name,xyz,scale,tint,rotation=straight,upper=true){
    const mesh=parts.get(name),i=mesh.count++;
    if(i>=mesh.instanceMatrix.count)throw Error('아바타 인스턴스 범위를 벗어났습니다. '+name);
    const [x,y,z]=xyz;
    if(upper){
      pos.set(x,y-.88,z).applyQuaternion(leanQ).addScaledVector(Y,.88+sink+bob);
      pos.x+=shift;
    }
    else pos.set(x,y,z);
    pos.applyQuaternion(yawQ).multiplyScalar(h);
    pos.x+=p.x;pos.y+=baseY;pos.z+=p.z;
    if(rotation.isQuaternion)local.copy(rotation);
    else local.setFromEuler(euler.set(rotation[0],rotation[1],rotation[2]));
    worldRot.multiplyQuaternions(upper?upperQ:yawQ,local);
    size.fromArray(scale).multiplyScalar(h);
    matrix.compose(pos,worldRot,size);
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color.set(tint));
  }
  function rod(name,a,b,r,tint,upper=true){
    direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const length=direction.length();
    const articulated=name==='arms'||name==='legs';
    if(articulated)direction.negate();
    jointQ.setFromUnitVectors(Y,direction.normalize());
    const span=articulated?(length+r*1.7)/3:length;
    put(name,[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5],[r,span,r],tint,jointQ,upper);
  }
  function torso(style,accent){
    const {width:w,coat,shirt,trousers,skin}=style;
    const dark=tone(coat,.56),light=tone(coat,1.27);
    const field=!style.staff&&!style.stoop;
    const camera=field&&style.luggage&&!style.scarf;
    const lapel=field?shirt:light;
    put('hips',[shift,.817+sink+bob,0],[.397*w,.179,.288],trousers,[0,.10*motion.swing,0],false);
    if(style.skirt){
      const seat=motion.sit;
      put('skirt',[shift,.693+sink+bob,-seat*.119],[w,1-.22*seat,1+.33*seat],trousers,[.34*seat,0,0],false);
      if(seat<.05)put('band',[shift,.526+bob,0],[.279*w,.219,.046],tone(trousers,.68),[PI/2,0,0],false);
    }
    put('coat',[0,1.116,0],[w,1,.99],coat);
    put('face',[0,1.462,0],[.084,.13,.084],skin);
    // A folded hood and lighter shirt give the field jackets a different
    // silhouette from the fitted uniforms and the older travellers' lapels.
    if(detail===0){
      put('soft',[0,1.346,-.149],[.185*w,.145,.061],style.scarf?accent:shirt);
      if(camera)put('soft',[0,1.127,-.232],[.237,.159,.084],rubber);
      return;
    }
    put('soft',[0,1.287,-.153],[.161*w,.264,.047],shirt);
    if(field&&!style.backpack){
      put('face',[0,1.312,.145],[.223*w,.162,.099],dark,[.35,0,0]);
      for(const side of both){
        put('waves',[side*.09*w,1.306,.183],[.074,.18,.073],light,[-.21,0,-side*.7]);
        put('waves',[side*.092*w,1.323,.197],[.024,.168,.064],shirt,[-.2,0,-side*.79]);
      }
    }
    for(const s of both){
      put('soft',[s*.088*w,1.288,-.164],[.097*w,.279,.044],dark,[0,-s*.21,-s*.4]);
      put('soft',[s*.089*w,1.311,-.174],[.078*w,.267,.046],lapel,[0,-s*.21,-s*.4]);
      if(detail===1)continue;
      put('trim',[s*.066*w,1.31,-.197],[.013,.232,.009],accent,[0,-s*.2,-s*.4]);
      put('soft',[s*.129*w,.983,-.148],[.121,.114,.04],dark,[0,-s*.38,s*.15]);
      put('soft',[s*.127*w,.977,-.156],[.111,.091,.038],coat,[0,-s*.38,s*.15]);
      put('trim',[s*.127*w,1.026,-.174],[.12,.033,.021],light,[0,-s*.38,s*.15]);
      put('button',[s*.128*w,1.023,-.189],[.011,.011,.007],brass);
      if(!field)put('trim',[s*.088*w,1.253,.17],[.177*w,.012,.014],light,[0,s*.244,-s*.116]);
      if(camera){
        rod('piping',[s*.129,1.424,-.082],[s*.098,1.356,-.211],.014,'#473a35');
        rod('piping',[s*.098,1.367,-.211],[s*.091,1.138,-.221],.014,'#473a35');
        put('stitch',[s*.097,1.249,-.224],[.035,.047,.012],brass);
      }
    }
    put('soft',[0,1.401,.068],[.279*w,.072,.165],dark,[.105,0,0]);
    put('trim',[0,1.038,.167],[.009,.342,.009],dark);
    put('trim',[0,1.032,-.165],[.016,.364,.017],dark);
    for(let j=camera?2:0;j<4;j++)put('button',[.012,1.178-j*.093,-.18],[.014,.014,.009],style.staff?brass:accent);
    if(camera){
      const cy=1.127+bob*.88;
      put('soft',[0,cy,-.232],[.237,.159,.079],rubber);
      put('soft',[0,cy+.048,-.234],[.24,.058,.082],ivory);
      if(detail===1){
        put('piping',[.018,cy-.007,-.278],[.061,.038,.061],rubber,[PI/2,0,0]);
        return;
      }
      put('stitch',[.069,cy+.085,-.239],[.049,.021,.051],metal);
      put('stitch',[-.062,cy+.053,-.277],[.067,.026,.009],rubber);
      put('stitch',[-.066,cy+.054,-.282],[.048,.013,.009],'#b5d7cf');
      for(const [z,r,hue] of [[-.272,.069,metal],[-.29,.061,'#29282b'],[-.308,.053,'#867769'],[-.317,.044,'#12242d']]){
        put('piping',[.018,cy-.007,z],[r,.02,r],hue,[PI/2,0,0]);
      }
      put('button',[.027,cy+.013,-.329],[.012,.011,.005],'#bfdfdd');
    }
    if(style.scarf){
      put('band',[0,1.457,.013],[.184,.184,.46],accent,[PI/2,.13,0]);
      put('band',[0,1.416,-.003],[.192,.175,.30],tone(accent,.73),[PI/2,-.114,0]);
      put('soft',[-.092,1.259,-.219],[.096,.337,.051],accent,[-.03,0,-.23]);
      for(const y of [1.116,1.136])put('trim',[-.125,y,-.246],[.09,.009,.01],shirt,[0,0,-.23]);
    }
    if(style.staff){
      put('soft',[0,1.294,-.191],[.039,.221,.012],'#487da2');
      put('badge',[.132,1.298,-.165],[.038,.02,.011],brass,[0,-.3,0]);
    }
  }
  function portrait(style,accent,time,index){
    const {skin,hair,hairStyle:cut}=style;
    const k=style.head,hat=style.staff?'cap':style.hat;
    const dark=tone(hair,.49),shine=tone(hair,1.35);
    const joyful=motion.cheer+motion.wave;
    const phase=time+index*.61;
    const blink=1-.93*Math.max(0,1-Math.abs(phase%4.63-3.88)/.115);
    const tint=shade.set(skin).lerp(color.set('#d45849'),.45).getHex();
    const syllable=motion.talk*(.5+.32*Math.sin(phase*17)+.18*Math.sin(phase*25));
    const nod=.035*joyful+Math.sin(phase*2.1)*.018-.10*motion.bow
      +motion.talk*(.044*Math.sin(phase*5)-.021)+.023*motion.walk*Math.cos(motion.step*4*PI-.5);
    nodQ.setFromEuler(euler.set(nod,-motion.look+.064*motion.swing+Math.sin(phase*1.34)*.044,
      -.102*motion.wave+.085*motion.cheer+Math.sin(phase*1.62)*.019));
    function part(name,x,y,z,a,b,c,tint,rot=straight){
      jointPos.set(x,y+.14,z).applyQuaternion(nodQ);
      turnQ.setFromEuler(euler.set(rot[0],rot[1],rot[2])).premultiply(nodQ);
      put(name,[jointPos.x*k,1.649+(jointPos.y-.14)*k,jointPos.z*k],[a*k,b*k,c*k],tint,turnQ);
    }
    part('head',0,0,0,1,1,1,skin);
    for(const s of both){
      if(detail===0){
        part('face',s*.081,.007,-.179,.032,.044,.015,'#3b2c2b',[0,-s*.28,0]);
        continue;
      }
      part('face',s*.218,-.019,.006,.038,.048,.029,skin);
      part('face',s*.229,-.019,-.011,.019,.032,.021,tint);
      const eyeX=s*.083,eyeY=.008;
      part('eyes',eyeX,eyeY,-.183,.042,.052*blink,.024,'#ffffff',[0,-s*.28,0]);
      part('glints',eyeX+.005,eyeY+.017*blink,-.21,.011,.012*blink,.004,'#fffef5');
      part('glints',eyeX-.014,eyeY-.015*blink,-.21,.004,.004*blink,.003,'#ffdea7');
      // Raised, softly arched brows. Silver-haired travellers keep a warm edge.
      const brow=shade.set(dark).lerp(color.set('#452d25'),.38).getHex();
      part('waves',s*.087,.077+(joyful*.009+syllable*.008),-.178,.008,.037,.008,brow,[0,-s*.31,-1.47]);
      if(style.glasses){
        part('glasses',s*.081,.007,-.223,1,.92,1,'#523b2f',[0,-s*.16,0]);
        part('trim',s*.191,.021,-.11,.011,.012,.221,'#60412d',[0,s*.378,0]);
        part('button',s*.145,.022,-.217,.008,.009,.006,brass);
      }
    }
    if(detail===0){
      if(cut==='balding')part('hair-volume',0,-.016,.155,.201,.145,.064,hair);
      else part('hair',0,0,0,1,1,1,hair);
      if(cut==='bob')part('hair-volume',0,-.016,.104,.239,.225,.149,hair);
      if(cut==='bun')part('hair-volume',0,.18,.226,.118,.117,.117,hair);
      if(cut==='pigtails')for(const s of both)part('hair-volume',s*.272,-.047,.066,.084,.139,.091,hair);
      if(hat==='beanie')part('hair-volume',0,.145,0,.265,.186,.258,accent);
      if(hat==='cap')part('cap',0,.188,0,1.2,1.24,1.2,style.staff?'#233a59':accent);
      return;
    }
    part('face',0,-.035,-.195,.023,.019,.023,tone(skin,.89));
    part('smile',0,-.085,-.199,1+.17*joyful-.12*syllable,.83+.31*joyful+.45*syllable,1,'#ffffff',[-.31,0,0]);
    if(style.glasses)part('trim',0,.017,-.235,.037,.01,.011,'#614636');
    if(style.moustache)for(const s of both)part('waves',s*.034,-.074,-.202,.018,.045,.017,hair,[0,-s*.21,-s*1.79]);
    if(cut!=='balding'){
      part('hair',0,0,0,1,1,1,hair);
      // Crown, side part and fringe are layered on the same curved hairline.
      const short=cut==='crop',swept=cut==='swept'||cut==='bob';
      for(const s of both){
        part('waves',s*.214,.077,-.054,.039,.14,.073,hair,[.053,0,s*.136]);
        part('waves',s*.192,.098,-.107,.044,.109,.06,dark,[.071,0,s*.178]);
      }
      if(hat==='none')for(let j=0;j<4;j++){
        const twist=short?.43+j*.112:swept?.81+j*.084:.7;
        part('waves',-.114+j*.061,.169+(j-1)*.012,-.147-(j===1||j===2?.031:0),
          .064,short?.082:.109,.057,j===2?shine:hair,[.29,0,twist]);
      }
      if(hat==='none')part('waves',.145,.149,-.141,.054,.084,.049,hair,[.362,0,-.598]);
      if(detail===2&&(short||cut==='swept'))for(let j=-2;j<=2;j++){
        const slope=j*.331;
        part('waves',.16*Math.sin(slope*1.51),-.022,.168*Math.cos(slope*1.49),
          .076,.126,.036,hair,[.36,slope*1.45,-.29+slope*.19]);
      }
    }else{
      part('hair-volume',0,-.016,.155,.201,.145,.064,hair);
      for(const s of both){
        part('waves',s*.196,.038,.042,.047,.116,.12,hair,[.213,0,s*.17]);
        part('waves',s*.162,.053,.13,.055,.097,.075,shine,[.13,0,s*.19]);
      }
    }
    if(cut==='bob'){
      part('hair-volume',0,-.016,.104,.238,.216,.147,hair);
      if(detail===2)for(let j=-4;j<=4;j++){
        const a=j*.455;
        part('waves',.215*Math.sin(a),-.052,.215*Math.cos(a),.087,.193,.056,
          j===-3||j===1?shine:hair,[.015,a,-.134-.035*j]);
      }
      for(const s of both){
        part('waves',s*.212,-.016,-.079,.046,.183,.065,hair,[.14,0,s*.13]);
      }
    }else if(cut==='bun'){
      part('band',0,.16,.198,.103,.097,.118,accent);
      part('hair-volume',0,.183,.219,.122,.12,.116,hair);
      for(const s of both)part('waves',.047*s,.19,.257,.054,.106,.077,shine,[.2,0,s*.39]);
    }else if(cut==='pigtails'){
      for(const s of both){
        const swing=Math.sin(time*(p.moving?8:2)+s)*.109;
        part('waves',s*.273,-.042,.061,.082,.144,.092,hair,[.21,0,s*(.46+swing)]);
        part('waves',s*.294,-.07,.072,.055,.109,.088,shine,[.01,0,s*(.28+swing)]);
        part('band',s*.237,.047,.056,.069,.063,.148,accent,[PI/2,s*.49,0]);
        for(const wing of both)part('soft',s*(.242+.032*wing),.059,-.012,.068,.048,.029,accent,[0,0,wing*.44]);
        part('button',s*.24,.059,-.022,.019,.025,.02,brass);
      }
    }
    if(hat==='cap'){
      const fabric=style.staff?'#233a59':accent;
      part('cap',0,.188,0,1.2,1.24,1.2,fabric);
      part('soft',0,.148,-.2,.398,.025,.247,tone(fabric,.72),[-.114,0,0]);
      part('band',0,.145,0,.241,.244,.124,style.staff?brass:tone(fabric,.63),[PI/2,0,0]);
      part('button',0,.342,0,.024,.016,.024,fabric);
      part(style.staff?'badge':'button',0,.205,-.253,.031,.027,.011,style.staff?brass:ivory);
    }else if(hat==='beanie'){
      part('hair-volume',0,.145,0,.265,.186,.258,accent);
      part('band',0,.131,0,.247,.245,.33,tone(accent,.73),[PI/2,0,0]);
      for(const y of [.112,.153])part('band',0,y,0,.25,.245,.084,accent,[PI/2,0,0]);
      part('hair-volume',0,.344,0,.058,.057,.058,tone(accent,1.11));
      part('soft',-.106,.139,-.242,.064,.049,.019,ivory,[0,.39,0]);
    }
  }
  function limbs(style,accent,phase,time){
    const {width:w,shoes,trousers,coat}=style;
    for(const s of both){
      const foot=footMotion(motion,s),seat=motion.sit;
      const hip=[s*.107+shift,.802+sink+bob-.034*seat,-.028*phase*s];
      const ankle=[s*.106,.102+foot.lift*(1-seat),foot.z*(1-seat)-seat*.34];
      const fy=hip[1]-ankle[1],fz=hip[2]-ankle[2],len=Math.hypot(fy,fz);
      // Solve the two equal leg links in a forward-facing knee plane.
      const link=.353+.014*seat+.009*motion.walk;
      const bend=Math.sqrt(Math.max(.0005,link**2-.25*len**2))/Math.max(.01,len);
      const knee=[s*.107+shift*.55,(hip[1]+ankle[1])*.5+fz*bend,(hip[2]+ankle[2])*.5-fy*bend];
      rod('legs',hip,knee,.091,trousers,false);rod('legs',knee,ankle,.078,trousers,false);
      const [x,y,z]=ankle;
      const cp=Math.cos(foot.pitch),sp=Math.sin(foot.pitch);
      const shoe=(name,dx,dy,dz,scale,paint,angle=0)=>put(name,
        [x+dx,y+dy*cp-dz*sp,z+dy*sp+dz*cp],scale,paint,[angle+foot.pitch,0,0],false);
      shoe('shoes',0,-.026,-.055,[.164,.122,.285],shoes);
      if(detail===2){
        shoe('soft',0,-.086,-.059,[.164,.031,.285],tone(shoes,.4));
        shoe('soft',0,-.065,-.059,[.169,.029,.289],ivory);
        for(const t of [-1,0,1])shoe('trim',0,.007-t*.01,-.137-t*.02,[.091,.009,.013],ivory,-.39);
        shoe('soft',0,.003,.077,[.078,.064,.017],accent);
        shoe('trim',s*.074,-.027,-.068,[.017,.029,.085],accent,-.48);
      }else if(detail===1)shoe('soft',0,-.079,-.059,[.17,.042,.29],ivory);
      if(detail===2)put('shadow',[x,.014,z-.054],[.334,.45-foot.lift,1],'#ffffff',[-PI/2,0,0],false);
      const shoulder=[s*.232*w,1.344,0];
      const arm=phase*s, sway=Math.sin(time*7.3+.32*Math.sin(time*2));
      const wave=s>0?motion.wave:0, raised=motion.cheer+wave;
      const salute=raised>.58&&(!p.heldItem||s>0);
      const rest=Math.max(0,1-motion.bow-seat-raised);
      // Keep both arm segments the same length as the elbow folds. A
      // handbag damps the swing. Luggage and mission props use fixed grips.
      const loaded=s>0&&style.handbag;
      const drive=motion.run*motion.walk*(loaded?.22:1);
      const upper=.12+.23*drive+arm*(loaded?.18:.34+.53*drive);
      const lower=upper-.49-1.02*drive;
      let elbow=[s*.273*w,1.344-.201*Math.cos(upper),.201*Math.sin(upper)];
      let hand=[s*.301*w,elbow[1]-.242*Math.cos(lower),elbow[2]+.242*Math.sin(lower)];
      if(s>0&&style.luggage){
        // Transform the rigid handle into upper-body space before bending
        // the elbow. This keeps the palm fixed to the grip while walking.
        grip.set(handX-shift,handY-.88-sink-bob,handZ).applyQuaternion(inverse.copy(leanQ).invert());
        elbow=[.29,1.13,.126+.03*phase];hand=[grip.x,grip.y+.88,grip.z];
      }
      const arc=4*raised*(1-raised);
      elbow=[s*(Math.abs(elbow[0])*rest+.24*motion.bow+.28*seat+.344*motion.cheer+.41*wave+.102*arc),
        elbow[1]*rest+1.16*motion.bow+1.13*seat+1.635*motion.cheer+1.519*wave,
        elbow[2]*rest-.16*motion.bow-.14*seat-.02*motion.cheer-.074*wave-.12*arc];
      hand=[hand[0]*rest+s*(.075*motion.bow+.18*seat+(.397+.029*sway)*motion.cheer+(.43+sway*.066)*wave+.135*arc),
        hand[1]*rest+1.04*motion.bow+.92*seat+(1.892+.029*sway)*motion.cheer+1.771*wave,
        hand[2]*rest-.29*motion.bow-.34*seat-.05*motion.cheer-.133*wave-.21*arc];
      if(s<0&&motion.pick>0){
        const reach=motion.pick;
        elbow=elbow.map((v,i)=>v+([-.31,1.138,-.095][i]-v)*reach);
        hand=hand.map((v,i)=>v+([-.33,1.035,-.344][i]-v)*reach);
      }
      if(s>0)rightHand=hand;
      const at=t=>hand.map((v,i)=>v+(elbow[i]-v)*t);
      if(detail===0){
        rod('arms',shoulder,elbow,.081,coat);rod('arms',elbow,at(.22),.071,coat);
        put('hands',hand,[.066,.079,.059],style.skin);
        continue;
      }
      rod('arms',shoulder,elbow,.081,coat);rod('arms',elbow,at(.39),.072,coat);
      rod('piping',at(.22),at(.4),.077,tone(coat,.57));
      rod('piping',at(.16),at(.24),.069,style.staff?brass:accent);
      rod('piping',at(.353),at(.395),.079,style.staff?brass:style.shirt);
      if(s<0&&p.heldItem&&detail===2){
        put('hands',hand,[.076,.063,.083],style.skin);
        put('hands',[hand[0]+.067,hand[1]+.038,hand[2]-.021],[.027,.04,.053],style.skin,[.25,.32,.21]);
        for(let finger=0;finger<4;finger++){
          const k=finger-1.5;
          put('hands',[hand[0]+.034*k,hand[1]+.038,hand[2]-.071+.006*k*k],[.019,.032,.05],style.skin,[.39,-.07*k,0]);
        }
      }else if(salute&&detail===2){
        // Splay the four fingers around the turning wrist. Keep the thumb
        // oriented towards the face when waving at the entrance or photo booth.
        const turn=-wave*sway*.51-motion.cheer*s*.32,c=Math.cos(turn),l=Math.sin(turn);
        const palm=(x,y,z)=>[hand[0]+x*c-y*l,hand[1]+y*c+x*l,hand[2]+z];
        put('hands',hand,[.071,.078,.043],style.skin,[0,0,turn]);
        put('hands',palm(-s*.067,.006,-.01),[.024,.048,.023],style.skin,[0,0,turn+s*.87]);
        for(let i=0;i<4;i++){
          const k=i-1.5;
          put('hands',palm(k*.039,.075-.006*k*k,0),[.018,.057-.005*k*k,.02],
            style.skin,[.09,0,turn-k*.14]);
        }
      }else{
        put('hands',hand,[.064,.077,.062],style.skin);
        put('hands',[hand[0]-s*.046,hand[1]+.015,hand[2]-.026],[.027,.046,.028],style.skin,[0,0,s*.33]);
      }
    }
  }
  function travelBag(style,accent){
    const {bag,width:w}=style;
    const shadow=tone(bag,.51),light=tone(bag,1.34);
    if(style.backpack){
      put('backpack',[0,1.168,.202],[.377,.465,.198],bag);
      if(detail===0)return;
      put('soft',[0,1.15,.3],[.336,.363,.049],shadow);
      put('soft',[0,1.16,.308],[.324,.355,.053],bag);
      put('soft',[0,1.059,.35],[.289,.151,.06],light);
      if(detail===1)return;
      put('trim',[0,1.096,.381],[.239,.013,.007],shadow);
      put('stitch',[.082,1.082,.393],[.018,.039,.012],brass,[0,0,.17]);
      put('face',[0,1.237,.338],[.081,.069,.02],ivory);
      put('face',[0,1.224,.358],[.013,.008,.005],rubber);
      for(const s of both){
        put('face',[s*.056,1.285,.336],[.03,.029,.014],ivory);
        put('face',[s*.032,1.247,.356],[.008,.011,.005],rubber);
        rod('piping',[s*.16*w,1.018,-.119],[s*.174*w,1.38,-.136],.027,bag);
        rod('piping',[s*.174*w,1.378,-.137],[s*.145*w,1.411,.176],.027,bag);
        put('stitch',[s*.16*w,1.105,-.155],[.055,.034,.009],brass);
      }
      put('band',[0,1.392,.209],[.057,.044,.092],shadow);
    }
    if(style.handbag){
      const [hx,hy,hz]=rightHand;
      const x=hx+.059,y=hy-.203;
      put('bag',[x,y,hz],[.186,.213,.274],bag);
      if(detail===0)return;
      put('soft',[x,y+.056,hz+.004],[.195,.081,.281],light);
      put('band',[x-.028,y+.13,hz],[.088,.079,.1],shadow,[0,PI/2,0]);
      put('stitch',[x,y+.033,hz-.141],[.037,.052,.012],brass);
      put('trim',[x,y+.004,hz+.143],[.142,.013,.009],accent);
    }
    if(!style.luggage||p.pose==='sit')return;
    const tilt=-.042-.135*motion.walk+.012*motion.swing,c=Math.cos(tilt),s=Math.sin(tilt);
    const loc=(x,y,z)=>[bagX+x,.278+y*c-z*s,bagZ+y*s+z*c];
    const item=(name,x,y,z,scale,finish)=>put(name,loc(x,y,z),scale,finish,[tilt,0,0],false);
    item('case',0,0,0,[.335,.432,.241],bag);
    if(detail<2){
      for(const side of both){
        rod('piping',loc(side*.069,.207,-.042),[handX+side*.069,handY,handZ],.012,metal,false);
        item('soft',0,.098,side*.126,[.103,.04,.013],brass);
        put('case-wheels',[bagX+side*.122,.04,bagZ],[.04,.04,.04],rubber,[0,0,PI/2],false);
      }
      put('soft',[handX,handY,handZ],[.187,.039,.041],rubber,straight,false);
      return;
    }
    item('soft',0,0,0,[.34,.439,.034],shadow);
    item('soft',0,0,0,[.341,.44,.011],metal);
    for(const face of both){
      for(let i=-2;i<=2;i++)item('soft',i*.055,0,face*.119,[.018,.341,.012],light);
      for(const side of both){
        item('soft',side*.133,-.179,face*.095,[.067,.066,.059],shadow);
        item('soft',side*.133,.179,face*.095,[.067,.066,.059],shadow);
      }
      item('soft',0,.098,face*.13,[.103,.04,.013],accent);
      item('stitch',0,.098,face*.138,[.072,.012,.007],brass);
    }
    for(const side of both){
      const a=loc(side*.069,.207,-.042),b=[handX+side*.069,handY,handZ];
      rod('piping',a,b,.009,metal,false);
      rod('piping',a,a.map((v,k)=>v+.23*(b[k]-v)),.016,rubber,false);
      for(const z of [-.06,.065]){
        const wheel=loc(side*.122,-.23,z);
        const level=.036+(z<0?.017*motion.walk:0);
        put('case-wheels',[wheel[0],level,wheel[2]],[.036,.034,.036],rubber,[-motion.travel/.036,0,PI/2],false);
        put('button',[wheel[0]+side*.018,level,wheel[2]],[.006,.018,.018],metal,straight,false);
      }
    }
    put('soft',[handX,handY,handZ],[.187,.039,.041],rubber,straight,false);
    item('soft',0,.224,.046,[.151,.022,.043],shadow);
    item('soft',.162,.023,0,[.023,.131,.048],shadow);
    // Circular sun and mountain luggage patch, on the outward-facing side.
    item('button',.042,-.043,.129,[.064,.064,.009],ivory);
    item('button',.042,-.043,.137,[.054,.054,.009],'#397d82');
    item('button',.065,-.023,.147,[.015,.015,.003],'#ffbd47');
    for(const side of both)put('trim',loc(.034+side*.015,-.053,.149),[.047,.012,.008],ivory,[tilt,0,-side*.84],false);
    item('trim',-.103,-.062,.13,[.047,.112,.012],ivory);
    item('trim',-.103,-.027,.14,[.05,.039,.009],accent);
    for(let i=0;i<5;i++)item('trim',-.119+i*.008,-.076,.14,[.004,.036,.006],rubber);
  }
  function gift(){
    if(!p.heldItem)return;
    const pickup=1-motion.pick;
    const part=(name,x,y,z,size,shade,rot=straight)=>put(name,[x-.33,y+(p.heldItem==='rail-block'?1.19:1.226)-.12*pickup,z-.389+.284*pickup],size,shade,rot);
    if(p.heldItem==='rail-block'){
      part('block-body',0,0,0,[.376,.134,.148],'#f5c552');
      part('soft',-.088,.092,0,[.153,.093,.141],ivory);
      part('soft',-.088,.145,0,[.176,.029,.15],'#305d9a');
      part('trim',0,-.046,0,[.365,.025,.16],'#a54436');
      part('trim',0,-.073,0,[.321,.033,.129],rubber);
      for(const s of both){
        for(const x of [-.122,-.055])part('trim',x,.093,.072*s,[.046,.053,.01],'#264a66');
        for(const x of [.032,.081,.13])part('trim',x,.009,.074*s,[.026,.043,.01],'#34688a');
        for(const x of [-.122,.122]){
          part('block-wheels',x,-.086,.072*s,[.036,.031,.036],rubber,[PI/2,0,0]);
          part('button',x,-.086,.088*s,[.017,.017,.005],metal);
        }
        for(const x of [.037,.091,.145])part('piping',x,.075,.035*s,[.017,.018,.017],'#db9746');
        part('button',.188,.019,.043*s,[.008,.016,.016],ivory);
      }
    }else if(p.heldItem==='storyway-set'){
      // One folded cardboard carrier supports both the cup and the eggs.
      part('soft',0,-.123,0,[.432,.024,.192],'#d39a59');
      for(const sign of both){
        part('trim',0,-.099,.09*sign,[.432,.045,.012],'#eabe82');
        part('trim',.210*sign,-.099,0,[.012,.045,.18],'#d39a59');
      }
      part('package',.074,.003,0,[.251,.236,.149],'#ffffff');
      for(const x of [.019,.129]){
        part('eggs',x,.04,-.013,[.053,.072,.049],'#bc793f');
        part('button',x-.016,.066,-.057,[.009,.015,.003],'#eeb880');
      }
      part('soft',.074,-.097,0,[.246,.031,.136],'#e0b775');
      part('trim',.074,.121,0,[.245,.013,.14],'#f7dfaa');
      part('package-label',.074,-.025,-.08,[1,1,1],'#ffffff',[0,PI,0]);
      part('can',-.133,.015,0,[1,1,1],'#176b49');
      for(const y of [-.111,.141])part('piping',-.133,y,0,[.064,.009,.064],metal);
      part('band',-.133,.149,0,[.014,.026,.024],rubber,[PI/2,0,0]);
      part('can-label',-.133,.015,-.065,[.816,.957,1],'#ffffff',[0,PI,0]);
    }
  }
  function drawPerson(input,time,index,live){
    p=input;
    const style=avatarStyle(p);
    h=style.height;
    const yaw=Number.isFinite(p.yaw)?-p.yaw:0;
    const key=p.id??index;
    motion=actorMotion(live?histories.get(key):null,p,h,time);
    if(live){motion.stamp=stamp;histories.set(key,motion)}
    else if(p.moving){
      // A still may be taken before the first live frame was drawn.
      motion.walk=1;motion.step=((p.stepTime??time)*1.14%1+1)%1;
    }
    animating=animating||motion.animating;
    const {walk,step,lag,run}=motion;
    const beat=2*PI*step;
    const phase=motion.swing=walk*Math.cos(beat);
    const breath=Math.sin(time*1.83+index*.69);
    lean=-.44*motion.bow-(style.stoop||0)-walk*(.016+.133*run)+.006*breath;
    sink=-.38*motion.sit;
    shift=(.023-.011*run)*walk*Math.sin(beat)+.006*(1-walk)*Math.sin(time+index);
    // Walking vaults over a planted foot. Running compresses at mid-stance
    // and rises through flight before the opposite foot catches the body.
    const vault=-.006-.016*Math.cos(beat*2);
    const rebound=-.016-.042*Math.cos(beat*2-1.88);
    bob=walk*(vault+(rebound-vault)*run)+.005*(1-walk)*breath;
    handX=.34+.55*shift;handY=.945+.24*bob;handZ=.22+walk*.071;
    bagX=.442-.44*lag+.012*walk*Math.sin(beat-.85);
    bagZ=.418+.206*walk+.012*phase-.055*Math.abs(lag);
    const accent=style.staff?brass:style.accent||style.bag;
    baseY=(p.y||0)+(p.jump||0);
    yawQ.setFromAxisAngle(Y,yaw);
    leanQ.setFromEuler(euler.set(lean,-phase*(.061+.07*run)-motion.look*.12,
      -.035*motion.wave+(.021-.008*run)*walk*Math.sin(beat+.36)+breath*.006));
    upperQ.multiplyQuaternions(yawQ,leanQ);
    torso(style,accent);portrait(style,accent,time,index);
    limbs(style,accent,phase,time);travelBag(style,accent);gift();
    baseY=p.y||0;
    put('shadow',[0,.018,0],[.869,.547,1],'#ffffff',[-PI/2,0,0],false);
    if(style.luggage&&p.pose!=='sit')put('shadow',[bagX,.019,bagZ],[.563,.431,1],'#ffffff',[-PI/2,0,0],false);
  }
  return {
    get animating(){return animating},
    update(actors,time=0,view){
      if(disposed)return;
      for(const mesh of parts.values())mesh.count=0;
      stamp++;animating=false;
      let count=0;
      for(const actor of actors){
        if(!Number.isFinite(actor.x)||!Number.isFinite(actor.z))continue;
        detail=visibleDetail(actor,view);
        drawPerson(actor,time,count++,!!view||actor.opening);
        if(count===AVATAR_CAPACITY)break;
      }
      if(view||actors.some(p=>p.opening))for(const [id,m] of histories)if(m.stamp!==stamp)histories.delete(id);
      for(const [id,record] of levels)if(record.stamp!==stamp)levels.delete(id);
      for(const mesh of parts.values())if(mesh.count){
        for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
          attr.clearUpdateRanges();attr.addUpdateRange(0,mesh.count*attr.itemSize);attr.needsUpdate=true;
        }
      }
    },
    height(person){
      const style=avatarStyle(person);
      return style.height*(style.staff||style.hat==='cap'?2.01:style.hat==='beanie'?2.06:1.96);
    },
    async setProductTexture(url,canUrl){
      const version=++textureVersion;
      const results=await Promise.allSettled([url,canUrl].map(value=>value?new T.TextureLoader().loadAsync(value):Promise.resolve(null)));
      let failure=null;
      for(let i=0;i<results.length;i++){
        const result=results[i];if(result.status==='rejected'){failure=result.reason;continue;}
        const texture=result.value;if(!texture)continue;
        if(disposed||version!==textureVersion){texture.dispose();continue;}
        texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=2;
        const mesh=i===0?packageLabel:canLabel,old=mesh.material.map;
        if(old){textures.delete(old);old.dispose();}
        mesh.material.map=texture;mesh.material.color.set('#ffffff');mesh.material.needsUpdate=true;textures.add(texture);
      }
      if(!disposed&&version===textureVersion)onChange();
      if(failure)throw failure;
    },
    dispose(){
      if(disposed)return;disposed=true;textureVersion++;
      for(const mesh of parts.values()){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();}
      for(const texture of textures)texture.dispose();textures.clear();parts.clear();levels.clear();histories.clear();
    }
  };
}
