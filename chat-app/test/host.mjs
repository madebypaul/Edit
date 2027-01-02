// A stand-in for Claude: strict page rules, no same-origin, the same messages.
import http from 'http'; import w from '../worker.mjs';
const call=async b=>(await w.fetch(new Request('https://x/p',{method:'POST',body:JSON.stringify(b)}),{PLACE:'/p'}));
http.createServer(async(q,r)=>{const u=new URL(q.url,'http://x');
 if(u.pathname=='/view'){const d=await(await call({jsonrpc:'2.0',id:1,method:'resources/read',params:{uri:'ui://editing-tool/'+u.searchParams.get('v')+'.html'}})).json();
  r.setHeader('content-type','text/html');r.setHeader('content-security-policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; media-src data:; connect-src 'none'");return r.end(d.result.contents[0].text)}
 const v=u.searchParams.get('v'),args=u.searchParams.get('args')||'{}',caps=u.searchParams.get('caps')||'{"downloadFile":{},"message":{"text":{}},"updateModelContext":{"text":{}}}';
 r.setHeader('content-type','text/html');r.end(`<!doctype html><body style="margin:0;background:${u.searchParams.get('theme')=='dark'?'#111':'#fff'}"><iframe id=f sandbox="allow-scripts" style="border:0;width:100%;height:${u.searchParams.get('h')||300}px" src="/view?v=${v}"></iframe><script>
 const log=window.log=[];let full=false;const s=m=>f.contentWindow.postMessage({jsonrpc:'2.0',...m},'*');
 onmessage=e=>{const m=e.data;log.push(m);if(m.method=='ui/initialize')s({id:m.id,result:{protocolVersion:'2026-01-26',hostInfo:{name:'t',version:'1'},hostCapabilities:${caps},hostContext:{theme:'${u.searchParams.get('theme')||'light'}',displayMode:'inline',availableDisplayModes:['inline','fullscreen'],platform:'web',safeAreaInsets:{top:0,right:0,bottom:0,left:0},toolInfo:{id:'t1',tool:{name:'x',inputSchema:{type:'object'}}}}}});
 else if(m.method=='ui/notifications/initialized')s({method:'ui/notifications/tool-input',params:{arguments:${args}}});
 else if(m.method=='ui/notifications/size-changed'){if(!full)f.style.height=m.params.height+'px'}
 else if(m.method=='ui/request-display-mode'){full=m.params.mode=='fullscreen';if(full)f.style.height=innerHeight+'px';s({id:m.id,result:{mode:m.params.mode}})}
 else if(m.id&&m.method)s({id:m.id,result:{}})}
 </script>`)}).listen(8123,()=>console.log('up'));
