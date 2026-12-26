// Public presence shares a short-lived visual snapshot. The intent to play
// together survives a lost snapshot. It ends on opt-out or a private session.
const endpoint='/api/commons/lounge';
const headers=token=>({'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})});
const empty=[];
const presenceMs=20_000;
function release(member){
 if(!member?.token)return;
 return fetch(endpoint,{method:'POST',headers:headers(member.token),body:JSON.stringify({action:'leave',id:member.id}),keepalive:true}).catch(()=>{});
}
export function createLounge({version,getSelf,notify,onStatus,clock=()=>performance.now(),random=Math.random}){
 let current=null;
 function status(s,phase,count=0){
   if(phase===s.phase&&count===s.count)return;
   s.phase=phase;s.count=count;onStatus(phase,count);
 }
 function stop(){
   const old=current;
   if(!old)return;
   current=null;
   old.cancel?.abort();
   status(old,'off');
   return release(old);
 }
 function forget(s){
   s.token=null;s.id=null;s.peers=empty;
 }
 function retry(s,full=false){
   // Do not create a second membership when a sync reply is merely late.
   // Retry from the visible frame loop only, with backoff and jitter.
   s.peers=empty;
   const delay=Math.min(60_000,(full?10_000:3000)*2**Math.min(s.failures++,5));
   s.next=clock()+delay*(1+random()*.2);
   status(s,full?'waiting':'reconnecting');
 }
 async function send(state){
   const person=getSelf(),joining=!state.token;
   state.busy=true;
   const controller=new AbortController();state.cancel=controller;
   const timeout=setTimeout(()=>controller.abort(),3500);
   const pose=person.jump>0?'jump':person.pose;
   const data={action:joining?'join':'sync',version,pose,character:person.character,color:person.color,heldItem:person.heldItem||'',
     x:person.x,z:person.z,yaw:person.yaw,floor:person.floor,...(!joining?{id:state.id}:{})};
   try{
     const response=await fetch(endpoint,{method:'POST',headers:headers(state.token),cache:'no-store',
       signal:controller.signal,body:JSON.stringify(data)});
     const result=await response.json();
     if(current!==state){if(joining&&response.ok)release(result);return;}
     const now=clock();
     if(result.disabled===true){
       stop();notify('함께 여행하기를 잠시 쉬고 있어요. 혼자 계속할 수 있어요.');return;
     }
     if(!joining&&response.status===429&&result.retryAfterMs>0){
       state.next=now+Math.min(6000,result.retryAfterMs+120);return;
     }
     if(!joining&&(response.status===410||response.status===401)){
       // An idle record can be expired or already collected by another join.
       forget(state);state.next=now+250;status(state,'reconnecting');return;
     }
     if(response.status===429||response.status===408||response.status>=500){
       retry(state,response.status===429);return;
     }
     if(!response.ok||result.version!==version||!Array.isArray(result.peers)||!result.id||(joining&&!result.token)){
       if(joining&&response.ok)release(result);
       stop();
       notify(response.status===409||response.ok&&result.version!==version?
         '공간이 바뀌었어요. 함께 여행하려면 새로고침해 주세요.':'지금은 혼자 여행할 수 있어요. 여권은 그대로 유지됩니다.');
       return;
     }
     if(joining){state.id=result.id;state.token=result.token;}
     state.peers=result.peers.filter(p=>p.id!==result.id).map(p=>({...p,publicGuest:true,receivedAt:now}));
     state.failures=0;state.last=data;state.at=now;state.next=now+1450;
     status(state,'joined',result.count??state.peers.length+1);
   }catch{
     if(current===state)retry(state);
   }finally{
     clearTimeout(timeout);state.cancel=null;state.busy=false;
   }
 }
 return {
   join(){
     if(current)return;
     current={busy:false,peers:empty,failures:0,next:0};
     status(current,'joining');
     void send(current);
   },
   leave:stop,
   get active(){return !!current;},
   update(now,hidden=document.hidden){
     const s=current;
     if(!s||hidden||s.busy||now<s.next)return;
     const p=getSelf(),last=s.last;
     if(p.travel)return;
     if(s.token&&now-s.at>=presenceMs){
       forget(s);
       status(s,'reconnecting');
     }
     if(!s.token||s.phase!=='joined'){void send(s);return;}
     const changed=p.floor!==last.floor||p.character!==last.character||p.heldItem!==last.heldItem||
       (p.jump>0?'jump':p.pose)!==last.pose;
     // No one to watch a walk, or no movement: keep a low-rate heartbeat.
     const moved=p.moving||Math.hypot(p.x-last.x,p.z-last.z)>.06||Math.abs(p.yaw-last.yaw)>.1;
     if(!changed&&(!moved||!s.peers.length)&&now-s.at<6000)return;
     void send(s);
   },
   peers(){return current?.peers||empty;}
 };
}
