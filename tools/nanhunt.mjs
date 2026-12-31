// Where a black frame comes from: a NaN or Inf in the post chain's buffers, which bloom spreads over the whole frame at
// night. Against a running dev server: loads the game at a pose, then reads back each post pass's output (half float)
// for a number of frames and counts the non-finite texels per pass; with --bisect, hides the scene's objects one at a
// time (then the children of any whose hiding clears them) and names the one that writes them. A debugging tool: it
// reads back from the GPU every frame it scans, so its frame times mean nothing.
//   node tools/nanhunt.mjs --base=http://127.0.0.1:5173/ --posefile=tools/npc/poses.json --pose=kerb --heading=200
//   options: --mall --frames=20 --q=high --night=0 --extra=qset=bloom:0 (more URL parameters) --bisect --shot=out.png
import { readFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from './lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://localhost:5173/';
const all = JSON.parse(await readFile(args.posefile ?? 'tools/npc/poses.json', 'utf8'));
const pose = { ...all.find((p) => p.id === args.pose) };
if (!pose.id) { console.error('no pose: --pose=<id> from the pose file'); process.exit(1); }
if (args.heading) pose.heading = Number(args.heading);
const frames = Number(args.frames ?? 20);

const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  page.on('pageerror', (e) => console.log('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}&night=${args.night ?? 1}${args.extra ? `&${args.extra}` : ''}`);
  await waitForApp(page);
  await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [pose.x, pose.y, pose.agl, pose.heading, pose.pitch]);
  if (pose.fov) await page.evaluate((f) => { const c = window.__accra.lighting.o.camera; c.fov = f; c.updateProjectionMatrix(); }, pose.fov);
  await page.evaluate(() => window.__accra.idle(90000));
  // (--mall: its inside in first, src/mall/city.ts)
  if (args.mall) await page.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 });
  await page.waitForTimeout(1500);
  const res = await page.evaluate(async ([frames, bisect]) => {
    const L = window.__accra.lighting;
    if (!L) return { error: 'no lighting on this preset (the post chain is High and Ultra)' };
    const comp = L.post.composer, r = comp.getRenderer(), scene = L.o.scene;
    /** non-finite texels in a half-float target (exponent all ones), and the first one's place (from the top left) */
    const scan = (tgt) => {
      const w = tgt.width, h = tgt.height, buf = new Uint16Array(w * h * 4);
      r.readRenderTargetPixels(tgt, 0, 0, w, h, buf);
      let n = 0, at = null;
      for (let i = 0; i < buf.length; i += 4) {
        if ((buf[i] & 0x7c00) !== 0x7c00 && (buf[i + 1] & 0x7c00) !== 0x7c00 && (buf[i + 2] & 0x7c00) !== 0x7c00 && (buf[i + 3] & 0x7c00) !== 0x7c00) continue;
        n++;
        at ??= [(i >> 2) % w, h - 1 - Math.floor((i >> 2) / w)];
      }
      return { n, at };
    };
    let cur = null;
    for (const p of comp.passes) {
      const orig = p.render.bind(p);
      p.render = (renderer, input, output, dt, st) => {
        orig(renderer, input, output, dt, st);
        if (!cur || !p.enabled || p.renderToScreen) return;
        if (cur.only && p !== comp.passes[0]) return;
        cur.passes.push({ name: p.name, ...scan(p.needsSwap ? output : input) });
      };
    }
    const next = () => new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
    const out = { frames: [], bisect: [] };
    for (let f = 0; f < frames; f++) { cur = { passes: [] }; await next(); out.frames.push(cur.passes); }
    if (bisect) {
      // the scene pass alone: hide each object, one frame each; descend into those whose hiding clears every texel
      const sceneN = async () => { cur = { passes: [], only: true }; await next(); await next(); return cur.passes[0]?.n ?? -1; };
      out.base = await sceneN();
      let level = [...scene.children];
      for (let d = 0; d < 6 && level.length && out.base > 0; d++) {
        const deeper = [];
        for (const ob of level) {
          if (!ob.visible) continue;
          ob.visible = false;
          const n = await sceneN();
          ob.visible = true;
          if (n === 0) { out.bisect.push(`${'  '.repeat(d)}${ob.type} '${ob.name}'`); deeper.push(...ob.children); }
        }
        level = deeper;
      }
    }
    cur = null;
    return out;
  }, [frames, !!args.bisect]);
  if (res.error) { console.log(res.error); process.exit(1); }
  let bad = 0;
  res.frames.forEach((passes, f) => {
    const any = passes.some((p) => p.n);
    if (any) bad++;
    if (any || args.verbose) console.log(`frame ${f}: ` + passes.map((p) => `${p.name} ${p.n}`).join(', ') + (any ? `  (first at ${passes.find((p) => p.at).at})` : ''));
  });
  console.log(`frames with non-finite texels: ${bad} / ${res.frames.length}`);
  if (args.bisect) {
    console.log(`scene pass alone: ${res.base} non-finite texels; hiding these clears them:`);
    for (const l of res.bisect) console.log('  ' + l);
  }
  if (args.shot) await page.screenshot({ path: args.shot });
} finally {
  await browser.close();
}
