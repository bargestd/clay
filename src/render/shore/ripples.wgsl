// The rings round whoever wades (docs/research/sea-shore/03-interaction.md 4.4), on the sea's own device: a square of water round
// the camera moved by the plain wave equation, slower where it is shallow, still where it is dry. src/render/shore/ripples.ts
// drives it; gpuocean reads the picture `show` writes (src/render/gpuocean/ripple.wgsl).
struct Sim {
  shift: vec2i,       // how far the square has moved since the last step, in cells
  n: i32,             // cells a side
  dt: f32,
  cell: f32,          // m
  deepCell: f32,      // m between two of the depths
  deepAt: vec2f,      // the square's corner in the depths' own cells
}
struct Blob { at: vec2f, r: f32, high: f32, foam: f32, tile: vec2u }      // middle and radius in cells, height in m; the 16 x 16 cells this one writes
const DEEP: i32 = 33;
@group(0) @binding(0) var<uniform> sim: Sim;
@group(0) @binding(1) var<storage, read> was: array<vec2u>;
@group(0) @binding(2) var<storage, read_write> now: array<vec2u>;
@group(0) @binding(3) var<storage, read> deep: array<f32>;
@group(0) @binding(4) var<storage, read> blobs: array<Blob>;
@group(0) @binding(5) var shown: texture_storage_2d<rgba16float, write>;

// a cell: height (m), its speed, foam, how deep the water is
fn tight(v: vec4f) -> vec2u { return vec2u(pack2x16float(v.xy), pack2x16float(v.zw)); }
fn loose(v: vec2u) -> vec4f { return vec4f(unpack2x16float(v.x), unpack2x16float(v.y)); }
// (still, and dry, outside the square)
fn before(p: vec2i) -> vec4f {
  if (any(p < vec2i(0)) || any(p >= vec2i(sim.n))) { return vec4f(0.0); }
  return loose(was[p.y * sim.n + p.x]);
}
fn after(p: vec2i) -> vec4f { let q = clamp(p, vec2i(0), vec2i(sim.n - 1)); return loose(now[q.y * sim.n + q.x]); }
fn depthAt(p: vec2i) -> f32 {
  let q = clamp(sim.deepAt + (vec2f(p) + 0.5) * sim.cell / sim.deepCell, vec2f(0.0), vec2f(f32(DEEP) - 1.001));
  let i = vec2i(q); let f = fract(q); let k = i.y * DEEP + i.x;
  return mix(mix(deep[k], deep[k + 1], f.x), mix(deep[k + DEEP], deep[k + DEEP + 1], f.x), f.y);
}
fn fast(h: f32) -> f32 { return select(0.0, 9.81 * min(h, 0.25), h > 0.004); }

@compute @workgroup_size(8, 8)
fn run(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(sim.n))) { return; }
  let h = depthAt(p); let c = fast(h); let at = p + sim.shift;
  var s = before(at);
  if (c <= 0.0) { now[p.y * sim.n + p.x] = vec2u(0u); return; }
  var pull = 0.0;
  for (var k = 0; k < 4; k++) {
    let o = vec2i(select(0, 1 - 2 * (k & 1), k < 2), select(1 - 2 * (k & 1), 0, k < 2));
    // (a dry neighbour is a wall: nothing runs to it)
    let b = before(at + o); let cn = fast(b.w);
    pull += select(0.0, 0.5 * (c + cn) * (b.x - s.x), cn > 0.0);
  }
  let tau = mix(0.25, 1.5, smoothstep(0.03, 0.15, h));
  s.y = (s.y + sim.dt * pull / (sim.cell * sim.cell)) * exp(-sim.dt / tau);
  s.x = clamp(s.x + sim.dt * s.y, -0.5 * h, 0.25);
  s.z = min(1.0, s.z * exp(-sim.dt / mix(2.5, 1.2, smoothstep(0.03, 0.15, h))) + smoothstep(0.8, 2.0, abs(s.y)) * sim.dt * 6.0);
  // (nothing comes back from the square's edge)
  let e = min(min(p.x, p.y), min(sim.n - 1 - p.x, sim.n - 1 - p.y));
  let soak = mix(0.82, 1.0, smoothstep(0.0, 8.0, f32(e)));
  now[p.y * sim.n + p.x] = tight(vec4f(s.xy * soak, s.z, h));
}

// something goes in: a hollow with a rim round it that adds no water, and the foam it makes
@compute @workgroup_size(16, 16)
fn lay(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_id) l: vec3u) {
  let b = blobs[w.x]; let p = vec2i(b.tile + l.xy);
  if (any(p >= vec2i(sim.n))) { return; }
  var s = after(p); let h = s.w;
  if (fast(h) <= 0.0) { return; }
  let d = (vec2f(p) + 0.5 - b.at) / b.r; let q = dot(d, d);
  if (q > 9.0) { return; }
  s.x = clamp(s.x - b.high * (1.0 - q) * exp(-q), -0.5 * h, 0.25);
  s.z = min(1.0, s.z + b.foam * exp(-q * 0.6));
  now[p.y * sim.n + p.x] = tight(s);
}

@compute @workgroup_size(8, 8)
fn show(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(sim.n))) { return; }
  let s = after(p); let k = 0.5 / sim.cell;
  textureStore(shown, p, vec4f(s.x, (after(p + vec2i(1, 0)).x - after(p - vec2i(1, 0)).x) * k, (after(p + vec2i(0, 1)).x - after(p - vec2i(0, 1)).x) * k, s.z));
}
