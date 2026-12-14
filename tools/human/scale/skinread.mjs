// What a skin influence costs the GPU a vertex on this machine (14 Dec 2026): three's skinning read (four texels of
// the bone texture a bone, the matrices weighed and summed, the position and the normal through the sum) with 1, 2, 4
// or 8 influences, on meshes of V vertices drawn as points outside the clip box, so the vertex work is all there is. Amplified: N meshes, each drawn R times a frame, so a frame holds N * R * V vertices and the difference
// between two cases is far over the frame-to-frame noise. Uncapped frame intervals, median of F frames after 30, each
// case in ABBA rounds; the result is ms a million vertices for each case and a million vertices an influence.
// node skinread.mjs [--meshes=60] [--verts=50000] [--reps=16] [--frames=120] [--rounds=3]
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const N = Number(opt('meshes', '60')), V = Number(opt('verts', '50000')), R = Number(opt('reps', '16')), F = Number(opt('frames', '180')), ROUNDS = Number(opt('rounds', '4'));
const browser = await launchGpuBrowser({ uncapped: true });
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  await page.setContent('<canvas id=c width=640 height=480></canvas>');
  const out = await page.evaluate(async ({ N, V, R, F, ROUNDS }) => {
    const gl = document.getElementById('c').getContext('webgl2', { antialias: false });
    const BONES = 64, SIDE = 16;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = (k) => {
      // three's getBoneMatrix and skinning, with K influences (K 8: a second index and weight set, as ADAM_SKIN8 has)
      const inf = (set, comp) => `getBoneMatrix(${set === 0 ? 'skinIndex' : 'skinIndex2'}.${comp}) * ${set === 0 ? 'skinWeight' : 'skinWeight2'}.${comp}`;
      const terms = [];
      for (let i = 0; i < k; i++) terms.push(inf(i >> 2, 'xyzw'[i & 3]));
      const vs = `#version 300 es
        precision highp float; precision highp sampler2D;
        layout(location=0) in vec3 position; layout(location=1) in vec3 normal; layout(location=2) in vec4 skinIndex; layout(location=3) in vec4 skinWeight; layout(location=4) in vec4 skinIndex2; layout(location=5) in vec4 skinWeight2;
        uniform sampler2D boneTexture; uniform mat4 uVP; uniform vec3 uAt; out vec3 vN;
        mat4 getBoneMatrix(const in float i) {
          int size = textureSize(boneTexture, 0).x; int j = int(i) * 4; int x = j % size; int y = j / size;
          vec4 v1 = texelFetch(boneTexture, ivec2(x, y), 0); vec4 v2 = texelFetch(boneTexture, ivec2(x + 1, y), 0);
          vec4 v3 = texelFetch(boneTexture, ivec2(x + 2, y), 0); vec4 v4 = texelFetch(boneTexture, ivec2(x + 3, y), 0);
          return mat4(v1, v2, v3, v4);
        }
        void main() {
          mat4 skinMatrix = ${terms.join(' + ')};
          vec4 p = skinMatrix * vec4(position, 1.0);
          vN = normalize((skinMatrix * vec4(normal, 0.0)).xyz);
          // (every point outside the clip box (x past w): the vertex shader runs in full, for its result is the
          // position, and nothing is rasterised; the normal kept by a test no point passes)
          gl_Position = uVP * vec4(p.xyz + uAt, 1.0) + vec4(4.0 + step(1e30, vN.x), 0.0, 0.0, 0.0); gl_PointSize = 1.0;
        }`;
      const fs = `#version 300 es
        precision highp float; in vec3 vN; out vec4 o; void main() { o = vec4(vN * 0.5 + 0.5, 1.0); }`;
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return { p, vp: gl.getUniformLocation(p, 'uVP'), at: gl.getUniformLocation(p, 'uAt'), bt: gl.getUniformLocation(p, 'boneTexture') };
    };
    // one mesh's rest data: a cloud of V points, bones that change slowly along the vertex order (neighbours share
    // bones, as a real mesh's do), weights heaviest first
    const pos = new Float32Array(V * 3), nrm = new Float32Array(V * 3), si = new Float32Array(V * 4), sw = new Float32Array(V * 4), si2 = new Float32Array(V * 4), sw2 = new Float32Array(V * 4);
    for (let i = 0; i < V; i++) {
      const a = i * 2.399963, y = 1 - (2 * i + 1) / V, r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(a) * r * 0.25, y * 0.9, Math.sin(a) * r * 0.25], 3 * i); nrm.set([Math.cos(a) * r, y, Math.sin(a) * r], 3 * i);
      const b0 = Math.floor(i / 500) % BONES; let s = 0; const ws = [];
      for (let k = 0; k < 8; k++) { ws.push(1 / (k + 1)); s += ws[k]; }
      for (let k = 0; k < 4; k++) { si[4 * i + k] = (b0 + k) % BONES; sw[4 * i + k] = ws[k] / s; si2[4 * i + k] = (b0 + 4 + k) % BONES; sw2[4 * i + k] = ws[4 + k] / s; }
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    [[pos, 3], [nrm, 3], [si, 4], [sw, 4], [si2, 4], [sw2, 4]].forEach(([d, n], l) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 0, 0); });
    // the bones: identity-ish matrices with a little turn, one RGBA32F texel a column, as three's bone texture
    const bt = new Float32Array(SIDE * SIDE * 4);
    for (let b = 0; b < BONES; b++) { const c = Math.cos(b * 0.01), s = Math.sin(b * 0.01); bt.set([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1], b * 16); }
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, SIDE, SIDE, 0, gl.RGBA, gl.FLOAT, bt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const progs = { 1: prog(1), 2: prog(2), 4: prog(4), 8: prog(8) };
    // a small viewport: the points cost a pixel each at most
    gl.viewport(0, 0, 64, 64);
    const VP = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0.1, 0, 0, 0, 0, 1]);
    const draw = (k) => {
      const P = progs[k]; gl.useProgram(P.p); gl.uniformMatrix4fv(P.vp, false, VP); gl.uniform1i(P.bt, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(vao);
      gl.clear(gl.COLOR_BUFFER_BIT);
      for (let m = 0; m < N; m++) { gl.uniform3f(P.at, ((m % 10) - 4.5) * 0.1, Math.floor(m / 10) * 0.05 - 0.15, 0); for (let r = 0; r < R; r++) gl.drawArrays(gl.POINTS, 0, V); }
    };
    // (the interval read by performance.now() in the callback: the callback's own timestamp is the frame's begin time,
    // which Chromium snaps when frames are uncapped (14 Dec 2026: an empty frame read 0 ms, the rest 1.2 ms steps))
    const frame = () => new Promise((ok) => requestAnimationFrame(ok));
    const med = (a) => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; };
    const run = async (k) => {
      let last = 0; const ts = [];
      for (let f = 0; f < 60 + F; f++) { await frame(); const t = performance.now(); draw(k); if (f >= 60) ts.push(t - last); last = t; }
      return med(ts.slice(1));
    };
    // (each program used once first: nothing compiles inside a timed block)
    for (const k of [1, 2, 4, 8]) { draw(k); await frame(); }
    const res = { 1: [], 2: [], 4: [], 8: [] }, empty = [];
    const none = async () => { let last = 0; const ts = []; for (let f = 0; f < 30 + F; f++) { await frame(); const t = performance.now(); gl.clear(gl.COLOR_BUFFER_BIT); if (f >= 30) ts.push(t - last); last = t; } return med(ts.slice(1)); };
    for (let r = 0; r < ROUNDS; r++) {
      const order = r & 1 ? [8, 4, 2, 1] : [1, 2, 4, 8];
      empty.push(await none());
      for (const k of order) res[k].push(await run(k));
    }
    return { empty: med(empty), res: Object.fromEntries(Object.entries(res).map(([k, v]) => [k, med(v)])), all: res };
  }, { N, V, R, F, ROUNDS });
  const mv = (N * R * V) / 1e6;
  console.log(`${N} meshes x ${R} draws x ${V} vertices = ${mv.toFixed(1)} M vertices a frame; empty frame ${out.empty.toFixed(3)} ms`);
  for (const k of [1, 2, 4, 8]) console.log(`  ${k} influence(s): ${out.res[k].toFixed(3)} ms a frame, ${((out.res[k] - out.empty) / mv).toFixed(4)} ms a million vertices  (rounds ${out.all[k].map((x) => x.toFixed(2)).join(' ')})`);
  console.log(`  a million vertices an influence: 1->2 ${((out.res[2] - out.res[1]) / mv).toFixed(4)}, 2->4 ${((out.res[4] - out.res[2]) / mv / 2).toFixed(4)}, 4->8 ${((out.res[8] - out.res[4]) / mv / 4).toFixed(4)} ms`);
} finally { await browser.close(); }
