import {storywayLink} from './commons-storyway.js';
// The passport only reads earned stamps. Travel, rewards and photos still go
// through the same actions, independently of network reconnections.
const courses=[
 {stamp:'briefing',place:'staff-center',short:'안내센터',name:'맞이방 안내센터',
  task:'말 걸기',before:'역무원 앞에서 ',after:'를 눌러요.',arrival:'역무원에게 말을 걸어 보세요.'},
 {stamp:'rail-block',short:'철도블럭',name:'트레인메이츠',
  task:'소품 받기',before:'',after:'를 눌러 철도블럭을 챙겨요.',arrival:'소품 받기를 눌러 철도블럭을 챙겨요.'},
 {stamp:'photo-hanjeongseon',short:'한정선',name:'한정선 매장 앞',
  task:'인증샷',before:'철도블럭을 들고 ',after:'을 찍어요.'},
 {stamp:'photo-stairs',short:'대계단',name:'선상통로 대계단',
  task:'인증샷',before:'계단 앞에서 철도블럭과 ',after:'을 찍어요.'},
 {stamp:'storyway',place:'storyway-center',short:'간식',name:'스토리웨이',
  task:'소품 받기',before:'',after:'로 구운 계란과 사이다를 받아요.',arrival:'소품 받기를 눌러 구운란사이를 받아요.'},
 {stamp:'fourcuts',short:'인생네컷',name:'인생네컷',
  task:'네컷사진 찍기',before:'캐릭터나 셀카로 ',after:'에 도전해요.',arrival:'네컷사진 찍기를 눌러 캐릭터나 셀카로 촬영하세요.'}
];
const $=id=>document.getElementById(id);
const art=stamp=>'/assets/commons/passport/'+stamp+'.svg';
function element(tag,cls,text){
 const node=document.createElement(tag);node.className=cls;
 if(text!==undefined)node.textContent=text;
 return node;
}
function picture(stamp){
 const img=element('img','stamp-picture');
 img.alt='';img.src=art(stamp);img.width=img.height=96;
 return img;
}
export function createPassport({places,goTo,closePanels,openBag,onNotice}){
 const book=$('passport-panel'),list=$('mission-list'),stamps=$('passport-stamps');
 let recommended=0;
 function showCourse(index,focus=false){
  const card=list.children[index];
  if(!card||!book.open)return;
  if(focus)card.focus({preventScroll:true});
  const target=card.getBoundingClientRect().top-list.getBoundingClientRect().top+list.scrollTop;
  list.scrollTop=Math.max(0,target-5);
  for(let i=0;i<list.children.length;i++){
   list.children[i].classList.toggle('is-selected',focus&&i===index);
   stamps.children[i].setAttribute('aria-pressed',String(i===index&&(focus||book.dataset.finished!=='true')));
  }
 }
 function open(){
  book.hidden=false;
  if(!book.open)book.showModal();
  showCourse(recommended);
 }
 function close(){if(book.open)book.close();book.hidden=true;}
 book.addEventListener('close',()=>{if(!book.open)book.hidden=true;});
 // Browser-native Escape, focus return and backdrop dismissal.
 book.addEventListener('click',e=>{
  if(e.target!==book)return;
  const b=book.getBoundingClientRect();
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)close();
 });
 function render({state,busy,mode,moveLabel}){
  const done=state.stamps.length,total=courses.length,finished=done===total;
  recommended=finished?0:courses.findIndex(c=>!state.stamps.includes(c.stamp));
  const next=courses[recommended];
  const count=done+' / '+total;
  $('passport-progress').textContent=count;
  $('passport-fill').style.width=done/total*100+'%';
  const caption=finished?'서울역 여행 완주!':next.name+' · '+next.task;
  $('passport-caption').textContent=caption;
  $('passport-hud-open').setAttribute('aria-label','서울역 여행 여권 열기, 스탬프 '+count+', '+caption);
  const icon=$('passport-hud-icon'),url=art(next.stamp);
  if(icon.getAttribute?.('src')!==url)icon.src=url;
  $('passport-mode').textContent=finished?'여섯 곳의 추억을 모았어요':('다음 코스  ·  '+next.name);
  $('stamp-title').textContent=finished?'서울역 여행 완주!':'여행 스탬프';
  $('stamp-count').textContent=count;
  $('stamp-track').style.setProperty?.('--earned',done/total*100+'%');
  $('passport-hint').textContent=finished?'스탬프를 눌러 다시 찾아가 보세요.':'스탬프를 눌러 장소별 미션을 확인하세요.';
  book.dataset.finished=String(finished);
  stamps.replaceChildren();list.replaceChildren();
  courses.forEach((c,i)=>{
   const {stamp,short,name,task}=c;
   const place=places.find(p=>p.id===(c.place||stamp))||places.find(p=>p.stamp===stamp);
   const complete=state.stamps.includes(stamp),upNext=!finished&&i===recommended;
   const status=complete?' complete':upNext?' is-next':'';
   const chip=element('button','passport-stamp'+status);
   chip.dataset.stamp=stamp;chip.type='button';
   chip.setAttribute('aria-label',(i+1)+'번 '+name+(complete?', 스탬프 완료':upNext?', 다음':'')+', 설명 보기');
   chip.setAttribute('aria-controls','course-'+stamp);
   chip.setAttribute('aria-pressed',String(upNext));
   const print=element('span','stamp-print');
   print.append(picture(stamp));
   chip.append(print,element('span','stamp-name',short));
   chip.addEventListener('click',()=>showCourse(i,true));stamps.append(chip);
   const card=element('article','mission-card'+status);
   card.id='course-'+stamp;card.dataset.stamp=stamp;card.tabIndex=-1;
   const tile=element('div','mission-art');
   const view=element('img','mission-view');
   view.alt='';view.width=360;view.height=270;view.loading='lazy';view.decoding='async';
   view.src='/assets/commons/passport/'+stamp+'.webp';
   view.addEventListener('error',()=>{view.hidden=true});
   tile.append(picture(stamp),view,element('span','mission-number',String(i+1).padStart(2,'0')));
   const content=element('div','mission-content'),heading=element('h3','mission-heading');
   heading.append(element('span','mission-floor',place?.floor==='3F'?'3층':'2층'),element('span','mission-title',name));
   if(upNext||complete)heading.append(element('span','mission-status',complete?'완료':'다음'));
   const copy=element('p','mission-copy');
   copy.append(element('span','',c.before),element('strong','',task),element('span','',c.after));
   content.append(heading,copy);
   const needsBlock=place?.requires==='rail-block';
   const hasBlock=state.inventory.includes('rail-block'),held=state.heldItem==='rail-block';
   if(needsBlock&&!held&&!complete){
    const hint=element(hasBlock?'button':'a','mission-tip',hasBlock?'가방에서 철도블럭 꺼내기':'02 철도블럭 먼저 받기');
    if(hasBlock){hint.type='button';hint.addEventListener('click',openBag);}
    else{
     hint.href='#course-rail-block';
     hint.addEventListener('click',event=>{event.preventDefault();showCourse(courses.findIndex(v=>v.stamp==='rail-block'),true);});
    }
    content.append(hint);
   }
   if(stamp==='rail-block'||stamp==='storyway')content.append(storywayLink(stamp==='storyway'?'storyway-set':stamp));
   const button=element('button','mission-go',moveLabel);
   button.dataset.mode=mode;button.type='button';button.disabled=!place||busy;
   button.setAttribute('aria-label',(place?.name||name)+' · '+moveLabel);
   button.addEventListener('click',async()=>{
    closePanels();
    if(await goTo(place))onNotice(c.arrival||'철도블럭을 손에 들고 인증샷을 눌러 주세요.');
   });
   content.append(button);card.append(tile,content);list.append(card);
  });
 }
 return {open,close,render};
}
