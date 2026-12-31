// What the game draws for nothing, anywhere in the city: for each place, of the main view's draws those no pixel of which came through the depth test, and of the sun's shadow draws
// those whose shadow can fall on no pixel in the picture: each pixel is laid into the shadow maps where it would look itself up, and a caster whose box, seen from the sun, touches no
// part anything looks at could have been left out (never the other way round: a box is wider than its thing). Counts, not times.
//   node tools/perf/waste.mjs [--q=high] [--at=street,nima] [--size=1920x1080] [--top=12] [--qset=k:v,..] [--extra=night=1] [--json=FILE] [--check] [--time]     --time: what a frame gets shorter by with them left out (their draws stopped; run it alone)
//     --space: the parts looked at are taken from all the air between the eye and what it sees, not from the surfaces alone: what a test that knows only how far one sees can tell
//     --check: the picture without them held against the picture with them
import { writeFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), top = +arg('top', 12);
/** east, north, height over the ground, heading, tilt; or a bookmark's name */
export const CITY = new Proxy({ street: [1089.5, -4326.9, 1.7, 77, -3], makola: [1452, -7145, 1.7, 0, -2], low: [1452, -7145, 150, 0, -18], air: [2500, -2000, 600, 25, -25], mall: [5172.9, 1437.8, 1.7, 152, 4] }, { get: (o, k) => o[k] ?? (/^-?[\d.]+(:-?[\d.]+){4}$/.test(String(k)) ? String(k).split(':').map(Number) : undefined) });      // (or any place: east:north:metres up:heading:pitch)
/** Laid in a page: turns the game's own camera `deg` to the right of where it looked, at the same place. (Only the drawing camera turned, the game put it back and every system chose what it draws for the way it had looked: 30 Dec 2026) */
export const TURNER = `window.turner = (cam) => { const V = window.__accra, d = cam.getWorldDirection(cam.position.clone()), x = cam.position.x, y = -cam.position.z, up = cam.position.y - V.groundAt(x, y), hd = Math.atan2(d.x, -d.z) * 180 / Math.PI, pitch = Math.asin(d.y) * 180 / Math.PI;
  return (deg) => V.look(x, y, up, hd + deg, pitch); };`;
if (process.argv[1]?.endsWith('waste.mjs')) {
  const b = await launchGpuBrowser({ uncapped: process.argv.includes('--time') }), all = {};
  try {
    const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 300)));
    p.on('console', (m) => { if (m.type() === 'error' && /shader|program|GL_/i.test(m.text())) console.log(m.text().slice(0, 900)); });
    await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p);
    for (const at of arg('at', 'street,nima,makola,mall,low,air').split(',')) {
      const look = () => p.evaluate(([at, c]) => { const V = window.__accra; if (c) V.look(...c); else if (!V.goto(at, 'low')) throw new Error(`no such place: ${at}`); }, [at, CITY[at] ?? null]);
      await look(); await p.evaluate(() => window.__accra.idle(25000)); await look(); await p.waitForTimeout(1200);
      if (process.argv.includes('--time')) await p.evaluate(() => { globalThis.__time = 1; });
      if (process.argv.includes('--space')) await p.evaluate(() => { globalThis.__space = 1; });
      if (process.argv.includes('--check')) await p.evaluate(() => { globalThis.__check = 1; });
      const got = await p.evaluate(async () => {
        const V = window.__accra, T = await import('/node_modules/.vite/deps/three.js').catch(() => null) ?? window.THREE, L = V.lighting ?? { o: { renderer: V.mall().h.renderer, scene: V.mall().h.scene, camera: V.mall().h.camera } }, R = L.o.renderer, S = L.o.scene, gl = R.getContext(), was = R.renderBufferDirect, frame = () => new Promise((r) => requestAnimationFrame(r));
        let cam = L.o.camera; if (!cam) { R.renderBufferDirect = function (camera, scene, ...a) { if (!cam && scene === S && camera.isPerspectiveCamera) cam = camera; return was.call(this, camera, scene, ...a); }; await frame(); await frame(); R.renderBufferDirect = was; }
        const name = (o) => { let s = ''; for (let x = o; x && x !== S; x = x.parent) s = `${x.name || x.type}${s ? '/' + s : ''}`; return s || o.type; }, sh = L.shadow, stag = sh?.stagger, sunIs = L.sun?.intensity ?? null, rows = [], casts = [];
        if (sh) sh.stagger = false;
        let on = false;
        R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
          if (!on) return was.call(this, camera, scene, geometry, material, object, group);
          const ci = sh ? sh._cameras.indexOf(camera) : -1, n0 = R.info.render.triangles, c0 = R.info.render.calls;
          if ((ci < 0 && camera !== cam) || object.name === 'seaSeen') return was.call(this, camera, scene, geometry, material, object, group);
          const Q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED, Q); was.call(this, camera, scene, geometry, material, object, group); gl.endQuery(gl.ANY_SAMPLES_PASSED);
          const r = { Q, name: name(object), pass: ci < 0 ? 'main' : 'shadow', c: ci, tris: R.info.render.triangles - n0, calls: R.info.render.calls - c0, oid: object.id };
          rows.push(r); if (ci >= 0) casts.push({ r, args: [camera, scene, geometry, material, object, group] });
        };
        await frame(); await frame(); on = true;
        if (!L.render) { await frame(); on = false; } else await new Promise((done) => { const render = L.render; L.render = function (dt) { render.call(this, dt); L.render = render; on = false; done(); }; });
        // --- the picture's pixels into the shadow maps
        let why = '';
        if (sh && casts.length) try {
          const D = L.post.composer.inputBuffer.depthTexture ?? L.post.composer.depthTexture, smap = sh.map, W = smap.width, H = smap.height, rev = R.capabilities.reversedDepthBuffer === true, step = globalThis.__space ? 8 : 2, along = globalThis.__space ? 48 : 1, size = new T.Vector2(); R.getDrawingBufferSize(size);
          const nx = Math.ceil(size.x / step), ny = Math.ceil(size.y / step), C = sh.cascades, back = R.getRenderTarget();
          const mask = new T.WebGLRenderTarget(W, H, { format: T.RedFormat, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
          const inv = cam.projectionMatrixInverse.clone(), pts = new T.BufferGeometry(); pts.setAttribute('position', new T.BufferAttribute(new Float32Array(nx * ny * along * 3), 3));
          const mm = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { d: { value: D }, inv: { value: inv }, cw: { value: cam.matrixWorld.clone() }, M: { value: sh._matrices.map((m) => m.clone()) }, K: { value: sh._cascadeData.map((v) => v.clone()) } },
            vertexShader: `uniform highp sampler2D d; uniform mat4 inv, cw; uniform mat4 M[${C}]; uniform vec4 K[${C}]; flat out int ok;
              void main() { int id = gl_VertexID % ${nx * ny}, k = gl_VertexID / ${nx * ny}; ivec2 p = ivec2(id % ${nx}, id / ${nx}) * ${step}; ivec2 s = textureSize(d, 0); float z = texelFetch(d, min(p, s - 1), 0).r; gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = ${along > 1 ? '24.0' : '7.0'};
                ${along > 1 ? '// (sky: as far as the shadows go)\n if (z == 1.0) z = 0.99999;' : `if (z == ${rev ? '0.0' : '1.0'}) return;`} vec4 v = inv * vec4((vec2(p) + 0.5) / vec2(s) * 2.0 - 1.0, ${rev ? 'z' : 'z * 2.0 - 1.0'}, 1.0); v /= v.w; ${along > 1 ? `v.xyz *= min(1.0, K[${C - 1}].y / -v.z); v.xyz *= pow(float(k + 1) / ${along}.0, 2.0);` : ''} vec4 w = cw * v; float e = -v.z;
                for (int i = 0; i < ${C}; i++) if (e < K[i].y || i == ${C} - 1) { if (e > K[i].y) return; vec4 c = M[i] * w; c /= c.w; if (all(greaterThan(c.xy, vec2(0.0))) && all(lessThan(c.xy, vec2(1.0)))) gl_Position = vec4(c.xy * 2.0 - 1.0, 0.0, 1.0); return; } }`,
            fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }' });
          const cloud = new T.Points(pts, mm); cloud.frustumCulled = false; const sc = new T.Scene(); sc.add(cloud); const dull = new T.Camera(), auto = R.autoClear, sa = R.shadowMap.autoUpdate, sn = R.shadowMap.needsUpdate; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = false; R.autoClear = false;
          R.setRenderTarget(mask); R.setClearColor(0, 0); R.clear(); R.render(sc, dull);
          const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i]) n++;
          // each map in tiles of 32: marked where a pixel looks (sums, so a rectangle is asked in one go); a caster counts where its box, seen from the sun, touches a marked tile
          const G = 32, gw = W / G, gh = H / G, sum = new Uint32Array((gw + 1) * (gh + 1)), hit = new Uint8Array(gw * gh);
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4]) hit[((y / G) | 0) * gw + ((x / G) | 0)] = 1;
          for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) sum[(y + 1) * (gw + 1) + x + 1] = hit[y * gw + x] + sum[y * (gw + 1) + x + 1] + sum[(y + 1) * (gw + 1) + x] - sum[y * (gw + 1) + x];
          const box = new T.Box3(), v3 = new T.Vector3(), m4 = new T.Matrix4();
          for (const c of casts) { const [cam2, , , , o] = c.args, g = o.geometry; let B = null;
            if (o.isInstancedMesh || o.isBatchedMesh) { if (!o.boundingBox) o.computeBoundingBox(); B = o.boundingBox; } else { if (!g.boundingBox) g.computeBoundingBox(); B = g.boundingBox; }
            if (!B || B.isEmpty() || !Number.isFinite(B.min.x + B.max.x)) { c.r.touch = true; continue; }
            m4.copy(sh._matrices[c.r.c]).multiply(o.matrixWorld); let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i < 8; i++) { v3.set(i & 1 ? B.max.x : B.min.x, i & 2 ? B.max.y : B.min.y, i & 4 ? B.max.z : B.min.z).applyMatrix4(m4); x0 = Math.min(x0, v3.x); x1 = Math.max(x1, v3.x); y0 = Math.min(y0, v3.y); y1 = Math.max(y1, v3.y); }
            const V4 = sh._viewports[c.r.c], tx = (V4.x * sh.mapSize.x) / W, ty = (V4.y * sh.mapSize.y) / H, tw = (V4.z * sh.mapSize.x) / W, th = (V4.w * sh.mapSize.y) / H; x0 = Math.max(x0, tx); y0 = Math.max(y0, ty); x1 = Math.min(x1, tx + tw); y1 = Math.min(y1, ty + th);
            if (x1 <= x0 || y1 <= y0) { c.r.touch = false; continue; }
            const a = Math.floor(x0 * gw), b = Math.min(gw, Math.ceil(x1 * gw)), d = Math.floor(y0 * gh), e = Math.min(gh, Math.ceil(y1 * gh)), at = (x, y) => sum[y * (gw + 1) + x]; c.r.touch = at(b, e) - at(a, e) - at(b, d) + at(a, d) > 0; }
          R.setRenderTarget(back); R.autoClear = auto; R.shadowMap.autoUpdate = sa; R.shadowMap.needsUpdate = sn; mask.dispose(); const cols = sh._frameExtents.x, per = sh._cameras.map((_, c) => { const x0 = (c % cols) * sh.mapSize.x, y0 = Math.floor(c / cols) * sh.mapSize.y; let k = 0; for (let y = y0; y < y0 + sh.mapSize.y; y += 2) for (let x = x0; x < x0 + sh.mapSize.x; x += 2) if (px[(y * W + x) * 4]) k++; return `${((400 * k) / (sh.mapSize.x * sh.mapSize.y)).toFixed(1)}`; });
          why = `(the sun's strength ${sunIs}) ${((100 * n) / (W * H)).toFixed(1)} % of the shadow maps is looked at (each: ${per.join(', ')}; to ${sh._cascadeData.map((v) => Math.round(v.y)).join(', ')} m; atlas ${W}x${H}, tiles ${sh.mapSize.x}, ${sh._cameras.map((_, c) => casts.filter((k) => k.r.c === c).length).join('/')} draws)`;
        } catch (e) { why = `shadows: ${e.message}`; }
        R.renderBufferDirect = was;
        // the proof: the same moment drawn twice as it is, then without the casters called needless, then without the sun's shadows at all; how many pixels differ
        if (globalThis.__check && sh) { const { mainCull: mc } = await import('/src/render/mainCull.ts'); await frame(); const dw = gl.drawingBufferWidth, dh = gl.drawingBufferHeight, shot = () => { L.render(0); const u = new Uint8Array(dw * dh * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, dw, dh, gl.RGBA, gl.UNSIGNED_BYTE, u); R.resetState(); return u; };
          const need = new Set(casts.filter((c) => c.r.touch).map((c) => c.args[4])), out = [...new Set(casts.map((c) => c.args[4]))].filter((o) => !need.has(o)), had = new Set(mc.shadowSkip), differ = (a, b, by = 6) => { let k = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > by || Math.abs(a[i + 1] - b[i + 1]) > by || Math.abs(a[i + 2] - b[i + 2]) > by) k++; return k; };
          sh.skipped = true; shot(); sh.skipped = true; const a = shot(); sh.skipped = true; const a2 = shot(); for (const o of out) mc.shadowSkip.add(o); sh.skipped = true; const c = shot(); for (const x of new Set(casts.map((k) => k.args[4]))) mc.shadowSkip.add(x); sh.skipped = true; const d = shot(); mc.shadowSkip.clear(); for (const o of had) mc.shadowSkip.add(o);
          why += `\n  proof: ${out.length} objects left out of the shadows: ${differ(a2, c)} pixels differ (the same picture twice: ${differ(a, a2)}; with no shadows at all: ${differ(a2, d)})`; }
        if (sh) sh.stagger = stag;
        let times = '';
        if (globalThis.__time) { for (let i = 0; i < 100 && !rows.every((r) => gl.getQueryParameter(r.Q, gl.QUERY_RESULT_AVAILABLE)); i++) await new Promise((r) => setTimeout(r, 30));
          const seen = new Set(), all = new Set(), need = new Set(), cast = new Set(), key = (o, g) => g ? `${o.id}:${g.start}` : o.id; for (const r of rows) if (r.pass === 'main') { all.add(r.oid); if (gl.getQueryParameter(r.Q, gl.QUERY_RESULT)) seen.add(r.oid); } for (const c of casts) { cast.add(c.r.oid); if (c.r.touch) need.add(c.r.oid); }
          let mode = ''; const skyR = L.vsky?.render, H = { main: (o) => all.has(o.id) && !seen.has(o.id), shadow: (o) => cast.has(o.id) && !need.has(o.id) };
          R.renderBufferDirect = function (camera, scene, geometry, material, object, group) { if (mode) { if (camera === cam) { if ((mode === 'unseen things' || mode === 'both') && H.main(object)) return; } else if (sh && sh._cameras.includes(camera)) { if (mode === 'all sun shadow draws' || ((mode === 'needless casters' || mode === 'both') && H.shadow(object))) return; } } return was.call(this, camera, scene, geometry, material, object, group); };
          const M = ['', 'unseen things', 'needless casters', 'both', 'all sun shadow draws', 'the sky'], got = M.map(() => []), cpu = M.map(() => []);
          for (let k = 0; k < 4; k++) for (let i = 0; i < M.length; i++) { mode = M[i]; if (L.vsky) { if (mode === 'the sky') L.vsky.render = () => {}; else delete L.vsky.render; } for (let j = 0; j < 12; j++) await frame(); let t = performance.now(); for (let j = 0; j < 70; j++) { await frame(); const n = performance.now(); got[i].push(n - t); t = n; } cpu[i].push(V.stats().cpuMs.frame); }
          R.renderBufferDirect = was; if (L.vsky) delete L.vsky.render; const med = (l) => l.sort((a, b) => a - b)[l.length >> 1]; const base = med(got[0]), bc = med(cpu[0]);
          times = `  a frame ${base.toFixed(2)} ms, main thread ${bc.toFixed(2)}; less without: ${M.slice(1).map((m, i) => `${m} ${(base - med(got[i + 1])).toFixed(2)} (main thread ${(bc - med(cpu[i + 1])).toFixed(2)})`).join('; ')}`; }
        for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 30)); if (rows.every((r) => gl.getQueryParameter(r.Q, gl.QUERY_RESULT_AVAILABLE))) break; }
        const err = gl.getError();
        const lit = casts.filter((c) => gl.getQueryParameter(c.r.Q, gl.QUERY_RESULT)).length; why += `; ${lit} of ${casts.length} casters had a texel as they were drawn`; return { why, times, err, cpu: V.stats().cpuMs, rows: rows.map(({ Q, ...r }) => ({ ...r, seen: r.touch ?? !!gl.getQueryParameter(Q, gl.QUERY_RESULT) })) };
      });
      all[at] = got.rows; const sum = (l) => { const o = { draws: 0, ktris: 0, 'for nothing': 0, 'ktris for nothing': 0 }; for (const r of l) { o.draws += r.calls; o.ktris += r.tris / 1000; if (!r.seen) { o['for nothing'] += r.calls; o['ktris for nothing'] += r.tris / 1000; } } o.ktris = Math.round(o.ktris); o['ktris for nothing'] = Math.round(o['ktris for nothing']); return o; };
      const M = sum(got.rows.filter((r) => r.pass === 'main')), Z = sum(got.rows.filter((r) => r.pass === 'shadow')), pc = (o) => `${o['for nothing']} of ${o.draws} draws (${Math.round((100 * o['for nothing']) / Math.max(1, o.draws))} %), ${o['ktris for nothing']}k of ${o.ktris}k triangles (${Math.round((100 * o['ktris for nothing']) / Math.max(1, o.ktris))} %)`;
      console.log(`\n${q} ${at}\n  main view, no pixel seen:            ${pc(M)}\n  sun's shadows, on no pixel seen:     ${pc(Z)}   ${got.why}${got.err ? ` GL error ${got.err}` : ''}\n  main thread ${got.cpu.frame} ms${got.times ? '\n' + got.times : ''}`);
      const g = new Map(); for (const r of got.rows) { const k = `${r.pass}: ${r.name.split('/').slice(0, 2).map((s) => s.replace(/[-_ ]?\d[\d_,.-]*/g, '#')).join('/').slice(0, 44)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(r); }
      if (top) console.table([...g].map(([what, l]) => ({ what, ...sum(l) })).sort((x, y) => y['for nothing'] + y['ktris for nothing'] / 8 - x['for nothing'] - x['ktris for nothing'] / 8).slice(0, top));
    }
    if (arg('json', '')) await writeFile(arg('json', ''), JSON.stringify(all));
  } finally { await b.close(); }
}
