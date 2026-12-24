// The rings the shore makes on the water round whoever wades in it (src/render/shore/ripples.ts makes the picture on this same
// device, a square round the camera; docs/research/sea-shore/CONTRACT.md, "What the shore gives the sea"). Read once a vertex of
// the near mesh and once a pixel inside that square; at RIPPLE 0 (no Quality.shoreWater) none of it is compiled in, and with no
// strength nothing is read.
override RIPPLE: f32 = 0.0;
struct RippleWin {
  // the square's corner in the world (x, z: the least of both), one over its side, how strong (0: there is none)
  at: vec4f,
  more: vec4f,
}
@group(0) @binding(22) var rippleTex: texture_2d<f32>;
@group(0) @binding(23) var rippleSamp: sampler;
@group(0) @binding(24) var<uniform> rippleWin: RippleWin;

// at a place in the local frame: the height (m), its slope along x and along z, foam (0 to 1); nothing outside the square, and
// its edge faded. `cell`: what the mesh or the pixel can hold (m)
fn rippleAt(xz: vec2f, cell: f32) -> vec4f {
  if (RIPPLE < 0.5 || rippleWin.at.w <= 0.0 || cell > 0.5) { return vec4f(0.0); }
  let uv = (xz - (rippleWin.at.xy - accra.origin.xy)) * rippleWin.at.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  if (e <= 0.0) { return vec4f(0.0); }
  return textureSampleLevel(rippleTex, rippleSamp, uv, 0.0) * (rippleWin.at.w * smoothstep(0.0, 0.06, e) * (1.0 - smoothstep(0.12, 0.5, cell)));
}
