// Where the time in the surfaces goes, by kind of surface: each kind's finished fragment shader cut short in turn (it still discards and writes depth where it did, up to its first light), all timed in
// turns in one page, the uncut picture between every two so that what the machine does meanwhile is taken off. Nothing of the game is changed.
//   node tools/perf/shade.mjs [--q=high] [--at=street] [--rounds=3] [--frames=40] [--top=10] [--qset=..] [--dump=DIR]    --dump: the finished shader of each kind, and no timing
//   --cuts=FILE.mjs   `export default { name: (glsl, kind) => glsl }`: these in place of the kinds, each laid on every shader it changes
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
import { CITY } from './waste.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, q = arg('q', 'high'), [w, h] = arg('size', '1920x1080').split('x').map(Number), dump = arg('dump', '');
const cuts = arg('cuts', '') ? Object.entries((await import(pathToFileURL(arg('cuts', '')).href)).default).map(([k, f]) => [k, String(f)]) : null, b = await launchGpuBrowser({ uncapped: true });
try {
  const p = await b.newPage({ viewport: { width: w, height: h } }); await p.route('**/__world**', (r) => (r.request().method() === 'GET' ? r.continue() : r.abort())); p.on('pageerror', (e) => console.log('page error', e.message.slice(0, 200)));
  p.on('console', (m) => { if (/Shader Error|not compiled|ERROR: 0/.test(m.text())) console.log(m.text().slice(0, 900)); });
  await p.addInitScript(() => { const G = WebGL2RenderingContext.prototype, src = G.shaderSource; window.cut = null; G.shaderSource = function (s, t) { if (window.cut && this.getShaderParameter(s, this.SHADER_TYPE) === this.FRAGMENT_SHADER) t = window.cut(t); return src.call(this, s, t); }; });
  // (a cut that breaks a shader leaves things undrawn, and reads as a great saving)
  let broken = 0; p.on('console', (m) => { if (/Shader Error|ERROR: 0/.test(m.text()) && broken++ < 3) console.log('BROKEN SHADER, its row means nothing:', (/ERROR: 0[^\n]*/.exec(m.text()) ?? [m.text()])[0].slice(0, 200)); });
  await p.goto(`${arg('url', 'http://127.0.0.1:5271/')}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0,traffic:0,people:0,birds:0${arg('qset', '') ? ',' + arg('qset', '') : ''}${arg('extra', '') ? '&' + arg('extra', '') : ''}`); await waitForApp(p);
  for (const at of arg('at', 'street').split(',')) {
    await p.evaluate((c) => window.__accra.look(...c), CITY[at]); await p.evaluate(() => window.__accra.idle(25000)); await p.waitForTimeout(800);
    const r = await p.evaluate(async ({ rounds, frames, top, dump, cuts }) => {
      const V = window.__accra, R = V.lighting?.o.renderer ?? V.mall().h.renderer, S = V.lighting?.o.scene ?? V.mall().h.scene, gl = R.getContext(), frame = () => new Promise((f) => requestAnimationFrame(f)), kinds = new Map();
      const kind = (m) => { const k = String(m.customProgramCacheKey?.() ?? ''); return m.name || (k.startsWith('onBefore') || k.length > 60 || !k ? m.type : k.replace(/[|].*/, '').slice(0, 34)); };
      S.traverseVisible((o) => { if (!o.material) return; for (const m of [o.material].flat()) { const g = R.properties.get(m).currentProgram; if (!g) continue; const k = kind(m), e = kinds.get(k) ?? { mats: new Set(), of: new Set(), n: 0, g }; e.mats.add(m); e.of.add(o.name.replace(/[-_]?\d.*/, '')); e.n++; kinds.set(k, e); } });
      if (dump) return [...kinds].map(([k, e]) => ({ k, n: e.n, of: [...e.of].slice(0, 6).join(' '), src: gl.getShaderSource(e.g.fragmentShader) }));
      // cut at the first light: `reflectedLight` is declared, nothing is lit yet
      const flat = (t) => { const i = t.lastIndexOf('void main()'), j = t.indexOf('ReflectedLight reflectedLight', i); return j > 0 ? `${t.slice(0, j)}gl_FragColor = vec4(diffuse, 1.0) + 0.0 * float(gl_FrontFacing); if (gl_FragCoord.x > -1.0) return;\n${t.slice(j)}`.replace('gl_FragColor = vec4(diffuse, 1.0)', 'gl_FragColor = vec4(0.4)') : t; };
      const whole = (t) => { const i = t.lastIndexOf('void main()'), j = t.indexOf('{', i) + 1; return `${t.slice(0, j)} gl_FragColor = vec4(0.4); if (gl_FragCoord.x > -1.0) return;\n${t.slice(j)}`; };
      const list = cuts ? cuts.map(([k, f]) => [k, [...new Set([...kinds.values()].flatMap((e) => [...e.mats]))], (0, eval)(`(${f})`)])
        : [...kinds].sort((a, b) => b[1].n - a[1].n).slice(0, top).flatMap(([k, e]) => [[`${k}  light`, [...e.mats], flat], [`${k}  whole`, [...e.mats], whole]]);
      const all = new Set(list.flatMap((l) => l[1])), keep = new Map([...all].map((m) => [m, m.defines])), got = list.map(() => []), med = (l) => l.sort((x, y) => x - y)[l.length >> 1];
      // (a changed program is compiled beside the frame and its things are not drawn till it is ready: wait until as much is drawn as at first)
      const draws = () => R.info.render.calls, full = await (async () => { let m = 0; for (let j = 0; j < 20; j++) { await frame(); m = Math.max(m, draws()); } return m; })();
      const time = async () => { for (let j = 0, ok = 0; j < 400 && ok < 10; j++) { await frame(); ok = draws() > full * 0.97 ? ok + 1 : 0; } const l = []; let t = performance.now(); for (let j = 0; j < frames; j++) { await frame(); const u = performance.now(); l.push(u - t); t = u; } return med(l); };
      // (a shader that fails says nothing here and leaves its things out: how far the picture is from the first, 0 to 255, in the row)
      const small = new OffscreenCanvas(320, 180).getContext('2d', { willReadFrequently: true }), pic = async () => { await frame(); small.drawImage(R.domElement, 0, 0, 320, 180); return small.getImageData(0, 0, 320, 180).data; };
      const far = (a, b) => { let d = 0; for (let j = 0; j < a.length; j++) d += Math.abs(a[j] - b[j]); return d / (a.length * 0.75); };
      const base = []; let was = await time(); const first = await pic(), off = []; const cutOf = new Map(list.map((l, i) => [900 + i, l[2]]));
      window.cut = (t) => { const c = /#define CUT (\d+)/.exec(t); return c && cutOf.has(+c[1]) ? cutOf.get(+c[1])(t) : t; };
      for (let i = 0; i < rounds; i++) for (let k = 0; k < list.length; k++) {
        const [, mats] = list[k]; for (const m of mats) { m.defines = { ...keep.get(m), CUT: 900 + k }; m.needsUpdate = true; } await frame(); const a = await time(); off[k] = far(first, await pic());
        for (const m of mats) { m.defines = keep.get(m); m.needsUpdate = true; } await frame(); const now = await time(); got[k].push((was + now) / 2 - a); base.push(now); was = now;
      }
      window.cut = null; return { base: med(base), rows: list.map(([k], i) => [k, med([...got[i]]), got[i], off[i]]) };
    }, { rounds: +arg('rounds', 3), frames: +arg('frames', 40), top: +arg('top', 10), dump: !!dump, cuts });
    if (dump) { mkdirSync(dump, { recursive: true }); r.forEach((d, i) => { writeFileSync(`${dump}/${at}_${i}.frag`, d.src); console.log(i, d.n, d.k, '|', d.of, '|', d.src.length); }); continue; }
    console.log(`${q} ${at}: ${r.base.toFixed(2)} ms`); for (const [k, v, l, d] of r.rows.sort((x, y) => y[1] - x[1])) console.log(`  without ${k.padEnd(46)} ${v.toFixed(2)} ms less   (${l.map((x) => x.toFixed(2)).join(' ')})  picture ${d.toFixed(1)} away${d > 3 ? ' (OTHER THINGS DRAWN?)' : ''}`);
  }
} finally { await b.close(); }
