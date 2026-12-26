import assert from 'node:assert/strict';
import {createAdventureUI} from '../src/commons-adventure.js';
import {walkIndex} from '../src/commons-core.js';
import {createDestinationPreference} from '../src/commons-navigation.js';
const original=Object.fromEntries(['document','window','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
const all=[],byId=new Map(),saved=new Map(),storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};let doc;
const contains=(node,child)=>node===child||node.children.some(n=>contains(n,child));
function element(tag='div'){
 const e={tagName:tag,children:[],dataset:{},style:{setProperty(){}},attributes:{},hidden:false,disabled:false,replacements:0,listeners:new Map(),
  setAttribute(k,v){this.attributes[k]=String(v);},append(...children){for(const child of children)child.parent=this;this.children.push(...children);},prepend(...children){this.children.unshift(...children);},
  querySelector(selector){return selector.startsWith('#')?doc.getElementById(selector.slice(1)):null;},
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(child=>child!==this);},
  replaceChildren(...children){if(this.children.some(n=>contains(n,doc.activeElement)))doc.activeElement=null;this.children=children;this.replacements++;},
  addEventListener(name,fn){this.listeners.set(name,fn);},focus(){doc.activeElement=this;},showModal(){this.open=true;},close(){this.open=false;this.listeners.get('close')?.();},
 };all.push(e);return e;
}
const documentEvents=new EventTarget();
doc={body:element('body'),activeElement:null,getElementById(id){if(!byId.has(id))byId.set(id,element());return byId.get(id);},createElement:element,querySelectorAll:s=>s==='[data-character]'?all.filter(e=>e.dataset.character):[],querySelector:()=>null,addEventListener:documentEvents.addEventListener.bind(documentEvents),removeEventListener:documentEvents.removeEventListener.bind(documentEvents)};
globalThis.document=doc;globalThis.window=new EventTarget();Object.defineProperty(globalThis,'localStorage',{value:storage,writable:true,configurable:true});
const modeStore=new Map(),preferences={getItem:key=>modeStore.get(key),setItem:(key,value)=>modeStore.set(key,value)},destination=createDestinationPreference(preferences),visits=[],notices=[];
const places=[
 {id:'staff-center',name:'서울역 안내센터',kind:'staff',floor:'2F',point:[0,0,0],radius:1},
 {id:'rail-block',name:'TRAIN MATES',kind:'claim',item:'rail-block',stamp:'rail-block',floor:'2F',point:[2,0,0],radius:1}
];
const indexes={'2F':walkIndex({step:2,points:places.map(p=>p.point),floors:['2F','2F'],edges:[[1],[0]],pointIds:['a','b']},[],'2F')};
const self={character:'adult-woman',x:0,z:0,floor:'2F'};
const open=()=>createAdventureUI({self,places,indexes,world:{invalidate(){}},clearInput(){},
 goTo:async place=>{visits.push([place.id,destination.mode]);return destination.mode!=='route';},
 getDestinationMode:()=>destination.mode,onNotice:message=>notices.push(message),storage});
let ui=open();
try{
 const list=byId.get('mission-list'),bag=byId.get('bag-items');
 const button=list.children[0].children[1].children.at(-1),replacements=list.replacements,bagReplacements=bag.replacements;
 button.focus();
 for(let i=0;i<4;i++){
  ui.update({available:true,people:[self,{id:'visitor'+i}],time:i});
  ui.refreshDestinationMode();
 }
 assert.equal(list.children[0].children[1].children.at(-1),button,'peer updates preserve the mission button');
 assert.equal(doc.activeElement,button);
 assert.equal(list.replacements,replacements);assert.equal(bag.replacements,bagReplacements);
 assert.equal(byId.get('passport-progress').textContent,'0 / 6');
 const firstMission=()=>list.children[0].children[1].children.at(-1),firstBag=()=>bag.children[0].children[1].children.at(-1);
 assert.equal(destination.mode,'walk');assert.equal(firstMission().textContent,'경로 따라 걷기');assert.equal(firstBag().textContent,'경로 따라 걷기');await firstMission().listeners.get('click')();
 destination.set('teleport');ui.refreshDestinationMode();assert.equal(createDestinationPreference(preferences).mode,'teleport');assert.equal(firstMission().textContent,'순간이동');assert.equal(firstBag().textContent,'순간이동');await firstMission().listeners.get('click')();await firstBag().listeners.get('click')();
 destination.set('route');ui.refreshDestinationMode();assert.equal(createDestinationPreference(preferences).mode,'route');assert.equal(firstMission().textContent,'경로 표시');assert.equal(firstBag().textContent,'경로 표시');
 const noticeCount=notices.length;await firstMission().listeners.get('click')();await firstBag().listeners.get('click')();assert.equal(notices.length,noticeCount,'previewing a path must not show an arrival notice');
 assert.deepEqual(visits,[['staff-center','walk'],['staff-center','teleport'],['rail-block','teleport'],['staff-center','route'],['rail-block','route']]);
 // Trigger real local interactions, then recreate the UI with the same
 // session store. A new connection does not replace or duplicate the stamps.
 const interact=()=>byId.get('nearby-action').listeners.get('click')();
 await interact();
 assert.equal(byId.get('staff-dialog').open,true);
 assert.equal(byId.get('passport-progress').textContent,'1 / 6');
 byId.get('staff-dialog').close();
 self.x=2;ui.update({available:true,people:[self],time:5});
 await interact();
 assert.equal(byId.get('reward-dialog').open,true);
 assert.equal(byId.get('passport-progress').textContent,'2 / 6');
 assert.equal(byId.get('held-label').hidden,false);
 assert.equal(self.heldItem,'rail-block');
 byId.get('reward-dialog').close();
 await firstBag().listeners.get('click')();
 assert.equal(self.heldItem,'');assert.equal(byId.get('held-label').hidden,true);
 await firstBag().listeners.get('click')();
 assert.equal(self.heldItem,'rail-block');
 const game=JSON.parse(saved.get('station-one-solo-passport'));
 assert.deepEqual(game.stamps,['briefing','rail-block']);
 assert.deepEqual(game.inventory,['rail-block']);assert.equal(game.heldItem,'rail-block');
 ui.dispose();self.heldItem='';ui=open();
 assert.deepEqual(ui.getState(),game);
 assert.equal(byId.get('passport-progress').textContent,'2 / 6');
 assert.equal(self.heldItem,'rail-block');
 ui.update({available:true,people:[self],time:6});await interact();
 assert.deepEqual(ui.getState().stamps,game.stamps);
 console.log('PASS: public journey UI preserves focus, movement preference, staff dialogue, rewards, equipment and the per-tab passport.');
}finally{ui.dispose();for(const [key,descriptor]of Object.entries(original))if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}
