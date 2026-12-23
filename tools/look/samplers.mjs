// How many textures each of the game's shader programs reads at once (WebGL2 gives a stage sixteen), for the programs
// whose source holds a word.
//   node tools/look/samplers.mjs <word in the fragment source> [--q=ultra] [--at=x,y,agl,heading,pitch] [--set=<qset>] [--base=http://127.0.0.1:5391]
import { launchGpuBrowser } from '../lib.mjs';

const [word, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 600 }, deviceScaleFactor: 1 });
  await page.routeWebSocket(/.*/, () => {});
  await page.route('**/*', (r) => (['GET', 'HEAD'].includes(r.request().method()) ? r.continue() : r.abort()));
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, link = P.linkProgram;
    window.__progs = [];
    P.linkProgram = function (p) { window.__progs.push([this, p]); return link.call(this, p); };
  });
  const set = ['sounds:0', 'engineVoices:0', 'sfxVoices:0', opt.set].filter(Boolean).join(',');
  await page.goto(`${opt.base ?? 'http://127.0.0.1:5391'}/tools/look/run.html?harness=1&q=${opt.q ?? 'ultra'}&qset=${set}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 300000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  if (opt.at) { await page.evaluate((v) => window.__accra.look(...v), opt.at.split(',').map(Number)); await page.evaluate(() => window.__accra.idle(60000)); }
  const out = await page.evaluate((word) => {
    const NAMES = { 0x8b5e: '2D', 0x8b5f: '3D', 0x8b60: 'Cube', 0x8b62: '2DShadow', 0x8dc1: '2DArray', 0x8dc4: '2DArrayShadow', 0x8dc5: 'CubeShadow',
      0x8dca: 'i2D', 0x8dcf: 'i2DArray', 0x8dd2: 'u2D', 0x8dd7: 'u2DArray', 0x8dd3: 'u3D' };
    const rows = [];
    for (const [gl, p] of window.__progs) {
      if (!gl.isProgram(p) || !gl.getProgramParameter(p, gl.LINK_STATUS)) continue;
      const src = (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderSource(s)).find((s) => s && s.includes('gl_FragColor') || s?.includes('pc_fragColor')) ?? '';
      if (!src.includes(word)) continue;
      const tex = [], n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i); if (NAMES[u.type]) tex.push(`${u.name}${u.size > 1 ? '*' + u.size : ''}:${NAMES[u.type]}`); }
      const count = tex.reduce((a, t) => a + Number(/\*(\d+)/.exec(t)?.[1] ?? 1), 0);
      rows.push({ name: /#define SHADER_NAME (\S+)/.exec(src)?.[1], count, uniforms: n, chars: src.length, tex: tex.join(' ') });
    }
    return rows;
  }, word);
  for (const r of out) console.log(JSON.stringify(r));
  console.log(out.length, 'programs with', word);
} finally {
  await browser.close();
}
