// Public, approved Seoul outbound rows only. The publisher maps its own
// station/track identifiers to this narrow transport contract on the server.
export const MAX_AGE=90000;
const instant=value=>{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|\+09:00)$/.test(value))return NaN;
  return Date.parse(value);
};
const label=(s,n)=>typeof s==='string'&&s===s.trim()&&s.length>0&&s.length<=n&&/^[가-힣A-Za-z0-9 .·()\-]+$/.test(s);
export function publicDepartures(data,now=Date.now()){
  if(!data||data.station!=='서울'||data.direction!=='departure'||!Array.isArray(data.trains)||!data.trains.length||data.trains.length>80)return null;
  const observed=instant(data.observedAt);
  if(!Number.isFinite(observed)||observed>now+5000||now-observed>=MAX_AGE)return null;
  const rows=[],seen=new Set();
  for(const row of data.trains){
    if(!row||!label(row.kind,16)||!label(row.destination,18)||!label(row.number,8))return null;
    const scheduled=instant(row.scheduledAt);
    if(!Number.isFinite(scheduled)||Math.abs(scheduled-observed)>86400000)return null;
    const status=row.status??'scheduled';
    if(!['scheduled','boarding','delayed','cancelled','departed'].includes(status))return null;
    if(row.delayMinutes!=null&&(!Number.isInteger(row.delayMinutes)||row.delayMinutes<0||row.delayMinutes>720))return null;
    const track=row.platformPublished===true&&status!=='cancelled'?row.platform:null;
    if(track!=null&&!label(track,6))return null;
    const id=row.number+'/'+scheduled;
    if(seen.has(id))return null;
    seen.add(id);
    if(status==='departed')continue;
    rows.push({number:row.number,kind:row.kind,destination:row.destination,scheduledAt:row.scheduledAt,
      status,delayMinutes:row.delayMinutes??null,platform:track,platformPublished:!!track});
  }
  rows.sort((a,b)=>instant(a.scheduledAt)-instant(b.scheduledAt));
  return rows.length?{station:'서울',direction:'departure',observedAt:data.observedAt,trains:rows.slice(0,10)}:null;
}
