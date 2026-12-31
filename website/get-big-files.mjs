// Fetches the files too big for GitHub (the AI models and their engine) from the live site, and checks each one.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const here = path.dirname(new URL(import.meta.url).pathname), list = JSON.parse(fs.readFileSync(path.join(here, 'big-files.json'), 'utf8'));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
for (const f in list) {
  const to = path.join(here, 'public', f); if (fs.existsSync(to) && sha(fs.readFileSync(to)) === list[f]) continue;
  const r = await fetch('https://editingtool.app/' + f); if (!r.ok) throw new Error(`${f}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); if (sha(b) !== list[f]) throw new Error(`${f} is not the file expected`);
  fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, b); console.log(f);
}
