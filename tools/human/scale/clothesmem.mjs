// Adam's clothes workers, their memory (13 Dec 2026): the street-life crowd's own requests to its clothes workers
// recorded (each with its worker and slot), then replayed in Node to the Fitter the worker runs (fitter.ts, the same
// wasm), one wasm instance a worker as in the page, and each worker's wasm memory read after, with what its slots hold.
// The fits' and poses' answers are hashed, so a change to how the worker keeps its garments can be checked bit for bit.
//   node tools/human/scale/clothesmem.mjs --record [--people=19] [--seed=7] [--pool=n]    (the page: .cache/human-scale/clothes-rec.json)
//   node tools/human/scale/clothesmem.mjs [--save=before] [--against=before]   (the replay)
import '../ts_hooks.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
const ROOT = new URL('../../../', import.meta.url).pathname;
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const OUT = ROOT + '.cache/human-scale/';
mkdirSync(OUT, { recursive: true });
const REC = opt('rec', '') || OUT + 'clothes-rec.json';

// typed arrays through JSON: {__t, b64}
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
  const people = Number(opt('people', '19')), seed = opt('seed', '7'), port = Number(opt('port', '4303'));
  const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
  const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
  process.env.HMR = '0';
  const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  const browser = await launchGpuBrowser({ uncapped: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
      const W = window.Worker;
      window.__rec = [];
      let workers = 0;
      const poses = new Map();
      window.Worker = class extends W {
        constructor(u, o) { super(u, o); this.__w = /wardrobe\/runtime\/worker/.test(String(u)) ? workers++ : -1; }
        postMessage(m, t) {
          if (this.__w >= 0 && m && m.type) {
            const k = `${this.__w}:${m.slot ?? 0}`, n = poses.get(k) ?? 0;
            if (m.type !== 'pose' || n < 3) { window.__rec.push({ w: this.__w, m: enc(m) }); if (m.type === 'pose') poses.set(k, n + 1); }
          }
          return super.postMessage(m, t);
        }
      };
    }, TYPES);
    await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=${seed}&sounds=0${opt('pool', '') ? `&pool=${opt('pool', '')}` : ''}`);
    await page.waitForFunction((n) => window.__street?.state.ready && window.__street.people.length >= n, people, { timeout: 600000 });
    await page.waitForTimeout(8000);
    const rec = await page.evaluate(() => window.__rec);
    writeFileSync(REC, JSON.stringify({ people, seed, rec }));
    console.log(`recorded ${rec.length} requests to ${new Set(rec.map((r) => r.w)).size} clothes workers: ${Object.entries(rec.reduce((a, r) => ((a[r.m.type] = (a[r.m.type] ?? 0) + 1), a), {})).map(([k, v]) => `${v} ${k}`).join(', ')}`);
  } finally { await browser.close(); await server.close(); }
  process.exit(0);
}

// ---- the replay: worker.ts's handling, in Node, one wasm instance a worker
const url = (p) => new URL(`file://${ROOT}${p}`).href;
const { Fitter, ReadyStore } = await import(url('src/human/wardrobe/runtime/fitter.ts'));
const C = await import(url('src/human/contract.ts'));
const { readLod } = await import(url('src/human/wardrobe/format/lod.ts'));
const { B } = await import(url('src/npc/pose.ts'));
const WF = await import(url('src/human/wardrobe/look/wrinkleField.ts'));
// (--ts: the poses' render copy and normals in TypeScript, as before their Rust port; --wrinkles: each pose's wrinkles
// worked out both ways, wrinkleField.ts and its Rust port, and compared byte for byte)
const POSE_TS = argv.includes('--ts'), WRINKLES = argv.includes('--wrinkles');
const wr = { compared: 0, numbers: 0, differ: 0, first: [] };
const THREE = await import('three');
const cr = { tsMs: 0, rsMs: 0, wtsMs: 0, wrsMs: 0, poses: 0, spheres: 0, wrinkles: 0, numbers: 0, differ: 0, first: [] };
const same = (a, b) => a.length === b.length && Buffer.from(a.buffer, a.byteOffset, a.byteLength).equals(Buffer.from(b.buffer, b.byteOffset, b.byteLength));
const PUB = ROOT + 'public';
const pathOf = (u) => PUB + new URL(u, 'http://x/').pathname;
const { rec } = JSON.parse(readFileSync(REC, 'utf8'));
const LEVELS = ['editor', 'close', 'near', 'middle', 'far'];
const garmentCache = new Map();
/** a garment's manifest and level, read once for every worker (the page's are read once a worker: their JS side is
 *  not what is measured here) */
function garment(gurl, id, level = 0) {
  const key = `${id}#${level}`;
  let g = garmentCache.get(key);
  if (!g) {
    const dir = pathOf(new URL(`${id}/`, gurl).href);
    const manifest = JSON.parse(readFileSync(dir + 'garment.json', 'utf8'));
    const l = manifest.lods.find((x) => x.level === LEVELS[level]);
    if (!l) throw new Error(`${id}: no level ${level}`);
    const b = readFileSync(dir + l.file);
    const lod = readLod(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    g = { manifest, lod, level };
    if (level && manifest.eyewear) {
      const e = manifest.eyewear, P = garment(gurl, id, 0).lod.positions, anchors = new Float32Array(15);
      [e.bridgeAnchor, e.hingeL, e.hingeR, e.templeTipL, e.templeTipR].forEach((r, k) => anchors.set(P.subarray(3 * r, 3 * r + 3), 3 * k));
      g.anchors = anchors;
    }
    garmentCache.set(key, g);
  }
  return g;
}
const hashOf = (h, x) => {
  if (ArrayBuffer.isView(x)) { h.update(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)); return; }
  if (Array.isArray(x)) { for (const y of x) hashOf(h, y); return; }
  if (x && typeof x === 'object') { for (const k of Object.keys(x).sort()) { if (k === 'ms' || k === 'report' || k === 'manifest') continue; h.update(k); hashOf(h, x[k]); } return; }
  h.update(String(x));
};

const workers = [...new Set(rec.map((r) => r.w))].sort((a, b) => a - b);
const digests = {}, report = [];
for (const w of workers) {
  // (--wasm=<folder>: another build of the crate, such as the memcount one, whose allocated_bytes counts the live bytes)
  const wdir = opt('wasm', '');
  const js = await import((wdir ? `file://${wdir}/accra_human.js` : url('src/wasm/human/accra_human.js')) + `?w=${w}`);
  const wasm = js.initSync({ module: readFileSync(wdir ? `${wdir}/accra_human_bg.wasm` : ROOT + 'src/wasm/human/accra_human_bg.wasm') });
  // (--simd=0: accra-human's SIMD paths off, their scalar twins: the other side of the SIMD proof, which must answer the
  // same bit for bit, --save=off then --against=off; Adam at scale, plan item 4, 14 Dec 2026)
  if (opt('simd', '') === '0') js.set_simd(false);
  const mem = () => wasm.memory.buffer.byteLength;
  /** the live bytes by what made them (the memcount build only) */
  const live = typeof js.allocated_bytes === 'function' ? js.allocated_bytes : null, held = {};
  const count = (k, f) => { const a = live(); try { return f(); } finally { held[k] = (held[k] ?? 0) + live() - a; } };
  if (live && !Fitter.prototype.__counted) {
    Fitter.prototype.__counted = true;
    const G = js.WardrobeGarment.prototype;
    for (const name of ['bind', 'transfer_skin', 'fit', 'repose', 'pose', 'put_on', 'hide', 'tucked_under', 'fork', 'lean', 'set_openings', 'set_own_correctives', 'set_anchored']) {
      if (typeof G[name] !== 'function') continue;
      const f = G[name];
      G[name] = function (...a) { return count(`X.${name}`, () => f.apply(this, a)); };
    }
    const H = js.Human.prototype;
    for (const name of ['bake', 'set_dna', 'pose', 'bake_street', 'prepare_pose']) {
      if (typeof H[name] !== 'function') continue;
      const f = H[name];
      H[name] = function (...a) { return count(`Human.${name}`, () => f.apply(this, a)); };
    }
    const prep = Fitter.prototype.prepare;
    Fitter.prototype.prepare = function (g) {
      const key = `${g.manifest.id}@${g.manifest.version}#${g.level ?? 0}`;
      return this.ready.has(key) ? prep.call(this, g) : count('prepare (made or forked)', () => prep.call(this, g));
    };
  }
  let base = null, gurl = '';
  // (the worker's garments made ready, shared by its slots, where this build has them: --own makes each slot its own)
  const store = ReadyStore && !argv.includes('--own') && typeof js.WardrobeGarment.prototype.fork === 'function' ? new ReadyStore() : null;
  const slots = new Map();
  const t0 = performance.now();
  let afterBase = 0;
  /** the memory's growth by the kind of request that made it (the slots' forks at 'load', the fits, the poses) */
  const grew = {};
  for (const { m: raw } of rec.filter((r) => r.w === w)) {
    const m = dec(raw), id = m.slot ?? 0, was = mem();
    try { if (live) count(`request ${m.type}`, () => step(m, id)); else step(m, id); } finally { grew[m.type] = (grew[m.type] ?? 0) + mem() - was; }
  }
  function step(m, id) {
    if (m.type === 'drop') { const sl = slots.get(id); if (sl) { sl.fitter.dispose(); for (const x of sl.own) x.free(); sl.W.free(); slots.delete(id); } return; }
    if (m.type === 'load') {
      if (!base) {
        const dir = pathOf(m.packUrl), read = (f) => readFileSync(dir + f), text = (f) => readFileSync(dir + f, 'utf8');
        const manifest = text('human.json'), parts = JSON.parse(manifest).bundles.map((b) => read(b.file)), offsets = [0];
        for (const p of parts) offsets.push(offsets.at(-1) + p.length);
        const contract = JSON.parse(text('contract.json')), cbin = read('contract.bin');
        const { baseLayer: field } = C.readContractBin(cbin.buffer.slice(cbin.byteOffset, cbin.byteOffset + cbin.byteLength), contract);
        const human = (face) => {
          const x = new js.Human(manifest, text('calibration.json'), text('measures.json'), read('base.bin'), Buffer.concat(parts), Uint32Array.from(offsets));
          x.load_rig(text('rig.json'), read('rig-joints.htgt'), read('rig-weights.bin'));
          if (face) x.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt'));
          return x;
        };
        const shared = typeof js.Human.prototype.fork_for_face === 'function' && !argv.includes('--two-packs');
        let h, hr;
        if (shared) { hr = human(false); h = hr.fork_for_face(); h.load_face(text('face.json'), read('face-parts.bin'), read('face-parts.htgt')); }
        else { h = human(true); hr = human(false); }
        const W = new js.WardrobeBody(read('base.bin'), read('cage.bin')), R = new js.WardrobeRig(text('rig.json'), read('rig-weights.bin'));
        let n = 0;
        for (const v of W.triangles()) if (v >= n) n = v + 1;
        base = { h, hr, W, R, contract, n, field, iso: contract.baseLayer.iso, offset: contract.baseLayer.offset };
        afterBase = mem();
      }
      const old = slots.get(id);
      if (old) { old.fitter.dispose(); for (const x of old.own) x.free(); old.W.free(); }
      const h = base.h.fork(), hr = base.hr.fork(), W = base.W.fork();
      const jsF = live ? { ...js, WardrobeGarment: class extends js.WardrobeGarment { constructor(...a) { const t = live(); super(...a); held['new WardrobeGarment'] = (held['new WardrobeGarment'] ?? 0) + live() - t; } }, wardrobe_body_morphed: (...a) => count('wardrobe_body_morphed', () => js.wardrobe_body_morphed(...a)) } : js;
      const fitter = new Fitter(jsF, h, W, base.R, base.contract, base.n, B.head, hr, { field: base.field, iso: base.iso, offset: base.offset }, store);
      slots.set(id, { fitter, own: [h, hr], W });
      gurl = new URL(m.garmentsUrl, 'http://x/').href;
      return;
    }
    const sl = slots.get(id);
    if (!sl) return;
    const items = (level) => m.items.map((it) => ({ garment: garment(gurl, it.id, level), slot: it.slot, tucked: it.tucked, rings: it.rings }));
    if (m.type === 'fit') {
      const r = sl.fitter.fit(m.dna, items(m.level ?? 0), { measure: m.measure ?? true, quickHide: m.quickHide ?? false });
      const h = createHash('sha1');
      hashOf(h, r.garments.map((g) => [g.positions, g.normals, g.index, g.tucked]));
      hashOf(h, r.hidden);
      (digests[`${w}:${id}`] ??= []).push(`fit${m.level ?? 0}:${h.digest('hex').slice(0, 16)}`);
      sl.fitRest = r.garments.map((g) => ({ positions: g.positions.slice(), uvs: g.uvs, index: g.index }));
    } else if (m.type === 'warm') {
      // (as the worker: the fit posed now held through them, then the levels not kept let go)
      sl.fitter.hold?.();
      try { for (const level of m.levels) { try { sl.fitter.fit(m.dna, items(level), { measure: m.measure ?? true }); } catch { /* as the worker: left to its own fit */ } } } finally { sl.fitter.restore?.(); }
      if (m.keep) sl.fitter.keepLevels(m.keep);
    } else if (m.type === 'pose') {
      const g = sl.fitter.pose(m.street, m.skin, m.extra, POSE_TS), h = createHash('sha1');
      hashOf(h, g.map((x) => [x.positions, x.normals]));
      if (WRINKLES && !POSE_TS) g.forEach((x, i) => {
        const f = sl.fitRest?.[i];
        if (!f || f.positions.length !== x.positions.length) return;
        const nv = x.positions.length / 3, a = new Float32Array(3 * nv);
        WF.wrinkleField(WF.wrinkleRest(f.positions, f.uvs, f.index), x.positions, f.index, a, new Float32Array(nv));
        const rest = new js.WrinkleRest(f.positions, f.uvs, Uint32Array.from(f.index)), b = sl.fitter.wrinkle(i, rest);
        rest.free();
        if (!b) return;
        wr.compared++; wr.numbers += a.length;
        if (!same(a, b)) { wr.differ++; if (wr.first.length < 5) wr.first.push(`${w}:${id} garment ${i}`); }
      });
      (digests[`${w}:${id}`] ??= []).push(`pose:${h.digest('hex').slice(0, 16)}`);
    }
  }
  grew.load -= afterBase;
  // (--cross=N: each person's last fit posed N more times on the poses recorded in this worker (any person's), the render
  // copy, normals and wrinkles made both ways, TypeScript then Rust, and compared byte for byte)
  const CROSS = +opt('cross', '0');
  if (CROSS) {
    const poses = rec.filter((r) => r.w === w).map((r) => dec(r.m)).filter((m) => m.type === 'pose');
    for (const [id, sl] of slots) {
      if (!sl.fitRest) continue;
      for (let k = 0; k < CROSS && k < poses.length; k++) {
        const m = poses[Math.floor((k * poses.length) / CROSS)];
        // (timed both ways, the order swapped each pose: the pose's render copy and normals, and its wrinkles below)
        let a, b;
        const t0 = performance.now();
        if (k & 1) { b = sl.fitter.pose(m.street, m.skin, m.extra, false); cr.rsMs += performance.now() - t0; const t1 = performance.now(); a = sl.fitter.pose(m.street, m.skin, m.extra, true); cr.tsMs += performance.now() - t1; }
        else { a = sl.fitter.pose(m.street, m.skin, m.extra, true); cr.tsMs += performance.now() - t0; const t1 = performance.now(); b = sl.fitter.pose(m.street, m.skin, m.extra, false); cr.rsMs += performance.now() - t1; }
        if (k & 1) b = sl.fitter.pose(m.street, m.skin, m.extra, false); // (the Rust pose last again, for its wrinkles)
        cr.poses++;
        a.forEach((x, i) => {
          const y = b[i];
          cr.numbers += x.positions.length + x.normals.length;
          if (!same(x.positions, y.positions) || !same(x.normals, y.normals)) { cr.differ++; if (cr.first.length < 5) cr.first.push(`${w}:${id} pose ${k} garment ${i}`); }
          if (y.sphere) {
            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.BufferAttribute(y.positions, 3));
            geo.computeBoundingSphere();
            const sp = geo.boundingSphere, want = [sp.center.x, sp.center.y, sp.center.z, sp.radius];
            cr.spheres++;
            if (want.some((v, j) => !Object.is(v, y.sphere[j]))) { cr.differ++; if (cr.first.length < 5) cr.first.push(`${w}:${id} pose ${k} garment ${i} sphere`); }
          }
          const f = sl.fitRest[i];
          if (!f || f.positions.length !== x.positions.length) return;
          const nv = x.positions.length / 3, wa = new Float32Array(3 * nv);
          const R = WF.wrinkleRest(f.positions, f.uvs, f.index);
          const t2 = performance.now();
          WF.wrinkleField(R, x.positions, f.index, wa, new Float32Array(nv));
          cr.wtsMs += performance.now() - t2;
          const rest = new js.WrinkleRest(f.positions, f.uvs, Uint32Array.from(f.index)), t3 = performance.now(), wb = sl.fitter.wrinkle(i, rest), scale = rest.uv_scale();
          cr.wrsMs += performance.now() - t3;
          rest.free();
          if (!wb) return;
          cr.wrinkles++; cr.numbers += wa.length;
          if (!same(wa, wb) || !Object.is(R.uvScale, scale)) { cr.differ++; if (cr.first.length < 5) cr.first.push(`${w}:${id} pose ${k} garment ${i} wrinkles`); }
        });
      }
    }
  }
  if (argv.includes('--parts')) {
    // what a garment made ready holds that can be read from outside: its vertices, its dense skin, its five cut levels
    let nv = 0, dense = 0, levels = 0, k = 0;
    for (const s of slots.values()) for (const p of s.fitter.ready.values()) {
      if (!p.X) continue;
      k++; nv += p.cloth.pos.length / 3; dense += 4 * p.X.skin_dense().length + 2 * p.X.skin_dense_bones().length;
      for (let i = 0; i < 5; i++) levels += 4 * p.X.skin_weights(i).length + (p.X.skin_influences(i) ? 2 * p.X.skin_weights(i).length : 0);
    }
    console.log(`  ${k} garments, ${(nv / k).toFixed(0)} vertices each on average: the dense skin ${(dense / 2 ** 20).toFixed(1)} MB, the five cut levels about ${(levels / 2 ** 20).toFixed(1)} MB (weights and their bones)`);
  }
  const per = [...slots.values()].map((s) => ({ ready: s.fitter.ready?.size ?? null, cache: s.fitter.cacheStats() }));
  const r = { worker: w, slots: slots.size, baseMB: +(afterBase / 2 ** 20).toFixed(1), wasmMB: +(mem() / 2 ** 20).toFixed(1), perSlotMB: +((mem() - afterBase) / 2 ** 20 / Math.max(1, slots.size)).toFixed(1),
    grewMB: Object.fromEntries(Object.entries(grew).map(([k, v]) => [k, +(v / 2 ** 20).toFixed(1)])), prepared: per.reduce((a, s) => a + (s.ready ?? 0), 0), fitCacheMB: +(per.reduce((a, s) => a + s.cache.bytes, 0) / 2 ** 20).toFixed(1), s: +((performance.now() - t0) / 1000).toFixed(1) };
  if (live) { r.liveMB = +(live() / 2 ** 20).toFixed(1); r.heldMB = Object.fromEntries(Object.entries(held).map(([k, v]) => [k, +(v / 2 ** 20).toFixed(1)])); }
  report.push(r);
  console.log(`worker ${w}: ${r.slots} people, wasm ${r.wasmMB} MB (the pack ${r.baseMB}, ${r.perSlotMB} a person), ${r.prepared} garments made ready in all, fit cache ${r.fitCacheMB} MB (JS), ${r.s} s; grew by ${Object.entries(r.grewMB).map(([k, v]) => `${k} ${v}`).join(', ')} MB`);
  if (r.heldMB) console.log(`  live ${r.liveMB} MB of ${r.wasmMB}; held after, by what made it: ${Object.entries(r.heldMB).map(([k, v]) => `${k} ${v}`).join(', ')} MB`);
}
const total = report.reduce((a, r) => a + r.wasmMB, 0);
console.log(`all clothes workers: wasm ${total.toFixed(1)} MB for ${report.reduce((a, r) => a + r.slots, 0)} people`);
const save = opt('save', ''), against = opt('against', '');
if (cr.poses) console.log(`cross time a pose: TS ${(cr.tsMs / cr.poses).toFixed(3)} ms, Rust ${(cr.rsMs / cr.poses).toFixed(3)} ms; wrinkles a garment: TS ${(cr.wtsMs / Math.max(1, cr.wrinkles)).toFixed(3)} ms, Rust ${(cr.wrsMs / Math.max(1, cr.wrinkles)).toFixed(3)} ms`);
if (cr.poses) console.log(`cross: ${cr.poses} poses, ${cr.spheres} spheres, ${cr.wrinkles} garment wrinkles, ${cr.numbers} numbers, ${cr.differ} differ ${cr.first.join(' | ')}`);
if (WRINKLES) console.log(`wrinkles: ${wr.compared} garment poses, ${wr.numbers} numbers, ${wr.differ} differ ${wr.first.join(' | ')}`);
if (save) writeFileSync(`${OUT}clothes-digest-${save}.json`, JSON.stringify(digests));
if (against) {
  const was = JSON.parse(readFileSync(`${OUT}clothes-digest-${against}.json`, 'utf8'));
  let same = 0, diff = 0;
  for (const k of new Set([...Object.keys(was), ...Object.keys(digests)])) {
    const a = was[k] ?? [], b = digests[k] ?? [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i] === b[i]) same++; else { diff++; if (diff <= 5) console.log(`  differs: ${k} #${i}: ${a[i]} vs ${b[i]}`); } }
  }
  console.log(`against ${against}: ${same} answers the same, ${diff} differ`);
}
