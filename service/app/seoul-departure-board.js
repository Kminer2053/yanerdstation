import {MAX_AGE,publicDepartures,plannedDepartures,koreanDate} from './seoul-departures.js';

const time=s=>new Date(Date.parse(s)+9*3600000).toISOString().slice(11,16);
export const photoNotice='2026년 9월 11일 촬영 화면입니다. 실시간 운행 정보가 아닙니다.';
const pendingNotice='서울역 출발 시간표를 확인 중입니다. 타는 곳은 역 안내를 확인하세요.';
let notice=pendingNotice;
export const boardNotice=()=>notice;

// The two viewers already loaded IMG_6171. Use that same panel for the
// sky, the station and the two exit/entry bands. Coordinates are measured
// in the rectified 1800 × 522 photograph. Never rescale the 19 m screen.
const slots=[
  [11,225,173,252],[193,225,171,251],[374,226,168,250],[553,226,167,249],
  [730,227,168,249],[907,228,167,248],[1084,228,167,248],[1261,229,168,248],
  [1439,229,169,249],[1617,230,170,249],
];
const railMarks=new Map([
  ['KTX',[205,282,53,21]],['KTX-산천',[1274,285,77,21]],['KTX-이음',[742,283,77,21]]
]);
const shortDay=d=>d.slice(5).replace('-','.');
const boardDate=data=>data.examples.length?'참고 시간표 · '+data.examples.map(d=>d.replaceAll('-','.')).join(' / ')+' 기준':
  shortDay(koreanDate(Date.parse(data.asOf)))+' 서울역 출발 예정';
function scheduleNotice(data){
  return 'TAGO '+boardDate(data)+' · 실시간 아님 · 지연과 타는 곳은 역 안내를 확인하세요.';
}

function stationFace(data,photo,planned){
  const canvas=document.createElement('canvas');canvas.width=1800;canvas.height=522;
  const g=canvas.getContext('2d');
  const stamp=planned?data.asOf:data.observedAt;
  const today=koreanDate(Date.parse(stamp));
  const day='일월화수목금토'[new Date(today+'T00:00:00Z').getUTCDay()];
  const white='#f8eafa',accent='#ffde83';
  function write(text,x,y,px,w,align='left',color=white,weight=700){
    g.font=weight+' '+px+'px "Pretendard","Apple SD Gothic Neo","Malgun Gothic",Arial,sans-serif';
    g.fillStyle=color;g.textAlign=align;g.fillText(text,x,y,w);
  }
  if(photo){
    g.drawImage(photo,0,0,1800,522);
    // Only the clock, calendar and announcement change in the header.
    // Use clear sky from the same frame behind the three readouts.
    g.drawImage(photo,9,3,132,15,10,19,117,45);
    g.drawImage(photo,14,90,112,10,12,64,115,25);
    g.drawImage(photo,1646,3,150,20,1649,25,148,43);
    g.drawImage(photo,1691,97,68,9,1691,68,68,29);
    g.drawImage(photo,568,158,640,56,568,74,640,81);
  }else{
    g.fillStyle='#063684';g.fillRect(0,0,1800,522);
  }
  write(time(stamp),15,57,46,116);
  write('현재시간',69,86,19,120,'center');
  write(today.slice(5).replace('-','/'),1782,62,44,137,'right');
  write(day+'요일',1724,91,19,120,'center');
  const sample=planned&&data.examples.length;
  const message=sample?boardDate(data):planned?'열차 타는 곳은 역에서 확인하세요.':'열차 타는 곳은 안내 발표 후에 표시됩니다.';
  write(message,884,107,29,620,'center');
  write(planned?'TAGO 예정 시간표  ·  실시간 아님   /   Scheduled departures only':
    'Platform numbers are shown when announced.',884,146,19,615,'center');
  for(const [i,[x,y,w,h]] of slots.entries()){
    const t=data.trains[i];
    // Blue is a time highlight on the model, never a claim of boarding.
    const soon=planned&&t&&!sample&&Date.parse(t.scheduledAt)-Date.parse(stamp)<=15*60000;
    const active=soon||(t?.status==='boarding'&&t.platform);
    // Clear all of the photographed numbers, stops and platform arrows.
    const split=y+105;
    if(g.roundRect){
      g.save();g.beginPath();g.roundRect(x,y,w,h,10);g.clip();
    }
    if(photo&&!active){
      // Reuse unlettered areas of the photographed upper/lower glazing.
      // Paint the whole slot, including old row numbers and stop names.
      const sx=i===0?386:x;
      g.drawImage(photo,sx+97,239,57,82,x,y,w,split-y);
      g.drawImage(photo,sx+94,380,60,20,x,split,w,h-105);
      g.fillStyle='rgba(54,51,75,.5)';g.fillRect(x,y,w,105);
      g.fillStyle='rgba(46,31,47,.65)';g.fillRect(x,split,w,h-105);
    }else{
      g.fillStyle=active?'#0651d9':'#403d57';g.fillRect(x,y,w,105);
      g.fillStyle=active?'#033bb2':'#362b42';g.fillRect(x,split,w,h-105);
    }
    if(g.roundRect)g.restore();
    if(!t)continue;
    const left=x+14,other=koreanDate(Date.parse(t.scheduledAt))!==today;
    write(time(t.scheduledAt),left,y+45,31,80);
    write(other?'내일 출발':'출발',left+85,y+45,12,61,'left',other?accent:white);
    const mark=railMarks.get(t.kind);
    if(photo&&mark){
      g.save();g.globalCompositeOperation='lighten';
      g.drawImage(photo,...mark,left,y+55,mark[2],mark[3]);g.restore();
    }else write(t.kind,left,y+74,18,w-25);
    write(String(t.number).padStart(3,'0'),left,y+96,19,w-25);
    const width=Math.min(w-61,Math.ceil(t.destination.length*22.3));
    write(t.destination,left,y+139,22,width);
    write(planned?'방면':'도착',left+width+5,y+139,13,34);
    if(planned){
      if(sample)write(shortDay(t.basis)+' 기준',left,y+161,14,w-28,'left',accent);
      write('타는 곳',x+w-13,y+h-59,13,72,'right');
      write('역 안내',x+w-13,y+h-30,18,90,'right');
    }else{
      const cancelled=t.status==='cancelled';
      const state=cancelled?'운행 중지':t.delayMinutes>0?t.delayMinutes+'분 지연':
        ({boarding:'승차 중',delayed:'지연',scheduled:'출발 예정'})[t.status];
      if(state)write(state,left,y+163,15,w-26,'left',cancelled||t.delayMinutes>0?accent:white);
      if(!cancelled&&t.platform){
        write('타는 곳',x+w-13,y+h-59,13,72,'right');
        write(t.platform,x+w-13,y+h-18,41,75,'right');
      }else if(!cancelled)write('타는 곳 미정',x+w-13,y+h-30,16,120,'right');
    }
  }
  return canvas;
}
export function departureCanvas(data,photo){return stationFace(data,photo,false)}
export function scheduleCanvas(data,photo){return stationFace(data,photo,true)}

export function connectDepartures(apply,photo){
  if(typeof window==='undefined'||typeof document?.addEventListener!=='function'||!/^https?:$/.test(window.location?.protocol||''))return ()=>{};
  let ended=false,version=0,next,expiry,current,control;
  function reset(){
    clearTimeout(expiry);notice=photoNotice;
    if(current){current=null;apply(null)}
  }
  async function request(){
    if(ended||document.hidden)return;
    const n=++version,c=new AbortController();control=c;
    if(!current)notice=pendingNotice;
    const started=performance.now();
    // The server shares 9.6 s between consecutive dates on a cold cache.
    const timeout=setTimeout(()=>c.abort(),11500);
    let delay=30000;
    try{
      const r=await fetch('/api/seoul/departures',{mode:'same-origin',credentials:'omit',cache:'no-store',signal:c.signal});
      const body=r.ok?await r.json():null;
      if(photo&&!photo.complete&&photo.decode)await photo.decode();
      if(photo&&!(photo.naturalWidth||photo.width))throw Error('전광판 배경 로드 실패');
      if(n!==version||ended)return;
      if(body?.mode==='schedule'){
        const timetable=plannedDepartures(body);
        if(!timetable){reset();return}
        // Use the server's KST minute. Update just this material when it
        // changes and release the replaced texture in the two viewers.
        const asOf=Date.parse(timetable.asOf);
        const signature='planned/'+Math.floor(asOf/60000)+'/'+JSON.stringify(timetable.trains);
        if(signature!==current){
          const face=scheduleCanvas(timetable,photo);
          current=signature;notice=scheduleNotice(timetable);apply(face);
        }
        delay=Math.max(1000,60800-asOf%60000-(performance.now()-started));
        clearTimeout(expiry);expiry=setTimeout(reset,delay+15000);
        return;
      }
      if(body?.reason==='unconfigured')delay=600000;
      const data=body?.mode==='live'?publicDepartures(body):null;
      if(!data){reset();return}
      if(current!==data.observedAt){
        const image=departureCanvas(data,photo);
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
