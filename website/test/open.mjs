import {createRequire} from 'module';const {chromium,devices}=createRequire('/')('playwright');
export const URL_=process.env.SITE||'http://localhost:8099';
export const start=async(o={})=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader']});const x=await b.newContext(o.phone?{...devices['iPhone 13'],...o}:{viewport:{width:1360,height:820},...o});const p=await x.newPage();const errs=[];p.on('console',m=>m.type()=='error'&&!/W:onnx/.test(m.text())&&errs.push(m.text().slice(0,200)));p.on('pageerror',e=>errs.push('PE '+e.message));await p.goto(URL_+'/?test');
const open=n=>p.evaluate(async n=>{const r=await fetch('/img/'+n);await __edit.open(new File([await r.blob()],n,{type:'image/jpeg'}));},n);
const say=async t=>{await p.fill('#ask',t);await p.press('#ask','Enter');await p.waitForTimeout(250);await p.waitForFunction(()=>!document.body.classList.contains('busy'),null,{timeout:80000});await p.waitForTimeout(250)};
const at=async(x,y)=>p.evaluate(([x,y])=>{const q=__edit.apply(__edit.M(),x,y),r=document.getElementById('over').getBoundingClientRect(),d=document.getElementById('over').width/r.width;return[q[0]/d+r.left,q[1]/d+r.top]},[x,y]);
const drag=async pts=>{let a=await at(...pts[0]);await p.mouse.move(...a);await p.mouse.down();for(const q of pts.slice(1)){a=await at(...q);await p.mouse.move(...a,{steps:6})}await p.mouse.up();await p.waitForTimeout(200)};
return{b,p,errs,open,say,at,drag}};
