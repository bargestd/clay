// Adam's crowd, its long frames and their causes: the street-life playground with N people on a preset's ladder, the
// camera moved as a player moves it (a walk in, a turn, a walk back, a jump across the street, a pan, a walk through
// the crowd, a turn on the spot, a jump back, a rest: one minute, looped), every frame recorded with what it did.
//
// Each frame's record: its interval (to the next frame's start), the rAF callback's time and the main thread's work
// outside it (worker replies taken), Adam's own steps timed by wrapping their methods (self time, nested calls taken
// out), the WebGL calls (count, ms, bytes sent) by the Adam step they were made in, the switches shown (applyForm),
// the programs linked, the heap. The long frames (over 16.7 ms) are listed with their biggest causes, and the causes
// summed over all long frames against all frames.
//
//   node tools/human/scale/stutter.mjs --people=60 --tag=base [--query='gpuskin=1'] [--secs=60] [--settle=6000]
//        [--variants='a=;b=switchbudget=0'] [--pages=ABBA] [--vsync] [--port=4420] [--raw]
// --variants: two or more named query strings, run as whole pages in the --pages order (the same camera script each);
// the medians of each variant's pages printed side by side. Results: .cache/human-scale/stutter-<tag>.json.
import { writeFileSync, mkdirSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const people = Number(opt('people', '60')), tag = opt('tag', 'stutter'), port = Number(opt('port', '4420'));
const secs = Number(opt('secs', '60')), settle = Number(opt('settle', '6000')), vsync = argv.includes('--vsync');
const traceWin = opt('trace', '') ? opt('trace', '').split('-').map(Number) : null;
const out = new URL('../../../.cache/human-scale/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const variants = opt('variants', '') ? Object.fromEntries(opt('variants', '').split(';').map((s) => { const i = s.indexOf('='); return [s.slice(0, i), s.slice(i + 1)]; })) : { a: opt('query', '') };
const names = Object.keys(variants);
const order = (opt('pages', '') || names.join('')).split('').map((c) => names.find((n) => n[0] === c) ?? c);

const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();

/** the page's recorder, put in before the page's own code (so the WebGL calls and the frames are all seen) */
function recorder() {
  const now = () => performance.now();
  const S = (window.__stut = { frames: [], cur: null, stack: [], on: false, outside: 0, wrapped: 0 });
  const rec = (ts) => ({ ts, iv: 0, cb: 0, out: 0, gl: {}, fn: {}, ev: [], heap: 0, links: 0, levels: null, wait: 0, texB: 0, bufB: 0, draws: {} });
  S.cur = rec(0);
  // (a frame's start is its rAF tick; its record runs to the next tick: its callbacks, then the replies taken after)
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => {
    if (S.cur.ts !== ts) {
      const c = S.cur;
      c.iv = ts - c.ts;
      c.heap = performance.memory ? performance.memory.usedJSHeapSize : 0;
      if (S.on && c.ts) S.frames.push(c);
      S.cur = rec(ts);
    }
    const a = now();
    S.inRaf = true;
    // (the GPU's time for the frame's commands, where the browser gives a timer: read back frames later, never waited on)
    const tq = S.gpuTimer && S.on && !S.cur.q ? S.gpuTimer.begin(S.cur) : null;
    try { cb(ts); } finally { S.inRaf = false; S.cur.cb += now() - a; if (tq) S.gpuTimer.end(); }
  });
  const acct = (kind, name, d, bytes) => {
    const top = S.stack.length ? S.stack[S.stack.length - 1] : null;
    if (top) top.child += d;
    else if (!S.inRaf) S.cur.out += d;
    const k = kind === 'gl' ? `${name}@${top ? top.name : (S.inRaf ? 'frame' : 'task')}` : name;
    const m = kind === 'gl' ? S.cur.gl : S.cur.fn;
    const e = m[k] ?? (m[k] = [0, 0, 0]);
    e[0]++; e[1] += d; e[2] += bytes;
  };
  S.acct = acct;
  // (the WebGL calls that send, make or wait)
  const G = WebGL2RenderingContext.prototype;
  const bytesOfData = (d) => (typeof d === 'number' ? 0 : (d?.byteLength ?? 0));
  const tex = (a) => { for (let i = a.length - 1; i >= 0; i--) { const x = a[i]; if (x && typeof x === 'object' && 'byteLength' in x) return x.byteLength; if (x && typeof x === 'object' && 'width' in x) return x.width * x.height * 4; } return 0; };
  const sizes = {
    bufferData: (a) => bytesOfData(a[1]),
    bufferSubData: (a) => (a[4] ? a[4] * (a[2].BYTES_PER_ELEMENT ?? 1) : bytesOfData(a[2]) - (a[3] ? a[3] * (a[2].BYTES_PER_ELEMENT ?? 1) : 0)),
    texImage2D: tex, texSubImage2D: tex, texImage3D: tex, texSubImage3D: tex, compressedTexImage2D: tex, compressedTexSubImage2D: tex,
  };
  const calls = ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'compressedTexImage2D',
    'compressedTexSubImage2D', 'generateMipmap', 'linkProgram', 'compileShader', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog',
    'getUniformLocation', 'getActiveUniform', 'getActiveAttrib', 'getAttribLocation', 'createBuffer', 'deleteBuffer', 'createTexture', 'deleteTexture', 'createProgram',
    'deleteProgram', 'readPixels', 'getError', 'fenceSync', 'clientWaitSync', 'getSyncParameter', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced',
    'uniformMatrix4fv', 'uniform4fv', 'uniform3fv', 'uniform1fv', 'uniformMatrix3fv', 'uniform1i', 'uniform1f', 'bindTexture', 'useProgram', 'bindFramebuffer', 'getExtension',
    'getParameter', 'flush', 'finish'];
  for (const name of calls) {
    const f = G[name];
    if (!f) continue;
    const size = sizes[name];
    G[name] = function () {
      const t = now();
      try { return f.apply(this, arguments); } finally {
        const d = now() - t, b = size ? size(arguments) : 0;
        acct('gl', name, d, b);
        if (name === 'linkProgram') S.cur.links++;
        const isTex = name.startsWith('tex') || name.startsWith('compressedTex');
        if (isTex) S.cur.texB += b; else if (name.startsWith('buffer')) S.cur.bufB += b;
        // (an upload of a picture, named; a call that waited, named with where it was made)
        if (isTex && b >= 65536) {
          let src = 'bytes';
          for (const x of arguments) if (x && typeof x === 'object') { if (x instanceof HTMLImageElement) { src = 'img ' + x.src.split('/').slice(-3).join('/'); break; } if (typeof ImageBitmap !== 'undefined' && x instanceof ImageBitmap) { src = `bitmap ${x.width}x${x.height}`; break; } }
          S.cur.ev.push(`${name} ${src} ${(b / 1048576).toFixed(2)}MB ${d.toFixed(1)}ms`);
        } else if (d > 2) {
          S.cur.wait += d;
          if (d > 8) S.cur.ev.push(`wait ${name}@${S.stack.length ? S.stack[S.stack.length - 1].name : '-'} ${d.toFixed(1)}ms`);
        }
      }
    };
  }
  /** a prototype's methods timed (self time: the calls nested in them taken out); `label` the class's name in the log */
  S.wrap = (proto, label, skip = []) => {
    if (!proto || proto.__stutWrapped) return 0;
    proto.__stutWrapped = true;
    let n = 0;
    for (const k of Object.getOwnPropertyNames(proto)) {
      if (k === 'constructor' || skip.includes(k)) continue;
      const d = Object.getOwnPropertyDescriptor(proto, k);
      if (!d || typeof d.value !== 'function') continue;
      const f = d.value, name = `${label}.${k}`;
      proto[k] = function () {
        const fr = { name, child: 0 };
        S.stack.push(fr);
        const t = now();
        try { return f.apply(this, arguments); } finally {
          const dur = now() - t;
          S.stack.pop();
          const top = S.stack.length ? S.stack[S.stack.length - 1] : null;
          if (top) top.child += dur; else if (!S.inRaf) S.cur.out += dur;
          const e = S.cur.fn[name] ?? (S.cur.fn[name] = [0, 0, 0]);
          e[0]++; e[1] += dur - fr.child; e[2] += dur;
          if (S.hook[name]) S.hook[name](this, arguments, dur);
        }
      };
      n++;
    }
    S.wrapped += n;
    return n;
  };
  S.hook = {};
  // (the time spent in worker replies' handlers outside rAF, all workers)
  const W = Worker.prototype, desc = Object.getOwnPropertyDescriptor(W, 'onmessage');
  if (desc?.set) Object.defineProperty(W, 'onmessage', { ...desc, set(fn) {
    desc.set.call(this, fn ? function (e) {
      const fr = { name: 'reply', child: 0 }; S.stack.push(fr); const t = now();
      try { return fn.call(this, e); } finally { const dur = now() - t; S.stack.pop(); if (!S.inRaf) S.cur.out += dur; const x = S.cur.fn.reply ?? (S.cur.fn.reply = [0, 0, 0]); x[0]++; x[1] += dur - fr.child; x[2] += dur; }
    } : fn);
  } });
}

/** the camera as a player moves it, one minute looped: where it stands and what it looks at, at `t` seconds */
function cameraScript() {
  const lerp = (a, b, k) => a + (b - a) * k, ease = (k) => k * k * (3 - 2 * k), seg = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
  window.__camAt = (t) => {
    t %= 60;
    let p, look;
    if (t < 10) { const k = ease(seg(t, 0, 10)); p = [0, 1.7, lerp(16, -4, k)]; look = [0, 1.2, p[2] - 10]; }
    else if (t < 12) { const k = ease(seg(t, 10, 12)), a = Math.PI * k; p = [0, 1.7, -4]; look = [Math.sin(a) * 10, 1.2, -4 - Math.cos(a) * 10]; }
    else if (t < 20) { const k = ease(seg(t, 12, 20)); p = [0, 1.7, lerp(-4, 12, k)]; look = [0, 1.2, p[2] + 10]; }
    // (a jump across the street: a camera cut)
    else if (t < 30) { const k = seg(t, 20, 30), a = Math.sin(k * Math.PI * 2) * 0.6; p = [-14, 1.7, -17]; look = [-14 + Math.sin(0.68 + a) * 20, 1.1, -17 + Math.cos(0.68 + a) * 20]; }
    // (a jump to the crowd's side, then a walk in)
    else if (t < 38) { const k = ease(seg(t, 30, 38)); p = [lerp(14, 4, k), 1.7, lerp(6, 2, k)]; look = [p[0] - 9.3, 1.2, p[2] - 3.7]; }
    else if (t < 42) { const k = ease(seg(t, 38, 42)), a = Math.PI * 2 * k + 4.33; p = [4, 1.7, 2]; look = [4 + Math.sin(a) * 10, 1.2, 2 + Math.cos(a) * 10]; }
    else if (t < 50) { const k = ease(seg(t, 42, 50)); p = [lerp(4, -10, k), 1.7, lerp(2, -8, k)]; look = [p[0] - 8.1, 1.2, p[2] - 5.8]; }
    // (a jump back to the start, then a rest)
    else { p = [0, 1.7, 16]; look = [0, 1.1, 0]; }
    return { p, look };
  };
}

async function runPage(browser, name, query) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  await page.addInitScript(recorder);
  await page.addInitScript(cameraScript);
  const url = `http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0${query ? `&${query}` : ''}`;
  const t0 = Date.now();
  await page.goto(url);
  for (;;) {
    const s = await page.evaluate(() => { const s = window.__street; return s ? { ready: s.state.ready, n: s.people.length } : null; }).catch(() => null);
    if (s && s.ready && s.n >= people) break;
    if (Date.now() - t0 > 1200000) throw new Error(`not ready in 20 min: ${JSON.stringify(s)}`);
    await page.waitForTimeout(500);
  }
  const readyS = (Date.now() - t0) / 1000;
  // (the methods timed, once a person has each part)
  const wrapped = await page.evaluate(() => {
    const s = window.__street, S = window.__stut, h = s.people.map((p) => p.h);
    const first = (f) => h.map(f).find((x) => x);
    let n = 0;
    n += S.wrap(Object.getPrototypeOf(h[0]), 'Human', ['see']);
    for (let p = Object.getPrototypeOf(h[0].figure); p && p !== Object.prototype && p.constructor.name !== 'Group' && p.constructor.name !== 'Object3D'; p = Object.getPrototypeOf(p)) n += S.wrap(p, 'Figure');
    const v = first((x) => x.view); if (v) n += S.wrap(Object.getPrototypeOf(v), 'View');
    const sh = first((x) => x.shoes); if (sh) n += S.wrap(Object.getPrototypeOf(sh), 'Shoes');
    const j = first((x) => x.jewels); if (j) n += S.wrap(Object.getPrototypeOf(j), 'Jewels');
    const hr = first((x) => x.figure.hair); if (hr) n += S.wrap(Object.getPrototypeOf(hr), 'Hair');
    const tw = first((x) => x.twins); if (tw) n += S.wrap(Object.getPrototypeOf(tw), 'Twins');
    n += S.wrap(Object.getPrototypeOf(h[0].kit.warmer), 'Warmer');
    n += S.wrap(Object.getPrototypeOf(s.ladder), 'Ladder');
    const fb = h[0].kit.farBodies; if (fb) n += S.wrap(Object.getPrototypeOf(fb), 'FarBodies');
    // (three's render and compile, by name only: their insides are the GL calls)
    const R = s.renderer;
    for (const k of ['render', 'compile', 'compileAsync']) {
      const f = R[k].bind(R), name = `three.${k}`;
      R[k] = function () {
        const fr = { name, child: 0 }; S.stack.push(fr); const t = performance.now();
        try { return f.apply(null, arguments); } finally { const dur = performance.now() - t; S.stack.pop(); const top = S.stack[S.stack.length - 1]; if (top) top.child += dur; else if (!S.inRaf) S.cur.out += dur; const e = S.cur.fn[name] ?? (S.cur.fn[name] = [0, 0, 0]); e[0]++; e[1] += dur - fr.child; e[2] += dur; }
      };
    }
    // (the draws a frame by what they draw: the first named object up from the mesh, the pass, the material's kind)
    {
      const rbd = R.renderBufferDirect.bind(R), cat = new WeakMap();
      const catOf = (o) => { let c = cat.get(o); if (c) return c; let x = o; while (x && !x.name) x = x.parent; c = x ? x.name : o.type; cat.set(o, c); return c; };
      R.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
        if (S.on) { const rt = R.getRenderTarget(), shadow = !!rt?.texture?.name?.endsWith('.shadowMap'); const k = `${shadow ? 'S ' : ''}${catOf(object)} ${material.type}`; S.cur.draws[k] = (S.cur.draws[k] ?? 0) + 1; }
        return rbd(camera, scene, geometry, material, object, group);
      };
    }
    // (a GPU timer, if this browser has one: EXT_disjoint_timer_query_webgl2)
    {
      const gl = R.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      S.gpuTimerHas = !!ext;
      if (ext) {
        const pend = [], free = [];
        S.gpuTimer = {
          begin(f) {
            for (let i = pend.length - 1; i >= 0; i--) {
              const [q, g] = pend[i];
              if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) continue;
              if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) g.gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
              pend.splice(i, 1); free.push(q);
            }
            const q = free.pop() ?? gl.createQuery();
            gl.beginQuery(ext.TIME_ELAPSED_EXT, q); pend.push([q, f]); f.q = true; return q;
          },
          end() { gl.endQuery(ext.TIME_ELAPSED_EXT); },
        };
      }
    }
    // (events: switches shown, sleeps, rouses)
    const who = (x) => s.people.findIndex((p) => p.h === x);
    S.hook['Human.applyForm'] = (self, a, dur) => S.cur.ev.push(`switch#${who(self)}>${a[0].to}${a[0].fit ? '+fit' : ''}${a[0].form ? '+form' : ''} ${dur.toFixed(1)}ms`);
    S.hook['Human.sleep'] = (self) => S.cur.ev.push(`sleep#${who(self)}`);
    S.hook['Human.rouse'] = (self) => S.cur.ev.push(`rouse#${who(self)}`);
    S.hook['Human.dropStand'] = (self) => S.cur.ev.push(`woke#${who(self)}`);
    // (who sends the big buffers and pictures: an attribute of 256 KB or more marked changed or set on a geometry, and
    // a picture set on a texture, named by the first of our own functions on the stack; their uploads land in the next
    // render)
    const T = s.THREE, BIG = 262144;
    const owner = () => {
      const st = new Error().stack.split('\n').slice(3);
      const l = st.find((x) => /\/(src|apps)\//.test(x) && !/stutter/.test(x)) ?? st[0] ?? '';
      const m = l.match(/at (?:new )?([\w$.<>]+) \(.*\/([\w.-]+?)\.ts/);
      return m ? `${m[1]}@${m[2]}` : l.trim().slice(3, 60);
    };
    const nu = Object.getOwnPropertyDescriptor(T.BufferAttribute.prototype, 'needsUpdate');
    Object.defineProperty(T.BufferAttribute.prototype, 'needsUpdate', {
      configurable: true, set(v) { if (v && S.on && this.array?.byteLength >= BIG) S.cur.ev.push(`mark ${owner()} ${(this.array.byteLength / 1048576).toFixed(2)}MB`); nu.set.call(this, v); },
    });
    const sa = T.BufferGeometry.prototype.setAttribute;
    // (only an attribute three has not met: one shared by several geometries is one buffer on the GPU)
    const met = new WeakSet();
    const meet = (name, a) => { if (!a || met.has(a)) return; met.add(a); if (S.on && a.array?.byteLength >= BIG) S.cur.ev.push(`new ${name} ${owner()} ${(a.array.byteLength / 1048576).toFixed(2)}MB`); };
    T.BufferGeometry.prototype.setAttribute = function (name, a) { meet(name, a); return sa.call(this, name, a); };
    const si = T.BufferGeometry.prototype.setIndex;
    T.BufferGeometry.prototype.setIndex = function (a) { meet('index', a); return si.call(this, a); };
    // (those already on show met before the timing starts)
    s.scene.traverse((o) => { const g = o.geometry; if (!g) return; for (const a of Object.values(g.attributes)) met.add(a); if (g.index) met.add(g.index); });
    const tu = Object.getOwnPropertyDescriptor(T.Texture.prototype, 'needsUpdate');
    Object.defineProperty(T.Texture.prototype, 'needsUpdate', {
      configurable: true, set(v) { if (v && S.on) { const im = this.image, px = im?.width && im?.height ? im.width * im.height * (im.depth ?? 1) : 0; if (px * 4 >= BIG) S.cur.ev.push(`texmark ${owner()} ${im.width}x${im.height}${im.depth ? 'x' + im.depth : ''}`); } tu.set.call(this, v); },
    });
    return n;
  });
  await page.waitForTimeout(settle);
  const running = page.evaluate(async (secs) => {
    const s = window.__street, S = window.__stut, cam = s.camera, ctl = s.controls;
    const upd = ctl.update.bind(ctl);
    let t0 = -1;
    ctl.update = () => {
      const t = t0 < 0 ? 0 : (performance.now() - t0) / 1000;
      const c = window.__camAt(t);
      cam.position.set(c.p[0], c.p[1], c.p[2]);
      ctl.target.set(c.look[0], c.look[1], c.look[2]);
      cam.lookAt(ctl.target);
      cam.updateMatrixWorld();
      return false;
    };
    // (the first second placed and let settle unrecorded, then recorded)
    await new Promise((ok) => setTimeout(ok, 1000));
    t0 = performance.now();
    S.frames.length = 0;
    S.on = true;
    const levelsEvery = setInterval(() => { S.cur.levels = s.people.map((p) => p.h.ladderLevel).join(''); }, 500);
    await new Promise((ok) => setTimeout(ok, secs * 1000));
    S.on = false;
    clearInterval(levelsEvery);
    ctl.update = upd;
    return { frames: S.frames, people: s.people.length, levels: s.people.map((p) => p.h.ladderLevel) };
  }, secs).catch((e) => ({ error: String(e) }));
  // (--trace=a-b: a Chrome trace from a to b seconds into the camera's minute: the main thread's tasks, GC, GL waits)
  let trace = null;
  if (traceWin) {
    const cdp = await page.context().newCDPSession(page), events = [];
    cdp.on('Tracing.dataCollected', (e) => { for (const x of e.value) events.push(x); });
    const done = new Promise((ok) => cdp.once('Tracing.tracingComplete', ok));
    await new Promise((ok) => setTimeout(ok, 1000 + traceWin[0] * 1000));
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'v8.execute', 'disabled-by-default-v8.gc', 'blink.user_timing', 'gpu', 'toplevel', 'disabled-by-default-devtools.timeline.frame', 'gpu.angle', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.decoder', 'gpu.service', 'viz'] } });
    await new Promise((ok) => setTimeout(ok, (traceWin[1] - traceWin[0]) * 1000));
    await cdp.send('Tracing.end');
    await done;
    trace = traceSummary(events);
    if (trace) trace.gpu = traceSummary.gpu;
    writeFileSync(`${out}stutter-${tag}-${name}-trace.json`, JSON.stringify(events));
  }
  const got = await running;
  await page.close();
  return { name, query, readyS, wrapped, errors: errors.slice(0, 20), trace, ...got };
}

/** a trace's main-thread tasks over 12 ms, each with what took its time (functions, GC, GL calls), biggest first; and
 *  the GPU process's main thread's busy time in the same span */
function traceSummary(ev) {
  const main = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && ev.some((x) => x.pid === e.pid && x.tid === e.tid && x.name === 'FunctionCall'));
  if (!main) return null;
  const on = ev.filter((e) => e.pid === main.pid && e.tid === main.tid && e.ph === 'X' && e.dur);
  const gpuT = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrGpuMain');
  const gpuOn = gpuT ? ev.filter((e) => e.pid === gpuT.pid && e.tid === gpuT.tid && e.ph === 'X' && e.dur && (e.name === 'ThreadControllerImpl::RunTask' || e.name === 'RunTask')) : [];
  const tasks = on.filter((e) => (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && e.dur > 12000).sort((a, b) => b.dur - a.dur).slice(0, 25);
  const t0 = Math.min(...on.map((e) => e.ts));
  // (the GPU process's own long tasks, with what is inside them: a frame the page was idle in waited for these)
  if (gpuT) {
    const gAll = ev.filter((e) => e.pid === gpuT.pid && e.tid === gpuT.tid && e.ph === 'X' && e.dur);
    const gLong = gpuOn.filter((e) => e.dur > 8000).sort((a, b) => b.dur - a.dur).slice(0, 25);
    traceSummary.gpu = gLong.map((t) => {
      const by = new Map();
      for (const e of gAll) if (e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur) by.set(e.name, (by.get(e.name) ?? 0) + e.dur);
      return { at: +((t.ts - t0) / 1e6).toFixed(3), ms: +(t.dur / 1000).toFixed(1), top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, d]) => `${k} ${(d / 1000).toFixed(1)}`) };
    });
  }
  return tasks.map((t) => {
    const inside = on.filter((e) => e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur);
    const by = new Map();
    for (const e of inside) {
      const k = e.name + (e.args?.data?.functionName ? ' ' + e.args.data.functionName : '') + (e.args?.data?.url ? ' ' + String(e.args.data.url).split('/').pop().split('?')[0].slice(0, 40) : '') + (e.args?.data?.type ? ' ' + e.args.data.type : '');
      by.set(k, (by.get(k) ?? 0) + e.dur);
    }
    const gpuBusy = gpuOn.reduce((a, g) => a + Math.max(0, Math.min(g.ts + g.dur, t.ts + t.dur) - Math.max(g.ts, t.ts)), 0);
    return { at: +((t.ts - t0) / 1e6).toFixed(3), ms: +(t.dur / 1000).toFixed(1), gpuBusyMs: +(gpuBusy / 1000).toFixed(1),
      top: [...by].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, d]) => `${k} ${(d / 1000).toFixed(1)}`) };
  });
}

/** what the long frames had in them, against all frames */
function analyse(r) {
  const F = r.frames.filter((f) => f.ts - r.frames[0].ts > 2000);
  const ivs = F.map((f) => f.iv).sort((a, b) => a - b);
  const q = (p) => +ivs[Math.min(ivs.length - 1, Math.floor(ivs.length * p))].toFixed(2);
  const long = F.filter((f) => f.iv > 16.7);
  const mins = (F[F.length - 1].ts - F[0].ts) / 60000;
  const sumBy = (fs, pick) => { const m = new Map(); for (const f of fs) for (const [k, v] of pick(f)) m.set(k, (m.get(k) ?? 0) + v); return m; };
  const self = (f) => [...Object.entries(f.fn).map(([k, e]) => [k, e[1]]), ...Object.entries(f.gl).map(([k, e]) => [`gl ${k}`, e[1]])];
  const allBy = sumBy(F, self), longBy = sumBy(long, self);
  const causes = [...longBy].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, ms]) => ({ k, longMs: +(ms / Math.max(1, long.length)).toFixed(2), allMs: +((allBy.get(k) ?? 0) / F.length).toFixed(2) }));
  const top = [...long].sort((a, b) => b.iv - a.iv).slice(0, 25).map((f) => ({
    at: +((f.ts - F[0].ts) / 1000).toFixed(2), iv: +f.iv.toFixed(1), cb: +f.cb.toFixed(1), out: +f.out.toFixed(1), heapMB: +(f.heap / 1048576).toFixed(0), links: f.links,
    top: self(f).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, ms]) => `${k} ${ms.toFixed(1)}`),
    up: Object.entries(f.gl).filter(([, e]) => e[2] > 0).sort((a, b) => b[1][2] - a[1][2]).slice(0, 4).map(([k, e]) => `${k} ${e[0]}x ${(e[2] / 1048576).toFixed(2)}MB ${e[1].toFixed(1)}ms`),
    gpu: f.gpu != null ? +f.gpu.toFixed(1) : null, calls: callsOf(f), ev: f.ev.slice(0, 24), wait: +f.wait.toFixed(1), texMB: +(f.texB / 1048576).toFixed(2), bufMB: +(f.bufB / 1048576).toFixed(2),
  }));
  const gcs = F.filter((f, i) => i > 0 && F[i - 1].heap - f.heap > 4 * 1048576).length;
  const sw = F.reduce((a, f) => a + f.ev.filter((e) => e.startsWith('switch')).length, 0);
  const longWithSwitch = long.filter((f) => f.ev.some((e) => e.startsWith('switch'))).length;
  const work = (f) => f.cb + f.out;
  // (each long frame by what it was: waiting in a GL call (the GPU process behind), the main thread's own work, or
  // neither (the interval long with the page idle: the GPU or the compositor))
  const kinds = { wait: 0, work: 0, idle: 0 };
  for (const f of long) { const w = work(f), own = w - f.wait; if (f.wait > 0.5 * (f.iv - 16.7) && f.wait > 4) kinds.wait++; else if (own > 16.7 || own > 0.6 * f.iv) kinds.work++; else kinds.idle++; }
  // (what went up in the long frames and the three frames before each, against all frames)
  const idx = new Map(F.map((f, i) => [f, i]));
  const before = (f, k) => { const i = idx.get(f); let t = 0; for (let j = Math.max(0, i - 3); j <= i; j++) t += F[j][k]; return t / 4; };
  const meanOf = (fs, g) => fs.length ? +(fs.reduce((a, f) => a + g(f), 0) / fs.length / 1048576).toFixed(2) : 0;
  // (who marked the big buffers and pictures: all frames, and the long frames with the one before each)
  const senders = {};
  const addSend = (f, k2) => { for (const e of f.ev) { const m = e.match(/^(mark|new \w+|texmark) (\S+) ([\d.]+)MB$/) ?? e.match(/^(texmark) (\S+) (\S+)$/); if (!m) continue; const key = `${m[1]} ${m[2]}`; const o = senders[key] ?? (senders[key] = { n: 0, mb: 0, longN: 0, longMb: 0 }); const mb = parseFloat(m[3]) || 0; if (k2) { o.longN++; o.longMb += mb; } else { o.n++; o.mb += mb; } } };
  for (const f of F) addSend(f, false);
  for (const f of long) { addSend(f, true); const i = idx.get(f); if (i > 0) addSend(F[i - 1], true); }
  for (const o of Object.values(senders)) { o.mb = +o.mb.toFixed(1); o.longMb = +o.longMb.toFixed(1); }
  // (the GL calls a frame sent, by kind: what the GPU process has to get through for it)
  function callsOf(f) { const o = { all: 0, draw: 0, uni: 0, buf: 0, tex: 0, bind: 0, prog: 0 }; for (const [k, v] of Object.entries(f.gl)) { const n = v[0], c = k.split('@')[0]; o.all += n; if (c.startsWith('draw')) o.draw += n; else if (c.startsWith('uniform')) o.uni += n; else if (c.startsWith('buffer')) o.buf += n; else if (c.startsWith('tex')) o.tex += n; else if (c === 'bindTexture' || c === 'bindFramebuffer') o.bind += n; else if (c === 'useProgram') o.prog += n; } return o; };
  const medCalls = (fs) => { if (!fs.length) return null; const cs = fs.map(callsOf), o = {}; for (const k of Object.keys(cs[0])) { const v = cs.map((c) => c[k]).sort((a, b) => a - b); o[k] = v[Math.floor(v.length / 2)]; } return o; };
  const calls = { all: medCalls(F), long: medCalls(long) };
  // (the draws by what they draw: a frame's mean, all frames and the long ones)
  const drawsBy = {};
  for (const [fs, k2] of [[F, 'all'], [long, 'long']]) for (const f of fs) for (const [k, n] of Object.entries(f.draws ?? {})) { const o = drawsBy[k] ?? (drawsBy[k] = { all: 0, long: 0 }); o[k2] += n / fs.length; }
  for (const o of Object.values(drawsBy)) { o.all = +o.all.toFixed(1); o.long = +o.long.toFixed(1); }
  // (the pictures sent, by how: an <img>, a bitmap, bytes; a count, MB, the page's ms in the call and its worst)
  const pics = {};
  for (const f of F) for (const e of f.ev) { const m = e.match(/^(tex\w+) (img|bitmap|bytes)\S* .*?([\d.]+)MB ([\d.]+)ms$/); if (!m) continue; const k = `${m[1]} ${m[2]}`, o = pics[k] ?? (pics[k] = { n: 0, mb: 0, ms: 0, worst: 0 }); o.n++; o.mb += +m[3]; o.ms += +m[4]; o.worst = Math.max(o.worst, +m[4]); }
  for (const o of Object.values(pics)) { o.mb = +o.mb.toFixed(1); o.ms = +o.ms.toFixed(1); }
  // (every frame in short: [s into the minute, interval, GPU ms, page ms, GL calls, draws, switches, upload KB])
  const s0 = r.frames[0].ts;
  const series = F.map((f) => [+((f.ts - s0) / 1000).toFixed(2), +f.iv.toFixed(1), f.gpu != null ? +f.gpu.toFixed(1) : -1, +(f.cb + f.out).toFixed(1), callsOf(f).all,
    Object.values(f.draws ?? {}).reduce((a, n) => a + n, 0), f.ev.filter((e) => e.startsWith('switch')).length, Math.round((f.texB + f.bufB) / 1024)]);
  // (the GPU's own time a frame, where the browser timed it)
  const gq = F.filter((f) => f.gpu != null).map((f) => f.gpu).sort((x, y) => x - y), gl = long.filter((f) => f.gpu != null);
  const gpu = gq.length ? { n: gq.length, p50: +gq[Math.floor(gq.length / 2)].toFixed(2), p99: +gq[Math.floor(gq.length * 0.99)].toFixed(2), longMean: gl.length ? +(gl.reduce((a, f) => a + f.gpu, 0) / gl.length).toFixed(2) : null, over16: gq.filter((x) => x > 16.7).length } : null;
  const uploads = { texLongMB: meanOf(long, (f) => before(f, 'texB')), texAllMB: meanOf(F, (f) => f.texB), bufLongMB: meanOf(long, (f) => before(f, 'bufB')), bufAllMB: meanOf(F, (f) => f.bufB) };
  return { frames: F.length, mins: +mins.toFixed(2), p50: q(0.5), p99: q(0.99), worst: +ivs[ivs.length - 1].toFixed(1), over16: long.length, over16PerMin: +(long.length / mins).toFixed(1),
    over33: F.filter((f) => f.iv > 33.3).length, workP50: +[...F.map(work)].sort((a, b) => a - b)[F.length >> 1].toFixed(2), cbP50: +[...F.map((f) => f.cb)].sort((a, b) => a - b)[F.length >> 1].toFixed(2),
    switches: sw, longWithSwitch, heapDrops4MB: gcs, links: F.reduce((a, f) => a + f.links, 0), kinds, gpu, calls, drawsBy, uploads, pics, senders, causes, top, series };
}

const browser = await launchGpuBrowser({ uncapped: !vsync });
const results = [];
try {
  for (const name of order) {
    const r = await runPage(browser, name, variants[name]);
    if (r.error) { console.log(name, 'failed:', r.error, r.errors); results.push({ name, error: r.error }); continue; }
    const a = analyse(r);
    results.push({ name, query: r.query, readyS: r.readyS, wrapped: r.wrapped, errors: r.errors, levels: r.levels.join(""), ...a, trace: r.trace, traceGpu: r.trace?.gpu, raw: argv.includes('--raw') ? r.frames : undefined });
    if (r.trace) for (const t of r.trace.slice(0, 12)) console.log(`  trace task ${t.ms} ms at ${t.at} s (GPU main busy ${t.gpuBusyMs}): ${t.top.join(' | ')}`);
    if (r.trace?.gpu) for (const t of r.trace.gpu.slice(0, 12)) console.log(`  gpu task ${t.ms} ms at ${t.at} s: ${t.top.join(' | ')}`);
    console.log(`${name} (${r.query || 'as is'}): ready ${r.readyS.toFixed(0)} s, ${a.frames} frames, p50 ${a.p50} p99 ${a.p99} worst ${a.worst} ms, over 16.7: ${a.over16} (${a.over16PerMin}/min), over 33.3: ${a.over33}, work p50 ${a.workP50} ms, switches ${a.switches} (${a.longWithSwitch} long frames with one), heap drops ${a.heapDrops4MB}, links ${a.links}, errors ${r.errors.length}; long frames: ${JSON.stringify(a.kinds)}, gpu ${JSON.stringify(a.gpu)}, GL calls (median frame / long) ${JSON.stringify(a.calls)}, uploads (MB a frame, the 4 to a long one / all) ${JSON.stringify(a.uploads)}, pictures ${JSON.stringify(a.pics)}`);
  }
} finally {
  await browser.close();
  await server.close();
}
writeFileSync(`${out}stutter-${tag}.json`, JSON.stringify({ people, secs, vsync, order, variants, results }, null, 1));
for (const n of names) {
  const rs = results.filter((r) => r.name === n && !r.error);
  if (!rs.length) continue;
  const med = (k) => { const xs = rs.map((r) => r[k]).sort((a, b) => a - b); return xs[xs.length >> 1]; };
  console.log(`== ${n}: pages ${rs.length}, p50 ${med('p50')}, p99 ${med('p99')}, worst ${med('worst')}, over16/min ${med('over16PerMin')}, over33 ${med('over33')}, work p50 ${med('workP50')}`);
}
console.log(`written ${out}stutter-${tag}.json`);
