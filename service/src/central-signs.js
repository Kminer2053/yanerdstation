import * as T from 'three';

// Only static identities and travel art. No simulated departure times, fares or wayfinding.
function artwork() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 768;
  const c = canvas.getContext('2d', {alpha:false});
  const box = (x,y,w,h,color) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
  const gradient = (x,y,w,h,colors) => {
    const g=c.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  };
  const text = (s,x,y,size,weight=700,color='#fff',align='center') => {
    c.fillStyle=color;
    c.textAlign=align;
    c.textBaseline='middle';
    c.font=weight+' '+size+'px "Helvetica Neue", Arial, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
    c.fillText(s,x,y);
  };
  const disc = (x,y,r,color) => { c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill(); };
  const shape = (color,fn) => { c.fillStyle=color; c.beginPath(); fn(); c.closePath(); c.fill(); };
  const panel = (x,y,w,h,fill) => {
    box(x,y,w,h,fill);
    box(x,y,w,2,'#ffffff30');
    box(x,y+h-3,w,3,'#00000060');
  };

  // Seoul skyline and express train, drawn once at startup, not a video texture.
  box(0,0,2048,768,'#0c131b');
  c.save();
  c.beginPath(); c.rect(0,0,2048,190); c.clip();
  box(0,0,2048,190,gradient(0,0,0,190,['#195080','#366694','#fb9982','#ffca80']));
  disc(388,92,56,'#ffe4a6');
  for(let i=0;i<3;i++){
    shape(['#8b7793','#545b85','#223c64'][i],()=>{
      c.moveTo(0,190);
      for(let x=0;x<2060;x+=10)
        c.lineTo(x,95+i*24+14*Math.sin(x*.022+i*2)+9*Math.cos(x*.011+i*.3)+4*Math.cos(x*.064+i));
      c.lineTo(2060,190);
    });
  }
  // Namsan and a river crossing at twilight.
  box(237,25,3,48,'#ffe2bd');
  box(234,48,9,64,'#152e57');
  box(229,38,19,24,'#192d4b');
  box(226,38,25,6,'#101f3e');
  box(226,47,25,4,'#ffce8f');
  box(228,54,21,3,'#f89a70');
  disc(238,23,2.6,'#ffd89b');
  for(let i=0;i<82;i++){
    const x=i*9, h=9+32*(.5+.5*Math.sin(i*1.31))*(1+.6*Math.sin(i*.41));
    box(x,151-h,10,h+2,i%3?'#182e52':'#293656');
    for(let y=155-h;y<148;y+=6) if(Math.sin(i*14+y)>-.28) box(x+3,y,3,2,'#ffcf8b');
  }
  box(0,151,2048,40,gradient(0,151,0,40,['#4e7198','#132d57']));
  for(let i=0;i<108;i++) box((i*61)%720,152+(i*27)%38,3+i%12,1,'#ffb77d96');
  box(0,159,720,4,'#ffc37c');
  for(let x=0;x<690;x+=62) box(x,163,6,27,'#193152');
  box(0,0,2048,190,gradient(400,0,1220,0,['#0e284600','#112646','#0b203f','#102643','#11274800']));
  text('S E O U L     S T A T I O N',1006,50,24,600,'#ffc78c');
  text('서울역에서 시작하는 여행',1006,115,69,800,'#fff7e9');

  // Swept nose and window band of a train travelling across the artwork.
  box(1440,163,620,5,'#efad73');
  box(1494,174,580,2,'#ffdfad');
  shape(gradient(0,66,0,95,['#f4f8ff','#b2c7df','#e8eff4','#729ec9']),()=>{
    c.moveTo(1520,149);
    c.bezierCurveTo(1520,120,1588,103,1615,89);
    c.bezierCurveTo(1648,71,1660,69,1718,69);
    c.lineTo(2048,69); c.lineTo(2048,160); c.lineTo(1555,160);
    c.quadraticCurveTo(1520,159,1520,149);
  });
  shape('#1b3a61',()=>{
    c.moveTo(1520,149);c.quadraticCurveTo(1540,144,1557,144);
    c.lineTo(2048,144);c.lineTo(2048,160);c.lineTo(1555,160);c.quadraticCurveTo(1520,159,1520,149);
  });
  shape('#134777',()=>{
    c.moveTo(1535,128);c.quadraticCurveTo(1570,119,1624,89);
    c.lineTo(1693,89);c.quadraticCurveTo(1667,133,1535,128);
  });
  shape('#102338',()=>{
    c.moveTo(1595,101);c.lineTo(1627,85);c.lineTo(1674,85);c.lineTo(1652,101);
  });
  box(1702,88,360,30,'#215388');
  for(let x=1715;x<2048;x+=36)box(x,92,29,19,x%5?'#132d4c':'#f1c08b');
  box(1696,121,352,3,'#3da9e9');
  box(1884,69,6,91,'#374e64');
  box(1525,136,25,4,'#fff6c5');
  c.restore();

  // The two physical facets of the indigo ticket fascia share this continuous sign.
  panel(0,211,2048,224,gradient(0,211,0,224,['#0b1c35','#103d6e','#0b335f','#071d3b']));
  for(const x of [88,1958]){
    box(x-5,260,10,126,'#62e0ef');
    box(x-5,355,10,31,'#f9c151');
  }
  c.shadowColor='#a7eeff90';c.shadowBlur=8;
  text('자동발매기',498,324,122,750);
  text('Tickets',1100,323,127,750);
  c.shadowBlur=0;
  box(831,258,2,131,'#ffffff50');
  box(1400,258,2,131,'#ffffff50');
  text('自動售票機',1665,287,55,600,'#e5f4ff');
  text('自動券売機',1665,360,55,600,'#e5f4ff');

  // Lower counter fascia, two machine markers and the hanging station plate.
  panel(0,452,2048,56,'#072751');
  text('자동발매기    Ticket Machines',506,481,39);
  text('표 사는 곳    Tickets',1428,481,41);
  box(1018,457,3,44,'#82b5d8');
  panel(8,526,490,104,'#103563');
  text('승차권 자동발매기',253,563,42);
  text('TICKET MACHINES',253,606,25,600,'#b6d9f2');
  panel(516,526,916,104,'#082b46');
  text('서울역',766,582,66);
  box(924,546,2,64,'#81b7da');
  text('Seoul Station',1166,581,51,600);

  // Panel relief and illuminated slot of the existing vending machine.
  c.save(); c.translate(1620,522); c.scale(.8,.8);
  box(0,0,116,296,gradient(0,0,116,0,['#596472','#d2d9dc','#9ca9b6','#c4ccd1','#556370']));
  panel(5,4,106,30,'#16436a'); text('승차권',58,20,16);
  panel(9,42,98,89,'#253347'); panel(15,50,86,70,'#d9edf9');
  box(15,50,86,20,'#295da4'); text('Tickets',58,61,13);
  for(let i=0;i<4;i++)box(19+(i%2)*40,76+Math.floor(i/2)*21,37,17,['#1772ae','#487faf','#528aba','#25a494'][i]);
  panel(5,135,106,12,'#485664'); panel(11,157,43,16,'#243045');
  box(15,159,32,3,'#49f0c1'); panel(66,156,35,31,'#1e3850');
  box(69,159,28,7,'#71cee6');
  panel(11,202,95,23,'#35485d'); box(18,208,81,4,'#91e4eb');
  panel(3,276,110,19,'#434d52');
  c.restore();
  // Reuse the landscape on the small existing two-sided screen under the bridge.
  c.drawImage(canvas,83,0,378,190,1740,530,296,148);
  box(1740,530,296,148,gradient(1800,530,230,0,['#12264400','#122644cc','#122644']));
  text('서울',1950,594,48,800);
  text('S E O U L',1950,634,17,600,'#ffda98');
  // Dedicated solid atlas swatches keep the lit trim in the same draw call.
  ['#121922','#414d59','#fff2cf','#bba881','#292f37','#b5c1c4'].forEach((s,i)=>box(44+i*104,661,88,87,s));
  return canvas;
}

export function createSigns(scene) {
  const group=new T.Group();
  group.name='central-signs';
  const canvas=artwork(), map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  const positions=[], uv=[], indices=[];
  const solid=i=>[85+i*104,700,1,1];
  const face=(a,b,c,d,[x,y,w,h])=>{
    const start=positions.length/3;
    positions.push(...a,...b,...c,...d);
    indices.push(start,start+1,start+2,start,start+2,start+3);
    for(const [u,v] of [[x,y+h],[x+w,y+h],[x+w,y],[x,y]])uv.push(u/canvas.width,1-v/canvas.height);
  };

  // Left / right are from the concourse looking at the sign. Positive depth
  // projects toward that viewer. Each sign follows its source facade in metres.
  function plate([x,z],[endX,endZ],base,top,art,depth=.045,trim=0) {
    const w=Math.hypot(endX-x,endZ-z), dx=(endX-x)/w, dz=(endZ-z)/w;
    const p=(s,h,d)=>[x+dx*s-dz*d,h,z+dz*s+dx*d];
    const quad=(s0,s1,h0,h1,d,style)=>face(p(s0,h0,d),p(s1,h0,d),p(s1,h1,d),p(s0,h1,d),style);
    quad(trim,w-trim,base+trim,top-trim,depth,art);
    if(!trim)return;
    const dark=solid(0);
    quad(0,w,base,base+trim,depth,dark);
    quad(0,w,top-trim,top,depth,dark);
    quad(0,trim,base+trim,top-trim,depth,dark);
    quad(w-trim,w,base+trim,top-trim,depth,dark);
    face(p(0,base,-.015),p(w,base,-.015),p(w,base,depth),p(0,base,depth),solid(4));
    face(p(0,top,depth),p(w,top,depth),p(w,top,-.015),p(0,top,-.015),solid(1));
    for(const s of [0,w])face(p(s,base,-.015),p(s,top,-.015),p(s,top,depth),p(s,base,depth),dark);
    quad(.03,w-.03,top-.018,top-.004,depth+.001,solid(1));
    // Slim underlighting, set into the metal underside.
    for(let k=.24;k<w-.5;k+=1.62){
      const e=Math.min(k+1.4,w-.1);
      face(p(k,base-.003,.008),p(e,base-.003,.008),p(e,base-.003,depth*.86),p(k,base-.003,depth*.86),solid(2));
    }
  }

  plate([1.741,32.999],[1.785,14.415],3.708,5.56,[3,1,2042,187],.11,.094);
  plate([.497,19.425],[.249,14.624],2.83,3.335,[518,528,912,100],.045,.014);
  plate([.019,14.636],[.266,19.436],2.83,3.335,[518,528,912,100],.045,.014);
  plate([2.165,22.621],[2.044,21.198],.964,1.704,[1742,532,292,144],.023,.025);
  plate([1.519,20.732],[.096,20.853],.964,1.704,[1742,532,292,144],.023,.025);

  plate([40.183,23.497],[30.129,26.688],3.507,5.307,[2,213,1363,220],.087,.036);
  plate([30.129,26.688],[25.036,27.961],3.507,5.307,[1365,213,681,220],.087,.036);
  for(const [a,b] of [[[37.092,25.678],[34.261,26.537]],[[31.27,27.433],[28.439,28.291]]])
    plate(a,b,2.324,2.943,[10,528,486,100],.043,.017);
  plate([59.671,15.537],[51.259,19.442],2.56,3.012,[2,453,1005,54],.057,.01);
  plate([51.259,19.442],[44.614,22.227],2.54,3.008,[1007,453,793,54],.057,.01);
  plate([44.614,22.227],[42.431,22.993],2.524,2.979,[1800,453,246,54],.057,.01);

  const machines=[
    [40.095,24.887],[39.312,25.136],[38.503,25.394],[37.72,25.643],[36.938,25.891],[36.156,26.14],
    [30.473,27.805],[29.691,28.053],[28.881,28.311],[28.099,28.56],[27.317,28.809],[26.534,29.058],
    [57.478,16.032],[56.214,16.651],[54.952,17.273],[53.69,17.893],[52.437,18.51]
  ];
  for(const [x,z] of machines) {
    const end=x>50?[x-.628,z+.309]:[x-.669,z+.205];
    plate([x,z],end,.008,1.796,[1621,523,91,235],.015);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material=new T.MeshBasicMaterial({map,toneMapped:false,side:T.DoubleSide});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='central-signs';
  group.add(mesh);
  scene.add(group);
  return {group,dispose(){group.removeFromParent();geometry.dispose();material.dispose();map.dispose();}};
}
