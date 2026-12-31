// The page's live room: two rooms with a doorway, a lamp in each. "Path traced" follows every ray (the truth); "Saved
// bounce" follows them once to a grid of points, one lamp at a time in white, and reads those; "Today" has no bounce.
// It shows the look and the error. It is not the game's shader, and says nothing of its cost.
(() => {
  const cv = document.getElementById('room'), note = document.getElementById('room-note');
  const gl = cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { note.textContent = 'This browser cannot draw the live room.'; return; }
  const VS = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const LIB = `#version 300 es
  precision highp float; precision highp int; precision highp sampler2D;
  uniform int uKind, uFrame, uBounces, uOrder; uniform vec3 uWall, uFloor, uLampC[2]; uniform vec3 uLo[2], uHi[2]; uniform ivec3 uN[2]; uniform int uOff[2];
  uniform int uProbes; uniform bool uOne; uniform vec3 uEst[2]; uniform sampler2D uGrid;
  const float PI = 3.14159265; uint rs;
  float rnd() { rs = rs * 747796405u + 2891336453u; uint w = ((rs >> ((rs >> 28u) + 4u)) ^ rs) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.0; }
  void seed(ivec2 p, int s) { rs = uint(p.x) * 1973u + uint(p.y) * 9277u + uint(s) * 26699u + 1u; rnd(); rnd(); }
  const vec3 RL = vec3(0.0), RH = vec3(6.2, 2.8, 5.0);
  void bx(vec3 o, vec3 d, vec3 a, vec3 b, int id, inout float t, inout vec3 n, inout int m) {
    vec3 u = (a - o) / d, v = (b - o) / d, lo = min(u, v), hi = max(u, v); float e = max(max(lo.x, lo.y), lo.z), x = min(min(hi.x, hi.y), hi.z);
    if (e < x && e > 1e-4 && e < t) { t = e; m = id; n = -sign(d) * (e == lo.x ? vec3(1, 0, 0) : e == lo.y ? vec3(0, 1, 0) : vec3(0, 0, 1)); } }
  float hit(vec3 o, vec3 d, out vec3 n, out int m) {
    vec3 h = (mix(RL, RH, step(0.0, d)) - o) / d; float t = min(h.x, min(h.y, h.z));
    if (t == h.y) { n = vec3(0, -sign(d.y), 0); m = d.y > 0.0 ? 1 : 0; } else { n = t == h.x ? vec3(-sign(d.x), 0, 0) : vec3(0, 0, -sign(d.z)); m = 2; }
    bx(o, d, vec3(4.0, 0, 0), vec3(4.12, 2.8, 1.2), 2, t, n, m); bx(o, d, vec3(4.0, 0, 2.15), vec3(4.12, 2.8, 5.0), 2, t, n, m); bx(o, d, vec3(4.0, 2.05, 1.2), vec3(4.12, 2.8, 2.15), 2, t, n, m);
    bx(o, d, vec3(1.3, 0.70, 0.9), vec3(2.7, 0.75, 1.7), 3, t, n, m);
    bx(o, d, vec3(1.34, 0, 0.94), vec3(1.40, 0.70, 1.0), 3, t, n, m); bx(o, d, vec3(2.60, 0, 0.94), vec3(2.66, 0.70, 1.0), 3, t, n, m);
    bx(o, d, vec3(1.34, 0, 1.60), vec3(1.40, 0.70, 1.66), 3, t, n, m); bx(o, d, vec3(2.60, 0, 1.60), vec3(2.66, 0.70, 1.66), 3, t, n, m);
    bx(o, d, vec3(0.0, 0, 1.9), vec3(0.45, 1.9, 2.8), 4, t, n, m);
    return t; }
  vec3 alb(int m) { return m == 0 ? uFloor : m == 1 ? vec3(0.78) : m == 2 ? uWall : m == 3 ? vec3(0.34, 0.20, 0.11) : vec3(0.42, 0.30, 0.20); }
  vec3 lampAt(int l) { float y = uKind == 0 ? 2.795 : uKind == 1 ? 2.74 : 2.35; return l == 0 ? vec3(2.0, y, 2.5) : vec3(5.2, y, 2.6); }
  // the light straight from lamp l, of one lumen, on a surface (lux)
  float direct(vec3 x, vec3 n, int l) {
    vec3 c = lampAt(l); float a = rnd() * 6.2831853, r = sqrt(rnd());
    if (uKind < 2) c.xz += vec2(cos(a), sin(a)) * r * (uKind == 0 ? 0.09 : 0.17); else c += (vec3(rnd(), rnd(), rnd()) - 0.5) * 0.07;
    vec3 v = c - x; float d2 = dot(v, v), d = sqrt(d2); v /= d; float k = dot(n, v); if (k <= 0.0) return 0.0;
    float i = uKind == 2 ? 1.0 / (4.0 * PI) : max(v.y, 0.0) / PI; if (uKind == 0) i *= smoothstep(0.42, 0.62, v.y) * 1.36;
    if (i <= 0.0) return 0.0; vec3 nn; int mm; if (hit(x + n * 1e-3, v, nn, mm) < d - 2e-3) return 0.0; return i * k / d2; }
  vec3 cosDir(vec3 n) { float a = rnd() * 6.2831853, z = rnd() * 2.0 - 1.0; return normalize(n + vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z) * 0.9999); }
  // light arriving along a ray after one or more bounces (lamp l alone, one lumen, white), times pi
  vec3 along(vec3 o, vec3 d, int l) { vec3 th = vec3(1), s = vec3(0), n; int m;
    for (int b = 0; b < uBounces; b++) { float t = hit(o, d, n, m); o += d * t; th *= alb(m); s += th * direct(o, n, l); o += n * 1e-3; d = cosDir(n); } return s; }
  const float Y0 = 0.282095, Y1 = 0.488603;
  float sh(int c, vec3 d) { return c == 0 ? Y0 : c == 1 ? Y1 * d.y : c == 2 ? Y1 * d.z : c == 3 ? Y1 * d.x : c == 4 ? 1.092548 * d.x * d.y : c == 5 ? 1.092548 * d.y * d.z : c == 6 ? 0.315392 * (3.0 * d.z * d.z - 1.0) : c == 7 ? 1.092548 * d.x * d.z : 0.546274 * (d.x * d.x - d.y * d.y); }
  vec3 at(int i) { return texelFetch(uGrid, ivec2(i & 511, i >> 9), 0).rgb; }
  vec3 saved(vec3 x, vec3 n, int g, int l) {
    vec3 cell = (uHi[g] - uLo[g]) / vec3(uN[g]), q = (x + n * 0.08 - uLo[g]) / cell - 0.5; q = clamp(q, vec3(0), vec3(uN[g] - 1)); ivec3 i0 = min(ivec3(q), max(uN[g] - 2, ivec3(0))); vec3 f = q - vec3(i0), s = vec3(0);
    int top = uOrder == 0 ? 1 : uOrder == 1 ? 4 : 9;
    for (int c = 0; c < top; c++) { vec3 v = vec3(0);
      for (int k = 0; k < 8; k++) { ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2), j = min(i0 + o, uN[g] - 1); vec3 w = mix(1.0 - f, f, vec3(o));
        v += w.x * w.y * w.z * at((l * 9 + c) * uProbes + uOff[g] + j.x + uN[g].x * (j.y + uN[g].y * j.z)); }
      s += v * sh(c, n) * (c == 0 ? PI : c < 4 ? 2.0943951 : 0.7853982); }
    return max(s, vec3(0)); }
  vec3 savedAll(vec3 x, vec3 n) { float w = uOne ? 0.0 : smoothstep(4.0, 4.12, x.x + n.x * 0.01); vec3 s = vec3(0);
    for (int l = 0; l < 2; l++) { if (w < 1.0) s += (1.0 - w) * saved(x, n, 0, l) * uLampC[l]; if (w > 0.0) s += w * saved(x, n, 1, l) * uLampC[l]; } return s; }
  // lux: 0 today, 1 saved, 2 traced, 3 the one-line estimate; part 1 = the bounce alone
  vec3 lux(vec3 x, vec3 n, int mode, bool part) { vec3 s = vec3(0);
    for (int l = 0; l < 2; l++) { if (!part) s += direct(x, n, l) * uLampC[l]; if (mode == 2) s += along(x + n * 1e-3, cosDir(n), l) * uLampC[l]; }
    if (mode == 1) s += savedAll(x, n); if (mode == 3) s += uEst[x.x + n.x * 0.01 < 4.06 ? 0 : 1]; if (mode == 0) s += vec3(0.30, 0.38, 0.55) * (0.8 + 0.4 * n.y); return s; }
  `;
  const GRID = LIB + `uniform sampler2D uPrev; uniform int uRays; uniform bool uFalsePts; out vec4 o;
  void main() { ivec2 px = ivec2(gl_FragCoord.xy); int i = px.y * 512 + px.x, p = i % uProbes, lc = i / uProbes, l = lc / 9, c = lc % 9; if (l > 1) discard;
    int g = p >= uOff[1] ? 1 : 0; if (uOne) g = 0; int q = p - uOff[g]; ivec3 j = ivec3(q % uN[g].x, (q / uN[g].x) % uN[g].y, q / (uN[g].x * uN[g].y));
    vec3 x = uLo[g] + (vec3(j) + 0.5) * (uHi[g] - uLo[g]) / vec3(uN[g]), s = vec3(0);
    seed(ivec2(p, l), uFrame);                                                // the same rays for all nine numbers of a point
    if (x.x > 3.98 && x.x < 4.14 && !(x.z > 1.2 && x.z < 2.15 && x.y < 2.05)) x.x = 3.98;
    if (!uFalsePts && x.x < 0.47 && x.y < 1.92 && x.z > 1.88 && x.z < 2.82) x.x = 0.52;   // a point inside the cupboard is moved out of it
    for (int r = 0; r < uRays; r++) { float z = rnd() * 2.0 - 1.0, a = rnd() * 6.2831853; vec3 d = vec3(sqrt(1.0 - z * z) * vec2(cos(a), sin(a)), z); s += along(x, d, l) / PI * sh(c, d); }
    o = vec4(texelFetch(uPrev, px, 0).rgb + s * 4.0 * PI / float(uRays), 1.0); }`;
  const VIEW = LIB + `uniform sampler2D uPrev; uniform vec2 uRes; uniform int uMode, uLeft; uniform float uCut; uniform bool uPart, uClay, uNext; out vec4 o;
  void main() { ivec2 px = ivec2(gl_FragCoord.xy); seed(px, uFrame); vec2 p = (gl_FragCoord.xy - 0.5 + vec2(rnd(), rnd())) * 2.0 - uRes; p /= uRes.y;
    vec3 ro = uNext ? vec3(6.0, 1.5, 0.3) : vec3(0.35, 1.5, 4.75), f = normalize((uNext ? vec3(4.3, 1.55, 3.3) : vec3(2.95, 1.62, 1.2)) - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f), rd = normalize(f + (p.x * r + p.y * u) * 0.80), n; int m;
    int mode = gl_FragCoord.x < uCut * uRes.x ? uLeft : uMode; float t = hit(ro, rd, n, m); vec3 c = lux(ro + rd * t, n, mode, uPart) * (uClay ? vec3(0.6) : alb(m)) / PI;
    for (int l = 0; l < 2; l++) { vec3 q = lampAt(l); if (uKind == 2) { vec3 w = q - ro; float b = dot(w, rd); if (b > 0.0 && b < t && length(w - rd * b) < 0.045) c = uLampC[l] * 0.4; }
      else { float s = (q.y - ro.y) / rd.y; if (s > 0.0 && s < t + 0.09 && length((ro + rd * s - q).xz) < (uKind == 0 ? 0.09 : 0.17)) c = uLampC[l] * 0.4; } }
    o = vec4(texelFetch(uPrev, px, 0).rgb + c, 1.0); }`;
  const LUXP = LIB + `uniform sampler2D uPrev; out vec4 o; const vec3 P[6] = vec3[6](vec3(2.8, 2.8, 2.5), vec3(2.0, 1.5, 0.0), vec3(3.2, 0.0, 3.4), vec3(2.0, 0.0, 1.3), vec3(5.4, 2.8, 0.8), vec3(4.12, 2.4, 4.2)), N[6] = vec3[6](vec3(0, -1, 0), vec3(0, 0, 1), vec3(0, 1, 0), vec3(0, 1, 0), vec3(0, -1, 0), vec3(1, 0, 0));
  void main() { ivec2 px = ivec2(gl_FragCoord.xy); seed(px, uFrame); vec3 s = vec3(0); for (int i = 0; i < 64; i++) s += lux(P[px.x], N[px.x], px.y, false); o = vec4(texelFetch(uPrev, px, 0).rgb + s / 64.0, 1.0); }`;
  const SHOW = `#version 300 es
  precision highp float; uniform sampler2D uPrev; uniform float uNs, uExp, uCut; uniform vec2 uRes; out vec4 o;
  void main() { vec3 c = texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0).rgb / uNs * uExp; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
    if (uCut > 0.0 && abs(gl_FragCoord.x - uCut * uRes.x) < 1.5) c = vec3(0.95); o = vec4(c, 1.0); }`;
  const prog = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = new Map(); return { p, u: (n) => { if (!u.has(n)) u.set(n, gl.getUniformLocation(p, n)); return u.get(n); } }; };
  const P = { grid: prog(GRID), view: prog(VIEW), lux: prog(LUXP), show: prog(SHOW) };
  const pair = (w, h) => ({ w, h, n: 0, i: 0, t: [0, 1].map(() => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; }) });
  const wipe = (a) => { for (const x of a.t) { gl.bindFramebuffer(gl.FRAMEBUFFER, x.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } a.n = 0; };
  const W = 960, H = 600; cv.width = W; cv.height = H;
  const view = pair(W, H), lx = pair(6, 4); let grid = null, avg = null, g, frame = 0;
  // grids: what the lamps bounce, summed in `grid`, its mean copied into `avg` for the readers
  const COPY = prog(`#version 300 es
  precision highp float; uniform sampler2D uPrev; uniform float uNs; out vec4 o; void main() { o = texelFetch(uPrev, ivec2(gl_FragCoord.xy), 0) / uNs; }`);
  const S = window.roomState = { kind: 0, on: [true, false], lm: [1200, 800], k: [3000, 6000], wall: 'cream', floor: 'tile', mode: 1, left: 0, cut: 0.5, part: false, clay: false, next: false, step: 0.5, order: 1, one: false, bounces: 6, eye: 1 };
  const WALL = { cream: [0.74, 0.68, 0.55], blue: [0.14, 0.33, 0.58], green: [0.22, 0.5, 0.3], red: [0.55, 0.12, 0.09], block: [0.35, 0.34, 0.32] }, FLOOR = { tile: [0.62, 0.6, 0.56], red: [0.34, 0.12, 0.07], dark: [0.12, 0.09, 0.07] };
  const kelvin = (k) => { const t = k / 100, r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, gr = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
    const c = [r, gr, b].map((v) => (Math.min(255, Math.max(0, v)) / 255) ** 2.2), y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => (v / y) ** 0.45); };      // (the eye gets used to a lamp's colour: under half of it is left)
  const layout = () => { const one = S.one, lo = [[0, 0, 0], [4.12, 0, 0]], hi = [[one ? 6.2 : 4, 2.8, 5], [6.2, 2.8, 5]], N = lo.map((l, i) => l.map((v, k) => Math.max(1, Math.round((hi[i][k] - v) / S.step)))), a = N[0][0] * N[0][1] * N[0][2], b = one ? 0 : N[1][0] * N[1][1] * N[1][2];
    return { lo: lo.flat(), hi: hi.flat(), N: N.flat(), off: [0, one ? 1e9 : a], probes: a + b }; };
  const RAYS = 32, ENOUGH = 128;                                  // 4,096 rays a point in all
  let baked = 0, t0 = 0, took = 0;
  const set = (q) => { gl.useProgram(q.p); gl.uniform1i(q.u('uKind'), S.kind); gl.uniform1i(q.u('uFrame'), ++frame); gl.uniform1i(q.u('uBounces'), S.bounces); gl.uniform1i(q.u('uOrder'), S.order); gl.uniform3fv(q.u('uWall'), WALL[S.wall]); gl.uniform3fv(q.u('uFloor'), FLOOR[S.floor]);
    gl.uniform3fv(q.u('uLampC'), [0, 1].flatMap((l) => kelvin(S.k[l]).map((v) => v * (S.on[l] ? S.lm[l] : 0)))); gl.uniform3fv(q.u('uLo'), g.lo); gl.uniform3fv(q.u('uHi'), g.hi); gl.uniform3iv(q.u('uN'), g.N); gl.uniform1iv(q.u('uOff'), g.off); gl.uniform1i(q.u('uProbes'), g.probes); gl.uniform1i(q.u('uOne'), S.one ? 1 : 0);
    gl.uniform3fv(q.u('uEst'), estimate()); gl.uniform1i(q.u('uPrev'), 0); gl.uniform1i(q.u('uGrid'), 1); };
  // the estimate: a lamp's lumens x r / ((1 - r) x the room's area), one even colour for the whole room; its walls' and floor's colours counted
  const estimate = () => [[4, 5], [2.08, 5]].flatMap(([w, d], l) => { const fl = w * d, wa = 2 * 2.8 * (w + d), area = 2 * fl + wa, c = kelvin(S.k[l]); return [0, 1, 2].map((i) => { const m = (fl * (0.78 + FLOOR[S.floor][i]) + wa * WALL[S.wall][i]) / area; return S.on[l] ? (S.lm[l] * c[i] * m) / ((1 - m) * area) : 0; }); });
  const add = (q, a, more) => { set(q); more?.(q); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, q === P.grid ? null : avg.t[0].t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t[a.i].t); a.i ^= 1; gl.bindFramebuffer(gl.FRAMEBUFFER, a.t[a.i].f); gl.viewport(0, 0, a.w, a.h); gl.drawArrays(gl.TRIANGLES, 0, 3); a.n++; };
  const clean = () => { wipe(view); wipe(lx); };
  const bake = () => { g = layout(); const h = Math.ceil((g.probes * 18) / 512); for (const a of [grid, avg]) if (a) for (const x of a.t) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } grid = pair(512, h); avg = pair(512, h); wipe(grid); wipe(avg); baked = 0; t0 = performance.now(); took = 0; clean(); };
  let seen = true; new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(cv);
  const buf = new Float32Array(6 * 4 * 4), names = ['Ceiling, 80 cm from the lamp', 'Wall, eye height', 'Floor', 'Floor under the table', 'Next room’s ceiling', 'Next room, back of the wall'];
  const table = document.getElementById('luxes'); let say = 0;
  const tick = () => { requestAnimationFrame(tick); if (!seen || document.hidden) return;
    if (baked < ENOUGH) { for (let i = 0; i < (S.step < 0.3 ? 2 : 8) && baked < ENOUGH; i++, baked++) add(P.grid, grid, (q) => { gl.uniform1i(q.u('uRays'), RAYS); gl.uniform1i(q.u('uFalsePts'), S.one ? 1 : 0); });
      gl.useProgram(COPY.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, grid.t[grid.i].t); gl.uniform1i(COPY.u('uPrev'), 0); gl.uniform1f(COPY.u('uNs'), baked); gl.bindFramebuffer(gl.FRAMEBUFFER, avg.t[0].f); gl.viewport(0, 0, avg.w, avg.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (baked >= ENOUGH) took = performance.now() - t0; clean(); }
    if (view.n < 700) { add(P.view, view, (q) => { gl.uniform2f(q.u('uRes'), W, H); gl.uniform1i(q.u('uMode'), S.mode); gl.uniform1i(q.u('uLeft'), S.left); gl.uniform1f(q.u('uCut'), S.cut); gl.uniform1i(q.u('uPart'), S.part ? 1 : 0); gl.uniform1i(q.u('uClay'), S.clay ? 1 : 0); gl.uniform1i(q.u('uNext'), S.next ? 1 : 0); }); add(P.lux, lx);
      gl.useProgram(P.show.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, view.t[view.i].t); gl.uniform1i(P.show.u('uPrev'), 0); gl.uniform1f(P.show.u('uNs'), view.n); gl.uniform1f(P.show.u('uExp'), (S.next ? 0.4 : 0.042) * S.eye); gl.uniform1f(P.show.u('uCut'), S.cut); gl.uniform2f(P.show.u('uRes'), W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (++say % 20 === 0 && lx.n) { gl.bindFramebuffer(gl.FRAMEBUFFER, lx.t[lx.i].f); gl.readPixels(0, 0, 6, 4, gl.RGBA, gl.FLOAT, buf); const v = window.roomLux = names.map((n, i) => [n, ...[0, 3, 1, 2].map((m) => { const k = (m * 6 + i) * 4; return (0.2126 * buf[k] + 0.7152 * buf[k + 1] + 0.0722 * buf[k + 2]) / lx.n; })]);
      table.innerHTML = '<tr><th>Light falling on it, lux</th><th>Today</th><th>One-line</th><th>Saved</th><th>Traced</th></tr>' + v.map((r) => `<tr><td>${r[0]}</td>${r.slice(1).map((x) => `<td>${x < 10 ? x.toFixed(1) : Math.round(x)}</td>`).join('')}</tr>`).join('');
      window.roomBake = { points: g.probes, took, frames: lx.n }; note.textContent = took ? `${g.probes} points, traced in ${(took / 1000).toFixed(1)} s on this graphics card. Switching, dimming and colouring a lamp reuse them.` : 'Tracing the points…'; } };
  window.roomBakeNow = bake; window.roomDraw = clean;
  const cut = (e) => { const r = cv.getBoundingClientRect(); S.cut = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); clean(); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); cut(e); }); cv.addEventListener('pointermove', (e) => { if (e.buttons) cut(e); });
  bake(); tick();
})();
