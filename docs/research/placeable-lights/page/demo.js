// The page's live yard: what each kind of light does to a wall, a floor, a post and a box. Each light is summed from many
// points over its real shape with a ray to each (the answer a cheaper form in the game is judged against), so this is the
// look aimed at, not the game's shader or its cost. Drawn only when something changes, or while a light flickers.
(() => {
  const canvas = document.getElementById('yard'), gl = canvas.getContext('webgl2', { antialias: false });
  if (!gl) { document.getElementById('yard-note').textContent = 'This browser has no WebGL2, so the yard cannot be drawn.'; return; }
  const VS = `#version 300 es
  void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
  const FS = `#version 300 es
  precision highp float;
  uniform vec2 uRes; uniform vec3 uCol; uniform int uType; uniform float uW, uH, uIn, uOut, uTilt, uReach, uK, uHigh, uYaw, uOff;
  uniform bool uDot, uShadow, uGlow, uFalse;
  out vec4 o;
  const int N = 25;
  float box(vec3 ro, vec3 rd, vec3 c, vec3 b, out vec3 n) {
    vec3 m = 1.0 / rd, k = abs(m) * b, q = m * (ro - c), a = -q - k, z = -q + k;
    float t0 = max(max(a.x, a.y), a.z), t1 = min(min(z.x, z.y), z.z);
    if (t0 > t1 || t1 < 0.0 || t0 < 0.0) return 1e9;
    n = -sign(rd) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz); return t0;
  }
  float hit(vec3 ro, vec3 rd, out vec3 n, out int m) {
    float t = 1e9; vec3 k; float d;
    if (rd.y < 0.0) { d = -ro.y / rd.y; if (d > 0.0) { t = d; n = vec3(0, 1, 0); m = 0; } }
    d = box(ro, rd, vec3(0, 1.6, -2.6), vec3(5.0, 1.6, 0.12), k); if (d < t) { t = d; n = k; m = 1; }
    d = box(ro, rd, vec3(1.7, 0.35, -0.7), vec3(0.45, 0.35, 0.35), k); if (d < t) { t = d; n = k; m = 2; }
    d = box(ro, rd, vec3(-1.5, 1.2, -0.9), vec3(0.06, 1.2, 0.06), k); if (d < t) { t = d; n = k; m = 3; }
    return t;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    vec3 L = vec3(0.0, uHigh, -2.48 + uOff), ax = vec3(cos(uYaw), 0, sin(uYaw)), fw = vec3(sin(uYaw), 0, -cos(uYaw));
    vec3 dir = normalize(fw * cos(uTilt) - vec3(0, sin(uTilt), 0)), ay = cross(ax, dir);
    vec3 ro = vec3(0.6, 1.75, 5.2), ta = vec3(0.0, 1.1, -1.4), f = normalize(ta - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
    vec2 p = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
    vec3 rd = normalize(p.x * r * 0.62 + p.y * u * 0.62 + f), n = vec3(0), col = vec3(0.004, 0.006, 0.012); int m = -1;
    float t = hit(ro, rd, n, m), lux = 0.0;
    bool area = uType >= 2 && !uDot;
    if (t < 40.0) {
      vec3 x = ro + rd * t, alb = m == 0 ? vec3(0.30, 0.17, 0.10) * (0.7 + 0.5 * noise(x.xz * 9.0)) : m == 1 ? vec3(0.62, 0.55, 0.44) * (0.88 + 0.14 * noise(x.xy * vec2(7.0, 3.0))) : m == 2 ? vec3(0.45, 0.06, 0.04) : vec3(0.4);
      float gloss = m == 2 ? 60.0 : 18.0, ks = m == 2 ? 0.5 : 0.04, sp = 0.0, jit = hash(gl_FragCoord.xy);
      int count = area ? N : 1;
      for (int i = 0; i < count; i++) {
        vec3 q = L;
        if (area) {
          float a = (float(i) + jit) / float(N), b = fract(float(i) * 0.61803 + jit);
          if (uType == 2) q += ax * (a - 0.5) * uW;
          else if (uType == 3) q += ax * (a - 0.5) * uW + ay * (b - 0.5) * uH;
          else { float g = b * 6.28318, s = sqrt(a) * uW * 0.5; q += (ax * cos(g) + ay * sin(g)) * s; }
        }
        vec3 v = q - x; float d2 = dot(v, v), d = sqrt(d2); vec3 l = v / d;
        float nl = dot(n, l); if (nl <= 0.0) continue;
        // candela towards this point for one lumen, by the shape
        float ca = -dot(l, dir), I = 1.0 / 12.56637;
        if (uType == 1) { float s = clamp((ca - cos(uOut)) / max(cos(uIn) - cos(uOut), 1e-3), 0.0, 1.0); I = s * s / (6.28318 * (1.0 - cos((uIn + uOut) * 0.5))); }
        else if (area && uType == 2) I = sqrt(max(0.0, 1.0 - pow(dot(l, ax), 2.0))) / 9.8696;
        else if (area) I = max(ca, 0.0) / 3.14159;
        if (I <= 0.0) continue;
        float w = clamp(1.0 - pow(d / uReach, 4.0), 0.0, 1.0);
        float e = I * w * w * nl / max(d2, 0.0025);
        if (uShadow) { vec3 kn; int km; if (hit(x + n * 0.004, l, kn, km) < d - 0.01) continue; }
        lux += e / float(count);
        sp += e / float(count) * pow(max(dot(n, normalize(l - rd)), 0.0), gloss) * ks * gloss * 0.15;
      }
      lux *= uK; col = uCol * (alb * lux + sp * uK) * 0.0125 + alb * vec3(0.010, 0.014, 0.026);
      if (uFalse) { float s = clamp(log2(max(lux, 0.05)) / 10.0 + 0.1, 0.0, 1.0);
        col = clamp(vec3(s * 3.0 - 1.4, 1.4 - abs(s * 3.0 - 1.5), 1.3 - s * 2.6), 0.0, 1.0); o = vec4(pow(col, vec3(0.8)), 1); return; }
    }
    // the lamp itself, and its glow
    vec3 w = L - ro; float on = min(uK / 300.0, 3.0);
    if (area) {
      if (uType == 2) {
        float bb = dot(ax, rd), dd = dot(w, rd), ee = dot(w, ax), s = clamp((bb * dd - ee) / (1.0 - bb * bb), -uW * 0.5, uW * 0.5);
        vec3 q = w + ax * s; float tt = dot(q, rd), ds = length(q - rd * tt);
        if (tt < t) { col += uCol * on * 3.0 * smoothstep(0.024, 0.016, ds); if (uGlow) col += uCol * on * 0.05 / (1.0 + ds * ds * 500.0); }
      } else {
        float tt = dot(w, dir) / dot(rd, dir); vec3 q = rd * tt - w; vec2 c = vec2(dot(q, ax), dot(q, ay));
        bool inn = uType == 3 ? abs(c.x) < uW * 0.5 && abs(c.y) < uH * 0.5 : length(c) < uW * 0.5;
        if (tt > 0.0 && tt < t && inn) col = dot(rd, dir) < 0.0 ? uCol * on * 2.0 : vec3(0.02);
      }
    } else {
      float tt = dot(w, rd), ds = length(w - rd * tt);
      if (tt < t) { col += uCol * on * 3.0 * smoothstep(0.045, 0.03, ds); if (uGlow) col += uCol * on * 0.12 / (1.0 + ds * ds * 260.0); }
    }
    col = col * (2.51 * col + 0.03) / (col * (2.43 * col + 0.59) + 0.14);
    o = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1);
  }`;
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const P = gl.createProgram(); gl.attachShader(P, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(P, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P));
  gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray());
  const U = (n) => gl.getUniformLocation(P, n);
  const lin = (v) => { const c = Math.min(255, Math.max(0, v)) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const kelvin = (k) => { const t = k / 100, r = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332, g = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755, b = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
    const c = [lin(r), lin(g), lin(b)], y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => v / y); };
  const hex = (h) => { const c = [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16))), y = Math.max(0.05, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]); return c.map((v) => v / y); };
  const S = window.yardState = { type: 2, lm: 1700, k: 4000, colour: '', w: 1.2, h: 0.6, inner: 20, outer: 40, tilt: 60, yaw: 0, reach: 12, off: 0.2, high: 2.4, dot: false, shadow: true, glow: true, lux: false, flicker: 'steady' };
  /** how bright it is at a moment, 0 to 1, by how it burns: made up for the page, not measured */
  const burn = (t) => S.flicker === 'fire' ? 0.72 + 0.14 * Math.sin(t * 7.1) + 0.09 * Math.sin(t * 17.3 + 1) + 0.05 * Math.sin(t * 31 + 2)
    : S.flicker === 'tube' ? (Math.sin(t * 2.1) + Math.sin(t * 5.3) > 1.25 ? (Math.sin(t * 90) > 0 ? 1 : 0.15) : 1)
    : S.flicker === 'dip' ? (Math.sin(t * 0.9) > 0.75 ? 0.45 : 1) : 1;
  let asked = false;
  const draw = (ms) => {
    asked = false;
    const d = Math.min(devicePixelRatio, 1.5), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    const rad = Math.PI / 180, c = S.colour ? hex(S.colour) : kelvin(S.k);
    gl.uniform2f(U('uRes'), w, h); gl.uniform3f(U('uCol'), ...c); gl.uniform1i(U('uType'), S.type);
    for (const [n, v] of [['uW', S.w], ['uH', S.h], ['uIn', Math.min(S.inner, S.outer - 1) * rad], ['uOut', S.outer * rad], ['uTilt', S.tilt * rad], ['uYaw', S.yaw * rad], ['uReach', S.reach], ['uK', S.lm * burn(ms / 1000)], ['uHigh', S.high], ['uOff', S.off]]) gl.uniform1f(U(n), v);
    for (const [n, v] of [['uDot', S.dot], ['uShadow', S.shadow], ['uGlow', S.glow], ['uFalse', S.lux]]) gl.uniform1i(U(n), v ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (S.flicker !== 'steady' && seen && !document.hidden) ask();
  };
  let seen = true;
  const ask = window.yardDraw = () => { if (!asked) { asked = true; requestAnimationFrame(draw); } };
  new IntersectionObserver((e) => { seen = e[0].isIntersecting; if (seen) ask(); }).observe(canvas);
  document.addEventListener('visibilitychange', ask);
  new ResizeObserver(ask).observe(canvas);
  ask();
})();
