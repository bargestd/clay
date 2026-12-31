// The same places drawn by two servers (the code as it was, the code as it is) held against each other: what a system draws must not change when it is moved onto a part of the core. What
// moves by itself is hidden (sky, plants, water, the street's life), the clock stands still, and each page is held against itself first.
//   node tools/core/same.mjs --was=http://127.0.0.1:5272/ [--is=http://127.0.0.1:5271/] [--q=high] [--at=street,nima] [--turns=6] [--up=0] [--extra=night=1] [--shots=DIR] [--draw=REGEXP of names to draw alone]
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY, TURNER } from '../perf/waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), dir = arg('shots', ''), turns = +arg('turns', 6), up = +arg('up', 0);
if (dir) mkdirSync(dir, { recursive: true });
const b = await launchGpuBrowser(); let bad = 0, n = 0;
try {
  const pages = await Promise.all([arg('was', 'http://127.0.0.1:5272/'), arg('is', 'http://127.0.0.1:5271/')].map(async (url) => {
    const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort()));
    p.on('pageerror', (e) => { bad++; console.log(url, 'page error', e.message.slice(0, 300)); });
    await p.goto(`${url}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0${arg('qset', '') ? ',' + arg('qset', '') : ''}${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p); await p.evaluate(TURNER); return p;
  }));
  for (const at of arg('at', 'street,nima').split(',')) {
    await Promise.all(pages.map(async (p) => { const go = () => p.evaluate(([at, c, up]) => { const V = window.__accra; if (!c) { if (!V.goto(at, 'low')) throw new Error(`no such place: ${at}`); return; } const l = [...c]; l[2] += up; V.look(...l); }, [at, CITY[at] ?? null, up]); await go(); await p.evaluate(() => { window.turning = null; }); if (await p.evaluate(() => window.__accra.idle(40000)) === false) throw new Error(`${at}: still loading after 40 s`); await go(); await p.waitForTimeout(1500); }));
    for (let t = 0; t < turns; t++) {
      const got = []; for (const p of pages) got.push(await p.evaluate(async ([t, turns, only]) => {
        const V = window.__accra, L = V.lighting, h = L ? null : V.mall().h, R = L?.o.renderer ?? h.renderer, S = L?.o.scene ?? h.scene;
        // (Low and Medium have no lighting chain to ask for its camera: the one the scene is drawn with)
        let cam = L?.o.camera; if (!cam) { const was = R.renderBufferDirect; R.renderBufferDirect = function (c, sc, ...a) { if (!cam && sc === S && c.isPerspectiveCamera) cam = c; return was.call(this, c, sc, ...a); }; for (let i = 0; i < 60 && !cam; i++) await new Promise((r) => requestAnimationFrame(() => r())); R.renderBufferDirect = was; }
        const gl = R.getContext(), frame = () => new Promise((r) => requestAnimationFrame(() => r()));
        (window.turning ??= window.turner(cam))((t * 360) / turns); await frame(); await frame(); const keep = cam.quaternion.clone(), at = cam.position.clone();
        for (let i = 0; i < 40; i++) { cam.quaternion.copy(keep); cam.position.copy(at); await frame(); } cam.quaternion.copy(keep); cam.position.copy(at); cam.updateMatrixWorld();
        const T = 5e6, hid = [], moving = /^(sky|veg|leaves|fallen|grass|water|sea|ocean|river|cloud|fountain|life|npc|people|birds|dogs|flags|smoke|flies)/i, keepOnly = only ? new RegExp(only) : null;
        S.traverse((o) => { if (!o.visible || o === S) return; if (moving.test(o.name) || (keepOnly && (o.isMesh || o.isLine || o.isPoints) && !keepOnly.test(o.name) && !keepOnly.test(o.parent?.name ?? ''))) { o.visible = false; hid.push(o); } });
        performance.now = () => T; const sky = L?.vsky, sun = L?.shadow, own = sun?.stagger; if (sun) { sun.stagger = false; } if (sky) { sky.render = () => {}; sky.update = () => {}; }
        const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, shot = () => { if (L) L.render(0); else R.render(S, cam); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const u = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, u); return u; };
        shot(); shot(); shot(); const a = shot(), c = shot(); delete performance.now; if (sun) sun.stagger = own; if (sky) { delete sky.render; delete sky.update; } for (const o of hid) o.visible = true;
        const by = {}; { const was = R.renderBufferDirect; R.renderBufferDirect = function (c, sc, g, m, o, gr) { const k = `${o.parent?.name ? o.parent.name + '/' : ''}${o.name}`.replace(/_-?\d.*/, ''); by[k] = (by[k] ?? 0) + 1; return was.call(this, c, sc, g, m, o, gr); }; for (const o of hid) o.visible = false; shot(); for (const o of hid) o.visible = true; R.renderBufferDirect = was; }
        const pack = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }; const I = R.info.render; return { W, H, a: pack(a), c: pack(c), by, draws: I.calls, tris: I.triangles };
      }, [t, turns, arg('draw', '')]));
      const [A, B] = got, un = (s) => Buffer.from(s, 'base64'), a = un(A.a), a2 = un(A.c), c = un(B.a), c2 = un(B.c), far = (x, y, i) => Math.max(Math.abs(x[i] - y[i]), Math.abs(x[i + 1] - y[i + 1]), Math.abs(x[i + 2] - y[i + 2]));
      let off = 0, noise = 0; const mark = Buffer.alloc(a.length); for (let i = 0; i < a.length; i += 4) { const still = far(a, a2, i) <= 3 && far(c, c2, i) <= 3; if (!still) noise++; else if (far(a, c, i) > 10) { off++; mark[i] = 255; } }
      n++; if (off > 20) bad++; console.log(`${off > 20 ? 'FAIL' : 'ok'} ${q} ${at} ${t}: ${off} pixels differ (${noise} move by themselves); draws ${A.draws} -> ${B.draws}, triangles ${A.tris} -> ${B.tris}`);
      const dif = [...new Set([...Object.keys(A.by), ...Object.keys(B.by)])].map((k) => [k, A.by[k] ?? 0, B.by[k] ?? 0]).filter((x) => x[1] !== x[2]); if (dif.length) console.log('   draws by name', dif.map((x) => `${x[0]} ${x[1]}->${x[2]}`).join(', ').slice(0, 600));
      if (dir) { const ppm = (u, name) => { const o = Buffer.alloc(A.W * A.H * 3); for (let y = 0; y < A.H; y++) for (let x = 0; x < A.W; x++) { const i = ((A.H - 1 - y) * A.W + x) * 4, j = (y * A.W + x) * 3; o[j] = u[i]; o[j + 1] = u[i + 1]; o[j + 2] = u[i + 2]; } writeFileSync(`${dir}/${at}-${t}-${name}.ppm`, Buffer.concat([Buffer.from(`P6 ${A.W} ${A.H} 255\n`), o])); }; ppm(a, 'was'); ppm(c, 'is'); if (off > 20) ppm(mark, 'off'); }
    }
  }
} finally { await b.close(); }
console.log(bad ? `FAIL: ${bad}` : `ok: ${n} views the same`); process.exit(bad ? 1 : 0);
