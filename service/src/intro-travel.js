// Only the chosen still is requested. The introduction never starts a 3D scene.
const figure = document.getElementById('trip-view');
const photo = figure.querySelector('img');
const caption = figure.querySelector('figcaption span');
const buttons = [...document.querySelectorAll('#travel .look')];
const descriptions = {
  hall: photo.alt,
  stairs: '서울역 선상통로 계단의 3층 안내 표지 앞에서 철도블럭을 들고 포즈를 취하는 여행자',
  storyway: '서울역 스토리웨이 앞에서 구운 계란과 사이다를 들고 인사하는 여행자',
};
let intent=0;
for(const button of buttons){
  button.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
    event.preventDefault();
    event.stopPropagation();
    const step=event.key==='ArrowLeft'?-1:1;
    const next=buttons[(buttons.indexOf(button)+step+buttons.length)%buttons.length];
    next.focus();
    next.click();
  });
  button.addEventListener('click',async()=>{
    const turn=++intent;
    figure.removeAttribute('aria-busy');
    if(button.getAttribute('aria-pressed')==='true'){
      caption.textContent=button.querySelector('small').textContent;
      return;
    }
    const name=button.dataset.scene;
    const url='/media/intro/travel-'+name;
    const next=new Image();
    next.sizes=photo.sizes;
    next.srcset=url+'-sm.webp 768w, '+url+'.webp 1520w';
    next.src=url+'.webp';
    figure.setAttribute('aria-busy','true');
    try{
      await next.decode();
      if(turn!==intent)return;
      photo.srcset=next.srcset;
      photo.src=next.src;
      photo.alt=descriptions[name];
      for(const item of buttons)item.setAttribute('aria-pressed',String(item===button));
      caption.textContent=button.querySelector('small').textContent;
    }catch{
      if(turn===intent)caption.textContent='사진을 불러오지 못했습니다. 장면을 다시 선택해 주세요.';
    }finally{
      if(turn===intent)figure.removeAttribute('aria-busy');
    }
  });
}
