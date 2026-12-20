// Share complete official schedules across workers. Never store a key, request,
// passenger data, or the reference timetable here. Rows expire by service date.
const hour=3600000;
const lifetime=6*hour;
const current=new Map();
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

export async function sharedDay(db,date,deadline,load){
  const slot=(Date.parse(date)/86400000)%3;
  const remember=(rows,at)=>{
    if(!Array.isArray(rows)||!rows.length)return null;
    const data={date,rows,at};
    current.set(slot,data);
    return data;
  };
  const known=current.get(slot);
  if(known?.date===date&&known.at>Date.now()-lifetime)return known;
  const read=async()=>{
    const row=await db.prepare('SELECT body,refreshed_at,retry_at FROM tago_departures WHERE slot=? AND service_date=?').bind(slot,date).first();
    const data=row?.refreshed_at?remember(JSON.parse(row.body),row.refreshed_at):null;
    return {data,retry:row?.retry_at||0};
  };
  let prior,lock;
  try{
    prior=await read();
    const now=Date.now();
    if(prior.data&&prior.data.at>now-lifetime)return prior.data;
    // One request takes a short lease. A failed refresh does not erase the
    // last successful same-day schedule or delay a reader who already has it.
    if(prior.retry<=now){
      lock=now+15000;
      const claim=await db.prepare(
        'INSERT INTO tago_departures(slot,service_date,refreshed_at,retry_at,body) VALUES(?,?,0,?,?) '+
        'ON CONFLICT(slot) DO UPDATE SET service_date=excluded.service_date,retry_at=excluded.retry_at,'+
        'body=CASE WHEN service_date=excluded.service_date THEN body ELSE excluded.body END,'+
        'refreshed_at=CASE WHEN service_date=excluded.service_date THEN refreshed_at ELSE 0 END '+
        'WHERE service_date<excluded.service_date OR (service_date=excluded.service_date AND retry_at<=? AND refreshed_at<=?)'
      ).bind(slot,date,lock,'[]',now,now-lifetime).run();
      if(!claim.meta?.changes)lock=null;
    }
    if(!lock){
      if(prior.data)return prior.data;
      // Concurrent first loads may wait for the shared result, within the
      // original display timeout. A quiet backoff uses the reference copy.
      if(prior.retry>Date.now()+15000)return {issue:'backoff'};
      for(const delay of [550,950,1450,1700,1900,2000]){
        if(Date.now()+delay>=deadline)break;
        await sleep(delay);
        const row=await read();
        if(row.data)return row.data;
        if(row.retry>Date.now()+15000)break;
      }
      return {issue:'pending'};
    }
  }catch{
    // A preview without a migrated database must still be usable.
    return {unavailable:true};
  }
  const got=await load();
  if(!Array.isArray(got)||got.length===0){
    try{
      await db.prepare('UPDATE tago_departures SET retry_at=? WHERE slot=? AND service_date=? AND retry_at=?')
        .bind(Date.now()+90000,slot,date,lock).run();
    }catch{}
    return prior.data||{issue:got?.issue||'unavailable'};
  }
  const at=Date.now();
  try{
    await db.prepare('UPDATE tago_departures SET refreshed_at=?,retry_at=0,body=? WHERE slot=? AND service_date=? AND retry_at=?')
      .bind(at,JSON.stringify(got),slot,date,lock).run();
  }catch{console.error('TAGO shared write unavailable')}
  return remember(got,at);
}
