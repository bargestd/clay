// Every object's place in the world against what its matrix and its parent's make of it, frame after frame, standing, walking and driving: what src/render/stillMatrices.ts passed over
// wrongly would show here by name.   node tools/perf/matrices.mjs [--q=high] [--game] [--only=inside,front,osu,air]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, b = await launchGpuBrowser(); let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 640, height: 360 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => { bad++; console.log('page error', e.message.slice(0, 200)); });
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${arg('q', 'high')}${process.argv.includes('--game') ? '&game=1' : ''}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  const at = async (name, x, y, z, h, t, keys = []) => {
    await p.evaluate(([x, y, z, h, t]) => window.__accra.look(x, y, z, h, t), [x, y, z, h, t]); await p.evaluate(() => window.__accra.idle(25000)); for (const k of keys) await p.keyboard.down(k);
    const r = await p.evaluate(async () => {
      let S = null; const T = window.__accra; S = T.scene ?? T.mall?.()?.h?.scene; if (!S) return null; const out = new Map(); let n = 0, auto = 0, frames = 0; const f = () => new Promise((r) => requestAnimationFrame(r));
      const M = S.matrixWorld.clone();
      for (let i = 0; i < 90; i++) { await f(); frames++; if (i % 3) continue; n = auto = 0; S.traverse((o) => { n++; if (o.matrixAutoUpdate) auto++; if (!o.parent || !o.parent.matrixWorldAutoUpdate || !o.matrixWorldAutoUpdate) return; for (let x = o; x; x = x.parent) if (!x.visible) return; M.multiplyMatrices(o.parent.matrixWorld, o.matrix); const a = M.elements, b = o.matrixWorld.elements; let d = 0; for (let k = 0; k < 16; k++) d = Math.max(d, Math.abs(a[k] - b[k]) / (1 + Math.abs(a[k]))); if (d > 1e-6) { let s = o.name || o.type; for (let x = o.parent; x && x !== S; x = x.parent) s = `${x.name || x.type}/${s}`; const w = out.get(s) ?? [0, 0]; out.set(s, [w[0] + 1, Math.max(w[1], d)]); } }); }
      return { n, auto, wrong: [...out].sort((a, b) => b[1][1] - a[1][1]).slice(0, 12) };
    });
    for (const k of keys) await p.keyboard.up(k);
    if (!r) { console.log('no scene to look at'); bad++; return; } if (r.wrong.length) bad++; console.log(`${r.wrong.length ? 'LOOK' : 'ok  '} ${name}: ${r.n} objects, ${r.auto} look after their own`); for (const [k, v] of r.wrong) console.log(`       ${k}: ${v[0]} times, by ${v[1].toExponential(1)}`);
  };
  const only = arg('only', 'inside,front,osu,air').split(','), P = { inside: ['the mall, inside', 5180.9, 1420.4, 1.7, 145, 0], front: ['its front', 5172.9, 1437.8, 1.7, 152, 4, ['w']], osu: ['Osu, walking', 2600, -3300, 1.7, 60, 0, ['w']], air: ['from the air', 0, 0, 200, 40, -20, ['w']] };
  for (const k of only) await at(...P[k]);
  console.log(bad ? `${bad} to look at` : 'all ok');
} finally { await b.close(); }
