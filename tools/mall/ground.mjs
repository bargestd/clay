// The ground outside is left out, or kept to a doorway's part of the picture, seen from inside the mall in the city (mainCull.indoors, .way), and the city and the sky outside the openings (.air): the same spot with that and with
// all of it drawn, from many places on both floors and all round; says where the two pictures differ.
//   node tools/mall/ground.mjs [--q=medium] [--shots=<folder>]      a picture that differs by more than 0.05 % of its pixels is kept
//     --out=14  from outside instead, a grid of so many metres round it, towards it: what of the shops is out of sight there (sight.rs), left out and drawn
//     --part=1/3  a third of the places, to run apart from the others
//     --places="-29,-9 …"  only these, east,north from the site's anchor; pictures of a `whole` view differ by what moves outside: nothing is cut there
import { mkdir, writeFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'medium'), dir = arg('shots', ''), A = [5178.9, 1337.8], DATUM = 43.294;
const b = await launchGpuBrowser();
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error:', e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`); await waitForApp(p);
  await p.evaluate(([x, y]) => window.__accra.look(x, y, 2, 285, 0), [A[0] + 25, A[1] - 9]); await p.evaluate(() => window.__accra.idle(60000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 60000 }); await p.waitForTimeout(1500);
  // the places: a grid over the plan, the ones from which some of the open air is seen, spread out
  const spots = await p.evaluate(() => { const c = window.__accra.mall().mall.core, o = [[], []], UP = 6; for (let e = -80; e < 60; e += 7) for (let n = -60; n < 95; n += 7) { if (c.from_in(e, n) !== 0) continue; const f = c.floor(e, n), t = c.step(e, n, f, 0, 0, 0.3), u = c.step(t[0], t[1], t[2], 0, 0, 0.3); /* (where a body has room: not in a shelf or a slit between two walls) */ if (Math.hypot(u[0] - t[0], u[1] - t[1]) < 0.02 && Math.hypot(t[0] - e, t[1] - n) < 0.6 && c.sees(t[0], t[1], t[2]) >>> 0) o[0].push([t[0], t[1], t[2] + 1.65]); const k = c.part_at(e, n, UP); if (k > 0 && k < 4 && c.sees(e, n, UP) >>> 0) o[1].push([e, n, null]); } return o; });
  const thin = (l, n) => l.filter((_, i) => i % Math.max(1, Math.ceil(l.length / n)) === 0), up = Number(arg('up', 4.7)); const more = arg('places', '').split(' ').filter(Boolean).map((t) => t.split(',').map(Number)), list = more.length ? await p.evaluate((l) => l.map(([e, n]) => ['down', e, n, window.__accra.mall().mall.core.floor(e, n) + 1.65]), more) : [...thin(spots[0], 16).map((s) => ['down', ...s]), ...thin(spots[1], 8).map((s) => ['up', s[0], s[1], up + 1.65])];
  console.log(`${spots[0].length} places below and ${spots[1].length} above see out; ${list.length} looked from, four ways each`); if (dir) await mkdir(dir, { recursive: true });
  const out = +arg('out', 0); if (out) { list.length = 0; list.push(...await p.evaluate((g) => { const c = window.__accra.mall().mall.core, o = []; for (let e = -130; e < 100; e += g) for (let n = -100; n < 140; n += g) { const d = c.from_in(e, n); if (d > 1 && d < 40 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => c.from_in(e + a * 0.8, n + b * 0.8) > 0 && c.unit_at(e + a * 0.8, n + b * 0.8) < 0)) o.push(['out', e, n, 0, (Math.atan2(-10 - e, 15 - n) * 180) / Math.PI]); } return o; }, out)); console.log(`${list.length} places round it, two ways each`); }
  const [part, of] = arg('part', '1/1').split('/').map(Number); let bad = 0, n = 0; const kinds = {};
  for (const [w, e, nn, z, to] of list.filter((_, i) => i % of === part - 1)) for (const h of out ? [to - 28, to + 28] : [20, 110, 200, 290]) {
    const r = await p.evaluate(async ([x, y, z, h, out]) => {
      const { mainCull: m } = await import('/src/render/mainCull.ts'), A = window.__accra, wait = (k) => new Promise((ok) => { const f = () => (k-- ? requestAnimationFrame(f) : ok()); f(); }), canvas = document.querySelector('canvas');
      A.look(x, y, out ? 1.7 : z - A.groundAt(x, y), h, out ? 2 : -4); await wait(12); A.look(x, y, out ? 1.7 : z - A.groundAt(x, y), h, out ? 2 : -4); await wait(10);
      const grab = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => { const c = new OffscreenCanvas(canvas.width, canvas.height), g = c.getContext('2d'); g.drawImage(canvas, 0, 0); ok({ c, d: g.getImageData(0, 0, c.width, c.height).data }); })));
      const s = A.mall().stats(), a = await grab(); await wait(20); const a2 = await grab();
      if (out) A.mall().mall.fitout.askWalls(false); const K = out ? [] : ['way', 'indoors', 'air', 'past', 'sealed', 'sunlit']; for (const k of K) Object.defineProperty(m, k, { configurable: true, get: () => (k !== 'indoors' && k !== 'sealed' ? null : false), set: () => {} });
      await wait(20); const c = await grab(); for (const k of K) { delete m[k]; m[k] = k !== 'indoors' && k !== 'sealed' ? null : false; } if (out) A.mall().mall.fitout.askWalls(true); await wait(1);
      const off = (u, v) => { let k = 0; for (let i = 0; i < u.length; i += 4) if (Math.abs(u[i] - v[i]) + Math.abs(u[i + 1] - v[i + 1]) + Math.abs(u[i + 2] - v[i + 2]) > 45) k++; return (400 * k) / u.length; };
      let lit = 0; for (let i = 0; i < a.d.length; i += 4000) lit += a.d[i]; const url = async (k) => { const b = await k.c.convertToBlob({ type: 'image/jpeg', quality: 0.85 }); return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer()).reduce((l, v) => (l.push(v), l), []).slice(0, 0))) || Array.from(new Uint8Array(await b.arrayBuffer())); };
      const d = off(a2.d, c.d), still = off(a.d, a2.d), keep = d > still * 3 + 0.05; return { d, still, lit, inside: s.inside, state: s.sealed ? 'sealed' : s.indoors ? 'no way out' : s.way === '0 0 1 1' ? 'whole' : s.way ? 'doorway' : 'as ever', air: s.air, sun: s.sun, pics: keep ? [await url(a2), await url(c)] : null };
    }, [A[0] + e, A[1] + nn, DATUM + z, h, out]);
    n++; kinds[`${w}: ${r.state}`] = (kinds[`${w}: ${r.state}`] ?? 0) + 1; if (!r.lit) { bad++; console.log('BLACK', w, e, nn, h); }
    if (r.pics) { bad++; console.log(`DIFFERS ${r.d.toFixed(2)} % (by itself ${r.still.toFixed(2)} %) ${w} ${(+e).toFixed(1)},${(+nn).toFixed(1)} heading ${h}: ${r.state}, open air ${r.air}, sun ${r.sun}`); if (dir) { await writeFile(`${dir}/${w}_${(+e).toFixed(1)}_${(+nn).toFixed(1)}_${h}_now.jpg`, Buffer.from(r.pics[0])); await writeFile(`${dir}/${w}_${(+e).toFixed(1)}_${(+nn).toFixed(1)}_${h}_all.jpg`, Buffer.from(r.pics[1])); } }
  }
  console.log(`${n} pictures, ${bad} wrong;`, JSON.stringify(kinds));
} finally { await b.close(); }
