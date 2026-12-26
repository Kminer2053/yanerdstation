import {stationSun} from './seoul-clock.js';

const presets={
  morning:['아침',.16,.82,.64,0,1],
  noon:['한낮',.61,.65,.08,0,.98],
  golden:['노을',1.19,.83,1,0,1.03],
  night:['야간',.90,.57,1,1,1]
};

export function travelLighting(selection='auto',now=Date.now()){
  const clock=stationSun(now);
  if(Object.hasOwn(presets,selection)){
    const [label,dx,dz,warmth,darkness,gain]=presets[selection];
    return {clock,selection,label,dx,dz,warmth,darkness,gain};
  }
  // Only the direction of the projected architectural mask uses half-hour
  // steps. Brightness and colour continue to follow every Seoul minute.
  const offset=Math.max(-1,Math.min(1,(Math.round(2*clock.lightHour)/2-12.5)/7));
  const dx=.61+offset*(offset<0?.45:.58),dz=.65+.18*Math.abs(offset);
  const warmth=clock.warmth*(offset<0?.75:1),darkness=clock.darkness;
  return {clock,selection:'auto',label:clock.label,dx,dz,warmth,darkness,
    gain:(.98+.05*warmth)*(1-darkness)+darkness};
}
