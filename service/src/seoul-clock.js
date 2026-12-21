// Seoul Station. No location permission, weather feed or device time zone needed.
// Approximate solar declination and equation of time for local noon.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
const rad=Math.PI/180, latitude=37.554*rad, longitude=126.971;
const hourMs=3600000, dayMs=24*hourMs;
const smooth=t=>{const x=Math.max(0,Math.min(1,t));return x*x*(3-2*x)};
const pad=n=>String(n).padStart(2,'0');

export function stationSun(now=Date.now()){
  const kst=new Date(Number(now)+9*hourMs);
  const year=kst.getUTCFullYear(),start=Date.UTC(year,0,1);
  const index=Math.floor((kst.getTime()-start)/dayMs);
  const a=2*Math.PI*index/((Date.UTC(year+1,0,1)-start)/dayMs);
  const {cos,sin,tan,acos}=Math;
  const equation=229.18*(.000075+.001868*cos(a)-.032077*sin(a)-.014615*cos(2*a)-.040849*sin(2*a));
  const dec=.006918-.399912*cos(a)+.070257*sin(a)-.006758*cos(2*a)+.000907*sin(2*a)-.002697*cos(3*a)+.00148*sin(3*a);
  const noon=12+9-(longitude*4+equation)/60;
  const half=acos(cos(90.833*rad)/(cos(latitude)*cos(dec))-tan(latitude)*tan(dec))/(15*rad);
  const sunrise=noon-half,sunset=noon+half;
  const h=kst.getUTCHours(),m=kst.getUTCMinutes(),hour=h+m/60;
  // Remap the existing shaders' sunrise (05:30) and sunset (19:30) to this date.
  const lightHour=hour<sunrise?5.5*hour/sunrise:
    hour>sunset?19.5+4.5*(hour-sunset)/(24-sunset):5.5+7*(hour-sunrise)/half;
  const edge=Math.min(hour-sunrise,sunset-hour);
  const darkness=1-smooth((edge+.55)/.83);
  const warmth=1-smooth((edge-.12)/1.9);
  const phase=edge<-.45?'night':edge>1.35?'day':hour<noon?'morning':'evening';
  const period=phase==='day'?'noon':phase==='night'?'night':'golden';
  const label={night:'야간',morning:'아침',day:'한낮',evening:'노을'}[phase];
  return {hour,time:pad(h)+':'+pad(m),phase,label,period,lightHour,sunrise,sunset,noon,darkness,warmth};
}
