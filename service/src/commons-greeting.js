// Stage people in the renderer only. The near check, room position and
// camera preference are still the player's own, even if the dialog closes early.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const f=clamp(x,0,1);return f*f*(3-2*f);};
const turn=(from,to,t)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*t;
const directions=[
 ['rail-block','트레인메이츠에서 철도블럭을 받아 보세요.'],
 ['photo-hanjeongseon','철도블럭을 들고 한정선 앞에서 사진을 찍어 보세요.'],
 ['photo-stairs','철도블럭과 함께 선상통로 대계단에서 한 컷 더 남겨 보세요.'],
 ['storyway','스토리웨이에서 구운계란과 사이다를 챙겨 가세요.'],
 ['fourcuts','3층 인생네컷에서 오늘의 여행을 사진으로 남겨 보세요.'],
];
export function greetingLine(seconds,stamps=[],reduced=false){
 const next=directions.find(([stamp])=>!stamps.includes(stamp));
 if(!reduced&&seconds<1.6)return {speaker:'역무원',text:'어서 오세요!'};
 if(!reduced&&seconds<3.4)return {speaker:'나',text:!next?'여권을 다 채웠어요!':stamps.length>1?'다음은 어디로 갈까요?':'어디부터 둘러볼까요?'};
 return {speaker:'역무원',text:next?.[1]||'스탬프 여섯 개를 모두 모으셨네요. 즐거운 여행 되세요!'};
}

export function greetingPair(traveler,guide,seconds,{first=false,reduced=false,blend=1}={}){
 const dx=guide.x-traveler.x,dz=guide.z-traveler.z,d=Math.hypot(dx,dz);
 const facing=d>.01?Math.atan2(dx,-dz):guide.yaw+Math.PI;
 const returning=blend<1;
 const head=reduced?blend:blend*smooth(seconds/.3);
 const body=reduced?blend:blend*smooth(seconds/.73);
 const lens=reduced?blend:blend*smooth(seconds/.95);
 const start=traveler.cameraYaw??traveler.yaw;
 // Three-quarter view over the traveller's shoulder. A more distant
 // guide needs a narrower angle to stay in frame on a portrait phone.
 const yaw=first?facing:facing+clamp(1.17-.2*d,.34,1.05);
 const moving=!returning&&!reduced;
 return [{
   ...traveler,moving:false,
   yaw:turn(traveler.yaw,facing,body),lookYaw:turn(traveler.yaw,facing,head),
   cameraYaw:turn(start,yaw,lens),
   pitch:(traveler.pitch||0)*(1-lens)+(first?0:-.23)*lens,
   pose:moving&&seconds>=1.6&&seconds<2.47?'bow':'idle',
   talking:moving&&seconds>=1.74&&seconds<3.19,
   greetingDistance:4.85,
  },{
   ...guide,yaw:turn(guide.yaw,facing+Math.PI,body),lookYaw:turn(guide.yaw,facing+Math.PI,head),
   pose:moving&&seconds>=.29&&seconds<1.56?'wave':'idle',
   talking:moving&&((seconds>.22&&seconds<1.4)||(seconds>=3.4&&seconds<5.85)),
  }];
}

export function createGreeting({world,dialog,name,speaker,line}){
 const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 let chat=null;
 function caption(t){
   const cue=greetingLine(t,chat.stamps,motion?.matches);
   if(cue.text===line.textContent&&cue.speaker===speaker.textContent)return;
   speaker.textContent=cue.speaker;
   line.textContent=cue.text;
 }
 return {
   open(place,time,stamps){
     chat={id:place.id,start:time,first:!!world.graphics?.first,stamps,closed:null};
     name.textContent=place.name;
     caption(0);
     dialog.showModal();
     world.invalidate();
   },
   stop(){
     chat=null;
     if(dialog.open)dialog.close();
   },
   stage(people,time){
     if(!chat)return false;
     const guideIndex=people.findIndex(p=>p.npcRole==='staff'&&p.id===chat.id);
     if(guideIndex<1||people[0].inTransit){
       this.stop();
       return false;
     }
     const reduced=!!motion?.matches;
     if(!dialog.open){
       chat.closed??=time;
       if(reduced||time-chat.closed>=.55||people[0].moving||dialog.ownerDocument?.querySelector('dialog[open]')){
         chat=null;
         world.invalidate();
         return false;
       }
     }
     const seconds=Math.max(0,(chat.closed??time)-chat.start);
     const blend=chat.closed===null?1:1-smooth((time-chat.closed)/.55);
     if(dialog.open)caption(seconds);
     [people[0],people[guideIndex]]=greetingPair(people[0],people[guideIndex],seconds,{first:chat.first,reduced,blend});
     return chat.closed!==null||(!reduced&&seconds<6.3);
   }
 };
}
