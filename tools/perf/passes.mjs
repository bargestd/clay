// Where a preset's frame goes: each pass of the picture, the sun's shadows, the sky, and the shading of its surfaces switched off and on in turns in one page. A minute for two places.
//   node tools/perf/passes.mjs [--q=high] [--at=in_court,front] [--rounds=3] [--frames=50] [--size=1920x1080] [--layers]
//   --layers: each layer of the city left out in turn instead (its draws stopped at the renderer, nothing else changed): what each costs there
//   --sum: the same, but adding up: the first three, the first six...
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from '../mall/city.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number);
const A = [5178.9, 1337.8], DATUM = 43.294, b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'in_court,front').split(',')) {
    const [e, n, agl, hd, t, z] = PLACES[at], look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : DATUM + z]);
    await look(); await p.evaluate(() => window.__accra.idle(30000)); if (/^(in_|front|louvre|west|court|top)/.test(at)) await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(800); await look(); await p.waitForTimeout(800);
    const r = await p.evaluate(async ({ rounds, frames, layers }) => {
      const V = window.__accra, L = V.lighting, R = L.o.renderer, S = L.o.scene, frame = () => new Promise((r) => requestAnimationFrame(r)); if (!L) return Object.keys(V).join(' ');
      const { mainCull: m } = await import('/src/render/mainCull.ts'), post = L.post, plain = { value: null }, sky = L.vsky, render = sky?.render;
      const sw = {
        'as it is': [() => {}, () => {}], 'soft shade (AO)': [() => { if (post.ao) post.ao.enabled = false; }, () => { if (post.ao) post.ao.enabled = true; }],
        reflections: [() => { if (L.ssr?.pass) L.ssr.pass.enabled = false; }, () => { if (L.ssr?.pass) L.ssr.pass.enabled = true; }],
        'sun shadow maps drawn': [() => Object.defineProperty(m, 'sunlit', { configurable: true, get: () => new Float32Array(0), set: () => {} }), () => { delete m.sunlit; m.sunlit = null; }],
        sky: [() => { if (sky) sky.render = () => {}; }, () => { if (sky) { delete sky.render; if (sky.render !== render) sky.render = render; } }],
        ...Object.fromEntries(post.composer.passes.slice(1).filter((q) => q.enabled && !q.renderToScreen && q !== post.ao).map((q) => [`pass ${q.name}`, [() => { q.enabled = false; }, () => { q.enabled = true; }]])),
        'main picture': [() => { post.composer.passes[0].enabled = false; }, () => { post.composer.passes[0].enabled = true; }],
      };
      if (layers) {
        for (const k of Object.keys(sw)) if (k !== 'as it is') delete sw[k];
        const was = R.renderBufferDirect, seen = new Map(), key = (o) => { while (o.parent && o.parent !== S) o = o.parent; return (o.name || `(${o.children.find((c) => c.name)?.name ?? o.children.length})`).replace(/_-?\d.*/, '_'); }; let out = null, sum = new Set();
        R.renderBufferDirect = function (cam, sc, g, m, o, gr) { if (cam.isPerspectiveCamera) { const k = o.userData.layerKey ??= key(o); if (out === null) seen.set(k, (seen.get(k) ?? 0) + ((g.index ? g.index.count : g.attributes.position?.count ?? 0) / 3) * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? Math.min(1e6, g.instanceCount) : 1)); else if (out === k || sum.has(k)) return; } return was.apply(this, arguments); };
        await frame(); await frame(); for (const k of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 22).map((x) => x[0])) sw[k] = [() => { out = k; }, () => { out = ''; }]; out = '';
        if (layers === 2) { const K = Object.keys(sw).slice(1).filter((k) => k !== 'mall'), acc = []; for (const k of Object.keys(sw)) if (k !== 'as it is') delete sw[k]; for (let i = 0; i < K.length; i += 3) { acc.push(...K.slice(i, i + 3)); const all = [...acc]; sw[`+ ${K.slice(i, i + 3).join(' ')}`] = [() => { sum = new Set(all); }, () => { sum = new Set(); }]; } const every = [...seen.keys()].filter((k) => k !== 'mall'); sw['all but the mall'] = [() => { sum = new Set(every); }, () => { sum = new Set(); }]; }
      }
      const got = {}; for (let i = 0; i < rounds; i++) for (const [k, [off, on]] of Object.entries(sw)) { off(); for (let j = 0; j < 12; j++) await frame(); let t = performance.now(); const l = (got[k] ??= []); for (let j = 0; j < frames; j++) { await frame(); const u = performance.now(); l.push(u - t); t = u; } on(); }
      return Object.entries(got).map(([k, v]) => [k, v.sort((a, b) => a - b)[v.length >> 1]]);
    }, { rounds: +arg('rounds', 3), frames: +arg('frames', 50), layers: process.argv.includes('--sum') ? 2 : +process.argv.includes('--layers') });
    if (typeof r === 'string') { console.log('no lighting to switch; there is:', r); break; }
    console.log(`${q} ${at}: ${r[0][1].toFixed(2)} ms`); for (const [k, v] of r.slice(1)) console.log(`  ${k.padEnd(44)} ${(r[0][1] - v).toFixed(2)}`);
  }
} finally { await b.close(); }
