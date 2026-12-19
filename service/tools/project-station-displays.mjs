// Optional reprojection of station survey imagery, separate from normal builds.
// The input directory is local only. Publish the sampled display faces, never
// source frames, camera metadata or photographs of the travellers in the hall.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import sharp from 'sharp';
function platform111Homography(q){
  const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]]=q;
  const dx1=x1-x2,dx2=x3-x2,dx3=x0-x1+x2-x3,dy1=y1-y2,dy2=y3-y2,dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1,g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
  return [[x1-x0+g*x1,x3-x0+h*x3,x0],[y1-y0+g*y1,y3-y0+h*y3,y0],[g,h,1]];
}
const root=process.argv[2];
if(!root)throw Error('촬영 원본 디렉터리를 지정하세요.');
const images=new Map();
const dir='public/assets/seoul-platform111/';
const zone='public/assets/seoul-information-zone/';
async function project(output,width,height,panels,portrait=false) {
 const pixels=Buffer.alloc(width*height*3);
 let left=0;
 for(const [id,right,quad] of panels){
  if(!images.has(id)){
    const input=readFileSync(join(root,'IMG_'+id+'.jpg'));
    images.set(id,await sharp(input).toColourspace('srgb').removeAlpha().raw().toBuffer({resolveWithObject:true}));
  }
  const {data,info}=images.get(id),h=platform111Homography(quad);
  const dot=(r,u,v)=>r[0]*u+r[1]*v+r[2];
  for(let y=0;y<height;y++)for(let x=left;x<right;x++){
    const u=(x-left+.5)/(right-left),v=(y+.5)/height,w=dot(h[2],u,v);
    const sx=dot(h[0],u,v)/w,sy=dot(h[1],u,v)/w;
    const ix=Math.floor(sx),iy=Math.floor(sy);
    if(ix<0||iy<0||ix>=info.width-1||iy>=info.height-1)throw Error('촬영 경계를 벗어났습니다.');
    const t=sx-ix,s=sy-iy,top=(iy*info.width+ix)*3,btm=top+info.width*3;
    for(let c=0;c<3;c++)pixels[(y*width+x)*3+c]=Math.round(
      (1-s)*((1-t)*data[top+c]+t*data[top+c+3])+s*((1-t)*data[btm+c]+t*data[btm+c+3]));
  }
  left=right;
 }
 if(left!==width)throw Error('표시 면 누락');
 const image=sharp(pixels,{raw:{width,height,channels:3}});
 if(portrait)image.rotate(90);
 if(output.endsWith('.webp'))await image.webp({quality:94,effort:6,smartSubsample:true}).toFile(output);
 else await image.png().toFile(output);
}
const single=(path,w,h,id,q)=>project(path,w,h,[[id,w,q]]);
// Same observed art sequence in two adjacent views. The occluded section
// behind the two pillars is omitted. No mirrored, drawn or synthetic infill.
await project(dir+'station-media.webp',4096,245,[
 [6143,496,[[356,1014],[827,1036],[820,1238],[350,1264]]],
 [6143,1302,[[995,1045],[1760,1086],[1762,1240],[998,1244]]],
 [6143,1810,[[1776,1083],[2256,908],[2256,1174],[1776,1238]]],
 [6143,2330,[[2256,908],[2780,684],[2780,1081],[2256,1174]]],
 [6143,2990,[[2780,684],[3999,98],[4018,875],[2780,1081]]],
 [6144,4096,[[5,637],[2340,739],[2374,1183],[5,1210]]]
]);
// Ten departure cards. No OCR, text replacement or live timetable.
await single(dir+'station-tids.webp',1800,522,6171,[[1094,574],[2971,618],[2906,1127],[1129,1076]]);
await single(dir+'ticket-sign.webp',2048,92,6142,[[640,754],[3226,749],[3221,857],[646,866]]);
await single(dir+'ticket-window.webp',1024,68,6174,[[4169,2147],[5203,2357],[5202,2429],[4169,2211]]);
await single(dir+'machine.webp',108,252,6142,[[1043,958],[1150,958],[1151,1209],[1048,1212]]);
await single(zone+'train-departure-display.png',876,295,6176,[[1392,470],[2278,475],[2271,769],[1395,776]]);
await single(zone+'information-tv-default.png',288,162,6176,[[2337,1157],[2630,1153],[2620,1317],[2334,1324]]);
await single(zone+'guide-board-default.png',134,302,6176,[[911,1152],[1060,1148],[1065,1449],[915,1452]]);
await single(zone+'guide-board-second.png',132,297,6176,[[1092,1157],[1230,1157],[1230,1447],[1092,1447]]);
await single('public/assets/commons/fourcut-photos/platform111.webp',900,1200,6144,[[934,5],[1834,5],[1834,1205],[934,1205]]);
// A complete event panel and the adjacent patch from the same frame. Stop at
// the border before the next cropped title. Do not repeat those pixels.
await single(dir+'side-panel.webp',750,250,6171,[[3087,1016],[3723,1167],[3639,1513],[3056,1216]]);
await single(dir+'upper-gate.webp',480,160,6171,[[3407,469],[3862,471],[3800,633],[3361,628]]);
// Only the two visitor-facing panels. Exclude the two QR codes, bystanders
// and the attendant. Assemble the text panel and lower artwork in portrait.
await project(dir+'side-korail.webp',216,80,[
 [6142,91,[[1816,941],[1816,1030],[1729,1030],[1729,941]]],
 [6142,216,[[1816,1087],[1815,1218],[1735,1218],[1735,1087]]]
],true);
await single(dir+'side-help.webp',44,42,6171,[[73,1376],[110,1374],[117,1414],[80,1415]]);
