// Adam's pool, checked exact: the body and clothes workers' answers for one person, in a slot of a pooled worker that
// holds another person too, against a worker of its own (13 Dec 2026). The page's own requests (its person's bake, fit
// and first poses) are recorded as it makes them, then replayed to both, and every float compared.
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port: 4301, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const W = window.Worker;
    window.__rec = { body: [], clothes: [], hair: [] };
    window.Worker = class extends W {
      constructor(u, o) { super(u, o); this.__kind = String(u).includes('wardrobe') ? 'clothes' : String(u).includes('/human/worker') ? 'body' : String(u).includes('grow') ? 'hair' : ''; }
      postMessage(m, t) {
        const r = window.__rec[this.__kind];
        if (r && m && ['bake', 'fit', 'pose', 'canonical', 'rig', 'init', 'grow', 'place'].includes(m.type) && r.length < 40) r.push(structuredClone(m));
        return super.postMessage(m, t);
      }
    };
  });
  await page.goto('http://127.0.0.1:4301/street-life.html?panel=0&people=1&level=ladder&seed=7&sounds=0&pool=1');
  await page.waitForFunction(() => window.__street?.state.ready && window.__street.people.length >= 1, null, { timeout: 300000 });
  await page.waitForTimeout(3000);
  const out = await page.evaluate(async (FS) => {
    const { HumanClient } = await import(FS + 'src/human/client.ts');
    const { WardrobeClient } = await import(FS + 'src/human/wardrobe/runtime/client.ts');
    const { WorkerPool } = await import(FS + 'src/human/pool.ts');
    const rec = window.__rec, strip = (m) => { const { id, slot, ...rest } = m; return rest; };
    const packUrl = new URL('/data/v1/human/pack/', location.href).href;
    const res = [];
    const same = (a, b, path = '') => {
      if (a instanceof Float32Array || a instanceof Uint32Array || a instanceof Uint16Array || a instanceof Uint8Array || a instanceof Int8Array || a instanceof Float64Array) {
        if (!(b && b.length === a.length)) return `${path}: length ${a.length} vs ${b?.length}`;
        for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return `${path}[${i}]: ${a[i]} vs ${b[i]}`;
        return null;
      }
      if (Array.isArray(a)) { if (!Array.isArray(b) || a.length !== b.length) return `${path}: array length`; for (let i = 0; i < a.length; i++) { const d = same(a[i], b[i], `${path}[${i}]`); if (d) return d; } return null; }
      if (a && typeof a === 'object') { for (const k of Object.keys(a)) { if (k === 'id' || k === 'ms' || k === 'slot' || /Ms$/.test(k)) continue; const d = same(a[k], b?.[k], `${path}.${k}`); if (d) return d; } return null; }
      return Object.is(a, b) || (typeof a === 'number' && typeof b === 'number' && a === b) ? null : `${path}: ${a} vs ${b}`;
    };
    // the body: the recorded load url
    const bodyMsgs = rec.body.map(strip), clothesMsgs = rec.clothes.map(strip);
    const url = window.__street ? (await import(FS + 'src/human/spawn.ts')).HUMAN_PACK_URL : null;
    const pu = new URL(url ?? packUrl, location.href).href;
    // own worker
    const own = new HumanClient();
    await own.ask({ type: 'load', url: pu });
    // a pool of one worker, another person in it first (a different DNA's bake), then ours
    const pool = new WorkerPool(() => new Worker(new URL(FS + 'src/human/worker.ts', location.href), { type: 'module' }), 1);
    await pool.warm({ type: 'load', url: pu, light: true });
    const other = new HumanClient(pool.seat()), ours = new HumanClient(pool.seat());
    await other.ask({ type: 'load', url: pu, light: true });
    await ours.ask({ type: 'load', url: pu, light: true });
    const bake0 = bodyMsgs.find((m) => m.type === 'bake');
    if (bake0) { const d = JSON.parse(bake0.dna); d.body = { ...d.body, sex: 1 - (d.body?.sex ?? 0.5) }; await other.ask({ ...bake0, dna: JSON.stringify(d) }); }
    let n = 0;
    for (const m of bodyMsgs) {
      const a = await own.ask(structuredClone(m)), b = await ours.ask(structuredClone(m));
      // the other person posed between, so the worker's state is shared and moved on
      if (m.type === 'pose' && bake0) await other.ask({ ...structuredClone(m), dna: JSON.parse(JSON.stringify(bake0.dna)) });
      res.push({ who: 'body', type: m.type, diff: same(a, b) });
      n++;
    }
    // the clothes
    const cl = clothesMsgs.find((m) => m.type === 'fit');
    const loadC = { type: 'load', packUrl: pu, garmentsUrl: new URL((await import(FS + 'src/human/wardrobe/look/library.ts')).GARMENTS_URL ?? '/data/v1/human/garments/', location.href).href };
    const ownC = new WardrobeClient();
    await ownC.ask(loadC);
    const cpool = new WorkerPool(() => new Worker(new URL(FS + 'src/human/wardrobe/runtime/worker.ts', location.href), { type: 'module' }), 1);
    await cpool.warm(loadC);
    const otherC = new WardrobeClient(cpool.seat()), oursC = new WardrobeClient(cpool.seat());
    await otherC.ask(loadC); await oursC.ask(loadC);
    if (cl) await otherC.ask({ ...structuredClone(cl), level: 3 });
    for (const m of clothesMsgs) {
      const a = await ownC.ask(structuredClone(m)), b = await oursC.ask(structuredClone(m));
      if (m.type === 'pose') await otherC.ask(structuredClone(m));
      res.push({ who: 'clothes', type: m.type, diff: same(a, b), err: a.type === 'error' ? a.message : b.type === 'error' ? b.message : undefined });
    }
    // the hair: its own worker against a slot of a pooled one that grew another person's hair first
    const hairMsgs = rec.hair.map(strip);
    const { RoutedPool } = await import(FS + 'src/human/pool.ts');
    const G = () => new Worker(new URL(FS + 'src/human/hair/grow.ts', location.href), { type: 'module' });
    const asker = (post) => { let wait = null; const on = (r) => { if (wait && (r.type !== 'placed' || wait.t === 'place') && (r.type !== 'grown' || wait.t === 'grow') && r.type !== 'ready' || (wait && wait.t === 'init' && r.type === 'ready')) { const w = wait; wait = null; w.ok(r); } }; return { on, ask: (m) => new Promise((ok) => { wait = { t: m.type, ok }; post(m); }) }; };
    const ownW = G(), A = asker((m) => ownW.postMessage(m)); ownW.onmessage = (e) => A.on(e.data);
    const hp = new RoutedPool(G, 1);
    const B2 = asker((m) => s2.postMessage(m)), s2 = hp.seat((r) => B2.on(r));
    const B = asker((m) => s1.postMessage(m)), s1 = hp.seat((r) => B.on(r));
    const init = hairMsgs.find((m) => m.type === 'init'), grow0 = hairMsgs.find((m) => m.type === 'grow');
    if (init) { await A.ask(init); await B2.ask(init); await B.ask(init); }
    if (grow0) await B2.ask({ ...structuredClone(grow0), id: 999 });
    for (const m of hairMsgs.filter((x) => x.type !== 'init')) {
      const a = await A.ask(structuredClone(m)), b = await B.ask(structuredClone(m));
      if (m.type === 'grow' && grow0) await B2.ask({ ...structuredClone(grow0), id: 998 });
      res.push({ who: 'hair', type: m.type, diff: same(a, b), err: a.type === 'error' ? a.message : b.type === 'error' ? b.message : undefined });
    }
    return { recorded: { body: bodyMsgs.map((m) => m.type), clothes: clothesMsgs.map((m) => m.type), hair: hairMsgs.map((m) => m.type) }, res };
  }, '/@fs' + ROOT);
  console.log(JSON.stringify(out, null, 1));
  console.log('page errors', errors.slice(0, 5));
} finally {
  await browser.close();
  await server.close();
}
