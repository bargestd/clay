// The camera key (C) in everything that is driven: the eyes, from behind, cinematic, and round again, with real keys; pictures of the cinematic shots as they come. node tools/camcheck.mjs <out> [--only=car,jet,train]
import { launchGpuBrowser } from './lib.mjs';
const out = process.argv[2], only = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'car,jet,train').split(','), base = 'http://localhost:5431/playground/'; let bad = 0; const ok = (n, v, s = '') => { if (!v) bad++; console.log(v ? 'ok  ' : 'BAD ', n, s); };
const b = await launchGpuBrowser(), errs = [], open = async (u) => { const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errs.push(`${u} ${e.message}`)); p.on('console', (m) => { if (m.type() === 'error') errs.push(`${u} ${m.text().slice(0, 300)}`); }); await p.goto(base + u); return p; };
const wait = (p, ms) => p.waitForTimeout(ms);
const car = async () => {
  const p = await open('drive.html?q=medium&ui=0'); await p.waitForFunction(() => window.__pg?.game?.running, null, { timeout: 60000 }); await wait(p, 4000); await p.mouse.click(500, 300);
  const st = () => p.evaluate(() => { const g = __pg.game, c = g.cur, q = __pg.camera; return { mode: c[3], view: c[45], eyes: c[42], cut: c[46], kmh: Math.round(Math.abs(c[12]) * 3.6), fov: +q.fov.toFixed(1), at: q.position.toArray().map((v) => +v.toFixed(1)) }; });
  await p.keyboard.down('w'); await wait(p, 3000); let s = await st(); ok('car: starts from behind', s.view === 0 && s.mode === 2, JSON.stringify(s)); await p.screenshot({ path: `${out}/c-car-0behind.png` });
  await p.keyboard.press('c'); await wait(p, 600); s = await st(); ok('car: C, cinematic', s.view === 2 && !s.eyes, JSON.stringify(s)); const cuts = s.cut; await p.keyboard.down('a'); for (let i = 1; i <= 9; i++) { await p.screenshot({ path: `${out}/c-car-film${i}.png` }); await wait(p, 2200); if (i === 2) await p.keyboard.up('a'); if (i === 5) await p.keyboard.up('w'); } s = await st(); ok('car: it cuts', s.cut > cuts + 1, `${cuts} -> ${s.cut}`);
  await p.keyboard.press('c'); await wait(p, 800); s = await st(); ok('car: C, the driver\'s eyes', s.view === 1 && s.eyes === 1, JSON.stringify(s)); await p.screenshot({ path: `${out}/c-car-eyes.png` });
  await p.keyboard.press('c'); await wait(p, 600); s = await st(); ok('car: C, behind again', s.view === 0 && !s.eyes, JSON.stringify(s)); await p.close();
};
const jet = async () => {
  const p = await open('plane.html?q=medium&ui=0&hold=1&dpr=1&hour=16'); await p.waitForFunction(() => window.__plane); await p.evaluate(async () => { await __plane.ready; __plane.takeOff(); __plane.fly.view = 0; __plane.draw(5); }); const view = () => p.evaluate(() => __plane.fly.view), draw = (n) => p.evaluate((n) => __plane.draw(n), n);
  await p.keyboard.press('c'); await draw(5); ok('jet: C, behind', (await view()) === 1); await p.keyboard.press('c'); await draw(2); ok('jet: C, cinematic', (await view()) === 3); await p.screenshot({ path: `${out}/c-jet-film0.png` }); await p.keyboard.down('w');
  for (let i = 1; i <= 8; i++) { await draw(230); await p.screenshot({ path: `${out}/c-jet-film${i}.png` }); if (i === 3) await p.keyboard.up('w'); } await p.keyboard.press('c'); await draw(3); ok('jet: C, the seat', (await view()) === 0); await p.close();
};
const train = async () => {
  const p = await open('train.html?q=medium&ui=0&hold=1&dpr=1'); await p.waitForFunction(() => window.__train); await p.evaluate(async () => { await __train.ready; __train.sit(true); __train.draw(5); }); const draw = (n) => p.evaluate((n) => __train.draw(n), n), where = () => p.evaluate(() => { const c = __train.camera; return [...c.position.toArray(), c.fov].map((v) => +v.toFixed(1)).join(' '); });
  await p.keyboard.down('w'); await draw(60 * 14); await p.keyboard.up('w'); const a = await where(); await p.keyboard.press('c'); await draw(30); const c = await where(); ok('train: C, behind', a !== c, `${a} | ${c}`); await p.screenshot({ path: `${out}/c-train-0behind.png` }); await p.keyboard.press('c'); await draw(2);
  for (let i = 1; i <= 8; i++) { await p.screenshot({ path: `${out}/c-train-film${i}.png` }); await draw(200); } await p.keyboard.press('c'); await draw(5); const e = await where(); ok('train: C, the seat', e.endsWith(' 62'), e); await p.screenshot({ path: `${out}/c-train-seat.png` }); await p.close();
};
for (const [n, f] of Object.entries({ car, jet, train })) if (only.includes(n)) try { await f(); } catch (e) { bad++; console.log('BAD ', n, e.message.slice(0, 400)); }
await b.close(); console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n') : 'no errors', bad ? `${bad} BAD` : 'all good'); process.exit(bad ? 1 : 0);
