// What the page asks of WebGL for the first time, and when: every shader program with the second it was made and the
// second it was first drawn, every WebGL call that held the main thread, and every long frame, while the city loads
// and over the first seconds of the benchmark flight. For hunting a stall that `longFrames` in a bench result shows
// but does not explain (docs/worklog/hitch-session.md): a program made or first drawn in flight is one.
//
//   OUT_DIR=dist-mine PREVIEW_PORT=4197 node tools/firstuse.mjs [--q=medium] [--secs=8] [--qset=k:v] [--extra=light=0]
//     [--vsync] [--no-build] [--all] [--profile] [--src=<folder>]
//
//   --secs     how much of the flight to watch (the flight starts as the bench's does, once the page is idle)
//   --vsync    with the frame rate capped: uncapped, a call that waits for the GPU process waits far longer
//   --all      list every program, not only those made, first drawn or never drawn after loading
//   --profile  a CPU profile of the flight: prints the longest unbroken runs of one function, with their callers
//   --src      write the GLSL of the programs listed to this folder (diff two to see which define tells them apart)
//
// Times are seconds from the start of the flight (negative: while loading). It wraps the page's WebGL calls, so the
// frame times it prints are a little longer than the bench's: read the bench for those.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build, launchGpuBrowser, startPreview, waitForApp } from './lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const has = (k) => process.argv.includes(`--${k}`);
const preset = arg('q', 'medium'), qset = arg('qset', ''), secs = Number(arg('secs', '8')), extra = arg('extra', ''), srcDir = arg('src', '');
const VIEWPORTS = {
  high: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  medium: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  low: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  ultra: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 },
};

/** runs in the page before anything else: records, and changes nothing */
function instrument() {
  const P = WebGL2RenderingContext.prototype;
  const info = new WeakMap(), shaderSrc = new WeakMap();
  let cur = null, n = 0;
  const log = (window.__gl = { first: [], slow: [], src: [], made: [], t0: 0, frames: [] });
  const ss = P.shaderSource; P.shaderSource = function (s, src) { shaderSrc.set(s, src); return ss.call(this, s, src); };
  const as = P.attachShader; P.attachShader = function (p, s) {
    let i = info.get(p);
    if (!i) { i = { id: n++, used: false }; info.set(p, i); log.src[i.id] = []; log.made[i.id] = performance.now(); }
    log.src[i.id].push(shaderSrc.get(s) ?? '');
    return as.call(this, p, s);
  };
  const up = P.useProgram; P.useProgram = function (p) { cur = p; return up.call(this, p); };
  // the calls that can wait for the GPU process: each is timed, the slow ones kept
  const timed = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'texImage2D', 'texSubImage2D',
    'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'compressedTexSubImage3D',
    'bufferData', 'bufferSubData', 'getProgramInfoLog', 'getProgramParameter', 'getShaderInfoLog', 'getShaderParameter', 'linkProgram', 'compileShader',
    'getExtension', 'getParameter', 'readPixels', 'getUniformLocation', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'generateMipmap',
    'clear', 'bindFramebuffer', 'blitFramebuffer', 'getError', 'finish', 'flush', 'fenceSync', 'clientWaitSync', 'getSyncParameter', 'getQueryParameter',
    'checkFramebufferStatus', 'framebufferTexture2D', 'copyTexSubImage2D', 'getBufferSubData', 'bindTexture'];
  for (const fn of timed) {
    const o = P[fn];
    if (typeof o !== 'function') continue;
    const draw = fn.startsWith('draw');
    P[fn] = function (...a) {
      const i = draw && cur ? info.get(cur) : null;
      const firstUse = !!i && !i.used;
      if (firstUse) i.used = true;
      const t = performance.now();
      const r = o.apply(this, a);
      const dt = performance.now() - t;
      if (firstUse) log.first.push({ t, id: i.id });
      if (dt > 4) log.slow.push({ t, dt, fn });
      return r;
    };
  }
  let last = 0;
  const tick = (now) => { if (last) log.frames.push(now, now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

if (!has('no-build')) build();
const preview = await startPreview();
const browser = await launchGpuBrowser({ uncapped: !has('vsync') });
try {
  const ctx = await browser.newContext(VIEWPORTS[preset]);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text()); });
  await page.addInitScript(instrument);
  await page.goto(`${preview.url}?harness=1&q=${preset}${qset ? '&qset=' + qset : ''}${extra ? '&' + extra : ''}`);
  await waitForApp(page);
  const cdp = await ctx.newCDPSession(page);
  // the flight, and an idle() of our own beside the bench's: both resolve on the same frame
  await page.evaluate(() => { window.__accra.bench(); });
  await page.evaluate(() => window.__accra.idle(90000).then(() => { window.__gl.t0 = performance.now(); }));
  if (has('profile')) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  await page.waitForTimeout(secs * 1000);
  const profile = has('profile') ? (await cdp.send('Profiler.stop')).profile : null;
  const r = await page.evaluate((all) => {
    const g = window.__gl, s = (t) => +((t - g.t0) / 1000).toFixed(2);
    const name = (id) => {
      const src = g.src[id].join('\n');
      const d = (k) => src.match(new RegExp(`#define ${k} (\\S+)`))?.[1] ?? '';
      // what tells this project's programs apart: its own uniforms and attributes
      const own = [...new Set(src.match(/\b(?:u[A-Z]\w+|a[A-Z]\w+)\b/g) ?? [])].slice(0, 6).join(' ');
      return `#${id} ${d('SHADER_TYPE')}${d('SHADER_NAME') ? ' ' + d('SHADER_NAME') : ''} ${src.length} b [${own}]`;
    };
    const programs = [];
    g.src.forEach((_, id) => {
      const f = g.first.find((e) => e.id === id);
      const made = s(g.made[id]), drawn = f ? s(f.t) : null;
      if (all || made > -0.3 || drawn === null || drawn > -0.3) programs.push({ id, text: `${name(id)}  made ${made}  first drawn ${drawn ?? 'never'}`, late: made > 0 || (drawn ?? -1) > 0 });
    });
    const ms = [];
    for (let k = 0; k < g.frames.length; k += 2) if (g.frames[k] >= g.t0) ms.push(g.frames[k + 1]);
    ms.sort((a, b) => a - b);
    // long: over the gate's 16.7 ms, or with the frame rate capped (every frame is that long) half as long again
    const p50 = ms[ms.length >> 1] ?? 0, long = Math.max(16.7, p50 * 1.5);
    const frames = { flight: [], loading: [] };
    for (let k = 0; k < g.frames.length; k += 2) {
      const t = g.frames[k], d = g.frames[k + 1];
      if (t >= g.t0) { if (d > long) frames.flight.push(`${d.toFixed(1)} ms at ${s(t - d)}`); } else if (d > 50) frames.loading.push(`${d.toFixed(0)} ms at ${s(t - d)}`);
    }
    return { flyable: s(window.__accra.flyableMs), count: ms.length, p50, long, made: g.src.length, programs, frames,
      slow: g.slow.filter((e) => e.dt > 8).map((e) => `${e.fn} ${e.dt.toFixed(0)} ms at ${s(e.t)}`),
      src: programs.map((p) => ({ id: p.id, src: g.src[p.id] })) };
  }, has('all'));
  console.log(`${preset}${qset ? ' ' + qset : ''}${has('vsync') ? ', frame rate capped' : ', uncapped'}: flyable at ${r.flyable} s, ${r.count} frames in ${secs} s of flight, median ${r.p50?.toFixed(1)} ms, ${r.made} programs`);
  console.log(`programs${has('all') ? '' : ' made or first drawn after loading, or never drawn'} (* in flight):`);
  for (const p of r.programs) console.log(`  ${p.late ? '*' : ' '} ${p.text}`);
  console.log(`frames over ${r.long.toFixed(1)} ms in flight: ${r.frames.flight.join(', ') || 'none'}`);
  console.log(`frames over 50 ms while loading: ${r.frames.loading.join(', ') || 'none'}`);
  console.log(`WebGL calls over 8 ms: ${r.slow.join(', ') || 'none'}`);
  if (srcDir) {
    await mkdir(srcDir, { recursive: true });
    for (const p of r.src) await writeFile(join(srcDir, `${preset}-${p.id}.glsl`), p.src.join('\n//////// the next shader\n'));
  }
  if (profile) {
    // the longest unbroken runs of one leaf function
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const runs = [];
    let t = profile.startTime, curId = -1, start = t;
    for (let k = 0; k < profile.samples.length; k++) {
      t += profile.timeDeltas[k];
      if (profile.samples[k] !== curId) { if (curId >= 0) runs.push({ id: curId, us: t - start }); curId = profile.samples[k]; start = t; }
    }
    runs.sort((a, b) => b.us - a.us);
    console.log('longest runs of one function (CPU profile):');
    for (const run of runs.slice(0, 6)) {
      const stack = [];
      for (let id = run.id; id !== undefined; id = parent.get(id)) { const f = byId.get(id).callFrame; stack.push(`${f.functionName || '(anonymous)'}${f.url ? '@' + f.url.split('/').pop() + ':' + (f.lineNumber + 1) + ':' + (f.columnNumber + 1) : ''}`); }
      console.log(`  ${(run.us / 1000).toFixed(1)} ms: ${stack.slice(0, 10).join(' < ')}`);
    }
  }
  await ctx.close();
} finally {
  await browser.close();
  preview.stop();
}
