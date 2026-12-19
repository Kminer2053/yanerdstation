// Run from the service root. Use --dev for local browser checks using local assets.
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {PLATFORM111_MEDIA} from '../app/platform111-slides.js';
const bundle=async entry=>(await build({entryPoints:[entry],bundle:true,minify:true,write:false,format:'iife',target:'es2022'})).outputFiles[0].text;
const code=await bundle('src/central.js');
const content=readFileSync('central/index.html','utf8').replace('<script type="module" src="../src/central.js"></script>',()=>'<script>'+code.replaceAll('</script','<\\/script')+'</script>');
if(process.argv.includes('--dev')){
  writeFileSync('../central.html',content);
  process.exit(0);
}
const compressed=x=>gzipSync(x,{level:9});
const dir='/data/commons/';
const [hall,architecture,custom]=['hall','architecture','custom'].map(n=>JSON.parse(readFileSync('public'+dir+n+'.json')));
const src=path=>readFileSync('public'+path);
const data={},images={};
const embed=path=>images[path]=src(path).toString('base64');
const relevant=([minX,minZ,maxX,maxZ])=>maxX>=-21&&minX<=68&&maxZ>=-15&&minZ<=36;
for(const path of [architecture.texture,hall.atlas,custom.atlas,...Object.values(PLATFORM111_MEDIA.images),PLATFORM111_MEDIA.message,dir+'screens/departures.webp'])embed(path);
const baseBytes=Object.keys(images).reduce((s,n)=>s+src(n).length,0)+src(architecture.url).length;
const modelBytes=['hall','architecture','custom'].reduce((s,n)=>s+src(dir+n+'.json').length,0);
architecture.detailPages=architecture.detailPages.filter(p=>relevant(p.bounds));
for(const p of architecture.detailPages)embed(p.url);
for(const f of [...hall.facades,...custom.photos]){
  const x=f.positions.filter((v,i)=>i%3===0),z=f.positions.filter((v,i)=>i%3===2);
  const box=[Math.min(...x),Math.min(...z),Math.max(...x),Math.max(...z)];
  if(f.detailImage&&relevant(box)&&f.floor==='2F')embed(f.detailImage.url||f.detailImage);
  else delete f.detailImage;
}
for(const [key,o]of Object.entries({hall,architecture,custom})){
  data[dir+key+'.json']=compressed(JSON.stringify(o)).toString('base64');
}
data[architecture.url]=compressed(src(architecture.url)).toString('base64');
const notice=readFileSync('node_modules/three/LICENSE','utf8');
const block='<script type="application/json" id="archive">'+JSON.stringify({data,images})+'</script>';
const standalone=content.replace('</body>',()=>'<div hidden>'+notice+'</div></body>').replace('<script>',()=>block+'<script>');
writeFileSync('../Seoul-Central.html',standalone);
const baseline=await bundle('src/commons-world.js');
console.log(JSON.stringify({fileBytes:Buffer.byteLength(standalone),fullCode:Buffer.byteLength(code),gzCode:compressed(code).length,existingWorldCodeGz:compressed(baseline).length,sceneAndCodeAddedGz:compressed(content).length-compressed(baseline).length,baseAssetBytes:baseBytes+modelBytes,embeddedImages:Object.keys(images).length},null,2));
