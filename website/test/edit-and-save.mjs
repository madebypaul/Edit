import {start} from './open.mjs';import fs from 'fs';let bad=0;const ok=(n,v,x='')=>{if(!v)bad++;console.log(v?'ok  ':'FAIL',n,x)};
const {b,p,errs,open,say,drag,at}=await start({acceptDownloads:true});await open('canoe.jpg');await p.waitForTimeout(400);
const S=()=>p.evaluate(()=>JSON.parse(JSON.stringify(__edit.S())));
// screen matches saved file
const same=async n=>{const d=await p.evaluate(async()=>{__edit.sel=null;__edit.draw();const v=document.getElementById('view'),f=__edit.finish(__edit.S());const L=__edit.look(),s=__edit.S();const m=await import('/js/engine.js');const[W,H]=m.size(s),A=m.outer(s);const x=L.x+A.x*W*L.k,y=L.y+A.y*H*L.k,w=A.w*W*L.k,h=A.h*H*L.k;const c=m.make(120,120),g=c.getContext('2d'),c2=m.make(120,120),g2=c2.getContext('2d');g.imageSmoothingQuality=g2.imageSmoothingQuality='high';g.drawImage(v,x+2,y+2,w-4,h-4,0,0,120,120);g2.drawImage(f,0,0,120,120);const a=g.getImageData(0,0,120,120).data,b=g2.getImageData(0,0,120,120).data;let t=0;for(let i=0;i<a.length;i++)t+=Math.abs(a[i]-b[i]);return [t/a.length,f.width,f.height]});ok('screen = file: '+n,d[0]<5,d[0].toFixed(2)+' '+d.slice(1))};
await same('plain');await say('golden and square');await same('golden square');ok('square',(await S()).crop.w<.7);
await say('rotate left');await same('turned');await say('flip');await same('flipped');await say('straighten 7');await same('tilted');await say('write "HI THERE" at the bottom');await same('text');ok('text upright',Math.abs((((await S()).items[0].a)%360+360)%360-(await p.evaluate(()=>(__edit.upright(__edit.S())%360+360)%360)))<.1);
await say('fit in a story with a blurred border');await same('framed');
// undo all / redo all
const last=JSON.stringify(await S());for(let i=0;i<20;i++)await p.keyboard.press('Escape'),await p.evaluate(()=>document.getElementById('undo').click());ok('undo to start',(await S()).items.length===0&&(await S()).rot===0);for(let i=0;i<20;i++)await p.evaluate(()=>document.getElementById('redo').click());ok('redo to end',JSON.stringify(await S())===last);
// text drag, scale, delete
await say('reset');await say('write "MOVE ME" in the middle');let o=(await S()).items[0];await drag([[o.x,o.y],[o.x+200,o.y+150]]);let q=(await S()).items[0];ok('drag',q.x-o.x>150&&q.y-o.y>100,[q.x-o.x,q.y-o.y].map(Math.round));
const c=await p.evaluate(()=>{const r=document.getElementById('over').getBoundingClientRect();const o=__edit.sel;return __edit.corners(__edit.M().multiply(__edit.itemMatrix(__edit.S(),o)),o)[2].map((v,i)=>v+[r.left,r.top][i])});await p.mouse.move(...c);await p.mouse.down();await p.mouse.move(c[0]+80,c[1]+30,{steps:5});await p.mouse.up();ok('scale',(await S()).items[0].s>q.s*1.1);await p.keyboard.press('Delete');ok('delete',(await S()).items.length===0);
// crop by hand
await p.click('[data-t=crop]');await p.waitForTimeout(200);await drag([[-900,-600],[-500,-300]]);const C=(await S()).crop;ok('crop by corner',C.x>.15&&C.y>.15&&Math.abs(C.x+C.w-1)<.001,JSON.stringify(C));await p.click('text=Done');await same('cropped');
// save each type
for(const t of ['JPG','PNG','WebP']){await p.click('#savebtn');await p.click(`#save >> text="${t}"`);const[d]=await Promise.all([p.waitForEvent('download'),p.click('#save >> text=Download')]);const f=await d.path(),B=fs.readFileSync(f);const type=B[0]===255?'JPG':B[0]===0x89?'PNG':B.slice(8,12).toString()==='WEBP'?'WebP':'?';ok('save '+t,type===t,d.suggestedFilename()+' '+B.length)}
await p.waitForTimeout(1200);await p.reload();await p.waitForTimeout(500);ok('carry on offered',await p.isVisible('#resume'));await p.click('#resume');await p.waitForTimeout(900);ok('carry on works',Math.abs((await S()).crop.x-C.x)<.001);
ok('no errors',!errs.length,errs.join('|'));await b.close();console.log(bad,'bad');
