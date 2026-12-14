// What the GPU's skinning reads at each of Adam's levels, and what reading fewer influences would move (Adam at scale,
// open item 2, 14 Dec 2026). People held at a level on the GPU's skinning (gpuSkin.ts), their pose as drawn; each
// vertex skinned here as the vertex stage does (nearcheck.mjs __gpuSkin's maths) with all the influences it reads, then
// with only its K heaviest (renormalised), and the distance between the two (mm), over each level's drawn vertices of
// the body and every garment. Also counts the influences that carry weight a vertex (what the data carries).
//   --level=near    the full rig (FullPalette, ADAM_SKIN8: 8 read), the near level's and the middle level's vertices
//   --level=far     the street's (StreetPalette: 4 read), the middle level's and the far level's vertices, and the
//                   levels' own cut skins (levels.bin: middle 2, far 1; ADR-0014) against the 4 read
//   node tools/human/scale/skincut.mjs --level=near|far [--people=12] [--port=4582]
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const level = opt('level', 'near'), people = Number(opt('people', '12')), port = Number(opt('port', '4582'));
const OUT = ROOT + `.cache/human-scale/skincut-${level}.json`;
mkdirSync(ROOT + '.cache/human-scale', { recursive: true });
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
let res;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  const ladder = level === 'near' ? '0/0/200/0/0' : '0/0/0/0/200';
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&seed=7&sounds=0&pool=4&sharedfar=0&gpuskin=1&gpuskinnear=1&qset=humanLadder:${ladder}`, { timeout: 900000 });
  for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people).catch(() => false); if (ok) break; await page.waitForTimeout(500); }
  const full = level === 'near';
  const t0 = Date.now();
  for (;;) {
    const n = await page.evaluate((full) => window.__street.people.filter((p) => p.h.object.visible && p.h.figure.gpuPalette && !!p.h.figure.gpuPalette.slots === full).length, full);
    if (n >= people || Date.now() - t0 > 90000) { console.log(`on the ${full ? 'full' : 'street'} palette: ${n} of ${people}`); break; }
    await page.waitForTimeout(1000);
  }
  await page.waitForTimeout(2000);
  await page.evaluate(() => { const s = window.__street; s.ladder.pick = () => {}; for (const p of s.people) { p.h.update = () => {}; p.h.see = () => p.h.seen; p.held = p.held || 'cmp'; } });
  await page.waitForTimeout(500);
  res = await page.evaluate((full) => {
    const s = window.__street, topo = s.kit.topology, levels = topo.levels ?? [];
    // (a geometry's rest skinned by a palette's matrices (3 x 4 rows a bone) with each vertex's K heaviest influences,
    // renormalised; `idx`/`w` the influences as read, `per` how many a vertex)
    const skin = (P, idx, w, per, rows, K, out) => {
      const n = P.length / 3, ord = new Int32Array(per);
      for (let v = 0; v < n; v++) {
        for (let j = 0; j < per; j++) ord[j] = j;
        const o = per * v;
        if (K < per) ord.sort((a, b) => w[o + b] - w[o + a]);
        let sum = 0;
        for (let j = 0; j < Math.min(K, per); j++) sum += w[o + ord[j]];
        const m = new Float64Array(12);
        for (let j = 0; j < Math.min(K, per); j++) {
          const wt = w[o + ord[j]] / (sum || 1);
          if (!wt) continue;
          const b = 12 * idx[o + ord[j]];
          for (let k = 0; k < 12; k++) m[k] += wt * rows[b + k];
        }
        const x = P[3 * v], y = P[3 * v + 1], z = P[3 * v + 2];
        for (let r = 0; r < 3; r++) out[3 * v + r] = m[4 * r] * x + m[4 * r + 1] * y + m[4 * r + 2] * z + m[4 * r + 3];
      }
      return out;
    };
    // (a geometry's influences as one array of `per` a vertex: skinIndex/skinWeight and, under ADAM_SKIN8, the second four)
    const inflOf = (g) => {
      const a = g.attributes, two = !!a.skinIndex1, per = two ? 8 : 4, n = a.position.count;
      const idx = new Uint16Array(per * n), w = new Float32Array(per * n);
      for (let v = 0; v < n; v++) for (let j = 0; j < per; j++) {
        const h = j >> 2, c = 4 * v + (j & 3);
        idx[per * v + j] = (h ? a.skinIndex1 : a.skinIndex).array[c];
        w[per * v + j] = (h ? a.skinWeight1 : a.skinWeight).array[c];
      }
      return { idx, w, per, n };
    };
    // (street palette rows from its bone texture's matrices: three's column-major 4 x 4 back to 3 x 4 rows)
    const rowsOf = (pal) => {
      if (pal.rows) return pal.rows;
      const b = pal.boneMatrices, n = b.length / 16, r = new Float32Array(12 * n);
      for (let i = 0; i < n; i++) for (let row = 0; row < 3; row++) for (let c = 0; c < 4; c++) r[12 * i + 4 * row + c] = b[16 * i + 4 * c + row];
      return r;
    };
    const stats = (d) => { const a = Array.from(d).sort((x, y) => x - y); return { n: a.length, p50: a[a.length >> 1] ?? 0, p99: a[Math.floor(0.99 * (a.length - 1))] ?? 0, max: a[a.length - 1] ?? 0 }; };
    const out = { people: 0, carried: {}, cut: {} };
    const add = (key, d) => { (out.cut[key] ??= []).push(...d); };
    const count = (key, w, per, use) => {
      const c = (out.carried[key] ??= new Array(per + 1).fill(0));
      for (let v = 0; v < w.length / per; v++) { if (use && !use[v]) continue; let k = 0; for (let j = 0; j < per; j++) if (w[per * v + j] > 0) k++; c[k]++; }
    };
    const used = (n, ids) => { const m = new Uint8Array(n); for (const i of ids) m[i] = 1; return m; };
    for (const p of s.people) {
      const f = p.h.figure, pal = f.gpuPalette;
      if (!pal || !!pal.slots !== full || !p.h.object.visible) continue;
      out.people++;
      const rows = rowsOf(pal), stature = p.h.statureM ?? 1.7;
      const meshes = [['body', f.body.geometry, true]];
      for (const m of f.garments?.children ?? []) if (m.isMesh && m.geometry?.attributes?.skinIndex) meshes.push(['garment', m.geometry, false]);
      for (const [kind, g, isBody] of meshes) {
        const I = inflOf(g), P = g.attributes.position.array, n = I.n;
        const all = skin(P, I.idx, I.w, I.per, rows, I.per, new Float64Array(3 * n));
        // (the vertices drawn: the body at each level by the level's render index; a garment all of its own)
        const sets = isBody ? levels.filter((l) => full ? l.name === 'near' || l.name === 'middle' : l.name === 'middle' || l.name === 'far').map((l) => [l.name, used(n, l.render)]) : [[full ? 'near' : 'far', null]];
        for (const [ln, use] of sets) count(`${kind}@${ln}`, I.w, I.per, use);
        for (const K of (I.per === 8 ? [4, 2, 1] : [2, 1])) {
          const cut = skin(P, I.idx, I.w, I.per, rows, K, new Float64Array(3 * n));
          for (const [ln, use] of sets) {
            const d = [];
            for (let v = 0; v < n; v++) if (!use || use[v]) d.push(1000 * Math.hypot(cut[3 * v] - all[3 * v], cut[3 * v + 1] - all[3 * v + 1], cut[3 * v + 2] - all[3 * v + 2]) / stature);
            add(`${kind}@${ln} K=${K} of ${I.per}`, d);
          }
        }
        // (the street's: the level's own cut skin, levels.bin: what ADR-0014 keeps there)
        if (!full && isBody) for (const l of levels.filter((l) => l.name === 'middle' || l.name === 'far')) {
          const nl = l.render.length, lp = new Float32Array(3 * nl), li = new Uint16Array(4 * nl), lw = new Float32Array(4 * nl);
          for (let i = 0; i < nl; i++) { const r = l.render[i]; lp.set(P.subarray(3 * r, 3 * r + 3), 3 * i); for (let j = 0; j < 4; j++) { li[4 * i + j] = l.skin.index[4 * i + j]; lw[4 * i + j] = l.skin.weight[4 * i + j]; } }
          const ls = skin(lp, li, lw, 4, rows, 4, new Float64Array(3 * nl)), d = [];
          for (let i = 0; i < nl; i++) { const r = l.render[i]; d.push(1000 * Math.hypot(ls[3 * i] - all[3 * r], ls[3 * i + 1] - all[3 * r + 1], ls[3 * i + 2] - all[3 * r + 2]) / stature); }
          add(`body@${l.name} level's own cut (${l.influences})`, d);
          count(`body@${l.name} level's own cut`, lw, 4, null);
        }
      }
    }
    const cut = {};
    for (const [k, d] of Object.entries(out.cut)) cut[k] = stats(d);
    return { people: out.people, carried: out.carried, cut };
  }, full);
} finally {
  writeFileSync(OUT, JSON.stringify(res ?? null, null, 1));
  await browser.close();
  await server.close();
}
// (mm per metre of stature, so in pixels at h px tall: mm/1000 * h)
const LINES = level === 'near' ? { near: 200 * 1.12, middle: 110 * 1.12 } : { middle: 60 * 1.12, far: 35 * 1.12 };
console.log(`people ${res.people}; influences carrying weight a vertex (count of vertices with 0..k):`);
for (const [k, c] of Object.entries(res.carried)) console.log(`  ${k.padEnd(34)} ${c.join(' ')}`);
console.log('moved by reading fewer (mm per metre of stature; px at the level\'s tallest with room):');
for (const [k, st] of Object.entries(res.cut)) {
  const ln = /@(\w+)/.exec(k)[1], h = LINES[ln];
  console.log(`  ${k.padEnd(40)} p50 ${st.p50.toFixed(2)} p99 ${st.p99.toFixed(2)} max ${st.max.toFixed(2)}` + (h ? `   px at ${h.toFixed(0)}: p99 ${(st.p99 / 1000 * h).toFixed(2)} max ${(st.max / 1000 * h).toFixed(2)}` : ''));
}
