// Kobina's photographs of foam (public/water/foam_*.jpg: a thin net, sheets with holes in them, a thick raft) made ready once at load for
// the surf's foam (froth.wgsl photoAt; Quality.surf): beside each place's brightness its slope, and the share of the picture that is
// darker than it, so that foam said to cover a third of the water covers a third of it, whichever picture it is drawn from.
@group(0) @binding(0) var photo: texture_2d_array<f32>;
@group(0) @binding(1) var skin: texture_storage_2d_array<rgba8unorm, write>;

// the brightness under which a sixteenth, two sixteenths and so on of each picture lie
const SPREAD = array<f32, 51>(
  0.0, 0.247, 0.306, 0.349, 0.384, 0.42, 0.455, 0.486, 0.522, 0.557, 0.596, 0.639, 0.686, 0.737, 0.788, 0.843, 1.0,
  0.141, 0.337, 0.38, 0.451, 0.553, 0.62, 0.651, 0.675, 0.69, 0.706, 0.718, 0.729, 0.745, 0.761, 0.776, 0.804, 0.973,
  0.235, 0.467, 0.541, 0.588, 0.616, 0.635, 0.651, 0.663, 0.675, 0.686, 0.698, 0.71, 0.722, 0.733, 0.753, 0.776, 0.941);
fn share(v: f32, layer: u32) -> f32 {
  var i = 0u;
  for (; i < 15u; i++) { if (v < SPREAD[layer * 17u + i + 1u]) { break; } }
  let a = SPREAD[layer * 17u + i];
  let b = SPREAD[layer * 17u + i + 1u];
  return (f32(i) + clamp((v - a) / (b - a), 0.0, 1.0)) / 16.0;
}

// (two of the three came with a small white star near a corner, the mark of the program they were made with: it is not foam, and it came
// back with every tile. What lies a little above it is laid over it)
fn at(q: vec2i, layer: i32) -> f32 {
  let n = i32(textureDimensions(photo).x);
  let p = (q + n) & vec2i(n - 1);
  let v = textureLoad(photo, p, layer, 0).r;
  let d = abs(vec2f(p) * (1024.0 / f32(n)) - 968.0);
  let k = 1.0 - smoothstep(26.0, 32.0, d.x + d.y);
  if (layer == 0 || k <= 0.0) { return v; }
  return mix(v, textureLoad(photo, p - vec2i(0, i32(0.09 * f32(n))), layer, 0).r, k);
}

@compute @workgroup_size(8, 8)
fn make(@builtin(global_invocation_id) g: vec3u) {
  var v: array<f32, 9>;
  for (var i = 0; i < 9; i++) { v[i] = at(vec2i(g.xy) + vec2i(i % 3 - 1, i / 3 - 1), i32(g.z)); }
  let x = (v[2] + 2.0 * v[5] + v[8] - v[0] - 2.0 * v[3] - v[6]) / 8.0;
  let y = (v[6] + 2.0 * v[7] + v[8] - v[0] - 2.0 * v[1] - v[2]) / 8.0;
  textureStore(skin, g.xy, i32(g.z), vec4f(v[4], clamp(vec2f(x, y) * 2.0 + 0.502, vec2f(0.0), vec2f(1.0)), share(v[4], g.z)));
}
