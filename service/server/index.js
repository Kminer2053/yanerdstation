import {api} from './api.js';
import {mapSource} from './map-source.js';
import {stationBoard} from './seoul-departures.js';
import {commonsApi} from './commons.js';
import {createTrafficGuard,limitedResponse} from './traffic-guard.js';
import {protect} from './response-policy.js';

const traffic=createTrafficGuard();
function classify(path){
  if(path==='/api/commons/lounge')return 'lounge';
  if(path==='/api/commons/policy-report')return 'report';
  if(path==='/api/seoul/departures')return 'departures';
  // Map tile fan-out is not comparable to API operations.
  if(path.startsWith('/api/')&&!path.startsWith('/api/map-source/'))return 'api';
  return null;
}
async function route(request,env,url,gate) {
  if(typeof __COMMONS_DOCUMENT__==='string' && /^\/commons(?:\/index\.html|\/)?$/.test(url.pathname)){
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{Allow:'GET, HEAD'}});
    return new Response(request.method==='HEAD'?null:__COMMONS_DOCUMENT__,{
      headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'public, max-age=0, must-revalidate'}
    });
  }
  if(url.pathname==='/api/commons/policy-report'){
    // Count browser reports only. Never parse, persist or log their URLs or body.
    if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
    const mime=request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
    if(mime!=='application/csp-report'&&mime!=='application/reports+json')return new Response(null,{status:415});
    return new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
  }
  const board=await stationBoard(request,env);if(board)return board;
  const commons=await commonsApi(request,env,undefined,gate);if(commons)return commons;
  const map=await mapSource(request);if(map)return map;
  const result=await api(request,env);if(result)return result;
  if(url.hostname==='seoul.yanerdstation.kr'&&url.pathname==='/'){
    const target=new URL(request.url);target.pathname='/seoul/';
    return Response.redirect(target.toString(),302);
  }
  if(/^\/(routes|catalog)(\/|$)/.test(url.pathname)){
    return Response.redirect('https://toolkit.yanerdstation.kr/?station=S202103',302);
  }
  return env.ASSETS.fetch(request);
}
export default {async fetch(request,env){
  const url=new URL(request.url),start=Date.now();
  let group=classify(url.pathname),cause;
  const gate=action=>{
    group=action;
    if(traffic.allow(group,request))return null;
    cause='limited';
    return limitedResponse(group);
  };
  try{
    const response=(group&&gate(group))||await route(request,env,url,gate);
    if(group){
      if(!cause&&group==='join'&&response.status===429)cause='full';
      traffic.record(group,response.status,Date.now()-start,cause);
    }
    return protect(response,url.pathname);
  }catch{
    if(group)traffic.record(group,503,Date.now()-start);
    return protect(Response.json({error:'잠시 후 다시 시도해 주세요.'},
      {status:503,headers:{'Cache-Control':'no-store','Retry-After':'3'}}),url.pathname);
  }
}};
