import {stationSun} from './seoul-clock.js';

const presets={
  morning:['아침',.16,.82,.64,0,1],
  noon:['한낮',.61,.65,.08,0,.98],
  golden:['노을',1.19,.83,1,0,1.03],
  night:['야간',.90,.57,1,1,1]
};

// The deck runs across the tracks. Compress the elevation range for the
// model's short visible apron. Match the clock's half-hour shadow cache,
// while fading the beam every Seoul minute at sunrise and sunset.
function passageLight(clock,selection){
  const preview={morning:8.5,noon:12.5,golden:17.5,night:0}[selection];
  const h=preview??Math.round(2*clock.lightHour)/2;
  const angle=Math.max(-1,Math.min(1,(h-12.5)/7));
  const season=preview==null?Math.max(-1,Math.min(1,(12-clock.sunset+clock.sunrise)/2.8)):0;
  const edge=Math.min(clock.hour-clock.sunrise,clock.sunset-clock.hour);
  const t=preview==null?Math.max(0,Math.min(1,edge*2)):Number(preview>0);
  return {x:-2.72*angle,z:1.81+.14*season+.64*angle**2,power:t*t*(3-2*t)};
}

export function travelLighting(selection='auto',now=Date.now()){
  const clock=stationSun(now);
  if(Object.hasOwn(presets,selection)){
    const [label,dx,dz,warmth,darkness,gain]=presets[selection];
    return {clock,selection,label,dx,dz,warmth,darkness,gain,passage:passageLight(clock,selection)};
  }
  // Only the direction of the projected architectural mask uses half-hour
  // steps. Brightness and colour continue to follow every Seoul minute.
  const offset=Math.max(-1,Math.min(1,(Math.round(2*clock.lightHour)/2-12.5)/7));
  const dx=.61+offset*(offset<0?.45:.58),dz=.65+.18*Math.abs(offset);
  const warmth=clock.warmth*(offset<0?.75:1),darkness=clock.darkness;
  return {clock,selection:'auto',label:clock.label,dx,dz,warmth,darkness,passage:passageLight(clock,'auto'),
    gain:(.98+.05*warmth)*(1-darkness)+darkness};
}
