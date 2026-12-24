// The sky's state (vendor/shaders/atmosphere.wgsl skyState: the air's coefficients, the sun's way through it, the moon) is the same for every
// pixel of a frame, and every pixel worked it out for itself: an acos, a tan, powers and a dome of sky (24 Dec 2026). One compute step a frame
// (skyOnce.ts) does it once, with the same function on the same numbers, and the pixels read what it left.
@group(0) @binding(33) var<uniform> skyNow: SkyState;
@group(0) @binding(34) var<storage, read_write> skyOut: SkyState;
@compute @workgroup_size(1) fn cs_sky() {
  skyOut = skyState(u.sunDir, u.moonDir, u.skyTurbidity, u.skyRayleigh, u.skyIntensity);
}
