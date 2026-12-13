// Adam memdump: where the street-life playground's memory is, as Chrome itself counts it (its memory-infra dump, the
// one chrome://tracing shows): each process's allocators (V8's heaps and wasm memories, the ArrayBuffers' partition,
// malloc, Blink, the GPU's), with N people made and settled. What `performance.measureUserAgentSpecificMemory` (the
// probe's --mem) leaves out shows here: the wasm memories, the ArrayBuffers' pages, what the allocators hold freed.
// `--gc`: a second dump after every thread's garbage is collected (the page's and each worker's: the browser started
// with V8's gc exposed), to tell what is held from what only waits to be collected.
// Also each thread's wasm memories, by asking each worker's V8 for its WebAssembly.Memory objects (DevTools'
// queryObjects, through the page's session): the one part of the footprint no allocator names.
// node memdump.mjs --people=19 --tag=a [--query=pool=3] [--settle=8000] [--port=4298] [--gc] [--level=ladder|near|middle|far]
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '19')), query = opt('query', ''), tag = opt('tag', 'dump'), port = Number(opt('port', '4298')), level = opt('level', 'ladder');
const out = process.env.PROBE_OUT ?? ROOT + '.cache/human-scale/'; // (kept out of git)
mkdirSync(out, { recursive: true });
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const gcToo = argv.includes('--gc');
// (with --gc, the same browser as launchGpuBrowser's, with gc() in every thread)
const { clay } = await import(ROOT + 'tools/clay.mjs');
const { chromium } = await import(clay('node_modules/playwright/index.mjs'));
const browser = gcToo
  ? await chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--js-flags=--expose-gc'] })
  : await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=${level}&seed=7&sounds=0${query ? `&${query}` : ''}`);
  const t0 = Date.now();
  for (;;) {
    const s = await page.evaluate(() => { const s = window.__street; return s ? { ready: s.state.ready, n: s.people.length } : null; }).catch(() => null);
    if (s && s.ready && s.n >= people) break;
    if (Date.now() - t0 > 900000) throw new Error('not ready in 15 min');
    await page.waitForTimeout(500);
  }
  const readyS = (Date.now() - t0) / 1000;
  await page.waitForTimeout(Number(opt('settle', '8000')));
  const report = { tag, people, query, readyS, dumps: [] };
  report.dumps.push(await dump('settled'));
  if (gcToo) {
    // (twice: what a first collection frees can let a second free more)
    for (let k = 0; k < 2; k++) {
      for (const w of page.workers()) await w.evaluate(() => globalThis.gc?.()).catch(() => {});
      await page.evaluate(() => globalThis.gc?.());
      await page.waitForTimeout(1500);
    }
    report.dumps.push(await dump('after gc'));
  }
  // (what the GPU holds for the people: every texture and geometry buffer reachable from them, by the path of keys
  // that reaches it, each counted once; a texture's bytes from its size, format and mips, so estimated)
  report.gpu = await page.evaluate(() => {
    const s = window.__street, T = s.THREE;
    const seen = new Set(), visited = new Set(), by = new Map();
    const add = (k, b) => { const e = by.get(k) ?? { bytes: 0, n: 0 }; e.bytes += b; e.n++; by.set(k, e); };
    const texel = (t) => {
      const f = t.format, ty = t.type;
      const ch = f === T.RedFormat || f === T.RedIntegerFormat || f === T.AlphaFormat ? 1 : f === T.RGFormat || f === T.RGIntegerFormat ? 2 : f === T.RGBFormat ? 3 : 4;
      const b = ty === T.FloatType || ty === T.IntType || ty === T.UnsignedIntType ? 4 : ty === T.HalfFloatType || ty === T.ShortType || ty === T.UnsignedShortType ? 2 : 1;
      return t.isCompressedTexture || t.isCompressedArrayTexture ? 1 : ch * b;
    };
    const texBytes = (t) => {
      const img = t.image ?? {};
      const w = img.width ?? 0, h = img.height ?? 0, d = img.depth ?? (Array.isArray(img) ? img.length : 1);
      const mips = t.generateMipmaps && t.minFilter !== T.LinearFilter && t.minFilter !== T.NearestFilter ? 4 / 3 : 1;
      return w * h * Math.max(1, d) * texel(t) * mips;
    };
    const walk = (o, path, depth) => {
      if (!o || typeof o !== 'object' || depth > 10) return;
      if (o.isTexture) { if (!seen.has(o)) { seen.add(o); add('tex ' + path.slice(-3).join('.'), texBytes(o)); } return; }
      if (o.isBufferAttribute || o.isInterleavedBufferAttribute) {
        const a = o.isInterleavedBufferAttribute ? o.data : o;
        if (!seen.has(a)) { seen.add(a); add('buf ' + path.slice(-3).join('.'), a.array?.byteLength ?? 0); }
        return;
      }
      if (ArrayBuffer.isView(o) || o instanceof ArrayBuffer) return;
      if (o instanceof Window || o instanceof Node || o instanceof Worker || o instanceof WebGL2RenderingContext || (typeof ImageBitmap !== 'undefined' && o instanceof ImageBitmap)) return;
      if (visited.has(o)) return;
      visited.add(o);
      if (o instanceof Map) { for (const [k, v] of o) walk(v, [...path, /^\d+$/.test(String(k)) ? '#' : String(k)], depth + 1); return; }
      if (o instanceof Set) { for (const v of o) walk(v, [...path, '#'], depth + 1); return; }
      for (const k of Object.keys(o)) { if (k === 'parent') continue; let v; try { v = o[k]; } catch { continue; } walk(v, [...path, /^\d+$/.test(k) ? '#' : k], depth + 1); }
    };
    for (const p of s.people) walk(p.h, ['h'], 0);
    const rows = [...by].map(([k, e]) => ({ k, MB: +(e.bytes / 1048576).toFixed(2), n: e.n })).sort((a, b) => b.MB - a.MB);
    const sum = (pre) => +(rows.filter((r) => r.k.startsWith(pre)).reduce((a, r) => a + r.MB, 0)).toFixed(1);
    const m = s.renderer.info.memory;
    return { people: s.people.length, texturesMB: sum('tex'), buffersMB: sum('buf'), threeTextures: m.textures, threeGeometries: m.geometries, top: rows.slice(0, 50) };
  });
  // (what each person holds on the page's CPU side: every ArrayBuffer reachable from it, a buffer reached from one
  // person alone its own, one reached from several shared; the own ones by the person's level and the path that holds
  // them, so a far person's memory can be told from a near one's)
  report.held = await page.evaluate(() => {
    const s = window.__street;
    const per = s.people.map((p) => {
      const bufs = new Map(), visited = new Set();
      const walk = (o, path, depth) => {
        if (!o || typeof o !== 'object' || depth > 12) return;
        if (o instanceof ArrayBuffer || (typeof SharedArrayBuffer !== 'undefined' && o instanceof SharedArrayBuffer)) { if (!bufs.has(o)) bufs.set(o, path.slice(-3).join('.')); return; }
        if (ArrayBuffer.isView(o)) { if (!bufs.has(o.buffer)) bufs.set(o.buffer, path.slice(-3).join('.')); return; }
        if (o instanceof Window || o instanceof Node || o instanceof Worker || o instanceof WebGL2RenderingContext || (typeof ImageBitmap !== 'undefined' && o instanceof ImageBitmap)) return;
        if (o.isScene || o.isCamera || o.isWebGLRenderer) return;
        if (visited.has(o)) return;
        visited.add(o);
        if (o instanceof Map) { for (const [k, v] of o) walk(v, [...path, /^\d+$/.test(String(k)) ? '#' : String(k)], depth + 1); return; }
        if (o instanceof Set) { for (const v of o) walk(v, [...path, '#'], depth + 1); return; }
        for (const k of Object.keys(o)) { if (k === 'parent') continue; let v; try { v = o[k]; } catch { continue; } walk(v, [...path, /^\d+$/.test(k) ? '#' : k], depth + 1); }
      };
      walk(p.h, ['h'], 0);
      return { level: p.h.ladderLevel, body: p.h.level, bufs };
    });
    const count = new Map();
    for (const q of per) for (const b of q.bufs.keys()) count.set(b, (count.get(b) ?? 0) + 1);
    const byLevel = new Map(), sharedSeen = new Set();
    let shared = 0;
    for (const q of per) {
      const key = q.level >= 0 ? `L${q.level} ${q.body}` : q.body;
      const e = byLevel.get(key) ?? { people: 0, own: 0, paths: new Map() };
      e.people++;
      for (const [b, path] of q.bufs) {
        if (count.get(b) > 1) { if (!sharedSeen.has(b)) { sharedSeen.add(b); shared += b.byteLength; } continue; }
        e.own += b.byteLength;
        e.paths.set(path, (e.paths.get(path) ?? 0) + b.byteLength);
      }
      byLevel.set(key, e);
    }
    const MB = (x) => +(x / 1048576).toFixed(2);
    return {
      sharedMB: MB(shared),
      levels: [...byLevel].sort().map(([k, e]) => ({ k, people: e.people, ownMBEach: MB(e.own / e.people), top: [...e.paths].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([p, b]) => ({ p, MBEach: MB(b / e.people) })) })),
    };
  });
  report.wasm = await wasmMemories(page);
  writeFileSync(`${out}/${tag}.memdump.json`, JSON.stringify(report, null, 1));
  {
    const by = new Map();
    for (const w of report.wasm) { const k = w.url.replace(/^.*\/src\//, 'src/'); const e = by.get(k) ?? { n: 0, MB: 0, each: [] }; e.n++; e.MB += w.MB; e.each.push(w.MB); by.set(k, e); }
    console.log(`wasm memories: ${report.wasm.reduce((a, w) => a + w.MB, 0).toFixed(1)} MB in ${report.wasm.length}`);
    for (const [k, e] of [...by].sort((a, b) => b[1].MB - a[1].MB)) console.log(`  ${e.MB.toFixed(1).padStart(8)} MB in ${e.n} threads (${e.each.map((x) => x.toFixed(0)).join(', ')})  ${k}`);
  }
  console.log(`the page's CPU arrays a person holds alone, by level (shared among people: ${report.held.sharedMB} MB once)`);
  for (const l of report.held.levels) {
    console.log(`  ${l.k.padEnd(14)} ${String(l.people).padStart(3)} people, ${l.ownMBEach} MB each`);
    for (const t of l.top.slice(0, 8)) console.log(`      ${String(t.MBEach).padStart(8)} MB  ${t.p}`);
  }
  console.log(`people's GPU resources (reachable from them, estimated): textures ${report.gpu.texturesMB} MB, buffers ${report.gpu.buffersMB} MB; three counts ${report.gpu.threeTextures} textures, ${report.gpu.threeGeometries} geometries`);
  for (const r of report.gpu.top.slice(0, 30)) console.log(`  ${String(r.MB).padStart(8)} MB  n=${r.n}  ${r.k}`);
  for (const d of report.dumps) for (const p of d.processes.slice(0, 2)) {
    console.log(`[${d.when}] pid ${p.pid}: footprint ${p.footprintMB} MB`);
    for (const a of p.top.slice(0, 10)) console.log(`  ${a.k.padEnd(28)} ${String(a.MB).padStart(8)} MB${a.eff != null && a.eff !== a.MB ? ` (effective ${a.eff})` : ''}`);
    for (const a of p.sub.slice(0, 24)) console.log(`    ${a.k.padEnd(60)} ${String(a.MB).padStart(8)} MB`);
  }
  console.log(`ready in ${readyS} s; written ${out}${tag}.memdump.json`);
} finally {
  await browser.close();
  await server.close();
}

/** every thread's wasm memories (the page's and each worker's, nested ones too): each V8 asked for its
 *  WebAssembly.Memory objects (Runtime.queryObjects) through the page's session, attached to each worker in turn */
async function wasmMemories(page) {
  const cdp = await page.context().newCDPSession(page);
  const sizes = 'function () { return this.map((m) => m.buffer.byteLength); }';
  const ask = async (send, url) => {
    const proto = await send('Runtime.evaluate', { expression: 'WebAssembly.Memory.prototype' });
    const q = await send('Runtime.queryObjects', { prototypeObjectId: proto.result.objectId });
    const r = await send('Runtime.callFunctionOn', { objectId: q.objects.objectId, functionDeclaration: sizes, returnByValue: true });
    return r.result.value.map((b) => ({ url, MB: +(b / 1048576).toFixed(1) }));
  };
  const all = await ask((m, p) => cdp.send(m, p), page.url());
  // (the workers: attached with messages wrapped (flatten off), which a second session may do beside Playwright's)
  let seq = 0;
  const waiting = new Map(), sessions = [];
  cdp.on('Target.receivedMessageFromTarget', ({ sessionId, message }) => {
    const m = JSON.parse(message), w = waiting.get(sessionId + ':' + m.id);
    if (!w) return;
    waiting.delete(sessionId + ':' + m.id);
    if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
  });
  const attachOne = async (sessionId, url, depth) => {
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++seq;
      waiting.set(sessionId + ':' + id, { resolve, reject });
      cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) }).catch(reject);
    });
    sessions.push({ sessionId, url, depth, send });
  };
  cdp.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => { if (targetInfo.type === 'worker') void attachOne(sessionId, targetInfo.url, 0); });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  await page.waitForTimeout(1500);
  for (const s of sessions) all.push(...(await ask(s.send, s.url).catch((e) => [{ url: s.url, MB: 0, error: String(e) }])));
  await cdp.detach();
  return all;
}

/** one memory-infra dump of every process: its allocators' sizes, the top level and the big ones' parts */
async function dump(when) {
  // (the browser's own session: memory-infra dumps every process)
  const cdp = await browser.newBrowserCDPSession();
  const events = [];
  cdp.on('Tracing.dataCollected', (e) => { for (const v of e.value) if (v.ph === 'v') events.push(v); });
  const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
  await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } });
  const r = await cdp.send('Tracing.requestMemoryDump', { deterministic: true, levelOfDetail: 'detailed' });
  await cdp.send('Tracing.end');
  await done;
  // (each process's dump: its allocators' "size" (bytes held) by name; a parent's size is its children's and its own)
  const procs = {};
  for (const e of events) {
    const d = e.args?.dumps;
    if (!d) continue;
    const p = (procs[e.pid] ??= { pid: e.pid, total: d.process_totals?.resident_set_bytes ? parseInt(d.process_totals.resident_set_bytes, 16) : 0, footprint: d.process_totals?.private_footprint_bytes ? parseInt(d.process_totals.private_footprint_bytes, 16) : 0, alloc: {} });
    for (const [name, a] of Object.entries(d.allocators ?? {})) {
      const sz = a.attrs?.size?.value, eff = a.attrs?.effective_size?.value;
      if (sz) p.alloc[name] = { size: parseInt(sz, 16), effective: eff ? parseInt(eff, 16) : null };
    }
  }
  const MB = (b) => +(b / 1048576).toFixed(1);
  const report = { when, ok: r.success, processes: [] };
  for (const p of Object.values(procs)) {
    const names = Object.keys(p.alloc);
    // (the top-level allocators, and the second level of the big ones)
    const top = names.filter((n) => !n.includes('/')).map((n) => ({ k: n, MB: MB(p.alloc[n].size), eff: p.alloc[n].effective != null ? MB(p.alloc[n].effective) : null })).sort((a, b) => b.MB - a.MB);
    const sub = names.filter((n) => n.split('/').length === 2 || /^v8\/[^/]+\/(heap|wasm|zone|malloc)/.test(n) || /^partition_alloc\/partitions\/[^/]+$/.test(n) || /^v8\/[^/]+$/.test(n)).map((n) => ({ k: n, MB: MB(p.alloc[n].size) })).filter((x) => x.MB >= 5).sort((a, b) => b.MB - a.MB).slice(0, 40);
    report.processes.push({ pid: p.pid, residentMB: MB(p.total), footprintMB: MB(p.footprint), top, sub });
  }
  report.processes.sort((a, b) => b.footprintMB - a.footprintMB);
  await cdp.detach();
  return report;
}
