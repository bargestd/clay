// Which object draws a broken pixel (NaN or Inf) at a view in the city: the bloom smears one over the whole frame at night,
// as a black frame, or one with a colour gone (22 Dec 2026: a bar all in red: only green and blue were broken).
//   node tools/look/nanfind.mjs '<name>@x,y,agl|zABS,heading,pitch[;...]' [--night] [--q=high] [--set=<qset>] [--frames=6] [--base=http://127.0.0.1:5391]
// Per view: the broken texels of each pass by channel and where the first is, then (hiding one object at a time) whose they are.
import { launchGpuBrowser } from '../lib.mjs';

const [what, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const views = what.split(';').map((s) => { const [n, p] = s.split('@'); return [n, p.split(',').map((n) => (n[0] === 'z' ? n : Number(n)))]; });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1${'night' in opt ? '&night=1' : ''}&q=${opt.q ?? 'high'}&qset=${['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',')}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.trade?.total > 2, null, { timeout: 120000 });
  for (const [name, v] of views) {
    await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, typeof agl === 'string' ? Number(agl.slice(1)) - window.__accra.groundAt(x, y) : agl, hd, p), v);
    await page.evaluate(() => window.__accra.idle(60000));
    const res = await page.evaluate(async (frames) => {
      const L = window.__accra.lighting;
      if (!L) return { error: 'no post chain on this preset' };
      const comp = L.post.composer, r = comp.getRenderer(), scene = L.o.scene;
      const scan = (t) => {
        const w = t.width, h = t.height, buf = new Uint16Array(w * h * 4), n = [0, 0, 0, 0];
        r.readRenderTargetPixels(t, 0, 0, w, h, buf);
        let at = null;
        for (let i = 0; i < buf.length; i++) if ((buf[i] & 0x7c00) === 0x7c00) { n[i & 3]++; at ??= [(i >> 2) % w, h - 1 - Math.floor((i >> 2) / w), w, h]; }
        return { n, at };
      };
      window.__nan ??= { cur: null, hooked: false };
      const N = window.__nan;
      if (!N.hooked) {
        N.hooked = true;
        for (const p of comp.passes) {
          const orig = p.render.bind(p);
          p.render = (renderer, input, output, dt, st) => {
            orig(renderer, input, output, dt, st);
            if (!N.cur || !p.enabled || p.renderToScreen || (N.cur.only && p !== comp.passes[0])) return;
            N.cur.passes.push({ name: p.name, ...scan(p.needsSwap ? output : input) });
          };
        }
      }
      const next = () => new Promise((res) => requestAnimationFrame(() => setTimeout(res, 0)));
      const out = { frames: [], found: [] };
      for (let f = 0; f < frames; f++) { N.cur = { passes: [] }; await next(); out.frames.push(N.cur.passes); }
      const sum = (n) => n[0] + n[1] + n[2] + n[3];
      const one = async () => { N.cur = { passes: [], only: true }; await next(); await next(); const p = N.cur.passes.at(-1); return p ? sum(p.n) : -1; };
      out.base = await one();
      if (out.base > 0) {
        const go = async (list, d) => {
          for (const ob of list) {
            if (!ob.visible) continue;
            ob.visible = false;
            const n = await one();
            ob.visible = true;
            if (n < out.base * 0.7) { out.found.push(`${'  '.repeat(d)}${ob.type} '${ob.name}' ${out.base} -> ${n}${ob.material ? ` (${ob.material.type} ${ob.material.name || ''} ${ob.isInstancedMesh ? ob.count + ' instances' : ''})` : ''}`); if (d < 5) await go([...ob.children], d + 1); }
          }
        };
        await go([...scene.children], 0);
      }
      N.cur = null;
      return out;
    }, Number(opt.frames ?? 6));
    if (res.error) { console.log(name, res.error); break; }
    const bad = res.frames.filter((ps) => ps.some((p) => p.n.some(Boolean)));
    console.log(`${name}: ${bad.length} of ${res.frames.length} frames broken`);
    for (const ps of bad.slice(0, 2)) console.log('  ' + ps.filter((p) => p.n.some(Boolean)).map((p) => `${p.name} r${p.n[0]} g${p.n[1]} b${p.n[2]} a${p.n[3]} at ${p.at}`).join(' | '));
    for (const l of res.found) console.log('  hiding it clears them: ' + l);
  }
} finally {
  await browser.close();
}
