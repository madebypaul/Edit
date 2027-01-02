// Puts both pages inside the server, as one file to put online.
import fs from 'fs';
const at = f => new URL(f, import.meta.url), text = f => JSON.stringify(fs.readFileSync(at(f), 'utf8')).replaceAll('</', '<\\/');
fs.writeFileSync(at('worker.mjs'), fs.readFileSync(at('server.js'), 'utf8').replace('__EDIT__', () => text('edit.html')).replace('__DRAW__', () => text('draw.html')));
