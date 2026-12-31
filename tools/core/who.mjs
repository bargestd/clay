// Which object draws a patch of a picture: each is hidden in turn and the patch read again. For a difference same.mjs found.
//   node tools/core/who.mjs --url=http://127.0.0.1:5272/ --q=high --at=street --turn=1 --turns=4 --box=x,y,w,h (of the 960 x 540 picture, from its top left)
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, at = arg('at', 'street');
const b = await launchGpuBrowser();
try {
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${arg('q', 'high')}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  const go = () => p.evaluate((c) => window.__accra.look(...c), CITY[at]); await go(); await p.evaluate(() => window.__accra.idle(40000)); await go(); await p.waitForTimeout(1500);
  const r = await p.evaluate(async ([t, turns, box]) => {
    const V = window.__accra, L = V.lighting, R = L.o.renderer, S = L.o.scene, cam = L.o.camera, gl = R.getContext(), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    const keep = cam.quaternion.clone(), at = cam.position.clone(); keep.premultiply(cam.quaternion.clone().setFromAxisAngle(cam.up.clone().set(0, 1, 0), (t * 2 * Math.PI) / turns));
    for (let i = 0; i < 40; i++) { cam.quaternion.copy(keep); cam.position.copy(at); await frame(); } cam.quaternion.copy(keep); cam.position.copy(at); cam.updateMatrixWorld();
    const T = 5e6; performance.now = () => T; const [x, y, w, h] = box, H = gl.drawingBufferHeight, k = H / 540;
    const read = () => { L.render(0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const u = new Uint8Array(w * k * h * k * 4); gl.readPixels(x * k, H - (y + h) * k, w * k, h * k, gl.RGBA, gl.UNSIGNED_BYTE, u); return u; };
    const seen = new Set(), was = R.renderBufferDirect; R.renderBufferDirect = function (c, sc, g, m, o, gr) { if (sc === S) seen.add(o); return was.call(this, c, sc, g, m, o, gr); }; read(); read(); R.renderBufferDirect = was;
    const base = read(), out = [];
    for (const o of seen) { const v = o.visible; o.visible = false; const u = read(); o.visible = v; let n = 0; for (let i = 0; i < u.length; i += 4) if (Math.abs(u[i] - base[i]) + Math.abs(u[i + 1] - base[i + 1]) + Math.abs(u[i + 2] - base[i + 2]) > 12) n++; if (n > 8) out.push([n, `${o.parent?.name ?? ''}/${o.name}`, o.count ?? '', o.geometry.getAttribute('position')?.count, o.material?.name || o.material?.type]); }
    return { looked: seen.size, out: out.sort((a, b) => b[0] - a[0]).slice(0, 12) };
  }, [+arg('turn', 0), +arg('turns', 4), arg('box', '700,150,60,40').split(',').map(Number)]);
  console.log(r.looked, 'objects'); for (const o of r.out) console.log(...o);
} finally { await b.close(); }
