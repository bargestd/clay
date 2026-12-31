// What each part of the shading costs a frame: the finished fragment shaders rewritten as they are handed to the browser, one part taken out at a time, all timed in turns in one page. Nothing of the game is changed.
//   node tools/perf/ablate.mjs [--q=high] [--at=in_main] [--rounds=3] [--frames=50] [--size=1920x1080] [--only=probe,sun] [--dump=DIR]     --dump: the finished shaders, the most used first
import { mkdirSync, writeFileSync } from 'node:fs';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { PLACES } from '../mall/city.mjs';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), dump = arg('dump', ''), show = arg('show', '');
const A = [5178.9, 1337.8], DATUM = 43.294, b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  p.on('console', (m) => { if (/Shader Error|not compiled|ERROR: 0/.test(m.text())) console.log(m.text().slice(0, 500)); });
  await p.addInitScript(() => {
    const G = WebGL2RenderingContext.prototype, src = G.shaderSource; window.cut = null; window.hits = 0;
    G.shaderSource = function (s, t) { if (window.cut && this.getShaderParameter(s, this.SHADER_TYPE) === this.FRAGMENT_SHADER) { const u = window.cut(t); if (u !== t) window.hits++; t = u; } return src.call(this, s, t); };
  });
  await p.goto(`http://127.0.0.1:5271/?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0${arg('qset', '') ? ',' + arg('qset', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'in_main').split(',')) {
    const [e, n, agl, hd, t, z] = PLACES[at], look = () => p.evaluate(([x, y, a, h, t, z]) => { const V = window.__accra; V.look(x, y, z === null ? a : z - V.groundAt(x, y), h, t); }, [A[0] + e, A[1] + n, agl, hd, t, z === undefined ? null : DATUM + z]);
    await look(); await p.evaluate(() => window.__accra.idle(30000)); if (/^(in_|front|louvre|west|court|top)/.test(at)) await p.waitForFunction(() => window.__accra.mall?.()?.stats().state === 'ready', null, { timeout: 45000 }); await p.waitForTimeout(600); await look(); await p.waitForTimeout(600);
    const r = await p.evaluate(async ({ rounds, frames, only, dump, show, city }) => {
      const M = window.__accra.lighting.o, R = M.renderer, S = M.scene, gl = R.getContext(), frame = () => new Promise((r) => requestAnimationFrame(r));
      if (dump) { const n = new Map(); S.traverseVisible((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { const g = R.properties.get(m).currentProgram; if (g) { const k = n.get(g) ?? [0, new Set()]; k[0]++; k[1].add(m.name || o.name || o.parent?.name || m.type); n.set(g, k); } } }); return { dump: [...n].sort((a, b) => b[1][0] - a[1][0]).slice(0, 14).map(([g, [c, s]]) => ({ c, s: [...s].slice(0, 5).join(','), key: g.name, src: gl.getShaderSource(g.fragmentShader) })) }; }
      const main = (t) => t.lastIndexOf('void main()'), into = (t, f) => { const i = main(t); return t.slice(0, i) + f(t.slice(i)); }, mall = city ? (t) => t.includes('RE_Direct') && !t.includes('llrepNo') : (t) => t.includes('uMallAt');
      const cuts = {
        'as it is': null,
        'all of it (colour alone)': (t) => (mall(t) ? into(t, (m) => m.replace('{', '{ gl_FragColor = vec4(0.5); return;')) : t),
        'sky probe': (t) => (mall(t) ? into(t, (m) => m.replace(/getIBLIrradiance\([^;]*\);/g, 'vec3(0.0);').replace(/getIBLRadiance\([^;]*\);/g, 'vec3(0.0);')) : t),
        'sun (light and shadow)': (t) => (mall(t) ? into(t, (m) => m.replace(/RE_Direct\(\s*directLight[^;]*;/g, ';').replace(/directLight\.color \*= [^;]*getShadow[^;]*;/g, ';')) : t),
        'the lamps\' loop': (t) => t.replace(/if \( llHead\[1\]\.w > 0\.5[^{]*\{/g, 'if ( false ) {').replace(/#define LL_REP\b.*/g, '#define LL_REP 0').replace(/for \( int llrp = 0; llrp < 1; llrp \+\+ \)/g, 'for ( int llrp = 0; llrp < 0; llrp ++ )'),
        'sun shadow lookups': (t) => (mall(t) ? into(t, (m) => m.replace(/directLight\.color \*= [^;]*getSun[^;]*;/g, ';').replace(/directLight\.color \*= [^;]*getShadow[^;]*;/g, ';')) : t),
        'discard': (t) => (mall(t) ? t.replace(/\bdiscard\s*;/g, ';') : t),
        'baked light': (t) => t.replace(/if \(uBkK <= 0\.0\) return 0\.0;/, 'return 0.0;'),
        'where the sun can be asked': (t) => t.replace(/float mallOpen\(vec3 p\) \{/, 'float mallOpen(vec3 p) { return 0.0;'),
        'surface patterns': (t) => t.replace(/int f = int\([^;]*;/, 'int f = 99;'),
        'shine': (t) => t.replace(/vec3 mallShine\(([^)]*)\)\s*\{/, 'vec3 mallShine($1) { return vec3(0.1);'),
      };
      if (show) { cuts['as it is'] = (t) => (mall(t) && t.includes('mAt') ? into(t, (m) => { const j = m.lastIndexOf('}'); return m.replace('{', '{ float mk = 0.0;').replace('if (max(a, b) > 0.01) {', 'mk = max(a, b); if (max(a, b) > 0.01) {').replace(/\}\s*$/, ' gl_FragColor = vec4(mk > 0.01 ? 1.0 : 0.0, mSun > 0.0 ? 1.0 : 0.0, mk, 1.0); }'); }) : t); }
      const mats = new Set(); S.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (R.properties.get(m).currentProgram) mats.add(m); });
      const got = {}, keep = new Map([...mats].map((m) => [m, m.defines])); const names = Object.keys(cuts).filter((k) => !only.length || k === 'as it is' || only.some((o) => k.includes(o))), hits = {};
      for (let i = 0; i < rounds; i++) for (const k of names) {
        window.cut = cuts[k]; window.hits = 0; const id = names.indexOf(k); for (const m of mats) { m.defines = id || show ? { ...keep.get(m), CUT: id + 100 } : keep.get(m); m.needsUpdate = true; }
        for (let j = 0; j < 14; j++) await frame(); if (!i) hits[k] = window.hits;
        let t = performance.now(); const l = (got[k] ??= []); for (let j = 0; j < frames; j++) { await frame(); const u = performance.now(); l.push(u - t); t = u; }
      }
      if (show) return { rows: [] };
      window.cut = null; for (const m of mats) { m.defines = keep.get(m); m.needsUpdate = true; } await frame(); await frame();
      return { rows: Object.entries(got).map(([k, v]) => [k, v.sort((a, b) => a - b)[v.length >> 1], hits[k]]) };
    }, { rounds: +arg('rounds', 3), frames: +arg('frames', 50), only: arg('only', '').split(',').filter(Boolean), dump: !!dump, show: !!show, city: !!CITY[at] });
    if (show) { writeFileSync(`${show}/${at}.png`, await p.screenshot()); continue; }
    if (r.dump) { mkdirSync(dump, { recursive: true }); r.dump.forEach((d, i) => { writeFileSync(`${dump}/${i}.frag`, d.src); console.log(i, d.c, 'meshes', d.src.length, 'letters', d.key, d.s); }); break; }
    console.log(`${q} ${at}: ${r.rows[0][1].toFixed(2)} ms`); for (const [k, v, hit] of r.rows.slice(1)) console.log(`  without ${k.padEnd(26)} ${(r.rows[0][1] - v).toFixed(2)} ms less   (${hit} shaders)`);
  }
} finally { await b.close(); }
