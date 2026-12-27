// What the new road signs and the retroreflection cost (Quality.signFaces, retro): an old build against this one, and this
// one with `retro` off, a page a variant, interleaved over rounds, uncapped, at the boards' own poses by day and by night
// (with a car's head lamps under the eye where the build has them). The first pose is taken again last, as a reference.
//   node tools/signs/retroprof.mjs --old=http://127.0.0.1:5194/ [--base=http://127.0.0.1:5193/] [--q=high] [--rounds=2] [--skipOff]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const base = args.base ?? 'http://127.0.0.1:5193/', q = args.q ?? 'high', rounds = Number(args.rounds ?? 2);
const variants = [...(args.old ? [['old', args.old, '']] : []), ['new-off', base, ',retro:0'], ['new', base, '']];
const P = [['board', 4320.2, -2322.4, 1.4, 304, 3], ['lines', 4310, -2316, 1.4, 304, -14]];
if (args.skipOff) variants.splice(variants.findIndex((v) => v[0] === 'new-off'), 1);
const size = q === 'ultra' ? { width: 2560, height: 1440 } : { width: 1920, height: 1080 };
const got = {}, med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const browser = await launchGpuBrowser({ uncapped: true });
try {
  for (let r = 0; r < rounds; r++) for (const [name, url, qs] of variants) {
    const page = await browser.newPage({ viewport: size });
    page.on('pageerror', (e) => console.log('  page error:', e.message));
    await page.goto(`${url}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${qs}`);
    await waitForApp(page);
    for (const night of [false, true]) {
      await page.evaluate((n) => window.__accra.setNight(n), night);
      for (const [id, x, y, h, hd, p] of [...P, ['again', ...P[0].slice(1)]]) {
        const s = await page.evaluate(async ([x, y, h, hd, p, on]) => {
          const a = window.__accra; a.look(x, y, h, hd, p);
          if (on) {
            const t = Math.PI / 180, dx = Math.sin(hd * t), dy = Math.cos(hd * t), g = a.groundAt(x, y), rec = [];
            for (const s of [-0.65, 0.65]) rec.push(x + dy * s + dx * 0.9, g + 0.75, -(y - dx * s + dy * 0.9), 30, dx, 0, -dy, Math.tan(1 * t), 21500, 20000, 16500, 1 / Math.tan(24 * t), 0.08, 1 / Math.tan(12 * t), 2, 0, 0, 0, 0, 0);
            a.lightsDebug({ lamps: rec });
          }
          await a.idle(15000); await new Promise((r) => setTimeout(r, 600));
          const dt = []; let last = performance.now();
          await new Promise((res) => { const f = () => { const n = performance.now(); dt.push(n - last); last = n; dt.length < 160 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
          dt.sort((m, n) => m - n); const st = a.stats();
          return { ms: dt[80], p99: dt[158], calls: st.calls, tris: st.tris, mb: st.gpuMemMB, cpu: st.cpuMs?.frame ?? -1, prog: st.programs };
        }, [x, y, h, hd, p, night && name !== 'old']);
        ((got[`${night ? 'night' : 'day'} ${id}`] ??= {})[name] ??= []).push(s);
        console.log(`  round ${r + 1} ${night ? 'night' : 'day'} ${id} ${name} ${s.ms.toFixed(2)}`);
      }
    }
    await page.close();
  }
} finally { await browser.close(); }
console.log(`${q} ${size.width}x${size.height}, ${rounds} rounds, median of 160 uncapped frames (ms): each round, then draws, M triangles, GPU MB, main thread ms`);
for (const [k, v] of Object.entries(got)) for (const [n, a] of Object.entries(v)) console.log(`${k.padEnd(12)} ${n.padEnd(8)} ${med(a.map((s) => s.ms)).toFixed(2)}  [${a.map((s) => s.ms.toFixed(2)).join(' ')}] p99 ${med(a.map((s) => s.p99)).toFixed(1)}  ${a.at(-1).calls}  ${(a.at(-1).tris / 1e6).toFixed(2)}  ${a.at(-1).mb.toFixed(0)}  ${med(a.map((s) => s.cpu)).toFixed(2)}`);
