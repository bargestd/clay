// Occlusion census for Accra Flight, run in the page (Browser pane, javascript_tool), High/Ultra (needs __accra.lighting):
//   await import('/tools/occlusion/occcheck.js?t=' + Date.now()); __occ.capture(); __occ.analyse(); __occ.validate();
// Measurement only: it draws into its own targets and restores what it touches on the renderer. Renders the main view once into
// its own target with the game's own materials, logs every draw three issues for the main camera, reads the depth back
// as a 2x2-max half-size image, builds a max-depth pyramid and tests each draw against it, Hi-Z style:
//   object  - the draw's whole box (what a per-object occlusion test would cull)
//   inst    - each instance of an InstancedMesh (frustum and occlusion)
//   cluster - 64 consecutive triangles of a plain mesh (meshlet granularity; frustum and occlusion)
// A box crossing the near plane counts as visible. Draws whose boxes three cannot trust (frustumCulled false, custom
// instancing, skinning) are "untested" and count as visible.
window.__occ = await (async () => {
  const THREE = await import(performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/three\.js\?/.test(n)));
  const A = window.__accra, L = A.lighting, R = L.o.renderer, scene = L.o.scene, cam = L.o.camera;
  let rt = null, rtMax = null, quad = null, W = 0, H = 0, w2 = 0, h2 = 0;
  const log = [];
  let levels = [];
  const kitVerdicts = new Map();
  function targets() {
    const c = R.domElement;
    if (rt && W === c.width && H === c.height) return;
    W = c.width; H = c.height; w2 = Math.ceil(W / 2); h2 = Math.ceil(H / 2);
    rt?.dispose(); rtMax?.dispose();
    const dt = new THREE.DepthTexture(W, H, THREE.FloatType);
    rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthTexture: dt, depthBuffer: true, stencilBuffer: false });
    rtMax = new THREE.WebGLRenderTarget(w2, h2, { type: THREE.FloatType, depthBuffer: false });
    const mat = new THREE.ShaderMaterial({
      uniforms: { tD: { value: dt }, uSize: { value: new THREE.Vector2(W, H) } }, depthTest: false, depthWrite: false,
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform highp sampler2D tD; uniform vec2 uSize;
        void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * 2; ivec2 m = ivec2(uSize) - 1;
          float d = texelFetch(tD, min(p, m), 0).r; d = max(d, texelFetch(tD, min(p + ivec2(1, 0), m), 0).r);
          d = max(d, texelFetch(tD, min(p + ivec2(0, 1), m), 0).r); d = max(d, texelFetch(tD, min(p + ivec2(1, 1), m), 0).r);
          gl_FragColor = vec4(d); }`,
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false;
    quad = { scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) };
    quad.scene.add(m);
  }
  function capture() {
    targets();
    const orig = R.renderBufferDirect;
    log.length = 0;
    R.renderBufferDirect = function (camera, sc, geometry, material, object, group) {
      if (camera === cam && R.getRenderTarget() === rt) log.push({ object, geometry, material, group });
      return orig.apply(this, arguments);
    };
    const prevT = R.getRenderTarget(), prevAuto = R.autoClear, prevSh = R.shadowMap.autoUpdate, prevReset = R.info.autoReset;
    let info;
    try {
      R.shadowMap.autoUpdate = false;
      R.setRenderTarget(rt); R.autoClear = true;
      R.info.autoReset = false; R.info.reset();
      R.render(scene, cam);
      info = { calls: R.info.render.calls, tris: R.info.render.triangles };
    } finally {
      R.info.autoReset = prevReset;
      R.renderBufferDirect = orig;
      R.shadowMap.autoUpdate = prevSh;
    }
    R.setRenderTarget(rtMax); R.render(quad.scene, quad.cam);
    const buf = new Float32Array(w2 * h2 * 4);
    R.readRenderTargetPixels(rtMax, 0, 0, w2, h2, buf);
    R.setRenderTarget(prevT); R.autoClear = prevAuto;
    // max-depth pyramid
    let d = new Float32Array(w2 * h2);
    for (let i = 0; i < d.length; i++) d[i] = buf[i * 4];
    levels = [{ w: w2, h: h2, d }];
    while (levels[levels.length - 1].w > 1 || levels[levels.length - 1].h > 1) {
      const p = levels[levels.length - 1], w = Math.ceil(p.w / 2), h = Math.ceil(p.h / 2), n = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let m = 0;
        for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
          const sx = Math.min(x * 2 + dx, p.w - 1), sy = Math.min(y * 2 + dy, p.h - 1), v = p.d[sy * p.w + sx];
          if (v > m) m = v;
        }
        n[y * w + x] = m;
      }
      levels.push({ w, h, d: n });
    }
    // how the screen is filled: share of pixels nearer than 3 m, 20 m, 100 m, 500 m; and sky (depth 1)
    const near = cam.near, far = cam.far, lin = (z) => (2 * near * far) / (far + near - (z * 2 - 1) * (far - near));
    const hist = [3, 20, 100, 500, 2000].map(() => 0); let sky = 0;
    for (let i = 0; i < d.length; i += 7) {
      if (d[i] >= 0.999999) { sky++; continue; }
      const z = lin(d[i]); [3, 20, 100, 500, 2000].forEach((t, k) => { if (z < t) hist[k]++; });
    }
    const ns = Math.ceil(d.length / 7);
    return { info, draws: log.length, size: [W, H], fill: { lt3m: hist[0] / ns, lt20m: hist[1] / ns, lt100m: hist[2] / ns, lt500m: hist[3] / ns, lt2km: hist[4] / ns, sky: sky / ns } };
  }
  // 0 outside the frustum, 1 hidden, 2 visible; M is model -> clip (column-major elements)
  function testBox(b, M) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, z0 = Infinity, cross = false;
    let oL = 0, oR = 0, oB = 0, oT = 0, oF = 0;
    for (let i = 0; i < 8; i++) {
      const x = i & 1 ? b[3] : b[0], y = i & 2 ? b[4] : b[1], z = i & 4 ? b[5] : b[2];
      const cx = M[0] * x + M[4] * y + M[8] * z + M[12], cy = M[1] * x + M[5] * y + M[9] * z + M[13];
      const cz = M[2] * x + M[6] * y + M[10] * z + M[14], cw = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (cx < -cw) oL++; if (cx > cw) oR++; if (cy < -cw) oB++; if (cy > cw) oT++; if (cz > cw) oF++;
      if (cw <= 1e-6 || cz < -cw) { cross = true; continue; }
      const ix = cx / cw, iy = cy / cw, iz = cz / cw;
      if (ix < x0) x0 = ix; if (ix > x1) x1 = ix; if (iy < y0) y0 = iy; if (iy > y1) y1 = iy; if (iz < z0) z0 = iz;
    }
    if (oL === 8 || oR === 8 || oB === 8 || oT === 8 || oF === 8) return 0;
    if (cross) return 2;
    const L0 = levels[0];
    const px0 = Math.max(0, Math.floor((x0 * 0.5 + 0.5) * L0.w)), px1 = Math.min(L0.w - 1, Math.floor((x1 * 0.5 + 0.5) * L0.w));
    const py0 = Math.max(0, Math.floor((y0 * 0.5 + 0.5) * L0.h)), py1 = Math.min(L0.h - 1, Math.floor((y1 * 0.5 + 0.5) * L0.h));
    if (px1 < px0 || py1 < py0) return 0;
    const zd = z0 * 0.5 + 0.5;
    let k = 0;
    while (((px1 - px0) >> k) > 8 || ((py1 - py0) >> k) > 8) k++;
    const lv = levels[k];
    for (let y = py0 >> k; y <= py1 >> k; y++) for (let x = px0 >> k; x <= px1 >> k; x++) if (lv.d[y * lv.w + x] >= zd) return 2;
    return 1;
  }
  function range(geometry, group) {
    const index = geometry.index, pos = geometry.attributes.position;
    const count = index ? index.count : pos ? pos.count : 0;
    let s = geometry.drawRange.start, e = Math.min(count, geometry.drawRange.start + geometry.drawRange.count);
    if (group) { s = Math.max(s, group.start); e = Math.min(e, group.start + group.count); }
    return [s, Math.max(s, e)];
  }
  const nameOf = (o) => (o.name || o.type || '?').replace(/[_:-]?\d.*$/, '').slice(0, 24) || o.type;
  const clusterCache = new WeakMap();
  function clusters(geometry, s, e) {
    const pos = geometry.attributes.position, index = geometry.index;
    const key = `${s},${e},${pos.version},${index ? index.version : -1}`;
    let c = clusterCache.get(geometry);
    if (c && c.key === key) return c.b;
    const nt = Math.floor((e - s) / 3), nc = Math.ceil(nt / 64), b = new Float32Array(nc * 7);
    for (let ci = 0; ci < nc; ci++) {
      let a0 = Infinity, a1 = Infinity, a2 = Infinity, b0 = -Infinity, b1 = -Infinity, b2 = -Infinity;
      const t0 = ci * 64, t1 = Math.min(nt, t0 + 64);
      for (let t = t0; t < t1; t++) for (let v = 0; v < 3; v++) {
        const i = s + t * 3 + v, vi = index ? index.getX(i) : i;
        const x = pos.getX(vi), y = pos.getY(vi), z = pos.getZ(vi);
        if (x < a0) a0 = x; if (x > b0) b0 = x; if (y < a1) a1 = y; if (y > b1) b1 = y; if (z < a2) a2 = z; if (z > b2) b2 = z;
      }
      b.set([a0, a1, a2, b0, b1, b2, t1 - t0], ci * 7);
    }
    clusterCache.set(geometry, { key, b });
    return b;
  }
  const VP = new THREE.Matrix4(), MW = new THREE.Matrix4(), MI = new THREE.Matrix4(), MC = new THREE.Matrix4(), box = new THREE.Box3();
  function analyse(opts = {}) {
    kitVerdicts.clear();
    const maxClusterTris = opts.maxClusterTris ?? 3e6;
    cam.updateMatrixWorld();
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const T = { draws: 0, tris: 0, untestedDraws: 0, untestedTris: 0, nonMeshDraws: 0,
      objHiddenDraws: 0, objHiddenTris: 0,
      instTested: 0, instTris: 0, instOutTris: 0, instHiddenTris: 0, instOut: 0, instHidden: 0,
      clTris: 0, clOutTris: 0, clHiddenTris: 0 };
    const by = new Map();
    const hiddenObjects = new Set();
    const row = (n) => { let r = by.get(n); if (!r) by.set(n, r = { draws: 0, tris: 0, untested: 0, objHidden: 0, fineHidden: 0, fineOut: 0 }); return r; };
    for (const { object, geometry, material, group } of log) {
      T.draws++;
      const r = row(nameOf(object)); r.draws++;
      if (!object.isMesh || material.wireframe) { T.nonMeshDraws++; continue; }
      const [s, e] = range(geometry, group);
      const per = Math.floor((e - s) / 3);
      const inst = object.isInstancedMesh ? object.count : geometry.isInstancedBufferGeometry ? Math.min(geometry.instanceCount, geometry._maxInstanceCount ?? Infinity) : 1;
      const tris = per * inst;
      T.tris += tris; r.tris += tris;
      // opts.kit: an InstancedMesh three does not cull (props, street lights, signs, poles... place every instance by
      // its matrix): test each instance against the view and the depth, as a per-instance cull would
      if (opts.kit && object.isInstancedMesh && object.frustumCulled === false && !object.isSkinnedMesh && geometry.attributes.position) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const gb = geometry.boundingBox, g = [gb.min.x, gb.min.y, gb.min.z, gb.max.x, gb.max.y, gb.max.z];
        MW.multiplyMatrices(VP, object.matrixWorld);
        T.kitDraws = (T.kitDraws ?? 0) + 1;
        const verdict = new Uint8Array(object.count);
        kitVerdicts.set(object, verdict);
        for (let i = 0; i < object.count; i++) {
          object.getMatrixAt(i, MI);
          MC.multiplyMatrices(MW, MI);
          const t = testBox(g, MC.elements);
          verdict[i] = t;
          T.kitInst = (T.kitInst ?? 0) + 1; T.kitTris = (T.kitTris ?? 0) + per;
          if (t === 0) { T.kitOutTris = (T.kitOutTris ?? 0) + per; r.fineOut += per; }
          else if (t === 1) { T.kitHidTris = (T.kitHidTris ?? 0) + per; r.fineHidden += per; }
        }
        continue;
      }
      const untestable = object.frustumCulled === false || object.isSkinnedMesh || (geometry.isInstancedBufferGeometry && !object.isInstancedMesh) || !geometry.attributes.position;
      if (untestable) { T.untestedDraws++; T.untestedTris += tris; r.untested += tris; continue; }
      MW.multiplyMatrices(VP, object.matrixWorld);
      if (object.isInstancedMesh) {
        if (!object.boundingBox) object.computeBoundingBox();
        box.copy(object.boundingBox);
      } else {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        box.copy(geometry.boundingBox);
      }
      const ob = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
      const v = testBox(ob, MW.elements);
      if (v !== 2) { T.objHiddenDraws++; T.objHiddenTris += tris; r.objHidden += tris; hiddenObjects.add(object); }
      if (object.isInstancedMesh) {
        if (!geometry.boundingBox) geometry.computeBoundingBox();
        const gb = geometry.boundingBox, g = [gb.min.x, gb.min.y, gb.min.z, gb.max.x, gb.max.y, gb.max.z];
        for (let i = 0; i < object.count; i++) {
          object.getMatrixAt(i, MI);
          MC.multiplyMatrices(MW, MI);
          const t = testBox(g, MC.elements);
          T.instTested++; T.instTris += per;
          if (t === 0) { T.instOut++; T.instOutTris += per; r.fineOut += per; }
          else if (t === 1) { T.instHidden++; T.instHiddenTris += per; r.fineHidden += per; }
        }
      } else if (!geometry.isInstancedBufferGeometry && per <= maxClusterTris) {
        const cb = clusters(geometry, s, e);
        for (let ci = 0; ci < cb.length; ci += 7) {
          const n = cb[ci + 6];
          const t = testBox(cb.subarray(ci, ci + 6), MW.elements);
          T.clTris += n;
          if (t === 0) { T.clOutTris += n; r.fineOut += n; }
          else if (t === 1) { T.clHiddenTris += n; r.fineHidden += n; }
        }
      }
    }
    const top = [...by.entries()].sort((a, b) => b[1].tris - a[1].tris).slice(0, opts.top ?? 14)
      .map(([n, r]) => ({ n, draws: r.draws, ktris: Math.round(r.tris / 1000), untestedK: Math.round(r.untested / 1000), objHiddenK: Math.round(r.objHidden / 1000), fineHiddenK: Math.round(r.fineHidden / 1000), fineOutK: Math.round(r.fineOut / 1000) }));
    lastHidden = hiddenObjects;
    return { T, top };
  }
  let lastHidden = new Set();
  // skip the hidden objects' draws in the game's own main pass (camera = the main camera, into the post chain's
  // target), leaving shadows, probes and everything else as they are
  let skipOn = false, origRBD = null;
  function skip(on) {
    if (on && !origRBD) {
      origRBD = R.renderBufferDirect;
      const set = lastHidden, input = L.post.composer.inputBuffer;
      R.renderBufferDirect = function (camera, sc, geometry, material, object, group) {
        if (skipOn && camera === cam && set.has(object)) return;
        return origRBD.apply(this, arguments);
      };
    }
    skipOn = on;
    if (!on && origRBD) { R.renderBufferDirect = origRBD; origRBD = null; }
  }
  // n frames: the main thread's time in lighting.render (all passes' submission) per frame, timed directly
  async function frames(n) {
    const calls = [], tris = [], render = [], iv = [];
    const origRender = L.render, own = Object.prototype.hasOwnProperty.call(L, 'render');
    let rt0 = 0, rms = 0;
    L.render = function (...a) { rt0 = performance.now(); const v = origRender.apply(this, a); rms = performance.now() - rt0; return v; };
    let last = performance.now();
    try {
      for (let i = 0; i < n; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const t = performance.now(); iv.push(t - last); last = t;
        const s = A.stats();
        calls.push(s.calls); tris.push(s.tris); render.push(rms);
      }
    } finally { if (own) L.render = origRender; else delete L.render; }
    const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
    return { calls: q(calls, 0.5), tris: q(tris, 0.5), renderMs: +q(render, 0.5).toFixed(3), renderP90: +q(render, 0.9).toFixed(3), intervalMs: +q(iv, 0.5).toFixed(2) };
  }
  // the check: draw what was called hidden (whole objects; the hidden clusters of the others) in red over the captured
  // depth (depth test on, no depth write, each object's own side), and count the half-size texels any of it reaches
  let rtCount = null, quadCount = null;
  function validate() {
    const cap = capture();
    const a = analyse();
    VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const s1 = new THREE.Scene(), s2 = new THREE.Scene(), s3 = new THREE.Scene(), mats = new Map(), temp = [];
    s1.matrixWorldAutoUpdate = false; s2.matrixWorldAutoUpdate = false; s3.matrixWorldAutoUpdate = false;
    const matFor = (side) => { let m = mats.get(side); if (!m) mats.set(side, m = new THREE.MeshBasicMaterial({ color: 0xff0000, depthTest: true, depthWrite: false, side })); return m; };
    const add = (sc, geo, src, side) => { const p = new THREE.Mesh(geo, matFor(side)); p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; p.matrixWorld.copy(src.matrixWorld); p.frustumCulled = false; sc.add(p); };
    let objN = 0, clN = 0, clTris = 0;
    for (const { object, geometry, material, group } of log) {
      if (!object.isMesh || material.wireframe || object.frustumCulled === false || object.isSkinnedMesh || geometry.isInstancedBufferGeometry || object.isInstancedMesh) continue;
      if (lastHidden.has(object)) { add(s1, geometry, object, material.side); objN++; continue; }
      add(s3, geometry, object, material.side); // the control: what was called visible must reach pixels
      const [s, e] = range(geometry, group);
      MW.multiplyMatrices(VP, object.matrixWorld);
      const cb = clusters(geometry, s, e), idx = [];
      for (let ci = 0, k = 0; ci < cb.length; ci += 7, k++) {
        if (testBox(cb.subarray(ci, ci + 6), MW.elements) !== 1) continue;
        const t0 = k * 64, n = cb[ci + 6];
        for (let t = t0; t < t0 + n; t++) for (let v = 0; v < 3; v++) { const i = s + t * 3 + v; idx.push(geometry.index ? geometry.index.getX(i) : i); }
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', geometry.attributes.position); g.setIndex(idx);
      temp.push(g); add(s2, g, object, material.side); clN++; clTris += idx.length / 3;
    }
    if (!rtCount) {
      rtCount = new THREE.WebGLRenderTarget(w2, h2, { type: THREE.FloatType, depthBuffer: false });
      const m = new THREE.ShaderMaterial({ uniforms: { tC: { value: null }, uSize: { value: new THREE.Vector2(W, H) } }, depthTest: false, depthWrite: false,
        vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: `uniform highp sampler2D tC; uniform vec2 uSize;
          void main(){ ivec2 p = ivec2(gl_FragCoord.xy) * 2; ivec2 m = ivec2(uSize) - 1;
            float d = texelFetch(tC, min(p, m), 0).r; d = max(d, texelFetch(tC, min(p + ivec2(1, 0), m), 0).r);
            d = max(d, texelFetch(tC, min(p + ivec2(0, 1), m), 0).r); d = max(d, texelFetch(tC, min(p + ivec2(1, 1), m), 0).r);
            gl_FragColor = vec4(d); }` });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const q = new THREE.Mesh(g, m); q.frustumCulled = false;
      quadCount = { scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), m }; quadCount.scene.add(q);
    }
    const prevT = R.getRenderTarget(), prevAuto = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), prevSh = R.shadowMap.autoUpdate, prevReset = R.info.autoReset;
    const count = (sc) => {
      R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(true, false, false);
      R.autoClear = false; R.shadowMap.autoUpdate = false;
      R.render(sc, cam);
      quadCount.m.uniforms.tC.value = rt.texture;
      R.autoClear = true; R.setRenderTarget(rtCount); R.render(quadCount.scene, quadCount.cam);
      const buf = new Float32Array(w2 * h2 * 4); R.readRenderTargetPixels(rtCount, 0, 0, w2, h2, buf);
      let n = 0; for (let i = 0; i < w2 * h2; i++) if (buf[i * 4] > 0.5) n++;
      return n;
    };
    let objPx = 0, clPx = 0, ctrlPx = 0;
    try {
      R.info.autoReset = false;
      objPx = count(s1); clPx = count(s2); ctrlPx = count(s3);
    } finally {
      R.setRenderTarget(prevT); R.autoClear = prevAuto; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = prevSh; R.info.autoReset = prevReset;
      temp.forEach((g) => g.dispose()); mats.forEach((m) => m.dispose());
    }
    return { objHidden: objN, objPx, clMeshes: clN, clHiddenTris: clTris, clPx, ctrlPx, texels: w2 * h2, fill: cap.fill, T: a.T };
  }

  // the kit check: every instance of the uncull'd instanced meshes, then only those called visible, each set drawn in
  // red over the captured depth; if nothing called outside or hidden shows, the two counts are equal
  function validateKit() {
    capture();
    const a = analyse({ kit: true });
    const all = new THREE.Scene(), vis = new THREE.Scene(); all.matrixWorldAutoUpdate = false; vis.matrixWorldAutoUpdate = false;
    const mats = new Map(), made = [];
    const matFor = (side) => { let m = mats.get(side); if (!m) mats.set(side, m = new THREE.MeshBasicMaterial({ color: 0xff0000, depthTest: true, depthWrite: false, side })); return m; };
    let nAll = 0, nVis = 0;
    for (const [object, verdict] of kitVerdicts) {
      const side = (Array.isArray(object.material) ? object.material[0] : object.material).side;
      const mk = (sc, keep) => {
        const n = keep ? verdict.reduce((s, t) => s + (t === 2 ? 1 : 0), 0) : verdict.length;
        if (!n) return 0;
        const m = new THREE.InstancedMesh(object.geometry, matFor(side), n);
        let k = 0;
        for (let i = 0; i < verdict.length; i++) if (!keep || verdict[i] === 2) { object.getMatrixAt(i, MI); m.setMatrixAt(k++, MI); }
        m.count = k; m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; m.matrixWorld.copy(object.matrixWorld);
        sc.add(m); made.push(m); return k;
      };
      nAll += mk(all, false); nVis += mk(vis, true);
    }
    if (!rtCount) validate();   // makes the counting target and quad
    capture();                  // the depth again, as validate() redrew rt
    const prevT = R.getRenderTarget(), prevAuto = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), prevSh = R.shadowMap.autoUpdate, prevReset = R.info.autoReset;
    const count = (sc) => {
      R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(true, false, false);
      R.autoClear = false; R.shadowMap.autoUpdate = false; R.render(sc, cam);
      quadCount.m.uniforms.tC.value = rt.texture;
      R.autoClear = true; R.setRenderTarget(rtCount); R.render(quadCount.scene, quadCount.cam);
      const buf = new Float32Array(w2 * h2 * 4); R.readRenderTargetPixels(rtCount, 0, 0, w2, h2, buf);
      let n = 0; for (let i = 0; i < w2 * h2; i++) if (buf[i * 4] > 0.5) n++;
      return n;
    };
    let pxAll = 0, pxVis = 0;
    try { R.info.autoReset = false; pxAll = count(all); pxVis = count(vis); }
    finally {
      R.setRenderTarget(prevT); R.autoClear = prevAuto; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = prevSh; R.info.autoReset = prevReset;
      made.forEach((m) => m.dispose()); mats.forEach((m) => m.dispose());
    }
    return { kitMeshes: kitVerdicts.size, instancesAll: nAll, instancesVisible: nVis, pxAll, pxVisible: pxVis, T: a.T };
  }

  // the game's own choice checked: `objects` (e.g. the occlusion's hidden set) drawn in red over the full scene's depth
  // (captured with everything drawn); 0 texels means none of them shows. A control: the scene's other judged meshes.
  function pixelsOf(objects) {
    capture();
    const sc = new THREE.Scene(); sc.matrixWorldAutoUpdate = false;
    const mats = new Map();
    const matFor = (side) => { let m = mats.get(side); if (!m) mats.set(side, m = new THREE.MeshBasicMaterial({ color: 0xff0000, depthTest: true, depthWrite: false, side })); return m; };
    let n = 0;
    for (const o of objects) {
      if (!o.isMesh) continue;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      const p = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, matFor(mat.side), o.count) : new THREE.Mesh(o.geometry, matFor(mat.side));
      if (o.isInstancedMesh) { p.instanceMatrix = o.instanceMatrix; p.count = o.count; }
      p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false; p.matrixWorld.copy(o.matrixWorld); p.frustumCulled = false;
      sc.add(p); n++;
    }
    if (!rtCount) validate();
    capture();
    const prevT = R.getRenderTarget(), prevAuto = R.autoClear, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha(), prevSh = R.shadowMap.autoUpdate, prevReset = R.info.autoReset;
    let px = 0;
    try {
      R.info.autoReset = false;
      R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(true, false, false);
      R.autoClear = false; R.shadowMap.autoUpdate = false; R.render(sc, cam);
      quadCount.m.uniforms.tC.value = rt.texture;
      R.autoClear = true; R.setRenderTarget(rtCount); R.render(quadCount.scene, quadCount.cam);
      const buf = new Float32Array(w2 * h2 * 4); R.readRenderTargetPixels(rtCount, 0, 0, w2, h2, buf);
      for (let i = 0; i < w2 * h2; i++) if (buf[i * 4] > 0.5) px++;
    } finally {
      R.setRenderTarget(prevT); R.autoClear = prevAuto; R.setClearColor(cc, ca); R.shadowMap.autoUpdate = prevSh; R.info.autoReset = prevReset;
      mats.forEach((m) => m.dispose());
    }
    return { objects: n, px };
  }
  return { capture, analyse, skip, frames, validate, validateKit, pixelsOf, cam, R, get hidden() { return lastHidden.size; }, get levels() { return levels; } };
})();
