// Where a mast's cost goes, standing at its foot: each of its draws hidden, and each part of its shaders taken out, in turn
// against the whole (pairs on one page, 240 uncapped frames each side).
//   node tools/masts/mastbisect.mjs [--base=http://127.0.0.1:5271/] [--q=medium] [--rounds=5] [--only=a,b]
import { launchGpuBrowser, waitForApp } from '../lib.mjs';
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://127.0.0.1:5271/'), q = opt('q', 'medium'), rounds = Number(opt('rounds', 5));
const POSE = [1404.52 + 9, -3093.72 - 12, 1.7, 323, 22];
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.log('  console:', m.text().slice(0, 300)); });
  await page.goto(`${base}?harness=1&q=${q}&qset=sounds:0,engineVoices:0,sfxVoices:0`);
  await waitForApp(page);
  await page.waitForFunction(() => !!window.__accra.masts?.metas?.length, null, { timeout: 120000 });
  await page.evaluate((p) => window.__accra.look(...p), POSE);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForFunction(() => window.__accra.masts.meshes.some((m, l) => m && l < 64 && l % 4 === 0 && m.visible), null, { timeout: 60000 });
  const names = await page.evaluate(() => {
    const M = window.__accra.masts, ms = M.meshes.map((m, l) => [m, l]).filter(([m]) => m && m.visible), V = window.V = {};
    const hide = (f) => { const set = ms.filter(([, l]) => f(l)).map(([m]) => m); return { on: () => set.forEach((m) => { m.visible = false; }), off: () => set.forEach((m) => { m.visible = true; }) }; };
    V.all = { on: () => { M.group.visible = false; }, off: () => { M.group.visible = true; } };
    V['near solid'] = hide((l) => l < 64 && l % 4 === 0);
    V['near thin'] = hide((l) => l < 64 && l % 4 === 1);
    V['middle (and shadows)'] = hide((l) => l < 64 && l % 4 > 1);
    V.cards = hide((l) => l === 64);
    // a material with a part of its shader taken out
    const variant = (i, name, edits) => {
      const src = M.mats[i], m = src.clone();
      m.forceSinglePass = src.forceSinglePass;
      m.onBeforeCompile = (sh, r) => { src.onBeforeCompile(sh, r); for (const [k, re, to] of edits) { const t = sh[k].replace(re, to); if (t === sh[k]) throw new Error(`${name}: ${re} not found`); sh[k] = t; } };
      m.customProgramCacheKey = () => `masts-${i}-${name}`;
      const set = ms.filter(([x]) => x.material === src).map(([x]) => x);
      V[name] = { on: () => set.forEach((x) => { x.material = m; }), off: () => set.forEach((x) => { x.material = src; }) };
    };
    const F = 'fragmentShader', disc = [[F, /if \(vLv\.x < -0\.5[^;]*;/, ''], [F, /if \(fract\(ign[^;]*;/, '']];
    const rust = [[F, /if \(mLay < 1\.5\) \{/, 'if (false) {']], scan = [[F, /if \(k > 0\.0\) \{\s*vec3 a3/, 'if (false) { vec3 a3']];
    variant(0, 'solid: no discard', disc);
    variant(0, 'solid: no rust noise', rust);
    variant(0, 'solid: no scans', scan);
    variant(0, 'solid: none of the three', [...disc, ...rust, ...scan]);
    variant(0, 'solid: vertices only', [['vertexShader', 'if (near) vLv.x = -1.0 - vLv.x;', 'if (near) vLv.x = -1.0 - vLv.x; transformed = vec3(0.0);']]);
    variant(0, 'solid: one flat colour', [[F, /^[^]*$/, 'void main() { gl_FragColor = vec4(0.2, 0.2, 0.2, 1.0); }']]);
    variant(0, 'solid: no street light', [[F, /if \(uNight > 0\.0\)[^;]*;/, '']]);
    variant(0, 'solid: no shadow on it', [[F, '#include <lights_fragment_begin>', '#undef USE_SHADOWMAP\n#include <lights_fragment_begin>']]);
    variant(0, 'solid: no cabinet branch', [[F, 'if (mLay > 4.5) {', 'if (false) {']]);
    { const set = ms.filter(([, l]) => l < 64 && l % 4 === 0).map(([m]) => m); V['solid: front faces only'] = { on: () => set.forEach((m) => { m.material.side = 0; }), off: () => set.forEach((m) => { m.material.side = 2; }) }; }
    variant(1, 'thin: no ribbons', [['vertexShader', 'if (mastOff(mfl) || vLv.x', 'if (sd != 0.0 || mastOff(mfl) || vLv.x']]);
    return Object.keys(V);
  });
  const measure = () => page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 200));
    const dt = []; let last = performance.now();
    await new Promise((res) => { let k = 0; const f = () => { const now = performance.now(); dt.push(now - last); last = now; if (++k < 240) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    return dt.sort((a, b) => a - b)[120];
  });
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], only = opt('only', '').split(',').filter(Boolean);
  for (const n of names) {
    if (only.length && !only.includes(n)) continue;
    const set = (on) => page.evaluate(([n, on]) => window.V[n][on ? 'on' : 'off'](), [n, on]);
    await set(true); await measure(); await set(false);
    const d = [], w = [];
    for (let r = 0; r < rounds; r++) { const v = {}; for (const s of r % 2 ? [true, false] : [false, true]) { await set(s); v[s] = await measure(); } await set(false); d.push(v.false - v.true); w.push(v.false); }
    console.log(`${q} ${n.padEnd(26)} whole ${med(w).toFixed(2)} ms, without it ${med(d) >= 0 ? '-' : '+'}${Math.abs(med(d)).toFixed(2)} ms   saved by pair ${d.map((x) => x.toFixed(2)).join(' ')}`);
  }
} finally { await browser.close(); }
