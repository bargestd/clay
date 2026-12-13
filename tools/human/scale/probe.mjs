// Adam probe: the street-life playground with N people, how long each took, workers, errors, frame times, a shot.
// node probe.mjs --people=4 --query='pool=4' --tag=a [--port=4299] [--frames=240] [--shot=1]
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '4')), query = opt('query', ''), tag = opt('tag', 'probe'), port = Number(opt('port', '4299'));
const frames = Number(opt('frames', '240')), level = opt('level', 'ladder'), shot = opt('shot', '1') === '1';
const out = process.env.PROBE_OUT ?? new URL('../../../.cache/human-scale/', import.meta.url).pathname; // (results, screenshots: kept out of git)
mkdirSync(out, { recursive: true });
let base = opt('base', '');
let server = null;
if (!base) {
  const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
  process.env.HMR = '0';
  server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
  await server.listen();
  base = `http://127.0.0.1:${port}/`;
}
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  await page.addInitScript(() => {
    const W = window.Worker;
    window.__workersMade = 0;
    window.Worker = class extends W { constructor(...a) { super(...a); window.__workersMade++; } };
    // (bytes sent to the GPU by buffer uploads, counted)
    window.__up = { bytes: 0, calls: 0 };
    const G = WebGL2RenderingContext.prototype, sub = G.bufferSubData, dat = G.bufferData;
    G.bufferSubData = function (t, o, d, so, len) { window.__up.calls++; window.__up.bytes += len ? len * (d.BYTES_PER_ELEMENT ?? 1) : (d.byteLength ?? 0); return sub.apply(this, arguments); };
    G.bufferData = function (t, d) { window.__up.calls++; window.__up.bytes += typeof d === 'number' ? 0 : (d?.byteLength ?? 0); return dat.apply(this, arguments); };
  });
  const url = `${base}street-life.html?panel=0&people=${people}&level=${level}&seed=7&sounds=0${query ? `&${query}` : ''}`;
  const t0 = Date.now();
  await page.goto(url);
  const marks = [];
  let lastN = -1;
  for (;;) {
    const s = await page.evaluate(() => { const s = window.__street; return s ? { ready: s.state.ready, n: s.people.length, spawnMs: s.state.spawnMs, failed: s.state.failed } : null; }).catch(() => null);
    if (s && s.n !== lastN) { lastN = s.n; marks.push({ t: (Date.now() - t0) / 1000, n: s.n }); }
    if (s && s.ready && s.n >= people) break;
    if (Date.now() - t0 > 900000) { console.log('timeout', JSON.stringify(s)); break; }
    await page.waitForTimeout(250);
  }
  const readyS = (Date.now() - t0) / 1000;
  await page.waitForTimeout(Number(opt('settle', '4000')));
  const prof = argv.includes('--profile');
  let cdp = null;
  if (prof) { cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await cdp.send('Profiler.start'); }
  const got = await page.evaluate(async (n) => {
    const s = window.__street;
    const up0 = { ...window.__up };
    await new Promise((ok) => { let k = 0; const f = () => { if (++k >= n) ok(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const take = (a) => a.slice(-Math.min(n, a.length));
    const m = performance.memory;
    return { frames: take(s.frames), update: take(s.cpuLog.update), render: take(s.cpuLog.render), spawnMs: s.state.spawnMs, failed: s.state.failed,
      stats: { ...s.street.stats }, heapMB: m ? m.usedJSHeapSize / 1048576 : null, workers: window.__workersMade, levels: s.people.map((p) => p.h.ladderLevel),
      makeMs: s.state.makeMs ?? [],
      upMBFrame: (window.__up.bytes - up0.bytes) / 1048576 / n, upCallsFrame: (window.__up.calls - up0.calls) / n,
      tris: (() => {
        const by = new Map();
        s.scene.traverseVisible((o) => {
          if (!o.isMesh || !o.geometry) return;
          const g = o.geometry, ix = g.index, dr = g.drawRange;
          let t = (ix ? ix.count : g.attributes.position?.count ?? 0);
          if (dr && dr.count !== Infinity) t = Math.min(t, dr.count);
          t = t / 3 * (o.isInstancedMesh ? o.count : 1);
          let k = o.name || '', p = o.parent;
          while (!k && p) { k = p.name || ''; p = p.parent; }
          k = `${k || '?'} | ${o.material?.name || o.material?.type || ''}`;
          const e = by.get(k) ?? { tris: 0, meshes: 0, shadow: 0 };
          e.tris += t; e.meshes++; if (o.castShadow) e.shadow += t;
          by.set(k, e);
        });
        return [...by].sort((a, b) => b[1].tris - a[1].tris).slice(0, 25).map(([k, e]) => ({ k, tris: Math.round(e.tris), meshes: e.meshes, shadowTris: Math.round(e.shadow) }));
      })(),
      allMB: await (performance.measureUserAgentSpecificMemory ? Promise.race([performance.measureUserAgentSpecificMemory().then((r) => r.bytes / 1048576), new Promise((ok) => setTimeout(() => ok(null), 30000))]) : null) };
  }, frames);
  if (cdp) {
    const { profile: P } = await cdp.send('Profiler.stop');
    const byId = new Map(P.nodes.map((n) => [n.id, n])), parent = new Map();
    for (const n of P.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const name = (n) => `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
    const entry = (id) => { let e = id, x = id; while (parent.has(x)) { const p = parent.get(x); if (byId.get(p).callFrame.functionName === '(root)') break; e = x = p; } return name(byId.get(e)); };
    const self = new Map(), selfLong = new Map(), entries = new Map();
    let run = [], t = 0, total = 0, longMs = 0, longCount = 0;
    const flush = () => {
      const d = run.reduce((a, r) => a + r.dt, 0);
      if (d > 40000) { longCount++; longMs += d / 1000; for (const r of run) { selfLong.set(r.k, (selfLong.get(r.k) ?? 0) + r.dt / 1000); const e = entry(r.id); entries.set(e, (entries.get(e) ?? 0) + r.dt / 1000); } }
      run = [];
    };
    for (let i = 0; i < P.samples.length; i++) {
      const id = P.samples[i], dt = P.timeDeltas[i + 1] ?? 0, n = byId.get(id), k = name(n);
      total += dt / 1000;
      self.set(k, (self.get(k) ?? 0) + dt / 1000);
      if (n.callFrame.functionName === '(idle)') flush(); else run.push({ id, k, dt });
    }
    flush();
    const top = (m, k) => [...m].sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, ms]) => `${ms.toFixed(1).padStart(8)} ms  ${f}`).join('\n');
    const txt = `profile over ${total.toFixed(0)} ms: long tasks (>40 ms) ${longCount}, ${longMs.toFixed(0)} ms\n-- self, all --\n${top(self, 30)}\n-- self, in long tasks --\n${top(selfLong, 30)}\n-- entry points of long tasks --\n${top(entries, 15)}`;
    writeFileSync(`${out}/${tag}.prof.txt`, txt);
    writeFileSync(`${out}/${tag}.cpuprofile`, JSON.stringify(P));
  }
  // (--mem: where the memory is. The browser's own breakdown by thread (measureUserAgentSpecificMemory), and on the page
  // the typed arrays each person holds, by the path of keys that reaches them, each buffer counted once)
  let mem = null;
  if (argv.includes('--mem')) {
    mem = await page.evaluate(async () => {
      const s = window.__street;
      const ua = performance.measureUserAgentSpecificMemory ? await performance.measureUserAgentSpecificMemory() : null;
      const byScope = new Map();
      for (const b of ua?.breakdown ?? []) {
        const k = b.attribution.map((a) => `${a.scope}${a.url ? ' ' + a.url.replace(location.origin, '').split('?')[0] : ''}`).join(',') || b.types.join(',') || '?';
        byScope.set(k, (byScope.get(k) ?? 0) + b.bytes);
      }
      const seen = new Set(), byPath = new Map(), visited = new Set();
      const norm = (k) => (/^\d+$/.test(k) ? '#' : k);
      const walk = (o, path, depth) => {
        if (!o || typeof o !== 'object' || visited.has(o) || depth > 9) return;
        if (ArrayBuffer.isView(o)) {
          const buf = o.buffer;
          if (seen.has(buf)) return;
          seen.add(buf);
          const key = path.slice(-4).join('.');
          const e = byPath.get(key) ?? { bytes: 0, n: 0, shared: buf instanceof SharedArrayBuffer };
          e.bytes += buf.byteLength; e.n++; byPath.set(key, e);
          return;
        }
        if (o instanceof ArrayBuffer) { if (!seen.has(o)) { seen.add(o); const key = path.slice(-4).join('.'); const e = byPath.get(key) ?? { bytes: 0, n: 0 }; e.bytes += o.byteLength; e.n++; byPath.set(key, e); } return; }
        if (o instanceof Window || o instanceof Node || o instanceof Worker || o instanceof WebGL2RenderingContext || (typeof ImageBitmap !== 'undefined' && o instanceof ImageBitmap)) return;
        visited.add(o);
        if (o.isScene) return;
        let keys;
        try { keys = o instanceof Map ? [...o.keys()] : Object.keys(o); } catch { return; }
        if (keys.length > 5000) { // (a big plain array: its elements' kinds once)
          for (let i = 0; i < keys.length; i++) walk(o[keys[i]], [...path, '#'], depth + 1);
          return;
        }
        for (const k of keys) {
          let v; try { v = o instanceof Map ? o.get(k) : o[k]; } catch { continue; }
          if (v && typeof v === 'object') walk(v, [...path, norm(String(k))], depth + 1);
        }
      };
      // the kit and its caches first (shared by everyone), then each person
      const kit = s.kit ?? window.__kit ?? null;
      if (kit) walk(kit, ['kit'], 0);
      const kitBytes = [...byPath.values()].reduce((a, e) => a + e.bytes, 0);
      for (const p of s.people) walk(p.h, ['h'], 0);
      const top = [...byPath].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 45).map(([k, e]) => ({ k, MB: +(e.bytes / 1048576).toFixed(1), n: e.n }));
      const total = [...byPath.values()].reduce((a, e) => a + e.bytes, 0);
      // the GPU's share: geometry attributes and index bytes of what is in the scene, textures by size
      let geo = 0; const geos = new Set(), texs = new Set(); let tex = 0;
      s.scene.traverse((o) => {
        if (o.geometry && !geos.has(o.geometry)) { geos.add(o.geometry); for (const a of Object.values(o.geometry.attributes)) geo += a.array?.byteLength ?? 0; geo += o.geometry.index?.array.byteLength ?? 0; }
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) for (const v of Object.values(m)) if (v && v.isTexture && !texs.has(v)) { texs.add(v); const im = v.image; const w = im?.width ?? 0, h = im?.height ?? 0, d = im?.depth ?? 1; tex += w * h * d * 4 * 1.33; }
      });
      // which arrays are the same in every person (could be one shared copy): each geometry attribute and texture of the
      // people's meshes, by name, its copies, distinct contents (a hash of its length and 4096 samples) and bytes
      const hashOf = (a) => { let h = a.length | 0; const st = Math.max(1, Math.floor(a.length / 4096)); for (let i = 0; i < a.length; i += st) { const x = a[i]; h = Math.imul(h ^ (typeof x === 'number' ? Math.round(x * 1e5) : 0), 16777619) >>> 0; } return h; };
      const attrs = new Map(), texd = new Map(), seenA = new Set(), seenT = new Set();
      for (const p of s.people) p.h.object?.traverse?.((o) => {
        if (!o.geometry) return;
        const meshKind = (o.name || o.parent?.name || '?').replace(/[0-9]+/g, '#').slice(0, 30);
        for (const [n, a] of Object.entries(o.geometry.attributes).concat(o.geometry.index ? [['index', o.geometry.index]] : [])) {
          if (seenA.has(a) || !a.array) continue; seenA.add(a);
          const k = `${meshKind} . ${n}`, e = attrs.get(k) ?? { copies: 0, bytes: 0, hashes: new Set() };
          e.copies++; e.bytes += a.array.byteLength; e.hashes.add(hashOf(a.array)); attrs.set(k, e);
        }
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) {
          const cand = Object.entries(m).filter(([, v]) => v && v.isTexture).concat(Object.entries(m.uniforms ?? {}).filter(([, u]) => u?.value?.isTexture).map(([k, u]) => [k, u.value]));
          for (const [n, t] of cand) {
            if (seenT.has(t)) continue; seenT.add(t);
            const im = t.image ?? {}, w = im.width ?? 0, h2 = im.height ?? 0, d = im.depth ?? 1;
            const bpp = t.type === 1015 || t.type === 1016 ? (t.type === 1015 ? 16 : 8) : 4;
            const k = `${meshKind} . ${n} ${w}x${h2}${d > 1 ? 'x' + d : ''}`, e = texd.get(k) ?? { copies: 0, bytes: 0, hashes: new Set() };
            e.copies++; e.bytes += w * h2 * d * bpp * (t.generateMipmaps || t.mipmaps?.length ? 1.33 : 1);
            e.hashes.add(im.data ? hashOf(im.data) : (im.src || im.currentSrc || t.uuid)); texd.set(k, e);
          }
        }
      });
      const fold = (m) => [...m].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, 60).map(([k, e]) => ({ k, MB: +(e.bytes / 1048576).toFixed(1), copies: e.copies, distinct: e.hashes.size }));
      return { scopes: [...byScope].sort((a, b) => b[1] - a[1]).map(([k, b]) => ({ k, MB: +(b / 1048576).toFixed(1) })), uaMB: ua ? +(ua.bytes / 1048576).toFixed(0) : null,
        heapMB: +(performance.memory.usedJSHeapSize / 1048576).toFixed(0), arraysMB: +(total / 1048576).toFixed(0), kitMB: +(kitBytes / 1048576).toFixed(0), top,
        sceneGeoMB: +(geo / 1048576).toFixed(0), sceneGeos: geos.size, sceneTexMB: +(tex / 1048576).toFixed(0), sceneTexs: texs.size, attrs: fold(attrs), texs: fold(texd) };
    });
  }
  // (--ab=<regex>: the same page, the same crowd: frames as it is, with the meshes named so hidden, and as it is again)
  const ab = opt('ab', '');
  let abRes = null;
  if (ab) {
    abRes = await page.evaluate(async ({ n, src }) => {
      const s = window.__street, re = new RegExp(src);
      const hide = src === 'PAUSE' ? (on) => { s.street.S.paused = on; } : (on) => s.scene.traverse((o) => { if (o.isMesh && re.test(o.name)) o.visible = !on; });
      const take = async () => {
        const k0 = s.frames.length;
        await new Promise((ok) => { let k = 0, j = 0; const f = () => { if (++j % 20 === 0 && hiding) hide(true); if (++k >= n) ok(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
        const xs = s.frames.slice(-n).sort((a, b) => a - b), q = (p) => +xs[Math.min(xs.length - 1, Math.floor(xs.length * p))].toFixed(2);
        return { p50: q(0.5), p99: q(0.99), worst: +xs[xs.length - 1].toFixed(1), tris: s.renderer.info.render.triangles, calls: s.renderer.info.render.calls };
      };
      let hiding = false;
      const a = await take();
      hiding = true; hide(true); await new Promise((ok) => setTimeout(ok, 1000));
      const b = await take();
      hiding = false; hide(false); await new Promise((ok) => setTimeout(ok, 1000));
      const c = await take();
      hiding = true; hide(true); await new Promise((ok) => setTimeout(ok, 1000));
      const d = await take();
      hiding = false; hide(false);
      return { as: a, hidden: b, asAgain: c, hiddenAgain: d };
    }, { n: frames, src: ab });
  }
  const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2) : 0; };
  const res = { tag, people, query, readyS, marks, spawnMs: got.spawnMs.map((x) => Math.round(x)), p50: q(got.frames, 0.5), p99: q(got.frames, 0.99), worst: Math.max(...got.frames),
    update: q(got.update, 0.5), render: q(got.render, 0.5), heapMB: got.heapMB && Math.round(got.heapMB), allMB: got.allMB && Math.round(got.allMB),
    ab: abRes, mem, upMBFrame: +got.upMBFrame.toFixed(2), upCallsFrame: Math.round(got.upCallsFrame), trisBy: got.tris,
    steps: Object.fromEntries([...new Set(got.makeMs.flatMap((o) => Object.keys(o)))].map((k) => [k, q(got.makeMs.map((o) => o[k] ?? 0), 0.5)])), workers: got.workers, stats: got.stats, levels: got.levels, failed: got.failed, errors: errors.slice(0, 12) };
  console.log(JSON.stringify(res, null, 1));
  writeFileSync(`${out}/${tag}.json`, JSON.stringify(res, null, 1));
  if (shot) await page.screenshot({ path: `${out}/${tag}.png` });
} finally {
  await browser.close();
  await server?.close();
}
