// Street things the game knocks down (src/game/broken.ts) leave the picture and the shadows where they stood: the copies nearest each place are found by system, knocked down, and looked for
// again. With --was, on the old code's page too: it must lose the same.   node tools/core/knocked.mjs [--at=street] [--q=high] [--is=URL] [--was=URL]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, at = arg('at', '1577,-5880'), c = CITY[at] ?? [...at.split(',').map(Number), 2, 0, 0];
const b = await launchGpuBrowser({ uncapped: true }), got = []; let bad = 0, spots = null;
const near = `window.near = (name, x, y) => { let n = 0; window.__accra.lighting.o.scene.traverse((o) => { if (!o.isInstancedMesh || !o.instanceMatrix) return; const g = o.parent?.name || o.name; if (g !== name) return;
  const a = o.instanceMatrix, d = a.data?.array ?? a.array, st = a.data?.stride ?? 16, of = a.offset ?? 0, all = window.copyCount(o); for (let i = 0; i < Math.min(all, d.length / st); i++) { const q = i * st + of; if (Math.hypot(d[q + 12] - x, -d[q + 14] - y) < 0.6) n++; } }); return n; };`;
try {
  for (const url of [arg('is', 'http://127.0.0.1:5271/'), arg('was', '')].filter(Boolean)) {
    const p = await (await b.newContext({ viewport: { width: 640, height: 360 } })).newPage(); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => { bad++; console.log(e.message.slice(0, 200)); });
    await p.goto(`${url}?harness=1&q=${arg('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0`); await waitForApp(p); await p.evaluate(near);
    await p.evaluate(async () => { const t = await import('/src/core/scene/told.ts').catch(() => null); window.copyCount = (o) => t?.copiesOf?.(o) ?? o.count; });
    await p.evaluate((c) => window.__accra.look(...c), c); await p.evaluate(() => window.__accra.idle(20000)); await p.waitForTimeout(2500);
    spots ??= await p.evaluate(([e, n]) => { const by = {}; window.__accra.lighting.o.scene.traverse((o) => { if (!o.isInstancedMesh || !o.instanceMatrix || !o.visible) return; const g = o.parent?.name || o.name; if (!/^(streetlights|shelters|signals|adstands|street and roof props|props|trade|wastebins|road signs|signs|roadsigns)$/.test(g)) return;
      const a = o.instanceMatrix, d = a.data?.array ?? a.array, st = a.data?.stride ?? 16, of = a.offset ?? 0; for (let i = 0; i < Math.min(window.copyCount(o), d.length / st); i++) { const q = i * st + of, x = d[q + 12], y = -d[q + 14], r = Math.hypot(x - e, y - n); if (r > 2 && r < 160) (by[g] ??= []).push([r, x, y]); } });
      return Object.fromEntries(Object.entries(by).map(([k, l]) => [k, l.sort((a, b) => a[0] - b[0]).filter((s, i, t) => !t.slice(0, i).some((u) => Math.hypot(u[1] - s[1], u[2] - s[2]) < 1)).slice(0, 4)])); }, c);
    const r = await p.evaluate(async (spots) => { const { broken } = await import('/src/game/broken.ts'), out = {}, count = () => Object.fromEntries(Object.entries(spots).map(([g, l]) => [g, l.map((s) => window.near(g, s[1], s[2]))])); const a = count(); for (const l of Object.values(spots)) for (const s of l) broken.add(s[1], s[2]); await new Promise((f) => setTimeout(f, 2500)); const z = count(); for (const g in spots) out[g] = [a[g], z[g]]; return out; }, spots);
    got.push(r); console.log(url); for (const g in r) console.log(`  ${g}: copies where ${r[g][0].length} stood ${r[g][0].join(' ')} -> ${r[g][1].join(' ')}`); await p.close();
  }
} finally { await b.close(); }
if (got[1]) for (const g in got[0]) if (got[0][g][1].join() !== got[1][g][1].join()) { bad++; console.log(`FAIL ${g}: the old code leaves ${got[1][g][1].join(' ')}`); }
console.log(bad ? `FAIL: ${bad}` : 'ok'); process.exit(bad ? 1 : 0);
