// Limits are local to a Worker isolate. The D1 membership/seat checks remain
// authoritative across instances. Keep enough burst capacity for one busy AP.
// Each row is [short burst, requests/second] for a single shared connection.
const limits = {
  lounge: [480, 160], join: [160, 8], sync: [260, 120], leave: [160, 12],
  departures: [260, 16], report: [120, 4], api: [400, 100],
};
const windowMs = 60_000;
const maxKeys = 4096;
const ttl = 120_000;
function consume(buckets, key, burst, rate, now) {
  let slot = buckets.get(key);
  if (!slot) {
    if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value);
    slot = {left:burst, at:now};
  } else {
    buckets.delete(key);
    slot.left = Math.min(burst,slot.left + Math.max(0,now-slot.at)*rate/1000);
    slot.at = now;
  }
  buckets.set(key,slot);
  if (slot.left < 1) return false;
  slot.left -= 1;
  return true;
}

export function createTrafficGuard({clock=Date.now, log=entry=>console.warn(JSON.stringify(entry))}={}) {
  const clients=new Map(), shared=new Map(), metrics=new Map();
  let sweep=0;
  function allow(group,request) {
    const now=clock();
    if(now>=sweep){
      for(const [key,bucket] of clients){
        if(now-bucket.at<ttl)break;
        clients.delete(key);
      }
      sweep=now+windowMs;
    }
    const [burst,rate]=limits[group];
    // Never trust a client-supplied X-Forwarded-For. If the edge omits its
    // address, apply only the pooled limit. No address enters logs or D1.
    const address=request.cf && request.headers.get('CF-Connecting-IP');
    if(address && address.length<=45 && !consume(clients,group+':'+address,burst,rate,now))return false;
    return consume(shared,group,burst*2,rate*2,now);
  }
  function record(group,status,ms,cause) {
    const now=clock();
    let row=metrics.get(group);
    if(row && now-row.start>=windowMs){
      if(row.limited||row.failed||row.slow||row.full||row.pressure||row.reported)
        log({event:'station.window',group,...row});
      row=null;
    }
    if(!row){
      row={start:now,requests:0,limited:0,failed:0,slow:0,full:0,pressure:0,reported:0};
      metrics.set(group,row);
    }
    row.requests++;
    const event = cause || (status>=500?'failed':status===429?'pressure':
      ms>=2500?'slow':group==='report' && status===204?'reported':null);
    // First occurrence and one window summary, never a log per request.
    if(event && ++row[event]===1)log({event:'station.'+event,group,status});
  }
  return {allow,record};
}

export function limitedResponse(group) {
  const seconds=group==='join'?10:2;
  return Response.json({error:'접속이 몰리고 있어요. 잠시 후 다시 시도해 주세요.',retryAfterMs:seconds*1000},
    {status:429,headers:{'Retry-After':String(seconds),'Cache-Control':'private, no-store'}});
}
