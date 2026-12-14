// The garment view's loops in wasm (wasm/accra-look, src/human/wardrobe/look/lookWasm.ts; 13 Dec 2026), proved and
// benched against the TypeScript they replace, on the street-life playground's own garments:
//   node tools/human/scale/lookcheck.mjs --record [--people=19] [--level=ladder] [--seed=7] [--tag=ladder] [--port=4390]
//       the page's clothes workers' answers recorded (each fit's garments, the first poses of each person, the full
//       skin's garments) with the body's full skin, into .cache/human-scale/look-rec-<tag>.json
//   node tools/human/scale/lookcheck.mjs [--tags=ladder,close] [--bench] [--rounds=5]
//       each function both ways on every recorded input, compared bit for bit: view.ts lowest and indexOf (the tuck,
//       inside), the sphere three's computeBoundingSphere makes, detail.ts foldRings and setFolds (at the rest and at
//       each pose), wrinkleField.ts wrinkleRest and wrinkleField, recolour.ts blockPlaces, gpuSkin.ts skin8Of (each
//       garment's and the body's); --bench: each timed both ways on the same inputs (the median of `rounds`, after a
//       warm-up round), as the page calls them
import '../ts_hooks.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = ROOT + '.cache/human-scale/';
mkdirSync(OUT, { recursive: true });

const TYPES = ['Float32Array', 'Uint32Array', 'Uint16Array', 'Uint8Array', 'Int8Array', 'Float64Array', 'Int32Array'];
const dec = (x) => {
  if (Array.isArray(x)) return x.map(dec);
  if (x && typeof x === 'object') {
    if (x.__t) { const b = Buffer.from(x.b64, 'base64'); const ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return new globalThis[x.__t](ab); }
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, dec(v)]));
  }
  return x;
};

if (argv.includes('--record')) {
  const people = Number(opt('people', '19')), seed = opt('seed', '7'), port = Number(opt('port', '4390')), level = opt('level', 'ladder'), tag = opt('tag', level);
  const extra = opt('query', '') ? `&${opt('query', '')}` : '';
  const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
  const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
  process.env.HMR = '0';
  const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  const browser = await launchGpuBrowser({ uncapped: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('pageerror', String(e)));
    await page.addInitScript((TYPES) => {
      const enc = (x) => {
        if (x instanceof WebAssembly.Module) return undefined;
        if (ArrayBuffer.isView(x) && TYPES.includes(x.constructor.name)) {
          const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
          let s = '';
          for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
          return { __t: x.constructor.name, b64: btoa(s) };
        }
        if (Array.isArray(x)) return x.map(enc);
        if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) { const e = enc(v); if (e !== undefined) o[k] = e; } return o; }
        return x;
      };
      // (a fitted garment as the view reads it: what its loops take, not its whole manifest)
      const fitted = (g) => ({ id: g.id, positions: g.positions, uvs: g.uvs, index: g.index, tucked: g.tucked, distance: g.distance, places: g.places,
        manifest: { category: g.manifest.category, detail: g.manifest.detail ? { regions: g.manifest.detail.regions } : null, recipe: g.manifest.recipe ? { block: g.manifest.recipe.block } : null } });
      const W = window.Worker;
      window.__lookRec = [];
      let workers = 0;
      const poses = new Map();
      window.Worker = class extends W {
        constructor(u, o) {
          super(u, o);
          this.__w = /wardrobe\/runtime\/worker/.test(String(u)) ? workers++ : -1;
          this.__asked = new Map();
        }
        postMessage(m, t) {
          if (this.__w >= 0 && m && m.id) this.__asked.set(m.id, { type: m.type, slot: m.slot ?? 0, level: m.level });
          return super.postMessage(m, t);
        }
        set onmessage(f) {
          super.onmessage = !f || this.__w < 0 ? f : (ev) => {
            const r = ev.data, a = r && this.__asked.get(r.id);
            if (a) {
              this.__asked.delete(r.id);
              const k = `${this.__w}:${a.slot}`;
              try {
                if (r.type === 'fit') window.__lookRec.push({ k, type: 'fit', garments: enc(r.garments.map(fitted)) });
                else if (r.type === 'pose' && (poses.get(k) ?? 0) < 4) {
                  poses.set(k, (poses.get(k) ?? 0) + 1);
                  window.__lookRec.push({ k, type: 'pose', garments: enc(r.garments.map((g) => ({ positions: g.positions }))) });
                } else if (r.type === 'skinned') window.__lookRec.push({ k, type: 'skinned', level: a.level, garments: enc(r.garments.map((g) => ({ id: g.id, n: g.position.length, influences: g.influences, skinIndex: g.skinIndex, skinWeight: g.skinWeight, bone: g.bone }))) });
              } catch (e) { console.warn('lookcheck: not recorded', e); }
            }
            return f.call(this, ev);
          };
        }
        get onmessage() { return super.onmessage; }
      };
    }, TYPES);
    await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=${level}&seed=${seed}&sounds=0${extra}`, { timeout: 600000, waitUntil: 'commit' });
    await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 600000 });
    await page.waitForTimeout(Number(opt('settle', '10000')));
    const rec = await page.evaluate(() => window.__lookRec);
    const full = await page.evaluate((TYPES) => {
      const f = window.__street.kit?.topology.skin.full;
      if (!f) return null;
      const enc = (x) => { const u = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return { __t: x.constructor.name, b64: btoa(s) }; };
      return { index: enc(f.index), weight: enc(f.weight), bones: f.bones, head: f.head };
    }, TYPES);
    const file = `${OUT}look-rec-${tag}.json`;
    writeFileSync(file, JSON.stringify({ people, seed, level, rec, full }));
    const by = rec.reduce((a, r) => ((a[r.type] = (a[r.type] ?? 0) + 1), a), {});
    console.log(`recorded to ${file}: ${Object.entries(by).map(([k, v]) => `${v} ${k}`).join(', ')}; body full skin ${full ? 'yes' : 'no'}`);
  } finally { await browser.close(); await server.close(); }
  process.exit(0);
}

// ---- the page's own time in the view (--page): GarmentView's place (a pose, a live frame, a refit's rest), setPosed,
// placeLive, show and gpuSkin wrapped with the page's clock, ?look=ts and the Rust in rounds (A B A B), each round a
// fresh page at the same seed, `--secs` of its life counted after it settled; the shared browser lock taken first
if (argv.includes('--page')) {
  const people = Number(opt('people', '8')), seed = opt('seed', '7'), port = Number(opt('port', '4391')), level = opt('level', 'close'), rounds = Number(opt('rounds', '2')), secs = Number(opt('secs', '15'));
  const extra = opt('query', '') ? `&${opt('query', '')}` : '';
  const LOCK = '/private/tmp/claude-501/s/377065659050/scratchpad/locks/browser';
  const { mkdirSync: mk, rmSync } = await import('node:fs');
  for (;;) {
    try { mk(LOCK); writeFileSync(LOCK + '/owner', `look agent: lookcheck.mjs --page (${level}), ${new Date().toISOString()}\n`); break; }
    catch { console.log('waiting for the browser lock'); await new Promise((ok) => setTimeout(ok, 15000)); }
  }
  const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
  const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
  process.env.HMR = '0';
  const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  const browser = await launchGpuBrowser({ uncapped: true });
  const all = { rs: [], ts: [] };
  try {
    for (let r = 0; r < rounds; r++) for (const way of ['rs', 'ts']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.log('pageerror', String(e)));
      await page.addInitScript(() => {
        // (the view's methods wrapped once its first instance shows: each call's ms, nested ones apart)
        window.__lookT = {};
        window.__lookWrap = (view) => {
          const V = Object.getPrototypeOf(view);
          if (V.__wrapped) return;
          V.__wrapped = true;
          for (const m of ['place', 'setPosed', 'placeLive', 'show', 'gpuSkin', 'detailOf', 'restAttrs', 'indexOf', 'applyWrinkles']) {
            const f = V[m];
            if (typeof f !== 'function') continue;
            V[m] = function (...a) {
              const t = performance.now();
              try { return f.apply(this, a); } finally { const T = (window.__lookT[m] ??= { n: 0, ms: 0 }); T.n++; T.ms += performance.now() - t; }
            };
          }
        };
      });
      await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=${level}&seed=${seed}&sounds=0${way === 'ts' ? '&look=ts' : ''}${extra}`, { timeout: 600000, waitUntil: 'commit' });
      // (wrapped as soon as a view is made, so the dressing's show is counted too)
      await page.waitForFunction(() => { const v = window.__street?.people?.find((p) => p.h?.view)?.h.view; if (v) window.__lookWrap(v); return !!v; }, null, { timeout: 600000, polling: 20 });
      await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 600000 });
      await page.waitForTimeout(Number(opt('settle', '8000')));
      const dressed = await page.evaluate(() => JSON.parse(JSON.stringify(window.__lookT)));
      await page.evaluate(() => { window.__lookT = {}; });
      await page.waitForTimeout(secs * 1000);
      const run = await page.evaluate(() => JSON.parse(JSON.stringify(window.__lookT)));
      all[way].push({ dressed, run });
      const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${v.n}x ${(1000 * v.ms / v.n).toFixed(1)}µs`).join(', ');
      console.log(`round ${r + 1} ${way}: dressing: ${fmt(dressed)}\n            ${secs} s running: ${fmt(run)}`);
      await page.close();
    }
  } finally { await browser.close(); await server.close(); rmSync(LOCK, { recursive: true, force: true }); }
  // (each method's µs a call, the rounds' median, both ways)
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };
  console.log(`\npage (${level}, ${people} people${extra ? `, ${extra.slice(1)}` : ''}), µs a call, median of ${rounds} rounds:`);
  for (const part of ['run', 'dressed']) {
    const names = new Set([...all.rs, ...all.ts].flatMap((x) => Object.keys(x[part])));
    for (const m of names) {
      const per = (w) => med(all[w].map((x) => x[part][m]).filter(Boolean).map((v) => (1000 * v.ms) / v.n));
      const calls = med(all.rs.map((x) => x[part][m]?.n ?? 0));
      const a = per('ts'), b = per('rs');
      console.log(`  ${part === 'run' ? 'running' : 'dressing'} ${m.padEnd(14)} ~${String(calls).padStart(6)} calls   TS ${a.toFixed(1).padStart(8)} µs   Rust ${b.toFixed(1).padStart(8)} µs   ${(a / b).toFixed(2)}x`);
    }
  }
  process.exit(0);
}

// ---- the picture both ways (--shots), in one page, on one pose: the playground held from the start (its panel's
// pause, kept in the page's storage before it loads) and stepped a few 60ths of a second so the clothes are posed;
// then every person's garments made again by the TypeScript (?look=ts's path) and given the same pose, shot; made again
// by the Rust, shot; and the page's own first making shot before both. Shot from a ring round the crowd and close to a
// few; each pair compared pixel by pixel, and each garment's drawn buffers hashed. (Across two page loads the
// playground does not dress or order its people the same, so the two ways are compared in the one page.) The other
// ports' switches can be set to their TypeScript with --query, so only this port differs. Pictures in
// .cache/human-scale/look-shots/<tag>/. No timing: no lock
if (argv.includes('--shots')) {
  const people = Number(opt('people', '8')), seed = opt('seed', '7'), port = Number(opt('port', '4392')), level = opt('level', 'close');
  const extra = opt('query', '') ? `&${opt('query', '')}` : '';
  const DIR = `${OUT}look-shots/${opt('tag', level)}/`;
  mkdirSync(DIR, { recursive: true });
  const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
  const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
  process.env.HMR = '0';
  const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  const browser = await launchGpuBrowser({ uncapped: true });
  const shots = {}, states = {};
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => console.log('pageerror', String(e)));
    page.on('console', (m) => { if (m.type() === 'error') console.log('console error:', m.text().slice(0, 200)); });
    await page.addInitScript(() => { localStorage.setItem('clay.streetLife.v1', JSON.stringify({ paused: true, camera: 'free', showLevels: false })); });
    await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=1&people=${people}&level=${level}&seed=${seed}&sounds=0${extra}`, { timeout: 600000, waitUntil: 'commit' });
    // (each view's last pose kept: GarmentView's setPosed wrapped as soon as the first view is made)
    await page.waitForFunction(() => {
      const v = window.__street?.people?.find((p) => p.h?.view)?.h.view;
      if (!v) return false;
      const V = Object.getPrototypeOf(v);
      // (copies: the pose's arrays may be handed on after it is drawn)
      const cp = (q) => q && { ...q, positions: q.positions.slice(), normals: q.normals.slice(), wrinkle: q.wrinkle?.slice(), sphere: q.sphere?.slice() };
      if (!V.__keeps) {
        V.__keeps = true;
        const f = V.setPosed, g = V.gpuSkin;
        V.setPosed = function (p) { this.__last = p && p.map(cp); this.__by = 'pose'; return f.call(this, p); };
        // (and the GPU's skin, the near levels': its last skinned rests and palette, given again after a remaking)
        V.gpuSkin = function (...a) { const r = g.apply(this, a); if (r && a[0] && a[1]) { this.__skin = a; this.__by = 'skin'; } return r; };
      }
      return true;
    }, null, { timeout: 600000, polling: 20 });
    await page.waitForFunction((n) => { const s = window.__street; return s?.state.ready && s.people.length >= n && s.people.every((p) => !p.h.waitingToShow); }, people, { timeout: 600000, polling: 500 });
    await page.waitForTimeout(Number(opt('settle', '10000')));
    for (let k = 0; k < Number(opt('steps', '4')); k++) { await page.evaluate(() => window.__street.street.step()); await page.waitForTimeout(2500); }
    await page.evaluate(() => {
      const c = window.__street.renderer.domElement;
      for (const e of document.body.querySelectorAll('*')) if (e !== c && !e.contains(c)) e.style.visibility = 'hidden';
    });
    const views = await page.evaluate(() => {
      const s = window.__street, ps = s.people.map((p) => p.h.object.position.clone());
      const mid = ps.reduce((a, p) => a.add(p), new s.THREE.Vector3()).multiplyScalar(1 / Math.max(1, ps.length));
      const out = [];
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI; out.push({ name: `ring-${k}`, at: [mid.x + 9 * Math.sin(a), 2.2, mid.z + 9 * Math.cos(a)], look: [mid.x, 1.0, mid.z] }); }
      for (let i = 0; i < Math.min(4, ps.length); i++) {
        const p = ps[i];
        out.push({ name: `close-${i}-front`, at: [p.x, 1.2, p.z + 1.8], look: [p.x, 1.0, p.z] });
        out.push({ name: `close-${i}-back`, at: [p.x, 1.2, p.z - 1.8], look: [p.x, 1.0, p.z] });
        out.push({ name: `close-${i}-side`, at: [p.x + 1.8, 1.0, p.z], look: [p.x, 0.9, p.z] });
        out.push({ name: `close-${i}-below`, at: [p.x + 0.6, 0.25, p.z + 1.2], look: [p.x, 1.1, p.z] });
      }
      return out;
    });
    const state = () => page.evaluate(() => {
      const h = (a) => { if (!a) return '-'; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let x = 2166136261; for (let i = 0; i < u.length; i++) x = Math.imul(x ^ u[i], 16777619) >>> 0; return x.toString(16); };
      const out = [];
      for (const p of window.__street.people) for (const d of p.h.view?.drawn ?? []) {
        const g = d.geo, at = g.attributes, b = g.boundingSphere;
        out.push({ id: d.g.id, skinned: !!d.mesh.skeleton, rs: !!d.rs, pos: h(at.position.array), nrm: h(at.normal.array), idx: h(g.index.array), blk: h(at.blk?.array), wr: h(at.wrinkle?.array),
          si1: h(at.skinIndex1?.array), sw1: h(at.skinWeight1?.array), sphere: b ? [b.center.x, b.center.y, b.center.z, b.radius].join(',') : '-', fold: d.detail.foldBlend.value.join(','), uvs: d.wr.wrinkleUvScale.value });
      }
      return out;
    });
    const shoot = async (way) => {
      for (const v of views) {
        await page.evaluate((v) => new Promise((ok) => {
          const s = window.__street;
          s.camera.position.set(...v.at); s.controls.target.set(...v.look); s.controls.update();
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok)));
        }), v);
        const png = await page.screenshot({ type: 'png' });
        writeFileSync(`${DIR}${v.name}-${way}.png`, png);
        (shots[v.name] ??= {})[way] = png;
      }
      states[way] = await state();
    };
    await shoot('page');
    // (the module the page itself loaded: the same URL, so the same instance; checked by its being loaded already)
    const remake = (ts) => page.evaluate(async ([url, ts]) => {
      const L = await import(url);
      // (the page's own instance: its garments' LookGarments are this module's)
      if (!window.__street.people.some((p) => p.h.view?.drawn.some((d) => d.rs instanceof L.LookGarment || d.rs === null && ts === false)))
        throw new Error('lookWasm.ts imported here is not the page\'s own instance');
      L.lookInTs(ts);
      let n = 0, skinned = 0;
      for (const p of window.__street.people) {
        const v = p.h.view;
        if (!v) continue;
        const gs = v.drawn.map((d) => d.g), looks = v.looks;
        v.show([], looks);
        v.show(gs, looks);
        // (posed as the page last had it: the workers' pose, or the GPU's skin on its palette)
        if (v.__last) v.setPosed(v.__last);
        if (v.__by === 'skin') { v.gpuSkin(...v.__skin); skinned++; }
        n++;
      }
      await new Promise((ok) => setTimeout(ok, 3000));
      return { n, skinned, rs: L.lookRs() };
    }, [`/@fs${ROOT}src/human/wardrobe/look/lookWasm.ts`, ts]);
    console.log('made again by the TypeScript:', JSON.stringify(await remake(true)));
    await shoot('ts');
    console.log('made again by the Rust:', JSON.stringify(await remake(false)));
    await shoot('rs');
    await page.close();
    // (each pair compared in a page: decoded, pixel by pixel)
    const cp = await browser.newPage();
    const cmp = async (a, b) => (a.equals(b) ? { px: 0, max: 0 } : cp.evaluate(async ([a, b]) => {
      const img = async (s) => { const r = await fetch(`data:image/png;base64,${s}`); return createImageBitmap(await r.blob()); };
      const [A, B] = [await img(a), await img(b)];
      const c = new OffscreenCanvas(A.width, A.height), g = c.getContext('2d');
      g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, A.width, A.height).data;
      g.drawImage(B, 0, 0); const db = g.getImageData(0, 0, A.width, A.height).data;
      let px = 0, max = 0;
      for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); if (d) { px++; max = Math.max(max, d); } }
      return { px, max };
    }, [a.toString('base64'), b.toString('base64')]));
    console.log(`${Object.keys(shots).length} views, ${people} people at ${level}${extra ? ` (${extra.slice(1)})` : ''}, pictures in ${DIR}:`);
    let diff = 0, base = 0;
    for (const [name, s] of Object.entries(shots)) {
      const t = await cmp(s.rs, s.ts), r = await cmp(s.page, s.rs);
      diff += t.px; base += r.px;
      console.log(`  ${name.padEnd(16)} Rust against TS: ${t.px} pixels differ (most ${t.max}/255)   the page's own against the Rust's again: ${r.px} (most ${r.max})`);
    }
    console.log(diff ? `pictures: ${diff} pixels differ between the two ways` : 'pictures: the same, pixel for pixel, both ways');
    for (const [x, y] of [['rs', 'ts'], ['page', 'rs']]) {
      const A = states[x], B = states[y];
      const odd = A.map((a, i) => [a, B[i]]).filter(([a, b]) => JSON.stringify({ ...a, rs: 0 }) !== JSON.stringify({ ...b, rs: 0 }));
      console.log(`garments' buffers, ${x} against ${y}: ${A.length} garments (${A.filter((a) => a.rs).length} / ${B.filter((b) => b.rs).length} by the Rust), ${odd.length} differ`);
      for (const [a, b] of odd) console.log(`  ${a.id}: ${Object.keys(a).filter((k) => k !== 'rs' && a[k] !== b?.[k]).map((k) => `${k} ${a[k]} / ${b?.[k]}`).join('; ')}`);
    }
  } finally { await browser.close(); await server.close(); }
  process.exit(0);
}

// ---- the proof and the bench, in Node: the TypeScript as the page runs it, and accra-look
const url = (p) => new URL(`file://${ROOT}${p}`).href;
const THREE = await import('three');
const L = await import(url('src/human/wardrobe/look/lookWasm.ts'));
await L.loadLook(readFileSync(ROOT + 'src/wasm/look/accra_look_bg.wasm'));
const D = await import(url('src/human/wardrobe/look/detail.ts'));
const WF = await import(url('src/human/wardrobe/look/wrinkleField.ts'));
const RC = await import(url('src/human/wardrobe/look/recolour.ts'));
const GS = await import(url('src/human/gpuSkin.ts'));

const tags = opt('tags', 'ladder').split(',');
const fits = [], poses = [], skins = [];
let full = null;
for (const tag of tags) {
  const file = `${OUT}look-rec-${tag}.json`;
  if (!existsSync(file)) { console.log(`no ${file}: --record --tag=${tag} first`); process.exit(1); }
  const R = JSON.parse(readFileSync(file, 'utf8'));
  full ??= R.full ? dec(R.full) : null;
  const last = new Map();
  for (const r of R.rec) {
    const gs = dec(r.garments);
    if (r.type === 'fit') {
      const k = `${tag}:${r.k}`, list = last.get(k) ?? [];
      list.unshift(gs);
      last.set(k, list);
      fits.push(...gs);
    } else if (r.type === 'pose') {
      // (the fit it poses: the slot's latest whose garments' sizes it has)
      const f = (last.get(`${tag}:${r.k}`) ?? []).find((fs) => fs.length === gs.length && fs.every((g, i) => g.positions.length === gs[i].positions.length));
      if (f) gs.forEach((q, i) => poses.push({ g: f[i], pos: q.positions }));
    } else if (r.type === 'skinned') skins.push(...gs);
  }
}
console.log(`inputs (${tags.join(', ')}): ${fits.length} fitted garments (${fits.filter((g) => g.manifest.detail).length} with folds, ${fits.filter((g) => g.manifest.recipe?.block === 'bodice').length} bodices, ${fits.filter((g) => g.tucked).length} tucked), ${poses.length} posed garments, ${skins.length} skinned garments, body full skin ${full ? 'yes' : 'no'}`);

const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const sameBits = (a, b) => a === b || (a && b && a.length === b.length && bytes(a).equals(bytes(b)));
const f64 = (xs) => Float64Array.from(xs);
const tally = {};
const check = (name, ok, what) => {
  const t = (tally[name] ??= { n: 0, differ: 0, first: null });
  t.n++;
  if (!ok) { t.differ++; t.first ??= what; }
};

// the TypeScript as view.ts runs it
const lowestTs = (p) => { let y = Infinity; for (let i = 1; i < p.length; i += 3) if (p[i] < y) y = p[i]; return y; };
const tuckTs = (src, m) => {
  const a = new Uint32Array(src.length);
  a.set(src);
  if (m) for (let t = 0; t < src.length / 3; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) a[3 * t + 1] = a[3 * t + 2] = a[3 * t];
  return a;
};
const insideTs = (dist) => { const o = []; for (let v = 0; v < dist.length; v++) if (dist[v] < 0) o.push(v); return o; };
const geo = new THREE.BufferGeometry();
const sphereTs = (pos) => {
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.boundingSphere = null;
  geo.computeBoundingSphere();
  const s = geo.boundingSphere;
  return f64([s.center.x, s.center.y, s.center.z, s.radius]);
};

// ---- the proof
const kept = new Map();
for (const g of fits) {
  const k = new L.LookGarment();
  k.set_rest(g.positions);
  check('lowest', Object.is(k.lowest(), lowestTs(g.positions)), g.id);
  L.lookPlace(k, null, L.PLACE_SPHERE);
  check('sphere (rest)', sameBits(f64(L.lookNum().subarray(0, 4)), sphereTs(g.positions)), g.id);
  if (g.tucked) check('tuck', sameBits(Uint32Array.from(L.lookTuck(g.index, g.tucked)), tuckTs(g.index, g.tucked)), g.id);
  if (g.distance.length) check('inside', sameBits(L.lookInside(g.distance), Uint32Array.from(insideTs(g.distance))), g.id);
  // (the street's fits tuck nothing and measure nothing: the editor's do, so a tuck and distances made up here on the
  // same garments, every few triangles folded, the vertices under a level inside, and a mask a word short)
  {
    const nt = g.index.length / 3, m = new Uint32Array(Math.max(0, ((nt + 31) >>> 5) - 1));
    for (let t = 0; t < nt; t++) if (((t * 2654435761) >>> 0) % 5 === 0 && (t >>> 5) < m.length) m[t >>> 5] |= 1 << (t & 31);
    check('tuck (made up)', sameBits(Uint32Array.from(L.lookTuck(g.index, m)), tuckTs(g.index, m)), g.id);
    const dist = new Float32Array(g.positions.length / 3);
    for (let v = 0; v < dist.length; v++) dist[v] = g.positions[3 * v + 1] - 1.1 + (v % 7 === 0 ? -0 : 0);
    check('inside (made up)', sameBits(L.lookInside(dist), Uint32Array.from(insideTs(dist))), g.id);
  }
  const bp = RC.blockPlacesTs(g);
  if (bp || g.manifest.recipe?.block === 'bodice') check('blockPlaces', sameBits(g.manifest.recipe?.block === 'bodice' ? L.lookBlockPlaces(g) : null, bp), g.id);
  if (g.manifest.detail) {
    const rings = D.foldRings(g), n = L.lookFoldRings(k, g);
    check('foldRings', n === rings.length, g.id);
    const u = D.detailUniforms();
    D.setFolds(u, g, rings, g.positions);
    L.lookPlace(k, null, L.PLACE_FOLDS);
    const m = k.blends();
    check('setFolds (rest)', sameBits(f64(L.lookNum().subarray(4, 4 + m)), f64(u.foldBlend.value.slice(0, m))) && m === Math.min(9, rings.length), g.id);
    kept.set(g, { k, rings });
  } else kept.set(g, { k, rings: [] });
  // (the wrinkles' rest, and its field at the rest: what applyWrinkles works out on a garment just made)
  const r = WF.wrinkleRest(g.positions, g.uvs, g.index), s = k.wrinkle_rest(g.positions, g.uvs, g.index);
  check('wrinkleRest uvScale', Object.is(s, r.uvScale), g.id);
}
// (what the poses hold: the folds' blends off their rest value, the largest squeeze; so the proof is not of zeros)
const seen = { blends: 0, bent: 0, maxBlend: 0, most: 0 };
for (const { g, pos } of poses) {
  const { k, rings } = kept.get(g);
  L.lookPlace(k, pos, L.PLACE_SPHERE | (rings.length ? L.PLACE_FOLDS : 0) | L.PLACE_WRINKLE);
  const num = L.lookNum();
  check('sphere (pose)', sameBits(f64(num.subarray(0, 4)), sphereTs(pos)), g.id);
  if (rings.length) {
    const u = D.detailUniforms();
    D.setFolds(u, g, rings, pos);
    const m = k.blends();
    check('setFolds (pose)', sameBits(f64(num.subarray(4, 4 + m)), f64(u.foldBlend.value.slice(0, m))), g.id);
    for (let i = 0; i < m; i++) { const x = u.foldBlend.value[i]; if (x !== 0.6) { seen.blends++; if (x > 0.1) seen.bent++; seen.maxBlend = Math.max(seen.maxBlend, x); } }
  }
  const r = WF.wrinkleRest(g.positions, g.uvs, g.index), out = new Float32Array(pos.length), wsum = new Float32Array(pos.length / 3);
  const most = WF.wrinkleField(r, pos, g.index, out, wsum);
  check('wrinkleField', sameBits(Float32Array.from(L.lookOut(pos.length)), out) && Object.is(num[13], most), g.id);
  seen.most = Math.max(seen.most, most);
}
const skinSame = (a, b) => (a === null || b === null ? a === b : ['index', 'weight', 'index1', 'weight1'].every((x) => sameBits(a[x].array, b[x].array)));
let slots = null;
if (full) {
  slots = GS.fullSlots(full);
  check('skin8Of (body)', skinSame(L.lookSkin8(8, full.index, full.weight, slots.slot), GS.skin8OfTs(8, full.index, full.weight, slots)), 'body');
  for (const s of skins) if (s.influences) check(`skin8Of (garment, ${s.influences} bones)`, skinSame(L.lookSkin8(s.influences, s.skinIndex, s.skinWeight, slots.slot), GS.skin8OfTs(s.influences, s.skinIndex, s.skinWeight, slots)), s.id);
}
console.log(`  (the poses: ${seen.blends} fold blends worked out, ${seen.bent} of them bent past the rest's 0.1, the largest ${seen.maxBlend.toFixed(3)}; the largest squeeze ${seen.most.toFixed(3)})`);
let bad = 0;
for (const [name, t] of Object.entries(tally)) { console.log(`  ${name.padEnd(28)} ${String(t.n).padStart(6)} compared, ${t.differ} differ${t.first ? ` (first: ${t.first})` : ''}`); bad += t.differ; }
console.log(bad ? `PROOF FAILED: ${bad} differ` : 'proof: 0 differ');

// ---- the bench: each function both ways on the same inputs, as the page calls them (µs a call, the median round)
if (argv.includes('--bench')) {
  const rounds = Number(opt('rounds', '5'));
  const now = () => performance.now();
  // (the two ways in turns, A B A B, so the machine's drift falls on both; a warm-up turn each first)
  const med = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[s.length >> 1]; };
  const rows = [];
  const pair = (name, count, ts, rs) => {
    const a = [], b = [];
    for (let r = 0; r <= rounds; r++) { let t = now(); ts(); const x = now() - t; t = now(); rs(); const y = now() - t; if (r) { a.push(x); b.push(y); } }
    rows.push({ name, count, ts: med(a), rs: med(b) });
  };
  const folded = fits.filter((g) => g.manifest.detail), tucked = fits.filter((g) => g.tucked), bodices = fits.filter((g) => g.manifest.recipe?.block === 'bodice');
  const ringsOf = new Map(folded.map((g) => [g, D.foldRings(g)]));
  const u = D.detailUniforms(), at = new Float32Array(1 << 22), sinkI = new Uint32Array(1 << 22);
  // per pose: what place() works out for a pose the worker posed (its sphere sent): the folds; the live cloth's frame
  // (no sphere sent): the sphere and the folds; the squeeze when the worker did not send it
  const posedF = poses.filter((p) => kept.get(p.g).rings.length);
  pair('place: folds a pose', posedF.length, () => { for (const { g, pos } of posedF) D.setFolds(u, g, kept.get(g).rings, pos); },
    () => { for (const { g, pos } of posedF) { L.lookPlace(kept.get(g).k, pos, L.PLACE_FOLDS); const n = L.lookNum(), m = kept.get(g).k.blends(); for (let i = 0; i < m; i++) u.foldBlend.value[i] = n[4 + i]; } });
  const gl = new THREE.BufferGeometry();
  pair('place: sphere + folds (live frame)', poses.length, () => { for (const { g, pos } of poses) { at.set(pos); gl.setAttribute('position', new THREE.BufferAttribute(at.subarray(0, pos.length), 3)); gl.computeBoundingSphere(); const r = kept.get(g).rings; if (r.length) D.setFolds(u, g, r, pos); } },
    () => { for (const { g, pos } of poses) { at.set(pos); const K = kept.get(g); L.lookPlace(K.k, pos, L.PLACE_SPHERE | (K.rings.length ? L.PLACE_FOLDS : 0)); const n = L.lookNum(); gl.boundingSphere?.center.set(n[0], n[1], n[2]); const m = K.k.blends(); for (let i = 0; i < m; i++) u.foldBlend.value[i] = n[4 + i]; } });
  const wsumAll = new Float32Array(1 << 20);  // (the page's own scratch, view.ts wrSum)
  const rests = new Map(fits.map((g) => [g, WF.wrinkleRest(g.positions, g.uvs, g.index)]));
  pair('place: squeeze (no worker\'s)', poses.length, () => { for (const { g, pos } of poses) WF.wrinkleField(rests.get(g), pos, g.index, at.subarray(0, pos.length), wsumAll.subarray(0, pos.length / 3)); },
    () => { for (const { g, pos } of poses) { L.lookPlace(kept.get(g).k, pos, L.PLACE_WRINKLE); at.set(L.lookOut(pos.length)); } });
  // per switch
  pair('show: foldRings + rest blends', folded.length, () => { for (const g of folded) D.setFolds(u, g, D.foldRings(g), g.positions); },
    () => { for (const g of folded) { L.lookFoldRings(kept.get(g).k, g); L.lookPlace(kept.get(g).k, null, L.PLACE_FOLDS); } });
  pair('show: blockPlaces', bodices.length, () => { for (const g of bodices) RC.blockPlacesTs(g); }, () => { for (const g of bodices) L.lookBlockPlaces(g); });
  pair('show: rest (lowest, sphere)', fits.length, () => { for (const g of fits) { lowestTs(g.positions); sphereTs(g.positions); } }, () => { for (const g of fits) kept.get(g).k.set_rest(g.positions); });
  pair('show: tuck', tucked.length, () => { for (const g of tucked) { sinkI.set(g.index); const m = g.tucked; for (let t = 0; t < g.index.length / 3; t++) if ((m[t >>> 5] >>> (t & 31)) & 1) sinkI[3 * t + 1] = sinkI[3 * t + 2] = sinkI[3 * t]; } },
    () => { for (const g of tucked) sinkI.set(L.lookTuck(g.index, g.tucked)); });
  pair('show: wrinkleRest', fits.length, () => { for (const g of fits) WF.wrinkleRest(g.positions, g.uvs, g.index); }, () => { for (const g of fits) kept.get(g).k.wrinkle_rest(g.positions, g.uvs, g.index); });
  if (full) {
    const sk = skins.filter((s) => s.influences);
    pair('switch: skin8Of (garments)', sk.length, () => { for (const s of sk) GS.skin8OfTs(s.influences, s.skinIndex, s.skinWeight, slots); }, () => { for (const s of sk) L.lookSkin8(s.influences, s.skinIndex, s.skinWeight, slots.slot); });
    pair('once: skin8Of (body)', 1, () => GS.skin8OfTs(8, full.index, full.weight, slots), () => L.lookSkin8(8, full.index, full.weight, slots.slot));
  }
  const { loadavg } = await import('node:os');
  console.log(`\nbench (Node ${process.version}, the two ways in turns, median of ${rounds} rounds after a warm-up, load average ${loadavg()[0].toFixed(0)}; ms for all the calls, µs a call):`);
  for (const r of rows) console.log(`  ${r.name.padEnd(36)} ${String(r.count).padStart(5)} calls   TS ${r.ts.toFixed(3).padStart(8)} ms (${(1000 * r.ts / Math.max(1, r.count)).toFixed(2).padStart(7)} µs)   Rust ${r.rs.toFixed(3).padStart(8)} ms (${(1000 * r.rs / Math.max(1, r.count)).toFixed(2).padStart(7)} µs)   ${(r.ts / r.rs).toFixed(2)}x`);
}
process.exit(bad ? 1 : 0);
