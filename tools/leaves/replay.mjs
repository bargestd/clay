// The game's leaves worker replayed: what the page sends it (src/render/leaves.ts -> src/workers/leaves.worker.ts) is
// recorded on a walk down a street, then fed to two builds of wasm/accra-leaves (feature `game`) in node, the worker's
// own calls made the way each build's worker makes them, and every frame's reply compared: the lying and flying leaves'
// lists word for word, the sheets' tiles as a set (their slots by what the slot holds), the corners asked for, the
// counts. Then the same replay timed, the two builds in turns.
//   node tools/leaves/replay.mjs record --url=http://localhost:5271/ --q=ultra --out=FILE [--frames=900]
//   node tools/leaves/replay.mjs run --rec=FILE --a=OLD.wasm[:old] --b=NEW.wasm[:new] [--rounds=5]
// (`:old` a build whose worker packs the reply in TypeScript, as before 21 Dec 2026; `:new` one that packs it in Rust)
import { readFileSync, writeFileSync } from 'node:fs';
import { serialize, deserialize } from 'node:v8';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const mode = process.argv[2];
const CARS_AT = 64, STREET_MAX = 512, F_HEAD = 32, MAT = 17, HEIGHTS_MAX = 48, LEAF_U = 8, SHEET_F = 8, BEDF = 16;
const OUT = { info: 8, rest: 20, air: 23, sheet: 26, ask: 29, heights: 30, ms: 31 };
const IN_WORDS = CARS_AT + 16 * 8 + STREET_MAX * 12;
const wordsFor = (cap, air, slots) => Math.max(IN_WORDS, F_HEAD + (cap + air) * LEAF_U + slots * SHEET_F + 8192 + HEIGHTS_MAX * (1 + MAT * MAT * 4));

if (mode === 'record') {
  const { launchGpuBrowser, waitForApp } = await import('../lib.mjs');
  const url = opt('url', 'http://localhost:5271/'), q = opt('q', 'ultra'), frames = +opt('frames', 900);
  const browser = await launchGpuBrowser({ uncapped: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    // every message to the leaves' worker, copied before it goes (a frame: its inputs only)
    await page.addInitScript(() => {
      const W = window.Worker; const rec = window.__lfRec = [];
      window.Worker = class extends W {
        constructor(u, o) {
          super(u, o);
          if (o?.name !== 'leaves') return;
          const post = this.postMessage.bind(this);
          this.postMessage = (m, t) => {
            if (m.type === 'frame') rec.push({ type: 'frame', words: new Uint32Array(m.buf, 0, 64 + 16 * 8 + 512 * 12).slice() });
            else rec.push(structuredClone(m));
            post(m, t);
          };
        }
      };
    });
    await page.goto(`${url}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
    await waitForApp(page);
    // down the Osu street the leaves profiler uses, looking about, then standing under a tree turning round
    await page.evaluate(async (frames) => {
      const A = window.__accra;
      A.look(4370, -5134.5, 1.7, 120, -4); await A.idle(90000);
      for (let i = 0; i < frames; i++) {
        const t = i / frames, s = t * 70;
        if (t < 0.7) A.look(4370 + 0.863 * s, -5134.5 - 0.505 * s, 1.7, 120 + 25 * Math.sin(i * 0.02), -4 - 8 * Math.sin(i * 0.013));
        else A.look(4403, -5146, 1.7, 150 + (t - 0.7) * 1200, -25);
        await new Promise((f) => requestAnimationFrame(() => f()));
      }
    }, frames);
    const rec = await page.evaluate(() => window.__lfRec);
    writeFileSync(opt('out', 'leaves.rec'), serialize(rec));
    console.log(`recorded ${rec.length} messages, ${rec.filter((m) => m.type === 'frame').length} frames`);
  } finally { await browser.close(); }
} else if (mode === 'run') {
  const rec = deserialize(readFileSync(opt('rec', 'leaves.rec')));
  const load = async (spec) => {
    const [file, kind = 'new'] = spec.split(':');
    const { instance } = await WebAssembly.instantiate(readFileSync(file), {});
    return { w: instance.exports, kind };
  };
  /** one replay of the recording through a build; each frame's reply handed to `seen` (or not, when timing) */
  const replay = (b, seen) => {
    const w = b.w; let buf = null, cap = 0; const owed = []; let ms = 0;
    const ROW = 32 * MAT * 4;
    for (const m of rec) {
      switch (m.type) {
        case 'start': w.start(m.cap, m.reach, m.air, m.far, m.slots, m.x0, m.z0, m.loose ? 1 : 0); buf = new ArrayBuffer(Math.ceil(wordsFor(m.cap, m.air, m.slots) / 2) * 8); cap = m.cap; break;
        case 'halves': { const p = w.halves(), h = new Float32Array(w.memory.buffer, p, 128); h.set(m.half.subarray(0, 64)); h.set(m.halfW.subarray(0, 64), 64); break; }
        case 'beds': { const n = m.beds ? m.beds.length / BEDF : 0; if (m.beds) { const p = w.floats(m.beds.length); new Float32Array(w.memory.buffer, p, m.beds.length).set(m.beds); } w.beds(m.key, n, m.cx, m.cz); if (n) w.bounds(m.key); break; }
        case 'mesh': {
          const np = m.pos.length, ni = m.index?.length ?? 0, e = m.m, a = w.floats(9 + np), bi = w.ints(ni), f = new Float32Array(w.memory.buffer, a, 9 + np);
          f[0] = e[0]; f[1] = e[1]; f[2] = e[2]; f[3] = e[4]; f[4] = e[5]; f[5] = e[6]; f[6] = e[8]; f[7] = e[9]; f[8] = e[10]; f.set(m.pos, 9);
          if (m.index) new Uint32Array(w.memory.buffer, bi, ni).set(m.index);
          w.mesh(m.id, np, ni, e[12], e[13], e[14]); break;
        }
        case 'unmesh': w.unmesh(m.id); break;
        case 'corners': new Float32Array(w.memory.buffer, w.floats(m.v.length), m.v.length).set(m.v); w.corners(m.v.length / 3); break;
        case 'ground': w.ground_changed(m.x0, m.z0, m.x1, m.z1); break;
        case 'wet': w.wet(m.wet); break;
        case 'paint': { const sp = w.leaf_in(m.k); w.paint(sp); w.picture(sp, 0); for (const q of [0, 1, 2]) w.levels(sp, q); if (m.last) w.painted(); break; }
        case 'frame': {
          const u = new Uint32Array(buf), f = new Float32Array(buf), d = new Float64Array(buf, 0, 4);
          u.set(m.words); u.fill(0, m.words.length, F_HEAD + 64);
          const t0 = performance.now();
          // (as each build's worker does it: src/workers/leaves.worker.ts frame)
          const [x, y, z, now] = d, dt = f[8], fpx = f[9], nv = u[10], ng = u[11];
          if (nv) new Float32Array(w.memory.buffer, w.snap(nv), nv * 12).set(f.subarray(CARS_AT + 16 * 8, CARS_AT + 16 * 8 + nv * 12));
          const room = w.floats(22 + 80 * 8);
          let n = nv ? w.street(nv, f[12], f[13], f[14], f[15], x, z) : 0;
          const s = new Float32Array(w.memory.buffer, room, 22 + 80 * 8);
          s.set(f.subarray(16, 16 + 22));
          if (b.kind === 'new') { if (ng) { s.set(f.subarray(CARS_AT, CARS_AT + ng * 8), 22 + n * 8); w.game_cars(22 + n * 8, ng, now); } }
          else for (let i = 0; i < ng; i++) s.set(f.subarray(CARS_AT + i * 8, CARS_AT + i * 8 + 8), 22 + (n + i) * 8);
          n += ng;
          w.step(dt, x, y, z, fpx, n);
          const inf = new Float64Array(w.memory.buffer, w.info(), 12);
          d[0] = inf[0]; d[1] = inf[1];
          for (let i = 0; i < 12; i++) f[OUT.info + i] = inf[i];
          if (b.kind === 'new') {
            const all = new Uint32Array(w.memory.buffer, w.reply(u.length - F_HEAD), w.reply_len());
            u.set(all.subarray(0, 11), OUT.rest); u.set(all.subarray(11), F_HEAD);
          } else {
            let at = F_HEAD;
            const put = (which, r, word) => { const c = w.len(which, r); if (at + c > u.length) { u[word] = 0; return; } u[word] = c; u.set(new Uint32Array(w.memory.buffer, w.list(which, r), c), at); at += c; };
            const fresh = inf[3] === 1;
            for (let r = 0; r < 3; r++) { if (fresh) put(0, r, OUT.rest + r); else u[OUT.rest + r] = 0; }
            for (let r = 0; r < 3; r++) put(1, r, OUT.air + r);
            for (let r = 0; r < 3; r++) put(2, r, OUT.sheet + r);
            put(4, 0, OUT.ask);
            const nw = w.len(3, 0);
            if (nw) for (const k of new Uint32Array(w.memory.buffer, w.list(3, 0), nw)) if (!owed.includes(k)) owed.push(k);
            const tex = new Float32Array(w.memory.buffer, w.list(5, 0), w.len(5, 0));
            const k = Math.min(owed.length, HEIGHTS_MAX, Math.floor((u.length - at) / (1 + MAT * MAT * 4)));
            u[OUT.heights] = k;
            for (let i = 0; i < k; i++) { const slot = owed[i], o = Math.floor(slot / 32) * MAT * ROW + (slot % 32) * MAT * 4; u[at++] = slot; for (let j = 0; j < MAT; j++) { f.set(tex.subarray(o + j * ROW, o + j * ROW + MAT * 4), at); at += MAT * 4; } }
            owed.splice(0, k);
          }
          const dt1 = performance.now() - t0; ms += dt1; (b.times ??= []).push(dt1);
          seen?.(u, f);
          break;
        }
      }
    }
    return ms;
  };
  /** a frame's reply in a form two builds can be held to: the sheets' slots by their heights */
  const canon = () => {
    const tex = new Map(), frames = [];
    return { frames, seen: (u, f) => {
      const o = { info: Array.from(f.subarray(OUT.info, OUT.info + 12)), rest: [], air: [], sheet: [], ask: null };
      let at = F_HEAD;
      for (let r = 0; r < 3; r++) { const n = u[OUT.rest + r]; o.rest.push(n ? u.slice(at, at + n) : null); at += n; }
      for (let r = 0; r < 3; r++) { const n = u[OUT.air + r]; o.air.push(u.slice(at, at + n)); at += n; }
      const sheets = [];
      for (let r = 0; r < 3; r++) { const n = u[OUT.sheet + r]; sheets.push(f.slice(at, at + n)); at += n; }
      { const n = u[OUT.ask]; o.ask = u.slice(at, at + n); at += n; }
      for (let i = 0; i < u[OUT.heights]; i++) { const slot = u[at++]; tex.set(slot, Buffer.from(u.slice(at, at + MAT * MAT * 4).buffer).toString('base64')); at += MAT * MAT * 4; }
      for (const s of sheets) { const rows = []; for (let i = 0; i < s.length; i += SHEET_F) { const r = Array.from(s.subarray(i, i + SHEET_F)); r[3] = tex.get(r[3]) ?? `slot${r[3]}?`; rows.push(JSON.stringify(r)); } rows.sort(); o.sheet.push(rows.join('|')); }
      frames.push(o);
    } };
  };
  const A = await load(opt('a')), B = await load(opt('b'));
  const ca = canon(), cb = canon();
  replay(A, ca.seen); replay(B, cb.seen);
  const eq = (x, y) => x === y || (x && y && x.length === y.length && x.every((v, i) => v === y[i]));
  const bad = { info: 0, rest: 0, air: 0, sheet: 0, ask: 0 }; let first = -1, words = 0; const infoAt = new Set();
  ca.frames.forEach((a, i) => {
    const b = cb.frames[i]; let off = false;
    if (!eq(a.info, b.info)) { bad.info++; off = true; a.info.forEach((v, k) => { if (v !== b.info[k]) infoAt.add(k); }); }
    for (let r = 0; r < 3; r++) { if (!eq(a.rest[r], b.rest[r])) { bad.rest++; off = true; } if (!eq(a.air[r], b.air[r])) { bad.air++; off = true; } if (a.sheet[r] !== b.sheet[r]) { bad.sheet++; off = true; } words += (a.rest[r]?.length ?? 0) + a.air[r].length; }
    if (!eq(a.ask, b.ask)) { bad.ask++; off = true; }
    if (off && first < 0) first = i;
  });
  console.log(`${ca.frames.length} frames compared (${(words / 1e6).toFixed(2)} M words of leaves): differing frames info ${bad.info}, lying ${bad.rest}, air ${bad.air}, sheets ${bad.sheet}, corners ${bad.ask}${bad.info ? ` (counts differing: ${[...infoAt].map((k) => ['org x', 'org z', 'reach', 'new', 'kinds', 'beds', 'tiles', 'sheets', 'air', 'waiting', 'lying', '-'][k]).join(', ')})` : ''}${first >= 0 ? `; first at frame ${first}` : ''}`);
  // timing: fresh instances, in turns
  const rounds = +opt('rounds', 5), ta = [], tb = [], pa = [], pb = [];
  for (let k = 0; k < rounds; k++) for (const which of k & 1 ? [B, A] : [A, B]) { const fresh = await load(opt(which === A ? 'a' : 'b')); (which === A ? ta : tb).push(replay(fresh) / ca.frames.length); const t = fresh.times.sort((x, y) => x - y); (which === A ? pa : pb).push([t[Math.floor(t.length * 0.99)], t[t.length - 1]]); }
  const med = (v) => v.sort((x, y) => x - y)[v.length >> 1];
  console.log(`a frame in the worker, median of ${rounds}: a ${(med(ta) * 1000).toFixed(1)} us, b ${(med(tb) * 1000).toFixed(1)} us (${((med(tb) / med(ta) - 1) * 100).toFixed(1)}%); 99% a ${(med(pa.map((v) => v[0])) * 1000).toFixed(0)} / b ${(med(pb.map((v) => v[0])) * 1000).toFixed(0)} us, slowest a ${(med(pa.map((v) => v[1])) * 1000).toFixed(0)} / b ${(med(pb.map((v) => v[1])) * 1000).toFixed(0)} us`);
}
