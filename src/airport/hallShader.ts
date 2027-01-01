// The terminal's own finishes in the mall's one program (src/mall/material.ts `more`): what they are is named in wasm/accra-airport hall.rs. Drawn from where they are in the hall's own axes
// (`mOwn`), so nothing repeats and nothing is read; every joint goes by its width on the screen.
// And what its polish shows: pictures all round from a grid of places in each part of the terminal (src/mall/shine.ts takes and folds them; tools/airport/bake.mjs --shine).
import * as THREE from 'three';
import type { More } from '../mall/material';
import { MIRROR } from './floorMirror';
/** a part of the terminal: its files, how its reflections' places lie (a grid across and along, and one row more on its upper floor), and the box its light is baked in (hall axes, m) */
export interface Part { title: string; file: string; x: [from: number, step: number, n: number]; y: [from: number, step: number, n: number]; up: [from: number, y: number, z: number] | null; box: [number, number, number, number, number, number]; /** its floor, where that is not 0 */ low?: number }
export const PARTS: Record<string, Part> = {
  hall: { title: 'Check-in and gallery', file: '', x: [-50, 33.33, 4], y: [6, 15.25, 3], up: [4.9, -4.2, 6.7], box: [-66, -17, -0.2, 66, 76, 12.8] },
  arrivals: { title: 'Arrivals', file: 'arrivals-', x: [-42, 28, 4], y: [-47, 21.4, 6], low: -7.5, up: [-4.2, -37.4, -2.1], box: [-90, -56, -7.7, 90, 73, -0.25] },
  airside: { title: 'To the gates', file: 'airside-', x: [-175, 31.8, 12], y: [-48, 20, 3], up: null, box: [-190, -57, -0.2, 190, 1, 7.4] },
};
/** the boxes the baked light is kept in, the first a place is in has it: each part's, and the bridges to the aircraft */
export const VOLUMES = [...Object.values(PARTS).map(({ file, box }) => ({ file, box })), ...([['bus-east-', 141.8, 166.2], ['bus-west-', -166.2, -141.8]] as const).map(([file, a, b]) => ({ file, box: [a, -55.4, -7.7, b, -31.2, -0.2] as Part['box'] })), { file: 'bridges-', box: [-190, -110, -7.6, 214, -49.3, 2.8] as Part['box'] }];
/** where the pictures are taken: across (x), along (y), their height (m) */
export const places = (p: Part): [number, number, number][] => { const o: [number, number, number][] = []; for (let j = 0; j < p.y[2]; j++) for (let i = 0; i < p.x[2]; i++) o.push([p.x[0] + i * p.x[1], p.y[0] + j * p.y[1], (p.low ?? 0) + 1.75]); if (p.up) for (let i = 0; i < p.x[2]; i++) o.push([p.x[0] + i * p.x[1], p.up[1], p.up[2]]); return o; };

/** the terminal's finishes and reflections for one part of it: one program, its own places */
export const finishes = (p: Part): More => ({
  key: 'hall13', uniforms: { ...MIRROR, uShineX: { value: new THREE.Vector4(p.x[0], p.x[1], p.x[2], p.up ? p.up[0] : 1e6) }, uShineY: { value: new THREE.Vector4(p.y[0], p.y[1], p.y[2], p.up || p.file !== 'airside-' ? 0 : 1) } },
  surf: /* glsl */ `if (f >= 40) { vec2 q = n.y > 0.5 ? mOwn.xz : n.x > 0.5 ? mOwn.zy : mOwn.xy; vec2 fw = fwidth(q) + 1e-5;
    // (stone slabs 1.2 m by 0.6, polished: clouds and grains of its own in each, its joints, the dull way worn by trolleys, a scuff here and there)
    if (f == 40) { vec2 t = floor(q / vec2(1.2, 0.6)); float v = mh(t), a = mn(q * 0.55 + v * 37.0), b = mn(q * 3.7 + v * 11.0), g = lineAt(q, vec2(1.2, 0.6), 0.003, fw);
      c *= 0.94 + 0.05 * v + 0.05 * a + 0.03 * b; c *= 1.0 + near * 0.09 * (mn(q * 260.0) - 0.5) + near * 0.05 * (mn(q * 71.0) - 0.5); c *= 1.0 - 0.4 * g;
      float worn = smoothstep(0.42, 0.75, mn(vec2(q.x * 0.35, q.y * 0.12) + 9.0) * 0.6 + mn(q * vec2(1.3, 0.5) + 3.0) * 0.4); c *= 1.0 - 0.05 * worn;
      { vec2 e = q * 0.31 + 4.0, i = floor(e); float s = mh(i + 2.0); if (s > 0.55) { vec2 o = fract(e) - 0.2 - 0.6 * vec2(mh(i + 5.0), mh(i.yx + 8.0)); float w = s * 41.0; o = mat2(cos(w), sin(w), -sin(w), cos(w)) * o / 0.31; c *= 1.0 - 0.20 * near * (1.0 - smoothstep(0.004, 0.012, abs(o.y - o.x * o.x * 0.35))) * (1.0 - smoothstep(0.05, 0.32, abs(o.x))) * mn(o * 60.0); } }
      mR = mix(0.15 + 0.04 * v + 0.11 * worn + 0.05 * b, 0.75, g); }
    // (the roof's steel deck: a rib each 0.25 m, painted; now and then a leak's old mark)
    else if (f == 41) { float s = fract(q.x / 0.25), w = fw.x / 0.25, rib = smoothstep(0.30 - w, 0.30 + w, s) - smoothstep(0.62 - w, 0.62 + w, s), lit = clamp(1.4 - w * 1.6, 0.0, 1.0); c *= mix(0.93, 0.86 + 0.14 * rib, lit); c *= 0.97 + 0.05 * mn(q * vec2(0.8, 0.2));
      { vec2 e = q / 9.0 + 0.5, i = floor(e); if (mh(i + 21.0) > 0.80) { float d = length((fract(e) - 0.3 - 0.4 * vec2(mh(i), mh(i.yx))) * 9.0 * vec2(1.0, 0.6)) + 0.5 * mn(q * 2.3); c = mix(c, c * vec3(0.80, 0.70, 0.55), 0.55 * (smoothstep(1.0, 0.80, d) - 0.6 * smoothstep(0.86, 0.6, d))); } } mR = 0.7; }
    // (glass painted on its back, in panes 1.5 m by 0.6: a dark joint, a green edge, not one quite as its neighbour)
    else if (f == 42) { vec2 t = floor(q / vec2(1.5, 0.6)); float g = lineAt(q, vec2(1.5, 0.6), 0.005, fw), e = lineAt(q, vec2(1.5, 0.6), 0.016, fw); c *= 0.965 + 0.045 * mh(t); c *= mix(vec3(1.0), vec3(0.72, 0.86, 0.80), e * 0.6); c *= 1.0 - 0.6 * g; { float up = q.y - (q.y > 5.0 ? 5.05 : q.y > -0.05 ? 0.0 : q.y > -3.05 ? -3.0 : -7.5), k = 1.0 - smoothstep(0.1, 0.9, up); c *= 1.0 - 0.07 * k * smoothstep(0.35, 0.9, mn(q * vec2(1.7, 7.0) + 3.0)); } mR = mix(0.09, 0.7, g); }
    // (moulded leaves: a little light through them)
    else if (f == 43) { c *= 0.85 + 0.3 * mn(mOwn.xz * 40.0 + mOwn.y * 31.0); mE = c * 0.010; mR = 0.5; }
    // (the woven bag: blue and red bands crossed on white, the weave itself close by)
    else if (f == 44) { vec2 e = n.y > 0.6 ? mOwn.xz : vec2(mOwn.x + mOwn.z, mOwn.y), w = fwidth(e) + 1e-5, b = abs(fract(e / 0.105) - 0.5) * 0.105, k = abs(fract(e / 0.105 + 0.5) - 0.5) * 0.105, a = clamp((0.016 - b) / w + 0.5, 0.0, 1.0), d = clamp((0.006 - k) / w + 0.5, 0.0, 1.0); c = mix(c, c * vec3(0.10, 0.16, 0.52), max(a.x, a.y) * 0.62); c = mix(c, vec3(0.06, 0.09, 0.36), a.x * a.y); c = mix(c, vec3(0.62, 0.05, 0.06), max(d.x, d.y) * 0.85); vec2 t = e / 0.0032; c *= 1.0 - 0.18 * near * clamp(1.4 - fwidth(t.x) * 1.5, 0.0, 1.0) * step(0.5, fract((floor(t.x) + floor(t.y)) * 0.5)); mR = 0.55; }
    // (ribbed treads and combs)
    else if (f == 45) { float w = fwidth(mOwn.x) / 0.0125 + 1e-4, g = clamp((abs(fract(mOwn.x / 0.0125) - 0.5) - 0.22) / w + 0.5, 0.0, 1.0); c *= mix(0.34, 1.0, mix(g, 0.44, clamp(w * 1.5 - 0.5, 0.0, 1.0))); c *= 0.92 + 0.12 * mn(mOwn.xz * 9.0); mR = 0.42; mM = 0.55; }
    // (corrugated siding: a flat rib every 0.15 m, its two slopes catching the light unlike, dirt along its foot)
    else if (f == 57) { float u = dot(mOwn.xz, vec2(-n.z, n.x)) / 0.15, w = fwidth(u) + 1e-4, s = fract(u), up = clamp((0.045 - abs(s - 0.25)) / w + 0.5, 0.0, 1.0), dn = clamp((0.045 - abs(s - 0.70)) / w + 0.5, 0.0, 1.0), lit = clamp(1.5 - w * 2.2, 0.0, 1.0); c *= mix(0.94, 1.0 + 0.10 * up - 0.34 * dn - 0.05 * step(0.25, s) * step(s, 0.70), lit); c *= 0.95 + 0.07 * mn(q * vec2(1.2, 0.3)); mR = 0.42; }
    // (a toilet's mirror: the room worked out behind the glass, as the station's is: toilets.rs puts where on it, and how large the room, in its colour. x along the mirror, y up, z into the room)
    else if (f == 58) { vec3 raw = mTint.rgb * 255.0; float gr = floor(raw.g + 0.5), bl = floor(raw.b + 0.5), men = bl < 127.5 ? 1.0 : -1.0, deep = 6.5 + floor(gr / 16.0) * 0.1, top = 1.9 + mod(gr, 16.0) / 8.0, W = 3.88 + mod(bl, 128.0) / 40.0, lo = floor(max(1.6, deep - 3.85) / 0.8 + 0.001) * 0.8 - 0.04, mid = -(deep - 0.05) * 0.5 - 0.1;
      float ground = mWp.y > 0.0 ? 0.0 : mWp.y > -3.0 ? -3.0 : -7.5; vec3 N = normalize(mWn), v = normalize(mWp + uMallAt - cameraPosition), r = reflect(v, N), A = vec3(-N.z, 0.0, N.x) * men; r = vec3(dot(r, A), r.y, dot(r, N)) + vec3(1e-5); vec3 o = vec3(mid + men * (raw.r / 255.0 - 0.5) * lo, mWp.y - ground, 0.0), a = vec3(-deep, 0.0, 0.0), b = vec3(-0.16, top, W);
      vec3 w = (mix(a, b, step(0.0, r)) - o) / r; float t = min(w.x, min(w.y, w.z)); vec3 h = o + r * t; c = vec3(0.78, 0.77, 0.73);
      if (t == w.y) { c = r.y > 0.0 ? vec3(0.80, 0.79, 0.77) : vec3(0.42, 0.41, 0.37) * (0.94 + 0.12 * mn(h.xz * 5.0)); if (r.y > 0.0) { vec2 l = vec2(h.x > -1.85 ? -0.8 : h.x > (-2.0 - deep) * 0.5 ? -2.9 : 0.9 - deep, h.z < W * 0.5 ? W * 0.25 : W * 0.75); if (length(h.xz - l) < 0.09) c = vec3(2.6, 2.5, 2.3); } }
      else { vec2 e = vec2(t == w.x ? h.z : h.x, h.y); float row = floor(e.y / 0.1); e = abs(fract(vec2(e.x / 0.3 + 0.5 * mod(row, 2.0), e.y / 0.1)) - 0.5) * vec2(0.3, 0.1); c *= max(e.x - 0.147, e.y - 0.047) > 0.0 ? 0.78 : 1.0; vec2 s = vec2(min(h.y, top - h.y), t == w.x ? min(h.z, W - h.z) : min(h.x + deep, -0.16 - h.x)); c *= 0.74 + 0.26 * smoothstep(0.0, 0.5, min(s.x, s.y));
        if (t == w.z && men > 0.0) { float n = floor(max(1.6, deep - 3.85) / 0.76 + 0.001), y = h.x - mid + n * 0.38, s = (fract(y / 0.76) - 0.5) * 0.76; if (y > 0.0 && y < n * 0.76) { vec2 g = vec2(s / 0.165, (h.y - 0.78) / 0.29); float d = dot(g, g); if (d < 1.0) c = vec3(0.86, 0.86, 0.84) * (d < 0.5 ? 0.72 : 1.0); if (abs(s) < 0.012 && h.y > 1.06 && h.y < 1.25) c = vec3(0.4); if (y > 0.3 && y < n * 0.76 - 0.3 && abs(s) > 0.371 && h.y > 0.55 && h.y < 1.45) c = vec3(0.013, 0.107, 0.122) * 0.9; } } }
      // (the wall before the door, then the cubicles' fronts)
      float u = (-1.68 - o.x) / r.x, half_ = clamp(W - 2.98, 1.5, 2.3) * 0.5; vec3 m = o + r * u; if (u > 0.0 && u < t && abs(m.z - W * 0.5) < half_ && m.y > 0.0) { t = u; vec2 e = vec2(m.z / 0.3 + 0.5 * mod(floor(m.y / 0.1), 2.0), m.y / 0.1); e = abs(fract(e) - 0.5) * vec2(0.3, 0.1); c = vec3(0.76, 0.75, 0.71) * (max(e.x - 0.147, e.y - 0.047) > 0.0 ? 0.78 : 1.0); }
      u = (1.55 - deep - o.x) / r.x; m = o + r * u; if (u > 0.0 && u < t && m.y > 0.15 && m.y < 2.065) { float n = floor(W / 0.96 + 0.001), s = fract(m.z / W * n) * W / n, j = (W / n - 0.68) * 0.5; c = m.y > 2.03 ? vec3(0.45) : (men > 0.0 ? vec3(0.013, 0.107, 0.122) : vec3(0.181, 0.042, 0.098)) * (abs(s - j) < 0.006 || abs(s - W / n + j) < 0.006 ? 0.3 : 1.0) * (0.8 + 0.2 * m.y); }
      c *= vec3(0.90, 0.93, 0.92); mR = 0.6; mM = 0.0; }
    // (steel pierced with round holes, dark behind)
    else if (f == 46) { vec2 e = p / 0.03; e.x += 0.5 * mod(floor(e.y), 2.0); float w = length(fwidth(p / 0.03)) + 1e-4, d = length(fract(e) - 0.5); float g = clamp((0.30 - d) / w + 0.5, 0.0, 1.0); c = mix(c * 1.25, c * 0.16 + 0.004, mix(g, 0.28, clamp(w * 1.3 - 0.4, 0.0, 1.0))); mR = 0.48; }
    // (rubber: dull, rubbed grey where things are dragged over it)
    else if (f == 47) { vec2 e = mOwn.xz + 7.3 * vec2(mh(vec2(mOwn.w, 3.0)), mh(vec2(mOwn.w, 11.0))); float a = mn(e * 5.0), b = mn(e * vec2(9.0, 140.0)), d = mn(e * 34.0); c *= 0.88 + 0.12 * a + 0.10 * d + 0.06 * mh(vec2(mOwn.w, 19.0)); c *= 1.0 + near * 0.18 * (mn(e * 420.0) - 0.5); c = mix(c, c * 1.35 + 0.004, 0.45 * smoothstep(0.74, 0.94, b) * smoothstep(0.45, 0.8, a) * near); mR = 0.66 - 0.08 * d; }
    // (porcelain flags 1.2 m square, a grey joint; a scuff, the odd one a shade off)
    else if (f == 48) { vec2 t = floor(q / 1.2); float v = mh(t), a = mn(q * 0.5 + v * 31.0), g = lineAt(q, vec2(1.2), 0.005, fw); c *= 0.955 + 0.045 * v + 0.05 * a; c *= 1.0 + near * 0.06 * (mn(q * 240.0) - 0.5); float worn = smoothstep(0.45, 0.8, mn(q * vec2(0.21, 0.44) + 5.0) * 0.6 + mn(q * vec2(0.9, 1.4)) * 0.4); c *= 1.0 - 0.05 * worn;
      { vec2 e = q * 0.27 + 7.0, i = floor(e); float s = mh(i + 3.0); if (s > 0.6) { vec2 o = fract(e) - 0.2 - 0.6 * vec2(mh(i + 5.0), mh(i.yx + 8.0)); float w = s * 53.0; o = mat2(cos(w), sin(w), -sin(w), cos(w)) * o / 0.27; c *= 1.0 - 0.22 * near * (1.0 - smoothstep(0.004, 0.012, abs(o.y - o.x * o.x * 0.3))) * (1.0 - smoothstep(0.05, 0.35, abs(o.x))) * mn(o * 60.0); } }
      c = mix(c, c * 0.52, g); mR = mix(0.17 + 0.05 * v + 0.10 * worn, 0.75, g); }
    // (tarmac: its stones, oil where cars stand, patches)
    else if (f == 49) { float a = mn(q * 0.35 + 3.0), b = mn(q * 2.1); c *= 0.80 + 0.30 * a + 0.12 * b; c *= 1.0 + near * 0.5 * (mn(q * 120.0) - 0.5) + near * 0.25 * (mn(q * 47.0) - 0.5); c *= 1.0 - 0.45 * smoothstep(0.66, 0.86, mn(q * vec2(0.6, 1.7) + 21.0)); mR = 0.86 - 0.25 * smoothstep(0.7, 0.88, mn(q * vec2(0.6, 1.7) + 21.0)); }
    // (glass printed with white squares, seen as what is behind it is: pale)
    else if (f == 50) { vec2 e = abs(fract(p / 0.05) - 0.5) * 0.05, w = fwidth(p) + 1e-5, a = clamp((e - 0.0205) / w + 0.5, 0.0, 1.0); c = mix(c, c * 0.42, max(a.x, a.y) * clamp(1.5 - max(w.x, w.y) * 40.0, 0.25, 1.0)); mR = 0.22; }
    // (brushed stainless steel, its grain along it, as on the baggage belt's own picture: fine enough to be felt only close by)
    else if (f == 51) { float up = step(abs(n.y), 0.5), w = fwidth(p.y) * 900.0, g = mn(vec2(p.x * 3.0, p.y * 900.0)) + mn(vec2(p.x * 1.1 + 5.0, p.y * 410.0)) - 1.0, a = mn(p * vec2(0.5, 1.3)); c *= 0.95 + 0.07 * a; g *= up * near * clamp(1.5 - w, 0.0, 1.0); c *= 1.0 + 0.10 * g; mR = 0.37 + 0.05 * a + 0.05 * g; mM = 0.92; }
    // (a table's rollers, one each 62.5 mm, on one flat face: each round, the next dark behind it)
    else if (f == 52) { float u = mOwn.z / 0.0625, w = fwidth(u), x = (fract(u) - 0.5) * 2.4, on = 1.0 - smoothstep(0.92, 1.0 + w, abs(x)), k = clamp(1.5 - 2.5 * w, 0.0, 1.0); x = clamp(x, -0.94, 0.94); c *= mix(0.72, mix(0.10, 0.5 + 0.5 * sqrt(1.0 - x * x), on), k); if (n.y > 0.5) { mNn = normalize(vec3(mNn.x, sqrt(1.0 - x * x * k * k), x * k * 0.9)); mBent = true; } mR = mix(0.7, 0.34, on * k); mM = 0.6 * on; }
    // (strips of leaded rubber hung side by side, dark where they part, each turned a little its own way)
    else if (f == 53) { float u = mOwn.x / 0.081, w = fwidth(u) + 1e-4, t = floor(u), e = fract(u) - 0.5 + 0.05 * sin(mOwn.y * 9.0 + t * 2.3) * (1.2 - mOwn.y); c *= (0.66 + 0.5 * mh(vec2(t, 4.0))) * mix(1.0, 0.16, smoothstep(0.5 - 0.06 - w, 0.5, abs(e))); c *= 0.9 + 0.2 * mn(vec2(mOwn.x * 30.0, mOwn.y * 7.0)); mR = 0.62; }
    // (lamps in a row up an edge)
    else if (f == 54) { float u = mOwn.y / 0.064, w = fwidth(u), on = mix(0.34, 1.0 - smoothstep(0.17, 0.17 + w, abs(fract(u) - 0.5)), clamp(1.6 - 1.6 * w, 0.0, 1.0)); mE = c * 1.6 * on; c = mix(vec3(0.012), c * 0.1, on); mR = 0.3; }
    // (keys, a small square every 19 mm, dark between)
    else if (f == 55) { vec2 e = abs(fract(p / 0.019) - 0.5) * 0.019, w = fwidth(p) + 1e-5, a = clamp((0.0074 - e) / w + 0.5, 0.0, 1.0); c = mix(vec3(0.018), c, mix(a.x * a.y, 0.6, clamp(max(w.x, w.y) * 90.0 - 0.4, 0.0, 1.0))); mR = 0.5; }
    // (the gates' towers: blue panels 1.75 m by 1.6, three blues, a joint between, each of small tiles)
    else if (f == 56) { vec2 e = vec2(mOwn.x + mOwn.z, mOwn.y) / vec2(1.75, 1.6); float v = mh(floor(e) + 3.0), g = lineAt(e * vec2(1.75, 1.6), vec2(1.75, 1.6), 0.02, fw); c = v < 0.55 ? vec3(0.011, 0.051, 0.332) : v < 0.92 ? vec3(0.168, 0.319, 0.610) : vec3(0.074, 0.174, 0.479); c *= 0.88 + 0.24 * mh(floor(vec2(mOwn.x + mOwn.z, mOwn.y) / 0.1)); c *= 1.0 - 0.5 * g; mR = 0.38; }
  }
  #ifndef MALL_SHINE
    mM *= 0.2; // (Low: no room for metal to mirror, so it is painted instead of black)
  #endif`,
  shine: /* glsl */ `
uniform sampler2D uFloorTex; uniform mat4 uFloorMat; uniform float uFloorOn, uFloorAt; uniform vec4 uShineX, uShineY;
uniform highp sampler2DArray uShineTex; uniform highp sampler2D uShineAt; uniform float uShine, uShineTop;
vec3 shAt(int k) { return texelFetch(uShineAt, ivec2(k, 0), 0).xyz; }
vec2 shFold(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); vec2 p = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0); return p * 0.5 + 0.5; }
vec3 shOne(int k, vec3 p, vec3 r, float lod) {
  vec3 o = p - shAt(k); float far = exp2(textureLod(uShineTex, vec3(shFold(r), float(k)), 1.0 + 5.0 * smoothstep(0.26, 0.36, lod / uShineTop)).a * 8.0 - 2.0), b = dot(o, r), t = -b + sqrt(max(0.0, b * b + far * far - dot(o, o)));
  #if MALL_SHINE > 1
    far = exp2(textureLod(uShineTex, vec3(shFold(normalize(o + r * t)), float(k)), 1.0).a * 8.0 - 2.0); t = -b + sqrt(max(0.0, b * b + far * far - dot(o, o)));
  #endif
  vec3 c = textureLod(uShineTex, vec3(shFold(normalize(o + r * t)), float(k)), lod).rgb; c *= c; return 8.0 * c / max(vec3(0.004), 1.0 - c);
}
vec3 mallShine(vec3 p, vec3 n, vec3 r, float rough) {
  // (the floor: the hall drawn from under it, as soft as the stone is rough; four looks at a level, turned about, so its squares never show)
  if (uFloorOn > 0.5 && n.y > 0.9 && abs(p.y - uFloorAt) < 0.02) { vec4 q = uFloorMat * vec4(p, 1.0); vec2 u = q.xy / q.w, z = vec2(textureSize(uFloorTex, 0)); float l = clamp(rough * 11.0 - 0.6, 0.0, 5.0); vec2 e = exp2(l) * 0.6 / z; vec3 s = vec3(0.0);
    for (int i = 0; i < 4; i++) s += textureLod(uFloorTex, u + e * vec2(i < 2 ? -0.5 : 0.5, i == 0 || i == 3 ? -0.8 : 0.8), l).rgb; return s * 0.25; }
  float in_ = uShineY.w > 0.0 ? smoothstep(-0.6, -0.42, (-p.z - uShineY.x) / uShineY.y) : 1.0; if (uShine * in_ <= 0.0) return vec3(0.0); // (out on the bridges nothing of the pier's inside is shown)
  bool pane = rough <= 0.0; rough = max(rough, 0.24); if (rough > 0.27) rough = min(1.0, rough * 1.7); // (flat panes far from where the pictures were taken: sharp, the room in them wobbled)
  float y = clamp((-p.z - uShineY.x) / uShineY.y, 0.0, uShineY.z - 1.001), i = floor(y), w = smoothstep(0.3, 0.7, y - i), lod = rough * uShineTop; int row = int(uShineX.z), col = int(clamp((p.x - uShineX.x) / uShineX.y + 0.5, 0.0, uShineX.z - 1.0)), k = col + row * int(i);
  if (p.y > uShineX.w) { w = 0.0; k = col + row * int(uShineY.z); } // (the upper floor: a row of its own)
  if (pane) { vec3 c = textureLod(uShineTex, vec3(shFold(r), float(k)), 3.4).rgb; c *= c; return uShine * in_ * 8.0 * c / max(vec3(0.004), 1.0 - c); }
  vec3 a = w < 0.99 ? shOne(k, p, r, lod) : vec3(0.0), b = w > 0.01 ? shOne(k + row, p, r, lod) : a; return mix(a, b, w) * uShine * in_;
}`,
});
