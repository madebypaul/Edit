// Fingers, a pen with a palm on the glass, and speed.
import {createRequire} from 'module';const {chromium}=createRequire(import.meta.url)('playwright');
const b=await chromium.launch();let bad=0;const ok=(n,c,x='')=>{if(!c)bad++;console.log(c?'ok ':'BAD',n,c?'':x)};
const p=await b.newPage({viewport:{width:800,height:900},hasTouch:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8123/?v=draw');await p.waitForTimeout(400);const f=p.frames()[1];
const r=await f.evaluate(async()=>{const art=document.getElementById('art'),box=art.getBoundingClientRect(),out={};art.setPointerCapture=()=>{};
 const ev=(t,id,type,x,y,o={})=>art.dispatchEvent(new PointerEvent(t,{pointerId:id,pointerType:type,clientX:box.left+x,clientY:box.top+y,bubbles:true,cancelable:true,pressure:.6,button:t=='pointermove'?-1:0,...o}));
 const stroke=(id,type,y,o)=>{ev('pointerdown',id,type,50,y,o);for(let i=1;i<20;i++)ev('pointermove',id,type,50+i*10,y+(i%2)*9);ev('pointerup',id,type,240,y,o)};
 const wait=n=>new Promise(r=>setTimeout(r,n)),dark=(x0=40,y0=0,w=230,h=400)=>{const c=art,k=c.width/box.width,d=c.getContext('2d').getImageData(x0*k,y0*k,w*k,h*k).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>40)n++;return n};
 stroke(1,'touch',100);await wait(60);out.finger=dark();
 ev('pointerdown',2,'touch',100,200);ev('pointerdown',3,'touch',160,200);ev('pointerup',2,'touch',100,200);ev('pointerup',3,'touch',160,200);await wait(60);out.twoTap=dark();
 ev('pointerdown',2,'touch',100,200);ev('pointerdown',3,'touch',160,200);ev('pointerdown',4,'touch',190,200);for(const i of[2,3,4])ev('pointerup',i,'touch',100,200);await wait(60);out.threeTap=dark();
 ev('pointerdown',5,'touch',300,350);ev('pointermove',5,'touch',310,352);stroke(9,'pen',200);ev('pointerup',5,'touch',310,352);await wait(60);out.penOverPalm=dark(40,180,230,50);
 const was=dark();stroke(6,'touch',300);await wait(60);out.fingerAfterPen=dark()-was;
 document.getElementById('finger').click();stroke(6,'touch',300);await wait(60);out.fingerOn=dark()-was;
 stroke(9,'pen',200,{button:5});await wait(60);out.flip=dark(40,180,230,50);
 const raf=[];for(let i=0;i<60;i++)stroke(20,'mouse',20+i*5);const t0=performance.now();ev('pointerdown',21,'mouse',10,10);for(let i=0;i<40;i++){for(let k=0;k<25;k++)ev('pointermove',21,'mouse',10+((i*25+k)*7)%600,10+((i*25+k)*3)%380);const a=performance.now();await new Promise(requestAnimationFrame);raf.push(performance.now()-a)}ev('pointerup',21,'mouse',10,10);out.ms=Math.round((performance.now()-t0)/40);return out});
console.log(JSON.stringify(r));ok('finger draws',r.finger>200);ok('two fingers undo',r.twoTap==0);ok('three fingers redo',r.threeTap==r.finger);ok('pen beats palm',r.penOverPalm>200);ok('fingers stop after pen',r.fingerAfterPen==0);ok('finger switch',r.fingerOn>200);ok('pen eraser end',r.flip<r.penOverPalm*.3);ok('speed',r.ms<25,r.ms);ok('errors',!errs.length,errs.join('|'));
console.log('bad',bad);await b.close();
