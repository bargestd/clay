// The wind sea's sheets half as large (windsea.wgsl), a level at a time, all their layers at once; and the foam's (foamSkin.ts, in its own
// format).
@group(0) @binding(0) var above: texture_2d_array<f32>;
@group(0) @binding(1) var below: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8)
fn halve(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= textureDimensions(below))) { return; }
  let p = vec2i(g.xy) * 2;
  let l = i32(g.z);
  textureStore(below, g.xy, l, 0.25 * (textureLoad(above, p, l, 0) + textureLoad(above, p + vec2i(1, 0), l, 0) + textureLoad(above, p + vec2i(0, 1), l, 0) + textureLoad(above, p + vec2i(1, 1), l, 0)));
}
