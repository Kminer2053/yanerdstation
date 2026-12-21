import {stationSun} from './seoul-clock.js';

// The station's light and the July sample data have independent clocks. A
// timeline gesture opts into the latter without ever writing into the data.
export function createMapLighting({before, data, apply, pause}) {
  let automatic = true, timer, lastStatus;
  const button = before && document.createElement('button');
  if (button) {
    button.type = 'button';
    button.className = 'map-light-clock';
    button.innerHTML = '서울 조명 자동<small></small>';
    before.before(button);
    button.onclick = () => {
      automatic = !automatic;
      if (automatic) pause?.();
      refresh();
    };
  }

  function refresh() {
    clearTimeout(timer);
    const {date, hour, analysis} = data();
    const current = automatic && !analysis;
    const now = Date.now();
    const sun = stationSun(current ? now :
      Date.parse(date + 'T00:00:00+09:00') + Math.round(hour * 3600000));
    const status = analysis ? 'analysis' : current ? sun.time : 'sample';
    if (button && lastStatus !== status) {
      lastStatus = status;
      button.hidden = Boolean(analysis);
      button.setAttribute('aria-pressed', String(current));
      button.title = current ? '자료 시간에 맞춰 조명 보기' : '현재 서울 시각에 맞춰 조명 보기';
      button.querySelector('small').textContent = current ? sun.time + ' · ' + sun.label : '자료 시간 적용';
    }
    apply(sun);
    if (current && !document.hidden) timer = setTimeout(refresh, 60000 - now % 60000);
  }
  function visibility() {
    if (document.hidden) clearTimeout(timer);
    else if (automatic && !data().analysis) refresh();
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pageshow', visibility);
  return {
    refresh,
    followData() {
      if (!data().analysis) automatic = false;
      refresh();
    },
    destroy() {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', visibility);
      button?.remove();
    }
  };
}
