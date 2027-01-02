// Nothing may lean on the canvas blur Safari lacks.
import {start} from './open.mjs';import fs from 'fs';
const {b,p,errs,open,say}=await start();await p.addInitScript(()=>{Object.defineProperty(CanvasRenderingContext2D.prototype,'filter',{get(){return 'none'},set(){throw new Error('used canvas filter')}})});await p.reload();await p.waitForTimeout(300);await open('pug.jpg');
await say('blur the background');await p.screenshot({path:'shots/f1.png'});let t=Date.now();await p.evaluate(()=>{for(let i=0;i<5;i++){__edit.S().backBlur=30+i*10;__edit.draw()}});console.log('blur redraw ms',(Date.now()-t)/5);
await say('reset');await say('fit in a story with a blurred border');await p.screenshot({path:'shots/f2.png'});await say('reset');
await p.evaluate(()=>{const s=__edit.S();s.items=[{id:'x',type:'fix',shape:'Pen',x:-300,y:-330,a:0,s:1,w:60,p:[[0,0],[1,0]],from:[260,-60],shift:[0,0,0]}];__edit.draw()});await p.screenshot({path:'shots/f3.png'});
console.log(errs.join('|')||'clean');await b.close();
