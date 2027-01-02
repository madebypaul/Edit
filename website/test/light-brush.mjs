// The light brush: only the painted part changes, on screen and in the saved file, and it can be undone.
import { start } from './open.mjs';
let bad = 0; const ok = (n, v, x = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'FAIL', n, x); };
const { b, p, errs, open, say, drag } = await start();
await open('pug.jpg'); await p.waitForTimeout(300);
const S = () => p.evaluate(() => JSON.parse(JSON.stringify(__edit.S())));
// Average brightness and color spread of a small square of the finished photo.
const spot = (x, y) => p.evaluate(async ([x, y]) => { const m = await import('/js/engine.js'), c = m.finish(__edit.S(), 900), g = c.getContext('2d'), d = g.getImageData(Math.round(x * c.width) - 8, Math.round(y * c.height) - 8, 16, 16).data; let l = 0, s = 0; for (let i = 0; i < d.length; i += 4) { l += (d[i] + d[i + 1] + d[i + 2]) / 3; s += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); } return [l / 256, s / 256]; }, [x, y]);
const mid0 = await spot(.5, .5), far0 = await spot(.06, .06);
await p.click('[data-t=light]'); await p.waitForTimeout(100);
await drag([[-60, 0], [0, 0], [60, 0]]); await p.waitForTimeout(150);
const mid1 = await spot(.5, .5), far1 = await spot(.06, .06);
ok('painted part is brighter', mid1[0] > mid0[0] + 15, `${mid0[0].toFixed(0)} to ${mid1[0].toFixed(0)}`);
ok('the rest is the same', Math.abs(far1[0] - far0[0]) < .6 && Math.abs(far1[1] - far0[1]) < .6);
await drag([[-60, 40], [60, 40]]); ok('second stroke joins the first', (await S()).items.length === 1 && (await S()).items[0].strokes.length === 2);
await p.screenshot({ path: 'shots/light-1.png' });
await p.click('#panel >> text="B&W"'); await p.waitForTimeout(150); ok('style change applies to the area', (await spot(.5, .5))[1] < 6, String((await spot(.5, .5))[1].toFixed(1)));
await p.keyboard.press('Control+z'); ok('undo', (await S()).items[0].tone.exposure === 40);
await p.click('#panel >> text="Rub out"'); for (let i = 0; i < 2; i++) await drag([[-120, 0], [120, 0]]); await p.waitForTimeout(100);
const mid2 = await spot(.5, .5); ok('rub out', Math.abs(mid2[0] - mid0[0]) < 6, `${mid2[0].toFixed(0)}`);
await p.click('#panel >> text="New area"'); await p.click('#panel >> text="Darker"'); await drag([[150, -100], [180, -60]]); ok('new area is separate', (await S()).items.length === 2);
await p.click('[data-t=layers]'); await p.waitForTimeout(150); ok('both in Layers', await p.locator('.layer').count() === 2); await p.screenshot({ path: 'shots/light-2.png' });
await p.locator('.layer').first().locator('button').nth(2).click(); ok('delete from Layers', (await S()).items.length === 1);
await p.click('[data-t=layers]'); await p.locator('.layer').first().locator('button').first().click(); await p.waitForTimeout(100); ok('open from Layers', await p.evaluate(() => document.querySelector('[data-t=light]').ariaPressed === 'true'));
// Turning the photo takes the painted part with it.
await open('pug.jpg'); await p.waitForTimeout(200); await p.click('[data-t=light]'); await p.click('#panel >> text="B&W"'); await drag([[-200, -100], [-160, -100]]); await p.waitForTimeout(100);
const find = () => p.evaluate(async () => { const m = await import('/js/engine.js'), s = __edit.S(), a = m.finish(s, 600), q = m.finish({ ...s, items: [] }, 600), A = a.getContext('2d').getImageData(0, 0, a.width, a.height).data, B = q.getContext('2d').getImageData(0, 0, a.width, a.height).data; let x = 0, y = 0, n = 0; for (let i = 0; i < A.length; i += 4) if (Math.abs(A[i] - B[i]) + Math.abs(A[i + 2] - B[i + 2]) > 12) { x += i / 4 % a.width; y += Math.floor(i / 4 / a.width); n++; } return [x / n / a.width, y / n / a.height]; });
const u = await find(); await say('flip'); await p.waitForTimeout(200); const w = await find(); ok('flips with the photo', Math.abs(w[0] - (1 - u[0])) < .03 && Math.abs(w[1] - u[1]) < .03, `${u.map(n => n.toFixed(2))} to ${w.map(n => n.toFixed(2))}`);
await say('dodge'); ok('typed words open it', await p.evaluate(() => document.querySelector('[data-t=light]').ariaPressed === 'true'));
ok('no errors', !errs.length, errs.join('|')); await b.close(); console.log(bad, 'bad'); process.exit(bad ? 1 : 0);
