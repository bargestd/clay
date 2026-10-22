// The street lights and traffic lights placed in the editor (src/editor/modules/poles.tsx), checked on the real GPU
// against a dev server, by clicks as Kobina would make them: at a junction the city does not signal (Oxford Street,
// Osu), the Traffic Light tool clicked at its corner, then the Street Light tool beside the road. What each became
// (its facing from the road nearest), what the traffic light joined on the signals (and that the simulation was given
// stop lines), its Properties pane, a change of kind to a corner post with three heads, then the light deleted (its
// site taken away). Screenshots of the editor and of the street.
//   node tools/poles/editcheck.mjs [--base=http://127.0.0.1:5193/] [--out=poles-edit]
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/';
const out = join(ROOT, 'docs/screens', args.out ?? 'poles-edit');
await mkdir(out, { recursive: true });
// the junction (the simulation's probe found it at 4209.8, -5449.5) and where the lights go
const J = [4209.8, -5449.5], SIG = [4216.5, -5457.5], LAMP = [4215.5, -5466];
const browser = await launchGpuBrowser();
const errors = [];
let fail = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text().slice(0, 300)); console.error('  console error:', m.text().slice(0, 300)); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error('  page error:', e.message); });
  await page.goto(`${base}?q=high`);
  await page.waitForFunction(() => window.__accra?.editor, null, { timeout: 180000, polling: 250 });
  await page.evaluate(([x, y]) => window.__accra.look(x, y - 34, 30, 0, -40), J);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(2000);
  await page.evaluate(([x, y]) => window.__accra.look(x, y - 34, 30, 0, -40), J);
  await page.evaluate(() => window.__accra.idle(90000));
  // street life ready (the probe needs its lane graph)
  await page.waitForFunction(() => window.__accra.life?.ready, null, { timeout: 120000, polling: 500 }).catch(() => console.log('(street life not ready: the light gets signals of its own)'));
  const screen = (p) => page.evaluate(async ([x, y]) => {
    const h = window.__accra.editor.host, { viewRect } = await import('/src/ui/viewport.ts');
    const v = new h.camera.position.constructor(x, h.terrain.heightAt(x, y), -y).project(h.camera);
    return [viewRect.x + ((v.x + 1) / 2) * viewRect.w, viewRect.y + ((1 - v.y) / 2) * viewRect.h];
  }, p);
  const poles = () => page.evaluate(() => Object.values(window.__accra.editor.store.getState().entities).filter((e) => e.kind === 'pole').map((e) => ({ id: e.id, data: e.data })));

  // ---- the Traffic Light tool, a click at the junction's corner
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.signal'));
  let [sx, sy] = await screen(SIG);
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(2500);
  let list = await poles();
  check(list.length === 1 && list[0].data.kind === 'signal', `a click with Traffic Light placed one (${list.length})`);
  const sigId = list[0]?.id;
  const rec = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.poles);
  console.log('  world.json poles:', JSON.stringify(rec));
  const joined = await page.evaluate((id) => window.__accra.poles.placed.describe(id.slice(5)), sigId);
  console.log('  joined:', joined);
  check(/stop lines|city's signals/.test(joined), 'it joined the signals (the junction, with stop lines for the vehicles)');
  const site = await page.evaluate(() => {
    const s = window.__accra.traffic.signals, live = s.sites.map((x, i) => [x, i]).filter(([x]) => x.placed && !x.dead);
    return live.map(([x, i]) => ({ i, x: +x.x.toFixed(1), y: +x.y.toFixed(1), approaches: x.approaches.length, stages: x.stages, heads: x.heads.length }));
  });
  console.log('  placed sites:', JSON.stringify(site));
  // a vehicle at the junction asks the controllers: is there a stop line ahead on each approach?
  const ahead = await page.evaluate(() => {
    const s = window.__accra.traffic.signals, site = s.sites.find((x) => x.placed && !x.dead);
    return site ? site.approaches.map((a) => { const h = (a.hd * Math.PI) / 180, r = s.ahead(a.x - Math.sin(h) * 20, a.y - Math.cos(h) * 20, a.hd); return r ? ['RED', 'AMBER', 'GREEN'][r.aspect] + ' in ' + r.dist.toFixed(0) + ' m' : 'none'; }) : [];
  });
  console.log('  Signals.ahead from 20 m back on each approach:', ahead.join(', '));
  check(ahead.length > 0 && ahead.every((a) => a !== 'none'), 'every approach has its stop line ahead');

  // ---- its Properties
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([id]); }, sigId);
  await page.waitForTimeout(800);
  const pane = await page.evaluate(() => document.body.innerText);
  check(/traffic light/i.test(pane) && /Over the road/.test(pane) && /signals this junction/i.test(pane), 'Properties shows the traffic light (kind, heads, what it joined)');
  await page.screenshot({ path: join(out, '1-signal-placed.jpg'), type: 'jpeg', quality: 85 });
  // a corner post with three heads
  await page.evaluate((id) => { const s = window.__accra.editor.store.getState(), e = s.entities[id]; s.pushHistory('Kind'); s.updateEntity(id, { data: { ...e.data, signal: 'corner', sets: 3 } }); }, sigId);
  await page.waitForTimeout(1500);
  const rec2 = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.poles?.[0]);
  check(rec2?.signal === 'corner' && rec2?.sets === 3, `the change reached world.json (${JSON.stringify(rec2)})`);
  const heads = await page.evaluate((id) => window.__accra.traffic.signals.sites.flatMap((s) => s.heads).filter((h) => h.placed === id.slice(5)).map((h) => h.hd.toFixed(0) + '° shows approach ' + h.a), sigId);
  console.log('  its heads:', heads.join('; '));
  check(heads.length === 3, 'three heads on the signals');
  await page.screenshot({ path: join(out, '2-signal-corner.jpg'), type: 'jpeg', quality: 85 });

  // ---- the Street Light tool beside the road
  await page.evaluate(() => window.__accra.editor.store.getState().setTool('place.streetlight'));
  [sx, sy] = await screen(LAMP);
  await page.mouse.click(sx, sy);
  await page.waitForTimeout(1500);
  list = await poles();
  const lamp = list.find((p) => p.data.kind === 'lamp');
  check(!!lamp, 'a click with Street Light placed one');
  const lampRec = await page.evaluate(() => window.__accra.editor.host.worldEdits.data.poles?.find((p) => p.kind === 'lamp'));
  console.log('  the street light:', JSON.stringify(lampRec));
  if (lamp) await page.evaluate((id) => { const s = window.__accra.editor.store.getState(); s.setTool('select'); s.select([id]); }, lamp.id);
  await page.waitForTimeout(800);
  const pane2 = await page.evaluate(() => document.body.innerText);
  check(/bracket/i.test(pane2) && /solar panel/i.test(pane2), 'Properties shows the street light (bracket, lights, lamps, solar)');
  await page.screenshot({ path: join(out, '3-lamp-placed.jpg'), type: 'jpeg', quality: 85 });

  // ---- out of the editor: the street
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  await page.evaluate(([x, y]) => window.__accra.look(x - 4, y - 40, 1.7, 8, 6), J);
  await page.evaluate(() => window.__accra.idle(60000));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(out, '4-street.jpg'), type: 'jpeg', quality: 88 });

  // ---- deleted: the site it made is taken away
  await page.keyboard.press('KeyT');
  await page.waitForTimeout(1500);
  await page.evaluate((id) => window.__accra.editor.store.getState().removeEntities([id]), sigId);
  await page.waitForTimeout(1500);
  const after = await page.evaluate(() => window.__accra.traffic.signals.sites.filter((x) => x.placed && !x.dead).length);
  check(after === 0, `deleted: its site taken away (${after} left)`);
  await page.evaluate(() => window.__accra.editor.store.getState().undo());
  await page.waitForTimeout(2000);
  const back = await page.evaluate(() => window.__accra.traffic.signals.sites.filter((x) => x.placed && !x.dead).length);
  check(back === 1, `undone: signalled again (${back})`);
} finally {
  await browser.close();
}
console.log(errors.length ? `${errors.length} page errors` : 'no page errors', fail ? `, ${fail} FAILED` : ', all passed');
