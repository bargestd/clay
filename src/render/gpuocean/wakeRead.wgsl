// What the sea reads of the wakes (wake.wgsl draws them, wake.ts keeps them): the picture has four tiles, a boat's each. At WAKES 0
// (Quality.wakes) none of it is compiled in; with no boat near, one comparison a pixel and one a vertex.
// The picture stands where gpuocean's drawing of the sea's floor was bound (refrTex), which this look never reads: the fragment stage
// has its sixteen textures and no more.
override WAKES: f32 = 0.0;
@group(0) @binding(29) var wakeHighTex: texture_2d<f32>;

// at a place in the local frame: the slope along x and along z, how much foam, how much air is in the water. dx, dy: a pixel
fn wakeAt(p: vec2f, dx: vec2f, dy: vec2f) -> vec4f {
  var o = vec4f(0.0);
  if (WAKES < 0.5) { return o; }
  for (var i = 0; i < 4; i++) {
    let t = accra.wakes[i];
    if (t.w < 0.5) { break; }
    let q = (p - t.xy) * t.z;
    if (min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)) < 0.01) { continue; }
    o += textureSampleGrad(refrTex, plates, (q + vec2f(f32(i & 1), f32(i >> 1u))) * 0.5, dx * (t.z * 0.5), dy * (t.z * 0.5));
  }
  return o;
}
// how high they stand there (m), for a mesh whose cells are `cell` m wide
fn wakeHigh(p: vec2f, cell: f32) -> f32 {
  var o = 0.0;
  if (WAKES < 0.5 || cell > 2.4) { return o; }
  for (var i = 0; i < 4; i++) {
    let t = accra.wakes[i];
    if (t.w < 0.5) { break; }
    let q = (p - t.xy) * t.z;
    if (min(min(q.x, q.y), min(1.0 - q.x, 1.0 - q.y)) < 0.01) { continue; }
    o += textureSampleLevel(wakeHighTex, plates, (q + vec2f(f32(i & 1), f32(i >> 1u))) * 0.5, 0.0).r;
  }
  return o * (1.0 - smoothstep(1.0, 2.4, cell));
}
