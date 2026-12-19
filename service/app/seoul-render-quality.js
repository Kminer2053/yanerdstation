// Quality affects the screen pass and the drawing buffer only. Keep the map
// data and tile error budget identical at all levels so picks stay consistent.
export function renderProfile(width,height,{cores=6,memory=8,touch=false,ratio=1,stress=0}={}){
  const phone=touch||width<=650,limited=cores<=4||memory<=4;
  const grade=Math.max(0,(limited?0:phone?1:2)-stress);
  const budget=limited?580000:phone?830000:1950000;
  const scale=Math.min(Math.sqrt(budget/Math.max(1,width*height)),Math.max(1,Math.min(ratio,phone?1.35:1.28)));
  return {grade,scale:Math.max(.5,Math.round(100*scale*(stress===2?.75:stress===1?.89:1))/100)};
}

export function createRenderQuality(viewer,{ready=()=>true}={}){
  const canvas=viewer.scene.canvas;
  const device={cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory,
    touch:matchMedia('(pointer:coarse)').matches};
  const prior=viewer.resolutionScale;
  let active=true,dirty=true,stress=0,profile,slow=0,fast=0,previous=0,start=0,count=0;
  const resize=new ResizeObserver(()=>{dirty=true;});
  resize.observe(canvas);
  function apply(){
    const {clientWidth:w,clientHeight:h}=canvas;
    if(!w||!h)return;
    dirty=false;
    profile=renderProfile(w,h,{...device,ratio:devicePixelRatio,stress});
    canvas.dataset.seoulLight=['lite','standard','full'][profile.grade];
    if(viewer.resolutionScale!==profile.scale)viewer.resolutionScale=profile.scale;
  }
  const remove=viewer.scene.preUpdate.addEventListener(()=>{
    if(!active)return;
    if(dirty)apply();
    const now=performance.now(),delta=now-previous;previous=now;
    // Ignore a hidden tab, a sleeping camera and the first streamed tiles.
    if(document.hidden||!ready()||delta>450){start=now;count=0;return}
    count++;
    if(!start||now-start<2200){if(!start)start=now;return}
    const fps=count*1000/(now-start);
    start=now;count=0;
    slow=fps<25?slow+1:0;fast=fps>44?fast+1:0;
    if((stress<2&&slow>=2)||(stress>0&&fast>=6)){
      stress+=slow>=2?1:-1;
      slow=fast=0;dirty=true;
    }
  });
  apply();
  return {get grade(){return profile?.grade??0},dispose(){
    active=false;remove();resize.disconnect();viewer.resolutionScale=prior;delete canvas.dataset.seoulLight;
  }};
}
