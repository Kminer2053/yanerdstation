// Only a passport walk can have a multiplier. Keep the same set of choices
// on the client, in the shared-room validator and in stored floor transfers.
export const WALK_RATES=Object.freeze([1,2,4]);
export const WALK_METERS_PER_SECOND=2.6;
const key='station-one-mission-speed';
export function createWalkSpeed(storage){
 let rate=1;
 try{
  const saved=Number((storage??globalThis.localStorage)?.getItem(key));
  if(WALK_RATES.includes(saved))rate=saved;
 }catch{}
 return {
  get rate(){return rate;},
  set(value){
   if(!WALK_RATES.includes(value))return;
   rate=value;
   try{(storage??globalThis.localStorage)?.setItem(key,String(rate));}catch{}
  }
 };
}

export function makeWalkControls(speed){
 const groups=[];
 const sync=()=>{
  for(const group of groups){
   for(const button of group.children)button.setAttribute('aria-pressed',String(+button.dataset.walkRate===speed.rate));
  }
 };
 function mount(group){
  groups.push(group);
  for(const rate of WALK_RATES){
   const button=document.createElement('button');
   button.type='button';button.dataset.walkRate=rate;
   button.textContent=rate+'×';
   button.setAttribute('aria-label',rate+'배속');
   button.onclick=()=>{speed.set(rate);sync();};
   group.append(button);
  }
  sync();
 }
 return {mount};
}
