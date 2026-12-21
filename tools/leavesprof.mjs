// What the fallen leaves cost (src/render/leaves.ts; Quality.leaves): a street in Osu lined with forty trees that have
// them, the leaves on and off in turns on the same page, uncapped (perf-measure's protocol). The trees come in by the
// saved edits the page reads, changed on the way to it: nothing is written.
//   node tools/leavesprof.mjs --url=http://localhost:5271/ [--q=high,low] [--rounds=5] [--poses=under,street] [--plain: no trees added, the city's own] [--set=full] [--sp=0,1,3] [--shots=folder: pictures, no numbers] [--hide=leaves_sheet,leaves_lying0: off = all but those parts] [--times=9 --parts=leaves_lying: those parts drawn 9 times a frame against once; divide by 8]   (full: every slider up)
import { launchGpuBrowser, waitForApp } from './lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const url = opt('url', 'http://localhost:5271/'), rounds = +opt('rounds', 5), full = opt('set', '') === 'full';
const leaves = full ? { ground: 0.4, fall: 15, spread: 1.5, pile: 0.2 } : {};
const plain = process.argv.includes('--plain');
const POSES = { bench: [1089.5, -4326.9, 1.7, 77, -3],  under: [4403, -5146, 1.7, 150, -25], street: [4370, -5134.5, 1.7, 120, -4], over: [4404, -5154, 30, 120, -40], away: [1452, -7145, 150, 0, -18] };
const only = opt('poses', Object.keys(POSES).join(',')).split(',');
const sps = opt('sp', '0,1,3').split(',').map(Number), shots = opt('shots', '');
const added = [];
for (let i = 0; i < 40; i++) { const d = (i >> 1) * 8 - 60, s = i & 1 ? 8 : -8; added.push({ id: `leaftest:${i}`, x: 4404 + 0.863 * d + 0.505 * s, y: -5154 - 0.505 * d + 0.863 * s, sp: sps[i % sps.length], k: 18 + (i % 4), leaves }); }
const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const browser = await launchGpuBrowser({ uncapped: true });
try {
  for (const q of opt('q', 'high').split(',')) {
    const page = await browser.newPage(q === 'low' ? { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true } : { viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
    if (!plain) await page.route('**/edits/world.json*', async (r) => { const res = await r.fetch(), j = await res.json(); for (const a of added) { const ci = Math.floor((a.x - D[0]) / D[2]), cj = Math.floor((a.y - D[1]) / D[2]); const b = ((j.blocks ??= {})[`${ci},${cj}`] ??= {}); ((b.plants ??= {}).added ??= []).push(a); } await r.fulfill({ response: res, json: j }); });
    const D = await (async () => { const m = /detail["']?\s*:\s*\[([^\]]+)\]/.exec(await (await fetch(new URL(opt('manifest', 'data/v1/manifest.json'), url))).text()); const v = m[1].split(',').map(Number); return [v[0], v[1], 500]; })();
    await page.goto(`${url}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${opt('qset', '') && `,${opt('qset', '')}`}`);
    await waitForApp(page);
    if (opt('times', '')) await page.evaluate(([n, p]) => { window.__lfTimes = n; window.__lfParts = p; }, [+opt('times', '9'), opt('parts', 'leaves_').split(',')]);
    if (opt('hide', '')) await page.evaluate((h) => { window.__lfHide = h; }, opt('hide', '').split(','));
    for (const [pid, p] of Object.entries(POSES).filter(([k]) => only.includes(k))) {
      await page.evaluate((v) => window.__accra.look(...v), p);
      await page.evaluate(() => window.__accra.idle(90000));
      await page.waitForTimeout(1500);
      if (shots) { await page.screenshot({ path: `${shots}/${q}_${pid}_${sps.join('-')}.png` }); continue; }
      const r = { off: [], on: [] }, p99 = { off: [], on: [] }, cpu = { off: [], on: [] }, s = {};
      for (let k = 0; k < rounds; k++) for (const on of k & 1 ? [true, false] : [false, true]) {
        const o = await page.evaluate(async (v) => {
          const A = window.__accra, hide = window.__lfHide;
          if (hide && window.__lfLayer === undefined) window.__lfLayer = A.leaves.group.children[0].layers.mask === 0 ? 0 : Math.log2(A.leaves.group.children[0].layers.mask);
          // (--hide: "off" is the leaves without those parts, moved to a layer nothing draws; "on" all of them)
          if (hide) { A.leaves.enabled = true; for (const m of A.leaves.group.children) if (hide.some((h) => m.name.startsWith(h))) m.layers.set(v ? window.__lfLayer : 31); }
          else if (window.__lfTimes) {
            // (--times=N --parts=...: "on" draws those parts N times a frame, "off" once; the difference over N - 1 is one pass)
            const L = A.leaves; L.enabled = true; window.__lfCopies ??= [];
            if (!window.__lfCopies.length) for (const m of [...L.group.children]) if (window.__lfParts.some((h) => m.name.startsWith(h)))
              for (let k = 1; k < window.__lfTimes; k++) { const c = new m.constructor(m.geometry, m.material); c.name = m.name + '_copy'; c.renderOrder = m.renderOrder; c.frustumCulled = false; c.receiveShadow = true; c.layers.mask = m.layers.mask; c.onBeforeRender = () => { c.visible = m.visible; }; L.group.add(c); window.__lfCopies.push([c, m]); }
            for (const [c, m] of window.__lfCopies) { c.layers.mask = v ? m.layers.mask : 0; c.visible = m.visible; }
            if (v) { window.__lfSync ??= setInterval(() => { for (const [c, m] of window.__lfCopies) c.visible = m.visible; }, 4); }
          }
          else if (A.leaves) A.leaves.enabled = v;
          await new Promise((f) => setTimeout(f, 400));
          const dt = [], ms = []; let last = performance.now();
          const L = A.leaves, was = L?.update; if (L && v) L.update = function (...a) { const t = performance.now(); was.apply(this, a); ms.push(performance.now() - t); };
          await new Promise((f) => { let n = 0; const g = () => { const t = performance.now(); dt.push(t - last); last = t; if (++n < 240) requestAnimationFrame(g); else f(); }; requestAnimationFrame(g); });
          if (L && v) delete L.update;
          dt.sort((a, b) => a - b); const t = A.stats();
          return { m: dt[120], w: dt[237], page: ms.length ? ms.reduce((a, b) => a + b) / ms.length : 0, calls: t.calls, tris: t.tris, programs: t.programs, mb: t.memory.leaves, st: L ? { ...L.st } : null };
        }, on);
        const n = on ? 'on' : 'off'; r[n].push(o.m); p99[n].push(o.w); cpu[n].push(o.page); s[n] = o;
      }
      const a = med(r.off), b = med(r.on), t = s.on.st;
      console.log(`${q} ${pid.padEnd(7)} off ${a.toFixed(2)} on ${b.toFixed(2)} ms (${(b - a >= 0 ? '+' : '') + (b - a).toFixed(2)}), p99 ${med(p99.off).toFixed(1)} / ${med(p99.on).toFixed(1)} | page ${med(cpu.on).toFixed(3)} ms, worker ${t?.ms.toFixed(3)} ms | draws ${s.off.calls} -> ${s.on.calls}, tris ${((s.on.tris - s.off.tris) / 1e3).toFixed(1)}k, programs ${s.off.programs} / ${s.on.programs}, leaves ${((s.on.mb ?? 0) / 1048576).toFixed(1)} MB | beds ${t?.beds} drawn ${t?.drawn} lying ${t?.lying}`);
    }
    await page.close();
  }
} finally { await browser.close(); }
