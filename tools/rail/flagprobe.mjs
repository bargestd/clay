// The railway's flagman made in flight (src/rail/flagmen.ts, Adam's spawn kit): the camera far from crossing C, then
// 8 m from his post, out through his levels (15 to 180 m), away 1.2 km (he is let go) and back (made again). At each
// step: the longest frame, his level, the programs that came and went (three's programs by name and id); then what
// was downloaded under npc/ once the city was ready. On the look server (:5271).
//   node tools/rail/flagprobe.mjs [--vsync] [--preset=high] [--crossing=5] [--qset=k:v,...]
//   --qset=flagmen:0 the same path with him off (run once with him on first: it keeps his post's place in the temp folder)
import { launchGpuBrowser } from '../lib.mjs';
import os from 'os';

const opt = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.replace(/^--/, '').split('='); return [k, v ?? '1']; }));
const C = Number(opt.crossing ?? 5), preset = opt.preset ?? 'high';
const off = (opt.qset ?? '').includes('flagmen:0');
const browser = await launchGpuBrowser({ uncapped: !opt.vsync });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errs = [];
// (what Adam's kit and the uniform bring: every response under npc/ after the city is ready)
let kitBytes = 0, kitFiles = 0, counting = false;
page.on('response', async (r) => { if (!counting || !/\/npc\//.test(r.url())) return; try { const b = await r.body(); kitBytes += b.length; kitFiles++; } catch { /* (a worker's or a redirect) */ } });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:5271/?harness=1&q=${preset}&qset=sounds:0,engineVoices:0,sfxVoices:0${off ? '' : ',flagmen:1'}${opt.qset ? ',' + opt.qset : ''}`);
await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 240000, polling: 500 });
await page.evaluate(() => window.__accra.ready);
counting = true;
await page.waitForFunction(() => !!window.__accra.flagmanSites, null, { timeout: 120000, polling: 250 }).catch(() => {});
const site = off ? (await import('fs')).default.existsSync(`${os.tmpdir()}/accra-flagman-site${C}.json`) && JSON.parse((await import('fs')).default.readFileSync(`${os.tmpdir()}/accra-flagman-site${C}.json`, 'utf8'))
  : await page.evaluate((c) => window.__accra.flagmanSites().find((s) => s.crossing === c), C);
if (!off) (await import('fs')).default.writeFileSync(`${os.tmpdir()}/accra-flagman-site${C}.json`, JSON.stringify(site));
const [px, py] = site.post;
// (the frames' longest since the last call, kept in the page)
await page.evaluate(() => { window.__lf = 0; let last = performance.now(); const f = () => { const n = performance.now(); window.__lf = Math.max(window.__lf, n - last); last = n; requestAnimationFrame(f); }; requestAnimationFrame(f); });
const progs = () => page.evaluate(() => window.__accra.flagmen?.({ programs: true })?.programs ?? Array.from({ length: window.__accra.stats().programs }, (_, i) => 'p' + i));
const longest = () => page.evaluate(() => { const v = window.__lf; window.__lf = 0; return +v.toFixed(1); });
const man = () => page.evaluate((c) => window.__accra.flagmen?.()?.men.find((m) => m.crossing === c) ?? null, C);
const look = (d, h = 1.7) => page.evaluate(([x, y, d, h]) => window.__accra.look(x - d * 0.7071, y - d * 0.7071, h, 45, -3), [px, py, d, h]);
let have = new Set(await progs());
const diff = async (label) => {
  const now = new Set(await progs());
  const add = [...now].filter((p) => !have.has(p)), gone = [...have].filter((p) => !now.has(p));
  const m = await man();
  console.log(`${label}: longest frame ${await longest()} ms; level ${m?.level ?? '-'} inView ${m?.inView ?? '-'}; programs ${now.size} (+${add.length} -${gone.length})` +
    (add.length ? `\n   new: ${add.join(', ')}` : '') + (gone.length ? `\n   gone: ${gone.join(', ')}` : ''));
  have = now;
};
await look(400);
await page.evaluate(() => window.__accra.idle(90000));
await page.waitForTimeout(4000);
await diff('far, before');
await look(8);
if (off) await page.waitForTimeout(4000); else for (let i = 0; i < 300 && !(await man())?.inView; i++) await page.waitForTimeout(100);
await page.waitForTimeout(3000);
await diff('first made, 8 m');
for (const d of [15, 30, 60, 110, 180]) {
  await look(d, d > 60 ? 6 : 1.7);
  await page.waitForTimeout(5000);
  await diff(`at ${d} m`);
}
await look(1200, 30);
await page.waitForTimeout(5000);
await diff('dropped (1.2 km)');
await look(8);
if (off) await page.waitForTimeout(4000); else for (let i = 0; i < 300 && !(await man())?.inView; i++) await page.waitForTimeout(100);
await page.waitForTimeout(3000);
await diff('made again, 8 m');
console.log(`npc downloads after ready: ${kitFiles} files, ${(kitBytes / 1048576).toFixed(1)} MB`);
if (errs.length) console.log('console:\n' + [...new Set(errs)].slice(0, 15).join('\n'));
await browser.close();
