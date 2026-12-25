// node tools/fish/rodhear.mjs <out folder> [--q=high,low] [--at=beach] [--kind=mullet] [--kg=<n>] [--secs=60]: what fishing with the rod sounds like in the game
// itself, recorded off the shore's own page (playground/shore.html) as its mixer plays it: <q>.webm, and what the game wrote into the sound bus, with when. The
// page's careful hand casts, strikes and reels. Whatever comes for the bait is told what it is (--kind) and comes in 2.5 s.
// Run in a turn of the one test page: tools/look/turn.sh run fish node …
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { launchGpuBrowser, ROOT } from '../lib.mjs';
import { giveLock, takeLock } from './kit.mjs';

const args = process.argv.slice(2), arg = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = args.find((a) => !a.startsWith('--'));
const QS = arg('q', 'high').split(','), AT = arg('at', 'beach'), KIND = arg('kind', 'mullet'), KG = +arg('kg', 0), SECS = +arg('secs', 60);
mkdirSync(OUT, { recursive: true });
await takeLock();
const stop = setTimeout(() => { console.log('out of time'); process.exit(1); }, (SECS + 60) * QS.length * 1000);
const vite = await createServer({ root: ROOT, configFile: join(ROOT, 'tools/vite.shore.config.ts'), cacheDir: 'node_modules/.vite-fish', logLevel: 'error', server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false, watch: null } });
await vite.listen();
const browser = await launchGpuBrowser();
let failed = 0;
try {
  for (const q of QS) {
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    page.on('pageerror', (e) => { failed++; console.log('page error', e.message.slice(0, 400)); });
    page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /sound|mixer|shader|program|fish|rod/i.test(m.text()))) { if (++failed < 8) console.log('page:', m.text().slice(0, 600)); } });
    // (whatever goes to the loudspeakers goes to a recorder too)
    await page.addInitScript(() => {
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to === this.context.destination && !window.__rec) {
          const d = this.context.createMediaStreamDestination(), rec = new MediaRecorder(d.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }), parts = [];
          connect.call(this, d); rec.ondataavailable = (e) => parts.push(e.data);
          window.__rec = { ctx: this.context, start: () => { rec.start(); window.__rec.t0 = performance.now(); }, stop: () => new Promise((ok) => { rec.onstop = async () => { const b = new Uint8Array(await new Blob(parts).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); ok(btoa(s)); }; rec.stop(); }) };
        }
        return connect.call(this, to, ...rest);
      };
      const SAB = SharedArrayBuffer; window.__sabs = [];
      window.SharedArrayBuffer = new Proxy(SAB, { construct(t, a) { const s = new t(...a); window.__sabs.push(s); return s; } });
    });
    await page.goto(`http://127.0.0.1:${vite.httpServer.address().port}/playground/shore.html?q=${q}&wash=2&ui=0&hold=1`);
    await page.evaluate(() => window.__shore.ready);
    const said = await page.evaluate(async ([at, kind, kg]) => {
      const S = window.__shore, sp = await import('/src/render/seaLife/species.ts'); let there = null;
      const go = S.angle.go(at).then((r) => { there = r; }, (e) => { there = String(e); });
      while (there === null) await S.play(0.25);
      await go;
      const A = S.life.game.angling, send = A.send;
      A.send = (m) => { if (m.type === 'rodFish') { const k = sp.FISH.findIndex((f) => f.id === kind), l = (sp.FISH[k].len[0] + sp.FISH[k].len[1]) / 2; m = { ...m, kind: k, long: l, kg: kg || (sp.FISH[k].heavy ?? 12) * l ** 3, wait: 2.5 }; } send(m); };
      return `isolated ${crossOriginIsolated}, there ${there}`;
    }, [AT, KIND, KG]);
    // (a key nobody listens to: browsers let sound on only after one)
    await page.keyboard.press('F8');
    const r = await page.evaluate(async ([secs]) => {
      const S = window.__shore, bus = await import('/src/sound/bus.ts'), sh = await import('/src/game/shared.ts');
      const sab = window.__sabs.find((s) => s.byteLength === bus.BUS_BYTES); if (!sab) return { error: 'no sound bus' };
      for (let i = 0; i < 80 && !window.__rec; i++) await S.play(0.1);
      if (!window.__rec) return { error: 'the mixer never started' };
      await S.play(3);
      const v = bus.busViews(sab), name = (o, k) => Object.keys(o).find((n) => o[n] === k) ?? k, log = [], was = [0, 0, 0]; let runs = '', does = -1, frames = 0;
      const rings = [['', bus.HDR.shots, v.ring], ['page ', bus.HDR.pageShots, v.pageRing]].map(([n, h, a]) => ({ n, h, a, at: Atomics.load(v.hdr, h) }));
      window.__rec.start(); const t0 = performance.now(), end = t0 + secs * 1000;
      while (performance.now() < end) {
        await S.play(0.04); frames++;
        const t = ((performance.now() - t0) / 1000).toFixed(2).padStart(6), d = S.angle.now()?.does;
        if (d !== does) { does = d; log.push(`${t}  -- ${name(sh.ROD, d)}`); }
        for (const g of rings) for (const n = Atomics.load(v.hdr, g.h); g.at < n; g.at++) { const o = (g.at % bus.SHOT_RING) * bus.SHOT_REC; log.push(`${t}  ${g.n}${name(bus.SH, g.a[o])} ${g.a[o + 1].toFixed(2)}, ${g.a[o + 2].toFixed(1)} m, side ${g.a[o + 3].toFixed(2)}, ${g.a[o + 6].toFixed(2)}`); }
        const on = [0, 1, 2, 3].map((k) => v.runs.subarray(k * bus.RUN_REC, (k + 1) * bus.RUN_REC)).filter((a) => a[0]).map((a) => `${name(bus.RUN, a[0])} x${a[1].toFixed(1)}`), now = on.map((s) => s.split(' ')[0]).join('+');
        if (now !== runs) { runs = now; log.push(`${t}  runs: ${on.join(', ') || 'nothing'}`); }
      }
      return { webm: await window.__rec.stop(), log, state: window.__rec.ctx.state, frames };
    }, [SECS]);
    console.log(`${q}: ${said}; ${r.error ?? `${r.state}, ${r.log.length} lines`}`);
    if (r.error) failed++; else { writeFileSync(join(OUT, `${q}.webm`), Buffer.from(r.webm, 'base64')); writeFileSync(join(OUT, `${q}.txt`), r.log.join('\n') + '\n'); }
    await page.evaluate(() => location.replace('about:blank')).catch(() => {}); await page.close();
  }
} catch (e) { console.log('failed', e.message.slice(0, 1500)); failed++; } finally {
  clearTimeout(stop);
  await browser.close(); await vite.close(); giveLock();
}
process.exit(failed ? 1 : 0);
