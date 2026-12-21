import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPassport} from '../src/commons-passport.js';
import {phoneStore,listings} from '../src/commons-storyway.js';
import {emptyGame,GAME_STAMPS} from '../src/commons-game-core.js';
assert.equal(phoneStore({userAgent:'iPhone OS 18'}),'ios');
assert.equal(phoneStore({userAgent:'Macintosh',platform:'MacIntel',maxTouchPoints:5}),'ios');
assert.equal(phoneStore({userAgent:'Mozilla/5.0 (Linux; Android 14)'}),'android');
assert.equal(phoneStore({userAgent:'Macintosh',platform:'MacIntel'}),'');
assert.equal(new URL(listings.ios).host,'apps.apple.com');
assert(listings.ios.endsWith('/id6459728587'));
assert.equal(new URL(listings.android).searchParams.get('id'),'com.korailretail.happyrail');
const element=()=>({
 children:[],dataset:{},style:{},attributes:{},
 setAttribute(k,v){this.attributes[k]=v;},addEventListener(){},
 append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}
});
const old=globalThis.document,nodes={};
const byId=id=>(nodes[id]??=element());
globalThis.document={createElement:element,getElementById:byId};
try{
 const places=GAME_STAMPS.map(stamp=>({stamp,id:stamp,requires:stamp.startsWith('photo-')?'rail-block':undefined}));
 const passport=createPassport({places});
 const render=state=>passport.render({state,mode:'walk',moveLabel:'경로 따라 걷기'});
 const cards=()=>byId('mission-list').children;
 const controls=i=>cards()[i].children[1].children;
 const next=()=>cards().filter(c=>c.className.includes('is-next')).map(c=>c.dataset.stamp);
 const find=(i,cls)=>controls(i).find(c=>c.className===cls);
 const state=emptyGame();render(state);
 assert.deepEqual(cards().map(c=>c.dataset.stamp),GAME_STAMPS);
 assert.deepEqual(next(),['briefing']);
 for(const card of cards()){
  const img=card.children[0].children[0];
  assert(readFileSync(new URL('../public'+img.src,import.meta.url),'utf8').includes('viewBox="0 0 120 120"'));
 }
 assert.deepEqual(cards().flatMap((_,i)=>find(i,'storyway-plus-link')?.dataset.item||[]),['rail-block','storyway-set']);
 assert.equal(find(2,'mission-tip').href,'#course-rail-block');
 state.stamps=['storyway','rail-block'];state.inventory=['rail-block','storyway-set'];state.heldItem='storyway-set';render(state);
 assert.equal(find(3,'mission-tip').textContent,'가방에서 철도블럭 꺼내기');
 assert.deepEqual(next(),['briefing']);
 state.stamps.push('briefing');state.heldItem='rail-block';render(state);
 assert.equal(find(2,'mission-tip'),undefined);assert.deepEqual(next(),['photo-hanjeongseon']);
 state.stamps=[...GAME_STAMPS];render(state);assert.deepEqual(next(),[]);
 assert.equal(byId('passport-stamps').children.filter(c=>c.className.includes('complete')).length,6);
 assert.equal(byId('passport-progress').textContent,'6 / 6');
 console.log('PASS 여권 그림 6종, 순서 변경, 사진 조건, 완주, 공식 앱 연결');
}finally{if(old===undefined)delete globalThis.document;else globalThis.document=old;}
