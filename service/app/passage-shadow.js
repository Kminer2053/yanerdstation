import {vertices,triangles,units,packed} from './passage-shadow-data.js';

// Decode once, only after the map enters the passage. No Three.js dependency.
function unpack(){
  const bytes=atob(packed);
  let offset=0;
  function decode(values,stride){
    for(let i=0;i<values.length;i++){
      let value=0,shift=0,b;
      do{
        b=bytes.charCodeAt(offset++);
        value|=(b&127)<<shift;
        shift+=7;
      }while(b&128);
      values[i]=(values[i-stride]??0)+((value>>>1)^-(value&1));
    }
    return values;
  }
  return [decode(new Float32Array(vertices*3),3),decode(new Uint16Array(triangles*3),1)];
}
const [points,indices]=unpack();
const east=new Float32Array(vertices),south=new Float32Array(vertices);

// Project onto the 2F deck. Cache by passage.x/z at the caller, not per frame.
// Top left (-48,36), bottom right (48,76). White blocks direct sunlight.
export function drawPassageShadow(canvas,passage){
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#000';
  ctx.fillRect(0,0,width,height);
  if(passage.power!==0){
    for(let i=0;i<vertices;i++){
      const j=3*i,y=points[j+1];
      east[i]=(points[j]-y*passage.x)/units;
      south[i]=(points[j+2]-y*passage.z)/units;
    }
    ctx.setTransform(width/96,0,0,height/40,width/2,-36*height/40);
    ctx.fillStyle=ctx.strokeStyle='#fff';
    ctx.lineWidth=.078;
    ctx.lineJoin='round';
    // Give projected triangles the same winding so overlapping surfaces
    // combine instead of punching holes in the nonzero fill.
    ctx.beginPath();
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      const ax=east[a],bx=east[b],cx=east[c],az=south[a],bz=south[b],cz=south[c];
      ctx.moveTo(ax,az);
      if((bx-ax)*(cz-az)<(bz-az)*(cx-ax)){
        ctx.lineTo(cx,cz);ctx.lineTo(bx,bz);
      }else{
        ctx.lineTo(bx,bz);ctx.lineTo(cx,cz);
      }
      ctx.closePath();
      if((i+3)%(128*3)===0||i+3===indices.length){
        ctx.fill();ctx.stroke();ctx.beginPath();
      }
    }
    if('filter' in ctx){
      ctx.setTransform(1,0,0,1,0,0);
      ctx.filter='blur('+(.09*width/96)+'px)';
      ctx.drawImage(canvas,0,0);
    }
  }
  ctx.restore();
  return canvas;
}
