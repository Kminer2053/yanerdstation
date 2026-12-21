import * as T from 'three';
import {avatarStyle} from './commons-avatar-styles.js';

export const AVATAR_CAPACITY=32;
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const PI=Math.PI, Y=V(0,1,0), X=V(1,0,0);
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

// Smooth cross-sections: y, half width, half depth, optional centre in z.
// All dimensions in a traveller's local coordinates. The front faces -Z.
function profile(rows,sides=16,power=1){
  const pos=[],idx=[];
  const bend=t=>Math.sign(t)*Math.pow(Math.abs(t),power);
  for(const [i,[y,x,z,centre=0]] of rows.entries())for(let j=0;j<sides;j++){
    const a=j*2*PI/sides;
    pos.push(x*bend(Math.sin(a)),y,centre+z*bend(Math.cos(a)));
    if(i){
      const k=(i-1)*sides+j,l=(i-1)*sides+(j+1)%sides;
      idx.push(k,l,k+sides,l,l+sides,k+sides);
    }
  }
  const top=(rows.length-1)*sides;
  for(let j=1;j<sides-1;j++)idx.push(0,j+1,j,top,top+j,top+j+1);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setIndex(idx);geometry.computeVertexNormals();
  return geometry;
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
  const yawQ=new T.Quaternion(),leanQ=new T.Quaternion(),upperQ=new T.Quaternion(),jointQ=new T.Quaternion();
  const material=(roughness=.78,metalness=0)=>new T.MeshStandardMaterial({roughness,metalness});
  const sphere=(n=10,h=7)=>new T.SphereGeometry(1,n,h);
  const tile=()=>new T.BoxGeometry(1,1,1);
  const pill=()=>new T.CapsuleGeometry(1,1,3,9);
  const add=(name,g,max=1,m=material())=>{
    const mesh=new T.InstancedMesh(g,m,AVATAR_CAPACITY*max);
    mesh.name='avatar:'+name;mesh.count=0;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;scene.add(mesh);parts.set(name,mesh);return mesh;
  };
  add('coat',profile([[-.31,.199,.143],[-.30,.237,.169],[-.25,.237,.170],[-.07,.214,.155],
    [.10,.224,.167],[.225,.247,.164],[.271,.23,.147],[.308,.15,.118],[.32,.1,.087]],16,.79));
  add('hips',profile([[-.5,.434,.391],[-.411,.498,.477],[.184,.49,.5],[.5,.411,.419]],16,.7));
  add('skirt',profile([[-.19,.284,.209],[-.173,.288,.218],[.074,.211,.158],[.19,.181,.132]]));
  add('head',profile([[-.22,.034,.04,-.026],[-.206,.087,.096,-.025],[-.157,.146,.143,-.019],
    [-.086,.184,.170,-.011],[.010,.197,.186],[.105,.184,.176],[.171,.146,.145],[.218,.07,.069]],20,.94));
  add('hair',new T.SphereGeometry(1,22,11,0,2*PI,0,PI*.386));
  add('hair-volume',sphere(14,10),16);
  add('face',sphere(),18);
  add('eyes',sphere(),4,new T.MeshBasicMaterial());
  add('smile',new T.TorusGeometry(.036,.006,5,14,PI),1,new T.MeshBasicMaterial());
  add('glasses',new T.TorusGeometry(.058,.006,5,20),2,material(.37,.30));
  add('arms',pill(),4);add('legs',pill(),4);add('shoes',profile([[-.50,.448,.477],[-.36,.505,.50],[.025,.493,.471],
    [.247,.412,.406,.053],[.482,.363,.294,.152]],16,.69),2);add('hands',sphere(),4);
  add('trim',tile(),52);add('piping',new T.CylinderGeometry(1,1,1,10),24);
  add('stitch',tile(),8,material(.48,.19));add('soft',softCase(),44);
  add('button',sphere(8,5),24,material(.46,.28));
  add('band',new T.TorusGeometry(1,.12,6,24),10);
  add('backpack',softCase());add('bag',softCase());
  add('case',softCase(),1,material(.45,.13));
  add('case-wheels',new T.CylinderGeometry(1,1,1,12),4,material(.69));
  add('cap',profile([[-.05,.208,.205],[-.026,.218,.214],[.040,.205,.196],[.095,.141,.132],[.12,.072,.068]],20));
  add('badge',sphere(),2,material(.34,.62));
  const shadowMap=contactTexture();textures.add(shadowMap);
  add('shadow',new T.PlaneGeometry(1,1),2,new T.MeshBasicMaterial({map:shadowMap,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide}));
  add('block-body',softCase(),1,material(.36));add('block-wheels',new T.CylinderGeometry(1,1,1,12),4);
  add('can',new T.CylinderGeometry(.064,.064,.25,20),1,material(.39,.26));
  const labelMaterial=()=>new T.MeshBasicMaterial({color:'#ffffff',side:T.DoubleSide});
  const canLabel=add('can-label',new T.PlaneGeometry(.12,.18),1,labelMaterial());
  add('eggs',sphere(12,9),2);add('package',softCase(),1,new T.MeshStandardMaterial({color:'#d9eee7',transparent:true,opacity:.24,roughness:.18,depthWrite:false}));
  const packageLabel=add('package-label',new T.PlaneGeometry(.19,.18),1,labelMaterial());
  let disposed=false,textureVersion=0;
  let p,h,sink,lean,bob,baseY,rightHand;
  const tone=(base,value)=>shade.set(base).multiplyScalar(value).getHex();
  function put(name,xyz,scale,tint,rotation=straight,upper=true){
    const mesh=parts.get(name),i=mesh.count++;
    if(i>=mesh.instanceMatrix.count)throw Error('아바타 인스턴스 범위를 벗어났습니다. '+name);
    const [x,y,z]=xyz;
    if(upper)pos.set(x,y-.88,z).applyQuaternion(leanQ).addScaledVector(Y,.88+sink+bob);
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
    jointQ.setFromUnitVectors(Y,direction.normalize());
    const span=name==='arms'||name==='legs'?(length+r*1.7)/3:length;
    put(name,[(a[0]+b[0])*.5,(a[1]+b[1])*.5,(a[2]+b[2])*.5],[r,span,r],tint,jointQ,upper);
  }
  function torso(style,accent){
    const {width:w,coat,shirt,trousers,skin}=style;
    const dark=tone(coat,.59),light=tone(coat,1.24);
    put('hips',[0,.817+sink+bob,0],[.397*w,.179,.288],trousers,straight,false);
    if(style.skirt){
      const seat=p.pose==='sit';
      put('skirt',[0,.693+sink+bob,seat?-.119:0],[w,seat?.78:1,seat?1.33:1],trousers,seat?[.34,0,0]:straight,false);
      if(!seat)put('band',[0,.526+bob,0],[.279*w,.219,.046],tone(trousers,.68),[PI/2,0,0],false);
    }
    put('coat',[0,1.116,0],[w,1,.99],coat);
    put('face',[0,1.462,0],[.084,.13,.084],skin);
    put('soft',[0,1.312,-.159],[.149*w,.231,.022],shirt);
    // Turned lapels, slanted pockets, shoulder seams and rear yoke.
    for(const s of both){
      put('soft',[s*.086*w,1.309,-.161],[.066*w,.268,.035],light,[0,-s*.2,-s*.41]);
      put('trim',[s*.064*w,1.386,-.176],[.074,.113,.017],shirt,[0,0,-s*.44]);
      put('trim',[s*.072*w,1.322,-.186],[.012,.232,.009],accent,[0,0,-s*.43]);
      put('soft',[s*.134*w,.982,-.145],[.105,.095,.03],dark,[0,-s*.32,s*.097]);
      put('trim',[s*.132*w,1.025,-.163],[.115,.024,.02],light,[0,-s*.32,s*.097]);
      put('button',[s*.136*w,1.021,-.176],[.009,.009,.005],brass);
      put('trim',[s*.088*w,1.251,.164],[.177*w,.013,.013],dark,[0,s*.244,-s*.116]);
      put('trim',[s*.088*w,1.242,.164],[.17*w,.005,.015],light,[0,s*.244,-s*.116]);
      for(const z of both)put('trim',[s*.094*w,.869,z*.157],[.186*w,.012,.014],dark,[0,s*z*.185,0]);
    }
    put('soft',[0,1.401,.068],[.279*w,.072,.165],dark,[.105,0,0]);
    put('trim',[0,1.1,.166],[.009,.493,.011],dark);
    put('trim',[0,1.032,-.164],[.015,.364,.015],dark);
    for(let j=0;j<4;j++)put('button',[.012,1.178-j*.093,-.18],[.013,.013,.009],style.staff?brass:accent);
    put('soft',[-.144*w,1.269,.162],[.062,.026,.013],accent,[0,-.35,.124]);
    if(style.scarf){
      put('band',[0,1.457,.013],[.184,.184,.46],accent,[PI/2,.13,0]);
      put('band',[0,1.416,-.003],[.192,.175,.30],tone(accent,.73),[PI/2,-.114,0]);
      put('soft',[-.092,1.259,-.195],[.096,.337,.051],accent,[-.03,0,-.23]);
      for(const y of [1.116,1.136])put('trim',[-.125,y,-.218],[.09,.009,.01],shirt,[0,0,-.23]);
    }
    if(style.staff){
      put('soft',[0,1.294,-.191],[.039,.221,.012],'#487da2');
      put('badge',[.132,1.298,-.165],[.038,.02,.011],brass,[0,-.3,0]);
    }
  }
  function portrait(style,accent,time,index){
    const {head:k,skin,hair,hairStyle:cut}=style;
    const dark=tone(hair,.65),shine=tone(hair,1.32);
    const hat=style.staff?'cap':style.hat;
    const blink=1-.95*Math.max(0,1-Math.abs((time+.29*index)%4.66-3.9)/.079);
    const freckle=shade.set(skin).lerp(color.set('#cf685d'),.46).getHex();
    const part=(name,x,y,z,a,b,c,tint,rotation=straight)=>put(name,[x*k,1.66+y*k,z*k],[a*k,b*k,c*k],tint,rotation);
    part('head',0,0,0,1,1,1,skin);
    for(const s of both){
      part('face',s*.19,-.015,0,.036,.052,.034,skin);
      part('face',s*.201,-.014,-.021,.02,.034,.018,freckle);
      part('face',s*.072,.023,-.174,.042,.046*blink,.018,ivory,[0,-s*.27,0]);
      part('eyes',s*.071,.022,-.189,.027,.036*blink,.013,'#342927');
      part('eyes',s*.071-.008,.038*blink,-.201,.009,.01*blink,.005,'#fffdf4');
      part('face',s*.071,.092,-.163,.041,.009,.009,dark,[0,-s*.29,s*.1]);
      part('face',s*.109,-.049,-.163,.032,.013,.009,freckle,[0,-s*.35,0]);
      if(style.glasses){
        part('glasses',s*.071,.024,-.213,.99,.886,1,'#423d38');
        part('trim',s*.155,.026,-.105,.012,.011,.227,'#56463e',[0,s*.244,0]);
      }
    }
    part('face',0,-.023,-.185,.024,.031,.031,tone(skin,.95));
    part('smile',0,-.096,-.185,1,.57,1,'#803d39',[0,0,PI]);
    if(style.glasses)part('trim',0,.031,-.213,.034,.009,.011,'#56463e');
    if(style.moustache)for(const s of both)part('hair-volume',s*.032,-.071,-.184,.045,.018,.018,hair,[0,0,-s*.17]);
    if(cut!=='balding'){
      part('hair',0,.022,.009,.211,.224,.205,hair);
      part('hair-volume',0,.028,.089,.199,.19,.126,hair);
      // Locks follow the nape; the same hair colour is shaded per tuft.
      if(cut==='crop'||cut==='swept')for(const s of both){
        part('hair-volume',s*.091,.023,.114,.089,.143,.086,dark,[.09,0,s*.198]);
      }
      for(const s of both)part('hair-volume',s*.17,.074,-.046,.044,.094,.088,hair,[.1,0,s*.12]);
      for(let j=0;j<3;j++){
        const swept=cut==='swept'||cut==='bob';
        const twist=swept?.35:.14;
        part('hair-volume',-.065+j*.063,.161+j*.006,-.109,.105-j*.011,.044,.074,j===1?shine:hair,[0,0,twist]);
      }
    }else{
      part('hair-volume',0,.024,.143,.174,.122,.066,hair);
      for(const s of both)part('hair-volume',s*.174,.056,.014,.045,.102,.109,hair,[0,0,s*.123]);
    }
    if(cut==='bob'){
      part('hair-volume',0,-.03,.104,.214,.205,.14,hair);
      for(const s of both)part('hair-volume',s*.178,-.028,.018,.052,.183,.116,hair,[.132,0,s*.1]);
    }else if(cut==='bun'){
      part('hair-volume',0,.155,.208,.105,.109,.099,hair);
      part('band',0,.129,.172,.096,.096,.088,accent);
    }else if(cut==='pigtails'){
      for(const s of both){
        part('hair-volume',s*.226,-.052,.088,.068,.133,.096,hair,[.09,0,s*.29]);
        part('soft',s*.215,.04,.056,.103,.037,.057,accent,[0,0,s*.37]);
      }
    }
    if(hat==='cap'){
      const fabric=style.staff?'#233a59':accent;
      part('cap',0,.203,0,1.035,1,1.06,fabric);
      part('soft',0,.161,-.192,.368,.028,.232,tone(fabric,.72),[-.114,0,0]);
      part('band',0,.174,0,.208,.213,.14,style.staff?brass:tone(fabric,.64),[PI/2,0,0]);
      part('button',0,.324,0,.022,.012,.022,fabric);
      part(style.staff?'badge':'button',0,.218,-.214,.031,.027,.009,style.staff?brass:ivory);
    }else if(hat==='beanie'){
      part('hair-volume',0,.138,0,.236,.202,.224,accent);
      part('band',0,.122,0,.215,.21,.31,tone(accent,.76),[PI/2,0,0]);
      for(const y of [.11,.148])part('band',0,y,0,.216,.209,.076,accent,[PI/2,0,0]);
      part('hair-volume',0,.339,0,.055,.055,.055,tone(accent,1.11));
    }
  }
  function limbs(style,accent,phase,time){
    const {width:w,shoes,trousers,coat}=style;
    for(const s of both){
      const a=phase*s,sitting=p.pose==='sit';
      const hip=[s*.107,.768+sink+bob,0];
      const knee=sitting?[s*.113,.403,-.33]:[s*.107,.43+.34*(1-Math.cos(a)),-.34*Math.sin(a)];
      const ankle=sitting?[s*.113,.102,-.34]:[s*.106,.101+Math.max(0,-a)*.2,-.55*Math.sin(a)];
      rod('legs',hip,knee,.091,trousers,false);rod('legs',knee,ankle,.078,trousers,false);
      const [x,y,z]=ankle;
      put('shoes',[x,y-.026,z-.055],[.164,.122,.285],shoes,straight,false);
      put('soft',[x,y-.079,z-.059],[.164,.042,.282],tone(shoes,.54),straight,false);
      put('trim',[x,y-.051,z-.057],[.166,.014,.267],ivory,straight,false);
      for(const t of [-1,1])put('trim',[x,y+.01-t*.009,z-.105-t*.019],[.097,.008,.01],ivory,[-.39,t*.17,0],false);
      put('soft',[x,y+.001,z+.077],[.077,.057,.012],accent,straight,false);
      const shoulder=[s*.232*w,1.344,0];
      let elbow=[s*.273*w,1.146,-Math.sin(a)*.163],hand=[s*.301*w,.916,-Math.sin(a)*.301];
      if(p.pose==='cheer'){elbow=[s*.32,1.68,-.02];hand=[s*.31,1.99,-.05];}
      else if(p.pose==='wave'&&s>0){elbow=[s*.373,1.61,-.03];hand=[.39+Math.sin(time*8)*.035,1.87,Math.sin(time*9)*.065];}
      else if(p.pose==='bow'){elbow=[s*.24,1.16,-.16];hand=[s*.075,1.04,-.29];}
      else if(sitting){elbow=[s*.28,1.13,-.14];hand=[s*.18,.92,-.34];}
      if(s<0&&p.heldItem){elbow=[-.29,1.16,-.12];hand=[-.32,1.05,-.31];}
      if(s>0&&style.luggage&&!['sit','cheer','wave','bow'].includes(p.pose)){
        elbow=[.29,1.13,.126];hand=[.34,.944-bob,.29];
      }
      if(s>0)rightHand=hand;
      const at=t=>hand.map((v,i)=>v+(elbow[i]-v)*t);
      rod('arms',shoulder,elbow,.08,coat);rod('arms',elbow,at(.19),.067,coat);
      rod('piping',at(.17),at(.34),.069,tone(coat,.7));
      rod('piping',at(.13),at(.21),.063,style.staff?brass:accent);
      put('hands',hand,[.067,.079,.062],style.skin);
      put('hands',[hand[0]-s*.048,hand[1]+.015,hand[2]-.026],[.028,.046,.028],style.skin,[0,0,s*.33]);
    }
  }
  function travelBag(style,accent,time){
    const {bag,width:w}=style;
    const shadow=tone(bag,.51),light=tone(bag,1.34);
    if(style.backpack){
      put('backpack',[0,1.168,.202],[.377,.465,.198],bag);
      put('soft',[0,1.15,.3],[.336,.363,.049],shadow);
      put('soft',[0,1.16,.308],[.324,.355,.053],bag);
      put('soft',[0,1.059,.35],[.289,.151,.06],light);
      put('trim',[0,1.096,.381],[.239,.013,.007],shadow);
      put('stitch',[.082,1.082,.393],[.018,.039,.012],brass,[0,0,.17]);
      put('soft',[0,1.247,.338],[.086,.056,.012],accent,[0,0,PI/4]);
      for(const s of both){
        put('trim',[s*.014,1.247,.346],[.007,.03,.007],shadow);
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
      put('soft',[x,y+.056,hz+.004],[.195,.081,.281],light);
      put('band',[x-.028,y+.13,hz],[.088,.079,.1],shadow,[0,PI/2,0]);
      put('stitch',[x,y+.033,hz-.141],[.037,.052,.012],brass);
      put('trim',[x,y+.004,hz+.143],[.142,.013,.009],accent);
    }
    if(!style.luggage||p.pose==='sit')return;
    const tilt=-.135+(p.moving?Math.sin(time*8)*.013:0),c=Math.cos(tilt),s=Math.sin(tilt);
    const loc=(x,y,z)=>[.43+x,.292+y*c-z*s,.62+y*s+z*c];
    const item=(name,x,y,z,scale,finish)=>put(name,loc(x,y,z),scale,finish,[tilt,0,0],false);
    item('case',0,0,0,[.335,.432,.241],bag);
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
      const a=loc(side*.069,.207,-.042),b=[.34+side*.069,.947,.29];
      rod('piping',a,b,.009,metal,false);
      rod('piping',a,a.map((v,k)=>v+.23*(b[k]-v)),.016,rubber,false);
      for(const z of [-.06,.065]){
        const wheel=loc(side*.122,-.23,z);
        const level=.041+(z<0?.015:0);
        put('case-wheels',[wheel[0],level,wheel[2]],[.036,.034,.036],rubber,[0,0,PI/2],false);
        put('button',[wheel[0]+side*.018,level,wheel[2]],[.006,.018,.018],metal,straight,false);
      }
    }
    put('soft',[.34,.947,.29],[.187,.039,.041],rubber,straight,false);
    item('soft',0,.224,.046,[.151,.022,.043],shadow);
    item('soft',.162,.023,0,[.023,.131,.048],shadow);
    item('trim',-.103,-.062,.13,[.047,.112,.012],ivory);
    item('trim',-.103,-.027,.14,[.05,.039,.009],accent);
    for(let i=0;i<5;i++)item('trim',-.119+i*.008,-.076,.14,[.004,.036,.006],rubber);
  }
  function gift(){
    if(!p.heldItem)return;
    const part=(name,x,y,z,size,shade,rot=straight)=>put(name,[x-.33,y+1.083,z-.393],size,shade,rot);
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
  function drawPerson(input,time,index){
    p=input;
    const style=avatarStyle(p);
    h=style.height;
    const yaw=Number.isFinite(p.yaw)?-p.yaw:0;
    lean=p.pose==='bow'?-.44:-(style.stoop||0);
    sink=p.pose==='sit'?-.38:0;
    const stepTime=p.stepTime??time;
    bob=p.moving?Math.cos(stepTime*16+index)*.016:Math.sin(time*1.8+index)*.004;
    const phase=p.moving?Math.sin(stepTime*8+index*.7)*.55:0;
    const accent=style.staff?brass:style.accent||style.bag;
    baseY=(p.y||0)+(p.jump||0);
    yawQ.setFromAxisAngle(Y,yaw);leanQ.setFromAxisAngle(X,lean);
    upperQ.multiplyQuaternions(yawQ,leanQ);
    torso(style,accent);portrait(style,accent,time,index);
    limbs(style,accent,phase,time);travelBag(style,accent,stepTime);gift();
    baseY=p.y||0;
    put('shadow',[0,.018,0],[.869,.547,1],'#ffffff',[-PI/2,0,0],false);
    if(style.luggage&&p.pose!=='sit')put('shadow',[.43,.019,.62],[.563,.431,1],'#ffffff',[-PI/2,0,0],false);
  }
  return {
    update(actors,time=0){
      if(disposed)return;
      for(const mesh of parts.values())mesh.count=0;
      let count=0;
      for(const actor of actors){
        if(!Number.isFinite(actor.x)||!Number.isFinite(actor.z))continue;
        drawPerson(actor,time,count++);
        if(count===AVATAR_CAPACITY)break;
      }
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
      for(const texture of textures)texture.dispose();textures.clear();parts.clear();
    }
  };
}
