// Skin once on the GPU (transform feedback, ANGLE/Metal) against sending CPU-skinned meshes, on this machine (13 Dec 2026).
// N people of V vertices: (a) 'upload': each frame each person's posed positions and normals sent (bufferSubData, 24 B
// a vertex), as Adam does now; (b) 'tf': each frame each person's 163 bone matrices into one bone texture (texSubImage),
// then one transform-feedback pass a person (8 influences, rasterizer off) writing positions and normals into the
// buffers the draw reads. Both then draw every person (a plain lit shader, 2 passes to stand for the main and shadow).
// Uncapped frame intervals, median of 240 frames after 60, each case twice in ABBA order.
const ROOT = new URL('../../../', import.meta.url).pathname;
const { launchGpuBrowser } = await import(ROOT + 'tools/human/lib.mjs');
const browser = await launchGpuBrowser({ uncapped: true });
const argv = process.argv.slice(2), opt = (k, d) => argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const N = Number(opt('people', '60')), V = Number(opt('verts', '20000'));
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.setContent('<canvas id=c width=1280 height=720></canvas>');
  const out = await page.evaluate(async ({ N, V }) => {
    const gl = document.getElementById('c').getContext('webgl2', { antialias: false });
    const B = 163, INF = 8;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = (vs, fs, tf) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); if (tf) gl.transformFeedbackVaryings(p, tf, gl.SEPARATE_ATTRIBS); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    // the skin pass: rest position, normal, 8 bones (u16 as uvec4 x2), 8 weights; the person's row of the bone texture
    const skinVS = `#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in uvec4 aB0; layout(location=3) in uvec4 aB1; layout(location=4) in vec4 aW0; layout(location=5) in vec4 aW1;
      uniform highp sampler2D uBones; uniform int uRow;
      out vec3 vP; out vec3 vN;
      mat4 bone(uint b) { int x = int(b) * 3; return transpose(mat4(texelFetch(uBones, ivec2(x, uRow), 0), texelFetch(uBones, ivec2(x + 1, uRow), 0), texelFetch(uBones, ivec2(x + 2, uRow), 0), vec4(0, 0, 0, 1))); }
      void main() {
        mat4 m = bone(aB0.x) * aW0.x + bone(aB0.y) * aW0.y + bone(aB0.z) * aW0.z + bone(aB0.w) * aW0.w + bone(aB1.x) * aW1.x + bone(aB1.y) * aW1.y + bone(aB1.z) * aW1.z + bone(aB1.w) * aW1.w;
        vP = (m * vec4(aP, 1.0)).xyz; vN = normalize(mat3(m) * aN);
      }`;
    const skinFS = `#version 300 es
      precision highp float; out vec4 o; void main() { o = vec4(0); }`;
    const drawVS = `#version 300 es
      layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform vec3 uAt; uniform mat4 uVP; out vec3 vN;
      void main() { vN = aN; gl_Position = uVP * vec4(aP + uAt, 1.0); }`;
    const drawFS = `#version 300 es
      precision highp float; in vec3 vN; out vec4 o; void main() { o = vec4(vec3(0.3 + 0.7 * max(dot(normalize(vN), normalize(vec3(0.4, 0.8, 0.3))), 0.0)), 1.0); }`;
    const pSkin = prog(skinVS, skinFS, ['vP', 'vN']), pDraw = prog(drawVS, drawFS);
    // one body: a sphere-ish cloud of V vertices in triangles (index), rest data shared by everyone
    const rest = new Float32Array(V * 3), nrm = new Float32Array(V * 3), bi = new Uint16Array(V * 8), w = new Float32Array(V * 8);
    for (let i = 0; i < V; i++) { const a = i * 2.399963, y = 1 - (2 * i + 1) / V, r = Math.sqrt(1 - y * y); rest.set([Math.cos(a) * r * 0.25, y * 0.9 + 0.9, Math.sin(a) * r * 0.25], 3 * i); nrm.set([Math.cos(a) * r, y, Math.sin(a) * r], 3 * i); let s = 0; for (let k = 0; k < 8; k++) { bi[8 * i + k] = (i * 7 + k * 13) % B; w[8 * i + k] = 1 / (k + 1); s += w[8 * i + k]; } for (let k = 0; k < 8; k++) w[8 * i + k] /= s; }
    const idx = new Uint32Array((V - 2) * 3); for (let i = 0; i < V - 2; i++) idx.set([i, i + 1, i + 2], 3 * i);
    const buf = (t, d, u = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, u); return b; };
    const restB = buf(gl.ARRAY_BUFFER, rest), nrmB = buf(gl.ARRAY_BUFFER, nrm), biB = buf(gl.ARRAY_BUFFER, bi), wB = buf(gl.ARRAY_BUFFER, w), ixB = buf(gl.ELEMENT_ARRAY_BUFFER, idx);
    const skinVAO = gl.createVertexArray(); gl.bindVertexArray(skinVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, restB); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, nrmB); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, biB); gl.enableVertexAttribArray(2); gl.vertexAttribIPointer(2, 4, gl.UNSIGNED_SHORT, 16, 0); gl.enableVertexAttribArray(3); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_SHORT, 16, 8);
    gl.bindBuffer(gl.ARRAY_BUFFER, wB); gl.enableVertexAttribArray(4); gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 32, 0); gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 16);
    gl.bindVertexArray(null);
    // each person: its own posed position and normal buffers, and a VAO drawing them
    const people = [];
    for (let p = 0; p < N; p++) {
      const pos = buf(gl.ARRAY_BUFFER, rest.byteLength, gl.DYNAMIC_DRAW), nr = buf(gl.ARRAY_BUFFER, nrm.byteLength, gl.DYNAMIC_DRAW);
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, pos); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, nr); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ixB);
      gl.bindVertexArray(null);
      people.push({ pos, nr, vao, at: [((p % 10) - 4.5) * 0.7, 0, -3 - Math.floor(p / 10) * 0.8] });
    }
    const tfo = gl.createTransformFeedback();
    // the bone texture: 3 texels a bone, a row a person
    const bones = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, bones); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, B * 3, N);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const pal = new Float32Array(B * 12 * N);
    // CPU-posed meshes (the upload case sends these; their making is not timed: it is the workers')
    const posed = rest.slice(), posedN = nrm.slice();
    const vp = new Float32Array([1.2, 0, 0, 0, 0, 2.1, 0, 0, 0, 0, -1.001, -1, 0, -1.6, -0.2, 6]);
    let frame = 0;
    const draw = () => {
      gl.useProgram(pDraw);
      gl.uniformMatrix4fv(gl.getUniformLocation(pDraw, 'uVP'), false, vp);
      const uAt = gl.getUniformLocation(pDraw, 'uAt');
      for (let pass = 0; pass < 2; pass++) for (const q of people) { gl.bindVertexArray(q.vao); gl.uniform3fv(uAt, q.at); gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0); }
      gl.bindVertexArray(null);
    };
    const step = (mode) => {
      frame++;
      gl.viewport(0, 0, 1280, 720); gl.clearColor(0.1, 0.1, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
      const t = frame * 0.05;
      if (mode === 'upload') {
        for (const q of people) {
          posed[0] = t;
          gl.bindBuffer(gl.ARRAY_BUFFER, q.pos); gl.bufferSubData(gl.ARRAY_BUFFER, 0, posed);
          gl.bindBuffer(gl.ARRAY_BUFFER, q.nr); gl.bufferSubData(gl.ARRAY_BUFFER, 0, posedN);
        }
      } else if (mode === 'tf') {
        for (let p = 0; p < N; p++) for (let b = 0; b < B; b++) { const o = (p * B + b) * 12, c = Math.cos(t + b * 0.01), s = Math.sin(t + b * 0.01) * 0.05; pal[o] = c; pal[o + 1] = -s; pal[o + 2] = 0; pal[o + 3] = 0; pal[o + 4] = s; pal[o + 5] = c; pal[o + 6] = 0; pal[o + 7] = 0; pal[o + 8] = 0; pal[o + 9] = 0; pal[o + 10] = 1; pal[o + 11] = 0; }
        gl.bindTexture(gl.TEXTURE_2D, bones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, B * 3, N, gl.RGBA, gl.FLOAT, pal);
        gl.useProgram(pSkin);
        gl.uniform1i(gl.getUniformLocation(pSkin, 'uBones'), 0);
        const uRow = gl.getUniformLocation(pSkin, 'uRow');
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.enable(gl.RASTERIZER_DISCARD);
        gl.bindVertexArray(skinVAO);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tfo);
        for (let p = 0; p < N; p++) {
          gl.uniform1i(uRow, p);
          gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, people[p].pos);
          gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, people[p].nr);
          gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, V); gl.endTransformFeedback();
        }
        gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, null);
        gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
        gl.bindVertexArray(null);
        gl.disable(gl.RASTERIZER_DISCARD);
      }
      draw();
    };
    const errs = {};
    const run0 = (mode) => new Promise((ok) => {
      const xs = [], cpu = []; let last = 0, k = 0;
      const f = (now) => { if (last && k > 60) xs.push(now - last); last = now; const t0 = performance.now(); step(mode); cpu.push(performance.now() - t0); const e = gl.getError(); if (e) errs[mode] = e; if (++k < 300) requestAnimationFrame(f); else { xs.sort((a, b) => a - b); cpu.sort((a, b) => a - b); ok({ mode, p50: +xs[xs.length >> 1].toFixed(2), p99: +xs[Math.floor(xs.length * 0.99)].toFixed(2), cpu: +cpu[cpu.length >> 1].toFixed(2) }); } };
      requestAnimationFrame(f);
    });
    const res = [];
    for (const m of ['upload', 'tf', 'tf', 'upload', 'none']) res.push(await run0(m));
    const chk = new Float32Array(3); gl.bindBuffer(gl.ARRAY_BUFFER, people[0].pos); gl.getBufferSubData(gl.ARRAY_BUFFER, 0, chk);
    return { errs, res, firstVertex: [...chk].map((x) => +x.toFixed(4)), rest0: [...rest.subarray(0, 3)].map((x) => +x.toFixed(4)) };
  }, { N, V });
  console.log(JSON.stringify({ N, V, ...out }));
} finally { await browser.close(); }
