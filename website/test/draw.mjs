import {createRequire} from 'module';const {chromium}=createRequire('/')('playwright');import fs from 'fs';
const b=await chromium.launch();let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok ':'BAD',n,c?'':x)};
for(const [w,h,cs] of [[1280,860,'light'],[390,844,'dark']]){const c=await b.newContext({viewport:{width:w,height:h},colorScheme:cs,permissions:['clipboard-read','clipboard-write'],acceptDownloads:true}),p=await c.newPage(),errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>m.type()=='error'&&errs.push(m.text()));
await p.goto('http://localhost:8099/draw');await p.waitForTimeout(500);
await p.setInputFiles('#file','public/img/plate.jpg');await p.waitForTimeout(500);const r=await p.evaluate(()=>{const r=document.getElementById('art').getBoundingClientRect();return[r.left,r.top,r.width,r.height]});
await p.mouse.click(r[0]+r[2]*.3,r[1]+r[3]*.4);await p.keyboard.type('crop this out');await p.keyboard.press('Enter');
await p.click('[data-id=cover]');await p.mouse.move(r[0]+r[2]*.6,r[1]+r[3]*.6);await p.mouse.down();await p.mouse.move(r[0]+r[2]*.8,r[1]+r[3]*.7,{steps:5});await p.mouse.up();
await p.click('#copy');await p.waitForFunction(()=>!/Getting/.test(document.getElementById('note').textContent),null,{timeout:15000});ok(w+' copy',/Copied/.test(await p.textContent('#note')),await p.textContent('#note'));const t=await p.evaluate(async()=>(await navigator.clipboard.read())[0].types.join());ok(w+' picture copied',/png/.test(t),t);
const [d]=await Promise.all([p.waitForEvent('download',{timeout:15000}),p.click('#save')]);await d.saveAs('shots/dw-save.jpg');ok(w+' save',fs.statSync('shots/dw-save.jpg').size>20000);
await p.reload();await p.waitForTimeout(900);const has=await p.evaluate(()=>{const c=document.getElementById('art'),d=c.getContext('2d').getImageData(c.width*.7,c.height*.65,1,1).data;return [...d].join()});ok(w+' still there after reload',has=='0,0,0,255',has);
ok(w+' side',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=0);ok(w+' errors',!errs.length,errs.slice(0,3).join('|'));
await p.goto('http://localhost:8099/');await p.waitForTimeout(400);ok(w+' link from home',await p.isVisible('#todraw'));ok(w+' home side',await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=0);await c.close()}
console.log('bad',bad);await b.close();
