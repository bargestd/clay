// What a frame really draws, pass by pass: draws, triangles, and for each thing whether any pixel of it came through the depth test (the GPU's own occlusion queries),
// so what is drawn and never seen has a name and a price. One page a preset; nothing is written.
//   node tools/perf/drawaudit.mjs [--q=high] [--at=in_main,in_hall,in_court,front] [--size=1920x1080] [--top=14] [--qset=k:v,..] [--json=FILE]
import { writeFile } from 'node:fs/promises';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from '../mall/city.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), top = +arg('top', 14);
const A = [5178.9, 1337.8], DATUM = 43.294, b = await launchGpuBrowser(), all = {};
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'in_main,in_hall,in_court,front').split(',')) {
    const [e, n, agl, hd, t, z] = PLACES[at], look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : DATUM + z]);
    await look(); await p.evaluate(() => window.__accra.idle(60000)); await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(1500); await look(); await p.waitForTimeout(1500);
    const got = await p.evaluate(async () => {
      const R = window.__accra.mall().h.renderer, S = window.__accra.mall().h.scene, gl = R.getContext(), was = R.renderBufferDirect, rows = [], frame = () => new Promise((r) => requestAnimationFrame(r));
      const name = (o) => { let s = ''; for (let x = o; x && x !== S; x = x.parent) s = `${x.name || x.type}${s ? '/' + s : ''}`; return s || o.type; };
      let on = false;
      R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        if (!on) return was.call(this, camera, scene, geometry, material, object, group);
        const rt = R.getRenderTarget(), n0 = R.info.render.triangles, c0 = R.info.render.calls, Q = gl.createQuery();
        gl.beginQuery(gl.ANY_SAMPLES_PASSED, Q); was.call(this, camera, scene, geometry, material, object, group); gl.endQuery(gl.ANY_SAMPLES_PASSED);
        rows.push({ Q, name: name(object), pass: /shadow|depth/i.test(material.type + material.name) && !(scene && scene.isScene) ? 'shadow' : object.parent === null || !object.isMesh || camera.isOrthographicCamera ? 'screen' : camera.isPerspectiveCamera ? 'main' : 'other', cam: camera.uuid, rt: rt ? `${rt.width}x${rt.height}` : 'screen', tris: R.info.render.triangles - n0, calls: R.info.render.calls - c0, mat: material.name || material.type, clear: !!material.transparent });
      };
      await frame(); on = true; await frame(); on = false; await frame(); R.renderBufferDirect = was;
      for (let i = 0; i < 60; i++) { await new Promise((r) => setTimeout(r, 30)); if (rows.every((r) => gl.getQueryParameter(r.Q, gl.QUERY_RESULT_AVAILABLE))) break; }
      return { rows: rows.map(({ Q, ...r }) => ({ ...r, seen: !!gl.getQueryParameter(Q, gl.QUERY_RESULT) })), cpu: window.__accra.stats().cpuMs };
    });
    all[at] = got.rows;
    const by = (f, l) => { const m = new Map(); for (const r of l) { const k = f(r), v = m.get(k) ?? { draws: 0, k: 0, unseen: 0, unseenK: 0 }; v.draws += r.calls; v.k += r.tris / 1000; if (!r.seen) { v.unseen += r.calls; v.unseenK += r.tris / 1000; } m.set(k, v); } return [...m].map(([k, v]) => ({ what: k, draws: v.draws, ktris: Math.round(v.k), 'unseen draws': v.unseen, 'unseen ktris': Math.round(v.unseenK) })); };
    console.log(`\n${q} ${at}: ${got.rows.reduce((a, r) => a + r.calls, 0)} draws, ${(got.rows.reduce((a, r) => a + r.tris, 0) / 1e6).toFixed(2)}M triangles`);
    console.table(by((r) => `${r.pass} ${r.rt}`, got.rows).sort((x, y) => y.draws - x.draws).slice(0, 9));
    const group = (r) => r.name.split('/').slice(0, 2).map((s) => s.replace(/[-_ ]?\d[\d_,.-]*/g, '#')).join('/').slice(0, 46);
    console.table(by((r) => `${r.pass}: ${group(r)}`, got.rows).sort((x, y) => y.draws + y.ktris / 8 - x.draws - x.ktris / 8).slice(0, top));
  }
  if (arg('json', '')) await writeFile(arg('json', ''), JSON.stringify(all));
} finally { await b.close(); }
