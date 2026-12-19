import {MAX_AGE,publicDepartures} from './seoul-departures.js';

const time=s=>new Date(Date.parse(s)+9*3600000).toISOString().slice(11,16);
export const photoNotice='2026년 9월 11일 촬영 화면입니다. 실시간 운행 정보가 아닙니다.';
let notice=photoNotice;
export const boardNotice=()=>notice;

// Match the existing aspect ratio and ten-column layout. Do not interpolate
// delays, platforms, train destinations or generate filler departures.
export function departureCanvas(data){
  const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=522;
  const g=canvas.getContext('2d');
  function write(text,x,y,sz,color='#fff',width=150,align='left'){
    g.font='700 '+sz+'px system-ui,sans-serif';g.textAlign=align;
    g.fillStyle=color;g.fillText(text,x,y,width);
  }
  const grad=g.createLinearGradient(0,0,1800,480);
  grad.addColorStop(0,'#063b8e');grad.addColorStop(1,'#1555b9');g.fillStyle=grad;g.fillRect(0,0,1800,522);
  write('서울역   열차 출발 안내',34,75,48,'#fff',780);
  write('타는 곳은 역에서 발표한 정보만 표시합니다',900,71,28,'#e3f2ff',640,'center');
  write('실시간  ·  '+time(data.observedAt)+' 기준',1768,71,32,'#a0ffe2',425,'right');
  for(const [i,t] of data.trains.entries()){
    const x=16+i*177,mid=x+86;
    g.fillStyle=i===0?'#124cb2':'#102958';g.fillRect(x,111,170,362);
    write(time(t.scheduledAt),mid,177,49,'#fff',157,'center');
    write(t.kind,mid,224,25,'#e6f5ff',152,'center');
    write(t.number,mid,260,28,'#e6f5ff',152,'center');
    write(t.destination,mid,330,39,'white',154,'center');
    const msg=t.status==='cancelled'?'운행 중지':t.delayMinutes>0?t.delayMinutes+'분 지연':
      ({boarding:'승차 중',delayed:'지연',scheduled:'출발 예정'})[t.status];
    write(msg,mid,384,25,t.status==='cancelled'||t.status==='delayed'||t.delayMinutes>0?'#ffe381':'#e5f4ff',154,'center');
    if(t.status!=='cancelled')write(t.platform?'타는 곳  '+t.platform:'타는 곳 미정',mid,447,25,'#fff',156,'center');
  }
  write('탑승 전 역내 안내를 확인하세요.',900,510,23,'#dbedff',1200,'center');
  return canvas;
}
export function connectDepartures(apply){
  if(typeof window==='undefined'||typeof document?.addEventListener!=='function'||!/^https?:$/.test(window.location?.protocol||''))return ()=>{};
  let ended=false,version=0,next,expiry,current,control;
  function reset(){
    clearTimeout(expiry);notice=photoNotice;
    if(current){current=null;apply(null)}
  }
  async function request(){
    if(ended||document.hidden)return;
    const n=++version,c=new AbortController();control=c;
    const timeout=setTimeout(()=>c.abort(),6500);
    let delay=30000;
    try{
      const r=await fetch('/api/seoul/departures',{mode:'same-origin',credentials:'omit',cache:'no-store',signal:c.signal});
      const body=r.ok?await r.json():null;
      if(n!==version||ended)return;
      if(body?.reason==='unconfigured')delay=600000;
      const data=body?.mode==='live'?publicDepartures(body):null;
      if(!data){reset();return}
      if(current!==data.observedAt){
        const image=departureCanvas(data);
        current=data.observedAt;notice='서울역 출발 · '+time(current)+' 기준입니다. 탑승 전 역내 안내를 확인하세요.';
        apply(image);
      }
      clearTimeout(expiry);expiry=setTimeout(reset,Math.max(0,Date.parse(current)+MAX_AGE-Date.now()));
    }catch{if(n===version&&!ended)reset()}
    finally{clearTimeout(timeout);if(n===version&&!ended&&!document.hidden)next=setTimeout(request,delay)}
  }
  function visibility(){
    ++version;control?.abort();clearTimeout(next);
    if(document.hidden)reset();else request();
  }
  document.addEventListener('visibilitychange',visibility);
  request();
  return ()=>{ended=true;++version;clearTimeout(next);clearTimeout(expiry);control?.abort();document.removeEventListener('visibilitychange',visibility);notice=photoNotice};
}
