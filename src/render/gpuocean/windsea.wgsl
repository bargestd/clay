// Accra Flight's wind sea (Quality.surf 2 and up): the short waves between gpuocean's own layers and the grain of the water, six
// metres long down to a hand's breadth. wasm/accra-sea windsea.rs makes their spectrum once; here it is set moving and summed by a
// fast Fourier transform each frame, three sheets of 256 x 256, a row and then a column of it at a time in one group's own memory.
//
// What comes out is not the sum itself but the water as one sees it from above. Water goes round in a wave, so a crest is drawn
// together and a trough is wide: `settle` asks at each place of the sheet which water has come to stand there and gives that
// water's slope. The surface's shader has only to look it up, and the crests are sharp at any size, down to those no mesh holds.
const N: u32 = 256u;
const TAU: f32 = 6.2831853;
// every wave goes round a whole number of times in this many seconds (windsea.ts PERIOD): the clock can start again there
const PERIOD: f32 = 240.0;

struct Sheet {
  // side (m), how steep its waves are (the root of its slopes' mean square), how far the water goes round against the height
  // (1: as in deep water), the time (s, 0 to PERIOD)
  a: vec4f,
  // x: which one it is
  b: vec4u,
}
@group(0) @binding(0) var<uniform> S: Sheet;
@group(0) @binding(1) var<storage, read> start: array<vec2f>;
// eight numbers a place, two vec4: the waves' as they are summed, and in the end height, the way across x and z, slope x; slope z, how
// the way across changes along x, along z, and across both
@group(0) @binding(2) var<storage, read_write> field: array<vec4f>;
@group(0) @binding(3) var out: texture_storage_2d_array<rgba16float, write>;

var<workgroup> line: array<vec4f, 512>;

fn turned(c: vec4f, w: vec2f) -> vec4f { return vec4f(c.x * w.x - c.y * w.y, c.x * w.y + c.y * w.x, c.z * w.x - c.w * w.y, c.z * w.y + c.w * w.x); }
// i with its four digits (to base 4) the other way round
fn mirrored(i: u32) -> u32 { return ((i & 3u) << 6u) | ((i & 12u) << 2u) | ((i >> 2u) & 12u) | (i >> 6u); }

// the sum along a line of 256, four at a time: 64 hands, four rounds
fn sum(j: u32) {
  var m = 1u;
  for (var round = 0; round < 4; round++) {
    workgroupBarrier();
    let k = j % m;
    let base = ((j / m) * 4u * m + k) * 2u;
    let angle = TAU * f32(k) / f32(4u * m);
    let w1 = vec2f(cos(angle), sin(angle));
    let w2 = vec2f(w1.x * w1.x - w1.y * w1.y, 2.0 * w1.x * w1.y);
    let w3 = vec2f(w2.x * w1.x - w2.y * w1.y, w2.x * w1.y + w2.y * w1.x);
    for (var h = 0u; h < 2u; h++) {
      let a = line[base + h];
      let b = turned(line[base + 2u * m + h], w1);
      let c = turned(line[base + 4u * m + h], w2);
      let d = turned(line[base + 6u * m + h], w3);
      let p = a + c;
      let q = a - c;
      let r = b + d;
      let t = b - d;
      let it = vec4f(-t.y, t.x, -t.w, t.z);
      line[base + h] = p + r;
      line[base + 2u * m + h] = q + it;
      line[base + 4u * m + h] = p - r;
      line[base + 6u * m + h] = q - it;
    }
    m *= 4u;
  }
  workgroupBarrier();
}

struct Eight { a: vec4f, b: vec4f }
// a wave as it is now, and with it all that is wanted of it, in pairs (two real sums go through one complex one)
fn waveAt(x: u32, y: u32) -> Eight {
  var o: Eight;
  if (x == N / 2u || y == N / 2u || (x | y) == 0u) { return o; }
  let kv = vec2f(f32(select(i32(x), i32(x) - i32(N), x > N / 2u)), f32(select(i32(y), i32(y) - i32(N), y > N / 2u))) * (TAU / S.a.x);
  let k = length(kv);
  let at = S.b.x * N * N;
  let p = start[at + y * N + x];
  let q = start[at + ((N - y) % N) * N + (N - x) % N];
  let turns = round(sqrt(9.81 * k + 7.4e-5 * k * k * k) * (PERIOD / TAU));
  let angle = TAU * fract(turns * (S.a.w / PERIOD));
  let c = cos(angle);
  let s = sin(angle);
  let h = S.a.y * vec2f(p.x * c + p.y * s + q.x * c + q.y * s, p.y * c - p.x * s + q.x * s - q.y * c);
  let ih = vec2f(-h.y, h.x);
  let n = kv / k;
  let dx = n.x * ih;
  let dz = n.y * ih;
  let sx = kv.x * ih;
  let sz = kv.y * ih;
  let xx = -kv.x * n.x * h;
  let zz = -kv.y * n.y * h;
  let xz = -kv.x * n.y * h;
  o.a = vec4f(h.x - dx.y, h.y + dx.x, dz.x - sx.y, dz.y + sx.x);
  o.b = vec4f(sz.x - xx.y, sz.y + xx.x, zz.x - xz.y, zz.y + xz.x);
  return o;
}

@compute @workgroup_size(64)
fn rows(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) j: u32) {
  for (var q = 0u; q < 4u; q++) {
    let x = j * 4u + q;
    let w = waveAt(x, g.x);
    let at = mirrored(x) * 2u;
    line[at] = w.a;
    line[at + 1u] = w.b;
  }
  sum(j);
  for (var q = 0u; q < 4u; q++) {
    let x = j * 4u + q;
    let at = (g.x * N + x) * 2u;
    field[at] = line[x * 2u];
    field[at + 1u] = line[x * 2u + 1u];
  }
}
@compute @workgroup_size(64)
fn columns(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) j: u32) {
  for (var q = 0u; q < 4u; q++) {
    let y = j * 4u + q;
    let from_ = (y * N + g.x) * 2u;
    let at = mirrored(y) * 2u;
    line[at] = field[from_];
    line[at + 1u] = field[from_ + 1u];
  }
  sum(j);
  for (var q = 0u; q < 4u; q++) {
    let y = j * 4u + q;
    let at = (y * N + g.x) * 2u;
    field[at] = line[y * 2u];
    field[at + 1u] = line[y * 2u + 1u];
  }
}

struct Four { i: vec4u, w: vec4f }
fn around(p: vec2f) -> Four {
  let f = floor(p);
  let t = p - f;
  let a = vec2u(vec2i(f)) & vec2u(N - 1u);
  let b = (a + 1u) & vec2u(N - 1u);
  return Four(vec4u(a.y * N + a.x, a.y * N + b.x, b.y * N + a.x, b.y * N + b.x) * 2u,
              vec4f((1.0 - t.x) * (1.0 - t.y), t.x * (1.0 - t.y), (1.0 - t.x) * t.y, t.x * t.y));
}
fn mixed(f: Four, k: u32) -> vec4f { return field[f.i.x + k] * f.w.x + field[f.i.y + k] * f.w.y + field[f.i.z + k] * f.w.z + field[f.i.w + k] * f.w.w; }

// the sheet as it lies: slope x, slope z, their square, its height (m; of the first sheet how much it draws the water together). Of the first once more, for the mesh and the foam: its
// height, and how much the water is drawn together (1: not; near 0 a crest about to break)
@compute @workgroup_size(8, 8)
fn settle(@builtin(global_invocation_id) g: vec3u) {
  let here = vec2f(g.xy);
  let reach = S.a.z * f32(N) / S.a.x;
  var p = here;
  for (var i = 0; i < 5; i++) { p = mix(p, here - reach * mixed(around(p), 0u).yz, 0.85); }
  let f = around(p);
  let A = mixed(f, 0u);
  let B = mixed(f, 1u);
  let xx = 1.0 + S.a.z * B.y;
  let zz = 1.0 + S.a.z * B.z;
  let xz = S.a.z * B.w;
  let j = xx * zz - xz * xz;
  var s = vec2f(zz * A.w - xz * B.x, xx * B.x - xz * A.w) / max(j, 0.25);
  // (no steeper than water stands)
  s /= sqrt(1.0 + 0.6 * dot(s, s));
  textureStore(out, g.xy, S.b.x, vec4f(s, dot(s, s), select(A.x, j, S.b.x == 0u)));
  if (S.b.x == 0u) { textureStore(out, g.xy, 3u, vec4f(A.x, j, 0.0, 0.0)); }
}
