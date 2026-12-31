---
name: edit
description: A simple photo editor that opens inside your Claude chat. Use when the user says just "edit", or wants to crop, turn, flip, brighten, recolor or put words on a photo themselves. Not for video, for editing code or documents, or for making a new picture.
argument-hint: "[what to change]"
model: haiku
effort: low
---

A photo editor opens in the chat. The user opens a photo in it, changes it and saves a copy.

## Open the editor

Call the tool named `show_widget` (for example `mcp__visualize__show_widget`, loaded or deferred) once, with the title `edit`. Its `widget_code` is the code block under "The editor", copied character for character except for the `start` line. The editor is finished, so call `read_me` first only if `show_widget` refuses without it. Write nothing before it.

If the user said what to change, put it in the `start` line, and it is applied when they open the photo. Use only what they asked for:

- `brightness`, `contrast`, `color`, `warmth`: -100 to 100. A little is 15, a lot is 40. Black and white is `color:-100`.
- `ratio`: "1:1", "4:5", "16:9" or "9:16"
- `turn`: 1 is right, 2 is upside down, 3 is left
- `flip`: true
- `text`: "their words"

For example: `const start={brightness:15,ratio:"1:1"};`

Then say only: "Open your photo in the editor, then press Save." If you filled in `start`, add in a few words what it will do. End your turn.

If you have no `show_widget`, say the editor needs the Claude desktop app. Never open a website, a local server, an artifact or a browser tab instead.

## After that

- You cannot see the photo or press the editor's buttons. If they ask for another change, tell them which control does it.
- Send puts the edited photo in their message box. When it arrives, answer what they ask about it.
- Say plainly that the editor cannot do video, remove objects or backgrounds, or make AI changes. Do not claim an edit you did not see.

## The editor

```html
<h2 class="sr-only">Photo editor. Open a photo, change it, then save a copy.</h2>
<style>
#ed [hidden]{display:none!important}
#stage{display:grid;place-items:center;min-height:220px;background:var(--bg-neutral);border-radius:12px;overflow:hidden}
#stage.over{outline:2px solid var(--border-accent)}
#view{display:block;touch-action:none}
#ed .row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:12px}
#ed .row label{font-size:13px;color:var(--text-secondary)}
#lights{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))}
#lights input{width:100%}
#ed [aria-pressed=true]{background:var(--bg-accent);color:var(--text-accent)}
#say{font-size:13px;color:var(--text-secondary);min-height:20px;margin:8px 0 0}
</style>
<div id="ed">
<div id="stage"><div id="empty" style="text-align:center;padding:1rem"><button data-a="open"><i class="ti ti-photo" aria-hidden="true"></i> Open a photo</button><p style="font-size:13px;color:var(--text-secondary);margin:8px 0 0">or drop one here</p></div><canvas id="view" tabindex="0" role="img" aria-label="Your photo" hidden></canvas></div>
<input type="file" id="file" accept="image/*" aria-label="Photo" hidden>
<div id="tools">
<div class="row"><button data-a="crop" aria-pressed="false"><i class="ti ti-crop" aria-hidden="true"></i> Crop</button><button data-a="turn"><i class="ti ti-rotate-clockwise" aria-hidden="true"></i> Turn</button><button data-a="flip"><i class="ti ti-flip-horizontal" aria-hidden="true"></i> Flip</button><button data-a="text"><i class="ti ti-typography" aria-hidden="true"></i> Text</button><button data-a="undo" aria-label="Undo" title="Undo"><i class="ti ti-arrow-back-up" aria-hidden="true"></i></button><button data-a="redo" aria-label="Redo" title="Redo"><i class="ti ti-arrow-forward-up" aria-hidden="true"></i></button><button data-a="before" aria-pressed="false">Before</button><button data-a="reset">Start over</button></div>
<div class="row" id="croprow"><label for="ratio">Shape</label><select id="ratio"><option value="">Any</option><option>1:1</option><option>4:5</option><option>16:9</option><option>9:16</option></select><button data-a="whole">Whole photo</button><button data-a="cropdone">Done</button></div>
<div class="row" id="textrow"><label for="words">Words</label><input id="words" type="text" style="flex:1;min-width:120px"><input id="ink" type="color" aria-label="Text color" style="width:40px"><label for="big">Size</label><input id="big" type="range" min="2" max="40" step="1" style="width:90px"><button data-a="textoff">Remove</button><button data-a="textdone">Done</button></div>
<div class="row" id="lights"><div><label for="b">Brightness</label><input type="range" id="b" min="-100" max="100" step="1" value="0"></div><div><label for="c">Contrast</label><input type="range" id="c" min="-100" max="100" step="1" value="0"></div><div><label for="s">Color</label><input type="range" id="s" min="-100" max="100" step="1" value="0"></div><div><label for="w">Warmth</label><input type="range" id="w" min="-100" max="100" step="1" value="0"></div></div>
<div class="row"><button data-a="save" style="background:var(--fill-primary);color:var(--on-primary)"><i class="ti ti-download" aria-hidden="true"></i> Save</button><button data-a="send">Send to Claude</button><button data-a="open">Open another</button></div>
</div>
<p id="say" aria-live="polite"></p>
</div>
<script>
(()=>{
const start={};
const el=i=>document.getElementById(i),view=el('view'),stage=el('stage'),bars=['b','c','s','w'];
const fresh=()=>({rot:0,flip:0,b:0,c:0,s:0,w:0,crop:{x:0,y:0,w:1,h:1},text:[]});
let img,name,type,S=fresh(),hist=[],at=0,mode='',sel=-1,before=false,box,drag,loading=0;
const say=t=>{el('say').textContent=t};
const size=q=>q.rot%2?[img.height,img.width]:[img.width,img.height];
const clamp=(v,a,z)=>Math.min(z,Math.max(a,v));
const cropping=()=>before?false:mode=='crop';
const shown=()=>before||mode=='crop'?{x:0,y:0,w:1,h:1}:S.crop;

function paint(cv,q,C,k){
  const [W,H]=size(q),g=cv.getContext('2d',{willReadFrequently:true});
  cv.width=Math.max(1,Math.round(C.w*W*k));cv.height=Math.max(1,Math.round(C.h*H*k));
  g.imageSmoothingQuality='high';
  g.translate(-C.x*W*k,-C.y*H*k);g.scale(k,k);g.translate(W/2,H/2);
  if(q.flip)g.scale(-1,1);
  g.rotate(q.rot*Math.PI/2);g.drawImage(img,-img.width/2,-img.height/2);g.resetTransform();
  if(q.b||q.c||q.s||q.w){
    const p=g.getImageData(0,0,cv.width,cv.height),d=p.data,B=1+q.b/100,K=1+q.c/100,A=1+q.s/100,T=q.w*.4;
    for(let i=0;i<d.length;i+=4){
      const r=(d[i]*B-128)*K+128,e=(d[i+1]*B-128)*K+128,b=(d[i+2]*B-128)*K+128,l=.3*r+.59*e+.11*b;
      d[i]=l+(r-l)*A+T;d[i+1]=l+(e-l)*A;d[i+2]=l+(b-l)*A-T;
    }
    g.putImageData(p,0,0);
  }
  g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
  for(const t of q.text){
    const z=t.z*Math.max(W,H)*k,x=(t.x-C.x)*W*k,y=(t.y-C.y)*H*k;
    g.font='bold '+z+'px system-ui,sans-serif';g.lineWidth=z/12;g.strokeStyle='#0006';g.fillStyle=t.tint;
    g.strokeText(t.t,x,y);g.fillText(t.t,x,y);
  }
  return g;
}

function draw(){
  if(!img)return;
  const q=before?fresh():S,C=shown(),[W,H]=size(q),w=C.w*W,h=C.h*H;
  const fit=Math.min(stage.clientWidth/w,440/h,3),k=Math.min(1,fit*(devicePixelRatio||1));
  const g=paint(view,q,C,k);
  view.style.width=w*fit+'px';view.style.height=h*fit+'px';
  if(cropping()){
    const X=box.x*view.width,Y=box.y*view.height,bw=box.w*view.width,bh=box.h*view.height,u=view.width/(w*fit);
    g.fillStyle='#0009';g.beginPath();g.rect(0,0,view.width,view.height);g.rect(X,Y,bw,bh);g.fill('evenodd');
    g.strokeStyle='#fff';g.lineWidth=2*u;g.strokeRect(X,Y,bw,bh);g.fillStyle='#fff';
    for(const a of [0,1])for(const b of [0,1])g.fillRect(X+a*bw-7*u,Y+b*bh-7*u,14*u,14*u);
  }
  for(const n of bars)el(n).value=S[n];
  el('croprow').hidden=mode!='crop';el('textrow').hidden=mode!='text';
  document.querySelector('[data-a=crop]').setAttribute('aria-pressed',mode=='crop');
  document.querySelector('[data-a=before]').setAttribute('aria-pressed',before);
}

const keep=()=>{const j=JSON.stringify(S);if(j!=hist[at]){hist.length=at+1;hist.push(j);at++}};
const leave=()=>{if(mode=='crop'){S.crop=box;keep()}if(mode=='text'){S.text=S.text.filter(t=>t.t.trim());keep()}mode='';sel=-1;before=false};
const step=n=>{leave();if(hist[at+n]){at+=n;S=JSON.parse(hist[at])}};

function shape(v){
  if(!v)return;
  const [a,b]=v.split(':'),[W,H]=size(S),r=a/b*H/W,w=Math.min(1,r),h=w/r;
  box={x:(1-w)/2,y:(1-h)/2,w,h};
}
function turn(){
  const c=S.crop;S.rot=(S.rot+(S.flip?3:1))%4;S.crop={x:1-c.y-c.h,y:c.x,w:c.h,h:c.w};
  for(const t of S.text)[t.x,t.y]=[1-t.y,t.x];
}
function flip(){
  S.flip^=1;S.crop.x=1-S.crop.x-S.crop.w;for(const t of S.text)t.x=1-t.x;
}
function pick(i){
  sel=i;mode='text';const t=S.text[i];el('words').value=t.t;el('ink').value=t.tint;el('big').value=t.z*100;
}
function addText(t){
  const C=S.crop,[W,H]=size(S);
  S.text.push({t,x:C.x+C.w/2,y:C.y+C.h/2,z:clamp(C.w*W*.09/Math.max(W,H),.02,.4),tint:'#ffffff'});
}

async function load(f){
  if(!f)return;
  const mine=++loading,{name:label}=f;say('Opening your photo…');
  let m;
  try{m=await createImageBitmap(f)}catch(e){if(mine==loading)say("That file couldn't be opened. Try a JPG, PNG or WebP photo.");return}
  if(mine!=loading)return;
  img=m;name=(label.includes('.')?label.slice(0,label.lastIndexOf('.')):label)||'photo';type=/jpeg|webp/.test(f.type)?f.type:'image/png';
  S=fresh();mode='';sel=-1;before=false;hist=[JSON.stringify(S)];at=0;
  for(const [k,n] of [['brightness','b'],['contrast','c'],['color','s'],['warmth','w']])S[n]=clamp(+start[k]||0,-100,100);
  for(let i=(start.turn||0)%4;i>0;i--)turn();
  if(start.flip)flip();
  if(start.ratio){shape(start.ratio);S.crop=box}
  if(start.text)addText(String(start.text));
  keep();
  el('empty').hidden=true;view.hidden=el('tools').hidden=false;say('');draw();
}

async function finished(){
  leave();draw();
  const cv=document.createElement('canvas');paint(cv,S,S.crop,1);
  const b=await new Promise(r=>cv.toBlob(r,type,.92));
  if(!b)throw 0;
  return new File([b],name+'-edited.'+{'image/jpeg':'jpg','image/webp':'webp','image/png':'png'}[b.type],{type:b.type});
}
async function save(){
  const f=await finished(),{name:label}=f,host=typeof app=='undefined'?null:app;
  if(host?.getHostCapabilities?.()?.downloadFile){
    const blob=await new Promise(r=>{const d=new FileReader;d.onload=()=>r(d.result.split(',')[1]);d.readAsDataURL(f)});
    const r=await host.downloadFile({contents:[{type:'resource',resource:{uri:'file:///'+encodeURIComponent(label),mimeType:f.type,blob}}]});
    say(r?.isError?"It wasn't saved.":'Saved a copy as '+label+'. Your original is unchanged.');
  }else{
    const url=URL.createObjectURL(f);Object.assign(document.createElement('a'),{href:url,download:label}).click();
    setTimeout(()=>URL.revokeObjectURL(url),60000);
    say('Look for '+label+' in your Downloads. If it is not there, press Send to Claude.');
  }
}
async function send(){await app.attachFiles([await finished()]);say('Your photo is in the message box.')}

const acts={
  open(){el('file').value='';el('file').click()},
  crop(){const on=mode!='crop';leave();if(on){mode='crop';box={...S.crop};el('ratio').value=''}},
  cropdone(){leave()},
  whole(){box={x:0,y:0,w:1,h:1};el('ratio').value=''},
  turn(){leave();turn();keep()},
  flip(){leave();flip();keep()},
  text(){leave();addText('Your text');keep();pick(S.text.length-1);draw();el('words').select()},
  textoff(){S.text.splice(sel,1);sel=-1;mode='';keep()},
  textdone(){leave()},
  undo(){step(-1)},redo(){step(1)},
  before(){const on=!before;leave();before=on},
  reset(){leave();S=fresh();keep()},
  save,send
};
el('ed').onclick=async e=>{
  const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;
  const act=acts[a];
  try{await act()}catch(x){say({send:"It couldn't be sent. Press Save instead.",save:"It couldn't be saved. Press Send to Claude instead."}[a]||"That didn't work. Your original is unchanged.")}
  draw();
};
el('file').onchange=e=>load(e.target.files[0]);
stage.ondragover=e=>{e.preventDefault();stage.classList.add('over')};
stage.ondragleave=()=>stage.classList.remove('over');
stage.ondrop=e=>{e.preventDefault();stage.classList.remove('over');load(e.dataTransfer.files[0])};
document.onpaste=e=>{const f=[...e.clipboardData.files].find(f=>f.type.startsWith('image/'));if(f)load(f)};
for(const n of bars){el(n).oninput=()=>{const v=+el(n).value;before=false;S[n]=v;draw()};el(n).onchange=()=>{if(mode!='crop')keep()}}
el('ratio').onchange=e=>{shape(e.target.value);draw()};
el('words').oninput=e=>{S.text[sel].t=e.target.value;draw()};
el('ink').oninput=e=>{S.text[sel].tint=e.target.value;draw()};
el('big').oninput=e=>{S.text[sel].z=e.target.value/100;draw()};
for(const n of ['words','ink','big'])el(n).onchange=()=>{if(mode=='text')keep()};

const spot=e=>{const {left,top,width,height}=view.getBoundingClientRect(),C=shown();return[C.x+(e.clientX-left)/width*C.w,C.y+(e.clientY-top)/height*C.h,width/C.w,height/C.h]};
view.onpointerdown=e=>{
  if(before)return;
  const [x,y,pw,ph]=spot(e);drag=null;
  if(mode=='crop'){
    for(const a of [0,1])for(const b of [0,1])if(Math.hypot((x-box.x-a*box.w)*pw,(y-box.y-b*box.h)*ph)<24)drag={a,b,ax:box.x+(1-a)*box.w,ay:box.y+(1-b)*box.h};
    const within=Math.max(Math.abs(x-box.x-box.w/2)/box.w,Math.abs(y-box.y-box.h/2)/box.h)<.5;
    if(within)drag=drag||{dx:x-box.x,dy:y-box.y};
  }else{
    const [W,H]=size(S),g=view.getContext('2d');let hit=-1;
    S.text.forEach((t,i)=>{const z=t.z*Math.max(W,H);g.font='bold '+z+'px system-ui,sans-serif';if(Math.max(Math.abs(x-t.x)*W/(g.measureText(t.t).width/2+z/4),Math.abs(y-t.y)*H/(z*.7))<1)hit=i});
    if(hit<0)return;
    pick(hit);drag={t:S.text[hit],dx:x-S.text[hit].x,dy:y-S.text[hit].y};
  }
  if(drag)view.setPointerCapture(e.pointerId);
  draw();
};
view.onpointermove=e=>{
  if(!drag)return;
  const [x,y]=spot(e);
  if(drag.t){drag.t.x=clamp(x-drag.dx,0,1);drag.t.y=clamp(y-drag.dy,0,1)}
  else if('dx' in drag){box.x=clamp(x-drag.dx,0,1-box.w);box.y=clamp(y-drag.dy,0,1-box.h)}
  else{
    const {a,b,ax,ay}=drag,mw=a?1-ax:ax,mh=b?1-ay:ay,[W,H]=size(S),v=el('ratio').value;
    let w=clamp(a?x-ax:ax-x,.03,mw),h=clamp(b?y-ay:ay-y,.03,mh);
    if(v){const [m,n]=v.split(':'),r=m/n*H/W;h=w/r;if(h>mh){h=mh;w=h*r}}
    box={x:a?ax:ax-w,y:b?ay:ay-h,w,h};
  }
  draw();
};
view.onpointerup=view.onpointercancel=()=>{if(drag?.t)keep();drag=null};
view.onkeydown=e=>{
  const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key],t=S.text[sel];
  if(!d||before||!(t||mode=='crop'))return;
  e.preventDefault();
  if(t){t.x=clamp(t.x+d[0]*.01,0,1);t.y=clamp(t.y+d[1]*.01,0,1);keep()}
  else{box.x=clamp(box.x+d[0]*.01,0,1-box.w);box.y=clamp(box.y+d[1]*.01,0,1-box.h)}
  draw();
};
el('tools').hidden=true;
new ResizeObserver(draw).observe(el('ed'));
})()
</script>
```
