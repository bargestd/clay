// Which of the street's cars show, one by one, asked of the graphics card in the page (any preset), and whether the ones
// drawn are all that show (Quality.lifeCull):
//   await import('/tools/occlusion/carcheck.js?t=' + Date.now()); await __cars.census();
// tools/occlusion/cars.mjs and carwatch.mjs drive it. Measurement only: nothing here is part of the game.
//
// One frame of the game's own main pass is taken with the cars left out until everything else is drawn (a mesh of no size,
// drawn last, says when). Then each car is drawn alone, with its own mesh, material and place, into nothing (no colour, no
// depth written), twice: once with the depth test off (does any of it fall in the picture?) and once with it on (does any of
// it show in front of the city?). An occlusion query a draw answers yes or no: no box, no margin, no guess. The same for the
// shadows each car throws, its windows, its driver. So `inView` and `shows` are the truth a cull is held against.
//
// With Quality.lifeCull on, every record of every group is asked, not only the ones the game drew that frame, and each
// answer says whether it was drawn: one that shows and was not drawn is a fault.
//
// One thing is not: a shadow far away that shines through a wall. The shadows are drawn with a depth offset that grows with
// the slant the ground is seen at (src/npc/materials.ts castMaterial), and seen edge on, hundreds of metres off, that brings a
// pixel of one in front of a wall it lies behind. So a shadow that shows and was not drawn is asked once more with a small
// offset that does not grow (64 of the depth's own steps: 4 mm at 50 m, 10 m at 500 m): one that is gone then was behind something, and
// is counted apart (`shone`).
window.__cars = await (async () => {
  const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js\?/.test(n)));
  const { H, B, C, BINS, N_MODEL, N_ROLE } = await import('/src/npc/layout.ts');
  // (the solid walls the street's simulation has: Quality.lifeCull 2)
  const walls = await import('/src/render/solidWalls.ts').then((m) => m.solidWalls, () => null);
  const A = window.__accra, life = A.life;
  let scene = life.group;
  while (scene.parent) scene = scene.parent;
  const frame = () => new Promise((r) => requestAnimationFrame(r));
  let R = null, cam = null;
  const g0 = new THREE.BufferGeometry();
  g0.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
  const last = new THREE.Mesh(g0, new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, colorWrite: false }));
  last.name = 'cars_last';
  last.frustumCulled = false;
  last.renderOrder = 1e7;
  last.layers.mask = life.group.children[0].layers.mask;
  last.onBeforeRender = (r, s, c) => { R ??= r; if (c.isPerspectiveCamera && c.far > 20000 && Math.abs(c.aspect - innerWidth / innerHeight) < 0.02) cam ??= c; };
  scene.add(last);
  for (let i = 0; i < 90 && !(R && cam); i++) await frame();
  if (!R || !cam) throw new Error('the main camera was not seen drawing');
  const gl = R.getContext(), draw0 = R.renderBufferDirect;

  /** triangles of the shared far mesh that are each role's own (it holds every role's model; the shader hides the others) */
  const ownOf = (geo) => {
    const pm = geo.getAttribute('aPM').array, ix = geo.index.array, n = new Array(N_MODEL).fill(0);
    for (let i = 0; i < ix.length; i += 3) n[pm[ix[i] * 2 + 1]]++;
    return n;
  };
  const triOf = (geo) => { const n = geo.index ? geo.index.count : geo.attributes.position.count; return Math.max(0, Math.min(n, geo.drawRange.start + geo.drawRange.count) - geo.drawRange.start) / 3; };

  // ---- every group whole for a frame, and what the game itself would have drawn of it (Quality.lifeCull: life.ts cut)
  const culls = !!life.culls;
  /** Quality.lifeCull: is this group read through a list of records (the shadows)? */
  const listed = (g) => culls && g.at >= C.cast;
  let whole = false;
  const cut0 = culls ? Object.getPrototypeOf(life).cut : null;
  /** faults put in on purpose (`plant('life_vehcast_1', 5)`: five more of that group left out than the game leaves out), to see the checks find them */
  const planted = new Map(), plant = (name, k) => { const g = life.groups.find((e) => e.mesh.name === name); if (!g) throw new Error(`no ${name}`); if (k) planted.set(g, k); else planted.delete(g); life.fresh = true; };
  if (culls) life.cut = function () {
    if (planted.size) this.fresh = true;
    if (whole) this.fresh = true;
    cut0.call(this);
    if (planted.size && !this.whole) for (const [g, k] of planted) { g.geom.instanceCount = Math.max(0, g.geom.instanceCount - k); g.mesh.visible = g.geom.instanceCount > 0 && !g.off; }
    if (!whole) return;
    for (const g of this.groups) if (g.by >= 0) { g.cutN = g.geom.instanceCount; g.geom.instanceCount = g.n; g.mesh.visible = g.n > 0 && !g.off; }
    for (const c of this.repeats) for (const m of c.c) m.visible = c.g.mesh.visible;
  };

  /** every draw of one frame by name: triangles and draws (digits in names become #), as count-by-name.mjs counts them */
  async function byName(split = false) {
    const sum = {}, calls = {};
    let on = false;
    R.renderBufferDirect = function (c, sc, geo, mat, obj, group) {
      const b = R.info.render.triangles;
      draw0.call(R, c, sc, geo, mat, obj, group);
      if (!on) return;
      let p = obj, n = obj.name;
      for (let k = 0; k < 3 && !n && p.parent; k++) { p = p.parent; n = p.name; }
      n = n || mat.name || obj.type;
      if (!split) n = n.replace(/[0-9][0-9_.,-]*/g, '#');
      sum[n] = (sum[n] ?? 0) + R.info.render.triangles - b;
      calls[n] = (calls[n] ?? 0) + 1;
    };
    await frame(); on = true; await frame(); on = false;
    R.renderBufferDirect = draw0;
    return Object.fromEntries(Object.entries(sum).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, [v, calls[k]]]));
  }

  /** the snapshot with a texel a vehicle record added, which holds that record's place: a listed group's draw of one
   *  instance starts there (its shader reads the record's place out of the texel it starts at) */
  const tex2 = { t: null, rows: 0 };
  function withPlaces(f) {
    const n = f[H.vehRun + 1], run = f[H.vehRun], rows0 = f.length / 1024, rows = rows0 + Math.ceil(n / 256);
    if (!tex2.t || tex2.rows < rows) {
      tex2.t?.dispose();
      tex2.rows = rows + 1;
      tex2.t = new THREE.DataTexture(new Float32Array(tex2.rows * 1024), 256, tex2.rows, THREE.RGBAFormat, THREE.FloatType);
      tex2.t.minFilter = tex2.t.magFilter = THREE.NearestFilter;
      tex2.t.generateMipmaps = false;
    }
    const d = tex2.t.image.data;
    d.set(f);
    for (let i = 0; i < n; i++) d[f.length + i * 4] = run + i * 3;
    tex2.t.needsUpdate = true;
    return (rec) => f.length / 4 + (rec - run) / 3;
  }

  /** the held draws of a frame asked instance by instance (`tests`: with the depth test off, on, or both) */
  function replay(held, tests) {
    const asked = [];
    const mask = gl.getParameter(gl.COLOR_WRITEMASK), dw = gl.getParameter(gl.DEPTH_WRITEMASK), dt = gl.isEnabled(gl.DEPTH_TEST), st = gl.isEnabled(gl.STENCIL_TEST);
    // (a copy: the buffer goes back to the worker with a later step, before the answers are in)
    const snap = life.kit.snapshot().slice(), alpha = life.kit.u.uAlpha.value, uLife = life.kit.u.uLife, own = uLife.value;
    asked.snap = snap; asked.alpha = alpha; asked.bin = life.bin;
    let place = null;
    if (held.some(([, , , , obj]) => { const g = life.groups.find((x) => x.mesh === obj); return g && listed(g); })) { place = withPlaces(snap); uLife.value = tex2.t; }
    for (const [c, sc, geo, mat, obj, group] of held) {
      const g = life.groups.find((x) => x.mesh === obj);
      if (!g || (g.cast && !life.sunny)) continue;                 // (what the sun casts, with no sun: nothing to see)
      const n = geo.instanceCount, start = g.start.array[0], sent = whole && g.by >= 0 ? g.cutN : n;
      geo.instanceCount = 0;                                       // (three sets everything up and draws nothing)
      draw0.call(R, c, sc, geo, mat, obj, group);
      geo.instanceCount = n;
      const dt1 = gl.isEnabled(gl.DEPTH_TEST), st1 = gl.isEnabled(gl.STENCIL_TEST), dw1 = gl.getParameter(gl.DEPTH_WRITEMASK), cm1 = gl.getParameter(gl.COLOR_WRITEMASK);
      gl.colorMask(false, false, false, false); gl.depthMask(false); gl.disable(gl.STENCIL_TEST);
      const prog = gl.getParameter(gl.CURRENT_PROGRAM), loc = gl.getAttribLocation(prog, 'aStart');
      const ix = geo.index, type = ix.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, bpe = ix.array.BYTES_PER_ELEMENT;
      const from = geo.drawRange.start, count = Math.min(ix.count, from + geo.drawRange.count) - from;
      gl.disableVertexAttribArray(loc);
      const list = listed(g);
      for (let i = 0; i < n; i++) {
        const rec = list ? snap[start * 4 + i] : start + i * g.texels;
        gl.vertexAttrib1f(loc, list ? place(rec) : rec);
        const qs = [];
        for (const test of tests) {
          if (test) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
          const q = gl.createQuery();
          gl.beginQuery(gl.ANY_SAMPLES_PASSED, q);
          gl.drawElementsInstanced(gl.TRIANGLES, count, type, from * bpe, 1);
          gl.endQuery(gl.ANY_SAMPLES_PASSED);
          qs.push(q);
        }
        let flat = null;
        if (i >= sent && mat.polygonOffset && mat.polygonOffsetFactor !== 0 && tests.includes(true)) {
          flat = gl.createQuery();
          gl.enable(gl.DEPTH_TEST);
          gl.polygonOffset(0, 64 * Math.sign(mat.polygonOffsetUnits || -1));
          gl.beginQuery(gl.ANY_SAMPLES_PASSED, flat);
          gl.drawElementsInstanced(gl.TRIANGLES, count, type, from * bpe, 1);
          gl.endQuery(gl.ANY_SAMPLES_PASSED);
          gl.polygonOffset(mat.polygonOffsetFactor, mat.polygonOffsetUnits);
        }
        asked.push({ name: obj.name, rec, i, n, sent: i < sent, tri: count / 3, qs, flat });
      }
      gl.enableVertexAttribArray(loc);
      if (dt1) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      if (st1) gl.enable(gl.STENCIL_TEST); else gl.disable(gl.STENCIL_TEST);
      gl.depthMask(dw1); gl.colorMask(...cm1);
    }
    uLife.value = own;
    gl.colorMask(...mask); gl.depthMask(dw);
    if (dt) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
    if (st) gl.enable(gl.STENCIL_TEST); else gl.disable(gl.STENCIL_TEST);
    return asked;
  }
  /** the answers, once the card has them; `now`: only if they are all there (else null) */
  async function answers(asked, tests, now = false) {
    if (now && asked.length && !gl.getQueryParameter(asked[asked.length - 1].qs[tests.length - 1], gl.QUERY_RESULT_AVAILABLE)) return null;
    for (const a of asked) {
      for (let k = 0; k < tests.length; k++) {
        for (let t = 0; t < 400 && !gl.getQueryParameter(a.qs[k], gl.QUERY_RESULT_AVAILABLE); t++) await frame();
        a[tests[k] ? 'shows' : 'inView'] = !!gl.getQueryParameter(a.qs[k], gl.QUERY_RESULT);
        gl.deleteQuery(a.qs[k]);
      }
      if (a.flat) {
        for (let t = 0; t < 400 && !gl.getQueryParameter(a.flat, gl.QUERY_RESULT_AVAILABLE); t++) await frame();
        a.shone = a.shows && !gl.getQueryParameter(a.flat, gl.QUERY_RESULT);
        gl.deleteQuery(a.flat);
      }
      delete a.qs; delete a.flat;
    }
    return asked;
  }

  /** the draws of `re` in one frame's main pass, asked instance by instance, all of each group; `out`: they are left out of
   *  the depth the others are tested against (true), or drawn as they are (false) */
  async function ask(re, { out = true, tests = [false, true] } = {}) {
    const held = [];
    let asked = null;
    whole = culls;
    // (the frame before the one asked: the groups made whole)
    await frame();
    R.renderBufferDirect = function (c, sc, geo, mat, obj, group) {
      if (c !== cam || asked) return draw0.call(R, c, sc, geo, mat, obj, group);
      if (obj === last) { if (held.length) asked = replay(held, tests); return undefined; }
      if (re.test(obj.name)) { held.push([c, sc, geo, mat, obj, group]); if (out) return undefined; }
      return draw0.call(R, c, sc, geo, mat, obj, group);
    };
    for (let i = 0; i < 4 && !asked; i++) await frame();
    R.renderBufferDirect = draw0;
    whole = false; if (culls) life.fresh = true;
    return answers(asked ?? Object.assign([], { snap: life.kit.snapshot().slice(), alpha: 1 }), tests);
  }

  /** Which of the vehicles' things reach these pixels ([x, y] from the picture's top left): each asked there alone as the depth stands when its
   *  own turn to be drawn comes (`then`), and at the end of the pass (`end`: with what is drawn after it in front, such as glass). The first
   *  that has come over one that is gone by the end: `over`. For finding why a picture changes; a few frames, slow */
  async function covers(points, { re = /^life_(veh|driver|rider)/, unsent = false } = {}) {
    const list = [];
    let step = 0, order = 0, seen = null;
    const u = life.kit.u.uLife, own = u.value;
    /** one instance of a held draw asked at one pixel, with the depth as it is */
    const one = (item, i, [x, y], flat = false) => {
      const [c, sc, geo, mat, obj, group] = item, g = life.groups.find((e) => e.mesh === obj), n = geo.instanceCount;
      const keep = [gl.getParameter(gl.COLOR_WRITEMASK), gl.getParameter(gl.DEPTH_WRITEMASK), gl.isEnabled(gl.DEPTH_TEST), gl.isEnabled(gl.STENCIL_TEST), gl.isEnabled(gl.SCISSOR_TEST), gl.getParameter(gl.SCISSOR_BOX)];
      geo.instanceCount = 0; draw0.call(R, c, sc, geo, mat, obj, group); geo.instanceCount = n;
      gl.colorMask(false, false, false, false); gl.depthMask(false); gl.disable(gl.STENCIL_TEST); gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, gl.getParameter(gl.VIEWPORT)[3] - 1 - y, 1, 1);
      const loc = gl.getAttribLocation(gl.getParameter(gl.CURRENT_PROGRAM), 'aStart'), ix = geo.index, bpe = ix.array.BYTES_PER_ELEMENT;
      const from = geo.drawRange.start, count = Math.min(ix.count, from + geo.drawRange.count) - from, start = g.start.array[0];
      const rec = listed(g) ? seen.snap[start * 4 + i] : start + i * g.texels;
      gl.disableVertexAttribArray(loc);
      gl.vertexAttrib1f(loc, listed(g) ? seen.place(rec) : rec);
      if (flat) gl.polygonOffset(0, 64 * Math.sign(mat.polygonOffsetUnits || -1));
      const q = gl.createQuery();
      gl.beginQuery(gl.ANY_SAMPLES_PASSED, q);
      gl.drawElementsInstanced(gl.TRIANGLES, count, ix.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, from * bpe, 1);
      gl.endQuery(gl.ANY_SAMPLES_PASSED);
      if (flat) gl.polygonOffset(mat.polygonOffsetFactor, mat.polygonOffsetUnits);
      gl.enableVertexAttribArray(loc);
      gl.colorMask(...keep[0]); gl.depthMask(keep[1]);
      for (const [k, v] of [[gl.DEPTH_TEST, keep[2]], [gl.STENCIL_TEST, keep[3]], [gl.SCISSOR_TEST, keep[4]]]) if (v) gl.enable(k); else gl.disable(k);
      gl.scissor(...keep[5]);
      return q;
    };
    const answer = async (q) => { for (let t = 0; t < 400 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); t++) await frame(); const a = !!gl.getQueryParameter(q, gl.QUERY_RESULT); gl.deleteQuery(q); return a; };
    const items = [];
    whole = culls;
    await frame();
    let on = false, ended = false;
    R.renderBufferDirect = function (c, sc, geo, mat, obj, group) {
      if (c !== cam || !on || ended) return draw0.call(R, c, sc, geo, mat, obj, group);
      // (the list with a place for each record behind it, for everything from the first draw on: three sends a uniform again only when the material
      //  changes, and the shadows' groups share one)
      if (!seen) { const snap = life.kit.snapshot().slice(); seen = { snap, place: withPlaces(snap) }; u.value = tex2.t; }
      if (obj === last) {
        if (step === 0) for (const e of list) e.end = one(e.item, e.i, e.p);
        ended = true;
        return undefined;
      }
      order++;
      if (step === 0 && re.test(obj.name)) {
        const g = life.groups.find((e) => e.mesh === obj), item = [c, sc, geo, mat, obj, group];
        if (g && geo.index && !(g.cast && !life.sunny)) {
          items.push(item);
          for (let i = unsent && g.by >= 0 ? g.cutN : unsent ? geo.instanceCount : 0; i < geo.instanceCount; i++) for (const p of points) list.push({ item, i, p, order, sent: g.by >= 0 ? i < g.cutN : true, then: one(item, i, p), flat: mat.polygonOffset ? one(item, i, p, true) : null });
        }
      }
      draw0.call(R, c, sc, geo, mat, obj, group);
      if (step === 1) for (const e of list) if (e.gone && order >= e.order && order < e.from + 400 && order >= e.from) e.after.push([obj.name || obj.parent?.name || mat.name || obj.type, { order, renderOrder: obj.renderOrder, transparent: mat.transparent, depthWrite: mat.depthWrite, a2c: mat.alphaToCoverage }, one(e.item, e.i, e.p)]);
      return undefined;
    };
    on = true;
    for (let i = 0; i < 6 && !ended; i++) await frame();
    on = false;
    const out = [];
    for (const e of list) { e.then = await answer(e.then); e.end = await answer(e.end); if (e.flat) e.flat = await answer(e.flat); }
    // those that reached the pixel in their turn; of those gone by the end, what came over them (another frame, held still)
    const kept = list.filter((e) => e.then);
    for (const e of kept) { e.gone = !e.end; e.from = e.order; e.after = []; }
    list.length = 0; list.push(...kept.filter((e) => e.gone).slice(0, 12));
    if (list.length) {
      step = 1; order = 0; ended = false; on = true;
      for (let i = 0; i < 6 && !ended; i++) await frame();
      on = false;
      for (const e of list) for (const a of e.after) { const ok = await answer(a[2]); if (!ok && !e.over) e.over = [a[0], a[1]]; }
    }
    R.renderBufferDirect = draw0;
    u.value = own;
    whole = false; if (culls) life.fresh = true;
    for (const e of kept) {
      const o = (listed(life.groups.find((g) => g.mesh === e.item[4])) ? seen.snap[life.groups.find((g) => g.mesh === e.item[4]).start.array[0] * 4 + e.i] : life.groups.find((g) => g.mesh === e.item[4]).start.array[0] + e.i * life.groups.find((g) => g.mesh === e.item[4]).texels) * 4;
      const at = life.group.position, far = Math.hypot(seen.snap[o + 4] + at.x - cam.position.x, seen.snap[o + 5] - cam.position.y, seen.snap[o + 6] + at.z - cam.position.z);
      out.push({ p: e.p, name: e.item[4].name, i: e.i, sent: e.sent, end: e.end, withoutSlant: e.flat, far: +far.toFixed(1), over: e.over ?? null });
    }
    return out;
  }

  /** Frame by frame, for `ms`: every vehicle, window, shadow, soft patch, driver and rider there is, asked whether it falls
   *  in the picture (`test` false) or shows in it (true), against whether the game drew it in that frame. `each(t)`: called
   *  before every frame (the camera's to move). */
  async function watch(ms, each, { test = false, re = /^life_(veh|driver|rider)/ } = {}) {
    const s = { frames: 0, asked: 0, seen: 0, sent: 0, late: 0, shone: 0, shoneAt: [], bins: new Array(BINS + 2).fill(0), turn: 0, faults: [] }, tests = [test], batches = [];
    let held = [], on = false;
    const count = (b) => {
      s.frames++; s.bins[b.bin]++;
      for (const a of b) {
        s.asked++; if (a.sent) s.sent++;
        if (!(test ? a.shows : a.inView)) continue;
        s.seen++;
        if (a.shone) {
          const o = a.rec * 4, f = b.snap;
          s.shone++; s.shoneAt.push(Math.round(Math.hypot(f[o + 4] - b.at[0], f[o + 5] - b.at[1], f[o + 6] - b.at[2])));
          continue;
        }
        if (!a.sent) { s.late++; if (s.faults.length < 40) { const o = a.rec * 4, f = b.snap; s.faults.push({ t: b.t, name: a.name, i: a.i, n: a.n, bin: b.bin, turn: b.turn, off: [f[o + 4] - b.at[0], f[o + 5] - b.at[1], f[o + 6] - b.at[2]].map((v) => +v.toFixed(1)) }); } }
      }
    };
    const t0 = performance.now(), q0 = new THREE.Quaternion();
    whole = true;
    R.renderBufferDirect = function (c, sc, geo, mat, obj, group) {
      if (c !== cam || !on) return draw0.call(R, c, sc, geo, mat, obj, group);
      if (obj === last) {
        if (held.length) {
          const b = replay(held, tests), f = b.snap, r = f[H.cull], o = life.group.position;
          b.t = Math.round(performance.now() - t0);
          b.turn = r > 0 ? +((2 * Math.acos(Math.min(1, Math.abs(q0.set(f[r + 1], f[r + 2], f[r + 3], f[r + 4]).dot(cam.quaternion)))) * 180) / Math.PI).toFixed(1) : 0;
          b.at = [cam.position.x - o.x, cam.position.y, cam.position.z - o.z];
          s.turn = Math.max(s.turn, b.turn);
          batches.push(b);
        }
        held = [];
        return undefined;
      }
      if (re.test(obj.name)) { held.push([c, sc, geo, mat, obj, group]); return undefined; }
      return draw0.call(R, c, sc, geo, mat, obj, group);
    };
    while (performance.now() - t0 < ms) {
      each?.((performance.now() - t0) / 1000);
      await frame();
      on = true;
      while (batches.length) { const b = await answers(batches[0], tests, true); if (!b) break; count(b); batches.shift(); }
    }
    R.renderBufferDirect = draw0;
    whole = false; if (culls) life.fresh = true;
    for (const b of batches) count(await answers(b, tests));
    return s;
  }

  // ---- pictures: the main picture drawn several times within one frame of the game, so nothing else moves between them
  const { setFrozen } = await import('/src/core/freeze.ts');
  /** the list of vehicles kept as it is (no new one asked for) while the camera goes on, or let go */
  const hold = async (on) => { if (!on) { life.pending = false; return; } for (let i = 0; i < 200 && life.pending; i++) await frame(); life.pending = true; };
  /** One frame's main picture drawn once for each of `ways` (each sets the vehicles' groups its own way first), its pixels as
   *  the pass leaves them: linear light, before the lens and the screen */
  const drawn = (ways) => new Promise((done, fail) => {
    const render0 = R.render, after0 = last.onAfterRender;
    let saw = false, busy = false;
    last.onAfterRender = (r, s, c) => { if (c === cam) saw = true; };
    const read = (rt) => {
      const w = rt ? rt.width : gl.drawingBufferWidth, h = rt ? rt.height : gl.drawingBufferHeight, fb = rt ? R.properties.get(rt).__webglFramebuffer : null;
      R.state.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const p = new Float32Array(w * h * 4);
      if (rt && rt.texture.type !== THREE.UnsignedByteType) gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, p);
      else { const u = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, u); for (let i = 0; i < u.length; i++) p[i] = u[i] / 255; }
      const e = gl.getError();
      if (e) throw new Error(`readPixels: ${e} (${w} x ${h}, ${rt ? rt.texture.type : 'the screen'})`);
      p.w = w; p.h = h;
      return p;
    };
    R.render = function (s, c) {
      if (busy || s !== scene || c !== cam) return render0.call(R, s, c);
      saw = false;
      render0.call(R, s, c);
      if (!saw) return;
      busy = true;
      const out = [], rt = R.getRenderTarget();
      // (what the game's own calls left behind: told, and out of the way of ours)
      const left = gl.getError();
      if (left) console.warn(`cars: the game's frame leaves the GL error ${left}`);
      try {
        for (const way of ways) {
          way();
          R.setRenderTarget(rt);
          R.clear(true, true, true);
          render0.call(R, s, c);
          out.push(read(rt));
        }
        done(out);
      } catch (e) { fail(e); } finally { R.setRenderTarget(rt); R.render = render0; last.onAfterRender = after0; }
    };
  });
  /** [pixels that differ at all, by how much at most (in 255ths, as a screen would show it), the box they lie in] */
  const unlike = (a, b) => {
    const to = (v) => 255 * Math.pow(Math.max(0, v) / (1 + Math.max(0, v)), 1 / 2.2);
    let n = 0, most = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let i = 0; i < a.length; i += 4) {
      if (a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2]) continue;
      n++;
      const x = (i / 4) % a.w, y = a.h - 1 - Math.floor(i / 4 / a.w);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let k = 0; k < 3; k++) most = Math.max(most, Math.abs(to(a[i + k]) - to(b[i + k])));
    }
    return n ? [n, +most.toFixed(1), [x0, y0, x1, y1]] : [0, 0];
  };
  /** the pixels that change the most, [x, y] from the top left: at most `n` of them */
  const changed = (a, b, n) => {
    const d = [];
    for (let i = 0; i < a.length; i += 4) { const e = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (e > 0) d.push([e, i / 4]); }
    return d.sort((p, q) => q[0] - p[0]).slice(0, n).map(([, i]) => [i % a.w, a.h - 1 - Math.floor(i / a.w)]);
  };
  const asCut = () => { life.debugCull(true); life.cut(); }, asWhole = () => { life.debugCull(false); life.cut(); };

  /** Every vehicle drawn: those the game sends as it draws them, and after each group what it leaves out of it, one at a time; `may`: as they
   *  would be drawn, or with a depth test that never passes, so that they are the same work for the card and none of them can touch a pixel.
   *  Any way after these must begin with `free()` */
  const withRest = (may) => () => {
    free();
    asCut();
    const sent = new Map(), n = (g) => (g.mesh.visible && !g.off ? g.geom.instanceCount : 0);
    for (const g of life.groups) if (g.by >= 0) sent.set(g.mesh, [g, n(g)]);
    for (const c of life.repeats ?? []) for (const m of c.c) if (c.g.by >= 0) sent.set(m, [c.g, n(c.g)]);
    asWhole();
    const snap = life.kit.snapshot(), place = withPlaces(snap), u = life.kit.u.uLife;
    rest = { u, own: u.value };
    u.value = tex2.t;                                              // (the same snapshot, and a place for each record behind it)
    R.renderBufferDirect = function (c, sc, geo, mat, obj, group) {
      const [g, k] = (c === cam && sent.get(obj)) || [], all = geo.instanceCount;
      if (!g || k >= all || (g.cast && !life.sunny)) return draw0.call(R, c, sc, geo, mat, obj, group);
      geo.instanceCount = k;
      draw0.call(R, c, sc, geo, mat, obj, group);
      geo.instanceCount = all;
      const loc = gl.getAttribLocation(gl.getParameter(gl.CURRENT_PROGRAM), 'aStart'), ix = geo.index, f = gl.getParameter(gl.DEPTH_FUNC);
      const from = geo.drawRange.start, count = Math.min(ix.count, from + geo.drawRange.count) - from, start = g.start.array[0];
      gl.disableVertexAttribArray(loc);
      if (!may) gl.depthFunc(gl.NEVER);
      for (let i = k; i < all; i++) {
        gl.vertexAttrib1f(loc, listed(g) ? place(snap[start * 4 + i]) : start + i * g.texels);
        gl.drawElementsInstanced(gl.TRIANGLES, count, ix.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, from * ix.array.BYTES_PER_ELEMENT, 1);
      }
      gl.depthFunc(f);
      gl.enableVertexAttribArray(loc);
      return undefined;
    };
  };
  let rest = null;
  const free = () => { R.renderBufferDirect = draw0; if (rest) rest.u.value = rest.own; rest = null; };

  /** The picture as the game draws it against the picture with every vehicle drawn: `cut` the pixels that differ, `still` the
   *  same for two drawn alike (0, or the comparison says nothing), `touch` what is missing and nothing else: what the game leaves out drawn in
   *  both, in one of them forbidden to touch a pixel (the card's own last digits behind a car's window move with how much was drawn before it,
   *  whether or not any of that can be seen), `work` what that forbidden work alone changes in the game's own picture, `again` the game's own picture before
   *  and after all the others, `none` for no vehicle at all (how much there is to lose), and how many vehicles were sent */
  async function pair() {
    let sent = 0, all = 0, bin = 0;
    const off = life.groups.map((g) => g.off), ours = life.groups.map((g) => /^life_(veh|driver|rider)/.test(g.mesh.name));
    const p = await drawn([
      () => { asCut(); sent = life.stats().drawn; bin = life.bin; }, asCut, withRest(false), withRest(true),
      () => { free(); asWhole(); all = life.stats().drawn; },
      () => { life.groups.forEach((g, i) => { if (ours[i]) g.off = true; }); asWhole(); },
      () => { life.groups.forEach((g, i) => { g.off = off[i]; }); asCut(); },
    ]);
    return { still: unlike(p[0], p[1]), again: unlike(p[0], p[6]), cut: unlike(p[0], p[4]), work: unlike(p[0], p[2]), touch: unlike(p[2], p[3]), none: unlike(p[4], p[5]), px: changed(p[2], p[3], 12), at: changed(p[0], p[4], 6), sent, whole: all, bin, size: [p[0].w, p[0].h] };
  }

  /** Why these pixels change when every vehicle is drawn: what was not sent and reaches one of them (`seen`: a fault), what reaches them only by
   *  the slant of its depth offset, through the wall it lies behind (`through`, as `shone` in the census, but asked in its own turn: a shadow seen
   *  through a car's window is behind the glass by the end of the pass), and how many of the pixels nothing left out reaches (`none`) */
  async function why(points) {
    const seen = {}, through = {}, told = new Set();
    for (const o of await covers(points, { unsent: true })) {
      const into = o.withoutSlant === false ? through : seen, k = `${o.name.replace(/^life_/, '').replace(/[_0-9]+$/, '')} ${Math.round(o.far)} m off`;
      into[k] = (into[k] ?? 0) + 1;
      told.add(o.p.join());
    }
    return { seen, through, none: points.filter((p) => !told.has(p.join())).length, of: points.length };
  }

  /** The same frame drawn the way it was before Quality.lifeCull (one draw of every role's far model over every vehicle, their
   *  shadows and their soft patches the same) and the new way, every vehicle in both, one kind at a time: `far`, `cast` and
   *  `patch`, each [the pixels that differ, for two drawn alike, for the picture without that kind] */
  async function oldWay() {
    const { vehicleMaterial, shadowMaterial } = await import('/src/npc/materials.ts');
    const f = life.kit.snapshot(), row = f[H.cull], veh = life.kit.veh, sh = life.o.shared, q = life.o.q;
    const far = [0, 1, 2, 3, 4, 5, 6, 7].map((r) => [f[row + C.far + r * 2], f[row + C.far + r * 2 + 1]]).filter(([, n]) => n > 0);
    const run = [f[H.vehRun], f[H.vehRun + 1]], made = { far: [], cast: [], patch: [] };
    const one = (kind, geo, mat, [first, n], order) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const k in geo.attributes) if (k !== 'aStart') g.setAttribute(k, geo.attributes[k]);
      g.setIndex(geo.index);
      g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([first]), 1, false, 1e9));
      g.instanceCount = n;
      const m = new THREE.Mesh(g, mat);
      m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.layers.mask = last.layers.mask; m.visible = false; m.name = 'cars_old';
      life.group.add(m); m.matrixWorld.copy(life.group.matrixWorld); made[kind].push(m);
    };
    const ends = far.reduce((s, [, n]) => s + n, 0), whole = far.every(([a, n], i) => !i || far[i - 1][0] + far[i - 1][1] * 3 === a);
    // (the far cars' own material as it is in the game, lights and all: it is the same one before and now)
    const mine = life.groups.find((g) => /^life_vehfar/.test(g.mesh.name));
    if (far.length) one('far', veh.far, mine.mesh.material, [far[0][0], ends], 0);
    if (q.lifeShadows >= 1) {
      one('cast', veh.far, vehicleMaterial(life.u, sh, veh.half, true, true), run, 19);
      if (veh.quad) for (const b of [B.vehNear, B.vehOut, B.vehMid]) { const at = H.batch + (b + veh.quad.m) * 2; if (f[at + 1] > 0) one('cast', veh.quad.far, vehicleMaterial(life.u, sh, veh.half, true, true), [f[at], f[at + 1]], 19); }
    }
    const patch = life.groups.find((g) => g.mesh.name === 'life_vehshadow');
    one('patch', patch.geom, shadowMaterial(life.u, sh.uNight, 3, veh.half, veh.halfW, veh.height, q.lifeShadows >= 1 ? 0.2 : 0.5), run, 20);
    const res = { records: run[1], farCars: ends, inOneRun: whole };
    // (a program's first draw is put off to a frame that has room for it, src/render/firstDraws.ts: theirs come first)
    const all = Object.values(made).flat();
    all.forEach((m) => { m.visible = true; });
    for (let i = 0; i < 40; i++) await frame();
    all.forEach((m) => { m.visible = false; });
    for (const [kind, re] of [['far', /^life_vehfar/], ['cast', /^life_vehcast/], ['patch', /^life_vehshadow/]]) {
      if (!made[kind].length) continue;
      const ours = life.groups.filter((g) => re.test(g.mesh.name)), off = ours.map((g) => g.off);
      const p = await drawn([
        asWhole, asWhole,
        () => { ours.forEach((g) => { g.off = true; }); asWhole(); made[kind].forEach((m) => { m.visible = true; }); },
        () => { made[kind].forEach((m) => { m.visible = false; }); },
        () => { ours.forEach((g, i) => { g.off = off[i]; }); asCut(); },
      ]);
      res[kind] = [unlike(p[1], p[2]), unlike(p[0], p[1]), unlike(p[1], p[3])];
    }
    // (their buffers are the game's own: taken out of the scene, never thrown away)
    for (const k in made) made[k].forEach((m) => life.group.remove(m));
    return res;
  }

  // ---- the city's walls as the occlusion worker has them (cars.mjs keeps a copy of each chunk's as it goes by)
  let vis = null, visMem = null;
  async function hiddenByWalls(boxes) {
    if (!window.__walls?.size) return null;
    if (!vis) {
      const m = await import('/src/wasm/vis/accra_vis.js');
      visMem = (await m.default()).memory;
      vis = new m.Vis(512, 256);
      vis.have = new Set();
    }
    for (const [k, [ox, oy, d]] of window.__walls) if (!vis.have.has(k)) { vis.add_chunk(k, ox, oy, d); vis.have.add(k); }
    for (const k of [...vis.have]) if (!window.__walls.has(k)) { vis.remove_chunk(k); vis.have.delete(k); }
    const n = boxes.length / 6, was = vis.out_len();
    if (was > n) vis.free_boxes(Uint32Array.from({ length: was - n }, (_, i) => n + i));
    vis.set_boxes(Uint32Array.from({ length: n }, (_, i) => i), Float32Array.from(boxes));
    const vp = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    vis.cull(new Float32Array(vp.elements), cam.position.x, cam.position.y, cam.position.z, 600, 128 * cam.projectionMatrix.elements[5]);
    return Uint8Array.from(new Uint8Array(visMem.buffer, vis.out_ptr(), n));
  }

  /** every car of the snapshot now: its place, level, whether it was sent, is in the picture and shows, and its shadow the
   *  same. In `sums` a share is of what was sent; `lost`: what shows (`gone`: falls in the picture) and was not sent */
  async function census() {
    const a = await ask(/^life_veh(?!shadow)/), f = a.snap, al = a.alpha, veh = life.kit.veh;
    const cars = new Map(), draws = new Map(), far = life.groups.find((g) => g.mesh.name === 'life_vehfar'), own = far ? ownOf(far.geom) : [];
    const p = cam.position;
    let lost = 0, gone = 0, shone = 0;
    const unsent = [];   // what shows and was not drawn: by what, how far off (m), whether it only shone through a wall, and where in the picture (0 to 1, from its left and top)
    for (const d of a) {
      const o = d.rec * 4, kind = Math.floor(f[o + 9] / 8) % 64;
      let c = cars.get(d.rec);
      if (!c) {
        const x = f[o] + (f[o + 4] - f[o]) * al + f[H.ox], y = f[o + 1] + (f[o + 5] - f[o + 1]) * al, z = f[o + 2] + (f[o + 6] - f[o + 2]) * al - f[H.oy];
        cars.set(d.rec, c = { rec: d.rec, kind, role: veh.role[kind], x, y, z, yaw: f[o + 7], parked: f[o + 11] < 0, dist: Math.hypot(x - p.x, y - p.y, z - p.z), sent: false, inView: false, shows: false, sSent: false, sIn: false, sShows: false });
      }
      if (!d.sent) { if (d.shone) shone++; else lost += d.shows; gone += d.inView; }
      if (!d.sent && d.shows) { const v = new THREE.Vector3(c.x, c.y, c.z).project(cam); unsent.push([d.name, Math.round(c.dist), !!d.shone, (v.x + 1) / 2, (1 - v.y) / 2]); }
      const fam = d.name.replace(/[0-9_]+$/, ''), cast = /cast/.test(d.name);
      if (cast) { c.sIn ||= d.inView; c.sShows ||= d.shows; c.sSent ||= d.sent; } else { c.inView ||= d.inView; c.shows ||= d.shows; c.sent ||= d.sent; c.level ??= d.name; }
      let w = draws.get(d.name);
      if (!w) draws.set(d.name, w = { fam, name: d.name, tri: d.tri, recs: [] });
      w.recs.push([d.rec, d.sent]);
    }
    // the cars as boxes, grown by 1.5 m (as the occlusion worker's are) and by 0.3 m, against the city's walls
    const list = [...cars.values()], box = (g) => list.flatMap((c) => {
      const L = veh.half[c.kind], W = veh.halfW[c.kind] / 0.84, s = Math.abs(Math.sin(c.yaw)), k = Math.abs(Math.cos(c.yaw)), hx = L * s + W * k + g, hz = L * k + W * s + g;
      return [c.x - hx, c.y - g, c.z - hz, c.x + hx, c.y + veh.height[c.kind] + g, c.z + hz];
    });
    for (const [key, g] of [['w15', 1.5], ['w03', 0.3]]) { const h = await hiddenByWalls(box(g)); list.forEach((c, i) => { c[key] = h ? h[i] === 1 : false; }); }
    // what each share takes away, in triangles, by family of draws
    const sums = {};
    for (const w of draws.values()) {
      const cast = /cast/.test(w.name), shared = w.name === 'life_vehfar' || w.name === 'life_vehcast';
      const s = sums[w.fam] ??= { n: 0, now: 0, view: 0, viewOwn: 0, walls15: 0, walls03: 0, truth: 0 };
      for (const [r, sent] of w.recs) {
        const c = cars.get(r), mine = shared ? own[c.role] ?? 0 : w.tri, seen = cast ? c.sIn : c.inView;
        if (sent) { s.n++; s.now += w.tri; }
        if (seen) { s.view += w.tri; s.viewOwn += mine; if (!c.w15) s.walls15 += mine; if (!c.w03) s.walls03 += mine; }
        if (cast ? c.sShows : c.shows) s.truth += mine;
      }
    }
    const n = (k) => list.filter(k).length;
    const row = f[H.cull];
    return { alpha: al, bin: a.bin, lost, gone, shone, unsent, solid: walls ? { sets: walls.count, kB: Math.round(walls.bytes / 1024), wall: f[row + C.wall], near: f[row + C.near], off: walls.off } : null, cars: list, sums, count: { all: list.length, sent: n((c) => c.sent), near30: n((c) => c.dist < 30), inView: n((c) => c.inView), shows: n((c) => c.shows), hiddenInView: n((c) => c.inView && !c.shows),
      w15: n((c) => c.inView && c.w15), w03: n((c) => c.inView && c.w03), wrong15: n((c) => c.shows && c.w15), wrong03: n((c) => c.shows && c.w03), shadowSent: n((c) => c.sSent), shadowIn: n((c) => c.sIn), shadowShows: n((c) => c.sShows), parked: n((c) => c.parked) } };
  }

  /** people the same way, by body alone: how many of the ones sent are in the picture and show, and the triangles by share */
  async function people() {
    const a = await ask(/^life_ped[0-3]_/), s = { n: 0, inView: 0, shows: 0, now: 0, view: 0, truth: 0 };
    for (const d of a) { s.n++; s.now += d.tri; if (d.inView) { s.inView++; s.view += d.tri; } if (d.shows) { s.shows++; s.truth += d.tri; } }
    return s;
  }

  const shot = () => new Promise((r) => requestAnimationFrame(() => r(document.getElementById('c').toDataURL('image/jpeg', 0.9))));
  return { THREE, get R() { return R; }, get cam() { return cam; }, scene, life, H, B, C, N_ROLE, culls, byName, ask, covers, why, plant, watch, census, people, shot, frame, triOf, ownOf, last, setFrozen, hold, pair, oldWay, drawn, unlike };
})();
