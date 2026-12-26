// Accra Flight's foam, white water and wind waves (Quality.surf), between ripple.wgsl and ocean.wgsl.
//
// - the foam is Kobina's own photographs of it, gpuocean's plates (foamSkin.wgsl), lit by their own slopes; where it lies comes from
//   plates made once at load (wasm/accra-sea froth.rs): torn patches of every size, drawn out along the shore;
// - white water that tumbles is heaps on heaps with creases between them, the same ones the surf's mesh is pushed out by;
// - the splashes are short films of thrown water, a drop at a time (surfMesh.wgsl);
// - the bubbles are the river's (src/render/fountain/vendor/river, Kobina's fountain project), its plate and its way with them:
//   whole bubbles, afloat where the foam is full enough for each one's number, domes that the sun and the sky light; and so is the
//   glitter of waves too small to see, and that water is ruffled in patches;
// - the wash's foam is laid down in two sheets by turns that ride on the water, after `foamLayer` of anywater's Strand (MIT,
//   ATTRIBUTION.md).
@group(0) @binding(25) var bubTex: texture_2d<f32>;
@group(0) @binding(26) var matTex: texture_2d_array<f32>;
// (the wind's own short waves: windWaves below)
@group(0) @binding(27) var seaTex: texture_2d_array<f32>;
@group(0) @binding(28) var plates: sampler;

// that picture's layers (the splashes' are the third and the fourth), its side in texels; froth.rs MAT_G
const TORN: i32 = 0;
const HEAPS: i32 = 1;
const SPLASH: i32 = 2;
const PLATE: f32 = 1024.0;
const MAT_G: f32 = 153.6;
// the sizes the foam is laid in: a tile's side (m), and the way its patches are drawn out: along this coast, near enough
const TORN_A: f32 = 13.1;
const TORN_B: f32 = 4.3;
const TURN_A: vec2f = vec2f(0.978, -0.208);
const TURN_B: vec2f = vec2f(0.999, 0.052);
// the heaps' (m), and how high they stand on a wave a metre high (m)
const HEAP_A: f32 = 4.6;
const HEAP_B: f32 = 1.9;
const HIGH_A: f32 = 0.42;
const HIGH_B: f32 = 0.17;

// a pixel on the water: what a step across and a step down come to there (m), and about how wide it is
struct Px { x: vec2f, y: vec2f, w: f32 }

fn turnBy(p: vec2f, c: vec2f) -> vec2f { return vec2f(p.x * c.x + p.y * c.y, p.y * c.x - p.x * c.y); }
fn turnBack(p: vec2f, c: vec2f) -> vec2f { return vec2f(p.x * c.x - p.y * c.y, p.y * c.x + p.x * c.y); }

// a layer at `tile` m a side, turned by c: its height (0 to 1), its slope a metre, its fourth number
fn plateAt(p: vec2f, c: vec2f, tile: f32, layer: i32, P: Px) -> vec4f {
  let k = 1.0 / tile;
  let t = textureSampleGrad(matTex, plates, turnBy(p, c) * k, layer, turnBy(P.x, c) * k, turnBy(P.y, c) * k);
  return vec4f(t.r, turnBack((t.gb - vec2f(0.502)) * (MAT_G * k), c), t.a);
}
// a slow noise, evenly spread, 0 to 1
// (one plain look at it, as sharp as a pixel is long: nothing in it is fine enough to need more)
fn slowAt(p: vec2f, tile: f32, P: Px) -> f32 { return textureSampleLevel(matTex, plates, p / tile, TORN, max(log2(max(max(length(P.x), length(P.y)), 1e-5) * PLATE / tile) - 1.0, 0.0)).a; }
// patches some `big` m across with smaller ones in them, 0 to 1, that do not come again in sight: the large ones out of gpuocean's own
// ripple noise, whose tile is then forty-five of them, and the small ones moved about by those (as the river's foam is bent by its slow
// noise). At one tile of the slow noise, 71 m, they stood in rows out to the horizon (Kobina, 23 Dec 2026: "ripples from afar look
// repeated and not random enough")
fn patchAt(p: vec2f, big: f32, small: f32, P: Px) -> f32 {
  let x = clamp(textureSampleLevel(capTex, samp, p / (45.0 * big), 0.0).x, -2.0, 2.0);
  return clamp(0.6 * (0.5 + 0.3 * x) + 0.4 * slowAt(p + vec2f(0.46, -0.34) * (small * x), small, P), 0.0, 1.0);
}

// ---- where the foam lies: large torn patches with a smaller size of the same in them. x: evenly spread, 0 to 1 (as good as); yz: its slope
// a metre
fn frothTorn(p: vec2f, P: Px) -> vec3f {
  let A = plateAt(p, TURN_A, TORN_A, TORN, P);
  let B = plateAt(p + vec2f(3.1, 1.3), TURN_B, TORN_B, TORN, P);
  return A.xyz * 0.64 + B.xyz * 0.36;
}
// over what of that measure a share `c` of the water lies (two even spreads laid on each other are no even one)
fn frothCut(c: f32) -> f32 {
  let u = 1.0 - c;
  if (u < 0.28125) { return sqrt(0.4608 * u); }
  if (u < 0.71875) { return 0.64 * u + 0.18; }
  return 1.0 - sqrt(0.4608 * c);
}

struct Froth {
  col: vec3f,
  // how much of the water it hides
  hide: f32,
}

// one layer of bubbles at p (in tiles): those afloat are the ones whose number the foam's fullness has reached
// (water.ts `bubbles`). film: how white it is here; tilt: the dome's slope; dome: inside one
struct Bub { film: f32, tilt: vec2f, dome: f32 }
fn bubblesAt(b: ptr<function, Bub>, p: vec2f, k: f32, full: f32, P: Px) {
  let t = textureSampleGrad(bubTex, plates, p * k + vec2f(k * 1.7, k * 0.9), P.x * k, P.y * k);
  let on = smoothstep(0.0, 0.05, full - t.a);
  let f = t.b * on;
  if (f > (*b).film) { (*b).film = f; (*b).tilt = t.rg * 2.0 - 1.0; }
  (*b).dome = max((*b).dome, on * smoothstep(0.02, 0.06, t.b));
}

// white by the sky as much as by the sun (`tint`: the day's light): with the sun's tint alone it was pink on the turquoise. And how
// much of either it gives back
fn foamWhite(tint: vec3f) -> vec3f { return mix(tint, vec3f(0.95, 0.995, 1.01) * dot(tint, vec3f(0.3, 0.6, 0.1)), 0.6); }
const FOAM_SUN: f32 = 0.78;
const FOAM_SKY: vec2f = vec2f(0.60, 0.34);

// the light on it: the sun through the clouds, the sky's from above, what it mirrors
struct Lit { L: vec3f, V: vec3f, sun: vec3f, sky: vec3f, mirror: vec3f }

// ---- Kobina's photographs of foam (foamSkin.wgsl): a thin net, sheets with holes in them, a raft. `full` picks between them; n: which
// stretch of them it is (castAt), so that no tile lies beside its like. x: how bright, yz: its slope a texel, w: the share of the
// picture that is darker
const PHOTO: f32 = 2.3;
fn photoOne(q: vec2f, i: i32, f: f32, dx: vec2f, dy: vec2f) -> vec4f {
  var a = vec4f(0.0);
  if (f < 0.97) { a = textureSampleGrad(foamPlates, plates, q, i, dx, dy); }
  if (f <= 0.03) { return a; }
  let b = textureSampleGrad(foamPlates, plates, q + vec2f(0.37, 0.61), i + 1, dx, dy);
  if (f >= 0.97) { return b; }
  return mix(a, b, smoothstep(0.3, 0.7, f + 0.35 * (b.a - a.a)));
}
fn photoLaid(p: vec2f, full: f32, P: Px, n: f32, side: f32) -> vec4f {
  let l = clamp(2.5 * full - 0.3, 0.0, 1.999);
  let i = i32(l);
  let f = smoothstep(0.1, 0.9, l - f32(i));
  let q = p / side;
  let o = castOf(n);
  let t = fract(n * 9.0);
  var a = vec4f(0.0);
  var b = vec4f(0.0);
  if (t < 0.78) { a = photoOne(q + o.xy, i, f, P.x / side, P.y / side); }
  if (t > 0.22) { b = photoOne(q + o.zw, i, f, P.x / side, P.y / side); }
  if (t <= 0.22) { return a; }
  if (t >= 0.78) { return b; }
  return mix(a, b, smoothstep(0.25, 0.75, t + 0.4 * (b.a - a.a)));
}

// Foam is a net of strings round holes at every size, from a finger's breadth to some metres. Where a pixel can no longer tell the
// picture's own holes it is laid twice as large, and twice that farther off, up to eight times: from ten metres on the foam was one flat
// white with a torn edge, like paper (Kobina, 23 Dec 2026). x of the second: how many times as large
struct Laid { t: vec4f, by: f32 }
fn photoAt(p: vec2f, full: f32, P: Px, n: f32) -> Laid {
  let far = clamp(log2(max(P.w, 1e-4) / 0.0065), 0.0, 3.0);
  let k = min(floor(far), 2.0);
  let t = smoothstep(0.3, 0.7, far - k);
  var o: Laid;
  o.by = exp2(k + t);
  var a = vec4f(0.0);
  var b = vec4f(0.0);
  if (t < 0.99) { a = photoLaid(p, full, P, n, PHOTO * exp2(k)); }
  if (t <= 0.01) { o.t = a; return o; }
  b = photoLaid(p + 1.7, full, P, n, PHOTO * exp2(k + 1.0));
  if (t >= 0.99) { o.t = b; return o; }
  o.t = mix(a, b, smoothstep(0.25, 0.75, t + 0.4 * (b.a - a.a)));
  return o;
}

// The foam at p: full 0 none, a few strings of it, a net, sheets, 1 all foam. N: the water's own normal
fn foamHere(p: vec2f, full: f32, P: Px, N: vec3f, I: Lit) -> Froth {
  var F: Froth;
  if (full < 0.012) { return F; }
  // (PLAIN: where even at eight times its size a hole of it is hardly a pixel, no picture: how much of the water it hides, evenly)
  let seen = select(1.0, 1.0 - smoothstep(0.08, 0.14, P.w), PLAIN > 0.0);
  var laid: Laid;
  laid.t = vec4f(0.7, 0.502, 0.502, 0.5);
  laid.by = 8.0;
  if (seen > 0.0) { let l = photoAt(p, full, P, castAt(p)); laid.t = mix(laid.t, l.t, seen); laid.by = l.by; }
  let T = laid.t;
  // (a pixel, by the picture's own measure there)
  let pw = P.w / laid.by;
  // (cut where the picture is as bright as so much of it asks for; a pixel that can no longer tell its holes sees an even tint)
  let soft = mix(0.34, 1.0, smoothstep(0.006, 0.08, pw));
  var hide = clamp((T.w - 1.0 + full * (1.0 + soft)) / soft, 0.0, 1.0);
  // (thin foam is seen through)
  hide *= mix(0.62, 0.97, smoothstep(0.1, 0.8, full));
  let fine = 1.0 - smoothstep(0.012, 0.05, pw);
  var lean = (T.yz - vec2f(0.502)) * (-9.0 * accra.foamLook.y * fine);
  let near = min(1.0, 1.6 * accra.foamLook.z) * (1.0 - smoothstep(0.003, 0.010, P.w));
  var b: Bub;
  if (near > 0.0) {
    // (whole bubbles afloat in it and round it: the river's)
    let k = full * 1.08;
    bubblesAt(&b, p, 1.0 / 0.52, k, P);
    bubblesAt(&b, p, 1.0 / 0.25, k, P);
    bubblesAt(&b, p, 1.0 / 0.093, k - 0.04, P);
    hide = mix(hide, max(b.film, hide * (1.0 - 0.45 * b.dome * (1.0 - b.film))), near);
  }
  if (hide <= 0.003) { return F; }
  let nb = normalize(N + vec3f(lean.x + b.tilt.x * 1.2 * near, 0.0, lean.y + b.tilt.y * 1.2 * near));
  // ---- its light: white all through, so its shaded side is lit from inside; darker in its hollows and where it thins
  let nl = dot(nb, I.L);
  let deep = mix(0.62, 1.04, smoothstep(0.2, 0.85, mix(0.68, T.x, fine))) * mix(0.86, 1.0, full);
  F.col = (I.sun * (0.2 + 0.8 * max(nl, 0.0)) + I.sky * (0.4 + 0.6 * nb.y)) * deep;
  if (near > 0.0) {
    // (the light goes in on one side of a dome and gathers on the other)
    let far = max(-dot(b.tilt, I.L.xz), 0.0);
    F.col += I.sun * (0.4 * near * b.dome * far * far);
    let g = max(dot(nb, normalize(I.L + I.V)), 0.0);
    let edge = 1.0 - max(dot(nb, I.V), 0.0);
    F.col += (I.sun * (pow(g, 420.0) * 9.0 + pow(g, 40.0) * 0.3) + I.mirror * (0.45 * edge * edge)) * (b.dome * near);
  }
  F.hide = hide;
  return F;
}
// foam that lies about in rafts: at pa, or at pb where that sheet of it is thicker (wb: pb's share; the two hide together what one would
// alone). `cover`: the share of the water that is under foam here
fn froth(pa: vec2f, pb: vec2f, wb: f32, cover: f32, P: Px, N: vec3f, I: Lit) -> Froth {
  let c = clamp(cover * (1.12 - 0.2 * accra.foamLook.x), 0.0, 0.999);
  let ca = 1.0 - pow(1.0 - c, 1.0 - wb);
  let cb = 1.0 - pow(1.0 - c, wb);
  var p = pa;
  var over = -1.0;
  if (ca > 0.012) { over = frothTorn(pa, P).x - frothCut(ca); }
  if (cb > 0.012) {
    let q = pb + vec2f(5.93, 7.41);
    let o = frothTorn(q, P).x - frothCut(cb);
    if (o > over) { over = o; p = q; }
  }
  // (all foam in the middle of a raft, a net at its edge, a few strings of it past that)
  // (only where nearly all of it is foam is there a raft without a hole)
  // (and what a wave left behind some seconds ago is a net with the water in its holes, all of it: as solid as the roller itself it lay
  // there like cut paper, 23 Dec 2026)
  let most = mix(0.38, 1.0, smoothstep(0.32, 0.95, c));
  let full = mix(most * smoothstep(-0.26, 0.40, over), clamp(over + 0.5, 0.0, 1.0), smoothstep(0.3, 1.8, P.w));
  return foamHere(p, full, P, N, I);
}
// a whitecap: a how much foam the breaking left there (foam.wgsl: 1 where it breaks, less with every second since), way: where the waves
// go. Drawn out along the crest, solid where it is fresh, a net and then strings where it is left behind
fn whitecap(p: vec2f, way: vec2f, a: f32, P: Px, N: vec3f, I: Lit) -> Froth {
  let M = plateAt(p, vec2f(-way.y, way.x), 5.3, TORN, P).x;
  return foamHere(p, 0.93 * smoothstep(0.12, 1.05, a * mix(0.4, 1.5, M)), P, N, I);
}
// how much of the sun that foam keeps from what lies under it: the same foam, p where the light came through the surface
fn frothShade(p: vec2f, cover: f32, P: Px) -> f32 {
  let c = clamp(cover * (1.12 - 0.2 * accra.foamLook.x), 0.0, 0.999);
  if (c < 0.03) { return 0.0; }
  // (the sun is no point and the water is not clear: the shade has no edge a hand's breadth down. With one it lay on the sand like a
  // soldier's cloth, 23 Dec 2026. The large patches alone, a hand's breadth blurred)
  let k = max(0.09 / max(P.w, 1e-4), 1.0);
  let M = plateAt(p, TURN_A, TORN_A, TORN, Px(P.x * k, P.y * k, P.w * k));
  return smoothstep(-0.25, 0.3, M.x - 1.0 + c);
}

// ---- white water that tumbles: heaps on heaps, round at the top and dark where they meet, each size of them carried along at its
// own speed. `p` rides with the wave, L: to the sun, high: how high the wave is (m). xy: how its surface leans, z: the
// light that gets in between them (1 all), w: how high it stands here (0 to 1)
// (carried by the one way out to sea of all this coast, SEAWARD, not by each place's own: over some minutes that turned the smallest
// bend of the shore into metres, and the heaps were combed into hair, 23 Dec 2026)
const SEAWARD: vec2f = vec2f(0.208, 0.978);
fn heapA(p: vec2f) -> vec2f { return p + SEAWARD * (0.55 * u.time); }
fn heapB(p: vec2f) -> vec2f { return p + SEAWARD * (1.3 * u.time) + 1.7; }
const HEAP_TA: vec2f = vec2f(0.8253, 0.5646);
const HEAP_TB: vec2f = vec2f(0.28, 0.96);
// (no plate is laid tile by tile: each stretch of some metres takes it from another place in it, by a slow noise that is carried
// along with it, and one goes over into the next where the heaps are as high in both. Laid plainly the spent wave had the scales
// of a fish from the air, 23 Dec 2026). xy: the one place, zw: the other
fn castOf(n: f32) -> vec4f {
  let i = floor(n * 9.0);
  return fract(vec4f(0.7549, 0.5698, 0.7549, 0.5698) * (vec4f(i, i, i + 1.0, i + 1.0) + 0.5));
}
// how much of the second place there is: none of it over the first quarter of a stretch and nothing else over the last (each is read only where
// there is some of it), and between the two the higher of them comes first
fn castShare(n: f32) -> f32 { return smoothstep(0.24, 0.76, fract(n * 9.0)); }
fn castMix(t: f32, more: f32) -> f32 { return clamp(t + 1.7 * t * (1.0 - t) * more, 0.0, 1.0); }
fn castAt(p: vec2f) -> f32 { return textureSampleLevel(matTex, plates, p / 37.0 + 0.31, TORN, 4.0).a; }
fn plateCast(p: vec2f, c: vec2f, tile: f32, layer: i32, P: Px, n: f32) -> vec4f {
  let o = castOf(n) * tile;
  let t = castShare(n);
  if (t <= 0.0) { return plateAt(p + o.xy, c, tile, layer, P); }
  if (t >= 1.0) { return plateAt(p + o.zw, c, tile, layer, P); }
  let a = plateAt(p + o.xy, c, tile, layer, P);
  let b = plateAt(p + o.zw, c, tile, layer, P);
  return mix(a, b, castMix(t, b.x - a.x));
}
// (which: castAt(p))
fn churn(p: vec2f, high: f32, L: vec3f, P: Px, which: f32) -> vec4f {
  let A = plateCast(heapA(p), HEAP_TA, HEAP_A, HEAPS, P, which);
  let B = plateCast(heapB(p), HEAP_TB, HEAP_B, HEAPS, P, which);
  var C = vec4f(0.45, 0.0, 0.0, 0.72);
  let k = 1.0 - smoothstep(0.015, 0.05, P.w);
  if (k > 0.0) { C = mix(C, plateAt(p + SEAWARD * (2.0 * u.time) + 4.1, vec2f(-0.7, 0.714), 0.71, HEAPS, P), k); }
  var lean = (A.yz * HIGH_A + B.yz * HIGH_B + C.yz * 0.06) * -min(high, 0.65);
  // (no steeper than water stands)
  lean /= 1.0 + 0.45 * length(lean);
  // what stands between here and the sun, a hand's breadth or two on
  let run = 0.2;
  let on = plateCast(heapA(p + L.xz / max(length(L.xz), 0.05) * run), HEAP_TA, HEAP_A, HEAPS, P, which).x;
  let shut = smoothstep(-0.02, 0.10, (on - A.x) * HIGH_A * high - run * max(L.y, 0.05) / max(length(L.xz), 0.05) * 0.5);
  let open = A.w * mix(1.0, B.w * 1.3, 0.75) * mix(1.0, C.w * 1.35, 0.5);
  return vec4f(lean, clamp(open * 1.25, 0.0, 1.0) * (1.0 - 0.45 * shut), 0.7 * A.x + 0.3 * B.x);
}
fn heapCast(p: vec2f, c: vec2f, tile: f32, cell: f32, n: f32) -> f32 {
  let o = castOf(n) * tile;
  let l = max(log2(cell * PLATE / tile), 0.0);
  let t = castShare(n);
  var a = 0.0;
  var b = 0.0;
  if (t < 1.0) { a = textureSampleLevel(matTex, plates, turnBy(p + o.xy, c) / tile, HEAPS, l).r; }
  if (t <= 0.0) { return a; }
  b = textureSampleLevel(matTex, plates, turnBy(p + o.zw, c) / tile, HEAPS, l).r;
  if (t >= 1.0) { return b; }
  return mix(a, b, castMix(t, b - a));
}
// how high they stand there for a mesh whose cells are `cell` m wide (m to a metre of wave), the same heaps
fn heapsUp(p: vec2f, cell: f32) -> f32 {
  let n = castAt(p);
  let a = heapCast(heapA(p), HEAP_TA, HEAP_A, cell, n);
  let b = heapCast(heapB(p), HEAP_TB, HEAP_B, cell, n);
  return HIGH_A * (a - 0.62) + HIGH_B * (b - 0.62);
}
// the light on it: white and full of light, darker and a little bluer where less of the sky gets in
fn whiteWater(N: vec3f, open: f32, I: Lit) -> vec3f {
  let nl = dot(N, I.L);
  // (light goes in anywhere and comes out all over: none of it is as dark as a stone's shaded side)
  let sun = 0.32 + 0.68 * smoothstep(-0.35, 0.95, nl);
  let lit = mix(0.62, 1.0, open);
  return (I.sun * (sun * lit) + I.sky * (lit * (0.68 + 0.32 * N.y))) * mix(vec3f(0.84, 0.94, 0.97), vec3f(1.0), open);
}

// ---- the wind's own short waves (windsea.wgsl), six metres long down to a hand's breadth: three sheets, each of its own size and lying
// its own way. xy: their slope; z: the variance of the slopes a pixel can no longer tell, which goes into the roughness (the sheet keeps
// the square of its slope beside it, so both come out of one look at it, however far off). hold: how much of each sheet there is here
// over how much of a pixel they are read: a little less than all of it. (Over two pixels, as the river's are, every crest was a smear)
const READ: f32 = 0.7;
// No tile of them is seen twice (CLAUDE.md "No texture is ever seen repeating"; from 155 m up the first sheet stood in rows 53 m apart).
// From where a sheet's repeats can come into one view on, the water is cut into six-sided cells fixed to the world, a little over half a
// tile wide, and each of them reads the sheet from a place of its own (src/render/antiTile.ts, after Heitz and Neyret 2018); where two
// meet, the waves of both cross, as steep together as either. Nearer the eye the sheet is read plainly: there the water's own mesh, the
// foam's window and the boats go by it.
fn cellFrom(x: i32, y: i32) -> vec2f {
  var h = (bitcast<u32>(x) * 0x27d4eb2du) ^ (bitcast<u32>(y) * 0x165667b1u + 0x9e3779b9u);
  h ^= h >> 15u; h *= 0x2c1b3c6du; h ^= h >> 12u; h *= 0x297a2d39u; h ^= h >> 15u;
  return vec2f(f32(h & 0xffffu), f32(h >> 16u)) / 65536.0;
}
struct Cells { a: vec2f, b: vec2f, c: vec2f, w: vec3f }
// (`k`: 1 / the sheet's side. w: how much of each cell, their squares 1 together)
fn cellsAt(xz: vec2f, k: f32) -> Cells {
  let p = (xz + accra.origin.xy) * (k / 0.6);
  let sk = vec2f(p.x - 0.57735027 * p.y, 1.15470054 * p.y);
  let b = floor(sk);
  let f = sk - b;
  let s = select(0.0, 1.0, f.x + f.y > 1.0);
  let s2 = 2.0 * s - 1.0;
  var w = vec3f((f.x + f.y - 1.0) * s2, s - f.y * s2, s - f.x * s2);
  let w2 = w * w;
  w = w2 * w2 * w;
  w *= inverseSqrt(dot(w, w));
  let B = vec2i(b);
  let i = i32(s);
  return Cells(cellFrom(B.x + i, B.y + i), cellFrom(B.x + i, B.y + 1 - i), cellFrom(B.x + 1 - i, B.y + i), w);
}
// The share of a plate's variance (its mean square less the square of its mean) that is waves too fine for the pixel. Where a pixel is smaller than a
// texel there are none: what the sums give there is the difference of two texels blended, a straight dull strip along the edge between them (at five metres
// ten pixels wide and up to sixty long, 26 Dec 2026). gx, gy: the pixel on the plate
fn finer(gx: vec2f, gy: vec2f) -> f32 {
  let n = f32(textureDimensions(seaTex).x);
  return smoothstep(0.25, 2.25, max(dot(gx, gx), dot(gy, gy)) * n * n);
}
// a sheet's slope there, the variance of the slopes too fine for the pixel, and (of the first) how much more than 1 the water is drawn out; far: 0 read plainly, 1 in its cells
fn sheetAt(xz: vec2f, i: i32, far: f32, P: Px) -> vec4f {
  let a = accra.sheets[2 * i];
  let q = turnBy(xz, a.xy) * a.z + accra.sheets[2 * i + 1].xy;
  let gx = turnBy(P.x, a.xy) * (READ * a.z);
  let gy = turnBy(P.y, a.xy) * (READ * a.z);
  let fine = finer(gx, gy);
  var o = vec4f(0.0);
  if (far < 1.0) {
    let s = textureSampleGrad(seaTex, plates, q, i, gx, gy);
    o = vec4f(s.xy * sqrt(1.0 - far), max(s.z - dot(s.xy, s.xy), 0.0) * (1.0 - far), (s.w - 1.0) * sqrt(1.0 - far));
  }
  if (far > 0.0) {
    let c = cellsAt(xz, a.z);
    let w = c.w * sqrt(far);
    // (each only where there is some of it: in a cell's middle, which is most of it, one)
    if (c.w.x > 0.04) { let s = textureSampleGrad(seaTex, plates, q + c.a, i, gx, gy); o += vec4f(s.xy * w.x, max(s.z - dot(s.xy, s.xy), 0.0) * w.x * w.x, (s.w - 1.0) * w.x); }
    if (c.w.y > 0.04) { let s = textureSampleGrad(seaTex, plates, q + c.b, i, gx, gy); o += vec4f(s.xy * w.y, max(s.z - dot(s.xy, s.xy), 0.0) * w.y * w.y, (s.w - 1.0) * w.y); }
    if (c.w.z > 0.04) { let s = textureSampleGrad(seaTex, plates, q + c.c, i, gx, gy); o += vec4f(s.xy * w.z, max(s.z - dot(s.xy, s.xy), 0.0) * w.z * w.z, (s.w - 1.0) * w.z); }
  }
  return vec4f(turnBack(o.xy, a.xy), o.z * fine, o.w);
}
// how far a sheet is cut into its cells `dist` m from the eye. (The water's mesh has the first one's heights to some 75 m, and the foam's
// own window goes out to 80)
fn cutAt(i: i32, dist: f32) -> f32 {
  if (i == 0) { return smoothstep(85.0, 135.0, dist); }
  if (i == 1) { return smoothstep(26.0, 50.0, dist); }
  return smoothstep(9.0, 18.0, dist);
}
// (w: how much the first draws the water together there: 0 not at all, less where a crest is about to break, for the foam past its window)
fn windWaves(xz: vec2f, hold: vec3f, P: Px, dist: f32) -> vec4f {
  var o = vec4f(0.0);
  // (the shortest are strong where they are seen one by one, as his own ripples are; farther off all of them together are a chalky haze on
  // every crest. At one strength for both it was either that or oil at one's feet, 23 Dec 2026)
  let short = hold.z * mix(1.0, 0.3, smoothstep(0.006, 0.04, P.w));
  for (var i = 0; i < 3; i++) {
    let a = accra.sheets[2 * i];
    let h = select(hold[i], short, i == 2);
    if (a.w * h <= 0.0) { continue; }
    // (its longest waves are a ninth of its side: none of them is left in a pixel this wide)
    // (PLAIN: from where a pixel holds about half of its longest wave on, little by little: what goes is in the roughness)
    let kept = select(1.0, 1.0 - smoothstep(0.02, 0.045, P.w * a.z), PLAIN > 0.0);
    if (P.w * a.z > 0.12 || kept <= 0.0) { o.z += a.w * h * h; continue; }
    let s = sheetAt(xz, i, cutAt(i, dist), P);
    o += vec4f(s.xy * (h * kept), mix(a.w, s.z, kept * kept) * h * h, select(0.0, s.w * kept, i == 0));
  }
  // close by the eye, where a pixel is a few millimetres of water, the shortest sheet once more at under a third of its size, turned:
  // without it what lies a step away was as smooth as oil (Kobina, 23 Dec 2026: "up close the water looks like sticky water")
  let near = 0.5 * hold.z * (1.0 - smoothstep(0.003, 0.009, P.w));
  if (near > 0.0 && accra.sheets[4].w > 0.0) {
    let b = accra.sheets[4];
    let c = vec2f(b.x * 0.36 - b.y * 0.933, b.y * 0.36 + b.x * 0.933);
    let z = b.z * 3.3;
    let gx = turnBy(P.x, c) * (READ * z);
    let gy = turnBy(P.y, c) * (READ * z);
    let s = textureSampleGrad(seaTex, plates, turnBy(xz, c) * z, 2, gx, gy);
    o += vec4f(turnBack(s.xy, c) * near, max(s.z - dot(s.xy, s.xy), 0.0) * finer(gx, gy) * near * near, 0.0);
  }
  return o;
}
// water is not ruffled evenly: patches some strides across, and slicks of smooth water between them (the river's riffles)
fn riffle(xz: vec2f, P: Px) -> f32 {
  let p = xz + accra.origin.xy - 0.25 * accra.wind.zw;
  return mix(0.45, 1.5, smoothstep(0.28, 0.72, patchAt(p, 17.0, 23.0, P)));
}
// the glitter of those too small to see: each is a facet that flashes when it happens to face the sun, so that the light they send is not
// even but a few bright points that come and go. Cells some three pixels wide, seven times a second, 1 on the average (Kobina's river,
// src/render/fountain/vendor/river/water.ts twinkle). A river is looked down on; the sea is looked along, where a cell as long as it is
// wide is a pixel high and twenty wide, a hard white dash (23 Dec 2026): these lie along the way one looks and are as long as two
// pixels come to there
fn pcg4(w: vec4u) -> vec4u {
  var v = w * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v ^= v >> vec4u(16u);
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return v;
}
fn flash(p: vec2f, size: f32, long: f32, ti: f32, tf: f32) -> f32 {
  let id = vec2u(vec2i(floor(p / vec2f(size * long, size))));
  let at = i32(ti + log2(size) * 13.0);
  var o = vec2f(f32(pcg4(vec4u(id, u32(at), 7u)).x), f32(pcg4(vec4u(id, u32(at + 1), 7u)).x)) / 4294967296.0;
  o *= o; o *= o; o *= o; o *= o;
  return mix(o.x, o.y, tf) * 17.0;
}
// (v: to the eye; px: a pixel's width there, across the way one looks)
fn twinkle(p: vec2f, v: vec3f, px: f32) -> f32 {
  // (that way to a sixteenth of a turn, the length to a doubling: where one gives way to the next the flashes are others, and nothing shows)
  let turn = round(atan2(v.z, v.x) * 2.546479) / 2.546479;
  let q = turnBy(p, vec2f(cos(turn), sin(turn)));
  let long = exp2(round(log2(clamp(0.7 / max(v.y, 0.003), 1.0, 128.0))));
  let l = log2(max(px * 2.6, 1e-4));
  let l0 = floor(l);
  let tt = u.time * 7.0;
  let ti = floor(tt);
  let tf = smoothstep(0.0, 1.0, tt - ti);
  let t = mix(flash(q, exp2(l0), long, ti, tf), flash(q, exp2(l0 + 1.0), long, ti, tf), l - l0);
  // (the more water a cell holds, the more of them it has at once and the less they differ)
  let area = 6.8 * px * px * long;
  return mix(1.0, t, 1.0 / sqrt(1.0 + 0.4 * area));
}
// how high the longest of them stand there for a mesh whose cells are `cell` m wide (m)
fn windHigh(xz: vec2f, cell: f32) -> f32 {
  let a = accra.sheets[0];
  // (nothing shorter than three cells: a crest that had it was a saw)
  let l = log2(max(cell * a.z * 256.0, 1.0)) + 0.9;
  if (a.w <= 0.0 || l > 4.0) { return 0.0; }
  return textureSampleLevel(seaTex, plates, turnBy(xz, a.xy) * a.z + accra.sheets[1].xy, 3, l).x * accra.sheets[1].z * (1.0 - smoothstep(2.4, 4.0, l));
}
// and the two sheets of shorter ones, for a mesh fine enough to have them (the grid drawn in about an eye near the water)
fn windFine(xz: vec2f, cell: f32) -> f32 {
  var o = 0.0;
  for (var i = 1; i < 3; i++) {
    let a = accra.sheets[2 * i];
    let l = log2(max(cell * a.z * 256.0, 1.0)) + 0.9;
    if (a.w <= 0.0 || l > 4.0) { break; }
    o += textureSampleLevel(seaTex, plates, turnBy(xz, a.xy) * a.z + accra.sheets[2 * i + 1].xy, i, l).w * accra.sheets[2 * i + 1].z * (1.0 - smoothstep(2.4, 4.0, l));
  }
  return o;
}

// ---- the clouds in the mirror, as patches of the plate's slow noise on a ceiling over the sea, soft as far as the water is rough.
// accra.air.w: how much of the sky they fill
fn cloudsIn(d: vec3f, rough: f32) -> f32 {
  let up = max(d.y, 0.0);
  let p = d.xz / (up + 0.16) * 0.17 + accra.wind.zw * 0.00004;
  // (a slant no larger than the roughness moves the place looked at the farther the lower the ray: near the horizon by whole clouds. As sharp there as
  // overhead they were a sheet of smoke that ran over the water at every ripple, 26 Dec 2026)
  let l = clamp(log2(1.0 + 340.0 * rough / ((up + 0.16) * (up + 0.16))), 2.0, 9.0);
  let n = textureSampleLevel(matTex, plates, p, TORN, min(l, 8.0)).a;
  let c = 1.0 - accra.air.w;
  return mix(smoothstep(c - 0.1, c + 0.22, n), 0.8 * accra.air.w, smoothstep(5.5, 8.0, l)) * smoothstep(0.0, 0.1, up);
}
