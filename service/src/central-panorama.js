import * as T from 'three';

// A single continuous poster. The virtual drawing plane matches the 99 m × 3.476 m fascia.
export function createPanorama() {
  const canvas=document.createElement('canvas'), W=4096, H=144;
  canvas.width=W; canvas.height=192;
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(1,canvas.height/H);
  let seed=196403;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const tau=Math.PI*2, ink='#0d2045', cream='#fff1bd', coral='#ff8664', cyan='#6deded';
  function gradient(x,y,x1,y1,...colors){
    const g=c.createLinearGradient(x,y,x1,y1);
    colors.forEach((v,k)=>g.addColorStop(k/(colors.length-1),v));
    return g;
  }
  function rect(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h)}
  function oval(color,x,y,w,h=w){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,tau);c.fill();
  }
  function path(points,color,width=0){
    c.beginPath(); c.moveTo(...points[0]);
    for(let i=1;i<points.length;i++) c.lineTo(...points[i]);
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.closePath();c.fillStyle=color;c.fill()}
  }
  function glow(x,y,w,h,color){
    c.save();c.translate(x,y);c.scale(w,h);
    const g=c.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00');
    rect(g,-1,-1,2,2);c.restore();
  }
  const sky=gradient(0,0,0,102,'#54278d','#b7469b','#fe766d','#ffb45e','#ffe39a');
  rect(sky,0,0,W,H);
  for(const x of [480,1400,2350,3430])glow(x,0,435,99,'#273879d0');
  for(const x of [670,1780,2840,3730])glow(x,67,374,107,'#ff9847cb');
  for(let i=0;i<300;i++){
    const x=10+rand()*(W-20),y=rand()*47;
    oval('#fffbd4b0',x,y,rand()*.72+.2);
  }
  for(let i=0;i<115;i++){
    const x=132+rand()*(W-264),y=rand()*66,w=rand()*86+12;
    const col=y<32?'#ed82a953':'#ffce8a8f';
    path([[x-w,y],[x-w*.45,y-2],[x,y-3-rand()*5],[x+w*.17,y-3],[x+w*.34,y-4],[x+w*.54,y-1],[x+w,y]],col);
    rect('#ffd79580',x-w*.4,y+1,w*.59,.7);
  }
  glow(2820,62,170,104,'#ffb15a');
  oval('#fff6af',2820,64,48);
  for(const y of [59,71,74,83,90])rect('#ffb05c8a',2760,y,120,(y-40)*.048);
  // A periodic harmonic profile prevents a jump when the panorama wraps.
  for(let k=0;k<4;k++){
    const pts=[[0,H]];
    for(let x=0;x<=W;x+=4){
      const t=tau*x/W;
      const y=66+k*10+11*Math.cos(t*7+k*2)+7*Math.sin(t*18-k)+3.8*Math.cos(t*57+k)+1.7*Math.sin(t*137);
      pts.push([x,y]);
    }
    pts.push([W,H]);
    path(pts,['#d95d78','#9c4787','#54458a','#24517e'][k]);
  }
  // Sun-facing facets on the ridges.
  for(const [x,top,w] of [[218,25,114],[366,40,145],[1028,19,127],[1134,47,84],[1648,34,94],[2392,43,103],[3600,18,133],[3719,56,95]]){
    const ridge=[[x-w,102],[x-w*.52,top+29],[x-28,top+21],[x-19,top+8],[x,top],[x+16,top+21],[x+40,top+24],[x+w,102]];
    path(ridge,gradient(0,top,0,102,'#4b3381','#11688b'));
    path([[x,top],[x+16,top+21],[x+40,top+24],[x+w,102],[x+34,top+30],[x+29,top+41],[x+6,top+20],[x+12,top+46]],'#a979b0');
    path([[x-w*.65,92],[x-19,top+8],[x,top],[x-21,top+21]],'#39729c');
  }
  function skyline(left,right,height){
    for(let x=left;x<right;){
      const w=5+rand()*14, h=6+height*Math.pow(rand(),1.5),y=106-h;
      const hue=rand()>.5?'#203665':'#3c477c';
      rect(hue,x,y,w,h);
      rect('#ff9764',x+w-2,y,2,h);
      if(h>23)rect(hue,x+2,y-2,w*.5,3);
      for(let a=x+1;a<x+w-2;a+=3.6)
        for(let j=y+3;j<104;j+=4.5) if(rand()>.55)rect(rand()>.42?'#ffdf80':'#74d4dc',a,j,1.8,1.2);
      x+=w+.75;
    }
  }
  for(const zone of [[116,645,28],[810,1090,38],[1236,1565,58],[1720,2130,54],[2145,2580,31],[2910,3340,41],[3400,3700,25],[3780,3980,57]])skyline(...zone);
  // Yeouido. Rounded gold glass facade with two distinct faces.
  const tower=gradient(1956,0,2008,0,'#ad493b','#f39547','#fff0a3','#ffad42','#d75a39');
  path([[1955,105],[1960,87],[1961,15],[1991,9],[1992,80],[1999,106]],tower);
  path([[1991,9],[2004,15],[2005,82],[2013,105],[1999,106],[1992,80]],'#873661');
  for(let y=18;y<98;y+=3)path([[1961,y],[1991,y-5],[2004,y]],'#7b3a5b88',.8);
  rect(cream,1984,14,2,74);
  // Jung-gu. Namsan's red beacon against the disc.
  path([[2460,108],[2550,91],[2620,93],[2698,73],[2740,70],[2767,62],[2804,67],[2830,78],[2896,85],[2952,105]],'#173561');
  rect(ink,2767,8,2,56);
  path([[2763,67],[2766,29],[2770,29],[2773,67]],ink);
  rect(cream,2769,41,1,21);
  for(let y=9;y<25;y+=4)rect(coral,2767,y,2,2);
  rect(ink,2760,25,16,12);rect(ink,2758,25,20,3);
  rect(cream,2759,29,18,2);rect(coral,2761,34,14,2);
  oval('#fff8a0',2768,7,1.8);glow(2768,7,8,8,'#ffb268');
  // Slow river and the broken, irregular reflection of the sun.
  rect(gradient(0,104,0,144,'#43bece','#257eae','#102857'),0,104,W,40);
  for(const x of [660,1770,2820,3770])glow(x,110,220,49,'#ffa28bda');
  for(let i=0;i<1870;i++){
    const x=rand()*(W-25),y=104+rand()*40;
    rect(i%3?'#09497366':'#a4f9f89c',x,y,2+rand()*21,.35+rand()*.85);
  }
  for(let i=0;i<135;i++){
    const y=rand()*39;
    rect(i%4?cream:coral,2810+(rand()-.5)*(72+2*y),104+y,3+rand()*26,.7+rand()*1.2);
  }
  function bridge(start,span,count,base,high){
    for(let j=0;j<count;j++){
      const x=start+j*span;
      rect(ink,x-4,base,9,144-base);
      rect('#d65148',x+2,base,3,144-base);
      const arc=[];
      for(let i=0;i<=16;i++){
        const a=i/16,y=base-4*high*a*(1-a);
        arc.push([x+a*span,y]);
        if(i%2===0)rect('#ec774a',x+a*span,y,1.8,base-y);
      }
      path(arc,'#762d5d',6);path(arc,'#ff8254',3);
      for(let i=0;i<5;i++)oval(cream,x+span*i/5,base-2,1.2);
    }
    rect(ink,start-10,base,span*count+20,5);
    rect('#ff9b4f',start-10,base,span*count+20,1.6);
    rect(ink,start+span*count-4,base,9,144-base);
  }
  bridge(1100,130,4,113,32);
  bridge(2170,143,3,115,29);
  bridge(3630,105,3,115,23);
  // Tall steel cable piers and the illuminated deck across the Han.
  for(const x of [473,755,3010,3320]){
    path([[x-9,123],[x-2,34],[x+3,34],[x+10,123]],ink);
    path([[x+2,34],[x+10,123]],'#ffac5a',3);
    oval(cream,x,33,2.4);
    for(let j=1;j<=11;j++)
      for(const d of [-1,1])path([[x+3*d,36+j*2.1],[x+d*j*11.6,104]],'#ffdc9b',1);
  }
  for(const x of [342,2874]){
    rect(ink,x,103,590,6);rect('#ffd078',x,103,590,1.6);
    for(let j=0;j<580;j+=29)rect(cream,x+j,99,1.5,5);
  }
  // Distant flocks repeat the arc of the viaducts.
  for(const start of [124,859,1726,2610,2895,3467,3890]){
    for(let i=0;i<6;i++){
      const x=start+i*11,y=17+rand()*17+Math.abs(3-i)*1.4,s=2+rand()*4;
      path([[x-s,y],[x-1,y+1],[x,y+3],[x+2,y+1],[x+s,y-.7]],ink,1.35);
    }
  }
  // Express train. Keep the long white body legible even at oblique angles.
  function train(x,base,scale){
    c.save();c.translate(x,base);c.scale(scale,scale);
    for(let x=-60;x<800;x+=83){rect(ink,x,2,10,30);rect('#3673a3',x+7,2,3,30)}
    rect(ink,-70,0,875,7);rect('#ed805e',-70,1,875,2);
    c.beginPath();c.moveTo(0,-7);c.quadraticCurveTo(6,-17,51,-21);
    c.bezierCurveTo(78,-27,83,-39,110,-40);c.lineTo(745,-40);c.lineTo(762,-16);
    c.lineTo(760,-2);c.lineTo(10,-2);c.closePath();c.fillStyle=gradient(0,-40,0,0,'#fff6dc','#effcff','#83d5e0');c.fill();
    path([[9,-7],[71,-12],[120,-16],[758,-16],[760,-3],[10,-3]],'#153777');
    path([[65,-24],[93,-36],[113,-36],[87,-24]],ink);
    rect('#29bcd6',110,-34,635,16);
    for(let i=0;i<35;i++)rect(i%6===3?'#ffbb70':ink,117+i*18,-32,14,10);
    for(let i=0;i<4;i++){
      rect('#273952',217+144*i,-40,5,38);
      rect('#efeee9',225+144*i,-37,12,30);
      rect(ink,227+144*i,-32,8,14);
    }
    rect(cream,13,-13,14,3);glow(14,-11,20,11,'#ffc15b');
    c.restore();
  }
  train(2908,119,.88);
  // A tiled, two-storey gate flanked by the old city wall.
  for(const [cx,y,scale] of [[859,133,.61],[179,132,1],[2105,128,.67]]){
    c.save();c.translate(cx,y);c.scale(scale,scale);
    rect('#765571',-103,-22,206,32);
    rect('#e17764',-108,-24,216,5);
    oval(ink,0,0,18,19);
    for(let i=0;i<2;i++){
      const w=81-i*14,y=-24-i*22;
      rect('#ee9e59',-w,y-21,2*w,21);
      for(let j=-4;j<=4;j++)rect('#ab383e',j*w/4-2,y-21,5,22);
      path([[-w-23,y-26],[-w-8,y-33],[-w+36,y-36],[w-36,y-36],[w+8,y-33],[w+23,y-26],[w+10,y-20],[-w-10,y-20]],'#035065');
      path([[-w-25,y-31],[-w+5,y-25],[0,y-23],[w-5,y-25],[w+25,y-31]],ink,6);
      path([[-w-21,y-28],[0,y-21],[w+21,y-28]],cyan,1.5);
    }
    c.restore();
  }
  // Banks in the foreground conceal the bridge ends. The seam falls on one pine.
  for(const x of [0,340,940,1092,1614,2147,2600,2855,3615,3950,W]){
    path([[x-115,144],[x-54,129],[x-25,121],[x,113],[x+61,132],[x+122,144]],ink);
  }
  function pine(x,y,s){
    c.save();c.translate(x,y);c.scale(s,s);
    path([[0,0],[-8,-31],[3,-52],[-2,-69]],ink,7);
    for(const [a,b,w] of [[-28,-50,28],[23,-42,22],[0,-73,26],[17,-61,21],[-12,-33,24]]){
      path([[0,b+16],[a,b]],ink,3);
      for(let i=-3;i<=3;i++){
        const dy=b+Math.abs(i)*1.5,dx=a+i*w*.3;
        oval(ink,dx,dy,w*.32,9);
        oval('#08778a',dx,dy-4,w*.32,6);
        oval('#58ccc0',dx+3,dy-7,w*.15,2);
      }
    }
    c.restore();
  }
  for(const [x,s] of [[0,1.4],[340,.75],[952,.9],[1055,.52],[1658,.9],[2130,.58],[2600,.51],[3640,.62],[3980,.53],[W,1.4]])pine(x,147,s);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=T.RepeatWrapping;
  texture.anisotropy=4;
  return {texture,dispose:()=>texture.dispose()};
}
