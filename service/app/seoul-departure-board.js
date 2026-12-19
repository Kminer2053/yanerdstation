import {MAX_AGE,publicDepartures,plannedDepartures,koreanDate} from './seoul-departures.js';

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
const shortDay=d=>d.slice(5).replace('-','.');
const boardDate=data=>data.examples.length?'참고 시간표 · '+data.examples.map(d=>d.replaceAll('-','.')).join(' / ')+' 기준':
  shortDay(koreanDate(Date.parse(data.asOf)))+' 서울역 출발 예정';
function scheduleNotice(data){
  return 'TAGO '+boardDate(data)+' · 지연 및 타는 곳은 역 안내를 확인하세요.';
}
export function scheduleCanvas(data){
  const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=522;
  const g=canvas.getContext('2d');
  const ink=(text,x,y,size,width,color='#fff',align='center',weight=700)=>{
    g.font=weight+' '+size+'px "Pretendard","Apple SD Gothic Neo",system-ui,"Malgun Gothic",sans-serif';
    g.textAlign=align;g.fillStyle=color;g.fillText(text,x,y,width);
  };
  const paint=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
  const header=g.createLinearGradient(0,0,1800,96);
  header.addColorStop(0,'#0547ab');header.addColorStop(.54,'#003faa');header.addColorStop(1,'#0966be');
  paint(0,0,1800,522,header);
  const today=koreanDate(Date.parse(data.asOf)),example=data.examples.length>0;
  ink(time(data.asOf),30,70,61,200,'#fff','left',850);
  ink('서울 시각',33,107,25,200,'#ccecff','left');
  ink(boardDate(data),900,73,48,830);
  ink('SEOUL STATION   /   SCHEDULED DEPARTURES',900,109,22,720,'#b8dbff');
  ink('서울역',1770,62,42,186,'#fff','right');
  ink('TAGO  시간표',1770,102,25,250,'#deefff','right');
  const x0=15,step=177;
  for(const [i,t] of data.trains.entries()){
    const x=x0+i*step,center=x+85,service=koreanDate(Date.parse(t.scheduledAt));
    const panel=g.createLinearGradient(0,134,0,452);
    panel.addColorStop(0,i?'#162e62':'#0057bd');panel.addColorStop(1,i?'#0b214e':'#003f9d');
    paint(x,131,170,321,panel);paint(x,131,170,6,i?'#4489d1':'#9de9ff');
    ink(time(t.scheduledAt),center,201,51,156);
    ink(t.kind,center,248,27,154,'#cfeaff');
    ink(t.number,center,285,30,150,'#f0f7ff');
    paint(x+18,303,134,2,'#5081ae');
    ink(t.destination,center,361,43,154);
    ink('방면',center,394,23,152,'#b2deff');
    const tag=example?shortDay(t.basis)+' 기준':service===today?'출발 예정':'내일 예정';
    ink(tag,center,435,23,154,example||service!==today?'#ffe597':'#bce4ff');
  }
  paint(0,456,1800,66,'#061b42');
  paint(0,456,1800,5,'#59bbeb');
  ink('국토교통부 TAGO',27,503,25,320,'#bddfff','left');
  ink(example?'참고용 배차입니다. 실제 운행은 역 안내를 확인하세요.':'예정 시각입니다. 지연과 타는 곳은 역 안내를 확인하세요.',900,505,28,1070,'#fff');
  ink('실시간 아님',1772,503,26,245,'#ffe18a','right');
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
      if(body?.mode==='schedule'){
        const timetable=plannedDepartures(body);
        if(!timetable){reset();return}
        // Use the server's KST minute. Update just this material when it
        // changes and release the replaced texture in the two viewers.
        const asOf=Date.parse(timetable.asOf);
        const signature='planned/'+Math.floor(asOf/60000)+'/'+JSON.stringify(timetable.trains);
        if(signature!==current){
          const face=scheduleCanvas(timetable);
          current=signature;notice=scheduleNotice(timetable);apply(face);
        }
        delay=Math.max(3000,60800-asOf%60000);
        clearTimeout(expiry);expiry=setTimeout(reset,delay+15000);
        return;
      }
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
