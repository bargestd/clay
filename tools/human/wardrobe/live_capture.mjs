// node tools/human/wardrobe/live_capture.mjs <out dir> [--list] [--only=<id substring>,...]
// The live cloth's inputs captured from the editor (ADR-0043), for tools/human/wardrobe/live_still.mjs to step the
// solver (src/human/wardrobe/runtime/live.ts) on in Node: every Bespoke garment on the Outfit list, worn as people wear
// it (a top over the police field trousers, a bottom under a crew tee, a dress alone), in three poses held (at rest,
// the arms 20° out, the walk's stride). For each, what the editor sends its cloth worker: the outfit's specs and the
// body as fitted (the setup), and each pose's body and skinned garments.
// Writes <out dir>/body.json (the body as fitted, each pose's body) and <out dir>/<n>.json a garment (base64 arrays).
// --walk: the walk clip instead, frame by frame (--frames=75 at 30 a second), for live_still.mjs --walk.
// --list prints the garments and their slots and writes nothing; --bands=adult,teen the age bands taken (adult: the
// editor's default character is an adult).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clay, here } from '../../clay.mjs';
import { launchGpuBrowser } from '../lib.mjs';

const argv = process.argv.slice(2);
const out = argv.find((a) => !a.startsWith('--'));
const list = argv.includes('--list');
const only = argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean) ?? null;
if (!out && !list) { console.error('usage: live_capture.mjs <out dir> [--list] [--only=a,b]'); process.exit(2); }

const { createServer } = await import(clay('node_modules/vite/dist/node/index.js'));
const server = await createServer({ configFile: here('tools/vite.human.config.ts'), configLoader: 'native', logLevel: 'warn', server: { port: 4297, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: false });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:4297/human.html');
  await page.waitForFunction(() => window.__human?.ready && window.__human.useHuman.getState().phase === 'ready', null, { timeout: 120000 });
  await page.evaluate(() => window.__human.useHuman.setState({ mode: 'wardrobe' }));
  await page.waitForFunction(() => (window.__human.editor.wardrobe?.lib?.size ?? 0) > 0, null, { timeout: 60000 });

  // ---- the garments: the Bespoke ones (the Outfit list's), each with what it is worn with
  const garments = await page.evaluate(() => {
    const lib = [...window.__human.editor.wardrobe.lib.values()].filter((g) => g.id.startsWith('bespoke/') && g.listed !== false && !g.placed);
    return lib.map((g) => ({ id: g.id, category: g.category, layer: g.layer, bands: g.ageBands.join(' ') }));
  });
  if (list) {
    const by = {};
    for (const g of garments) (by[`${g.category} | ${g.layer} | ${g.bands}`] ??= []).push(g.id.replace('bespoke/', ''));
    for (const [k, v] of Object.entries(by)) console.log(`${k}: ${v.length}\n  ${v.slice(0, 6).join(', ')}${v.length > 6 ? ', …' : ''}`);
    console.log(`${garments.length} Bespoke garments`);
  } else {
    mkdirSync(out, { recursive: true });
    await page.evaluate(() => {
      // (the cloth worker's messages kept: the setup's, and each pose's)
      const W = window.__human.editor.wardrobe;
      window.__cap = { setup: null, pose: null };
      const hook = () => {
        for (const x of W.live.workers) {
          if (x.w.__hooked) continue;
          x.w.__hooked = true;
          const pm = x.w.postMessage.bind(x.w);
          x.w.postMessage = (m, t) => { if (m.type === 'setup') window.__cap.setup = m; if (m.type === 'pose') window.__cap.pose = m; return pm(m, t); };
        }
      };
      window.__hook = hook;
      // (the outfit asked for is the one fitted: each fitted garment, one made on the wearer by its library id
      // (driver.ts wornAs), is one of the items, all of them there. The one before stays fitted while a garment is made
      // on the wearer, and was taken for it: the maxi's capture had the knee dress)
      window.__fittedIs = (items) => {
        const ids = (W.fittedNow ?? []).map((f) => { const id = f.manifest?.id ?? ''; return W.wornAs?.get(id) ?? id; });
        return ids.length === items.length && items.every(([id]) => ids.includes(id));
      };
      // (typed arrays as base64, for the files)
      window.__pack = (v) => {
        if (ArrayBuffer.isView(v)) {
          const u8 = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
          let s = '';
          for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
          return { __ta: v.constructor.name, b64: btoa(s) };
        }
        if (Array.isArray(v)) return v.map(window.__pack);
        if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, window.__pack(x)]));
        return v;
      };
    });
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const POSES = ['rest', 'arms', 'stride'];
    const poseIt = (name) => page.evaluate(async (name) => {
      const h = window.__human, P = h.usePose;
      const s = P.getState(), v = { ...(s.pose.v || {}) };
      delete v.armOutL; delete v.armOutR;
      if (name === 'stride') {
        h.useHuman.setState({ mode: 'anim' });
        await new Promise((r) => setTimeout(r, 1500));
        P.setState({ pose: { ...s.pose, v }, clip: 'walk', playing: false, t: 0.43 });
      } else {
        if (h.useHuman.getState().mode !== 'wardrobe') h.useHuman.setState({ mode: 'wardrobe' });
        await new Promise((r) => setTimeout(r, 800));
        P.setState({ pose: { ...s.pose, v: name === 'arms' ? { ...v, armOutL: 20, armOutR: 20 } : v } });
      }
      h.editor.poser.refresh();
      await new Promise((r) => setTimeout(r, 1500));
      return h.editor.stage.posed;
    }, name);
    // (what each is worn with: a top over trousers, a bottom under a tee, a dress alone)
    const TROUSERS = 'bespoke/adult/police-trousers-field', TEE = 'bespoke/adult/unisex-tee-crew';
    const outfitOf = (g) => {
      const c = g.category;
      if (c.startsWith('top')) return g.layer === 'inner' || g.layer === 'base' ? [[g.id, g.layer], [TROUSERS, 'inner']] : [[TEE, 'inner'], [g.id, g.layer], [TROUSERS, 'inner']];
      if (c.startsWith('bottom')) return [[TEE, 'inner'], [g.id, g.layer]];
      return [[g.id, g.layer]];
    };
    const bands = argv.find((a) => a.startsWith('--bands='))?.slice(8).split(',') ?? ['adult'];
    const todo = garments.filter((g) => bands.some((b) => g.bands.split(' ').includes(b)) && (!only || only.some((o) => g.id.includes(o))));
    if (argv.includes('--walk')) {
      // ---- the walk clip, frame by frame at 30 a second (`--frames`), each garment worn through it: <n>.walk.json its
      // skinned garments a frame, walk-body.json the body a frame (the same for every garment)
      const N = +(argv.find((a) => a.startsWith('--frames='))?.slice(9) ?? 75);
      let walkBody = null;
      for (let k = 0; k < todo.length; k++) {
        const g = todo[k], items = outfitOf(g);
        const r = await page.evaluate(async ({ items, N }) => {
          const h = window.__human, W = h.editor.wardrobe, P = h.usePose;
          const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
          h.useHuman.setState({ mode: 'wardrobe' });
          const dna = h.useHuman.getState().dna;
          await h.editor.commit('capture', { ...dna, wardrobe: items.map(([id, slot]) => ({ id, slot })) });
          const t0 = performance.now();
          while (performance.now() - t0 < 30000) {
            const worn = W.worn.items.map((i) => i.garment);
            if (items.every(([id]) => worn.includes(id)) && W.live.ready && window.__fittedIs(items)) break;
            await sleep(100);
          }
          if (!window.__fittedIs(items)) return { error: `not fitted in 30 s (${(W.fittedNow ?? []).map((f) => f.manifest?.id).join(', ')})` };
          window.__hook();
          window.__cap = { setup: null, pose: null };
          h.useHuman.setState({ mode: 'anim' });
          await sleep(1500);
          P.setState({ clip: 'walk', playing: false, t: 0 });
          await sleep(1500);
          W.startLive();
          const t1 = performance.now();
          while (performance.now() - t1 < 10000 && !(window.__cap.setup && window.__cap.pose)) await sleep(50);
          if (!window.__cap.setup) return { error: 'no setup' };
          const setup = window.__cap.setup, frames = [{ body: window.__cap.pose.body, guides: window.__cap.pose.guides }];
          for (let f = 1; f < N; f++) {
            const was = window.__cap.pose;
            P.setState({ t: f / 30 });
            const t2 = performance.now();
            while (window.__cap.pose === was && performance.now() - t2 < 5000) await sleep(20);
            if (window.__cap.pose === was) return { error: `frame ${f} never came` };
            frames.push({ body: window.__cap.pose.body, guides: window.__cap.pose.guides });
          }
          h.useHuman.setState({ mode: 'wardrobe' });
          const order = W.fittedNow.map((f) => f.manifest?.id ?? '');
          return window.__pack({ order, specs: setup.specs, setupBody: setup.body, frames });
        }, { items, N });
        if (r.error) { console.log(`  ${g.id}: ${r.error}`); continue; }
        walkBody ??= { setup: r.setupBody, frames: r.frames.map((f) => f.body) };
        writeFileSync(join(out, `${k}.walk.json`), JSON.stringify({ id: g.id, category: g.category, outfit: items.map(([id]) => id), order: r.order, specs: r.specs, guides: r.frames.map((f) => f.guides) }));
        console.log(`  ${g.id}: ${r.frames.length} frames`);
      }
      if (walkBody) writeFileSync(join(out, 'walk-body.json'), JSON.stringify(walkBody));
    } else {
    const files = todo.map(() => ({ guides: {} }));
    const bodies = { setup: null, poses: {} };
    for (const pose of POSES) {
      const posed = await poseIt(pose);
      console.log(`pose ${pose}: ${posed ? 'posed' : 'at rest'}`);
      for (let k = 0; k < todo.length; k++) {
        const g = todo[k], items = outfitOf(g);
        const r = await page.evaluate(async ({ items, pose }) => {
          const h = window.__human, W = h.editor.wardrobe;
          const dna = h.useHuman.getState().dna;
          const key = JSON.stringify(items);
          if (window.__worn !== key) {
            await h.editor.commit('capture', { ...dna, wardrobe: items.map(([id, slot]) => ({ id, slot })) });
            window.__worn = key;
          }
          const t0 = performance.now();
          while (performance.now() - t0 < 30000) {
            const worn = W.worn.items.map((i) => i.garment);
            if (items.every(([id]) => worn.includes(id)) && W.live.ready && window.__fittedIs(items)) break;
            await new Promise((r) => setTimeout(r, 100));
          }
          if (!window.__fittedIs(items)) return { error: `not fitted in 30 s (${(W.fittedNow ?? []).map((f) => f.manifest?.id).join(', ')})` };
          window.__hook();
          window.__cap = { setup: null, pose: null };
          W.startLive();
          const t1 = performance.now();
          while (performance.now() - t1 < 10000 && !(window.__cap.setup && (pose === 'rest' || window.__cap.pose))) await new Promise((r) => setTimeout(r, 50));
          const c = window.__cap;
          if (!c.setup) return { error: `no setup (${W.worn.items.map((i) => i.garment).join(', ')})` };
          const order = W.fittedNow.map((f) => f.manifest?.id ?? '');
          return window.__pack({ order, specs: c.setup.specs, body: c.setup.body, pose: c.pose && pose !== 'rest' ? { body: c.pose.body, guides: c.pose.guides } : null });
        }, { items, pose });
        if (r.error) { console.log(`  ${g.id}: ${r.error}`); files[k].error = r.error; continue; }
        if (!bodies.setup) bodies.setup = r.body;
        if (r.pose && !bodies.poses[pose]) bodies.poses[pose] = r.pose.body;
        files[k].id = g.id; files[k].category = g.category; files[k].outfit = items.map(([id]) => id); files[k].order = r.order;
        files[k].specs ??= r.specs;
        files[k].guides[pose] = r.pose ? r.pose.guides : null;
        process.stdout.write(`\r  ${pose} ${k + 1}/${todo.length}   `);
      }
      process.stdout.write('\n');
    }
    writeFileSync(join(out, 'body.json'), JSON.stringify(bodies));
    files.forEach((f, k) => { if (!f.error) writeFileSync(join(out, `${k}.json`), JSON.stringify(f)); });
    console.log(`${files.filter((f) => !f.error).length} garments captured to ${out}${errors.length ? `\npage errors:\n${errors.slice(0, 5).join('\n')}` : ''}`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
