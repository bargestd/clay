// The mall's finishes: one program for the whole shell (wasm/accra-mall `finish`), each vertex saying its colour and what it is made of. No pictures:
// tiles, wood grain and carpet are worked out from where they are, so nothing repeats (CLAUDE.md "No texture is ever seen repeating"); every line fades
// by its width on the screen and every grain by distance.
import * as THREE from 'three';
import { FIELDS, localOf, MALL_AT } from './place';
import { SHINE_GLSL, type Shine } from './shine';
import { type Relief, RELIEF_HEAD, reliefGlsl, reliefKey, reliefUniforms } from './relief';

const GLSL = /* glsl */ `
varying vec3 mWp; varying vec3 mWn; varying vec4 mTint; varying vec4 mOwn;
float mh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// (the noise between four cells, their values in one texel: wasm/accra-mall fields.rs. The same cells come round after 512 of them, too many to be seen at any of the scales it is asked at)
uniform sampler2D uMallNoise;
float mn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec4 h = texelFetch(uMallNoise, ivec2(i) & 511, 0); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
// one figure of a price, by its seven strokes; p: -0.5 to 0.5 across and down, w: a pixel's width
float figure(vec2 p, int n, float w) {
  int on = int[10](119, 36, 93, 109, 46, 107, 123, 37, 127, 111)[clamp(n, 0, 9)]; float d = 1.0; vec2 a = abs(p);
  if ((on & 1) > 0) d = min(d, max(a.x - 0.24, abs(p.y + 0.38))); if ((on & 8) > 0) d = min(d, max(a.x - 0.24, abs(p.y))); if ((on & 64) > 0) d = min(d, max(a.x - 0.24, abs(p.y - 0.38)));
  float up = abs(abs(p.y) - 0.19) - 0.20;
  if ((on & (p.y < 0.0 ? 2 : 16)) > 0) d = min(d, max(up, abs(p.x + 0.26))); if ((on & (p.y < 0.0 ? 4 : 32)) > 0) d = min(d, max(up, abs(p.x - 0.26)));
  return clamp((0.095 - d) / w + 0.5, 0.0, 1.0);
}
// a joint line in a grid of cells, as wide as it is or a pixel, thinner and fainter past that
float lineAt(vec2 p, vec2 cell, float w, vec2 fw) { vec2 q = abs(fract(p / cell) - 0.5) * cell; vec2 d = cell * 0.5 - q, a = clamp((w * 0.5 + fw * 0.5 - d) / fw, 0.0, 1.0) * min(vec2(1.0), w / fw); return max(a.x, a.y); }
float line(vec2 p, vec2 cell, float w) { return lineAt(p, cell, w, fwidth(p) + 1e-5); }
`;
const SURF = /* glsl */ `
float mR = 0.8, mM = 0.0; vec3 mE = vec3(0.0);
{ vec3 c = diffuseColor.rgb; int f = int(mTint.a * 255.0 + 0.5); vec3 n = abs(normalize(mWn));
  vec2 p = n.y > 0.5 ? (f == 8 || f == 34 ? mCourt(mWp.xz) : mWp.xz) : vec2(dot(mWp.xz, normalize(vec2(-mWn.z, mWn.x) + 1e-5)), mWp.y);
  float near = 1.0 - smoothstep(5.0, 24.0, length(vViewPosition));${RELIEF_HEAD}
  if (f == 0) { mR = 0.82; c *= 0.985 + 0.03 * mn(p * 0.7); }
  else if (f == 1) { vec2 t = floor(p / 0.6); float v = mh(t), g = line(p, vec2(0.6), 0.004); c *= 0.95 + 0.07 * v; c *= 1.0 - 0.05 * near * smoothstep(0.45, 0.8, mn(p * 3.0 + v * 40.0)); c *= 1.0 - 0.45 * g; mR = mix(0.2 + 0.08 * v, 0.8, g) + 0.1 * mn(p * 1.3); }
  else if (f == 2) { float g = line(p, vec2(0.6), 0.024); c *= 1.0 - 0.06 * near * mn(p * 60.0); c = mix(c, vec3(0.82), g * 0.7); mR = 0.9; }
  else if (f == 3) { mR = 0.38; mM = 0.75; }
  else if (f == 4) { vec2 t = vec2(floor(p.y / 0.14), 0.0); t.y = floor((p.x + mh(t.xx) * 3.0) / 1.2); float v = mh(t + 7.0), g = line(vec2(p.x + mh(t.xx) * 3.0, p.y), vec2(1.2, 0.14), 0.002); c *= 0.82 + 0.3 * v; c *= 1.0 - 0.22 * near * mn(vec2(p.x * 3.0 + v * 50.0, p.y * 70.0)); c *= 1.0 - 0.5 * g; mR = 0.45; }
  else if (f == 5) { mE = c; c = vec3(0.0); mR = 1.0; }
  else if (f == 6) { c *= 0.94 + 0.1 * mn(p * 9.0) * near; mR = 0.95; }
  else if (f == 7) { mR = 0.18; }
  // (the court's concrete blocks: each its own shade, lines of darker ones, sand and dirt in the joints, stains and paler ground where the rain has washed)
  else if (f == 8) { vec2 id; float w = max(mFw.x, mFw.y), e = mHerring(p, id), v = mh(id), u = mh(id + 31.0), seen = 1.0 - smoothstep(0.03, 0.09, w), g = clamp((0.0026 + w * 0.5 - e) / w, 0.0, 1.0) * min(1.0, 0.0052 / w);
    float dark = mix(mBand(p), mBand((id + 0.5) * 0.1), seen); vec3 own = c * mix(vec3(1.0), u < 0.5 ? vec3(1.05, 0.985, 0.94) : vec3(0.97, 1.0, 1.03), seen);
    c = mix(own * (0.90 + 0.20 * mix(0.5, v, seen)), c * vec3(0.56, 0.56, 0.60) * (0.9 + 0.2 * v), dark);
    float big = mn(p * 0.23 + 3.0), mid = mn(p * 0.9 + 17.0), old = smoothstep(0.56, 0.80, mn(p * 0.41 + 40.0) * 0.7 + 0.3 * mid);
    c *= (0.88 + 0.26 * big) * (0.95 + 0.10 * mid); c *= 1.0 - 0.20 * old; c = mix(c, c * vec3(1.13, 1.10, 1.04), smoothstep(0.6, 0.85, mn(p * vec2(0.5, 0.31) + 71.0)) * 0.7);
    c *= 1.0 + near * (0.20 * (mn(p * 210.0) - 0.5) + 0.16 * (mn(p * 47.0 + v * 9.0) - 0.5)); { vec2 b = (p + 0.16 * vec2(mn(p * 5.0), mn(p * 5.0 + 19.0))) * 1.7, t = floor(b); float s = mh(t + 5.0); c *= 1.0 - 0.22 * step(0.93, s) * (1.0 - smoothstep(0.03 + 0.09 * mh(t + 9.0), 0.06 + 0.12 * mh(t + 9.0), length(fract(b) - 0.3 - 0.4 * vec2(mh(t), mh(t.yx))) / 1.7 * (0.8 + 0.5 * mn(p * 14.0)))); }
    c = mix(c, c * vec3(0.34, 0.32, 0.29), g); mR = mix(0.84 + 0.1 * mid, 0.96, g); }
  else if (f == 9) { c *= 0.88 + 0.2 * mix(0.5, mn(p * 160.0), near) + 0.05 * mn(p * 2.0); mR = 1.0; }
  else if (f == 10) { mE = c * 0.8; c *= 0.05; mR = 0.12; }
  // (a packet's print: lines of words too small to read, gone to their mean tone where they would shimmer)
  else if (f == 11) { vec2 t = p / vec2(0.0045, 0.012); float r = floor(t.y), ink = step(0.3, mh(vec2(floor(t.x), r))) * step(0.25, mh(vec2(floor(t.x / 5.0), r + 9.0))) * step(abs(fract(t.y) - 0.5), 0.27); c *= 1.0 - 0.8 * mix(0.24, ink, clamp(1.3 - 1.3 * max(fwidth(t.x), fwidth(t.y)), 0.0, 1.0)); mR = 0.5; }
  // (a shelf's edge: a price under each thing. The colour says where on the strip: along it, down it, and which strip)
  else if (f == 13) { vec2 q = mTint.rg * vec2(1.24, 0.036); float t = floor(q.x / 0.155), own = mh(vec2(t, floor(mTint.b * 997.0))); vec2 e = vec2((fract(q.x / 0.155) - 0.5) * 0.155 - (own - 0.5) * 0.05, q.y - 0.018), a = abs(e), fw = fwidth(q) + 1e-6;
    float on = own < 0.12 ? 0.0 : clamp((0.031 - a.x) / fw.x, 0.0, 1.0) * clamp((0.0145 - a.y) / fw.y, 0.0, 1.0), far = clamp(1.4 - 260.0 * fw.x, 0.0, 1.0); bool offer = own > 0.80;
    vec3 card = offer ? vec3(0.95, 0.66, 0.02) : vec3(0.92), ink = offer ? vec3(0.45, 0.01, 0.01) : vec3(0.02);
    float mark = 0.0; vec2 d = (e - vec2(-0.004, 0.0015)) / vec2(0.0085, 0.0150); float n = floor(d.x + 2.0);
    if (n >= 0.0 && n < 4.0 && abs(d.y) < 0.5) { bool small = n > 1.5; vec2 g = vec2(fract(d.x) - 0.5, d.y); if (small) g = (g + vec2(0.1, 0.16)) * 1.55; mark = figure(g, small ? (n > 2.5 ? 0 : int(mh(vec2(t, 5.0 + mTint.b * 91.0)) * 9.9)) : int(mh(vec2(t + 31.0 * n, mTint.b * 313.0)) * 8.9) + 1, fw.x / 0.0085); }
    mark = max(mark, step(abs(e.y + 0.0112), 0.0012) * step(-0.028, e.x) * step(e.x, -0.028 + 0.022 + 0.018 * own) * step(0.3, mh(vec2(floor(e.x / 0.0017), t))));
    vec3 paper = mix(card, ink, mix(0.2, mark, far)); c = mix(vec3(0.72, 0.73, 0.74), paper, on); mR = mix(0.3, 0.55, on); }
  // (aluminium as it is extruded and anodised: even, dull at a glancing look; powder coat; brick-laid glazed tile; veined stone; porcelain in large pieces; what is lit)
  else if (f == 14) { c *= 0.97 + 0.05 * mn(p * vec2(1.1, 0.9)); mR = 0.30 + 0.07 * mn(p * 3.1) * near; mM = 0.8; }
  else if (f == 15) { c *= 0.985 + 0.03 * mn(p * 1.4); mR = 0.44; }
  else if (f == 16) { float r = floor(p.y / 0.075); vec2 q = vec2(p.x + 0.1 * mod(r, 2.0), p.y); float v = mh(vec2(floor(q.x / 0.2), r)), g = lineAt(q, vec2(0.2, 0.075), 0.004, mFw); c *= 0.86 + 0.2 * v; c = mix(c, vec3(0.42, 0.40, 0.37), g); mR = mix(0.16 + 0.1 * v, 0.85, g); }
  else if (f == 17) { vec2 w = p + 0.55 * vec2(mn(p * 1.3), mn(p * 1.3 + 9.0)); float a = abs(mn(w * vec2(1.1, 2.3)) - 0.5), b = abs(mn(w * 5.3 + 3.0) - 0.5), vein = (1.0 - smoothstep(0.0, 0.014, a)) * smoothstep(0.35, 0.7, mn(w * 2.0 + 5.0)) + 0.25 * (1.0 - smoothstep(0.0, 0.012, b)), pale = step(0.25, c.r); c *= 0.93 + 0.12 * mn(w * 0.9); c = mix(c, mix(vec3(0.62, 0.55, 0.45), vec3(0.30, 0.29, 0.28), pale), vein * mix(0.35, 0.4, pale)); mR = 0.16; }
  else if (f == 18) { vec2 t = floor(p / vec2(0.6, 0.3)); float v = mh(t), g = lineAt(p, vec2(0.6, 0.3), 0.003, mFw); c *= 0.93 + 0.1 * v; c *= 0.93 + 0.12 * mn(p * vec2(2.0, 7.0) + v * 30.0) * near + 0.07 * (1.0 - near); c *= 1.0 - 0.4 * g; mR = mix(0.28, 0.8, g); }
  else if (f == 19) { mE = c; c *= 0.25; mR = 0.35; }
  else if (f == 20) { mE = c * 2.2; c *= 0.2; mR = 0.3; }
  // (a joint in a frame: black at hand, gone into the frame before it is too thin to draw)
  else if (f == 21) { float gone = smoothstep(0.0005, 0.0016, max(length(dFdx(mWp)), length(dFdy(mWp)))), grey = 1.0 - smoothstep(0.03, 0.06, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b))), steel = grey * step(0.12, c.r) * step(c.r, 0.5); c *= mix(0.07, 0.97, gone); mR = mix(0.7, mix(0.44, 0.33, steel), gone); mM = 0.8 * steel * gone; }
  // the walkways: buff porcelain 0.6 m square, polished; dark pieces two and two, here and there
  else if (f == 22) { vec2 t = floor(p / 0.6), k = floor(t / vec2(9.0, 7.0)), in9 = t - k * vec2(9.0, 7.0), o = floor(vec2(mh(k + 3.0) * 6.0, mh(k + 11.0) * 5.0)); float v = mh(t), g = line(p, vec2(0.6), 0.003);
    bool dark = mh(k) > 0.35 && ((in9.x == o.x && in9.y >= o.y && in9.y < o.y + 2.0) || (in9.x == o.x + 2.0 && in9.y >= o.y && in9.y < o.y + 2.0)), pale = mh(t.yx + 5.0) > 0.86; c = dark ? vec3(0.13, 0.115, 0.105) : pale ? c * 1.12 : c;
    c *= 0.94 + 0.08 * v; c *= 0.94 + 0.1 * mn(p * 2.3 + v * 30.0) * near + 0.05 * (1.0 - near); c *= 1.0 - 0.35 * g; mR = mix(0.13 + 0.05 * v + 0.07 * mn(p * 0.6), 0.7, g); }
  // (cloth by where it is on the thing itself; its colour's last three bits say how it is made up: 3 pinstripes, 4 checks, 5 bands, 6 basketwork, 7 strands)
  else if (f == 23) { int k = int(mOwn.w + 0.5); vec2 q = vec2(mOwn.x + mOwn.z * 0.9, mOwn.y + (n.y > 0.7 ? mOwn.z : 0.0)); float w = max(fwidth(q.x), fwidth(q.y)) + 1e-5; mR = 0.92;
    if (k == 3) { float s = abs(fract(q.x / 0.018) - 0.5) * 0.018; c = mix(c, dot(c, vec3(0.33)) > 0.3 ? c * 0.45 : c * 1.9 + 0.05, clamp((0.0022 - s) / w + 0.5, 0.0, 1.0) * clamp(1.6 - w * 120.0, 0.0, 1.0) + 0.24 * clamp(w * 120.0 - 0.6, 0.0, 1.0)); }
    else if (k == 4) { vec2 s = smoothstep(vec2(0.5 - w / 0.045), vec2(0.5 + w / 0.045), abs(fract(q / 0.045) * 2.0 - 1.0)); float on = mix(0.5 * (s.x + s.y), 0.5, clamp(w * 40.0 - 0.6, 0.0, 1.0)); c = mix(c, mix(vec3(0.85), c * 0.4, step(0.35, dot(c, vec3(0.33)))), on * 0.7); }
    else if (k == 5) { float s = smoothstep(0.5 - w / 0.07, 0.5 + w / 0.07, abs(fract(q.y / 0.07) * 2.0 - 1.0)); c = mix(c, mix(vec3(0.88, 0.86, 0.80), vec3(0.03, 0.03, 0.05), step(0.4, dot(c, vec3(0.33)))), s); }
    else if (k == 6) { vec2 g = vec2(atan(mOwn.x, mOwn.z) * 5.0, mOwn.y / 0.012); float a = step(0.5, fract((floor(g.x * 2.0) + floor(g.y)) * 0.5)), e = max(abs(fract(g.x * 2.0) - 0.5), abs(fract(g.y) - 0.5)) * 2.0; float seen = clamp(1.5 - fwidth(g.y) * 1.4, 0.0, 1.0); c *= mix(0.72, 0.62 + 0.38 * a + 0.12 * (1.0 - e * e), seen); mR = 0.75; if (mh(vec2(floor(g.y / 3.0), 4.0)) > 0.72) c *= vec3(0.55, 0.30, 0.24); }
    else if (k == 7) { float t = mn(vec2(atan(mOwn.x, mOwn.z) * 38.0, mOwn.y * 5.0)), u = mn(vec2(atan(mOwn.x, mOwn.z) * 120.0, mOwn.y * 7.0)); c *= 0.55 + 0.6 * t + 0.35 * (u - 0.5) * near; c += c * 1.6 * pow(max(0.0, 1.0 - abs(mOwn.y - 0.26) * 9.0), 2.0) * t; mR = 0.5; }
    c *= 0.90 + 0.14 * mix(0.5, mn(q * 420.0), clamp(1.2 - w * 500.0, 0.0, 1.0)) + 0.05 * mn(q * 14.0); }
  // (plaster a hidden strip shines along: how strongly is its red; steel or brass, polished)
  else if (f == 30) { mE = vec3(1.0, 0.70, 0.38) * c.r * 3.0; c = vec3(0.80, 0.77, 0.71); mR = 0.85; }
  else if (f == 31) { vec3 q = normalize(mWn), r = reflect(normalize(mWp + uMallAt - cameraPosition), q); float a = atan(r.x, r.z); c *= mix(0.30, 1.0, smoothstep(-0.55, 0.5, sin(a * 3.0 + 0.6) * 0.7 + sin(a * 7.0) * 0.3 + r.y * 0.8)); mR = 0.15; mM = 0.92; } // (the room it mirrors is kept too coarsely to give a thin tube its dark and bright streaks)
  else if (f == 24) { mR = 0.02; mM = 1.0; }
  else if (f == 25) { c *= 0.9 + 0.16 * mn(p * 11.0) + 0.1 * (mn(p * 300.0) - 0.5) * near; mR = 0.40 + 0.12 * mn(p * 23.0); }
  // (a slatted wall: a groove each hand's breadth, its lip lit, its throat dark)
  else if (f == 26) { float s = fract(p.y / 0.1) * 0.1, fw = mFw.y; c *= 1.0 - 0.72 * clamp((0.005 - abs(s - 0.02)) / fw + 0.5, 0.0, 1.0) * min(1.0, 0.012 / fw); c *= 1.0 + 0.12 * clamp((0.0025 - abs(s - 0.0275)) / fw + 0.5, 0.0, 1.0); c *= 0.98 + 0.04 * mn(p * 1.7); mR = 0.4; }
  // (a framed print, made from its colour alone: hills, arches, a sun, or strips of kente, on a cream mount)
  else if (f == 27) { vec2 q = mOwn.xy / vec2(0.27, 0.37), g = q / 0.82; float own = mh(c.rg * 91.0 + c.b * 37.0), w = fwidth(q.y) + 1e-4; vec3 a = c, b = mix(c.brg, vec3(0.75, 0.55, 0.3), 0.4), d = mix(c.gbr, vec3(0.08, 0.1, 0.14), 0.5), o = vec3(0.86, 0.80, 0.68);
    if (own < 0.3) { for (int i = 0; i < 4; i++) { float h = 0.35 - 0.38 * float(i) + 0.22 * sin(g.x * (1.6 + own * 5.0 + float(i)) + float(i) * 2.1 + own * 30.0); o = mix(o, i == 0 ? b : i == 1 ? a : i == 2 ? mix(a, d, 0.5) : d, smoothstep(w, -w, g.y - h)); } o = mix(o, vec3(0.9, 0.45, 0.2), smoothstep(w, -w, length(g * vec2(1.0, 1.35) - vec2(0.35, 0.85)) - 0.2) * step(0.3, g.y)); }
    else if (own < 0.55) { for (int i = 4; i > 0; i--) { float r = 0.2 * float(i), h = g.y < -0.15 ? abs(g.x) : length(vec2(g.x, (g.y + 0.15) * 1.3)); o = mix(o, i == 4 ? a : i == 3 ? vec3(0.86, 0.80, 0.68) : i == 2 ? b : d, smoothstep(w, -w, h - r)); } }
    else if (own < 0.8) { vec2 t = floor((g + 1.0) * vec2(2.5, 5.0)), e = fract((g + 1.0) * vec2(2.5, 5.0)); float m = mod(t.x + t.y, 2.0), z = mh(t + own * 50.0); o = m < 0.5 ? (z < 0.5 ? a : d) : b; o = mix(o, vec3(0.88, 0.62, 0.1), step(0.5, m < 0.5 ? fract(e.y * 3.0) : fract(e.x * 3.0)) * step(0.3, z)); }
    else { float s = mn(g * 1.6 + own * 40.0); o = mix(vec3(0.84, 0.78, 0.68), a, smoothstep(0.48, 0.5, s)); o = mix(o, b, smoothstep(0.62, 0.64, s)); o = mix(o, d, (1.0 - smoothstep(0.004, 0.014 + w, abs(mn(g * 1.1 + 7.0 + own * 9.0) - 0.5)))); }
    c = max(abs(g.x), abs(g.y)) < 1.0 ? o : vec3(0.82, 0.80, 0.75); mR = 0.55; }
  // (what is eaten; its colour's last three bits: 0 baked, 1 rice, 2 fried in batter, 3 cheese over tomato, 4 leaves)
  else if (f == 28) { int k = int(mOwn.w + 0.5); vec2 q = mOwn.xy + mOwn.z * vec2(0.7, 0.45); float w = 1.0 - smoothstep(0.0006, 0.004, max(length(fwidth(mOwn.xy)), fwidth(mOwn.z)));
    if (k == 0) { float b = mn(q * 55.0); c = mix(c, c * vec3(0.52, 0.38, 0.26), smoothstep(0.42, 0.85, b) * 0.75); c *= 0.94 + 0.16 * mn(q * 420.0) * w; mR = 0.42; }
    else if (k == 1) { vec2 g = q / vec2(0.0062, 0.0027); g.x += floor(g.y) * 0.37 + mn(q * 90.0) * 3.0; float v = mh(floor(g)); c *= mix(0.95, 0.55 + 0.75 * v, w); c = mix(c, vec3(0.35, 0.06, 0.02), step(0.965, v) * w); mR = 0.5; }
    else if (k == 2) { float b = mn(q * 150.0) * 0.6 + mn(q * 340.0) * 0.4; c *= 0.38 + 1.05 * mix(0.5, b, 0.35 + 0.65 * w); c = mix(c, c * vec3(1.35, 1.1, 0.7), step(0.68, b) * w); mR = 0.55; }
    else if (k == 3) { float b = mn(q * 48.0) * 0.7 + mn(q * 130.0) * 0.3; c = mix(c, vec3(0.86, 0.56, 0.17), smoothstep(0.36, 0.52, b)); c = mix(c, vec3(0.42, 0.17, 0.05), smoothstep(0.7, 0.82, b) * 0.7); mR = 0.3; }
    else { c *= 0.5 + 0.9 * mn(q * 120.0); mR = 0.45; } }
  // (the cinema's carpet: stars, bands of film and discs thrown over it, each cell its own, so nothing comes round again)
  else if (f == 29) { float w = max(fwidth(p.x), fwidth(p.y)) + 1e-5, seen = clamp(1.6 - w * 26.0, 0.0, 1.0); vec3 base = c, o = base * 0.42; vec3 pal[4] = vec3[4](vec3(0.62, 0.30, 0.03), base * 1.5, vec3(0.05, 0.22, 0.30), vec3(0.45, 0.05, 0.10));
    for (int l = 0; l < 2; l++) { float s = l == 0 ? 0.62 : 0.27; vec2 g = p / s + float(l) * 7.3, t = floor(g); float v = mh(t + float(l) * 31.0), u = mh(t.yx + 5.7), a = u * 6.283; vec2 e = fract(g) - 0.5 - (vec2(u, v) - 0.5) * 0.3; e = mat2(cos(a), sin(a), -sin(a), cos(a)) * e; float k = w / s, d;
      if (v < 0.3) { float an = atan(e.y, e.x), q = abs(fract(an / 1.2566) - 0.5) * 2.0; d = length(e) - mix(0.11, 0.27, q * q); } else if (v < 0.6) d = abs(length(e) - 0.2) - 0.035; else if (v < 0.85) { d = max(abs(e.y) - 0.1, abs(e.x) - 0.34); d = max(d, -max(abs(abs(e.y) - 0.075) - 0.013, abs(fract(e.x * 9.0) - 0.5) / 9.0 - 0.025)); } else d = length(e) - 0.08;
      o = mix(o, pal[int(u * 3.99)], clamp(0.5 - d / k, 0.0, 1.0) * (l == 0 ? 1.0 : 0.8)); }
    c = mix(base * 0.62, o, seen) * (0.86 + 0.24 * mix(0.5, mn(p * 170.0), near)); mR = 1.0; }
  // (stacked stone: relief.ts drew it, its colour here a tint, 808080 as it is)
  else if (f == 32) { c *= mLg.col / 0.2159; mR = mLg.ruf; }
  // (cast concrete: clouds of its own, pinholes, a stain here and there)
  else if (f == 33) { float a = mn(p * 1.1 + 5.0), b = mn(p * 5.3); c *= (0.88 + 0.20 * a) * (0.95 + 0.10 * b); c *= 1.0 - 0.16 * smoothstep(0.62, 0.85, mn(p * vec2(2.1, 0.7) + 33.0)); c *= 1.0 + near * 0.16 * (mn(p * 190.0) - 0.5); { vec2 q = p * 46.0, t = floor(q); c *= 1.0 - 0.45 * near * step(0.93, mh(t)) * (1.0 - smoothstep(0.12, 0.30, length(fract(q) - 0.5))); } mR = 0.78 + 0.12 * b; }
  // (a drain's grating, cast iron: relief.ts drew it; the wear on its tops, damp concrete down the channel)
  else if (f == 34) { float a = mn(p * 3.1 + 11.0), b = mn(p * 260.0); c *= (0.80 + 0.36 * a) * (1.0 + 0.30 * (b - 0.5) * near); c = c * mGt.iron + vec3(0.115, 0.108, 0.095) * mGt.under; mR = mix(0.95, 0.46 + 0.14 * b, step(0.5, mGt.iron)); mM = 0.55 * smoothstep(0.35, 0.9, mGt.iron); }
  // (a run of packets far off, each its own shade)
  else if (f == 12) { float t = p.x / 0.15, v = mh(vec2(floor(t), floor(p.y / 0.12))); c *= 0.75 + 0.4 * v; c *= 1.0 - 0.6 * line(p.xx, vec2(0.15), 0.012); mR = 0.5; }
  diffuseColor = vec4(c * mLeft, diffuseColor.a); }
`;
/** `lamps` 0 to 1: how the drawn lamps and screens burn */
/** a film's light in its hall (cinema.ts): the screen's middle and how strong, the way it faces, how wide and high; its colour now */
export interface Film { uFilmAt: { value: THREE.Vector4 }; uFilmWay: { value: THREE.Vector3 }; uFilmSize: { value: THREE.Vector2 }; uFilmLight: { value: THREE.Color } }
export const FILM: Film = { uFilmAt: { value: new THREE.Vector4() }, uFilmWay: { value: new THREE.Vector3(0, 0, 1) }, uFilmSize: { value: new THREE.Vector2(1, 1) }, uFilmLight: { value: new THREE.Color(0) } };
/** in a shader of the mall, after its lights: the film's own (needs FILM's uniforms, `mWp` and `mWn`) */
export const FILM_GLSL = /* glsl */ `if (uFilmAt.w > 0.0) { vec3 d = uFilmAt.xyz - mWp; float before = -dot(d, uFilmWay); if (before > 0.0) { vec3 n = normalize(mWn), side = normalize(vec3(-uFilmWay.z, 0.0, uFilmWay.x)); d += side * clamp(dot(-d, side), -uFilmSize.x, uFilmSize.x) * 0.7; d.y += clamp(-d.y, -uFilmSize.y, uFilmSize.y) * 0.7; float q = dot(d, d); vec3 l = d / sqrt(q); reflectedLight.directDiffuse += diffuseColor.rgb * uFilmLight * uFilmAt.w * max(0.0, dot(n, l) * 0.85 + 0.15) * max(0.0, -dot(l, uFilmWay) * 0.9 + 0.1) * uFilmSize.x * uFilmSize.y * 4.0 / (3.14159 * (q + uFilmSize.x * uFilmSize.y)); } }`;
/** another building's: finishes of its own (from 40; `surf` reads and writes what SURF does), what its polish shows, and a name for the pair. The mall's own programs stay as they are */
export interface More { key: string; surf: string; shine: string; uniforms?: object }
export function mallMaterial(o: { glass?: boolean; lamps: { value: number }; shine: Shine; level: number; relief: Relief; more?: More }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: o.glass ? THREE.DoubleSide : THREE.FrontSide });
  if (o.glass) { m.transparent = true; m.color.set(0x0c1412); m.opacity = 0.07; m.depthWrite = false; m.roughness = 0.05; m.metalness = 0; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uMallLamps = o.lamps; s.uniforms.uMallNoise = FIELDS.uMallNoise; Object.assign(s.uniforms, o.more?.uniforms, FILM, MALL_AT, o.glass ? {} : reliefUniforms(o.relief)); if (o.level) { Object.assign(s.uniforms, o.shine); s.fragmentShader = `#define MALL_SHINE ${o.level}\n${s.fragmentShader}`; }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tint; uniform vec3 uMallAt;\nvarying vec3 mWp; varying vec3 mWn; varying vec4 mTint; varying vec4 mOwn;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 mLocal = vec4(transformed, 1.0); vec3 mNorm = objectNormal; vec3 mCol = tint.rgb;
        #ifdef USE_INSTANCING
          mLocal = instanceMatrix * mLocal; mNorm = mat3(instanceMatrix) * mNorm;
        #endif
        #ifdef USE_INSTANCING_COLOR
          mCol = tint.r > 0.99 && tint.g < 0.01 && tint.b > 0.99 ? instanceColor : mCol;
          // (a strip of prices: another on each rack)
          if (abs(tint.a * 255.0 - 13.0) < 0.5) mCol.b = fract(mCol.b + fract(dot(instanceMatrix[3].xz, vec2(0.373, 0.731))));
        #endif
        mWp = ${localOf('mLocal.xyz')}; mWn = mat3(modelMatrix) * mNorm;
        mOwn = vec4(transformed, mod(floor(mCol.b * 255.0 + 0.5), 8.0));
        #ifdef USE_INSTANCING
          if (tint.a * 255.0 > 39.5) mOwn.w = float(gl_InstanceID % 4096); // (another building's finishes: which of its fellows this one is, so that no two are marked alike)
        #endif
        mTint = vec4(mix(mCol / 12.92, pow((mCol + 0.055) / 1.055, vec3(2.4)), step(0.04045, mCol)), tint.a);`)
      .replace('#include <color_vertex>', '');
    // (glass: what it shows, by how glancing the look is, over what is behind it; the rest: polish over what the stuff is)
    if (o.level) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', o.glass
      ? `{ vec3 n = normalize(mWn), v = normalize(cameraPosition - uMallAt - mWp); if (dot(n, v) < 0.0) n = -n; float e = 1.0 - dot(n, v), one = 0.04 + 0.96 * e * e * e * e * e, f = 2.0 * one / (1.0 + one); vec3 r = mallShine(mWp, n, reflect(-v, n), 0.0); float a = f + (1.0 - f) * 0.045; gl_FragColor = vec4((r * f + vec3(0.02, 0.035, 0.03) * dot(outgoingLight, vec3(0.33))) / a, a); }`
      : `if (mR < 0.6${o.level > 1 ? '' : ' && mM > 0.5'} && mTint.a * 255.0 > 0.5) { vec3 n = mNn, v = normalize(cameraPosition - uMallAt - mWp); float e = 1.0 - max(0.0, dot(n, v)), k = 1.0 - smoothstep(0.35, 0.6, mR); vec3 f0 = mix(vec3(0.04), diffuseColor.rgb, mM), f = f0 + (max(vec3(1.0 - mR), f0) - f0) * e * e * e * e * e; vec3 seen = mallShine(mWp, n, reflect(-v, n), mR); if (mR < 0.03 && mM > 0.9 && seen.r + seen.g + seen.b > 0.0) outgoingLight = vec3(0.0); outgoingLight += k * f * seen; }\n#include <opaque_fragment>`);
    if (!o.glass) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      ${FILM_GLSL}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uMallAt; uniform vec4 uFilmAt; uniform vec3 uFilmWay; uniform vec2 uFilmSize; uniform vec3 uFilmLight;\nuniform float uMallLamps;${GLSL}${o.glass ? '' : reliefGlsl(o.relief)}${o.level ? o.more?.shine ?? SHINE_GLSL : ''}`)
      .replace('#include <color_fragment>', `diffuseColor.rgb *= mTint.rgb;\n${o.glass ? 'float mR = 0.05, mM = 0.0; vec3 mE = vec3(0.0);' : o.more ? SURF.replace('diffuseColor = vec4(c * mLeft', () => `${o.more!.surf}\n  diffuseColor = vec4(c * mLeft`) : SURF}`)
      .replace('#include <normal_fragment_maps>', o.glass ? '' : '#include <normal_fragment_maps>\nif (mBent) normal = normalize((viewMatrix * vec4(mNn, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mM;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += mE * uMallLamps * ( mTint.a * 255.0 > 7.0 ? 2.6 : 11.0 );');
  };
  m.customProgramCacheKey = () => `mall-${o.glass ? 'glass' : 'solid'}-${o.level}-${o.glass ? '' : reliefKey(o.relief)}${o.more ? `-${o.more.key}` : ''}`;
  return m;
}
