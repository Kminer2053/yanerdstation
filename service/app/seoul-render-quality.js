// Keep tile error, station geometry and picks unchanged. Only the lighting
// shader and drawing buffer adapt. Pixel and edge limits apply even on 5K
// monitors: each depth/colour target and MSAA buffer costs additional memory.
const levels=[
  // lighting grade, pixel budget, maximum pixels per CSS pixel
  [0,  580000, .75],
  [0,  920000, 1],
  [1, 1450000, 1.35],
  [2, 2000000, 1.65],
  [2, 2750000, 2],
  [2, 3600000, 2.5],
  [2, 4500000, 3],
];
const initialLevel=({cores,memory})=>cores<=4||memory<=4?2:3;

export function renderProfile(width,height,device={}){
  const {ratio=1,level=initialLevel(device)}=device;
  const [grade,pixels,limit]=levels[level];
  const scale=Math.min(Math.max(1,ratio),limit,
    Math.sqrt(pixels/Math.max(1,width*height)),4096/Math.max(1,width,height));
  return {grade,scale:Math.floor(scale*1000)/1000};
}

export function createRenderQuality(viewer,{ready=()=>true}={}){
  const {scene}=viewer,{canvas}=scene,prior=viewer.resolutionScale;
  // Hints choose a starting point only. Even a phone reporting four cores
  // can reach the same full reflections, contact shadows and native DPR.
  let level=initialLevel({cores:navigator.hardwareConcurrency,memory:navigator.deviceMemory});
  let profile,ratio,width,height,dirty=true;
  let previous,started,elapsed=0,frames=0,late=0,busy=0,slow=0,fast=0;
  let cooldown=0,trial=0;

  function reset(){
    previous=undefined;
    elapsed=frames=late=busy=slow=fast=0;
  }
  function invalidate(){dirty=true;reset();}
  function apply(next){
    profile=next;
    canvas.dataset.seoulLight=['lite','standard','full'][profile.grade];
    const scale=profile.scale/(viewer.useBrowserRecommendedResolution===false?ratio:1);
    if(viewer.resolutionScale!==scale)viewer.resolutionScale=scale;
    reset();
  }
  function measure(){
    width=canvas.clientWidth;height=canvas.clientHeight;
    if(!width||!height)return;
    dirty=false;
    ratio=devicePixelRatio||1;
    apply(renderProfile(width,height,{ratio,level}));
  }
  function step(direction){
    // Neighbouring levels can be identical on a small or 1x screen. Skip
    // those so the first step down really does reduce the work per frame.
    for(let i=level+direction;i>=0&&i<levels.length;i+=direction){
      const next=renderProfile(width,height,{ratio,level:i});
      if(next.grade===profile.grade&&next.scale===profile.scale)continue;
      level=i;
      if(direction<0){cooldown=trial>0?16:6;trial=0;}
      else trial=5;
      apply(next);
      break;
    }
  }

  // Count only completed draws. preUpdate can run without painting a frame.
  // CPU submission time helps distinguish a steady 30 Hz display from a
  // struggling renderer. It is not a GPU timer: always check cadence too.
  function sample(){
    if(document.hidden){reset();return;}
    // Keep size limits in force even while a new floor is still streaming.
    if(dirty||ratio!==devicePixelRatio){measure();return;}
    if(!ready()){reset();return;}
    const now=performance.now(),delta=now-previous;
    if(previous===undefined||delta>750||delta<=0){reset();previous=now;return;}
    previous=now;
    elapsed+=delta;frames++;
    busy+=Math.max(0,now-started);
    if(delta>48)late++;
    if(elapsed<1500)return;
    const fps=frames*1000/elapsed;
    const overloaded=fps<27||late/frames>.15;
    const smooth=fps>=44&&late/frames<.03;
    const steady=fps>=29&&late===0&&busy/frames<13;
    elapsed=frames=late=busy=0;
    slow=overloaded?slow+1:0;
    fast=smooth||steady?fast+1:0;
    // React quickly to sustained pressure. After a demotion allow at least
    // nine seconds of active drawing before a retry, or 24 s if the last
    // promotion immediately struggled at the higher resolution.
    if(cooldown>0)cooldown--;
    if(trial>0)trial--;
    if(fps<18||slow>=2)step(-1);
    else if(!cooldown&&fast>=(smooth?2:5))step(1);
  }

  const resize=new ResizeObserver(invalidate);
  resize.observe(canvas);
  document.addEventListener('visibilitychange',invalidate);
  const removeStart=scene.preRender.addEventListener(()=>{started=performance.now();});
  const removeEnd=scene.postRender.addEventListener(sample);
  measure();
  return {get grade(){return profile?.grade??0},dispose(){
    removeStart();removeEnd();resize.disconnect();
    document.removeEventListener('visibilitychange',invalidate);
    viewer.resolutionScale=prior;delete canvas.dataset.seoulLight;
  }};
}
