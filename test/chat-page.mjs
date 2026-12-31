// Shows the small editor (chat/) on a local page, standing in for the Claude chat.
import http from 'node:http';
import fs from 'node:fs';

const PORT = 4877;
const SKILL = new URL('../chat/skills/edit/SKILL.md', import.meta.url);
const HEAD = `<!doctype html><meta name="viewport" content="width=device-width"><title>Edit test page</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3/dist/tabler-icons.min.css">
<style>
:root{--surface-1:#eee}
body{font:16px/1.7 system-ui;max-width:680px;margin:0 auto;padding:8px}
button{height:34px;padding:0 12px;border:.5px solid #aaa;border-radius:8px;background:none;font-size:14px}
input[type=text],select{height:34px}
.sr-only{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
</style>`;

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/') return res.writeHead(404).end();
  let page = fs.readFileSync(SKILL, 'utf8').replace(/\r/g, '').match(/```html\n([\s\S]*?)\n```/)[1];
  const start = url.searchParams.get('start');
  if (start) {
    let wants;
    try { wants = JSON.stringify(JSON.parse(start)).replace(/</g, '\\u003c'); }
    catch { return res.writeHead(400).end('start must be JSON'); }
    page = page.replace('const wants={};', () => `const wants=${wants};`);
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(HEAD + page);
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}`));
