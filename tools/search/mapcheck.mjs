// The train stations, the airport and the mall on the maps and in Fly-to, in the game itself on the real GPU: each has its sign on the full-screen map, tells its name under the pointer
// and takes the waypoint; Fly-to finds them and the fuel stations by every name; a station given another company, and a stop taken away, are so in both at once. NOTHING IS SAVED:
// anything but GET is stopped here.
//   node tools/search/mapcheck.mjs [--base=http://127.0.0.1:5271/] [--out=map-signs]       under a minute; pictures in docs/screens/<out>/ (out of git)
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://127.0.0.1:5271/', out = join(ROOT, 'docs/screens', args.out ?? 'map-signs'); await mkdir(out, { recursive: true });
const t0 = Date.now(), late = setTimeout(() => { console.log('FAIL not done in 100 s'); process.exit(1); }, 100000); late.unref();
const browser = await launchGpuBrowser(), errors = [], fail = []; const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fail.push(what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 960 }, deviceScaleFactor: 1 });
  await page.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort()));
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`${base}?q=medium&life=0&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 120000, polling: 250 }); await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.openMs != null && window.__accra.editor !== undefined && window.__accra.minimap?.big && window.__accra.minimap?.info, null, { timeout: 60000, polling: 250 });
  console.log(`the game is up after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const places = await page.evaluate(async () => { const { sightsOf } = await import('/src/services/sights.ts'); return sightsOf(window.__accra.editor.host.worldEdits.data.rail); });
  const map = (x, y, mpp) => page.evaluate(([x, y, mpp]) => { const b = window.__accra.minimap.big; if (!b.open) b.show(); b.x = x; b.y = y; b.mpp = mpp; b.view(); }, [x, y, mpp]);
  const told = async () => { await page.mouse.move(700, 300); await page.mouse.move(800, 480); return page.evaluate(() => { const t = window.__accra.minimap.big.tip; return t.hidden ? '' : t.textContent; }); };
  const shot = async (name) => { await page.waitForTimeout(1200); await page.screenshot({ path: join(out, `${name}.png`) }); };

  // ---- the full-screen map
  for (const p of places) {
    await map(p.x, p.y, 4); const t = await told(); check(t === p.name + p.what, `${p.name} under the pointer (${t || 'nothing'})`);
    await page.mouse.click(800, 480); const w = await page.evaluate(() => window.__accra.waypoint.get()?.name ?? ''); check(w === p.name, `and the waypoint goes there (${w})`); await page.evaluate(() => window.__accra.waypoint.clear());
  }
  const at = (n) => places.find((p) => p.name.startsWith(n));
  await page.mouse.move(5, 5);
  for (const [n, name, mpp] of [['airport', 'Chale City International', 5], ['mall', 'Chale City Mall', 2], ['odo', 'Odo', 2], ['afienya', 'Afienya', 3]]) { await map(at(name).x, at(name).y, mpp); await shot(`big-${n}`); }
  await map(12000, 2000, 24); await shot('big-city'); await map(5200, 200, 9); await told(); await shot('big-middle');

  // ---- Fly-to
  await page.evaluate(() => { const b = window.__accra.minimap.big; if (b.open) b.hide(); window.__accra.look(0, -3000, 300, 20, -35); }); await page.keyboard.press('KeyT'); await page.waitForTimeout(600);
  const ask = async (q, name) => { await page.keyboard.press('Escape'); await page.keyboard.press('Slash'); await page.keyboard.press('Meta+a'); await page.keyboard.type(q); await page.waitForTimeout(350); if (name) await page.screenshot({ path: join(out, `find-${name}.png`) }); return page.evaluate(() => [...document.querySelectorAll('.fr-fly li[role=option]')].map((li) => li.textContent)); };
  await ask('a'); await page.waitForTimeout(1500);
  for (const [q, want, name] of [['tabora fuel stations', /filling station Tabora/, 'tabora'], ['boilmax', /BoilMax/, 'boilmax'], ['accra mall', /^Chale City Mall Accra Mall/, 'mall'], ['kotoka', /Kotoka/, 'kotoka'], ['airport', /^Chale City International Airport/, 'airport'], ['train stations', /train station/, 'trains'], ['afienya railway station', /^Afienya train station/, 'afienya']]) {
    const l = await ask(q, name); check(want.test(l[0] ?? ''), `"${q}" finds ${l[0] ?? 'nothing'}`);
  }

  // ---- as the editor changes them
  const sid = await page.evaluate(async () => { const { STATIONS } = await import('/src/fuel/stations.gen.ts'), s = STATIONS.find((s) => s.n === 'Tabora' && s.b !== 'gulp'); window.__accra.editor.host.worldEdits.put('fuel', s.id, { b: 'gulp' }); return s.id; });
  const l = await ask('gulp filling station tabora'); check(/^Gulp filling station Tabora/.test(l[0] ?? ''), `a station (${sid}) given another company is found by it (${l[0] ?? 'nothing'})`);
  await page.evaluate(() => window.__accra.editor.host.railNow().book.set([{ id: 'city-stop0-1', hidden: true }])); await page.waitForTimeout(300);
  const gone = await ask('odo train station'); check(!gone.some((t) => /^Odo train station/.test(t)), `a stop taken away is not found (${gone[0] ?? 'nothing'})`);
  const odo = at('Odo'); await page.keyboard.press('Escape'); await map(odo.x, odo.y, 4); const t = await told(); check(!/Odo/.test(t), `nor on the map (${t || 'nothing'})`);
} catch (e) { fail.push(String(e)); console.log('FAIL', e); } finally { await browser.close(); }
if (errors.length) { fail.push('errors'); console.log('page errors:\n' + [...new Set(errors)].slice(0, 8).join('\n')); }
console.log(fail.length ? `${fail.length} wrong` : 'all well'); process.exit(fail.length ? 1 : 0);
