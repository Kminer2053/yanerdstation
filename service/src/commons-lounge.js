// The open station shares only a short-lived visual snapshot. It never
// owns the local passport, reconciles movement, or changes invitation state.
const endpoint='/api/commons/lounge';
const headers=token=>({'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})});
const empty=[];
function release(member){
 if(!member?.token)return;
 fetch(endpoint,{method:'POST',headers:headers(member.token),body:JSON.stringify({action:'leave',id:member.id}),keepalive:true}).catch(()=>{});
}
export function createLounge({version,getSelf,notify,onStatus,clock=()=>performance.now()}){
 let current=null;
 function stop(){
   const old=current;
   if(!old)return;
   current=null;
   old.cancel?.abort();
   release(old);
   onStatus('off',0);
 }
 function offline(message){
   stop();notify(message);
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
     if(!joining&&response.status===429&&result.retryAfterMs>0){
       state.next=now+Math.min(6000,result.retryAfterMs+120);return;
     }
     if(!response.ok||result.version!==version||!Array.isArray(result.peers)||!result.id||(joining&&!result.token)){
       if(joining&&response.ok)release(result);
       if(response.status===429)offline('함께 여행하는 인원이 가득 찼어요. 혼자 여행을 시작합니다.');
       else if(response.status===410)offline('함께 여행하는 시간이 끝났어요. 여권은 그대로 유지됩니다.');
       else offline('지금은 혼자 여행할 수 있어요. 여권은 그대로 유지됩니다.');
       return;
     }
     const peers=result.peers.filter(p=>p.id!==result.id).map(p=>({...p,publicGuest:true,receivedAt:now}));
     const countChanged=joining||peers.length!==state.peers.length;
     if(joining){state.id=result.id;state.token=result.token;}
     state.peers=peers;state.last=data;state.at=now;state.next=now+1450;
     if(countChanged)onStatus('joined',peers.length+1);
   }catch{
     if(current===state)offline('연결이 지연돼 혼자 여행으로 전환했어요. 여권은 그대로 유지됩니다.');
   }finally{
     clearTimeout(timeout);state.cancel=null;state.busy=false;
   }
 }
 return {
   join(){
     if(current)return;
     current={busy:false,peers:empty};
     onStatus('joining',0);
     void send(current);
   },
   leave:stop,
   get active(){return !!current;},
   update(now,hidden=document.hidden){
     const s=current;
     if(!s||hidden||s.busy||now<s.next||!s.token)return;
     if(now-s.at>18000){offline('화면을 떠난 동안 함께 여행이 끝났어요. 혼자 계속할 수 있어요.');return;}
     const p=getSelf(),last=s.last;
     if(p.travel)return;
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
