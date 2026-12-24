// Accra Flight's surf (Quality.surf; wasm/accra-sea surf.rs, shore.rs): the swell coming in over the beach's bed, breaking
// on the bar and at the shore. Between wave_common.wgsl and ocean.wgsl; nothing of it is compiled with SURF at 0.
//
// A place in the sea is known by how far off the shore it is (binding 9, sdfTex), and a wave by when it set out and how
// high it was in deep water (accra.waves, the same numbers the wash, the boats and the people have). The rest is one small
// table made in Rust when the tide or the bed changes: how high such a wave is at that distance, how broken, how far into
// its fall; and how long it takes to get there. So the sea's surface here is the back of the wave that has gone by and the
// front of the one that comes, and the foam is what the last ones left. Nothing is simulated and nothing is kept a frame.

// NS x (ROWS x BLOCKS): blocks are bed x (gap, bar)
@group(0) @binding(19) var surfTab: texture_2d<f32>;
// the shore near the camera: how much of its bar there is (over a half) or of a rip running out (under it), the share of the
// swell, how late its waves are, whose bed; and in two layers more, the water looks drawn there (surfLook)
@group(0) @binding(20) var placeTex: texture_2d_array<f32>;

const T_NS: f32 = 256.0;
const T_NH: f32 = 32.0;
const T_ROWS: f32 = 34.0;
const T_FAR: f32 = 1000.0;
const T_HMAX: f32 = 2.25;
const T_COMES: f32 = 64.0;
// (the table begins this far up the beach from the mean waterline (m): at high water the sea stands there. It began on that line, and at high
// water every place in the last eight metres had that line's moment, depth and speed: all of it went white at once, in stripes ruled up the
// beach with their ends cut square, 24 Dec 2026)
const T_IN: f32 = 12.0;
const T_SHIFT: f32 = 3.0;
const N_WAVES: i32 = 20;

// where a distance off the shore stands in a row, 0 to 1
fn surfX(s: f32) -> f32 { return sqrt(clamp(s + T_IN, 0.0, T_FAR) / T_FAR); }
// what a wave's clock says between two of them (surf.rs stage): one that is long broken and one that rears up for the next bank are the same
// heap of water, and halfway from the one to the other is not a wave that breaks now
fn surfStage(a: f32, b: f32, f: f32) -> f32 {
  return select(mix(a, b, f), select(a, b, f > 0.5), (a > 4.5 && b < -1.0) || (a < -1.0 && b > 4.5));
}
fn surfTap(at: f32, row: f32, block: f32) -> vec4f {
  let size = vec2f(textureDimensions(surfTab, 0));
  let x = at * (T_NS - 1.0) + 0.5;
  let y = block * T_ROWS + row + 0.5;
  var w = textureSampleLevel(surfTab, samp, vec2f(x / size.x, y / size.y), 0.0);
  // (only a wave that has broken has two such clocks beside each other)
  if (w.y > 0.01) {
    let c = floor(vec2f(x, y) - 0.5);
    let f = vec2f(x, y) - 0.5 - c;
    let g = textureGather(2, surfTab, samp, (c + 1.0) / size);
    w.z = surfStage(surfStage(g.w, g.z, f.x), surfStage(g.x, g.y, f.x), f.y);
  }
  return w;
}
fn surfMix(a: vec4f, b: vec4f, f: f32) -> vec4f {
  var w = mix(a, b, f);
  w.z = surfStage(a.z, b.z, f);
  return w;
}
// (a row for this much of the bar, in the coast's own bed or the drawn one: at most two taps, four only where a drawn bed
// passes over into the coast's)
fn surfRow(at: f32, row: f32, bar: f32, block: f32) -> vec4f {
  if (bar <= 0.01) { return surfTap(at, row, block); }
  let on = surfTap(at, row, block + 1.0);
  if (bar >= 0.99) { return on; }
  return surfMix(surfTap(at, row, block), on, bar);
}
fn surfRows(at: f32, row: f32, bar: f32, own: f32) -> vec4f {
  if (!MAY_OWN || own <= 0.01) { return surfRow(at, row, bar, 0.0); }
  let mine = surfRow(at, row, bar, 2.0);
  if (own >= 0.99) { return mine; }
  return surfMix(surfRow(at, row, bar, 0.0), mine, own);
}
// the way in at a distance: seconds from the deep end, depth, speed. `bar`: how much of the bar is there, `own`: of the
// drawn bed
// (its seconds are in two halves, swell.rs make; and mixed here: the GPU's own filter gives a half float back, sixteenths of a
// second again, and a wave's face came out as a flight of stairs a hand high, 23 Dec 2026)
fn surfWayTap(at: f32, block: f32) -> vec4f {
  let x = clamp(at, 0.0, 1.0) * (T_NS - 1.0);
  let i = min(floor(x), T_NS - 2.0);
  let row = i32(block * T_ROWS + T_NH);
  let a = textureLoad(surfTab, vec2i(i32(i), row), 0);
  let b = textureLoad(surfTab, vec2i(i32(i) + 1, row), 0);
  return mix(vec4f(a.x + a.w, a.yz, 0.0), vec4f(b.x + b.w, b.yz, 0.0), x - i);
}
fn surfWayRow(at: f32, bar: f32, block: f32) -> vec4f {
  if (bar <= 0.01) { return surfWayTap(at, block); }
  let on = surfWayTap(at, block + 1.0);
  if (bar >= 0.99) { return on; }
  return mix(surfWayTap(at, block), on, bar);
}
fn surfWay(s: f32, bar: f32, own: f32) -> vec4f {
  let at = surfX(s);
  if (!MAY_OWN || own <= 0.01) { return surfWayRow(at, bar, 0.0); }
  let mine = surfWayRow(at, bar, 2.0);
  if (own >= 0.99) { return mine; }
  return mix(surfWayRow(at, bar, 0.0), mine, own);
}
// the seconds from the deep end to the water's edge (the table's first place lies past that, up the beach)
fn surfEnds(bar: f32, own: f32) -> f32 { return surfWay(-T_IN, bar, own).x; }
// how far off the mean waterline a wave is that has `to` seconds to go to the water's edge (at high water less than 0 by then); past the edge
// it goes on, a metre a second. (Mixed here as well: surfWayTap)
fn surfComesTap(to: f32, block: f32) -> f32 {
  let x = clamp(to / T_COMES, 0.0, 1.0) * (T_NS - 1.0);
  let i = min(floor(x), T_NS - 2.0);
  let row = i32(block * T_ROWS + T_NH) + 1;
  return mix(textureLoad(surfTab, vec2i(i32(i), row), 0).x, textureLoad(surfTab, vec2i(i32(i) + 1, row), 0).x, x - i);
}
fn surfComesRow(to: f32, bar: f32, block: f32) -> f32 {
  if (bar <= 0.01) { return surfComesTap(to, block); }
  let on = surfComesTap(to, block + 1.0);
  if (bar >= 0.99) { return on; }
  return mix(surfComesTap(to, block), on, bar);
}
fn surfComes(to: f32, bar: f32, own: f32) -> f32 {
  let up = min(to, 0.0);
  if (!MAY_OWN || own <= 0.01) { return surfComesRow(to, bar, 0.0) + up; }
  let mine = surfComesRow(to, bar, 2.0);
  if (own >= 0.99) { return mine + up; }
  return mix(surfComesRow(to, bar, 0.0), mine, own) + up;
}
// a wave of deep height `h0` there: its height, how broken, seconds since it broke (or to go), how it falls
fn surfWave(h0: f32, s: f32, bar: f32, own: f32) -> vec4f {
  return surfRows(surfX(s), clamp(h0 / T_HMAX, 0.0, 1.0) * (T_NH - 1.0), bar, own);
}

// how broken a wave is of those four (surf.rs Table::broken)
fn surfBroken(w: vec4f) -> f32 {
  let now = max(w.y, smoothstep(0.02, 0.15, w.y) * smoothstep(0.0, 0.35, w.z) * (1.0 - smoothstep(3.0, 5.0, w.z)));
  return now * (1.0 - smoothstep(-2.5, -1.5, w.z) * (1.0 - smoothstep(-0.15, 0.1, w.z)));
}

// the shore's own at a place (outside the map: the coast's plain middle). x: 1 all of the bar, 0 none, -1 a rip
fn surfPlace(xz: vec2f) -> vec4f {
  let uv = (xz - accra.place.xy) * accra.place.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  let plain = vec4f(1.0, 0.5, 0.5, 0.0);
  if (e <= 0.004) { return plain; }
  let m = textureSampleLevel(placeTex, samp, uv, 0, 0.0);
  return mix(plain, vec4f(m.x * 2.0 - 1.0, m.yzw), smoothstep(0.004, 0.06, e));
}
// a water look drawn there (world.json `waterLooks`; accra.waves[4].w: whether there is any): how much of it, its colour, what
// it takes from the light a metre more than the sea does, its foam against the sea's, how much of the waves it takes out, its
// net of light on the bed
struct Look {
  k: f32,
  col: vec3f,
  murk: vec3f,
  foam: f32,
  calm: f32,
  net: f32,
}
fn surfLook(xz: vec2f) -> Look {
  var L: Look;
  L.k = 0.0;
  L.foam = 1.0;
  if (!MAY_LOOKS || accra.waves[4].w < 0.5) { return L; }
  let uv = (xz - accra.place.xy) * accra.place.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  if (e <= 0.004) { return L; }
  let a = textureSampleLevel(placeTex, samp, uv, 1, 0.0);
  if (a.w <= 0.003) { return L; }
  let b = textureSampleLevel(placeTex, samp, uv, 2, 0.0);
  L.k = a.w * smoothstep(0.004, 0.06, e);
  L.col = a.rgb * a.rgb;
  L.murk = vec3f(4.2, 4.0, 4.6) * b.x * b.x * L.k;
  L.foam = mix(1.0, b.y * 2.0, L.k);
  L.calm = b.z * L.k;
  L.net = b.w * L.k;
  return L;
}
// seconds later than the shore's middle that waves are there: bent (place), and by how far along the shore it is where they
// come in at an angle
fn surfLate(place: vec4f, xz: vec2f) -> f32 {
  return (place.z * 2.0 - 1.0) * T_SHIFT + xz.x * accra.waves[0].w + xz.y * accra.waves[1].w + accra.waves[2].w;
}

// ---- the stretches a wave comes in. A swell's crest is no line ruled along the shore: it is a row of stretches, each some thirty to
// seventy metres long, highest in its middle and gone at both ends, each coming in at an angle of its own; the next wave's lie elsewhere
// and lean the other way (Kobina, 23 Dec 2026: "the crashing waves appear to be one shape at the same angle along the entire shore ... it
// should be multiple at varying angles"). `id`: the wave's own number, under a half for the one swell and over it for the other, which comes
// from the other side; `w`: the place in the world. x: how many seconds later it is there than the wave as a whole, y: the share of the
// wave's height. swell.rs piece and src/render/water/plainSurf.ts surfPiece have the same sums
const PIECE: f32 = 84.0;
const BETWEEN: f32 = 0.14;
fn surfMixed(k: u32) -> u32 {
  var x = k;
  x ^= x >> 16u; x *= 0x21f0aaadu; x ^= x >> 15u; x *= 0x735a2d97u; x ^= x >> 15u;
  return x;
}
fn surfPiece(id: f32, w: vec2f) -> vec2f {
  let key = bitcast<u32>(id);
  let at = (0.9659 * w.x - 0.2588 * w.y) / PIECE + f32(surfMixed(key) & 4095u) / 4096.0;
  let j = floor(at);
  let f = at - j;
  let h = surfMixed(key ^ (bitcast<u32>(i32(j)) * 0x9e3779b1u));
  let a = vec4f((vec4u(h) >> vec4u(0u, 8u, 16u, 24u)) & vec4u(255u)) / 255.0;
  let wide = mix(0.2, 0.41, a.x);
  let e = (f - mix(wide + 0.06, 0.94 - wide, a.y)) / wide;
  let m = min(abs(e), 1.0);
  // (one place in seven has none of it)
  let top = select(mix(0.72, 1.14, (a.z - 0.14) / 0.86), BETWEEN, a.z < 0.14);
  // (its one end comes in up to two seconds before its middle and the other after: ten to twenty-five degrees. One in six leans with the
  // other swell)
  let lean = mix(0.9, 2.0, a.w) * select(1.0, -1.0, (id >= 0.5) != (a.w < 0.16));
  let late = smoothstep(0.0, 0.1, min(f, 1.0 - f)) * (lean * clamp(e, -1.25, 1.25) - 0.35 * (1.0 - m * m));
  // (and where it goes over from the one's lateness to the other's it runs far aslant, and is next to nothing: from the air one saw its crest
  // there, a line that turned out to sea and back)
  return vec2f(late * (accra.surf.z / 6.0), (BETWEEN + (top - BETWEEN) * (1.0 - smoothstep(0.3, 1.0, m))) * mix(0.25, 1.0, smoothstep(0.02, 0.13, min(f, 1.0 - f))));
}
// how old a wave is there: seconds since it set out, less what it is late by
fn surfAge(wave: vec4f, w: vec2f) -> f32 { return wave.x - surfPiece(wave.z, w).x; }

// ---- its shape, out of its four numbers (surfWave) and the water it stands in
// the seconds a lip takes to come down from so high (m)
fn surfFall(h: f32) -> f32 { return 0.58 * sqrt(max(h, 0.06)); }
// no two metres of a crest go over at the same moment: `id` the wave, `w` the place in the world. Two noises, some metres and a metre long
// (0 to 1), and out of them how many seconds sooner it is there. (With one moment for all of it the white began and ended in straight cuts,
// like strips of paper laid on the water, 23 Dec 2026)
fn surfTear(id: f32, w: vec2f) -> vec2f {
  let seed = vec2f(id * 7.0, id * 3.0);
  // (no finer than that mesh's columns are wide there, sheet.rs: single columns stood out from their neighbours far off, strokes of white
  // beside the white water)
  let wide = 0.7 + 0.055 * max(distance(w, u.cameraPos.xz + accra.origin.xy) - 10.0, 0.0);
  // (round at its tops: as the noise has them, in points, the lip had an edge like a saw)
  return smoothstep(vec2f(0.0), vec2f(1.0), vec2f(textureSampleLevel(matTex, plates, w / 23.0 + seed, TORN, clamp(log2(wide * PLATE / 23.0), 5.0, 10.0)).a,
                                                       textureSampleLevel(matTex, plates, w / 9.1 + seed.yx, TORN, clamp(log2(wide * PLATE / 9.1), 5.0, 10.0)).a));
}
fn surfRagged(tear: vec2f, st: f32) -> f32 {
  return (0.40 * (tear.x - 0.5) + 0.16 * (tear.y - 0.5)) * smoothstep(-2.2, -1.2, st) * (1.0 - smoothstep(4.0, 5.5, st));
}
// whether there is room for a wave to throw its lip and for that to land before the wash has it: by where it goes over (its crest `sc` m
// off the shore now, its speed, the seconds since). What breaks farther in spills down its own front
fn surfPlunges(sc: f32, c: f32, st: f32) -> f32 { return smoothstep(washFrom() + 4.3, washFrom() + 6.3, sc + c * clamp(st, -2.5, 2.0)); }
// how sharp a wave alone is in water `d` m deep (1/m), never longer than its share of the way to the next
fn surfSharp(h: f32, d: f32, c: f32) -> f32 {
  let e = max(d, 0.15);
  return clamp(sqrt(0.75 * h / (e * e * e)), 4.6 / max(c * accra.surf.z, 4.0), 1.6);
}
// how far it has reared up, by the seconds since it broke: 0 a swell, 1 as steep as it gets
fn surfRears(st: f32) -> f32 { return smoothstep(-2.6, 0.1, st) * (1.0 - smoothstep(3.0, 5.5, st)); }
// how wide its front is then (m). `k`: how sharp it is by itself
fn surfWide(k: f32, h: f32, w: vec4f) -> f32 { return mix(1.15 / k, max(h, 0.08) * mix(0.9, 0.52, smoothstep(0.1, 0.5, w.w)), surfRears(w.z)); }
// how much of a heap of broken water it is by now (its lip has come down)
fn surfHeap(w: vec4f, fall: f32) -> f32 { return surfBroken(w) * select(smoothstep(0.95 * fall, 1.95 * fall, w.z), 1.0, w.z < -1.0); }
// how far that heap's foot is before its crest, in its own heights: farther here than there (`far`, 0 to 1), and more with the time
fn surfToe(st: f32, fall: f32, far: f32) -> f32 { return select(mix(1.9, 2.4, smoothstep(0.0, 3.5, st - fall)), 2.35, st < -1.0) * mix(0.78, 1.22, far); }
// (how far one metre of it runs out before the next, 0 to 1: in lobes some strides long, which come and go. By the place along the shore and
// the time alone: by the place itself they flickered as the wave ran in over it)
fn surfLobe(id: f32, tear: vec2f, w: vec2f) -> f32 {
  let l = 0.9659 * w.x - 0.2588 * w.y;
  return 0.35 * tear.x + 0.65 * textureSampleLevel(matTex, plates, vec2f(l / 7.9 + id * 17.0, id * 29.0 + 0.045 * u.time), TORN, 3.5).a;
}
// how high it stands at `v` of the way from its crest to its foot: round on top, and it comes down to the water steeply, as a heap of tumbling
// water does. (Run out to a thin edge it was a white cloth laid on the sea, 23 Dec 2026.) swell.rs height, plainSurf.ts
fn surfHeapUp(v: f32) -> f32 { return pow(max(1.0 - v * v, 0.0), 0.8); }
// how far before its crest the lip comes down, in its own heights
fn surfLands(lip: f32) -> f32 { return mix(0.9, 1.5, lip); }

struct Surf {
  // how much of it there is here (0: none, nothing else is set)
  on: f32,
  // m off the mean waterline, still depth, the waves' speed
  s: f32,
  d: f32,
  c: f32,
  // the wave gone by and the one that comes: height, how much of a heap of broken water it is; m to each one's crest
  hp: f32,
  bp: f32,
  hq: f32,
  bq: f32,
  xp: f32,
  xq: f32,
  // how sharp the back of the one gone by is and the front of the one that comes; and that one's own back (1/m)
  kp: f32,
  kq: f32,
  kb: f32,
  // (and the front of the one gone by)
  kf: f32,
  // the one that comes: how far it has drawn down the water before it (in its heights), seconds since it broke, how hard it falls (0 to 1)
  draw: f32,
  st: f32,
  lip: f32,
  // the foam it stands in, 0 to 1, and how much of it the waves gone by left
  foam: f32,
  old: f32,
  // how full of air the water is under it (0 to 1): cloudy from side to side for as long as the bubbles take to come up
  airy: f32,
  // how far its broken front reaches before its crest (m): farther here than there, and never still
  toe: f32,
  // how much of a rip runs out there
  rip: f32,
  // the tumbling water of the wave nearest here, 0 to 1: how much, how far off the shore its crest is (m), a number of its own
  roll: f32,
  crest: f32,
  id: f32,
}

// a place in the frame of the wave whose roller it is in: carried up the beach with it (`g`: the way out to sea)
fn surfRoll(S: Surf, xz: vec2f, g: vec2f) -> vec2f { return xz - g * S.crest + vec2f(S.id * 61.0, S.id * 23.0); }

fn sech2(x: f32) -> f32 {
  let e = exp(min(abs(x), 16.0));
  let c = 2.0 / (e + 1.0 / e);
  return c * c;
}

// m off the mean waterline (negative on land)
fn surfOff(xz: vec2f) -> f32 {
  // (mixed here, not by the sampler: see surfWayTap)
  let size = vec2f(textureDimensions(sdfTex, 0));
  let at = clamp((xz - accra.coastRect.xy) * accra.coastRect.z, vec2f(0.5), size - 0.5) - 0.5;
  let i = min(floor(at), size - 2.0);
  let f = at - i;
  // (the four in one read)
  let g = textureGather(0, sdfTex, samp, (i + 1.0) / size);
  return -mix(mix(g.w, g.z, f.x), mix(g.x, g.y, f.x), f.y);
}

// the share of its white a wave keeps where it comes down to nothing by the shore, `h` high there: it goes in tatters that run in with it, here sooner
// than there. All of it kept to the end, it drew in to its crest, a line ruled along the beach (24 Dec 2026). Over 0.36 m nothing is torn, whatever
// the noise. `at`: along the shore, and how far before the crest
fn surfKeeps(at: vec2f, id: f32, h: f32) -> f32 {
  let l = at + id * vec2f(43.0, 19.0);
  let n = 0.55 * textureSampleLevel(matTex, plates, l / 4.7, TORN, 2.0).a + 0.45 * textureSampleLevel(matTex, plates, l.yx / 1.3, TORN, 1.0).a;
  return smoothstep(0.0, 0.9, h / 0.17 - 1.6 * (n - 0.25));
}

// `foamToo`: with what the last waves left (the pixels'; the surface's shape has no need of it)
// `at`: where the foam's torn edges are taken from (the pixels': the place in the world, not on the water, which the wash draws out)
fn surfHere(xz: vec2f, at: vec2f, s: f32, calm: f32, foamToo: bool) -> Surf { return surfOf(xz, at, s, calm, foamToo, -1, 0.0); }
// (`iw`: on the surf's own mesh the wave whose strip it is, and `x` how far before its crest the place lies (m; less than 0: behind it),
// both of which that mesh knows to the row. -1: found here, by each place's own depth and speed)
fn surfOf(xz: vec2f, at: vec2f, s: f32, calm: f32, foamToo: bool, iw: i32, x: f32) -> Surf {
  var S: Surf;
  S.s = s;
  S.on = 0.0;
  let edge = smoothstep(0.0, 300.0, accraEdge(xz, accra.coastBounds));
  let on = accra.surf.y * (1.0 - calm) * edge * (1.0 - smoothstep(0.6 * accra.waves[6].w, accra.waves[6].w, s)) * accra.coastRect.w;
  if (on <= 0.001 || s < -T_IN) { return S; }
  let place = surfPlace(xz);
  let bed = place.w;
  let way = surfWay(s, place.x, bed);
  S.d = way.y;
  S.c = way.z;
  S.rip = clamp(-place.x, 0.0, 1.0);
  // which waves are either side of here: q the newer one, still to come (waves[i]); p the older one, gone by (the next)
  let period = accra.surf.z;
  let count = i32(accra.surf.w);
  let late = way.x + surfLate(place, xz);
  let w = xz + accra.origin.xy;
  var i = clamp(i32(floor((late - accra.waves[0].x) / period)), 0, count - 2);
  if (iw >= 0) { i = clamp(iw - select(0, 1, x < 0.0), 0, count - 2); }
  var Kq = surfPiece(accra.waves[i].z, w);
  var Kp = surfPiece(accra.waves[i + 1].z, w);
  if (iw < 0) {
    if (accra.waves[i].x - Kq.x >= late && i > 0) { i -= 1; Kp = Kq; Kq = surfPiece(accra.waves[i].z, w); }
    else if (accra.waves[i + 1].x - Kp.x < late && i < count - 2) { i += 1; Kq = Kp; Kp = surfPiece(accra.waves[i + 1].z, w); }
  }
  let q = accra.waves[i];
  let p = accra.waves[i + 1];
  let ap = max(p.x - Kp.x - late, 0.0);
  S.xp = ap * S.c;
  S.xq = max(late - q.x + Kq.x, 0.0) * S.c;
  var wanders = 0.0;
  if (iw >= 0) { if (x < 0.0) { S.xp = -x; } else { S.xq = x; } }
  else {
    // (by the shore, where the water is shallower with every step, by where the two crests are themselves. By the time till they are here and the
    // speed here, which is next to nothing at the water's edge, the last metres before that all stood as near to the crest: they were one
    // white sheet, and what lies on the wave was drawn out over them into stripes, 24 Dec 2026)
    let by = 1.0 - smoothstep(20.0, 30.0, s + accra.surf.x / u.slope);
    if (by > 0.0) {
      let to = surfEnds(place.x, bed) + late - way.x;
      S.xq = mix(S.xq, max(surfComes(to - q.x + Kq.x, place.x, bed) - s, 0.0), by);
      S.xp = mix(S.xp, max(s - surfComes(to - p.x + Kp.x, place.x, bed), 0.0), by);
    }
    // (and over the wash it runs in uneven, here half a pace before there: it was a white stripe ruled along the beach, 24 Dec 2026)
    let bent = 1.0 - smoothstep(washFrom() - 4.0, washFrom() - 1.0, s);
    if (bent > 0.0) {
      let l = 0.9659 * w.x - 0.2588 * w.y;
      let was = S.xq;
      S.xq = max(S.xq + 0.9 * bent * (textureSampleLevel(matTex, plates, vec2f(l / 6.3 + q.z * 17.0, q.z * 29.0 + 0.03 * u.time), TORN, 3.5).a - 0.5), 0.0);
      wanders = S.xq - was;
    }
  }
  let share = place.y * 2.0 * on;
  var P = surfWave(p.y * Kp.y * share, s - S.xp, place.x, bed);
  var Q = surfWave(q.y * Kq.y * share, s + S.xq, place.x, bed);
  // (over the last of the water, on the way up the sand, there is no wave: the wash has it)
  let wet = smoothstep(-0.5, 2.0, s + accra.surf.x / u.slope);
  S.hp = P.x * wet;
  S.hq = Q.x * wet;
  var tear = vec2f(0.5);
  var torn = vec2f(0.5);
  // (of waves about to break or broken alone: nothing asks it of the others)
  let soon = Q.z > -2.2 || Q.y > 0.01 || Q.w > 0.01;
  if (S.hq > 0.05 && soon) { tear = surfTear(q.z, w); if (Q.z > -2.2) { Q.z += surfRagged(tear, Q.z); } }
  if (S.hp > 0.05 && (P.z > -2.2 || P.y > 0.01 || P.w > 0.01)) { torn = surfTear(p.z, w); if (P.z > -2.2) { P.z += surfRagged(torn, P.z); } }
  P.w *= surfPlunges(s - S.xp, S.c, P.z);
  Q.w *= surfPlunges(s + S.xq, S.c, Q.z);
  S.st = Q.z;
  S.lip = Q.w;
  let fp = surfFall(S.hp);
  let fq = surfFall(S.hq);
  let Bp = surfBroken(P);
  let Bq = surfBroken(Q);
  // (over some seconds: at once, its back swelled up into a dome where the lip came down first, 23 Dec 2026)
  S.bp = Bp * select(smoothstep(0.3, 3.4, P.z), 1.0, P.z < -1.0);
  S.bq = surfHeap(Q, fq);
  S.kp = surfSharp(S.hp, S.d, S.c);
  S.kb = surfSharp(S.hq, S.d, S.c);
  S.kq = 1.15 / surfWide(S.kb, S.hq, Q);
  S.kf = 1.15 / surfWide(S.kp, S.hp, P);
  S.draw = 0.13 * surfRears(Q.z);
  S.on = on;
  // ---- its white water. Where it crashes none is seen till its lip lands: there, at its foot, the white is born, and climbs to the crest
  // within the second while it runs on with the foot (Kobina, 23 Dec 2026: "the point where the foam becomes full appears wrong"; it came
  // over the crest first and lay on the face like spilt paint). Where it spills it comes over the crest and down
  let hp = max(S.hp, 0.12);
  let hq = max(S.hq, 0.12);
  let wt = at + accra.origin.xy;
  // (towards the ends of a stretch, where the wave is too low to break, it runs out raggedly over some metres, as if the wave were lower here
  // and there: by the measure alone it ended in a straight cut across the wave, like a strip of paper, 23 Dec 2026)
  // (from a second before it breaks, as `white` below has it. Half a second sooner, all of its front was white for that long and then green again: a
  // sheet of paper that lay on the water and was gone, plain to see from the air, with a thin stroke at either end of the wave, 24 Dec 2026)
  var over = Bq;
  if (Q.z > -1.0 && S.hq > 0.05) { over = max(over, smoothstep(0.02, 0.2, S.lip + Bq) * step(Q.z, 1.5)); }
  var bits = 0.5;
  if (foamToo && max(Bq, Bp) > 0.02) {
    // (by the noise without threads in it: by the other the wave was a third lower along each thread, had not broken there, and the white had a
    // gap and a line drawn round every patch, like the heights on a map, 24 Dec 2026)
    bits = 0.65 * textureSampleLevel(matTex, plates, wt / 11.7, TORN, 3.0).a + 0.35 * textureSampleLevel(matTex, plates, wt.yx / 3.7, TORN, 3.0).a;
    // (lower in a third of the places alone: that frays its ends and leaves the middle white)
    bits = 0.8 * smoothstep(0.55, 1.0, bits);
    if (over > 0.0 && S.xq < 5.0 * hq) { over *= smoothstep(0.05, 0.6, surfBroken(surfWave(q.y * Kq.y * share * (1.0 - 0.34 * bits), s + S.xq, place.x, bed)) + smoothstep(0.1, 0.3, S.lip) * step(Q.z, 0.4)); }
  }
  var lobe = 0.5;
  if (soon) { lobe = surfLobe(q.z, tear, w); }
  S.toe = hq * surfToe(Q.z, fq, lobe);
  // (its white is born here a little before there, in tatters some feet long that run in with the wave. By the wave's own moment alone the white
  // had straight ends, across the whole of its front at once: from the air bits of paper laid on the water, 23 Dec 2026)
  var frayed = 0.0;
  if (foamToo && S.xq < 5.0 * hq && Q.z > -1.0 && Q.z < 2.5) {
    let l = vec2f(0.9659 * w.x - 0.2588 * w.y, S.xq) + vec2f(q.z * 61.0, q.z * 23.0);
    let wide = 0.0009 * distance(u.cameraPos.xz, xz) * PLATE;
    frayed = 0.55 * (textureSampleLevel(matTex, plates, l / 7.1, TORN, clamp(log2(wide / 7.1), 1.0, 9.0)).a - 0.5)
           + 0.40 * (textureSampleLevel(matTex, plates, l.yx / 2.3, TORN, clamp(log2(wide / 2.3), 1.0, 9.0)).a - 0.5);
  }
  var front = 0.0;
  if (over > 0.0 && S.xq < 1.3 * S.toe) {
    var white = 1.0;
    if (Q.z > -1.0) {
      let t = Q.z;
      let y = S.xq / hq + 0.34 * (tear.y - 0.5);
      let since = t - fq + frayed;
      // (the upper edge of the white, on its way from where the lip came down to past the crest)
      let up = surfLands(S.lip) * (1.0 - smoothstep(0.0, 0.55, since)) - 0.9 * smoothstep(0.3, 0.75, since);
      // (and its lower one, which runs down to its foot sooner than that: all of its lower half white at once, it began as a square)
      let down = mix(surfLands(S.lip) + 0.1, 1.25 * S.toe / hq, smoothstep(0.0, 0.35, since));
      let crash = smoothstep(-0.05, 0.05, since) * smoothstep(up - 0.35, up, y) * (1.0 - smoothstep(down, down + 0.3, y));
      // (no sooner than a lip would come down there: at a stretch's ends, where the wave is low, it spilled before its middle crashed, and that
      // was a stroke of white standing by itself in the green, 23 Dec 2026)
      let spill = smoothstep(-0.3, 0.0, since) * (1.0 - smoothstep(-0.2, 0.15, y - 1.1 * S.toe / hq * smoothstep(-0.35, 0.9, since)));
      white = mix(spill, crash, smoothstep(0.15, 0.4, S.lip));
    }
    front = over * white * (1.0 - smoothstep(0.82, 1.1, S.xq / S.toe + 0.16 * (tear.y - 0.5)));
  }
  // (and what trails behind the one gone by, long here and short there, and no farther than it has run since: it was a strip of one width
  // from end to end, seen from the air)
  // (it is spent by where the next one's front runs over it: the picture goes over from the one's place to the other's where the two are
  // alike, and did so along a ruled line in the white, seen from 25 m up, 23 Dec 2026)
  var back = 0.0;
  if (max(Bp, P.w) > 0.02 && S.xp < 8.5 * hp) {
    let t = P.z;
    // (from the moment the white has climbed to the crest, `up` above: begun a moment later it ended on the crest in a straight cut)
    let since = select(t - smoothstep(0.15, 0.4, P.w) * (fp + 0.36), 5.0, P.z < -1.0);
    var trail = 3.0;
    // (uneven from metre to metre, not in blocks: it was notched like a castle's wall, 23 Dec 2026)
    if (foamToo) { trail = mix(1.6, 8.0, 0.55 * textureSampleLevel(matTex, plates, wt / 14.3, TORN, 3.0).a + 0.45 * textureSampleLevel(matTex, plates, wt.yx / 5.9, TORN, 3.0).a); }
    trail = min(trail, (0.25 + 3.2 * max(since, 0.0)) * (0.35 + 1.3 * torn.y));
    // (of a low one by the shore longer, and unlike from pace to pace: a hand wide all along, it was that wave's ruled back, 24 Dec 2026)
    let low = (1.0 - smoothstep(0.25, 0.6, S.hp)) * (1.0 - smoothstep(6.0, 10.0, s + accra.surf.x / u.slope));
    var stays = 1.0;
    if (foamToo && low > 0.0) {
      let l = vec2f(0.9659 * w.x - 0.2588 * w.y, 1.1 * S.xp) + p.z * vec2f(43.0, 19.0);
      let n = 0.6 * textureSampleLevel(matTex, plates, l / 4.1, TORN, 2.0).a + 0.4 * textureSampleLevel(matTex, plates, l.yx / 1.4, TORN, 1.0).a;
      trail = mix(trail, clamp((0.5 + trail) * mix(0.0, 3.4, smoothstep(0.3, 0.75, n)), 0.5, mix(1.0, 8.5, smoothstep(0.25, 0.8, n))), low);
      // (where it would be shorter than that there is none: a least width all along was the ruled line again, and none at all a division by nothing)
      stays = mix(1.0, smoothstep(0.34, 0.46, n), low);
    }
    var ends = max(Bp, smoothstep(0.02, 0.2, P.w + Bp) * step(P.z, 1.5));
    if (foamToo) { ends *= smoothstep(0.05, 0.6, surfBroken(surfWave(p.y * Kp.y * share * (1.0 - 0.34 * bits), s - S.xp, place.x, bed))); }
    back = ends * stays * smoothstep(-0.04, 0.08, since)
         * (1.0 - smoothstep(0.3 * trail, trail, S.xp / hp)) * (1.0 - over * (1.0 - smoothstep(1.05, 2.0, S.xq / S.toe)));
  }
  // (whose foam lies here, before any of it is torn: torn, the two came out alike in places, and its grain was the one's or the other's by a rounding)
  let ahead = front > back;
  // (over the last metres before the sand: surfKeeps. Each by its own wave: by the whiter of the two it hung on a rounding where both are white)
  if (foamToo && s + accra.surf.x / u.slope < 9.0) {
    let along = 0.9659 * w.x - 0.2588 * w.y;
    if (front > 0.02 && S.hq < 0.36) { front *= surfKeeps(vec2f(along, S.xq), q.z, S.hq); }
    if (back > 0.02 && S.hp < 0.36) { back *= surfKeeps(vec2f(along, -S.xp), p.z, S.hp); }
  }
  S.roll = max(back, front) * on;
  // (its foam keeps the straight line's places: by the uneven one's it was drawn out sideways at every bend)
  S.crest = select(s - S.xp, s + S.xq - wanders, ahead);
  S.id = select(p.z, q.z, ahead);
  S.foam = select(0.0, S.roll, foamToo);
  // (no farther out than any wave has broken: swell.rs ages)
  // (none on the sheet on the sand: there the wash's own foam lies, and nothing asks for this)
  if (foamToo && FILM < 0.5 && s < accra.waves[5].w) {
    // what the waves gone by left where they were broken here: the last three
    // (its rim is drawn out and torn, as water thrown about spreads: by the waves' own table it had the smooth outline of a drop
    // of oil, plain to see from the air, 23 Dec 2026)
    let wide = textureSampleLevel(matTex, plates, wt / 31.0, TORN, 3.0);
    let bits = textureSampleLevel(matTex, plates, wt.yx / 7.3, TORN, 3.0).x;
    // (and where the surf begins wanders by tens of metres: its outer edge was a line ruled along the coast from high up)
    let broad = textureSampleLevel(matTex, plates, wt / 197.0 + 0.4, TORN, 3.0).a;
    let start = max(s + 16.0 * (wide.x - 0.5) + 5.0 * (bits - 0.5) + min(0.9 * max(s, 0.0), 70.0) * (broad - 0.45), -T_IN);
    var left = 0.0;
    for (var k = 1; k <= 3; k++) {
      let r = accra.waves[min(i + k, count - 1)];
      var K = Kp;
      if (k > 1) { K = surfPiece(r.z, w); }
      let h0 = r.y * K.y * share;
      let age = max(r.x - K.x - late, ap);
      if (h0 < 0.08 || age > 2.5 * period) { continue; }
      let B = surfWave(h0 * (0.75 + 0.5 * wide.a), start, place.x, bed);
      // (it is left behind a roller, not made by a crest that goes by: where the wave stands green now, what it left comes up a second or two after
      // it, here sooner than there. Begun at the crest itself, foam and cloudy water ended on it along a line ruled down the coast, seen from the
      // air, 24 Dec 2026)
      let come = select(1.0, max(smoothstep(0.1, 1.7, age + 1.1 * (bits - 0.5)), smoothstep(0.1, 0.5, back)), k == 1);
      let here = smoothstep(0.03, 0.95, B.y) * smoothstep(0.1, 0.35, h0) * come;
      // (never as thick as in the roller: it is torn open within a second or two, and the water shows through it)
      left = max(left, here * (0.42 * exp(-age / 2.8) + 0.44 * exp(-age / mix(3.0, 13.0, here))) * (1.0 - smoothstep(1.8 * period, 2.5 * period, age)));
      // (by how high the wave stood for its depth there, which goes over from place to place: by whether it broke, it had an edge)
      // (and gone in a few seconds: kept until the next wave it was a veil over all of the surf, and ended on that one's crest in a line,
      // 23 Dec 2026)
      if (k == 1) { S.airy = smoothstep(0.22, 0.75, B.x / max(S.d, 0.3)) * exp(-ap / 2.6) * smoothstep(0.1, 0.35, h0) * smoothstep(0.0, 1.2, S.xp) * come * (1.0 - 0.7 * S.rip) * smoothstep(0.0, 0.25, on); }
    }
    // (a rip carries it off out to sea: its lane lies dark and smooth between the white on either side)
    S.old = left * accra.waves[3].w * (1.0 - 0.8 * S.rip) * smoothstep(0.0, 0.25, on);
    S.foam = max(S.old, S.roll);
  }
  return S;
}

// the water's height before the crest of the one that comes, `x` m ahead of it (m): it falls away steeply under the crest and comes to the
// flat water in one long curve, a little under it where the wave has drawn the water off (Kobina, 23 Dec 2026: "there isn't a proper bend to
// hit the main water"); broken, it is a heap that stands on the water, round on top. The lip that hangs over it is the surf's own mesh's
fn surfFront(S: Surf, x: f32) -> f32 {
  let t = x * S.kq / 1.15;
  let a = 1.0 + t * t;
  let b = x / max(S.hq, 0.08);
  let y = 1.0 / (a * sqrt(a)) - S.draw * smoothstep(0.4, 1.95, b) * (1.0 - smoothstep(1.95, 6.5, b));
  return S.hq * mix(y, surfHeapUp(min(x / S.toe, 1.0)), S.bq);
}
// what is not that front: the back of the wave gone by, and the water taken from between the two
fn surfRest(S: Surf, dx: f32) -> f32 {
  let xp = abs(S.xp + dx);
  let back = mix(sech2(S.kp * xp), sech2(S.kp * 0.5 * xp), S.bp);
  let f = clamp((S.xp + dx) / max(S.xp + S.xq, 0.1), 0.0, 1.0);
  let len = max(S.xp + S.xq, 1.0);
  return S.hp * back - min(mix(S.hp, S.hq, f) * min(1.0 / (S.kp * len), 0.45), 0.3 * S.d);
}
// the surface `dx` m further out to sea than the place S was made for (m over the still sea)
fn surfEta(S: Surf, dx: f32) -> f32 { return surfRest(S, dx) + surfFront(S, abs(S.xq - dx)); }

// ---- the surf's own mesh (surfMesh.wgsl), which stands in for the grid's coarse cells from the wash to SHEET_OUT m off the
// shore round the camera (accra.film.xy; accra.place.w: how far round there, 0: it is not drawn)
const SHEET_OUT: f32 = 110.0;
// the rows of a wave's front: over the top of the lip to its tip, back under it, down the hollow to its foot (wasm/accra-sea sheet.rs)
const SHEET_TOP: f32 = 9.0;
const SHEET_UNDER: f32 = 6.0;
const SHEET_DOWN: f32 = 10.0;
const SHEET_FRONT: f32 = 25.0;

// how near the middle of it a place is: 0 at its rim, where its waves are no higher than the grid can hold
fn sheetInner(xz: vec2f, off: f32) -> f32 {
  let r = distance(xz, accra.film.xy);
  // (they rise as the camera comes near, rather than all at once)
  let grow = 1.0 - smoothstep(160.0, 196.0, distance(u.cameraPos, vec3f(accra.film.x, 0.0, accra.film.y)));
  if (accra.place.w < 0.5) { return 0.0; }
  return grow * (1.0 - smoothstep(accra.place.w - 45.0, accra.place.w - 12.0, r)) * (1.0 - smoothstep(SHEET_OUT - 30.0, SHEET_OUT - 4.0, off));
}
// how far the grid, with cells `cell` m wide, is let down under it (0 to 1)
fn sheetOver(xz: vec2f, off: f32, cell: f32) -> f32 {
  if (accra.place.w < 0.5) { return 0.0; }
  let a = 2.5 * cell + 0.5;
  let b = 1.2 * cell + 0.2;
  let r = distance(xz, accra.film.xy) - accra.place.w + 4.0;
  let o = off - SHEET_OUT + 2.0;
  return (1.0 - smoothstep(-a, -b, r)) * (1.0 - smoothstep(-a, -b, o));
}

// how much of the open sea's own short waves is left (the surf has worn them down)
fn surfChop(s: f32) -> f32 {
  return mix(1.0, mix(0.3, 1.0, smoothstep(20.0, 160.0, s)), accra.surf.y);
}

// the beach under the water at `dw` m from the mean waterline (+ on land), over mean tide, and how much of it there is
// (wave_common.wgsl accraSea; the foam's passes have FOAM_BEACH of host.ts in its place)
fn accraBeach(dw: f32, xz: vec2f) -> vec2f {
  if (SURF < 0.5) { return vec2f(dw * 0.035, (1.0 - smoothstep(20.0, 45.0, abs(dw))) * step(dw, 0.0)); }
  if (dw > -3.0) { return vec2f(dw * u.slope, 1.0 - smoothstep(20.0, 45.0, dw)); }
  if (dw < -58.0) { return vec2f(0.0); }
  let place = surfPlace(xz);
  return vec2f(accra.surf.x - surfWay(-dw, place.x, place.w).y, 1.0 - smoothstep(47.0, 58.0, -dw));
}
