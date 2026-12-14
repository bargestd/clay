// the main thread's render time with a part of every person shown and hidden, in blocks of frames alternated in ONE
// page (the machine's drift falls on both): what the part's draws cost. --part=shoes|small|jewels|layer
// node toggleab.mjs --q=<query> [--part=shoes] [--people=60] [--blocks=20] [--frames=30] [--port=4316]
// --part=face: the faces ticked by the half-pixel rule (FACE.px 0.5) or by the ladder's rung alone (0), timed on the
// whole frame's main thread (update and render); --part=expruni: the expression uniforms (uExprW, the eyes', the seal's)
// sent at every draw or not (the picture is wrong in the off blocks; only the sending's cost is read)
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const { createServer } = await import(ROOT + 'node_modules/vite/dist/node/index.js');
const argv = process.argv.slice(2);
const opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const q = opt('q', ''), part = opt('part', 'shoes'), people = Number(opt('people', '60')), blocks = Number(opt('blocks', '20')), frames = Number(opt('frames', '30')), port = Number(opt('port', '4316'));
process.env.HMR = '0';
const server = await createServer({ configFile: ROOT + 'tools/vite.human.config.ts', configLoader: 'native', logLevel: 'warn', server: { port, host: '127.0.0.1', strictPort: true, hmr: false } });
await server.listen();
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  // (--part=expruni: the context's uniform locations tagged with their names as three.js asks for them, and the
  // expression ones' sends dropped while window.__skipExpr is set)
  if (part === 'expruni') await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      const gl = get.call(this, kind, o);
      if (!gl || kind !== 'webgl2' || gl.__tagged) return gl;
      gl.__tagged = true;
      const loc = gl.getUniformLocation.bind(gl);
      gl.getUniformLocation = (p, n) => { const l = loc(p, n); if (l && /^u(Expr|Eye|Seal)/.test(n)) l.__expr = true; return l; };
      for (const f of ['uniform1fv', 'uniform3fv', 'uniform4fv', 'uniform1f', 'uniformMatrix3fv']) {
        const g = gl[f].bind(gl);
        gl[f] = (l, ...a) => { if (window.__skipExpr && l && l.__expr) return; g(l, ...a); };
      }
      return gl;
    };
  });
  await page.goto(`http://127.0.0.1:${port}/street-life.html?panel=0&people=${people}&level=ladder&seed=7&sounds=0&${q}`, { timeout: 900000 });
  for (;;) { const ok = await page.evaluate((n) => { const s = window.__street; return s && s.state.ready && s.people.length >= n; }, people).catch(() => false); if (ok) break; await page.waitForTimeout(500); }
  await page.waitForTimeout(6000);
  const r = await page.evaluate(async ([part, blocks, frames]) => {
    const s = window.__street, R = s.renderer, render = R.render.bind(R);
    let t = 0, draws = 0;
    R.render = (sc, cam) => { const a = performance.now(); render(sc, cam); t = performance.now() - a; draws = R.info.render.calls; };
    // (--part=face: the whole frame's main thread, the people's update with the render, from the page's own log)
    const whole = part === 'face', faceSet = (on) => { s.FACE.px = on ? 0.5 : 0; };
    let ticks = 0;
    if (whole) for (const p of s.people) { const f = p.h.faceTicked.bind(p.h); p.h.faceTicked = (r) => { const v = f(r); if (v) ticks++; return v; }; }
    const tOn = [], tOff = [];
    // (the people held: no level switches or poses change what is drawn between blocks)
    s.ladder.pick = () => {};
    const objs = () => s.people.flatMap((p) => {
      const h = p.h;
      // (the pair's mesh: its group is made visible again at every pose by place())
      if (part === 'shoes') return h.shoes?.shoe ? [h.shoes.shoe.mesh] : [];
      if (part === 'jewels') return h.jewels ? [h.jewels.group] : [];
      if (part === 'layer') return [h.figure.baseMesh];
      return [];
    });
    // (--part=shoeskel: the pairs drawn both ways, their skeletons updated (and bone textures sent) each frame or not)
    const skel = part === 'shoeskel', sks = skel ? s.people.flatMap((p) => p.h.shoes?.shoe ? [p.h.shoes.shoe.mesh.skeleton] : []) : [];
    const ups = sks.map((k) => k.update), noop = () => {};
    // (--part=small: the base layers' and the jewellery's shadows cast or not, as SMALL_SHADOWS does, at the levels that
    // cast (L2 and L3: the people's own castsNow), drawn on the screen both ways)
    const small = part === 'small', smalls = small ? s.people.filter((p) => p.h.castsNow && p.h.ladderLevel >= 2).map((p) => p.h) : [];
    if (small) { const casting = (on) => { for (const h of smalls) { h.figure.baseMesh.castShadow = on; h.jewels?.castShadows(on); } }; window.__cast = casting; }
    // (--part=twins: the people's meshes cast through their shadow twins or by three's draw a group)
    const twins = part === 'twins', tws = twins ? s.people.flatMap((p) => p.h.twins ? [p.h.twins] : []) : [];
    const frames0 = tws.map((t) => t.frame);
    if (twins) window.__twins = (on) => tws.forEach((tw, i) => {
      if (on) { tw.frame = frames0[i]; tw.frame(); return; }
      tw.frame = () => {};
      for (const [m, t] of tw.twins) { t.castShadow = false; m.castShadow = t.wanted; }
    });
    const set = (on) => { if (whole) { faceSet(on); return; } if (part === 'expruni') { window.__skipExpr = !on; return; } if (twins) { window.__twins(on); return; } if (small) { window.__cast(on); return; } if (skel) { sks.forEach((k, i) => { k.update = on ? ups[i] : noop; }); return; } for (const o of objs()) o.visible = on; };
    const was = objs().map((o) => o.visible);
    const frame = () => new Promise((ok) => requestAnimationFrame(() => ok()));
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    const on = [], off = [], dOn = [], dOff = [];
    for (let b = 0; b < blocks; b++) {
      for (const shown of (b & 1 ? [false, true] : [true, false])) {
        if (shown) { if (skel || small || twins || whole || part === 'expruni') set(true); else objs().forEach((o, i) => { o.visible = was[i]; }); } else set(false);
        await frame(); await frame();
        const ts = []; ticks = 0;
        for (let f = 0; f < frames; f++) { await frame(); ts.push(whole ? s.cpuLog.update.at(-1) + s.cpuLog.render.at(-1) : t); }
        (shown ? on : off).push(med(ts)); (shown ? dOn : dOff).push(draws); (shown ? tOn : tOff).push(ticks / frames);
      }
    }
    objs().forEach((o, i) => { o.visible = was[i]; });
    return { on: med(on), off: med(off), dOn: med(dOn), dOff: med(dOff), pairs: on.map((x, i) => +(x - off[i]).toFixed(3)), faces: whole ? [med(tOn), med(tOff)] : null };
  }, [part, blocks, frames]);
  const d = r.on - r.off, n = r.dOn - r.dOff;
  if (r.faces) console.log(`faces ticked a frame: ${r.faces[0].toFixed(1)} with the rule, ${r.faces[1].toFixed(1)} by the rung alone`);
  console.log(`${q || '(no query)'} part ${part}: render ${r.on.toFixed(3)} ms shown, ${r.off.toFixed(3)} hidden: ${d.toFixed(3)} ms for ${n} draws (${n ? (1000 * d / n).toFixed(1) : '-'} µs a draw); median of block pairs ${[...r.pairs].sort((a, b) => a - b)[r.pairs.length >> 1]} ms`);
} finally { await browser.close(); await server.close(); }
