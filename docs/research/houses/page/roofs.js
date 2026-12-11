// Roof surfaces, live: the proposed roof shader as a WebGL2 prototype for the research page. Each surface is an
// analytic height h(u, v) in metres over the slope (u along the eave, v up the slope), so depth costs no texture
// reads: the normal comes from h, parallax marches h, the self-shadow marches h towards the sun. High frequencies
// fade out by the pixel's footprint and their lost slope goes into the roughness (so a sheet seen from a plane does
// not shimmer). This file is the look's reference for the port into src/render (GLSL ES 3.0, same maths).
export const SURFACES = [
  { id: 0, name: 'Corrugated zinc', hmax: 0.018, col: [168, 172, 175], metal: 1, note: '76 mm waves, 18 mm deep' },
  { id: 1, name: 'Long-span (trapezoidal)', hmax: 0.039, col: [150, 52, 40], metal: 0, note: 'IBR: ribs every 178 mm, 37 mm tall' },
  { id: 2, name: 'Step tile', hmax: 0.040, col: [112, 30, 38], metal: 0, note: 'ribs 203 mm, a 28 mm step every 300 mm' },
  { id: 3, name: 'Standing seam', hmax: 0.032, col: [44, 44, 50], metal: 0, note: 'pans 420 mm, seams 30 mm' },
  { id: 4, name: 'Stone-coated tile', hmax: 0.045, col: [58, 54, 52], metal: 0, note: 'Milano: waves 215 mm, courses 370 mm, chip surface' },
  { id: 5, name: 'Clay tile', hmax: 0.055, col: [176, 84, 52], metal: 0, note: 'Roman pan and roll, 200 mm, courses 330 mm' },
  { id: 6, name: 'Asphalt shingle', hmax: 0.012, col: [78, 68, 60], metal: 0, note: 'laminated, 143 mm exposure' },
  { id: 7, name: 'Asbestos-cement', hmax: 0.05, col: [160, 160, 152], metal: 0, note: 'big six: 146 mm waves, 48 mm deep' },
];

const VS = `#version 300 es
in vec2 aP; out vec2 vP; void main(){ vP = aP; gl_Position = vec4(aP, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vP; out vec4 o;
uniform vec3 uCam, uTgt, uSun, uCol;
uniform float uAsp, uFov, uKind, uAge, uDepth, uPitch, uSeed, uMetal, uHmax, uRes;
const float PI = 3.14159265;
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vn(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
// a band of period P survives while a pixel is under a third of it, and is gone by two thirds
float keep(float P, float px){ return 1.0 - smoothstep(0.3 * P, 0.65 * P, px); }
float bump(float x, float a, float b){ return 1.0 - smoothstep(a, b, abs(x)); }
// height above the slope's plane (m); px = metres a pixel
float H(vec2 p, float px){
  float k = uKind;
  if (k < 0.5) {                                   // corrugated: 76 mm, 18 mm deep, laps every 2.44 m
    float P = 0.076;
    float lap = smoothstep(0.0, 0.004, fract(p.y / 2.44 + h12(vec2(floor(p.x / 0.76), uSeed)) * 0.2) * 2.44) * 0.0012;
    return 0.009 * (1.0 + cos(2.0 * PI * p.x / P)) * keep(P, px) + 0.009 * (1.0 - keep(P, px)) + lap;
  } else if (k < 1.5) {                            // IBR: ribs 178 mm, 37 mm tall, two minor ribs between
    float P = 0.178, x = fract(p.x / P) * P - 0.5 * P;
    float rib = 0.037 * (1.0 - smoothstep(0.011, 0.028, abs(x)));
    float minor = 0.003 * bump(abs(x) - 0.05, 0.0, 0.007) + 0.003 * bump(abs(x) - 0.07, 0.0, 0.007);
    return rib * keep(0.056, px) + minor * keep(0.014, px) + 0.008 * (1.0 - keep(0.056, px));
  } else if (k < 2.5) {                            // step tile: rounded ribs 203 mm across, a 28 mm step every 300 mm
    float P = 0.203, x = fract(p.x / P);
    float wave = 0.012 * (1.0 - cos(2.0 * PI * x)) * 0.5 + 0.006 * (1.0 - smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x));
    float c = fract(p.y / 0.30);
    float step = 0.028 * (1.0 - smoothstep(0.0, 0.85, c)) * smoothstep(0.0, 0.03, c);
    return wave * keep(P * 0.5, px) + step * keep(0.12, px) + 0.012 * (1.0 - keep(0.12, px));
  } else if (k < 3.5) {                            // standing seam: pans 420 mm, seams 30 mm tall and 12 mm wide
    float P = 0.42, x = fract(p.x / P) * P - 0.5 * P;
    float seam = 0.030 * (1.0 - smoothstep(0.003, 0.007, abs(abs(x) - 0.5 * P + 0.0)));
    float sx = fract(p.x / P) * P, sd = min(sx, P - sx); seam = 0.030 * bump(sd, 0.005, 0.011) * (0.92 + 0.08 * sqrt(max(0.0, 1.0 - sd / 0.008)));
    float stria = 0.0012 * (0.5 + 0.5 * cos(2.0 * PI * x / 0.05)) * bump(x, 0.11, 0.13);
    float oil = 0.0025 * (vn(vec2(p.x / P, p.y * 0.6) + uSeed) - 0.5) * (1.0 - bump(min(sx, P - sx), 0.0, 0.05));
    return seam * keep(0.016, px) + stria * keep(0.05, px) + oil + 0.002 * (1.0 - keep(0.016, px));
  } else if (k < 4.5) {                            // stone-coated Milano: waves 215 mm, courses 370 mm, chips
    float P = 0.215, x = fract(p.x / P);
    float wave = 0.016 * (0.5 - 0.5 * cos(2.0 * PI * x));
    float c = fract(p.y / 0.37);
    float step = 0.028 * (1.0 - smoothstep(0.0, 0.92, c)) * smoothstep(0.0, 0.02, c);
    float chips = 0.0022 * (vn(p * 380.0) + 0.6 * vn(p * 900.0)) * keep(0.006, px);
    return wave * keep(0.1, px) + step * keep(0.12, px) + chips + 0.014 * (1.0 - keep(0.12, px));
  } else if (k < 5.5) {                            // clay Roman tile: pan and roll 200 mm, courses 330 mm
    float P = 0.2, x = fract(p.x / P);
    float row = floor(p.y / 0.33), j = h12(vec2(floor(p.x / P), row) + uSeed) - 0.5;
    float roll = 0.040 * pow(max(0.0, sin(PI * clamp((x - 0.62) / 0.38, 0.0, 1.0))), 0.6);
    float pan = 0.010 * (1.0 - cos(2.0 * PI * clamp(x / 0.62, 0.0, 1.0))) * 0.5;
    float c = fract(p.y / 0.33);
    float lift = 0.014 * (1.0 - c) * smoothstep(0.0, 0.03, c) + 0.003 * j;
    return (roll + pan) * keep(0.1, px) + lift * keep(0.1, px) + 0.012 * (1.0 - keep(0.1, px));
  } else if (k < 6.5) {                            // laminated shingle: courses 143 mm, tabs of 100 to 330 mm
    float row = floor(p.y / 0.143), c = fract(p.y / 0.143);
    float off = h12(vec2(row, uSeed)) * 3.0;
    float tx = p.x / 0.25 + off, tab = floor(tx + 0.35 * vn(vec2(tx * 0.7, row)));
    float lam = step(0.45, h12(vec2(tab, row) + uSeed));
    float th = 0.004 + 0.004 * lam * step(0.35, c);
    float edge = 0.006 * (1.0 - c) * smoothstep(0.0, 0.04, c);
    return (th + edge) * keep(0.05, px) + 0.0016 * vn(p * 300.0) * keep(0.008, px) + 0.006 * (1.0 - keep(0.05, px));
  }
  float P = 0.146;                                 // asbestos-cement big six
  return 0.024 * (1.0 + cos(2.0 * PI * p.x / P)) * keep(P, px) + 0.024 * (1.0 - keep(P, px));
}
// the slope a band takes away when it fades (rough per material): goes into roughness
float lostSlope(float px){
  float k = uKind;
  if (k < 0.5) return 0.7 * (1.0 - keep(0.076, px));
  if (k < 1.5) return 0.55 * (1.0 - keep(0.056, px));
  if (k < 3.5) return 0.4 * (1.0 - keep(0.12, px));
  return 0.35 * (1.0 - keep(0.1, px));
}
vec3 sky(vec3 d){ return mix(vec3(0.78, 0.84, 0.9), vec3(0.32, 0.52, 0.82), clamp(d.y, 0.0, 1.0)) * 1.1; }
void main(){
  // camera
  vec3 f = normalize(uTgt - uCam), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 rd = normalize(f + (vP.x * uAsp * r + vP.y * u) * tan(uFov * 0.5));
  // the roof: a plane through the origin pitched about x, a 9 m by 6 m patch of it
  float cp = cos(uPitch), sp = sin(uPitch);
  vec3 T = vec3(1, 0, 0), B = vec3(0, sp, -cp), N = vec3(0, cp, sp);
  vec3 col = pow(sky(rd), vec3(2.2)) * 0.8;
  float dn = dot(rd, N);
  float t = -dot(uCam - N * uHmax, N) / dn;              // enter at the top of the relief
  if (dn < 0.0 && t > 0.0) {
    vec3 X = uCam + rd * t;
    vec2 p = vec2(dot(X, T), dot(X, B));
    if (abs(p.x) < 4.5 && abs(p.y) < 3.0) {
      float px = t * 2.0 * tan(uFov * 0.5) / uRes / max(0.25, abs(dn));
      // parallax: march the ray down through the relief (uDepth 2: 24 steps and a refine; 1: straight on the plane)
      vec3 rt = vec3(dot(rd, T), dot(rd, B), dot(rd, N));
      vec2 q = p; float hq = uHmax;
      if (uDepth > 1.5) {
        vec2 dq = rt.xy / -rt.z * (uHmax / 24.0); float hz = uHmax, hp = H(q, px), hzp = hz; vec2 qp = q;
        for (int i = 0; i < 24; i++){ if (hp >= hz) break; qp = q; hzp = hz; q += dq; hz -= uHmax / 24.0; hp = H(q, px); }
        for (int i = 0; i < 5; i++){ vec2 m = 0.5 * (q + qp); float hm = 0.5 * (hz + hzp); if (H(m, px) >= hm){ q = m; hz = hm; } else { qp = m; hzp = hm; } }
        hq = hz;
      } else { q = p + rt.xy / -rt.z * uHmax; hq = H(q, px); }
      // normal from the height across about a pixel (the box filter of the slope)
      float e = max(px * 0.7, 0.0008);
      float hx = (H(q + vec2(e, 0), px) - H(q - vec2(e, 0), px)) / (2.0 * e);
      float hy = (H(q + vec2(0, e), px) - H(q - vec2(0, e), px)) / (2.0 * e);
      vec3 n = uDepth > 0.5 ? normalize(N - hx * T - hy * B) : N;
      vec3 L = normalize(uSun);
      // self-shadow: march towards the sun through the relief
      float sh = 1.0;
      if (uDepth > 2.5) {
        vec3 lt = vec3(dot(L, T), dot(L, B), dot(L, N));
        if (lt.z > 0.02) { vec2 sq = q; float sz = H(q, px) + 0.0004; vec2 sd = lt.xy / lt.z * (uHmax / 12.0);
          for (int i = 0; i < 12; i++){ sq += sd; sz += uHmax / 12.0; if (sz > uHmax) break; sh = min(sh, clamp(1.0 - (H(sq, px) - sz) * 400.0, 0.0, 1.0)); } }
        else sh = 0.0;
      }
      // albedo and wear
      float k = uKind, age = uAge;
      vec3 alb = pow(uCol / 255.0, vec3(2.2));
      float rough = 0.45, met = uMetal;
      float seed = uSeed * 13.0;
      float rel = clamp((H(q, px) / uHmax), 0.0, 1.0);
      float dust = smoothstep(0.55, 0.0, rel) * 0.35 + fbm(q * vec2(0.6, 0.15) + seed) * 0.4;
      if (k < 0.5) {
        float sheet = floor(q.x / 0.76), hs = h12(vec2(sheet, seed));
        alb *= 0.9 + 0.15 * hs;
        // rust starts at the laps, the nails and the troughs and runs down the slope in streaks
        float streak = fbm(vec2(q.x * 7.0, q.y * 0.35) + seed) + 0.25 * fbm(q * 2.5);
        float lapD = fract(q.y / 2.44 + h12(vec2(sheet, uSeed)) * 0.2) * 2.44;
        float src = 0.35 * (1.0 - smoothstep(0.0, 0.5, lapD)) + 0.25 * (1.0 - rel);
        float rust = smoothstep(0.92 - 0.5 * age, 1.05 - 0.4 * age, streak + src * age);
        alb = mix(alb, mix(vec3(0.36, 0.16, 0.07), vec3(0.22, 0.09, 0.04), fbm(q * 8.0)), rust);
        met = mix(0.7, 0.0, rust); rough = mix(0.42, 0.85, max(rust, age * 0.6));
        // nails on every fourth crest, at the purlins every 0.9 m
        float cx = fract(q.x / (0.076 * 4.0)) * 0.304, cy = fract(q.y / 0.9) * 0.9;
        float nail = 1.0 - smoothstep(0.006, 0.009, length(vec2(min(cx, 0.304 - cx), cy - 0.45)));
        alb = mix(alb, vec3(0.2, 0.1, 0.05) * (1.0 - 0.5 * age), nail * keep(0.02, px));
      } else if (k < 3.5) {
        // painted steel: the paint chalks and fades with age, dust in the hollows, a few screws
        alb = mix(alb, alb * 0.75 + vec3(0.12), age * 0.6 * fbm(q * 0.4 + seed));
        alb = mix(alb, vec3(0.45, 0.36, 0.28), dust * age * 0.5);
        rough = mix(0.35, 0.7, age); met = 0.15;
        if (k < 2.5) { float cy = k < 1.5 ? fract(q.y / 1.2) * 1.2 - 0.6 : fract(q.y / 0.30) * 0.30 - 0.03;
          float P = k < 1.5 ? 0.178 : 0.203, cx = fract(q.x / P) * P - 0.5 * P;
          float scr = 1.0 - smoothstep(0.005, 0.008, length(vec2(cx, cy)));
          alb = mix(alb, alb * 0.6, scr * keep(0.02, px)); }
      } else if (k < 4.5) {
        float g = vn(q * 420.0), g2 = h12(floor(q * 260.0) + seed);
        float tileId = h12(vec2(floor(q.x / 1.29 + floor(q.y / 0.37) * 0.5), floor(q.y / 0.37)) + seed);
        alb *= 0.9 + 0.2 * tileId;
        alb = mix(alb, mix(alb * 0.5, alb * 1.9 + 0.04, step(0.5, g2)), 0.6 * step(0.6, abs(g2 - 0.5) * 2.0) * keep(0.01, px));
        alb *= mix(1.0, 0.7 + 0.6 * g, keep(0.008, px));
        alb = mix(alb, vec3(0.3, 0.27, 0.22), dust * age * 0.6);
        rough = 0.9; met = 0.0;
      } else if (k < 5.5) {
        float tid = h12(vec2(floor(q.x / 0.2), floor(q.y / 0.33)) + seed);
        alb *= 0.82 + 0.32 * tid;
        float algae = smoothstep(0.5, 0.8, fbm(vec2(q.x * 1.2, q.y * 0.35) + seed) + 0.3 * age) * age;
        alb = mix(alb, vec3(0.12, 0.11, 0.09), algae * 0.75);
        rough = 0.75; met = 0.0;
      } else if (k < 6.5) {
        float row = floor(q.y / 0.143), tab = floor(q.x / 0.25 + h12(vec2(row, uSeed)) * 3.0);
        alb *= 0.8 + 0.35 * h12(vec2(tab, row) + seed);
        float g2 = h12(floor(q * 300.0) + seed);
        alb *= mix(1.0, 0.75 + 0.5 * g2, keep(0.008, px));
        alb = mix(alb, vec3(0.14, 0.13, 0.11), smoothstep(0.55, 0.85, fbm(vec2(q.x, q.y * 0.3) + seed)) * age * 0.7);
        rough = 0.92; met = 0.0;
      } else {
        alb *= 0.85 + 0.2 * fbm(q * 0.8 + seed);
        alb = mix(alb, vec3(0.13, 0.13, 0.11), smoothstep(0.45, 0.8, fbm(vec2(q.x * 0.8, q.y * 0.3) + seed) + 0.3 * age) * age);
        rough = 0.9; met = 0.0;
      }
      rough = clamp(sqrt(rough * rough + lostSlope(px) * 0.5), 0.05, 1.0);
      // light: GGX sun, the sky as a hemisphere, the slope's own occlusion from the relief
      vec3 V = -rd, Hh = normalize(L + V);
      float nl = max(dot(n, L), 0.0), nv = max(dot(n, V), 1e-3), nh = max(dot(n, Hh), 0.0), vh = max(dot(V, Hh), 0.0);
      float a = rough * rough, a2 = a * a, d = nh * nh * (a2 - 1.0) + 1.0;
      float D = a2 / (PI * d * d), kk = a * 0.5, G = nl / (nl * (1.0 - kk) + kk) * nv / (nv * (1.0 - kk) + kk);
      vec3 F0 = mix(vec3(0.04), alb, met), F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
      vec3 spec = D * G * F / max(4.0 * nl * nv, 1e-3);
      float ao = mix(0.55, 1.0, rel);
      vec3 sunC = vec3(1.0, 0.95, 0.86) * 3.6;
      vec3 diff = alb * (1.0 - met) / PI;
      col = (diff + spec) * sunC * nl * sh;
      col += alb * (1.0 - met) * pow(sky(n), vec3(2.2)) * 0.55 * ao;
      vec3 R = reflect(rd, n);
      col += F0 * pow(sky(R), vec3(2.2)) * 0.8 * (1.0 - rough * 0.7) * ao;
    }
  }
  col = clamp((col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14), 0.0, 1.0);   // ACES fit
  o = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}`;

// mount(canvas, state) -> { draw() }: state = { kind, age, depth, dist, az, el, sunAz, sunEl, col, pitch }
export function mount(cv) {
  const gl = cv.getContext('webgl2', { antialias: false });
  if (!gl) return null;
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'aP'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; for (const n of ['uCam', 'uTgt', 'uSun', 'uCol', 'uAsp', 'uFov', 'uKind', 'uAge', 'uDepth', 'uPitch', 'uSeed', 'uMetal', 'uHmax', 'uRes']) U[n] = gl.getUniformLocation(pr, n);
  return {
    draw(s) {
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.useProgram(pr);
      const S = SURFACES[s.kind], az = s.az * Math.PI / 180, el = s.el * Math.PI / 180;
      const cam = [Math.sin(az) * Math.cos(el) * s.dist, Math.sin(el) * s.dist + 0.5, -Math.cos(az) * Math.cos(el) * s.dist];
      const sa = s.sunAz * Math.PI / 180, se = s.sunEl * Math.PI / 180;
      gl.uniform3fv(U.uCam, cam); gl.uniform3fv(U.uTgt, [0, 0, 0]);
      gl.uniform3fv(U.uSun, [Math.sin(sa) * Math.cos(se), Math.sin(se), -Math.cos(sa) * Math.cos(se)]);
      gl.uniform3fv(U.uCol, s.col ?? S.col);
      gl.uniform1f(U.uAsp, w / h); gl.uniform1f(U.uFov, 0.75); gl.uniform1f(U.uKind, S.id); gl.uniform1f(U.uAge, s.age);
      gl.uniform1f(U.uDepth, s.depth); gl.uniform1f(U.uPitch, (s.pitch ?? 22) * Math.PI / 180); gl.uniform1f(U.uSeed, 3.7);
      gl.uniform1f(U.uMetal, S.metal); gl.uniform1f(U.uHmax, S.hmax); gl.uniform1f(U.uRes, h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
