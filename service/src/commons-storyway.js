// Official listings are the supported app handoff. Do not invent a custom
// URI scheme or rely on a timeout to guess whether the app is installed.
export const listings={
 ios:'https://apps.apple.com/kr/app/%EC%8A%A4%ED%86%A0%EB%A6%AC%EC%9B%A8%EC%9D%B4%ED%94%8C%EB%9F%AC%EC%8A%A4/id6459728587',
 android:'https://play.google.com/store/apps/details?id=com.korailretail.happyrail'
};
const menu={
 'rail-block':{title:'철도블럭 더 알아보기',note:'스토리 쇼핑에서 열차와 역을 본뜬 철도 굿즈를 둘러보세요.',label:'스토리 쇼핑 둘러보기',url:'https://plus.storyway.co.kr/shopping/'},
 'storyway-set':{title:'스토리웨이 더 알아보기',note:'스토리 오더에서 편의점을 선택해 역 안의 매장과 상품을 살펴보세요.',label:'스토리 오더 둘러보기',url:'https://plus.storyway.co.kr/smartorder/'}
};
export function phoneStore({userAgent='',platform='',maxTouchPoints=0}={}){
 if(/Android/i.test(userAgent))return 'android';
 if(/iPhone|iPad|iPod/i.test(userAgent)||(platform==='MacIntel'&&maxTouchPoints>1))return 'ios';
 return '';
}
function external(a,url){
 a.href=url;
 a.target='_blank';
 a.rel='noopener noreferrer';
}
export function storywayLink(item){
 const entry=menu[item],device=phoneStore(globalThis.navigator);
 const a=document.createElement('a');
 a.className='storyway-plus-link';
 a.textContent='스토리웨이플러스에서 더 알아보기';
 a.dataset.item=item;
 external(a,listings[device]||entry.url);
 const target=device==='ios'?'App Store':device==='android'?'Google Play':'앱 QR 코드와 공식 메뉴';
 a.setAttribute('aria-label',entry.title+' · 스토리웨이플러스 '+target);
 if(!device){
  a.setAttribute('aria-haspopup','dialog');
  a.setAttribute('aria-controls','storyway-plus');
  a.addEventListener('click',event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
   event.preventDefault();
   const dialog=document.getElementById('storyway-plus');
   const find=selector=>dialog.querySelector(selector);
   find('h2').textContent=entry.title;
   find('.plus-note').textContent=entry.note;
   for(const [key,url] of Object.entries(listings))external(find('[data-store="'+key+'"]'),url);
   const action=find('.plus-web');action.textContent=entry.label+' ↗';external(action,entry.url);
   dialog.showModal();
  });
 }
 return a;
}
