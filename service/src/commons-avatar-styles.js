// Shared, DOM-free identities for the client and presence validation.
export const AVATAR_IDS=Object.freeze(['child-boy','child-girl','adult-man','adult-woman','elder-man','elder-woman']);
export const DEFAULT_AVATAR_ID='adult-woman';
export const AVATAR_STYLES=Object.freeze({
 'child-boy':Object.freeze({name:'어린이 · 남',height:.74,width:.88,head:1.14,skin:'#e9b58f',hair:'#50392e',hairStyle:'crop',coat:'#e89c3d',shirt:'#fff4d9',trousers:'#456a91',shoes:'#f1f4e9',bag:'#4f8eae',backpack:true}),
 'child-girl':Object.freeze({name:'어린이 · 여',height:.72,width:.86,head:1.15,skin:'#efc1a0',hair:'#382d2e',hairStyle:'pigtails',coat:'#9674bd',shirt:'#fff4e6',trousers:'#575e7f',shoes:'#f3ddbd',bag:'#eaa4b6',skirt:true,backpack:true}),
 'adult-man':Object.freeze({name:'성인 · 남',height:1.02,width:1.04,head:1,skin:'#c89470',hair:'#352e29',hairStyle:'swept',coat:'#3e7e7a',shirt:'#f0e5d2',trousers:'#344453',shoes:'#293438',bag:'#ce9c52',luggage:true}),
 'adult-woman':Object.freeze({name:'성인 · 여',height:.96,width:.94,head:1.02,skin:'#e7b18d',hair:'#302d31',hairStyle:'bob',coat:'#bf6d60',shirt:'#fff0d9',trousers:'#394453',shoes:'#ebd5bb',bag:'#6f657e',luggage:true}),
 'elder-man':Object.freeze({name:'어르신 · 남',height:.94,width:1.06,head:1.02,skin:'#d7a887',hair:'#c4c4bb',hairStyle:'balding',coat:'#9b9274',shirt:'#ecdfc5',trousers:'#59646a',shoes:'#493c31',bag:'#8c6049',glasses:true,moustache:true,stoop:.06}),
 'elder-woman':Object.freeze({name:'어르신 · 여',height:.89,width:.97,head:1.04,skin:'#e1b291',hair:'#d6d2c8',hairStyle:'bun',coat:'#a789a5',shirt:'#fff0d8',trousers:'#5e6268',shoes:'#5a4440',bag:'#ba795b',glasses:true,skirt:true,handbag:true,stoop:.035}),
});
// Immutable field order for the v1 wardrobe. 0 inherits the base traveller.
// Only indices into these lists travel between peers, never free text or URLs.
const clothes=['#ecdfbf','#fff9ef','#e8a339','#b84f37','#ce839c','#75599e','#5e98ba','#246e64','#586444','#243d60','#363333','#966048'];
export const WARDROBE=Object.freeze({
  hairStyle:['crop','swept','bob','bun','pigtails','balding'],
  hair:['#231f22','#47302b','#8d4c34','#bb894f','#cfbd95','#99918d','#eee9de','#796587'],
  skin:['#f5c9a7','#e9b58f','#cf9671','#b77b54','#895939','#60382a'],
  glasses:[false,true], moustache:[false,true],
  coat:clothes,shirt:clothes,skirt:[false,true],trousers:clothes,shoes:clothes,
  carry:['none','luggage','backpack','handbag'],bag:clothes,
  hat:['none','cap','beanie'],scarf:[false,true],accent:clothes
});
const fields=Object.keys(WARDROBE);
const record=/^([a-z-]+)~1([0-9a-c]+)$/;
export function validTraveler(id){
  if(AVATAR_IDS.includes(id))return true;
  if(typeof id!=='string'||id.length>32)return false;
  const m=record.exec(id);
  return !!m&&m[0]===id&&AVATAR_IDS.includes(m[1])&&m[2].length===fields.length&&
    fields.every((k,i)=>parseInt(m[2][i],16)<=WARDROBE[k].length);
}
export const baseTraveler=id=>validTraveler(id)?id.split('~')[0]:DEFAULT_AVATAR_ID;
export function wardrobeChoices(id){
  const code=validTraveler(id)?id.split('~1')[1]:'';
  return Object.fromEntries(fields.map((k,i)=>[k,code?parseInt(code[i],16):0]));
}
export function dressTraveler(id,choices){
  const code=fields.map(k=>{
    const i=choices[k];return (Number.isInteger(i)&&i>=0&&i<=WARDROBE[k].length?i:0).toString(16);
  }).join('');
  return baseTraveler(id)+(/^0+$/.test(code)?'':'~1'+code);
}
const styles=new Map();
export function avatarStyle(person={}){
  const id=person.character;
  if(person.npcRole!=='staff'&&styles.has(id))return styles.get(id);
  const base=baseTraveler(id),preset=AVATAR_STYLES[base];
  const carry=preset.backpack?'backpack':preset.handbag?'handbag':preset.luggage?'luggage':'none';
  const style={carry,accent:preset.bag,hat:'none',scarf:false,glasses:false,moustache:false,skirt:false,...preset};
  if(person.npcRole==='staff')return {...style,height:base==='adult-woman'?.97:1.02,width:.98,coat:'#233d60',shirt:'#f1f2e7',trousers:'#233347',shoes:'#17242f',luggage:false,backpack:false,handbag:false,skirt:false,glasses:false,staff:true};
  if(!validTraveler(id))return avatarStyle({character:DEFAULT_AVATAR_ID});
  const choices=wardrobeChoices(id);
  for(const k of fields)if(choices[k])style[k]=WARDROBE[k][choices[k]-1];
  for(const key of ['backpack','handbag','luggage'])style[key]=style.carry===key;
  if(styles.size>=128)styles.delete(styles.keys().next().value);
  styles.set(id,Object.freeze(style));
  return style;
}
