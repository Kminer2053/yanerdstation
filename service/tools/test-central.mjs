import {chromium} from 'playwright';
import {strict as assert} from 'node:assert';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
const url=pathToFileURL(resolve('../Seoul-Central.html')).href;
const browser=await chromium.launch({channel:'chrome',headless:true});
const logs=[],errors=[];
try{
 for(const [width,height,dpr,mobile] of [[1920,1080,1,false],[393,720,3,true]]){
  const p=await browser.newPage({viewport:{width,height},offline:true,deviceScaleFactor:dpr,isMobile:mobile,hasTouch:mobile});
  p.setDefaultTimeout(8500);
  p.on('pageerror',err=>errors.push(err.message));
  p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
  p.on('console',msg=>{if(msg.type()==='error'||/WebGL.*(ERROR|INVALID)/i.test(msg.text()))errors.push(msg.text().slice(0,180))});
  await p.goto(url);
  await p.locator('#load').waitFor({state:'hidden'});
  await p.goto(url+'?qa');
  await p.waitForFunction(()=>window.hallQA?.ready);
  const get=()=>p.evaluate(()=>window.hallQA.stats());
  const bench=()=>p.evaluate(()=>window.hallQA.bench());
  const click=selector=>mobile?p.tap(selector):p.click(selector);
  const initial=await get();
  assert.equal(initial.low,mobile);
  assert.ok(initial.routes.every(Boolean)&&initial.valid&&!initial.scroll);
  await p.waitForTimeout(400);
  await p.screenshot({path:resolve(mobile?'../phone.jpg':'../desktop.jpg'),quality:92});
  await click('#tour');
  const result=await bench();
  assert.ok(result.x>initial.x&&result.touring);
  logs.push({width,height,dpr,mobile,mode:'auto walk',...result});
  await click('#compare');
  const before=await get();
  assert.ok(before.classic&&!before.touring);
  if(!mobile)logs.push({width,height,dpr,mobile,mode:'classic still',...await bench()});
  await click('#compare');const after=await get();assert.ok(!after.classic&&before.x===after.x&&before.z===after.z);
  await click('#next');assert.equal((await get()).current,1);
  await click('[data-mode=night]');assert.equal((await get()).period,'night');
  await click('#next');assert.equal((await get()).current,2);
  await click('[data-mode=noon]');assert.equal((await get()).period,'noon');
  await click('#prev');assert.equal((await get()).current,1);
  await click('#more');await click('[data-quality=full]');await click('#close');assert.equal((await get()).low,false);
  await click('#home');await click('[data-mode=golden]');
  if(!mobile){
   await p.keyboard.down('w');await p.waitForTimeout(400);await p.keyboard.up('w');
   assert.ok((await get()).x>17);await p.keyboard.press('h');await click('#reveal');
  }else{
   await click('#more');await click('[data-quality=eco]');await click('#close');
   const pad=await p.locator('#stick').boundingBox();
   const sx=pad.x+pad.width*.5,sy=pad.y+pad.height*.5;
   const client=await p.context().newCDPSession(p);
   for(const [type,touchPoints] of [['touchStart',[{x:sx,y:sy}]],['touchMove',[{x:sx,y:sy-32}]],['touchEnd',[]]]){
    await client.send('Input.dispatchTouchEvent',{type,touchPoints});
    if(type==='touchMove')await p.waitForTimeout(450);
   }
   assert.ok((await get()).x>17);
   for(const [w,h] of [[320,568],[844,390],[568,320],[667,375],[375,667]]){
    await p.setViewportSize({width:w,height:h});await p.waitForTimeout(220);
    const layout=await p.evaluate(()=>{
      const boxes=['#compare','#more','#stick','nav','#tour','#modes'].map(s=>document.querySelector(s).getBoundingClientRect());
      const fits=boxes.every(b=>b.x>=0&&b.y>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1);
      const overlaps=boxes.some((b,i)=>boxes.slice(i+1).some(a=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top));
      return {fits,overlaps,...(overlaps?{boxes:boxes.map(b=>[b.x,b.y,b.width,b.height])}:{})};
    });
    console.log(w,h,layout);assert.ok(layout.fits&&!layout.overlaps);
   }
  }
  await p.close();
 }
 console.log(JSON.stringify({logs,errors},null,2));assert.deepEqual(errors,[]);
 writeFileSync('../performance.json',JSON.stringify(logs,null,2));
}finally{await browser.close()}
