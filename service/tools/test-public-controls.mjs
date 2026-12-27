// Offline post-build acceptance checks. No observer, live database, or network.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createTrafficGuard,limitedResponse} from '../server/traffic-guard.js';
import {commonsPolicy,staticHeaders,protect} from '../server/response-policy.js';
import worker from '../dist/server/index.js';

const origin='https://station.test';
let now=1000;
const events=[];
const guard=createTrafficGuard({clock:()=>now,log:x=>events.push(x)});
const visitor={cf:{},headers:new Headers({'CF-Connecting-IP':'192.0.2.9'})};
const second={cf:{},headers:new Headers({'CF-Connecting-IP':'192.0.2.10'})};
for(let i=0;i<120;i++)assert(guard.allow('join',visitor));
for(let i=0;i<40;i++)assert(guard.allow('join',visitor));
assert.equal(guard.allow('join',visitor),false);
assert(guard.allow('join',second));
assert(guard.allow('leave',visitor));
assert(guard.allow('departures',visitor));
now+=125;
assert(guard.allow('join',visitor));
for(let wave=0;wave<42;wave++){
  for(let i=0;i<100;i++){
    assert(guard.allow('lounge',visitor));
    assert(guard.allow('sync',visitor));
  }
  now+=1450;
}
const limit=limitedResponse('sync');
assert.equal(limit.status,429);
assert.equal(limit.headers.get('Retry-After'),'2');
assert.equal((await limit.json()).retryAfterMs,2000);
for(let i=0;i<20;i++)guard.record('join',429,7,'limited');
assert.equal(events.length,1);
guard.record('join',503,60);
guard.record('join',200,2600);
now+=60000;
guard.record('join',201,9);
const summary=events.find(row=>row.event==='station.window');
assert.equal(summary.limited,20);assert.equal(summary.failed,1);assert.equal(summary.slow,1);
assert(!JSON.stringify(events).includes('192.0.2.'));
const env={ASSETS:{fetch:async()=>{throw Error('unexpected asset request')}}};
const page=await worker.fetch(new Request(origin+'/commons/'),env);
const html=await page.clone().text();
assert(html.includes('/assets/commons-'));
const entry='dist/client/commons/index.html';
if(existsSync('.openai/hosting.json'))assert(!existsSync(entry),'Static entry would bypass Worker headers');
else assert.equal(readFileSync(entry,'utf8'),html);
for(const url of ['/commons','/commons/index.html','/commons/?source=metamoa']){
  const res=await worker.fetch(new Request(origin+url),env);
  assert.equal(res.status,200);
  assert.equal(await res.text(),html);
  assert.equal(res.headers.get('Content-Security-Policy'),page.headers.get('Content-Security-Policy'));
}
const head=await worker.fetch(new Request(origin+'/commons/',{method:'HEAD'}),env);
assert.equal(head.status,200);assert.equal(await head.text(),'');
assert.equal(head.headers.get('Permissions-Policy'),page.headers.get('Permissions-Policy'));
assert(html.includes('metamoa-site-verification'));
assert(html.includes(commonsPolicy));
assert.equal(readFileSync('dist/client/_headers','utf8'),staticHeaders());
assert.equal(page.status,200);
assert.match(page.headers.get('Permissions-Policy'),/camera=\(self\), microphone=\(\), geolocation=\(\)/);
assert.equal(page.headers.get('X-Content-Type-Options'),'nosniff');
assert.equal(page.headers.get('Referrer-Policy'),'strict-origin-when-cross-origin');
assert.match(page.headers.get('Content-Security-Policy'),/frame-ancestors 'self' https:\/\/metamoa.com/);
assert.match(page.headers.get('Content-Security-Policy-Report-Only'),/report-uri \/api\/commons\/policy-report/);
assert.equal(await page.text(),html);
assert.equal(protect(new Response('ok',{headers:{'Referrer-Policy':'no-referrer'}}),'/api/session').headers.get('Referrer-Policy'),'no-referrer');
const frame=protect(new Response('ok',{headers:{'Content-Type':'text/html'}}),'/app/');
assert.match(frame.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
assert(!frame.headers.get('Content-Security-Policy').includes('metamoa'));
const previous=console.warn, logs=[];
try{
 console.warn=e=>logs.push(JSON.parse(e));
 const report=await worker.fetch(new Request(origin+'/api/commons/policy-report',{method:'POST',headers:{'Content-Type':'application/csp-report'},body:'{"avoid":"private-example"}'}),{});
 assert.equal(report.status,204);
 assert.equal(logs[0].event,'station.reported');
 assert(!JSON.stringify(logs).includes('private-example'));
}finally{console.warn=previous;}
console.log('PASS policy, local-only event counts, shared Wi-Fi, backoff and split limits');
