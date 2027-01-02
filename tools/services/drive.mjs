// A car driven with the keys in the real game to every pump of some stations, in from both ends, and what is solid there: node tools/services/drive.mjs <out folder> [--ids=station,station] [--car=name] [--q=low]
// For each it says where it stopped (m along and across from the place to stand), whether "Hold to fill" was offered, and, where it stuck, which solid thing is at the corners of the car.
// The look server (:5271). Nothing is written: whatever is not a GET is stopped.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, out = process.argv[2], ROOT = new URL('../..', import.meta.url).pathname;
const ids = arg('ids', 'n3109313734').split(','), car = arg('car', 'lp-mercedes-amg-c63-coupe'), q = arg('q', 'low'); mkdirSync(out, { recursive: true });
const all = JSON.parse(readFileSync(`${ROOT}public/data/v1/services.json`, 'utf8')).stations;
const b = await launchGpuBrowser(), p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.route('**/*', (r) => (r.request().method() === 'GET' ? r.fallback() : r.abort())); p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
await p.goto(`http://127.0.0.1:5271/?harness=1&game=1&hud=1&bm=makola&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,gameTraffic:0`); await waitForApp(p); await p.waitForFunction(() => !!window.__accra?.game && window.__accra.services?.(), null, { timeout: 120000 });
await p.evaluate(() => {
  window.G = __accra.game; G.setView('game'); window.wait = (ms) => new Promise((r) => setTimeout(r, ms)); window.chunks = new Map();
  const send = G.send.bind(G); G.send = (m, t) => { if (m.type === 'chunk' && m.data) chunks.set(m.key, { cx: m.data.cx, cy: m.data.cy, tiles: m.data.tiles.map((x) => ({ ...x, h: x.h.slice() })), meshes: m.data.meshes.map((x) => ({ kind: x.kind, v: x.v.slice(), i: x.i.slice() })), prims: m.data.prims.slice() }); send(m, t); };
  /** what the player drives: east, north, height, heading (rad from north), speed */
  window.me = () => { const c = G.snapshot; for (let i = 0; i < c[15]; i++) { const r = 64 + i * 32; if (!(c[r + 8] & 4)) continue; const [x, y, z, w] = c.subarray(r + 3, r + 7); return { x: c[r] + c[1], y: c[2] - c[r + 2], up: c[r + 1], h: Math.atan2(1 - 2 * (y * y + z * z), -2 * (x * z - w * y)), v: c[12] }; } return null; };
  /** the solid things within r of a point, from `lo` to `hi` over the ground: a mesh's triangles by what they are of, and the boxes */
  window.solids = (x, y, r, lo, hi) => { const g = __accra.groundAt(x, y), out = []; for (const [key, c] of chunks) { const X = x - c.cx, Y = y - c.cy;
    for (const m of c.meshes) for (let t = 0; t < m.i.length; t += 3) { const P = [0, 1, 2].map((k) => [0, 1, 2].map((a) => m.v[m.i[t + k] * 3 + a])), mn = (a) => Math.min(...P.map((q) => q[a])), mx = (a) => Math.max(...P.map((q) => q[a])); if (mn(0) > X + r || mx(0) < X - r || mn(1) > Y + r || mx(1) < Y - r || mn(2) > g + hi || mx(2) < g + lo) continue; out.push(['mesh ' + m.kind, key % 4, [mn(0) + c.cx, mx(0) + c.cx, mn(1) + c.cy, mx(1) + c.cy].map((v) => +v.toFixed(2)), [mn(2) - g, mx(2) - g].map((v) => +v.toFixed(2))]); }
    for (let k = 0; k < c.prims.length; k += 14) { const q = [...c.prims.subarray(k, k + 14)], w = Math.hypot(q[4], q[5]); if (Math.hypot(q[1] - X, q[2] - Y) < r + w && Math.abs(q[3] - g) < hi + q[6]) out.push(['box', key, q.map((v) => +v.toFixed(2)), [+(q[1] + c.cx).toFixed(2), +(q[2] + c.cy).toFixed(2)]]); } } return out; };
});
const keys = new Set(), hold = async (want) => { for (const k of [...keys]) if (!want.includes(k)) { await p.keyboard.up(k); keys.delete(k); } for (const k of want) if (!keys.has(k)) { await p.keyboard.down(k); keys.add(k); } };
const deg = (a) => (a * 180) / Math.PI, norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** in to (x, y) along the heading h (rad), ahead or astern, with the keys; where it came to rest */
async function goIn(x, y, h, back) {
  let still = 0, last = null; const t0 = Date.now(), ux = Math.sin(h), uy = Math.cos(h);
  while (Date.now() - t0 < 45000) {
    const m = await p.evaluate(() => me()); if (!m) return null; const dx = x - m.x, dy = y - m.y, along = (dx * ux + dy * uy) * (back ? -1 : 1), off = dx * uy - dy * ux, turn = norm(h - m.h);
    // (the line steered for: the heading wanted bends towards it by how far off it is)
    const v = Math.abs(m.v), want = norm(turn + (back ? -1 : 1) * Math.max(-0.5, Math.min(0.5, off * 0.35))), k = [];
    if (along < 0.25 && v < 0.5) { await hold([]); await p.waitForTimeout(900); last = await p.evaluate(() => me()); break; }
    const top = Math.max(0.6, Math.min(4, along * 0.7)); if (v < top && along > 0.1) k.push(back ? 'KeyS' : 'KeyW'); else if (v > top + 0.5 || along < 0.1) k.push('Space');
    if (Math.abs(want) > 0.03) k.push((want > 0) !== back ? 'KeyD' : 'KeyA');
    await hold(k); still = v < 0.12 && along > 0.5 ? still + 1 : 0; last = m; if (still > 45) { await hold([]); return { ...last, stuck: true }; } await p.waitForTimeout(40);
  }
  await hold([]); return last;
}
for (const id of ids) {
  const s = all.find((a) => a.id === id); console.log(`== ${id} ${s.n ?? s.b} (${s.b})`); let first = true;
  const ds = []; for (let i = 0; i < s.d.length; i += 3) ds.push({ x: s.x + s.d[i] / 100, y: s.y + s.d[i + 1] / 100, h: (s.d[i + 2] / 10) * Math.PI / 180 });
  // (--back=169,172: the reverse key only, no steering, from the far end of the island at those headings and some distances off it: what stops a car that is not square to it)
  const BACK = arg('back', ''); if (BACK) { const L = ds.at(-1), F = ds[0], along = Math.atan2(F.x - L.x, F.y - L.y);
    for (const side of [1, -1]) for (const off of [1.75, 2.2]) for (const hd of BACK.split(',').map(Number)) {
      const x = L.x + Math.sin(L.h) * off * side - Math.sin(along) * 6.2, y = L.y + Math.cos(L.h) * off * side - Math.cos(along) * 6.2;
      await p.evaluate(async ([m, x, y, a, first]) => { G.pg.scene('drive', { model: m, x, z: -y, heading: a }); await wait(first ? 9000 : 1500); if (first) await __accra.idle(20000); for (let i = 0; i < 100 && !me(); i++) { if (i % 25 === 24) G.pg.scene('drive', { model: m, x, z: -y, heading: a }); await wait(200); } await wait(900); }, [car, x, y, hd, first]); first = false;
      const a = await p.evaluate(() => me()); if (!a) { console.log('no car'); continue; } await hold(['KeyS']); let b = a, best = a, t = 0; for (; t < 90; t++) { await p.waitForTimeout(60); b = await p.evaluate(() => me()); if (!b) break; if (t > 25 && Math.abs(b.v) < 0.1) break; best = b; } await hold([]); b ??= best;
      const near = await p.evaluate(([x, y, h]) => { const o = {}; for (const [n, a, c] of [['back left', -2.35, -0.95], ['back right', -2.35, 0.95], ['left', 0, -0.95], ['right', 0, 0.95]]) { const X = x + Math.sin(h) * a + Math.cos(h) * c, Y = y + Math.cos(h) * a - Math.sin(h) * c, l = solids(X, Y, 0.35, 0.05, 1.5).filter((q) => q[0] !== 'mesh 0'); if (l.length) o[n] = l.slice(0, 3); } return o; }, [b.x, b.y, b.h]);
      console.log(`reversing, side ${side}, ${off} m off the pumps, heading ${hd}: went ${Math.hypot(b.x - a.x, b.y - a.y).toFixed(2)} m to ${b.x.toFixed(2)} ${b.y.toFixed(2)}, now heading ${deg(b.h).toFixed(1)}; ${JSON.stringify(near)}`);
      await p.screenshot({ path: `${out}/back-${side}-${off}-${hd}.jpg`, type: 'jpeg', quality: 85 }); } continue; }
  for (const [n, d] of ds.entries()) for (const side of [1, -1]) {
    // (the place to stand: 1.75 m out from the pump's face; the car along the island)
    const at = { x: d.x + Math.sin(d.h) * 1.75 * side, y: d.y + Math.cos(d.h) * 1.75 * side }, lane = d.h + Math.PI / 2;
    for (const [how, h, back] of [['ahead', lane, false], ['ahead, other end', lane + Math.PI, false], ['astern', lane, true]]) {
      if (n && how === 'astern') continue; const k = back ? 1 : -1; let far = 13, st = null, r = null; for (;;) { st = null;
      for (; far >= 7; far -= 2) { await p.evaluate(async ([m, x, y, a, first]) => { G.pg.scene('drive', { model: m, x, z: -y, heading: a }); await wait(first ? 9000 : 1200); if (first) await __accra.idle(20000); for (let i = 0; i < 100 && !me(); i++) { if (i % 25 === 24) G.pg.scene('drive', { model: m, x, z: -y, heading: a }); await wait(200); } await wait(900); }, [car, at.x + Math.sin(h) * far * k, at.y + Math.cos(h) * far * k, deg(h), first]); first = false;
        st = await p.evaluate(() => { const m = me(); return m && { ...m, over: m.up - __accra.groundAt(m.x, m.y) }; }); if (st && st.over < 1.2) break; st = null; }
      if (!st) break; r = await goIn(at.x, at.y, h, back); if (r?.stuck && Math.hypot(r.x - st.x, r.y - st.y) < 0.5 && far > 7) { far -= 2; continue; } break; }
      if (!st) { console.log(`pump ${n} side ${side} ${how}: nowhere to start from (7 to 13 m out is on top of something)`); continue; }
      if (!r) { console.log('no car'); continue; }
      const say = await p.evaluate(() => { const e = [...document.querySelectorAll('.svc-pump,[class*=svc]')].filter((x) => x.offsetParent !== null || getComputedStyle(x).position === 'fixed').map((x) => x.textContent).filter(Boolean); return [e[0]?.slice(0, 70), __accra.services().play?.at]; }), ux = Math.sin(h), uy = Math.cos(h), dx = r.x - at.x, dy = r.y - at.y;
      console.log(`pump ${n} side ${side} ${how} (from ${far} m): ${r.stuck ? 'STUCK' : 'stopped'} along ${(dx * ux + dy * uy).toFixed(2)} across ${(dx * uy - dy * ux).toFixed(2)} turned ${deg(norm(r.h - h)).toFixed(0)} deg; offered ${JSON.stringify(say)}`);
      if (r.stuck) { const f = `${id}-${n}-${side}-${how.replace(/\W+/g, '')}`; await p.screenshot({ path: `${out}/${f}.jpg`, type: 'jpeg', quality: 88 }); for (const [name, a, c] of [['front left', 2.35, -0.95], ['front right', 2.35, 0.95], ['back left', -2.35, -0.95], ['back right', -2.35, 0.95]]) { const qx = r.x + Math.sin(r.h) * a + Math.cos(r.h) * c, qy = r.y + Math.cos(r.h) * a - Math.sin(r.h) * c, near = await p.evaluate(([x, y]) => solids(x, y, 0.45, 0.12, 1.5).slice(0, 6), [qx, qy]); if (near.length) console.log('  ', name, qx.toFixed(2), qy.toFixed(2), JSON.stringify(near)); } }
    }
  }
  // (the plan of what is solid within 20 m, for tools/services/plan.py to draw)
  writeFileSync(`${out}/${id}.json`, JSON.stringify({ x: s.x, y: s.y, d: ds, solids: await p.evaluate(([x, y]) => solids(x, y, 20, 0.12, 1.5), [s.x, s.y]) }));
  await p.evaluate(([x, y]) => { G.setView('editor'); __accra.setFov?.(60); __accra.look(x, y, 38, 0, -89.9); }, [s.x, s.y]); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}/${id}-top.jpg`, type: 'jpeg', quality: 90 }); await p.evaluate(() => G.setView('game'));
}
await b.close();
