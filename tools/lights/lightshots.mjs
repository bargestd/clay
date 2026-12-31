// The lights playground shot and checked (playground/lights.html on :5411, tools/vite.lights.config.ts), headless and one tab:
//   node tools/lights/lightshots.mjs --out=<dir> [--q=high] [--views=a,b] [--lux] [--ui] [--qset=...] [--js='expression run before']
//   [--looks='name:x,y,z,tx,ty,tz,fov;...'] views of its own, east north up
import fs from 'node:fs';
import { launchGpuBrowser } from '../lib.mjs';
const a = Object.fromEntries(process.argv.slice(2).map((s) => { const [k, ...v] = s.replace(/^--/, '').split('='); return [k, v.join('=') || true]; }));
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 760 } }), errs = [];
p.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /shader|WebGL|GL_/i.test(m.text()))) errs.push(m.text().slice(0, 1500)); });
p.on('pageerror', (e) => errs.push(String(e.stack ?? e).slice(0, 800)));
fs.mkdirSync(a.out, { recursive: true });
try {
  await p.goto(`http://localhost:5411/playground/lights.html?${a.set ? `set=${a.set}&` : ''}fresh=1&hold=1&q=${a.q ?? 'high'}${a.ui ? '' : '&ui=0'}${a.qset ? `&qset=${a.qset}` : ''}${a.person === '0' ? '&person=0' : ''}`);
  await p.waitForFunction(() => window.__lights, null, { timeout: 60000 });
  await p.evaluate(() => Promise.race([__lights.ready, new Promise((r) => { setTimeout(r, 45000); })]));
  if (a.lux) await p.evaluate(() => __lights.set({ lux: true }));
  if (a.js) console.log(JSON.stringify(await p.evaluate(a.js)));
  for (const v of a.looks ? [] : a.views ? String(a.views).replaceAll('_', ' ').split(',') : await p.evaluate(() => __lights.views)) {
    await p.evaluate(async (n) => { __lights.view(n); for (let i = 0; i < 10; i++) { __lights.draw(3); await new Promise((r) => { setTimeout(r, 15); }); } }, v);
    await p.screenshot({ path: `${a.out}/${a.q ?? 'high'}${a.lux ? '-lux' : ''}-${v.replaceAll(' ', '_')}.jpg`, quality: 88, type: 'jpeg' });
  }
  for (const v of a.looks ? String(a.looks).split(';') : []) {
    const [name, at] = v.split(':'), n = at.split(',').map(Number);
    await p.evaluate(async (c) => { __lights.look(c.slice(0, 3), c.slice(3, 6), c[6]); for (let i = 0; i < 10; i++) { __lights.draw(3); await new Promise((r) => { setTimeout(r, 15); }); } }, n);
    await p.screenshot({ path: `${a.out}/${a.q ?? 'high'}-${name}.jpg`, quality: 90, type: 'jpeg' });
  }
  console.log(JSON.stringify(await p.evaluate(() => ({ kept: __lights.lights.kept, person: !!__lights.person(), programs: __lights.info.programs.length, calls: __lights.info.render.calls }))));
} catch (e) { console.log('FAILED', e.message); }
console.log(errs.length ? [...new Set(errs)].slice(0, 6).join('\n---\n') : 'no errors');
await b.close();
