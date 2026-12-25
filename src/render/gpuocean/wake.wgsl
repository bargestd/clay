// The wakes of the boats under way (Quality.wakes; wasm/accra-sea run.rs), drawn anew each frame into one picture that the sea reads
// (wakeRead.wgsl): a tile of the water 240 m a side for each boat, four tiles to the picture. Nothing is kept from frame to frame: all
// of a wake follows from the way she came by, eighty places of it, the newest close together. Two things are drawn, one over another:
//  - her waves. At every moment a boat sends waves off in all directions, each as fast as keeps its crest abreast of her (her speed
//    times the cosine of its angle off her heading), and what it carries goes half that fast. So a moment and an angle are a place on
//    the water now, and all of them together are a sheet, folded over along the outermost waves: Kelvin's wedge on a straight run,
//    and whatever becomes of it round a bend. How high they stand is how much of what was sent lies over how much of the water.
//    (G. B. Whitham, "Linear and Nonlinear Waves", 1974, 12.4 and 11.4.) Once from her bow, once more from her stern, upside down;
//  - what she stirs up: the hump at her bow, white water along her and behind her, the propeller's boil, the milky water it leaves and
//    the two lines of foam that lie longest, along its edges.
// Out: the slopes along x and z, foam, air in the water; and how high it stands (m).
struct Wake {
  // where she is on her tile (x, z, m from its corner), the way she heads
  at: vec4f,
  // how fast (m/s), half her length (m), how strong a wake, how long it is followed back (s)
  how: vec4f,
  // the places she came by, the newest first: x, z, and her velocity there
  way: array<vec4f, 80>,
}
@group(0) @binding(0) var<storage, read> wakes: array<Wake>;

const NODES: u32 = 80u;
// (run.rs aged)
fn aged(j: u32) -> f32 { return pow(f32(j) / f32(NODES - 1u), 1.5); }
const TILE: f32 = 240.0;
fn onTile(p: vec2f) -> vec4f { return vec4f(2.0 * p.x / TILE - 1.0, 1.0 - 2.0 * p.y / TILE, 0.5, 1.0); }

// how much of a big canoe she is: 0 a jet ski, 1 fourteen metres of canoe (run.rs CRAFTS)
fn size(half: f32) -> f32 { return clamp((half - 1.14) / 5.86, 0.0, 1.0); }

struct Laid {
  @location(0) a: vec4f,
  @location(1) high: f32,
}

// ---- her waves
// how many angles there are across the sheet (wake.ts), and the shortest wave that is drawn (m)
const ANGLES: u32 = 56u;
const SHORTEST: f32 = 1.15;
const G: f32 = 9.81;

struct Wave {
  @builtin(position) clip: vec4f,
  // how long ago it was sent (s), its angle off her heading then, how high it is (m; less than 0: from her stern), her speed then
  @location(0) w: vec4f,
  // the way it goes
  @location(1) dir: vec2f,
  // the angle off her heading her arms are made of (armAt)
  @location(2) arm: f32,
  // how far from where the sheet folds, 0 on it, as shares of a wave's breadth there
  @location(3) fold: f32,
}
// the waves that her two arms are: of no more than so many metres, for a hull that long sends little that is longer. Along the outermost line,
// 19 degrees off her way, a canoe's are fifteen metres long and a jet ski's fifty, a swell that nobody sees (24 Dec 2026: "no waves stand along them"); what is
// seen of either is a pair of short steep ones inside it, one behind the other like steps, that go on out until they come to the beach (M. Rabaud, F. Moisy, "Ship wakes: Kelvin or Mach angle?", 2013)
fn armAt(U: f32, half: f32) -> f32 { return max(0.6155, acos(clamp(sqrt(mix(8.0, 9.0, size(half)) * G / (6.2832 * U * U)), 0.05, 0.98))); }
fn armOf(angle: f32, at: f32) -> f32 { let q = (abs(angle) - at) / (0.245 * cos(at)); return exp(-q * q); }
// how hard her velocity turned about place j, `n` places either way (m/s2, to the right of `d`, the way she went there)
fn turning(who: u32, j: u32, n: u32, d: vec2f) -> f32 {
  let a = max(j, n) - n;
  let b = min(j + n, NODES - 1u);
  return dot((wakes[who].way[a].zw - wakes[who].way[b].zw) / (wakes[who].how.w * (aged(b) - aged(a))), vec2f(-d.y, d.x));
}
// where what was sent at place j, at that angle, is now
fn sent(who: u32, j: u32, angle: f32, off: f32) -> vec2f {
  let w = wakes[who].way[j];
  let U = max(length(w.zw), 0.5);
  let d = w.zw / U;
  let c = cos(angle);
  return w.xy + d * off + (d * c + vec2f(-d.y, d.x) * sin(angle)) * (0.5 * U * c * wakes[who].how.w * aged(j));
}
@vertex
fn vs_wave(@builtin(vertex_index) v: u32, @builtin(instance_index) which: u32) -> Wave {
  let who = which / 2u;
  let bow = (which & 1u) == 0u;
  let j = v / (ANGLES + 1u);
  let side = 2.0 * f32(v % (ANGLES + 1u)) / f32(ANGLES) - 1.0;
  let how = wakes[who].how;
  let vel = wakes[who].way[j].zw;
  let U = max(length(vel), 0.5);
  let d = vel / U;
  let t = how.w * aged(j);
  let angle = side * acos(clamp(sqrt(SHORTEST * G / (6.2832 * U * U)), 0.05, 0.98));
  let c = cos(angle);
  let dir = d * c + vec2f(-d.y, d.x) * sin(angle);
  let off = select(-0.92, 0.9, bow) * how.y;
  // how much of the water a moment of a degree lies over
  let a = max(j, 1u) - 1u;
  let b = min(j + 1u, NODES - 1u);
  let along = (sent(who, b, angle, off) - sent(who, a, angle, off)) / (how.w * (aged(b) - aged(a)));
  let across = (-sin(angle) * dir + c * vec2f(-dir.y, dir.x)) * (0.5 * U * t);
  let lies = along.x * across.y - along.y * across.x;
  let over = abs(lies);
  // (where the sheet folds they would stand up without end: there the waves are as wide as they are, and what lies in them is spread
  // over that: Airy's own share, the cube root)
  let soft = 0.175 * U * U * t * pow(max(0.5 * G * t / U, 1.0), -0.3333) + 4.0;
  let k = G / (U * U * c * c);
  // (a hull is no point: waves shorter than she is deep and wide are little of what she sends; and the short ones die on the way)
  let share = exp(-mix(0.05, 0.25, size(how.y)) * k * k / (1.0 + 0.4 * k * k)) / (c * c);
  // (a big canoe at eleven knots stands some forty centimetres of water up beside her)
  var high = mix(1.0, 2.6, size(how.y)) * how.z * smoothstep(0.5, 4.2, U) * sqrt(share / (over + soft)) * exp(-0.006 * k * t);
  high *= smoothstep(0.1, 0.7, t) * (1.0 - smoothstep(0.8, 1.0, t / how.w)) * (1.0 - smoothstep(0.84, 1.0, abs(side)));
  let arm = armAt(U, how.y);
  high *= 1.0 + mix(6.0, 2.5, size(how.y)) * armOf(angle, arm);
  // (round a bend tighter than the waves are long, what every moment of it sent runs in upon the bend's middle and stood up there in spikes a metre
  // high, 25 Dec 2026: such water is a heap of small chop. run.rs passing has the same)
  let tight = 9.0 * turning(who, j, 3u, d) / (U * U);
  high /= 1.0 + tight * tight;
  high = min(high, 0.28 / k);
  var out: Wave;
  out.clip = onTile(sent(who, j, angle, off));
  out.w = vec4f(t, angle, select(-0.7, 1.0, bow) * high, U);
  out.dir = dir;
  out.arm = arm;
  out.fold = lies / (soft * mix(0.3, 1.0, size(how.y)));
  return out;
}
@fragment
fn fs_wave(in: Wave) -> Laid {
  let c = cos(in.w.y);
  let k = G / (in.w.w * in.w.w * c * c);
  // (a quarter of a turn apart on the two sides of the fold)
  let at = 0.5 * G * in.w.x / (in.w.w * c) - 0.7854 * clamp(4.0 - 6.0 * c * c, -1.0, 1.0);
  // (the fold is the wake's outermost line, and both its sides came up to it at their full height: seen from above over pale sand it ended there like cut
  // glass, 25 Dec 2026. run.rs passing has the same)
  let a = in.w.z * smoothstep(0.0, 0.9, abs(in.fold));
  let e = a * k;
  let dir = in.dir / max(length(in.dir), 1e-4);
  // its white: near her on every crest that stands too steep; and all down the two arms, where the waves of a moment pile up along the outermost
  // line, each crest has its own feather of foam, that is torn and gone some eighty metres back
  let arm = armOf(in.w.y, in.arm);
  let near = 0.6 * smoothstep(0.12, 0.30, e * cos(at)) * exp(-max(in.w.x - 0.6, 0.0) / 1.8);
  let bows = step(0.0, a) * arm * smoothstep(0.02, 0.07, abs(e)) * smoothstep(0.1, 0.5, in.w.x) * mix(0.62, 1.0, smoothstep(2.0, 4.6, in.w.w));
  let white = max(near, 1.5 * bows * mix(0.62, 1.0, smoothstep(-0.2, 0.9, cos(at + 0.35))) * exp(-in.w.x / 6.0));
  let light = bows * smoothstep(-0.6, 0.9, cos(at)) * exp(-in.w.x / 12.0);
  var out: Laid;
  // (sharp at the crest and flat in the trough, as steep water stands)
  let up = cos(at);
  let lean = e * sin(at) + e * e * sin(2.0 * at);
  // (the sea's mesh has a place every four decimetres: a wave of three of them stands in it as a saw, and is only shaded)
  out.high = (a * up + 0.5 * a * e * cos(2.0 * at)) * smoothstep(1.5, 3.0, 6.2832 / k);
  // (its crest breaks where it stands too steep)
  // (near her: farther off they have sorted themselves out into long smooth ones)
  out.a = vec4f(lean * dir, white, 0.55 * light);
  return out;
}

// ---- what she stirs up: a strip along her, from before her bow to her stern, and then along the way her stern came
const ALONG: u32 = 20u;
const ACROSS: u32 = 26u;
const REACH: f32 = 13.0;
struct Wash {
  @builtin(position) clip: vec4f,
  // how far before her middle (m), how far to her right, how long ago her stern was there (s), how long ago her bow was
  @location(0) l: vec4f,
  // the way she headed there, how hard she was turning (m/s2, to the right), her speed there
  @location(1) h: vec4f,
  // how strong, and half her length (m)
  @location(2) strong: vec2f,
}
@vertex
fn vs_wash(@builtin(vertex_index) v: u32, @builtin(instance_index) who: u32) -> Wash {
  let row = v / (ACROSS + 1u);
  let s = 2.0 * f32(v % (ACROSS + 1u)) / f32(ACROSS) - 1.0;
  let at = wakes[who].at;
  let how = wakes[who].how;
  let big = size(how.y);
  var d = REACH * mix(0.6, 1.0, big) * s * mix(0.45, 1.0, abs(s));
  let now = max(how.x, 0.5);
  var out: Wash;
  var mid: vec2f;
  var e: vec2f;
  var j = 0u;
  if (row < ALONG) {
    let x = mix(how.y + mix(0.5, 1.6, big), -how.y, f32(row) / f32(ALONG));
    e = at.zw;
    mid = at.xy + e * x;
    out.l = vec4f(x, d, 0.0, max((how.y - x) / now, 0.0));
  } else {
    j = row - ALONG;
    let w = wakes[who].way[j];
    e = w.zw / max(length(w.zw), 0.01);
    mid = w.xy - e * how.y;
    let t = how.w * aged(j);
    out.l = vec4f(-how.y - now * t, d, t, t + 2.0 * how.y / now);
  }
  // (how hard she turned: how her velocity changed over a good part of a second)
  let turn = turning(who, j, 6u, e);
  // (on a bend's inner side no farther than its middle, or the strip lies over itself there)
  let v2 = dot(wakes[who].way[j].zw, wakes[who].way[j].zw);
  if (row >= ALONG && d * turn > 0.0) { d = sign(d) * min(abs(d), 0.85 * max(v2, 0.25) / abs(turn)); out.l.y = d; }
  out.clip = onTile(mid + vec2f(-e.y, e.x) * d);
  out.h = vec4f(e, turn, max(length(wakes[who].way[j].zw), 0.01));
  out.strong = vec2f(how.z * (1.0 - smoothstep(0.72, 1.0, aged(j))), how.y);
  return out;
}
// a heap of water s wide and long about (x0, 0): how high, and its slope along and across
fn heap(p: vec2f, x0: f32, s: vec2f, high: f32) -> vec3f {
  let q = vec2f(p.x - x0, p.y) / s;
  let g = high * exp(-dot(q, q));
  return vec3f(g, -2.0 * g * q / s);
}
@fragment
fn fs_wash(in: Wash) -> Laid {
  let x = in.l.x;
  let d = in.l.y;
  let old = in.l.z;
  let U = in.h.w;
  let go = smoothstep(1.2, 4.6, U) * in.strong.x;
  let half = in.strong.y;
  let big = size(half);
  // (a jet ski: how far up on the water she is, and how wide and long all she makes is against a canoe's)
  let on = (1.0 - big) * smoothstep(4.0, 8.5, U);
  let z = mix(0.34, 1.0, big);
  // ---- the heaps she makes round herself: up at her bow and thrown aside there, down along her, a hole at her stern and the hump of
  // the propeller's water behind it
  let p = vec2f(x, d);
  // (up on the water she leaves a trough as wide as her hull behind her, and the jet's water stands up in it further back)
  let up = z * (1.0 - 0.75 * on);
  let back = mix(1.0, 2.2, on);
  var h = heap(p, half - 0.2 * z, vec2f(1.5, 1.5) * z, 0.26 * up);
  h += heap(p, half - 2.6 * z, vec2f(2.3, 2.6) * z, 0.10 * up);
  h += heap(p, -0.14 * half, vec2f(4.4, 2.3) * z, -0.13 * up);
  h += heap(p, -half - 0.4 * z * back, vec2f(1.2 * back, 1.1) * z, -0.15 * z * mix(1.0, 1.5, on));
  // (a canoe's motor hangs over her right quarter: craft.rs MOTOR. What it throws back runs in behind her)
  let aside = 0.85 * big * exp(-old / 1.4);
  h += heap(p - vec2f(0.0, aside), -half - 3.1 * z * back, vec2f(1.7 * back, 1.35) * z, 0.20 * z);
  h += heap(p, -half - 6.8 * z * back, vec2f(2.0 * back, 1.6) * z, -0.06 * z);
  // ---- the water thrown off her bow: two arms that open at some twenty degrees, each a small wave of its own that stands up at her stem,
  // breaks for a few metres and runs on out as a smooth ridge, lower and wider the farther it is, with a hollow behind it
  // (up on the water a jet ski throws it from under her middle, flat out to the sides)
  let far = abs(d);
  let w0 = far - mix(0.2, 0.35, big);
  let opens = U * mix(0.40, 0.30, on);
  let since = in.l.w - 1.1 * half * on / max(U, 0.5) - w0 / max(opens, 0.3);
  let runs = mix(0.5, 1.0, big);
  // (how wide it is, in time: half a metre across its crest at the stem, a stride ten metres off. The mesh holds nothing narrower)
  let s = mix(0.17, 0.25, big) * (1.0 + 0.10 * far / runs);
  let q = (since - 1.3 * s) / s;
  let r = (since - 4.3 * s) / (1.7 * s);
  let comes = smoothstep(0.0, mix(0.1, 0.5, big), in.l.w);
  let tall = mix(0.13, 0.33, big) * comes * exp(-far / (6.5 * runs)) * (1.0 - smoothstep(8.0 * runs, 12.5 * runs, far));
  let crest = exp(-q * q);
  let hole = 0.42 * exp(-r * r);
  // (its slope along her and across: how `since` runs)
  let dq = tall * (-2.0 * q / s * crest + 2.0 * r / (1.7 * s) * hole);
  h += vec3f(tall * (crest - hole), dq * (-1.0 / max(U, 0.5)), dq * (-sign(d) / max(opens, 0.3)));
  // its white: on the crest while it breaks, and what that leaves behind it, soon torn
  let breaks = comes * (1.0 - smoothstep(0.7 * runs, 4.6 * runs, far));
  let bow = breaks * max(0.86 * exp(-q * q * 0.7), 0.42 * smoothstep(0.0, s, since) * exp(-max(since, 0.0) / mix(0.5, 1.1, big)));
  // ---- the propeller's: white and boiling right behind her, a length or so of it; then two torn lines with a net of foam between them and
  // the milky water it was beaten into, wider and thinner the older it is. In a bend the outer line has the most of it
  let e = d - aside;
  // (up over a metre and more: from one step to the next it began on a ruled line across her stern)
  let behind = smoothstep(-half + mix(0.3, 1.7, big), -half - mix(1.1, -0.3, big), x);
  let wide = mix(0.26, 0.40, big) + mix(0.36, 0.60, big) * sqrt(max(old, 0.0));
  let u = abs(e) / wide;
  let outer = 1.0 + clamp(-0.55 * in.h.z * sign(e), -0.5, 1.0);
  // (the most of it along its edges, where it is thrown out and falls over)
  let fresh = mix(0.80, 1.08, smoothstep(0.2, 0.8, u)) * exp(-old / mix(0.85, 1.0, big)) * (1.0 - smoothstep(0.6, 1.2, u));
  let v = (u - 0.92) / 0.38;
  let lines = 0.62 * exp(-v * v) * exp(-old / 7.0) * outer;
  let net = 0.34 * (1.0 - smoothstep(0.5, 1.15, u)) * exp(-old / 4.0);
  let wash = behind * max(fresh, lines + net);
  // (and along her side, where the water she parts slaps back against her: thin, from her shoulder aft)
  let beside = (1.0 - on) * exp(-pow((far - 0.95 * big - 0.15) / 0.5, 2.0)) * smoothstep(half, half - 2.5 * z, x) * smoothstep(-half - 0.5, -half + 1.5 * z, x);
  let milk = behind * (1.0 - smoothstep(0.35, 1.5, u)) * (0.75 * exp(-old / 2.4) + 0.3 * exp(-old / 9.0));
  var out: Laid;
  out.high = h.x * go;
  out.a = vec4f((in.h.xy * h.y + vec2f(-in.h.y, in.h.x) * h.z) * go, max(max(bow, wash), 0.34 * beside) * go, (milk + 0.3 * bow + 0.35 * beside) * go);
  return out;
}
