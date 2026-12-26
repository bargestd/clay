@group(0) @binding(3) var capTex: texture_2d<f32>;
@group(0) @binding(4) var foamTex: texture_2d<f32>;
@group(0) @binding(5) var foamPatTex: texture_2d<f32>;
// Photographic foam plates, ordered along the coverage ramp:
// 0 sparse lace, 1 mid sheets with flow streaks, 2 dense bubble raft
@group(0) @binding(6) var foamPlates: texture_2d_array<f32>;
// Coast table: per column (P.x, P.z, N.x, N.z), written by chain.js
@group(0) @binding(8) var coastTex: texture_2d<f32>;
// Linear radiance of the submerged scene, rendered in its own pass. rgb is the
// lit floor, a is a submerged mask used to reject taps that land above water.
// 9 and 10 belong to the coastline SDF and the mainland table
@group(0) @binding(11) var refrTex: texture_2d<f32>;
@group(0) @binding(12) var refrSamp: sampler;
@group(1) @binding(0) var filmFoamTex: texture_2d<f32>;

// ACCRA: the sea's look (Quality.surf in src/core/quality.ts): 0 is gpuocean's with the game's seams, as it was; 1 to 3 the
// one of 23 Dec 2026, everything marked SURF below. Set when the pipelines are made, so at 0 none of it is compiled in.
override SURF: f32 = 0.0;
// ACCRA (SURF): which of the surface's meshes a pipeline draws, so that what the others have is not compiled in: 0 the open sea's grid, 1 the wash's
// ribbon, 2 the surf's own mesh, 3 the torn edge of its lips; -1 any of them. And whether what is past a mesh's end is thrown away here (1) or cut
// off by the card before it is drawn (../surfMesh.wgsl clipAway): one `discard` in a shader, and the card must work out every pixel that
// something nearer hides (24 Dec 2026: 2.3 ms of the sea from the beach, 4.8 from 30 m up)
override MESH: f32 = -1.0;
override CUT: f32 = 1.0;
// ACCRA (SURF): what part of the wash's ribbon is drawn (lod.rs CUTS): 0 any of it, 1 the sheet on the sand alone, past where it goes over into the sea, 2 that where
// no wave stands on it. Each leaves out what comes to nothing there, no more
override FILM: f32 = 0.0;
// ACCRA (SURF): over 0, what is far off drawn more plainly (Quality.seaPlain, 24 Dec 2026): no picture of the foam where a pixel is wider than its holes, the
// wind's shortest waves left to the roughness sooner. (The noises on the sand stay two each: with one the wash's foam lay in bent straight lines, for 0 to 0.3 ms)
override PLAIN: f32 = 0.0;

struct VSOut {
  @builtin(position) clip: vec4f,
  // undisplaced rest world position: anchors wave sampling and world foam
  @location(0) gridXZ: vec2f,
  @location(1) world: vec3f,
  // fragments with cut > 0 are discarded: the grid mesh ends just past the
  // junction, hidden under the shore ribbon's overlap
  @location(2) cut: f32,
  // film material coordinate (band b, column); the grid parks it far seaward
  @location(3) st: vec2f,
  // wave-sampling coordinate for fragment normals: on the ribbons it blends
  // to the REST-compressed position so that at rest it coincides with the
  // world position — the scroll waves' normal Jacobians then stay continuous
  // across the junction instead of kinking into ripple-strength stripes
  @location(4) waveXZ: vec2f,
  // film stretch: rendered world meters per band meter (rest ~0.07)
  @location(5) stretch: f32,
  // ACCRA: height of the water's surface above sea level here (wave_common.wgsl accraLevel): 0 for the sea. Everything
  // in these shaders takes the surface to be at y = 0, as gpuocean had it; the level is only added where a position
  // leaves for the screen, and taken off the camera where a fragment looks back at it.
  @location(6) lvl: f32,
  // ACCRA: how sheltered the water is here (wave_common.wgsl accraCalm): 0 on the open sea
  @location(7) calm: f32,
  // ACCRA (SURF): on the ribbon, the way up the beach (the coast's landward normal), z how far up it the film's junction
  // stands (m), w how far up its second node does; 0 on the grid. On the surf's own mesh: which wave, how far its lip has come (0 it
  // starts, 1 it lands), how high it stands, and how far off the shore its crest is (more than 0 on it alone)
  @location(8) shoreN: vec4f,
  // ACCRA (SURF): the way out to sea here (surf.wgsl): 0 where there is no surf
  @location(9) seaward: vec2f,
  // ACCRA (SURF): x: how much farther out the water here comes from than where it lies (m: up a wave's face), w: how high the surf alone stands
  // here (m); on the ribbon, y: how much of the wash's foam there still is, z: the way along the shore (m); on the surf's own mesh, y: how
  // much of a curl it is, z: how far before its crest the lip comes down (its heights)
  @location(10) fold: vec4f,
  // ACCRA (SURF): on the ribbon, how far up the beach the water here has run since each of its two sheets of foam was laid (m)
  @location(11) rode: vec2f,
  // ACCRA (SURF): on the surf's own mesh: how far before its wave's crest (m), how far along its front (0 at the crest to 1 at the foot;
  // less behind, more before), which way that faces: up the beach, and up
  @location(12) sect: vec4f,
  // ACCRA (HULLS): which boats have to do with this piece of the water (../hull.wgsl hullSide), a bit each: all, where it is not drawn in pieces
  @location(13) @interpolate(flat, either) boats: u32,
}

// ACCRA (SURF): white water under the night sky has that sky's colour, and is the lightest thing on the sea (it was darker than what
// the water beside it mirrored)
fn nightWhite(s: SkyState) -> vec3f { return mix(vec3f(1.0), vec3f(0.65, 1.05, 1.8), s.nightMix); }

// ACCRA (SURF): the way out to sea at a place, the shore's field uphill
fn surfSeaward(xz: vec2f) -> vec2f {
  let e = 7.8;
  let g = vec2f(surfOff(xz + vec2f(e, 0.0)) - surfOff(xz - vec2f(e, 0.0)), surfOff(xz + vec2f(0.0, e)) - surfOff(xz - vec2f(0.0, e)));
  let l = length(g);
  return select(vec2f(0.0), g / max(l, 1e-4), l > 1e-3 && l < 200.0);
}
// ACCRA (SURF): how much of the surf's height a mesh with cells this wide can carry
fn surfAtt(S: Surf, cell: f32) -> f32 {
  return 1.0 - smoothstep(1.1, 2.4, cell * max(S.kq, S.kp));
}
// and what the surf's own mesh and the ribbon beside it show of it
fn surfHeld(S: Surf, cell: f32, xz: vec2f, off: f32) -> f32 {
  return mix(surfAtt(S, cell), 1.0, sheetInner(xz, off));
}

fn coastAt(col: f32) -> vec4f {
  let c = wrapCol(col);
  var j0 = i32(floor(c));
  var j1 = j0 + 1;
  if (j0 >= MAIN_COLS) {
    if (j1 >= SIM_COLS) { j1 = MAIN_COLS; }
  } else {
    j1 = min(j1, MAIN_COLS - 1);
  }
  let a = c - floor(c);
  return mix(textureLoad(coastTex, vec2i(j0, 0), 0), textureLoad(coastTex, vec2i(j1, 0), 0), a);
}

fn filmFoamAt(b: f32, col: f32) -> vec4f {
  let fx = clamp((b + SIM_BAND) / (SIM_BAND + SIM_SPAN) * 127.0, 0.0, 127.0);
  let c = wrapCol(col);
  var j0 = i32(floor(c));
  var j1 = j0 + 1;
  if (j0 >= MAIN_COLS) {
    if (j1 >= SIM_COLS) { j1 = MAIN_COLS; }
  } else {
    j1 = min(j1, MAIN_COLS - 1);
  }
  let i0 = i32(floor(fx));
  let i1 = min(i0 + 1, 127);
  let a = fx - floor(fx);
  let fb = c - floor(c);
  return mix(
    mix(textureLoad(filmFoamTex, vec2i(i0, j0), 0), textureLoad(filmFoamTex, vec2i(i1, j0), 0), a),
    mix(textureLoad(filmFoamTex, vec2i(i0, j1), 0), textureLoad(filmFoamTex, vec2i(i1, j1), 0), a), fb);
}

// Caustic web on the sand: bright filaments along the zero-crossing lines of
// two drifting noise fields. Shared by the surface (sampled at the refracted
// bottom point, so the pattern swims with the surface) and by the sea floor
// seen directly from underwater, so both show the same web.
fn causticWeb(xz: vec2f) -> f32 {
  // ACCRA: textureSampleLevel where gpuocean had textureSample. The wave fields have a single mip level, so it is the
  // same lookup, and without implicit derivatives the callers may skip it where it cannot show.
  // ACCRA (SURF): (its second layer turned by a radian: laid the same way, the two came round again every twenty-odd metres. ../../surfGlsl.ts
  // SEA_LIGHT lays the same net on the host's ground and all that stands in the water)
  let turned = select(xz, vec2f(0.5403 * xz.x - 0.8415 * xz.y, 0.8415 * xz.x + 0.5403 * xz.y), SURF > 0.5);
  let cs = textureSampleLevel(capTex, samp, xz / (13.0 * u.causticScale) + vec2f(0.023, 0.011) * u.time, 0.0).x
         + textureSampleLevel(capTex, samp, turned / (8.7 * u.causticScale) + vec2f(-0.017, 0.019) * u.time, 0.0).x;
  // (ACCRA: multiplied out, as the powers below)
  let e = max(0.0, 1.0 - 0.6 * abs(cs));
  return e * e * e * e;
}
// ACCRA (SURF): the net on this floor as it is seen from over the water, against even light: the one the host's pass lays on the shallows
// (../../surfGlsl.ts lightIn, its lines for `air`: keep the two alike), broad soft dapples that go with the depth. With the web above,
// thin and even from here to the horizon, the open water looked like cracked glass, 24 Dec 2026
fn netSeen(xz: vec2f, D: f32, sun: f32) -> f32 {
  let s = 2.0 * u.causticScale;      // (twice as wide as in the shallows: the deeper the bed, the larger its net)
  let f = vec2f(textureSampleLevel(capTex, samp, xz / (13.0 * s) + vec2f(0.023, 0.011) * u.time, 0.0).x,
                textureSampleLevel(capTex, samp, vec2f(0.5403 * xz.x - 0.8415 * xz.y, 0.8415 * xz.x + 0.5403 * xz.y) / (8.7 * s) + vec2f(-0.017, 0.019) * u.time, 0.0).x);
  let slow = clamp(textureSampleLevel(capTex, samp, xz * 0.17 / (13.0 * s) + vec2f(0.004, -0.003) * u.time, 0.0).x, -1.5, 1.5);
  let k = 0.7 * 0.2 * (1.0 + 0.3 * slow) * exp(-max(D - 3.5, 0.0) / 10.0);
  let w1 = max(1.0 - k * abs(f.x + f.y), 0.0);
  let w = w1 * w1 * w1 * w1;
  let v1 = max(1.0 - 1.15 * k * abs(f.x - f.y), 0.0);
  let v = v1 * v1 * v1 * v1;
  let net = 3.4 * (1.0 - exp(-0.34 * 0.9 * (0.62 * w + 0.38 * v + 0.9 * w * v) * (1.0 + 4.5 * k + 6.0 * k * k)));
  return 1.0 + 0.68 * sun * 0.95 * mix(0.35, 1.25, smoothstep(-1.0, 1.0, slow)) * exp(-0.45 * max(D - 1.3, 0.0)) * (net - 1.0);
}


// ===========================================================================
// SUN VISIBILITY — analytic, no shadow map, no depth bias
// ===========================================================================
//
// One occluder set, one test, evaluated identically by every consumer: the sea
// floor drawn directly (fs_land), the sea floor drawn into the refraction
// target (fs_land_refract), the floor the surface shader falls back to
// (sandA in fs), the bodies themselves (fs_body / fs_body_refract), the dry
// beach, and the mid-water in-scatter. There is no shadow map, so there is
// nothing to keep in sync between passes and NO BIAS TO TUNE: self-shadowing is
// removed by instance index, exactly, rather than pushed away by an epsilon.

// Solar angular radius (0.2665 deg) as a slope: penumbra half-width grows by
// this per metre of occluder-to-receiver distance. In air this is the only
// penumbra source — 2.6 cm at 6 m, i.e. essentially a hard edge.
const SUN_TAN_RADIUS: f32 = 0.00465;
// Multiple scattering in the column smears the beam far more than the disc
// does: a boulder 2 m off the sand throws an edge tens of centimetres wide, not
// 1 cm. Also a slope (extra penumbra per metre of in-water shadow ray).
const SUN_SPREAD_WATER: f32 = 0.09;
// The bed's unoccludable share: skylight and multiply-scattered light, which no
// boulder can block. A shadow that reaches black is this constant set to 0.
const BED_SHADOW_FLOOR: f32 = 0.34;
// Sentinel for "exclude no body" (u32 max)
const NO_SKIP: u32 = 0xffffffffu;

// Sun direction INSIDE the water, refracted across the mean surface.
//
// This is not a nicety. The bed is metres down; using the AIR direction slides
// every shadow along the sand by depth * (tan(theta_air) - tan(theta_water)) —
// 1.7 m at 6 m depth with a 30 deg sun, a whole boulder-width, and as a
// consistent bias rather than noise it is the kind of error the eye reads
// immediately. Snell across the flat mean plane is the right approximation for
// exactly the reason the surface shader's own "+1.4" sun-side path factor is:
// wave-scale surface tilt randomises the beam WITHIN the penumbra the water
// already imposes, it does not bias it.
//
// This is also the term a shadow map cannot have: an ortho depth render along
// u.sunDir produces air-angle shadows by construction.
fn sunDirWater() -> vec3f {
  let s = normalize(u.sunDir);
  // sin(theta_w) = sin(theta_a) / n  ->  the horizontal component shrinks by n
  let h = vec2f(s.x, s.z) / WATER_TO_AIR;
  return normalize(vec3f(h.x, sqrt(max(1.0 - dot(h, h), 1e-4)), h.y));
}

// Closest approach of the ray p + t*dir (t >= 0, dir unit, world metres) to one
// body, in the body's own normalized space where the ellipsoid is the unit
// sphere. Returns (gapInNormalizedSpace, tAtClosestInMetres); gap < 0 means the
// ray passes through the body.
//
// Normalizing the transformed direction makes the gap a distance in THAT space,
// i.e. in units of local semi-axis; the caller scales by centerR.w (the mean
// semi-axis) to get approximate metres. For a strongly flattened boulder the
// resulting PENUMBRA is therefore mildly anisotropic. That is a shading nicety,
// not a visibility error: the hard test (gap < 0) is exact for any ellipsoid.
fn bodyRayGap(b: Body, p: vec3f, dir: vec3f) -> vec2f {
  let inv = b.invRadiusSoft.xyz;
  let o = (p - b.centerR.xyz) * inv;
  let eRaw = dir * inv;
  let dl = max(length(eRaw), 1e-6);
  let d = eRaw / dl;
  // normalized-space parameter of closest approach, clamped forward: an
  // occluder behind the receiver cannot shadow it
  let sc = max(-dot(o, d), 0.0);
  return vec2f(length(o + d * sc) - 1.0, sc / dl);
}

// Sun visibility at a world point: 0 fully shadowed .. 1 fully lit.
//   lightDir  unit vector TOWARD the light (u.sunDir in air, sunDirWater()
//             below the surface)
//   spread    extra penumbra SLOPE (per metre of shadow ray); pass
//             SUN_SPREAD_WATER * submergedFraction underwater, 0 in air
//   minPen    penumbra floor in metres — antialiasing for the razor-sharp
//             contact edge; pass length(fwidth(p.xz))
//   skip      instance index to exclude (a body shading itself), or NO_SKIP
fn bodyShadowSkip(p: vec3f, lightDir: vec3f, spread: f32, minPen: f32, skip: u32) -> f32 {
  // No direct beam to occlude. Both conditions are UNIFORMS, so the nights and
  // the no-bodies case cost one scalar branch for the whole draw rather than a
  // loop per pixel.
  if (!MAY_BODIES || u.numBodies < 0.5 || u.sunDir.y <= 0.02) { return 1.0; }
  let n = i32(u.numBodies);
  var vis = 1.0;
  for (var i = 0; i < n; i++) {
    if (u32(i) == skip) { continue; }
    let b = u.bodies[i];
    let g = bodyRayGap(b, p, lightDir);
    let gapM = g.x * b.centerR.w;
    // Penumbra half-width at the receiver: solar disc plus in-water beam
    // spread, both proportional to occluder-to-receiver distance. It goes to
    // zero at contact, which is correct (contact shadows are sharp) and is why
    // minPen exists.
    let pen = max((SUN_TAN_RADIUS + spread) * g.y, minPen);
    let s = smoothstep(-pen, pen, gapM);
    // min, NOT a product. Two boulders are a UNION of shadow volumes; min is
    // the union's indicator in the hard limit, whereas multiplying drives the
    // seam between two touching rocks darker than either one alone — which is
    // precisely where the eye looks. (Clouds DO multiply: see cloudShadow.)
    vis = min(vis, mix(1.0, s, b.invRadiusSoft.w));
  }
  return vis;
}

// There is no cloud layer in this renderer: nothing in shaders/ or src/
// references clouds, so this is the identity and costs nothing.
//
// It exists as the SITE. When a cloud layer lands it belongs here and nowhere
// else, and it must combine as a PRODUCT with the body term — clouds and
// boulders are independent occluders of the same beam, unlike two boulders.
// Because every caustic term below is already gated on this same scalar, a
// cloud shadow will kill caustics for free, which is the behaviour you want.
// (One thing it will additionally need, which is NOT here: the surface shader's
// `spec` glitter and the `sunLev` multiply in fs are direct-beam terms too.)
fn cloudShadow(xz: vec2f) -> f32 { return 1.0; }

// ---------------------------------------------------------------------------
// The sea bed's lit factor — shadow AND caustics, in one place
// ---------------------------------------------------------------------------
//
// fs_land and fs_land_refract MUST call this rather than each spelling the
// expression out. They shade the SAME surface: fs_land_refract's own comment
// says it "reproduces exactly the expression the surface calls `sand`, so at
// zero offset the swap is a visual no-op", and at the waterline their fragments
// are coincident. Any divergence is a visible seam. (fs_land cannot be reused
// wholesale — its submerged branch is gated on the camera being underwater,
// which is false exactly when refraction is visible — but this factor can be,
// and must be.)
//
// `focus` stays a parameter because the three callers legitimately differ:
// fs_land uses u.uwCaustics, fs_land_refract uses u.causticStrength, and fs
// additionally gates on smoothstep(0.04, 0.25, column) so a centimetres-thin
// film grows no web. The SHADOW composition is what is shared.
//
// Note the shape: the ambient share is NOT multiplied by visibility, and the
// caustic term is multiplied by it INCLUDING its negative inter-filament lobe.
// Caustics are the focused direct beam; with no beam there are no filaments and
// no inter-filament darkening either — the sand just sits at its shadow level.
fn bedLit(p: vec3f, focus: f32, footprint: f32) -> f32 {
  let column = max(-p.y, 0.0);
  let submerged = smoothstep(0.02, 0.15, column);
  let vis = bodyShadowSkip(p, sunDirWater(), SUN_SPREAD_WATER * submerged,
                           max(footprint, 0.03), NO_SKIP) * cloudShadow(p.xz);
  // ACCRA: the web is not fetched where its focus is zero (beyond 120 m, on a film, deep down)
  var web = 0.0;
  if (focus > 0.0) { web = focus * vis * (1.6 * causticWeb(p.xz) - 0.18); }
  return 0.85 * mix(BED_SHADOW_FLOOR, 1.0, vis) + web;
}

// Dry sand's lit factor. fs (its sandMatte branch) and fs_land (its above-water
// branch) both draw the beach and are coincident at the waterline tip, so this
// goes in one place too. 0.55 is the sky's share and does not respond to an
// occluder; only the N.L term does — which is why no floor constant is needed
// here. The air sun direction is correct: nothing above water is refracted.
fn dryLit(p: vec3f, n: vec3f, footprint: f32) -> f32 {
  let vis = bodyShadowSkip(p, normalize(u.sunDir), 0.0, max(footprint, 0.03), NO_SKIP)
          * cloudShadow(p.xz);
  return 0.55 + 0.45 * max(n.y, 0.0) * vis;
}

// ===========================================================================
// MID-WATER SHADOW — the dark cone, in CLOSED FORM. No volumetric march.
// ===========================================================================
//
// Asked honestly: does a visible dark cone in mid-water need a volumetric
// march? With a shadow map, yes, unavoidably. With analytic occluders, NO — and
// this is the single biggest dividend of that choice.
//
// Under a DIRECTIONAL light the shadow volume of an ellipsoid is the ellipsoid
// swept along the light direction: an oblique semi-infinite cylinder. In the
// body's own normalized space (divide by the semi-axes) the ellipsoid is the
// unit sphere, so the shadow volume is a plain CIRCULAR CYLINDER OF RADIUS 1
// about the light axis, cut off at the terminator plane through the centre.
// Intersecting a view ray with that is one quadratic plus one linear
// inequality, so the shadowed SEGMENT [t0, t1] of the view ray is closed-form.
//
// The renderer's underwater in-scatter is already the homogeneous
// single-scatter integral: I = J * (1 - exp(-sigma*len)), written in fs and
// fs_land as `murk * (1 - ext)`. Removing a segment from a homogeneous
// exponential is also closed-form: the share of that integral falling inside
// [t0, t1] is exp(-sigma*t0) - exp(-sigma*t1). So the cone costs ONE QUADRATIC
// AND TWO exp() PER BODY — no steps, no jitter, no banding, no dependence on
// screen resolution, and no shadow-map fetch per step (the incoherent memory
// traffic that actually makes volumetric shadows expensive).
//
// WHAT THIS CANNOT DO, stated plainly:
//  * GOD-RAY WIGGLE. Real shafts shimmer because the surface focuses the beam.
//    That is a volumetric caustic and it genuinely needs the caustic field
//    evaluated at points along the ray, i.e. a real march with a TEXTURE FETCH
//    per step — about 8 fetches per submerged pixel, roughly the cost of one
//    more wave layer. The cone below a rock does not need it and does not get
//    it here. If you want wiggle, that march is the price, and it is separate
//    from and additional to everything below.
//  * A source term that varies along the ray. J is constant, exactly as
//    waterFogAlong() already assumes, so the cone does not itself darken with
//    depth.
//  * Exact union of two bodies' cones along one ray: the masses are summed and
//    clamped to the total. Exact when the segments are disjoint (the normal
//    case for scattered boulders), slightly over-dark when they are not.
//  * A physical penumbra: it is faked by averaging two cylinder radii (below),
//    which is still O(bodies) rather than O(steps).
//  * Points strictly INSIDE a body read as lit by the terminator test. The
//    depth buffer has already rejected those fragments, so it never shows.

// Occludable share of the in-scatter: the direct beam. The rest is
// multiply-scattered skylight arriving from every direction, which a boulder
// cannot block. A cone that reaches black is this set to 1.
const SHAFT_DIRECT: f32 = 0.55;
// Wide cylinder for the faked penumbra. A single hard cylinder gives a
// razor-edged cone that reads as a cardboard cutout underwater.
const BEAM_PEN_WIDE: f32 = 1.35;
// Henyey-Greenstein asymmetry. Sea water is strongly forward-scattering, which
// is WHY shafts are obvious looking toward the sun and nearly invisible looking
// away — and therefore why the cone is too. An art knob; 0.6 with the clamps in
// beamGain() gives a usable range without a hot spot.
const SHAFT_G: f32 = 0.6;

fn hg(cosT: f32, g: f32) -> f32 {
  let d = 1.0 + g * g - 2.0 * g * cosT;
  return (1.0 - g * g) / (4.0 * SKY_PI * max(d * sqrt(max(d, 1e-4)), 1e-4));
}

// Forward-scattering gain relative to isotropic (the 1/4pi is undone, so 1.0
// means "as bright as isotropic"). `dir` is the view direction FROM the eye;
// the scattering cosine is dot(dir, sunW) because the beam propagates along
// -sunW and reaches the eye along -dir. Clamped so looking straight into the
// sun cannot push the occludable share past 1.
fn beamGain(dir: vec3f, sunW: vec3f) -> f32 {
  return clamp(4.0 * SKY_PI * hg(dot(dir, sunW), SHAFT_G), 0.45, 3.0);
}

// Shadowed share of the homogeneous in-scatter integral along p0 + t*dir for
// t in [0, len], for ONE body: exp(-sigma*t0) - exp(-sigma*t1).
// `radius` widens the shadow cylinder; see beamShadowMass.
fn bodyShadowMass(b: Body, sw: vec3f, p0: vec3f, dir: vec3f, len: f32,
                  sigma: f32, radius: f32) -> f32 {
  let inv = b.invRadiusSoft.xyz;
  let o = (p0 - b.centerR.xyz) * inv;
  let e = dir * inv;
  let lRaw = sw * inv;
  let L = lRaw / max(length(lRaw), 1e-6);
  // project the light axis out: the cylinder condition is |P*(o + t*e)| <= r
  let A = o - L * dot(o, L);
  let B = e - L * dot(e, L);
  let a = dot(B, B);
  if (a < 1e-12) { return 0.0; }          // view ray parallel to the beam
  let hb = dot(A, B);
  let c = dot(A, A) - radius * radius;
  let disc = hb * hb - a * c;
  if (disc <= 0.0) { return 0.0; }        // ray misses the shadow cylinder
  let sq = sqrt(disc);
  var t0 = (-hb - sq) / a;
  var t1 = (-hb + sq) / a;
  // Terminator half-space: only the side of the body AWAY from the sun is dark,
  // i.e. (o + t*e).L <= 0 with L pointing toward the sun. Without this the
  // cylinder extends upward through the rock and out the sunlit side.
  let dL = dot(e, L);
  let oL = dot(o, L);
  if (abs(dL) < 1e-9) {
    if (oL > 0.0) { return 0.0; }
  } else if (dL > 0.0) {
    t1 = min(t1, -oL / dL);
  } else {
    t0 = max(t0, -oL / dL);
  }
  t0 = max(t0, 0.0);
  t1 = min(t1, len);
  if (t1 <= t0) { return 0.0; }
  return exp(-sigma * t0) - exp(-sigma * t1);
}

// Penumbra: two cylinder radii, mass averaged. Still closed-form — O(bodies),
// not O(steps).
fn beamShadowMass(sw: vec3f, p0: vec3f, dir: vec3f, len: f32, sigma: f32) -> f32 {
  var m = 0.0;
  let n = i32(u.numBodies);
  for (var i = 0; i < n; i++) {
    let b = u.bodies[i];
    m += b.invRadiusSoft.w * 0.5
       * (bodyShadowMass(b, sw, p0, dir, len, sigma, 1.0)
        + bodyShadowMass(b, sw, p0, dir, len, sigma, BEAM_PEN_WIDE));
  }
  return m;
}

// Multiplier on the underwater in-scatter along a view ray: 1 in open water,
// dropping toward (1 - SHAFT_DIRECT * gain) inside a body's cone. Apply it to
// BOTH the murk and the suspended motes — the motes going dark inside the cone
// is what actually makes it read as an occluded shaft rather than a smudge.
//
// `sigma` is scalar (use the green channel). The geometric shadowed FRACTION is
// wavelength-independent; the chromatic part comes from `murk`'s own tint, and
// the second-order shift (less direct beam, relatively more ambient) is not
// worth three quadratics.
fn beamVis(p0: vec3f, dir: vec3f, len: f32, sigma: f32) -> f32 {
  if (!MAY_BODIES || u.numBodies < 0.5 || u.sunDir.y <= 0.02) { return 1.0; }
  let total = 1.0 - exp(-sigma * max(len, 0.0));
  if (total <= 1e-5) { return 1.0; }
  let sw = sunDirWater();
  let shaded = min(beamShadowMass(sw, p0, dir, len, sigma), total);
  let direct = clamp(SHAFT_DIRECT * beamGain(dir, sw), 0.0, 0.92);
  return 1.0 - direct * (shaded / total);
}

// Foam density at a point, built from the three plates.
//
// The plates span the coverage ramp — lace between dark water, then broken
// sheets with holes and flow edges, then near-solid raft — and the SAME
// coverage that picks between them also sets the erosion threshold below, so
// plate and cut always agree.
//
// Their densities are blended and the result eroded once. Eroding each plate
// and cross-fading the three masks instead would give half-grey ghost foam
// everywhere two overlap, because the masks are near-binary.
fn foamPlate(xz: vec2f, flow: vec2f, cover: f32, lod: f32) -> f32 {
  let s = 1.0 / (5.0 * u.noiseScale);
  let drift = 0.25 * u.noiseSpeed * u.time;
  // Sparse never drifts: it is the stranded residue at the high-water mark and
  // has to stay locked to the water it was deposited on
  let sparse = textureSampleLevel(foamPlates, samp, xz * s, 0, lod).r;
  // Mid stretches ALONG the flow only. Stretching along by k while also
  // squeezing across by k is area-preserving but distorts every feature by k^2
  // — at k = 2.5 a round bubble becomes a 6:1 smear, and since this plate
  // already carries flow streaks photographically it double-counts them.
  // Elongating one axis keeps the cross-flow scale honest.
  let k = 1.0 + 1.2 * u.streaks;
  let along = dot(xz, flow) / k + drift;
  let across = dot(xz, vec2f(-flow.y, flow.x));
  let mid = textureSampleLevel(foamPlates, samp, vec2f(along, across) * s, 1, lod).r;
  // The raft on a fresh crest is the part that visibly churns, so it drifts
  // faster; 2.2 keeps it inherently finer than the lace
  let dense = textureSampleLevel(foamPlates, samp, (xz + flow * (drift * 1.7)) * (s * 2.2 / u.crestScale), 2, lod).r;
  // plateSel < 0 is the coverage blend. Otherwise a single plate is forced, so
  // each can be inspected on its own; the erosion threshold still follows
  // coverage, so a forced plate is shown eroded exactly as it would be in the
  // blend. The branch is on a uniform, and the samples are already taken above,
  // so no texture call sits in non-uniform control flow.
  if (u.plateSel >= 0.0) {
    let sel = i32(u.plateSel + 0.5);
    if (sel == 0) { return sparse; }
    if (sel == 1) { return mid; }
    if (sel == 2) { return dense; }
    // the procedural pattern this replaced, kept for an A/B against the plates
    return textureSampleLevel(foamPatTex, samp, xz * s, lod).r;
  }
  return mix(mix(sparse, mid, smoothstep(u.laceLow, u.laceHigh, cover)),
             dense, smoothstep(u.crestStart, u.crestFull, cover));
}

// Particulate suspended in the column. Not a volumetric march: the motes ride
// the fog weight, so they thicken with path length the way real particulate
// does, without a second pass.
fn suspended(xz: vec2f, fogAmount: f32) -> f32 {
  let m = textureSample(capTex, samp, xz * 2.6 + vec2f(0.021, -0.014) * u.time).x;
  return u.particleDensity * 0.11 * smoothstep(0.1, 0.75, m) * fogAmount;
}

struct VSIn {
  @location(0) pos: vec2f,
  @location(1) cell: f32,
}

struct WaveSample {
  height: f32,
  disp: vec2f,
}

fn sampleWaves(xz: vec2f, cell: f32) -> WaveSample {
  var height = 0.0;
  var disp = vec2f(0.0);
  for (var i = 0; i < i32(u.numLayers); i++) {
    let l = u.layers[i];
    // The noise is band-limited, so a smooth attenuation on the layer's
    // texel footprint stands in for mip filtering: coarse cells fade the
    // layer out instead of aliasing vertex heights, with no level seams.
    // The cutoff sits well below the band's Nyquist (~14 texels): with
    // fewer than ~5 vertices per wave the geometry reads as polygons, so
    // the height dies early and the fragment normals carry the detail.
    let att = 1.0 - smoothstep(2.0, 6.0, cell * l.dirScaleAmp.z * u.hGrad);
    // ACCRA: (nothing of it, nothing to fetch)
    if (att <= 0.0) { continue; }
    let s = textureSampleLevel(waveTex, samp, layerUV(xz, i), 0.0);
    height += l.dirScaleAmp.w * s.x * att;
    disp += (u.choppiness * l.dirScaleAmp.w * s.y * att) * l.dirScaleAmp.xy;
  }
  // Forward displacement through a convex ramp of crest-relative height:
  // only tall crests lean (a linear ramp would shear every scale by the same
  // angle, reading as wind-carved dunes), and f' saturates to bound the
  // front-face compression
  let eta = max(height * u.ampInv, 0.0);
  disp += vec2f(u.leanX, u.leanY) * (eta * eta / (1.0 + eta) / u.ampInv);
  // Horizontal orbital displacement with shallow amplification (≈ 1/tanh(kd)),
  // fading through the waterline band
  let ty0 = terrainHeight(xz);
  let wSea = 1.0 - smoothstep(-0.6, 0.1, ty0);
  let shallowAmp = clamp(1.0 / tanh(u.waveK * max(-ty0, 0.05)), 1.0, 2.5);
  return WaveSample(height, disp * shallowAmp * wSea);
}

fn softClamp(height: f32, ty: f32) -> f32 {
  // full wave motion, but the surface never sinks below the sand (kept a
  // hair above so the wetted film stays visible)
  let dy = height - (ty + 0.1);
  return ty + 0.1 + 0.5 * (dy + sqrt(dy * dy + 0.0225));
}

// The grid/land lattice is static and uniform; the vertex shader maps it
// around the camera with a radial warp — identity out to warpLinear, then
// exponentially growing cells. The center snaps to the lattice pitch so
// near vertices sit on a fixed world lattice (no swimming); far vertices
// slide with the camera, which is invisible because every field they
// sample is a function of world position.
// Hard cap on the screen-space refraction offset, in uv units
const REFR_CLAMP: f32 = 0.08;

const WARP_GROWTH: f32 = 1.12;

fn warpVertex(p: vec2f) -> vec3f {
  let snap = floor(u.cameraPos.xz / u.warpCell + 0.5) * u.warpCell;
  let r = length(p);
  if (r <= u.warpLinear) {
    return vec3f(snap + p, u.warpCell);
  }
  let k = min((r - u.warpLinear) / u.warpCell, 110.0);
  let g = pow(WARP_GROWTH, k);
  let rw = u.warpLinear + u.warpCell * (g - 1.0) / (WARP_GROWTH - 1.0);
  return vec3f(snap + p * (rw / r), u.warpCell * g);
}

// the grid's cell size at a given world distance from the camera: the
// geometric cell growth sums to an exactly linear distance-cell relation
fn warpCellAt(dist: f32) -> f32 {
  if (SURF > 0.5) { return cellSeen(dist); }
  return u.warpCell + max((WARP_GROWTH - 1.0) * (dist - u.warpLinear), 0.0);
}
// ACCRA (SURF): with the surf the grid is squares round the eye, one round another, each of cells twice as wide as the one inside it, by how large they are
// seen (wasm/accra-sea lod.rs). How wide they may be `r` m from under the eye (cell_at there, line for line): none is wider, and the waves in the
// meshes are held to it, so that nothing is seen to change where one square ends or as they follow the eye
// (how much larger, by how far down one looks at it: from above no crest stands against what lies behind it, and twice as large is not seen;
// along the water a third, for there the low crests go. accra.lod.z: Quality.seaPlain; lod.rs Sight::down, line for line)
fn lodDown(down: f32) -> f32 { return 1.0 + accra.lod.z * (0.3333 + 0.6667 * smoothstep(0.2, 0.6, down)); }
fn cellSeen(r: f32) -> f32 {
  let h = abs(u.cameraPos.y - accra.surf.x);
  let d = sqrt(r * r + h * h) + 0.01;
  let least = u.warpCell * max(pow(min(d / 16.0, 1.0), 0.6), 0.125);
  if (accra.lod.x <= 0.0) { return max(least, 0.025 * d); }
  let px = accra.lod.y / d;
  let unseen = 1.0 - smoothstep(0.8, 1.6, 0.6 * px);
  let size = accra.lod.x * lodDown(h / d) / px * (1.0 + 3.0 * unseen) * sqrt(d / max(h, 0.02 * d));
  return max(least, min(size, d * (0.03 + 0.09 * smoothstep(60.0, 600.0, d))));
}

// Open-ocean grid: pure scroll waves. Across the shore ribbon's seaward
// band it dives below the sand and is cut just past the junction, so the
// ribbon always covers it; at the band's seaward edge both meshes evaluate
// the same surface, so the overlap seam has matching shape and color.
@vertex
fn vs_grid(in: VSIn) -> VSOut { return gridVertex(warpVertex(in.pos)); }
// ACCRA: (a function, for surfMesh.wgsl vs_grid_lod. wv: the place, the cell)
fn gridVertex(wv: vec3f) -> VSOut {
  let xz = wv.xy;
  // ACCRA: most of what this grid covers is a city (wave_common.wgsl accraInland): those vertices go behind the far
  // plane before any wave is sampled
  if (accraInland(xz, wv.z)) {
    var far: VSOut;
    far.world = vec3f(xz.x, 0.0, xz.y);
    far.gridXZ = xz;
    far.cut = 1.0;
    far.st = vec2f(-1000.0, 0.0);
    far.waveXZ = xz;
    far.stretch = 1.0;
    far.clip = vec4f(0.0, 0.0, 2.0, 1.0);
    return far;
  }
  // ACCRA: sheltered water has only a share of the sea's waves (gpuocean: let w = sampleWaves(xz, wv.z))
  let calm = accraCalm(xz);
  var w = sampleWaves(xz, wv.z);
  w.height *= 1.0 - accra.calmLook.z * calm;
  w.disp *= 1.0 - accra.calmLook.z * calm;
  var seaward = vec2f(0.0);
  var surfUp = 0.0;
  var off = 0.0;
  if (SURF > 0.5) {
    off = surfOff(xz);
    // (the shorter ones only clear of the surf's own mesh, which has not their height)
    var short = windHigh(xz, wv.z);
    if (abs(off) > 112.0) { short += windFine(xz, wv.z) * smoothstep(112.0, 124.0, abs(off)); }
    short *= 1.0 - 0.85 * calm;
    if (off > -12.0 && off < 700.0) {
      let still = 1.0 - surfLook(xz).calm;
      let chop = surfChop(off) * still;
      w.height *= chop;
      w.disp *= chop;
      let S = surfHere(xz, xz, off, calm, false);
      short *= still;
      if (S.on > 0.0) {
        surfUp = surfEta(S, 0.0) * surfAtt(S, wv.z);
        w.height += surfUp;
        seaward = surfSeaward(xz);
      }
    }
    w.height += short;
  }
  let dispXZ = xz + w.disp;
  let ty = terrainHeight(dispXZ);
  // The cut keys on the DISPLACED position: a vertex materially seaward
  // of the band can displace landward past the film's junction and poke
  // out of the ribbon's cover, so it is judged by where it lands — the
  // extra discards open no gap, the ribbon's wave side and film span
  // everything landward of the junction continuously. The dive-under
  // stays on the MATERIAL position: the landed field folds along steep
  // displacement gradients, and a sink keyed on it opens pit walls along
  // wave fronts outside the ribbon's cover.
  let sJ0 = -REST_DEPTH / u.slope;
  // Full height like the ribbon's wave side, so the two surfaces agree at
  // the overlap band's seaward edge; inside the band the dive-under ramp
  // keeps the grid below the ribbon's blend toward the film
  // ACCRA: (inFilm: see below) away from the film the surface is held above the sand only below sea level, or the
  // grid's coarse far cells would carry it up the beach with the land
  let inFilm = step(distance(xz, accra.film.xy), accra.film.z);
  // (and how far off the shore it is matters there alone)
  var sOff = 0.0;
  var sOffD = 0.0;
  if (inFilm > 0.0) { sOff = coastSDF(xz); sOffD = coastSDF(dispXZ); }
  var y = softClamp(w.height, mix(min(ty, 0.0), ty, inFilm));
  // The dive-under ramp is LINEAR: a smoothstep starts flat, leaving the
  // grid coincident with the ribbon deep into the band, where differing
  // tessellations let coarse grid cells poke through as shading stripes.
  // It fades out as cells outgrow the band: a coarse cell straddling the
  // ramp would open a visible pit, and far away the attenuated waves leave
  // the grid nearly coplanar with the ribbon anyway.
  // ACCRA: only along the stretch of shore that has a film and a ribbon (accra.film). gpuocean's own coast had them
  // all along, on a mainland that ran straight beyond the sim; elsewhere on Accra's the grid simply runs on to the land,
  // and the fragment shader ends the water at the waterline.
  y -= 1.5 * clamp((sOff - (sJ0 - SIM_BAND)) / SIM_BAND, 0.0, 1.0) * (1.0 - smoothstep(1.0, 3.0, wv.z)) * inFilm;
  // ACCRA (SURF): under the surf's own mesh it is let down; with the eye by the water it is not there at all
  var gone = -1.0;
  if (SURF > 0.5) {
    let under = sheetOver(xz, off, wv.z);
    // (and then it ends at its own height: what was left of the way down hung in the water like a curtain, a slab of sea seen from above with a
    // saw's edge, ruled along the coast 110 m out: Kobina, 24 Dec 2026, "there's an issue under water")
    // (a hand's breadth lower where the two overlap, seen from the air: as high as each other they came through one another in pale flat patches)
    if (u.camDepth > -1.5) { gone = 2.0 * under - 1.0; y -= 0.4 * under * (1.0 - smoothstep(-0.3, 0.1, u.camDepth)); } else { y -= 1.3 * under; }
  }
  // ACCRA (RIPPLE): the rings round whoever wades
  if (RIPPLE > 0.5) { y += rippleAt(dispXZ, wv.z).x; }
  // ACCRA (WAKES): the wakes of boats under way
  if (WAKES > 0.5) { y += wakeHigh(dispXZ, wv.z); }
  var out: VSOut;
  out.world = vec3f(dispXZ.x, y, dispXZ.y);
  out.boats = 0xffffffffu;
  out.gridXZ = xz;
  out.cut = max(mix(-1.0, sOffD - sJ0, inFilm), gone);
  out.st = vec2f(-1000.0, 0.0);
  out.waveXZ = xz;
  out.stretch = 1.0;
  out.lvl = accraLevel(xz);
  out.calm = calm;
  out.seaward = seaward;
  out.fold.x = surfUp;
  out.fold.w = surfUp;
  // (for the pixels: that they are far enough out for the surf to have worn nothing down, and over water so deep that no bed is asked for: the bed
  // as it is from corner to corner does)
  if (SURF > 0.5) {
    out.fold.y = ty;
    out.rode = vec2f(select(0.0, 1.0, off > 160.0 + 3.0 * wv.z), select(0.0, 1.0, off > 400.0 + 2.0 * wv.z && ty < -2.0 - max(accra.look.y, 11.0)));
  }
  out.clip = u.viewProj * vec4f(out.world.x, out.world.y + out.lvl, out.world.z, 1.0);
  return out;
}

// ribbon row pitch (28m band / 140 cells); the skirt spans two rows
const SKIRT_W: f32 = 0.2;
const SKIRT_DROP: f32 = 0.1;

// Shore ribbons cover the junction band and the film, ending exactly at
// the chain's material domain end (the waterline tip), so nothing renders
// landward of the tip. Vertex x is normalized over the ribbon's band; the
// film's world position lies along the column's landward normal at its
// displaced normal-distance s, so the swash runs shore-perpendicular.
// ACCRA (SURF): how far off the shore the wash's ribbon begins and the surf's own mesh ends (m): where the ribbon is still the sea's
// surface and nothing of the film's yet. (The shore stands where the tide has it, and the wash with it: from the mean waterline the
// line fell inside the wash at low water, and a strip of bare sand lay along the whole beach, 23 Dec 2026)
fn washFrom() -> f32 { return REST_DEPTH / u.slope + 3.5 - accra.surf.x / u.slope; }
// (how far each of the two runs on under the other there, and how deep it goes, m)
const WASH_OVER: f32 = 1.0;
const WASH_SINK: f32 = 0.09;
// ACCRA (SURF): where the film's place `b` is up the beach (m), carried `x` m by the water. Drawn back by more than 2.7 m the
// sheet's start went past the water behind it (that goes over to the sea's own place within four metres): the ribbon lay folded,
// and the foam ended on the fold, a line ruled along the shore. It is drawn back no farther than WASH_BACK
const WASH_BACK: f32 = 2.4;
fn washAt(b: f32, x: f32) -> f32 {
  let s = simRestS(b) + x;
  if (SURF < 0.5) { return s; }
  return max(s, min(b, 0.0) + 0.02 * max(b, 0.0) - REST_DEPTH / u.slope - WASH_BACK);
}

// ACCRA (SURF): how much higher the wash stands at its front while it runs up the beach (m; `ran`: how far it has lately): a blunt
// nose that pushes its foam before it, where gpuocean's thins out evenly to nothing
fn washNose(b: f32, ran: f32) -> f32 {
  let d = max(SIM_SPAN - b, 0.0);
  return 0.06 * smoothstep(0.05, 1.0, ran) * smoothstep(0.0, 0.7, d) * exp(-d / 3.5);
}

// ACCRA (`ends`): how much of the run-up there is here: none where the ribbon stops, 170 m along the shore each way. It stopped there
// with the water standing on the beach, in a line ruled across the sand (seen from 150 m up, 23 Dec 2026)
fn ribbonVertex(b: f32, col: f32, coastP: vec2f, coastN: vec2f, cell: f32, ends: f32) -> VSOut {
  // The wave side anchors to the UNCOMPRESSED material position (band
  // meters along the normal) — the rest-compressed mapping is only for
  // placing the film. Wherever the wave side still renders (the handover
  // band, the faded segment ends), compressed anchors would smear the
  // world foam into streaks and kink the normals.
  // ACCRA: and it stands where the shore's distance field has it, which is what the grid dives by. The field runs slower
  // than the way along the normal (0.3 to 1.8 m short at the band's edge), so the grid was going under where the ribbon
  // had not begun yet, and the sand showed in brown bands along the beach, 22 Dec 2026 (one Newton step; none in the film)
  var sMat = -REST_DEPTH / u.slope + b;
  // ACCRA (SURF): beside the surf's own mesh the last row stands farther out, flat: where the shore bends and a wave had moved the
  // ribbon in, it ended before the line both are cut on, and the bare sand showed in a sliver behind the white water
  var beside = 0.0;
  if (SURF > 0.5 && b < -SIM_BAND - 0.1) {
    beside = step(0.5, sheetOver(coastP + coastN * sMat, -sMat, 0.4));
    sMat -= 1.6 * beside * clamp((-SIM_BAND - SKIRT_W - b) / SKIRT_W, 0.0, 1.0);
  }
  let onLine = coastP + coastN * sMat;
  // (all film, `sb` 1: neither the shore's field nor the waves have a share in it there, and neither is read)
  // (FILM: its first row has all of it, the rest more)
  var sb = 1.0;
  if (FILM < 0.5) { sb = simBlend(b); }
  var matWorld = onLine;
  if (sb < 1.0) { matWorld -= coastN * (coastSDF(onLine) - sMat) * (1.0 - sb); }
  // The ribbon's own lattice stays fine near the coast no matter where the
  // camera is, so the vs height attenuation also takes the open grid's cell
  // at this distance — otherwise a far coast keeps full wave height against
  // the grid's flattened surface and the seam shows a step
  let cellW = max(cell, warpCellAt(distance(u.cameraPos.xz, matWorld)));
  var w = WaveSample(0.0, vec2f(0.0));
  if (sb < 1.0) { w = sampleWaves(matWorld, cellW); }
  var seaward = vec2f(0.0);
  var surfUp = 0.0;
  if (SURF > 0.5 && sb < 1.0) {
    let off = surfOff(matWorld);
    let chop = surfChop(off) * (1.0 - surfLook(matWorld).calm);
    w.height = w.height * chop + windHigh(matWorld, cellW) * (1.0 - surfLook(matWorld).calm);
    w.disp *= chop;
  }
  let chain = simState(b, col);
  var up = washAt(b, chain.x * ends);
  // ACCRA (SURF): and its edge is uneven from foot to foot (its lobes, some metres wide, are the wash's own: wasm/accra-sea chain.rs)
  if (SURF > 0.5 && b > 0.4 * SIM_SPAN) {
    let w = coastP + accra.origin.xy;
    up += 0.07 * smoothstep(0.4 * SIM_SPAN, SIM_SPAN, b) * (sin(dot(w, vec2f(2.44, 0.89)) + 1.7 * sin(dot(w, vec2f(0.61, -0.83)))) + 0.6 * sin(dot(w, vec2f(-5.26, 1.91)) + 1.3 * sin(dot(w, vec2f(0.34, 1.7)))));
  }
  let chainWorld = coastP + coastN * up;
  let dispXZ = mix(matWorld + w.disp, chainWorld, sb);
  let ty = terrainHeight(dispXZ);
  // ACCRA (SURF): a wave comes in over the wash's own sheet to where the still water ends, by where that sheet lies now. By the sheet's own
  // places, that ride up the beach, it was pressed flat over the four metres before the sheet, half a metre high at one end of them and
  // nothing at the other: a line ruled along the whole beach (Kobina, 23 Dec 2026: "there is a certain sharp line below")
  if (SURF > 0.5 && FILM < 1.5) {
    let offNow = surfOff(dispXZ);
    if (offNow + accra.surf.x / u.slope > -0.6) {
      let S = surfHere(dispXZ, dispXZ, offNow, 0.0, false);
      if (S.on > 0.0) {
        surfUp = surfEta(S, 0.0) * surfHeld(S, cellW, dispXZ, offNow);
        seaward = -coastN;
      }
    }
  }
  // The wave height carries at full strength up to the handover — the sb
  // mix below already ramps it out toward the film, whose junction rides
  // the (low-passed) local sea level itself; an extra (1 - sb) here would
  // attenuate the band twice and sag it below both neighbours
  let yWave = softClamp(w.height + surfUp, ty);
  // Film thickness tapers from the junction's still-water column to zero
  // at the tip, so the junction sits exactly at sea level and at rest
  // terrain + thickness cancels to the flat sea. Seaward of the junction
  // (the blend ramp) the terrain keeps dropping while the column stays at
  // the junction value, so clamp the film's terrain at the junction's —
  // the extrapolation is then flat at sea level instead of sagging below
  let sJ = -REST_DEPTH / u.slope + simState(0.0, col).x * ends;
  let tyJ = u.slope * sJ;
  let tyF = max(ty, tyJ);
  // The junction column is NOT its depth below the static z=0 level: the
  // junction moves because the local sea level moved with it, so the
  // column stays the still-water depth. Measured against z=0 the whole
  // film abruptly dries on run-up and deepens on run-down.
  let tTip = clamp(b / SIM_SPAN, 0.0, 1.0);
  // ACCRA (SURF): (never down to the sand between two waves)
  let thick = REST_DEPTH * (1.0 - tTip);
  var y = mix(yWave, tyF + max(thick + surfUp, 0.35 * thick), sb);
  // Skirt: two rows beyond the band's seaward edge; only the outer one
  // folds down below the grid, the inner one stays a FLAT margin. At the
  // edge itself the two tessellations disagree by interpolation error, and
  // a bare ribbon edge shows see-through slivers wherever the grid
  // interpolates below it. The flat margin matters because the grid's
  // dive-under drops per VERTEX: its surface starts bending one cell
  // before the ramp line, and if the skirt also folded immediately the two
  // surfaces would X-cross and cut a groove along the seam (worst in calm
  // water) — the overlap must run parallel before either side sinks.
  y -= SKIRT_DROP * clamp((-SIM_BAND - SKIRT_W - b) / SKIRT_W, 0.0, 1.0) * (1.0 - beside);
  // ACCRA (SURF): where the surf's own mesh lies beside it each runs on a metre under the other, going down by a hand's breadth
  // (surfMesh.wgsl WASH_SINK), so that they meet where they are as high and nothing is seen between them
  var gone = -1.0;
  if (SURF > 0.5 && sheetOver(matWorld, -sMat, 0.4) > 0.5) {
    let o = surfOff(dispXZ);
    gone = o - washFrom() - WASH_OVER;
    y -= WASH_SINK * smoothstep(washFrom() - 0.1, washFrom() + WASH_OVER - 0.1, o);
  }
  // ACCRA (RIPPLE): the rings, less of them where the film thins out to its tip
  if (RIPPLE > 0.5) { y += rippleAt(dispXZ, cellW).x * (1.0 - sb * tTip); }
  var out: VSOut;
  if (SURF > 0.5) {
    out.rode = chain.yw * sb;
    y += washNose(b, max(out.rode.x, out.rode.y)) * ends;
  }
  out.world = vec3f(dispXZ.x, y, dispXZ.y);
  out.boats = 0xffffffffu;
  out.gridXZ = matWorld;
  out.cut = gone;
  out.st = vec2f(b, col);
  let b1 = SIM_SPAN / f32(SIM_NODES - 1);
  out.shoreN = vec4f(coastN, washAt(0.0, simState(0.0, col).x * ends) + REST_DEPTH / u.slope, washAt(b1, simState(b1, col).x * ends) - simRestS(b1));
  // (how much of its foam it still has there: it thins out over the last of the way back)
  if (SURF > 0.5) {
    out.fold.y = smoothstep(0.1, 1.7, up + REST_DEPTH / u.slope + WASH_BACK) * smoothstep(0.05, 0.6, ends);
  }
  out.seaward = seaward;
  out.fold.x = surfUp;
  out.fold.w = surfUp;
  out.waveXZ = mix(matWorld, coastP + coastN * simRestS(b), sb);
  let eS = 1.0;
  out.stretch = abs(simRestS(b + eS) + simState(b + eS, col).x
                  - (simRestS(b - eS) + simState(b - eS, col).x)) / (2.0 * eS);
  // ACCRA: (at the tide's height, as the grid: VSOut.lvl)
  out.lvl = accraLevel(matWorld);
  out.clip = u.viewProj * vec4f(out.world.x, out.world.y + out.lvl, out.world.z, 1.0);
  return out;
}

// Mainland coast table: per arclength entry (P.x, P.z, N.x, N.z), with
// straight extrapolation along the end tangents beyond the table
@group(0) @binding(10) var mainTable: texture_2d<f32>;
const MAIN_TABLE_N: i32 = 2048;
const MAIN_TABLE_STEP: f32 = 0.8;

fn mainCoastAt(t: f32) -> vec4f {
  let f = t / MAIN_TABLE_STEP + f32(MAIN_TABLE_N - 1) * 0.5;
  let fc = clamp(f, 0.0, f32(MAIN_TABLE_N - 1));
  let j0 = min(i32(floor(fc)), MAIN_TABLE_N - 2);
  let a = fc - f32(j0);
  var c = mix(textureLoad(mainTable, vec2i(j0, 0), 0), textureLoad(mainTable, vec2i(j0 + 1, 0), 0), a);
  let n = normalize(c.zw);
  let over = (f - fc) * MAIN_TABLE_STEP;
  // tangent = landward normal rotated -90 degrees
  return vec4f(c.xy + vec2f(-n.y, n.x) * over, n);
}

@vertex
fn vs(in: VSIn) -> VSOut {
  // rows follow the camera's coast arclength, snapped to the fine row
  // pitch; columns map through the film window's moving center
  return washVertex(in.pos.x * (SIM_SPAN + SIM_BAND + 2.0 * SKIRT_W) - SIM_BAND - 2.0 * SKIRT_W, u.simTCam + in.pos.y, in.cell);
}
// ACCRA: (a function, for surfMesh.wgsl vs_wash_lod)
fn washVertex(b: f32, t: f32, cell: f32) -> VSOut {
  let col = clamp(((t - u.simZBase) / 160.0 + 0.5) * f32(MAIN_COLS - 1), 0.0, f32(MAIN_COLS - 1));
  let c = mainCoastAt(t);
  let ends = select(1.0, smoothstep(0.0, 60.0, min(t - u.padC, u.qPad1 - t)), SURF > 0.5);
  var out = ribbonVertex(b, col, c.xy, c.zw, cell, ends);
  // (the way along the shore, for its foam: `col` stops at the last of the wash's columns)
  out.fold.z = t;
  // ACCRA: the coast table is a window on a long coast that is not straight beyond it (gpuocean's authored mainland
  // was): rows past the traced stretch (u.padC .. u.qPad1, in arclength) are cut like the grid past the junction
  if (t < u.padC || t > u.qPad1) { out.cut = 1.0; }
  return out;
}

@vertex
fn vs_island(in: VSIn) -> VSOut {
  let b = in.pos.x * (SIM_SPAN + SIM_BAND + 2.0 * SKIRT_W) - SIM_BAND - 2.0 * SKIRT_W;
  let col = in.pos.y;
  let c = coastAt(col);
  return ribbonVertex(b, col, c.xy, normalize(c.zw), in.cell, 1.0);
}

struct NormalSample {
  n: vec3f,
  // horizontal displacement Jacobian — the generator's breaking measure,
  // band-attenuated exactly like the rendered waves
  jac: f32,
  // standard deviation of jac - 1, summed in closed form over the layers
  // (the noise height channel has unit variance): with the rendered
  // attenuation, and without it (the physical value)
  sigma: f32,
  sigmaP: f32,
  // ACCRA: slope variance of the gravity-wave layers that the footprint attenuation took out of the normal. Far away
  // that is all of it; the shading turns it into a wider glitter and a rougher reflection instead of a flat mirror.
  lost: f32,
}

// ACCRA: how much of a pixel's extent across a layer's travel direction counts against it. The noise's crests are
// about three times as long as its waves (noise.js: sigmaCross 14 against a band of 3 to 9 texels).
const FOOT_CROSS: f32 = 0.35;

// ACCRA (SURF): how ruffled the water is here against its mean (1): one lookup of the ripple noise stretched to patches
// some 35 m across that the wind carries along (it has unit variance, and one mip: at this size it needs no other)
fn rippleGust(xz: vec2f) -> f32 {
  let p = (xz + accra.origin.xy - accra.wind.zw) / 1600.0;
  return clamp(1.0 + 0.8 * textureSampleLevel(capTex, samp, p, 0.0).x, 0.0, 2.0);
}

// ACCRA (SURF): the slope of the rings rain makes, where a pixel can see them: two sheets of cells 28 and 41 cm wide, a
// drop in each at a place and a moment of its own, its ring opening and dying in about 0.6 s
// (a drop's numbers by mixing the bits of whole ones: no sine, and alike on every card. 24 Dec 2026)
fn dropHash(a: vec3i) -> vec3f {
  var v = bitcast<vec3u>(a) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3f(v >> vec3u(8u)) / 16777216.0;
}
// Three sheets of cells, 33 to 62 cm wide, a drop in each at a place and a moment of its own: it strikes, a little spout stands up where it went in,
// and two or three rings run out from it at a walking child's pace and die in most of a second, across those of the others. As wide as a pixel can
// show; from where it can not, some fifteen metres off, the water is only beaten rough. x, y the slope, z how white (24 Dec 2026)
fn rainRings(xz: vec2f, px: f32) -> vec3f {
  let near = 1.0 - smoothstep(0.045, 0.14, px);
  if (near <= 0.0) { return vec3f(0.0); }
  var g = vec3f(0.0);
  // (how long one of its waves is: 5 cm, and no less than three pixels)
  let wave = max(0.05, 3.0 * px);
  for (var k = 0; k < 3; k++) {
    let size = 0.33 + 0.145 * f32(k);
    let turn = vec2f(0.8 + 0.1 * f32(k), 0.6 - 0.15 * f32(k)) / length(vec2f(0.8 + 0.1 * f32(k), 0.6 - 0.15 * f32(k)));
    let p = vec2f(xz.x * turn.x + xz.y * turn.y, xz.y * turn.x - xz.x * turn.y);
    let q = p / size + f32(k) * 17.3;
    let c = floor(q);
    let t = u.time * 1.4 + dropHash(vec3i(vec2i(c), k)).x;
    let h = dropHash(vec3i(vec2i(c), i32(t) * 3 + k + 7));
    if (h.z > 0.2 + 1.2 * accra.air.y) { continue; }
    let d = (q - c - (0.32 + 0.36 * h.xy)) * size;
    let r = length(d);
    let age = fract(t);
    // (none past its own cell: it has died by there)
    let ends = 1.0 - smoothstep(0.22, 0.32, r / size);
    let behind = (age * 0.36 * size + 0.01 - r) / wave;
    let ring = sin(6.2832 * behind) * smoothstep(-0.5, 0.0, behind) * exp(-max(behind, 0.0) * 0.9) * (1.0 - age) * (1.0 - age);
    let dir = d / max(r, 1e-3);
    g += vec3f(vec2f(dir.x * turn.x - dir.y * turn.y, dir.x * turn.y + dir.y * turn.x) * (ring * 1.5 * ends), 0.0);
    // the spout: white for a tenth of a second, a bead wide
    // (a bead in a torn little crown: one drop in three is big enough to throw one)
    if (h.x < 0.35 && age < 0.2) {
      let foot = max(0.0045 + 0.004 * h.y, 0.55 * px);
      let crown = abs(r - 0.014 - 0.05 * age) / foot + 0.9 * step(-0.2, sin(atan2(d.y, d.x) * 5.0 + 40.0 * h.y) + sin(atan2(d.y, d.x) * 3.0 + 70.0 * h.x));
      g.z = max(g.z, (1.0 - smoothstep(0.5, 1.1, min(r / foot, crown))) * (1.0 - smoothstep(0.08, 0.2, age)) * clamp(0.008 / foot, 0.2, 1.0) * smoothstep(0.15, 0.5, accra.air.y));
    }
  }
  return g * near;
}
// how white the drops that strike make this pixel (rainRings)
var<private> rainWhite: f32 = 0.0;

// ACCRA: fpx and fpy are dpdx(xz) and dpdy(xz), which gpuocean took in here; the caller takes them now, before it can
// leave early (see fs)
fn surfaceNormal(xz: vec2f, rippleXZ: vec2f, dist: f32, eta: f32, hScale: f32, fpx: vec2f, fpy: vec2f, P: Px, hold: vec3f) -> NormalSample {
  var dPx = vec3f(1.0, 0.0, 0.0);
  var dPz = vec3f(0.0, 0.0, 1.0);
  var varC = 0.0;
  var varP = 0.0;
  // per-pixel sampling footprint in meters; the same band-limited-noise
  // argument as the vertex shader replaces mip filtering with a smooth
  // per-layer attenuation (texels per pixel against the band's wavelength)
  let mpp = length(abs(fpx) + abs(fpy));
  // ACCRA: the footprint is taken per layer, along its travel direction (gpuocean used the isotropic mpp for all).
  // Seen at a grazing angle a pixel is long along the view and narrow across it: a layer travelling across the view
  // still has its waves resolved there, long after one travelling along it has not. With one footprint for all, every
  // layer went out at the same distance and the sea ended in a line; now they go out one after another, the last of
  // them near the horizon.
  var lost = 0.0;
  for (var i = 0; i < i32(u.numLayers); i++) {
    let l = u.layers[i];
    let dir = l.dirScaleAmp.xy;
    let invL = l.dirScaleAmp.z;
    let across = vec2f(-dir.y, dir.x);
    let foot = max(abs(dot(fpx, dir)) + abs(dot(fpy, dir)), FOOT_CROSS * (abs(dot(fpx, across)) + abs(dot(fpy, across))));
    let att = 1.0 - smoothstep(5.0, 14.0, foot * invL * u.hGrad);
    let amp = l.dirScaleAmp.w * att;
    let cAmpP = u.choppiness * l.dirScaleAmp.w * u.dGrad * invL;
    varP += cAmpP * cAmpP;
    lost += (1.0 - att * att) * l.scroll.z * hScale * hScale;
    // ACCRA: a layer that is filtered out altogether added nothing and is no longer fetched (explicit level: the wave
    // field has one mip, and the lookup may then sit behind this branch)
    // (SURF: nor where the wash has none of them: there they are only counted)
    if (SURF > 0.5 && hScale <= 0.001) { let c = u.choppiness * amp * u.dGrad * invL; varC += c * c; continue; }
    if (att > 0.0) {
      let s = textureSampleLevel(waveTex, samp, layerUV(xz, i), 0.0);
      let duvdx = vec2f(dir.x, -dir.y) * invL;
      let duvdz = vec2f(dir.y, dir.x) * invL;
      let grad = vec2f(s.z, s.w) * (u.hGrad * hScale);
      // D is the x-cumsum of h with sign and scale baked into dGrad, so ∂D/∂u = h * dGrad
      let dDdu = u.choppiness * amp * s.x * u.dGrad;
      dPx += vec3f(dir.x * dDdu * duvdx.x, amp * dot(grad, duvdx), dir.y * dDdu * duvdx.x);
      dPz += vec3f(dir.x * dDdu * duvdz.x, amp * dot(grad, duvdz), dir.y * dDdu * duvdz.x);
      let cAmp = u.choppiness * amp * u.dGrad * invL;
      varC += cAmp * cAmp;
    }
  }
  let leanSlope = (eta * eta + 2.0 * eta) / ((1.0 + eta) * (1.0 + eta));
  dPx += vec3f(u.leanX * leanSlope * dPx.y, 0.0, u.leanY * leanSlope * dPx.y);
  dPz += vec3f(u.leanX * leanSlope * dPz.y, 0.0, u.leanY * leanSlope * dPz.y);
  var jac = dPx.x * dPz.z - dPz.x * dPx.z;
  // ACCRA (SURF): the waves the wind raises, see below
  var wind = vec4f(0.0);
  var blow = 1.0;
  if (SURF > 0.5) {
    // (patches no pixel can tell any more are not asked for: their mean)
    if (accra.look.z > 0.0 && P.w < 12.0) { blow = 1.0 + 0.45 * accra.look.z * (rippleGust(xz) - 1.0) * (1.0 - smoothstep(6.0, 12.0, P.w)); }
    var rough = 0.98;
    if (P.w < 14.0) { rough = mix(riffle(xz, P), 0.98, smoothstep(7.0, 14.0, P.w)); }
    wind = windWaves(rippleXZ, hold * vec3f(1.0, rough, rough), P, dist);
  }
  // (as the foam's own window has it: vendor/shaders/foam.wgsl waveSurface)
  if (SURF > 0.5 && dist > 0.8 * u.foamRegion) {
    let f = 0.12 * accra.sheets[1].w * accra.sheets[1].w * accra.sheets[0].w;
    let seen = 1.0 - smoothstep(0.03, 0.12, P.w * accra.sheets[0].z);
    jac += wind.w * mix(0.12, 0.55, smoothstep(0.2, 1.3, eta)) - 0.08 * smoothstep(0.7, 1.7, eta);
    varC += f * seen * seen;
    varP += f;
  }
  let sigma = sqrt(varC);
  let sigmaP = sqrt(varP);
  // Ripples concentrate where the long waves strain the surface: orbital
  // convergence (compression, near crests) with the peak shifted toward the
  // front face. Layers 0-2 are isotropic wind ripples (weak bias); layers 3-5
  // are anisotropic parasitic-capillary ripples following the gravity waves.
  let front = smoothstep(0.0, 0.15, -dPx.y);
  let squeeze = smoothstep(0.0, 0.3, 2.0 - dPx.x - dPz.z);
  let conc = select(front + squeeze, 1.0, SURF > 0.5 && hScale <= 0.001);
  let fade = clamp(1.0 - dist / (150.0 * u.lodScale), 0.0, 1.0);
  let isoScale = mix(1.0, conc, u.rippleBias * 0.4) * fade;
  let anisoScale = mix(1.0, conc, u.rippleBias) * fade;
  // ACCRA: beyond the ripples' range (fade = 0) every term of this loop was multiplied by zero: it is skipped there,
  // and a ripple layer filtered out by the footprint is not fetched either
  // ACCRA (SURF): in place of these six the waves the wind raises (../windsea.wgsl), from the shortest of the layers down to
  // a hand's breadth, a little more of them in a gust and at a crest; and like the layers above, those that a pixel can no
  // longer resolve are not lost but go into the roughness, so nothing ends at a line where they do. (hold: how much of each
  // of their three sheets there is here.) From far off their crests count for the whitecaps too
  // rain: rings opening where the drops land, close by; farther off, a surface beaten rough
  if (MAY_RAIN && accra.air.y > 0.0) {
    let ring = rainRings(rippleXZ, mpp);
    dPx.y += ring.x; dPz.y += ring.y;
    rainWhite = ring.z;
    lost += 0.045 * accra.air.y * smoothstep(0.004, 0.08, mpp);
  }
  if (SURF > 0.5) {
    let w = wind;
    let k = blow * mix(1.0, conc, u.rippleBias * 0.4);
    dPx.y += w.x * k; dPz.y += w.y * k;
    lost += w.z * blow * blow;
  } else
  if (fade > 0.0) {
    for (var i = 0; i < 6; i++) {
      let l = u.capLayers[i];
      let dir = l.dirScaleAmp.xy;
      let invL = l.dirScaleAmp.z;
      let uvc = vec2f(dot(rippleXZ, dir), dot(rippleXZ, vec2f(-dir.y, dir.x))) * invL + l.scroll.xy;
      var s = vec4f(0.0);
      var amp = 0.0;
      if (i < 3) {
        amp = isoScale * l.dirScaleAmp.w * u.capHGrad * (1.0 - smoothstep(5.0, 14.0, mpp * invL * u.capHGrad));
        if (amp != 0.0) { s = textureSampleLevel(capTex, samp, uvc, 0.0); }
      } else {
        amp = anisoScale * l.dirScaleAmp.w * u.hGrad * (1.0 - smoothstep(5.0, 14.0, mpp * invL * u.hGrad));
        if (amp != 0.0) { s = textureSampleLevel(waveTex, samp, uvc, 0.0); }
      }
      let grad = vec2f(s.z, s.w) * amp;
      dPx.y += dot(grad, vec2f(dir.x, -dir.y) * invL);
      dPz.y += dot(grad, vec2f(dir.y, dir.x) * invL);
    }
  }
  var up = cross(dPz, dPx);
  // ACCRA (SURF): (a crest drawn together past the point of folding has no way up: it was a black hole in the water, 23 Dec 2026)
  if (SURF > 0.5) { up.y = max(up.y, 0.3); }
  // (no rougher than this either: past 1 the sun's glint had no answer, and that crest was black too)
  return NormalSample(normalize(up), jac, sigma, sigmaP, select(lost, min(lost, 0.4), SURF > 0.5));
}

// far-foam calibration: extra crest passages counted per foam lifetime
const SWEEP_K: f32 = 1.2;

// ACCRA: the sky the sea reflects when the host supplies the game's (accra.skyTop.w): the game's dome, a gradient from
// its horizon colour to its colour high up with a glow around the sun (src/render/sky.ts), instead of gpuocean's own
// Preetham sky and cloud deck, which is not the sky above this sea. The sun's glitter stays gpuocean's (spec).
fn accraSky(dir: vec3f, s: SkyState) -> vec3f {
  let d = normalize(dir);
  let sky = mix(accra.skyHorizon.rgb, accra.skyTop.rgb, pow(clamp(d.y, 0.0, 1.0), 0.55));
  // (SURF: and low down it glows far to both sides, orange. This is all the sky there is in the new look's water: ../../composite.ts envReflect)
  let low = select(0.0, sunWarmth(s), SURF > 0.5);
  // (by night the moon's glow, as wide, against how light the horizon is)
  let moon = select(0.0, s.nightMix * s.moonLit * max(1.0 - 1.6 * accra.air.w, 0.0) * pow(max(dot(d, s.moonDir), 0.0), 6.0), SURF > 0.5);
  return sky + accra.skyHorizon.rgb * (2.0 * moon) + mix(vec3f(1.0, 0.8, 0.55), vec3f(1.5, 0.62, 0.24), low) * (accra.skyHorizon.w * s.day * (1.0 + low) * pow(max(dot(d, s.sunDir), 0.0), mix(8.0, 3.5, low)));
}

// ACCRA: the surface's frame and, for the game's reflection of its surroundings (src/render/gpuocean/composite.ts
// envSea), what that needs of the surface at the pixel: its normal (x, z), its unresolved roughness and the share of
// it not under foam (premultiplied by that share, in alpha). `fs` is gpuocean's entry, unchanged in what it draws;
// `fs_env` draws the same and writes the second target too (the host's pipelines with two targets).
struct AccraOut {
  @location(0) color: vec4f,
  @location(1) aux: vec4f,
}
// (`front`: seen from the air: the surface's meshes are all laid counterclockwise from above, the breaking wave's too where it hangs over)
@fragment
fn fs(in: VSOut, @builtin(front_facing) front: bool) -> @location(0) vec4f {
  return fsMain(in, front).color;
}
@fragment
fn fs_env(in: VSOut, @builtin(front_facing) front: bool) -> AccraOut {
  return fsMain(in, front);
}

// ACCRA: the bed's colour, the host's: over the sea's last half metre of depth it goes to the wet sand of the game's
// beach, which the wash runs over (`ty`: the bed's height against the sea's level)
fn accraBedCol(calm: f32, ty: f32) -> vec3f {
  // (SURF: the host's own sand there, damp by the waterline and pale from knee-deep: water/bedGlsl.ts seaBedCol)
  if (SURF > 0.5) { return mix(accra.bedColor.rgb * mix(vec3f(0.58, 0.518, 0.475), vec3f(1.0), smoothstep(0.0, 0.6, -ty)), accra.calmBed.rgb, calm); }
  let beach = select(smoothstep(-0.75, -0.1, ty), 0.0, MAY_POND && accra.levelRect.w > 0.5);
  return mix(accra.bedColor.rgb * mix(vec3f(1.0), vec3f(0.62, 0.53, 0.47), beach), accra.calmBed.rgb, calm);
}

// ACCRA (SURF): the surface from in the water. The host lays the water between it and the eye (../../composite.ts, by how far off it
// is: alpha, 2 and over), so this is only what comes through it and off it, there. gpuocean told the two sides apart by the view's own
// slope, a soft band the whole width of the picture that no wave had a part in (Kobina, 23 Dec 2026: "the water line ... is either broken
// or need an upgrade"); here they are the two sides of the water's own mesh, cut by the near plane (host.ts PORT).
// how near the surface the eye is when the near plane may dip into it (m; the wind's waves are not in u.camDepth)
const EYE_NEAR: f32 = -0.95;
// what the water itself gives along a ray of `t` m from just under the surface (composite.ts waterLight)
fn waterGives(dir: vec3f, t: f32) -> vec3f {
  let k = max(1.0 - accra.under.w * dir.y, 0.05);
  return accra.under.rgb / k * (1.0 - exp(-accra.underSigma.rgb * (k * t)));
}
// up: the surface's normal, v: to the eye, lost: the slopes a pixel cannot tell, foam: how much lies on it
fn fromBelow(in: VSOut, up: vec3f, v: vec3f, dist: f32, lost: f32, ty: f32, foam: f32, way: vec2f, P: Px, SKY: SkyState) -> AccraOut {
  let to = -v;
  let c = clamp(dot(to, up), 0.0, 1.0);
  // the square of the slant it has out in the air: past 1 nothing gets out, and it is a mirror of the water below. All of the sky lies in
  // a window round the zenith, its rim torn by every wave (and blurred by those too small to see)
  let s2 = 1.7769 * (1.0 - c * c);
  let soft = 0.04 + 1.3 * sqrt(lost);
  let ca = sqrt(max(1.0 - s2, 0.0));
  let gone = 1.0 - ca;
  let open = 0.98 * (1.0 - smoothstep(1.0 - soft, 1.0 + soft, s2)) * (1.0 - gone * gone * gone * gone * gone);
  let light = mix(vec3f(1.0), sunTint(SKY), 0.6 * accra.air.x) * sunLevel(SKY);
  var col = vec3f(0.0);
  if (open > 0.002) {
    let out = to * 1.333 - up * (1.333 * c - ca);
    let d = normalize(vec3f(out.x, max(out.y, 0.03), out.z));
    var sky = accraSky(d, SKY);
    let grey = dot(sky, vec3f(0.25, 0.6, 0.15));
    sky = mix(vec3f(0.94, 0.98, 1.04) * grey * 0.8, sky, accra.air.x);
    if (accra.air.w > 0.0) { sky = mix(sky, vec3f(1.0, 1.0, 1.01) * (dot(accra.skyHorizon.rgb, vec3f(0.25, 0.6, 0.15)) * mix(0.7, 1.3, accra.air.x)), 0.5 * cloudsIn(d, 0.0)); }
    // (an eye in the water is used to less light than one in the air, and to its colour: what comes through is the brightest thing there,
    // but not paper white)
    sky *= vec3f(0.98, 1.28, 1.36);
    // (the sun through it: it gathers in the backs of the waves)
    let s = max(dot(d, SKY.sunDir), 0.0);
    sky += sunTint(SKY) * (SKY.day * accra.air.x * accra.air.x * select(1.0, max(1.0 - 3.0 * accra.air.y, 0.0), MAY_RAIN) * (pow(s, 700.0) * 26.0 + pow(s, 60.0) * 1.6));
    col = sky * open;
  }
  let R = normalize(vec3f(to.x, 0.0, to.z) - up * (2.0 * c) + vec3f(0.0, to.y, 0.0));
  let down = max(-R.y, 0.06);
  let t = min(max(in.world.y - ty, 0.1) / down, 300.0);
  // (its sand as it lies under water: damp and brown it is only where the air gets to it)
  let floor = accraBedCol(in.calm, min(ty, -0.8)) * light * (1.5 * exp(accra.under.w * accra.underSigma.rgb * min(ty, 0.0)));
  col += (1.0 - open) * (waterGives(vec3f(R.x, -down, R.z), t) + floor * exp(-accra.underSigma.rgb * t));
  if (foam > 0.03) {
    // foam from under it: the day comes through it, and it is brighter than the mirror and duller than the window
    var I: Lit;
    I.L = vec3f(0.0, 1.0, 0.0);
    I.V = up;
    I.sun = light;
    I.sky = light;
    I.mirror = vec3f(0.0);
    let f = whitecap(in.gridXZ, way, foam, P, up, I);
    col = mix(col, light * vec3f(0.17, 0.33, 0.35), 0.92 * f.hide * u.opacity * (1.0 - in.calm));
  }
  // (its alpha: under 0, and by how far off it is: composite.ts. In a half float's steps by 2, as it was, that went by three hand's breadths at three
  // metres, and a boat's side stood in the water's underside like a saw: Kobina, 23 Dec 2026)
  return AccraOut(vec4f(max(col, vec3f(0.0)), -(4.0 + 64.0 * min(dist, 1000.0))), vec4f(0.0));
}

// ACCRA: gpuocean's `fs`, its returns made AccraOut
fn fsMain(in: VSOut, front: bool) -> AccraOut {
  if (CUT > 0.5 && in.cut > 0.0) {
    discard;
  }
  // ACCRA (SURF): (where on the wash it is; far out to sea where the mesh is not the wash's)
  let stX = select(in.st.x, -1000.0, MESH == 0.0 || MESH > 1.5);
  // ACCRA: The grid runs on over the land wherever a cell holds some water (most of all inland, where it follows
  // rivers with cells far wider than they are), and what it draws there comes to nothing: the coverage at the end of
  // this function is zero where the ground stands clear of the water. Those fragments leave here. WGSL takes no
  // screen-space derivative after a return that not every fragment makes, so the ones this function needs are taken
  // first (gpuocean took them where they were used).
  let fpxWave = dpdx(in.waveXZ);
  let fpyWave = dpdy(in.waveXZ);
  let fwWorld = length(fwidth(in.world.xz));
  var P: Px;
  P.x = dpdx(in.world.xz);
  P.y = dpdy(in.world.xz);
  P.w = sqrt(max(abs(P.x.x * P.y.y - P.x.y * P.y.x), 1e-10));
  // ACCRA (SURF): where the sea's own foam lies: on the ribbon by the place itself. The strip before the wash rides up the beach
  // with its foot, many metres at a time: by the strip's own measure the foam was drawn out over all of that into stripes ruled
  // down the beach (23 Dec 2026). And by height as well: laid from straight above, it ran down a wave's face in long teeth
  // (the surf's own height alone: by all of it, a big wave's back out at sea was combed into hair)
  let foamXZ = select(in.gridXZ, mix(in.gridXZ, in.world.xz, smoothstep(-SIM_BAND, 0.8 - SIM_BAND, stX)), SURF > 0.5 && stX > -500.0) + in.seaward * (in.fold.x * SURF);
  // ACCRA (SURF): the surf's own mesh, and how its crest lies: how much farther off the shore a metre along it
  let onSheet = SURF > 0.5 && (MESH > 1.5 || (MESH < 0.0 && stX < -500.0 && in.shoreN.w > 0.0));
  let aslant = select(0.0, in.rode.x, onSheet);
  // (what of its front this is: the thrown lip, 1, and how near its tip, 1 at it; the wall of the hollow under it; and how much of a white
  // edge there is, at the tip and along the crest)
  var lip = 0.0;
  var tipK = 0.0;
  var hollow = 0.0;
  var edged = 0.0;
  if (onSheet && in.sect.y > -0.2 && in.sect.y < 1.0) {
    let r = in.sect.y * SHEET_FRONT;
    let q = in.shoreN.y;
    let flies = in.fold.y * step(0.0, r);
    lip = flies * (1.0 - smoothstep(14.0, 16.5, r));
    tipK = 1.0 - clamp(select((r - SHEET_TOP) / SHEET_UNDER, (SHEET_TOP - r) / SHEET_TOP, r < SHEET_TOP), 0.0, 1.0);
    hollow = flies * smoothstep(0.1, 0.8, q) * smoothstep(9.5, 14.0, r) * (1.0 - smoothstep(17.0, 24.0, r));
    let long = (0.24 + (in.fold.z - 0.24) * clamp(q, 0.0, 1.0)) * in.shoreN.z;
    // (a hand's breadth here and hardly a finger's there: of one width it was a ribbon sewn on)
    // (from afar it was a stroke of white paint across the wave, beside the white water)
    if (lip > 0.0) {
    let w = plateAt(in.world.xz + accra.origin.xy, TURN_B, 7.3, TORN, P).x;
    edged = lip * smoothstep(0.02, 0.3, q) * (1.0 - smoothstep(0.0, 0.05 + 0.42 * w * w * clamp(q, 0.1, 1.2), (1.0 - tipK) * long)) * (1.0 - 0.75 * smoothstep(0.02, 0.09, P.w));
    }
  }
  var PF: Px;
  PF.x = dpdx(foamXZ);
  PF.y = dpdy(foamXZ);
  PF.w = sqrt(max(abs(PF.x.x * PF.y.y - PF.x.y * PF.y.x), 1e-10));
  // ACCRA (SURF): (far out the grid's corners have said what is wanted of the bed: gridVertex)
  let open = SURF > 0.5 && stX < -500.0 && !onSheet;
  var ty = in.fold.y;
  if (!(open && in.rode.y > 0.999)) { ty = terrainHeight(in.world.xz); }
  if (stX < -500.0 && ty >= 0.0) {
    return AccraOut(vec4f(0.0), vec4f(0.0));
  }
  // ACCRA (HULLS): nor inside a boat
  var hullBy = vec3f(9.0, 0.0, -1.0);
  // (where on the picture there can be one: host.ts knows it with the surf only)
  if (HULLS > 0.5 && accra.spray.w > 0.5 && (SURF < 0.5 || (all(in.clip.xy >= accra.hullRect.xy) && all(in.clip.xy <= accra.hullRect.zw)))) {
    hullBy = hullSide(in.world + vec3f(0.0, in.lvl, 0.0), u.cameraPos, vec3f(accra.origin.x, 0.0, accra.origin.y), in.boats);
    if (hullBy.x < 0.0) { return AccraOut(vec4f(0.0), vec4f(0.0)); }
  }
  // ACCRA: the camera in the surface's own frame (see VSOut.lvl); gpuocean read u.cameraPos here and below
  let camPos = u.cameraPos - vec3f(0.0, in.lvl, 0.0);
  let dist = distance(camPos, in.world);
  var sbF = 1.0;
  if (FILM < 0.5) { sbF = simBlend(stX); }
  // ACCRA (SURF): this is its underside (well under water all of it is: a crest drawn so tight that it crosses itself is no hole in it;
  // nor is such a crest an underside where the glass, `up` over the water, is out of the wind's waves: composite.ts `glass`)
  let glassUp = 0.5 * (in.world.y - camPos.y) / max(dist, 0.01) - u.camDepth;
  let below = MAY_PORT && SURF > 0.5 && u.camDepth > EYE_NEAR && ((!front && glassUp < 0.5) || u.camDepth > 1.5);
  // Gravity-wave normal detail follows the geometry, whose height dies
  // across the handover band; sampled in the film's compressed material it
  // would otherwise keep painting shading bumps onto the flat sheet.
  // Ripples instead switch to WORLD-space sampling over the film — wind
  // ripples propagate on their own rather than riding the swash flow, and
  // material sampling would compress them onto the wedge with a step at
  // the junction — so they survive onto the film without artifacts
  // ACCRA (SURF): (and by the height too, as the foam: down a wave's face they were drawn out into hair, 23 Dec 2026)
  let rippleXZ = select(mix(in.gridXZ, in.world.xz, sbF), foamXZ, SURF > 0.5);
  // ACCRA (SURF): the surf at this very pixel, whatever the mesh could hold of it
  var S: Surf;
  S.on = 0.0;
  var chop = 1.0;
  // ACCRA (SURF): the water look drawn here, if any
  var K: Look;
  K.k = 0.0;
  K.foam = 1.0;
  var gOff = 0.0;
  if (FILM < 1.5) { gOff = dot(in.seaward, in.seaward); }
  if (SURF > 0.5 && (sbF < 1.0 || gOff > 0.2)) {
    // (the wash's own sheet: by where it lies now, see ribbonVertex)
    let at = select(in.gridXZ, in.world.xz, stX > -500.0);
    let calmSea = open && gOff <= 0.2 && in.rode.x > 0.999;
    var off = 200.0;
    if (!calmSea) { off = surfOff(at); }
    K = surfLook(in.gridXZ);
    chop = 1.0 - K.calm;
    if (!calmSea) { chop *= surfChop(off); }
    if (gOff > 0.2) {
      // (on the waves' own mesh the crest is known to the row; reckoned from every place by its own depth it wandered, and the
      // roller's heaps were combed into hair)
      if (onSheet) { S = surfOf(at, foamXZ, off, in.calm, true, i32(round(in.shoreN.x)), in.sect.x); S.crest = in.shoreN.w; S.id = accra.waves[clamp(i32(round(in.shoreN.x)), 0, N_WAVES - 1)].z; }
      else { S = surfHere(at, foamXZ, off, in.calm, true); }
      chop *= 1.0 - 0.45 * S.rip;
    }
  }
  // ACCRA (WAKES): the wakes of boats under way: their slope along x and z, their foam, how much air they beat into the water
  var wake = vec4f(0.0);
  if (WAKES > 0.5 && accra.wakes[0].w > 0.5) {
    // (their waves go on in over the bar and lean on the wash; what was beaten white out there is not brought along)
    wake = wakeAt(in.world.xz, P.x, P.y) * (vec4f(1.0) - vec4f(0.45, 0.45, 1.0, 1.0) * sbF);
    // (no propeller stirs evenly: thick here and gone there, in clouds that stay where they were made)
    if (max(wake.z, wake.w) > 0.01) {
      let m = 0.6 * slowAt(foamXZ, 8.3, PF) + 0.4 * plateAt(foamXZ, TURN_B, 3.1, TORN, PF).x;
      let m1 = smoothstep(0.15, 0.85, m);
      wake.z *= mix(mix(0.55, 1.45, m1), mix(0.75, 1.1, m1), smoothstep(0.5, 1.0, wake.z));
      wake.w *= mix(0.35, 1.4, smoothstep(0.2, 0.8, m));
    }
  }
  // ACCRA: (and with the share of the waves that sheltered water keeps: gpuocean passed 1.0 - sbF)
  // (SURF: the wind's own waves: the longest are not in sheltered water nor on the wash, the shortest are nearly everywhere)
  let hold = (vec3f(1.0) - vec3f(0.85, 0.5, 0.25) * in.calm) * mix(vec3f(1.0), vec3f(0.0, 0.3, 1.0), sbF) * ((1.0 - 0.8 * K.calm) * (1.0 - 0.7 * min(1.4 * wake.w + 6.0 * length(wake.xy), 1.0)));
  var PR = P;
  if (SURF > 0.5) { PR = PF; }
  let ns = surfaceNormal(in.waveXZ, rippleXZ, dist, max(in.world.y * u.ampInv, 0.0), (1.0 - sbF) * (1.0 - accra.calmLook.z * in.calm) * chop,
                         fpxWave, fpyWave, PR, hold);
  // ACCRA: the water's own colour and the ground under it are the look's (u.sTurbidity, u.chlorophyll * u.sChlorophyll,
  // which gpuocean read directly below) except in sheltered water
  let sTurb = mix(u.sTurbidity, accra.calmLook.x, in.calm);
  let sChl = mix(u.chlorophyll * u.sChlorophyll, accra.calmLook.y, in.calm);
  let bedCol = accraBedCol(in.calm, ty);
  var sigma = waterSigma(sTurb, sChl);
  var hue = waterHue(sTurb, sChl) * 0.16;
  if (SURF > 0.5) { sigma += K.murk; hue = mix(hue, K.col, K.k); }
  var n = ns.n;
  // ACCRA (SURF): its slope, over no less than the pixel
  var rise = 0.0;
  // (and which way the wave itself faces there, without its ripples)
  var big = vec3f(0.0, 1.0, 0.0);
  var boil = vec4f(0.0, 0.0, 1.0, 0.0);
  var which = 0.0;
  let v0 = normalize(camPos - in.world);
  // (looked down on, a face so steep is a line no wider than a hand, and the light that goes about in the wave fills it: lit as a wall it was
  // a dark stroke along every crest from the air, where one sees next to nothing of a wave till it breaks)
  let steep = 1.0 - 0.62 * smoothstep(0.3, 0.7, v0.y);
  if (S.on > 0.0) {
    let e = max(0.12, 0.6 * fwWorld);
    rise = (surfEta(S, e) - surfEta(S, -e)) / (2.0 * e);
    let g = in.seaward / sqrt(gOff);
    // (up the beach from this wave, whose crest lies aslant)
    let to = vec2f(-g.y, g.x) * aslant - g;
    if (onSheet && in.sect.y > 0.0 && in.sect.y < 1.0) {
      // (its front, that stands up and leans over, faces as its mesh does; the ripples lie on it)
      let l = length(to);
      let f = normalize(vec2f(in.sect.z * l * steep, in.sect.w) + vec2f(0.0, 1e-6));
      let b = to / l;
      // (what is drawn up a face so steep is drawn smooth: at their full height the ripples on it were dark hair under the lip, 23 Dec 2026)
      let taut = 1.0 - 0.6 * smoothstep(0.35, 0.9, abs(f.x)) - 0.25 * hollow;
      let r = normalize(vec3f(dot(n.xz, b) * taut, n.y, dot(n.xz, vec2f(-b.y, b.x)) * taut));
      big = vec3f(b.x * f.x, f.y, b.y * f.x);
      let v = vec2f(f.x * r.y + f.y * r.x, f.y * r.y - f.x * r.x);
      n = normalize(vec3f(b.x * v.x - b.y * r.z, v.y, b.y * v.x + b.x * r.z));
      rise = f.x / max(f.y, 0.1);
    } else {
      n = normalize(vec3f(n.x + to.x * rise * steep * n.y, n.y, n.z + to.y * rise * steep * n.y));
      big = normalize(vec3f(to.x * rise * steep, 1.0, to.y * rise * steep));
    }
    // (and the heaps of its broken water: froth.wgsl churn)
    if (S.roll > 0.02) {
      let p = surfRoll(S, foamXZ, g);
      which = castAt(p);
      boil = churn(p, max(S.hp, S.hq), u.sunDir, PF, which);
      let k = S.roll;
      n = normalize(vec3f(n.x + boil.x * k * n.y, n.y, n.z + boil.y * k * n.y));
      boil.z = mix(1.0, boil.z, k);
    }
  }
  // ACCRA (RIPPLE): the rings round whoever wades: their slope here, their foam below
  var ring = vec4f(0.0);
  if (RIPPLE > 0.5) {
    ring = rippleAt(in.world.xz, fwWorld);
    n = normalize(vec3f(n.x - ring.y * n.y, n.y, n.z - ring.z * n.y));
  }
  if (WAKES > 0.5) { n = normalize(vec3f(n.x - wake.x * n.y, n.y, n.z - wake.y * n.y)); }
  // The lower edge sits above the residual softmax offset left on dry sand,
  // which otherwise keeps fresnel and ripple glints alive landward of the film
  let column = max(in.world.y - ty, 0.0);
  let waterM = smoothstep(0.025, 0.09, column);
  // thin columns blend toward the actual terrain normal — a fixed proxy
  // would tilt the wrong way on beaches not facing the mainland's
  // direction, and fresnel at grazing angles amplifies that into a dark
  // sky-reflection rim around the waterline
  // ACCRA: only where the column is thin enough to use it (the result is the same; the terrain here costs three
  // texture taps a call where gpuocean's own cost one)
  // ACCRA (SURF): the wash is a sheet of its own shape, a steep front running up and a thin tail drawn out behind it, which
  // gpuocean lit as if it lay flat: its slope along the way up the beach is the ground's less the column's fall towards the
  // tip over the length the sheet is stretched to here. A thin column takes the beach's own slope the same way (no lookup)
  if (SURF > 0.5) {
    if (sbF > 0.0) {
      let ran = max(in.rode.x, in.rode.y);
      let nose = (washNose(stX + 0.15, ran) - washNose(stX - 0.15, ran)) / 0.3;
      let up = clamp(u.slope + (nose - REST_DEPTH / SIM_SPAN) / max(in.stretch, 0.004), -1.4, 0.3);
      let nWash = normalize(vec3f(-up * in.shoreN.x, 1.0, -up * in.shoreN.y));
      n = normalize(vec3f(n.x + nWash.x * sbF, n.y, n.z + nWash.z * sbF));
      n = normalize(mix(normalize(vec3f(-u.slope * in.shoreN.x, 1.0, -u.slope * in.shoreN.y)), n, mix(1.0, max(waterM, 0.35), sbF)));
    }
  } else
  if (waterM < 0.999) {
    let eT = 0.5;
    let hx = terrainHeight(in.world.xz + vec2f(eT, 0.0)) - terrainHeight(in.world.xz - vec2f(eT, 0.0));
    let hz = terrainHeight(in.world.xz + vec2f(0.0, eT)) - terrainHeight(in.world.xz - vec2f(0.0, eT));
    let nTerr = normalize(vec3f(-hx / (2.0 * eT), 1.0, -hz / (2.0 * eT)));
    n = normalize(mix(nTerr, n, waterM));
  }
  let v = normalize(camPos - in.world);
  let SKY = skyNow; // ACCRA: worked out once a frame (../../skyOnce.wgsl), not here
  // ACCRA: gpuocean turned a normal that faces away from the eye right round (n = -n), which is right from under the
  // water. From above, a far wave's back seen past the pixel's own height was turned upside down with it: the ray into
  // the water then ran along the surface for hundreds of metres and the wave came out black, a scatter of dark dashes to
  // the horizon (23 Dec 2026). There the normal is leaned until it just faces the eye: a face seen edge-on, all mirror.
  let nv = dot(n, v);
  // (SURF: what is turned away from the eye is not seen at all: a nearer face stands before it, one that is turned to the eye. Leaned
  // until they just faced it, all of those were mirrors of the white horizon, and every crest wore a milky veil, 23 Dec 2026)
  if (below) {
    // (its normal stays the water's own, up)
  } else
  if (SURF > 0.5 && v.y > 0.0) {
    // (0.17 kept the mirror under a third of the light at any angle: at the waterline the sea was the same turquoise as from straight above,
    // Kobina, 24 Dec 2026. Looked along, water is a mirror of the sky but for the faces turned to the eye)
    let edge = mix(0.07, 0.03, max(in.calm, sbF));
    n = normalize(n + v * (sqrt(nv * nv + edge * edge) - nv));
  } else
  if (nv < 0.02) { if (v.y < 0.0) { if (nv < 0.0) { n = -n; } } else { n = normalize(n + v * (0.02 - nv)); } }
  // ACCRA: the waves a pixel can no longer resolve are still there, as roughness (ns.lost is their slope variance).
  // gpuocean shaded such water as a flat mirror: full Fresnel at the horizon and a pinpoint of sun. Here the Fresnel
  // term is its mean over the lost slopes (Bruneton et al., "Real-time realistic ocean lighting", 2010) and the
  // glitter's lobe widens with them at constant energy, so far water keeps its colour and the sun's path spreads out
  // towards the horizon instead of stopping where the last wave is filtered away. With nothing lost (ns.lost = 0)
  // both are exactly gpuocean's: pow(1 - cos, 5) and the 600 lobe.
  // (SURF: and no water is a perfect mirror)
  let roughS = sqrt(ns.lost + select(0.0, 0.004, SURF > 0.5));
  var fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(n, v), 0.0), 5.0 * exp(-2.69 * roughS)) / (1.0 + 22.7 * pow(roughS, 1.5));
  // ACCRA (SURF): where the wash runs out it sinks in, here sooner than there: shining patches between dull ones, not one sheet of sky
  if (SURF > 0.5 && sbF > 0.5) {
    if (column < 0.16) {
    let lies = 0.6 * slowAt(in.world.xz, 17.0, P) + 0.4 * plateAt(in.world.xz, TURN_A, 6.1, TORN, P).x;
    fresnel *= mix(1.0, mix(0.3, 1.0, smoothstep(0.36, 0.62, lies)), 1.0 - smoothstep(0.03, 0.16, column));
    }
  }
  // ACCRA (HULLS): a boat's side stands over the water at it: half of the sky is not to be seen from there
  let beside = 1.0 - 0.6 * exp(-hullBy.x * 9.0);
  let r = reflect(-v, n);
  // (SURF: the sheet on the sand is a hand deep and runs over every grain: its glint is wide and mild, not a second sun)
  let specN = 2.0 / (select(0.0033223, 0.0016 + 0.011 * sbF, SURF > 0.5) + ns.lost) - 2.0;
  let specK = (specN + 2.0) / 602.0;
  // Two glitter paths rather than one blended direction: the sun and moon sit
  // on opposite sides of the sky, so interpolating between them would sweep a
  // highlight across the water at dusk that belongs to neither.
  var specSun = mix(8.0, 4.5, sunWarmth(SKY)) * specK * pow(max(dot(r, SKY.sunDir), 0.0), specN) * SKY.day;
  // ACCRA (SURF): (of waves too small to see it comes in flashes; close by the eye every one of them is seen, and the flashes' cells were
  // little squares)
  if (SURF > 0.5 && specSun > 0.002) {
    let glit = smoothstep(6e-4, 4e-3, ns.lost) * smoothstep(0.004, 0.018, P.w) * (1.0 - sbF);
    if (glit > 0.0) { specSun *= mix(1.0, twinkle(in.world.xz, v, P.w * sqrt(max(v.y, 0.0005))), glit); }
  }
  let specMoon = 5.0 * specK * pow(max(dot(r, SKY.moonDir), 0.0), specN) * SKY.nightMix * SKY.moonLit;
  var spec = sunTint(SKY) * (specSun * cloudShade(in.world, SKY) + specMoon);
  // ACCRA (SURF): behind cloud nothing of it is left
  if (SURF > 0.5) {
    let shines = max(accra.air.x - 0.2, 0.0) / 0.8;
    spec *= shines * shines;
    // (and where it rains there is no hole in the cloud over it, however thin the page says the cloud is: it glittered at 60%, 25 Dec 2026)
    if (MAY_RAIN) { spec *= max(1.0 - 3.0 * accra.air.y, 0.0); }
  } else if (MAY_RAIN) { spec *= max(1.0 - 3.0 * accra.air.y, 0.0); }
  let fCenter = vec2f(u.foamCX, u.foamCZ);
  // (ACCRA (SURF): on a wave's front as the rest of its water lies there: from straight above they were white boards standing on it, 24 Dec 2026)
  let fuv = (select(in.gridXZ, foamXZ, onSheet) - fCenter) / (2.0 * u.foamRegion) + 0.5;
  let edgeFade = 1.0 - smoothstep(0.85, 1.0, length(in.gridXZ - fCenter) / u.foamRegion);
  // ACCRA: the buffer is only read inside its window (it was multiplied by edgeFade = 0 outside; one mip level)
  var foamRaw = vec3f(0.0);
  // ACCRA: (and not with the foam hidden: accra.origin.w)
  let foamOn = !MAY_HIDE || accra.origin.w < 0.5;
  if (edgeFade > 0.0 && foamOn && FILM < 0.5 && (SURF < 0.5 || stX < 0.0)) { foamRaw = textureSampleLevel(foamTex, samp, fuv, 0.0).rgb; }
  let foamAcc = foamRaw * edgeFade;
  // Beyond the window the buffer fades out; an instantaneous stand-in from
  // the actual wave field keeps whitecaps alive at any distance. Its
  // coverage is matched to the buffer's steady state analytically instead
  // of by eye: jac - 1 is ~Gaussian, so the probability of crossing the
  // generator's threshold follows from sigmaP, the number of independent
  // crest passages within the foam lifetime amplifies it into the swept
  // coverage, and the current field is then cut at its own quantile of
  // that coverage — the area matches by construction, placed on the most
  // compressed spots. The quantile is taken in the rendered field's sigma,
  // so band attenuation moves the cut instead of thinning distant foam.
  let sigmaR = max(ns.sigma, 1e-4);
  let pGen = 1.0 / (1.0 + exp(-1.702 * (u.foamThreshold - 1.0) / max(ns.sigmaP, 1e-4)));
  let period = 6.2832 / sqrt(9.81 * u.waveK);
  let cover = clamp(1.0 - pow(1.0 - pGen, 1.0 + SWEEP_K * u.foamLife / period), 1e-4, 0.6);
  let zQ = -log(1.0 / cover - 1.0) / 1.702;
  let zNow = (ns.jac - 1.0) / sigmaR;
  let waterGateF = smoothstep(0.0, 0.3, in.world.y - ty);
  let depthF = max(-ty, 0.05);
  let genSurfF = smoothstep(0.55, 0.9, in.world.y / depthF) * smoothstep(0.0, 0.5, depthF) * waterGateF;
  // The stand-in value must keep VARYING across its covered region: the
  // erosion reads it as a pattern threshold, so any plateau (a saturating
  // ramp) paints textureless flat white — the buffer's wakes always carry
  // their decay gradient. A soft exponential saturation only approaches
  // its ceiling, so a gradient survives everywhere; its width follows the
  // z-distribution's conditional tail beyond the quantile, and the
  // visibility level (~0.48) still crosses at the calibrated point, so the
  // matched coverage is untouched.
  let tailW = 1.0 / (1.0 + abs(zQ));
  let farJ = clamp(0.48 + 0.45 * (1.0 - exp((zNow - zQ + 0.28) / tailW)), 0.0, 1.0);
  // ACCRA: the cut above is taken in the rendered field's own sigma, which keeps the whitecaps' coverage constant
  // right up to the distance where the last layer is filtered out, and there they stopped at a line. `resolved` is
  // the share of the breaking measure still rendered; the whitecaps thin out with it (and their mean takes over in
  // the foam mask below), so they fade towards the horizon instead.
  let resolved = clamp(ns.sigma / max(ns.sigmaP, 1e-4), 0.0, 1.0);
  let farR = max(farJ * waterGateF * smoothstep(0.2, 0.75, resolved), genSurfF);
  // From high above, fragments inside the window are still far from the
  // camera: the buffer's wake shapes resolve to speckle while its
  // character differs from the stand-in outside, so the boundary shows.
  // Blend by camera distance as well as by the window edge.
  let bufBlend = edgeFade * (1.0 - smoothstep(u.foamRegion, 2.0 * u.foamRegion, dist));
  var accR = select(0.0, mix(farR, foamRaw.r, bufBlend), foamOn);
  // ACCRA (SURF): the rafts of foam that waves which broke on the shore have left, apart from the whitecaps (those are gpuocean's own)
  var raft = 0.0;
  if (S.on > 0.0 && foamOn) {
    // (the roller is white water, drawn below: the rafts are what earlier waves left)
    var left = S.old;
    if (left > 0.02) {
      // (thick here and gone there: open water stands between its rafts)
      let n = patchAt(foamXZ, 12.0, 19.0, PF);
      left = clamp(left * mix(0.1, 1.6, n), 0.0, 0.76);
    }
    // (it goes over to the wash's own over the metres before the wash begins: ended there, it ended on a line)
    raft = left;
    accR *= chop;
  }
  if (SURF > 0.5) { let k = K.foam * (1.0 - smoothstep(-2.6, 0.0, stX)); accR *= k; raft *= k; }
  if (FILM > 0.5) { accR = 0.0; raft = 0.0; }
  if (RIPPLE > 0.5 && foamOn) { raft = max(raft, ring.w); }
  // ACCRA (HULLS): the water slaps a boat's side and leaves a line of foam there, a hand wide here and none there, never still
  if (hullBy.x < 1.0 && foamOn) {
    let a = slowAt(vec2f(hullBy.y + 0.13 * u.time, 3.1 * floor(hullBy.y * 0.02) + 0.21 * u.time), 5.3, P);
    let b = plateAt(vec2f(hullBy.y - 0.05 * u.time, hullBy.x + 0.09 * u.time), TURN_A, 1.7, TORN, P).x;
    // (under way more of it; and never narrower than two of the frame's pixels, thinner for it: from low down it was a row of dashes)
    let own = 0.02 + 0.55 * smoothstep(0.35, 0.8, a) * mix(0.5, 1.0, b) + 0.35 * min(wake.w + wake.z, 1.0) * mix(0.3, 1.0, b);
    let wide = max(own, 2.5 * P.w);
    raft = max(raft, (1.0 - smoothstep(0.35 * wide, wide, hullBy.x)) * mix(0.4, 0.8, b) * mix(1.0, own / wide, 0.6) * (1.0 - 0.75 * in.calm));
  }
  if (below) { return fromBelow(in, n, v, dist, ns.lost, ty, max(max(accR, wake.z), max(raft, S.roll)), u.layers[0].dirScaleAmp.xy, P, SKY); }
  // ACCRA (SURF): the wash's own foam, and how it lies: known before the bed, on which it throws its shade
  var filmAcc = vec3f(0.0);
  if (stX > -500.0 && foamOn) {
    var b = stX;
    // (SURF: a step of water runs up the wash as far at one column as at the next, and its white was a strip with ruled sides, 24 Dec 2026: it is
    // looked up a pace farther on here and back there, by a noise that lies on the beach)
    if (SURF > 0.5 && b > -2.4) {
      let w = in.world.xz + accra.origin.xy;
      let n = 0.62 * textureSampleLevel(matTex, plates, w / 7.3, TORN, 3.0).a + 0.38 * textureSampleLevel(matTex, plates, w.yx / 2.6, TORN, 2.5).a - 0.5;
      b += 3.4 * n / clamp(in.stretch, 0.17, 1.0) * smoothstep(-2.4, 1.0, b);
    }
    filmAcc = filmFoamAt(b, in.st.y).rgb;
  }
  var frontK = 1.0;
  var filmCover = filmAcc.b + filmAcc.r * 0.8;
  // (the two sheets of it: where each was laid, the share of the second)
  var sheetA = in.world.xz;
  var sheetB = in.world.xz;
  var sheetK = 0.0;
  var filmThin = 1.0;
  if (SURF > 0.5 && (filmCover > 0.01 || (sbF > 0.0 && column < 0.03 && foamOn))) {
    let n1 = slowAt(vec2f(in.fold.z, stX * 0.4), 47.0, P);
    let n2 = slowAt(in.world.xz - in.shoreN.xy * in.rode.x, 11.0, P);
    frontK = 0.45 + 0.75 * n1;
    // (thinner towards the last of the wash's columns, 80 m along the shore each way, and on past them by the place on the shore: ended
    // there, the white edge of the water stopped dead in the middle of the beach, seen from the air, 23 Dec 2026)
    let half = 0.5 * f32(MAIN_COLS - 1);
    let last = (half - abs(in.st.y - half)) * (80.0 / half) + 18.0 * (n2 - 0.5);
    filmAcc.r *= mix(0.62, 1.0, smoothstep(4.0, 42.0, last));
    filmAcc.b *= mix(0.8, 1.0, smoothstep(0.0, 30.0, last));
    // (it wears out over the metre where the surf's own takes over)
    filmCover = min(filmAcc.b * frontK * 0.95 + filmAcc.r * (1.25 * n2 - 0.12), 0.74) * smoothstep(-2.4, -0.2, stX) * in.fold.y;
    // (and its very edge carries a string of bubbles, a hand wide here and a few of them there, for long stretches none)
    if (column < 0.03 && sbF > 0.0) {
      let w1 = plateAt(in.world.xz - in.shoreN.xy * in.rode.x, TURN_B, 1.9, TORN, P).x;
      let deep = 0.0025 + 0.010 * w1 * w1;
      filmCover = max(filmCover, mix(0.2, 0.6, w1) * sbF * in.fold.y * smoothstep(0.0008, 0.002, column) * (1.0 - smoothstep(0.4 * deep, deep, column)) * smoothstep(0.36, 0.62, n1 * 0.4 + n2 * 0.35 + w1 * 0.25 + 0.3 * smoothstep(0.1, 0.8, max(in.rode.x, in.rode.y))));
    }
    filmThin = smoothstep(0.01, 0.09, filmCover);
    let at = accra.foamLook.w;
    // (each comes in over the first third of its time and goes over the first third of the other's: the older it is, the more the
    // running water has drawn it out)
    sheetK = select(smoothstep(0.5, 0.85, fract(at)), 1.0 - smoothstep(0.0, 0.35, fract(at)), fract(at) < 0.5);
    let s0 = floor(at);
    let s1 = floor(at + 0.5);
    sheetA = in.world.xz - in.shoreN.xy * in.rode.x + vec2f(3.71, 1.93) * s0;
    sheetB = in.world.xz - in.shoreN.xy * in.rode.y + vec2f(2.37, 4.19) * s1;
  }
  // Bubble clouds scatter multiply and emerge nearly isotropic (white water);
  // a mild forward lobe remains for thin backlit crests. The film is a sheet
  // too thin to hold a submerged bubble cloud, so the glow fades out there
  // and its foam reads as surface foam only
  let towardSun = max(0.0, -dot(v, u.sunDir));
  // ACCRA (SURF): the bubbles are where this surf's own foam is; those of gpuocean's shore, which breaks its waves by another
  // rule, stood as pale clouds in clear thin water
  let bubbles = select(foamAcc.g, max(foamAcc.g * chop * chop * smoothstep(12.0, 60.0, S.s), 0.3 * S.old * smoothstep(0.3, 1.2, S.d)), S.on > 0.0);
  var sss = u.sssStrength * (0.55 + 0.45 * towardSun * towardSun) * bubbles * (1.0 - sbF);
  // Flat sand bottom seen through the refracted view ray with per-channel
  // Beer-Lambert extinction; +1.4 is the sun-side path per meter of column
  // (refracted solar zenith ~44°)
  let refr = refract(-v, n, 0.752);
  // The grazing-path factor assumes laterally endless water; a grazing ray
  // through the film (e.g. down a bore front) exits the thin sheet almost
  // immediately, so cap its underwater path or the film's edge renders as
  // if seen through meters of water
  let lateral = mix(1.0 / max(-refr.y, 0.05), min(1.0 / max(-refr.y, 0.05), 2.0), sbF);
  let pathLen = column * (lateral + 1.4);
  // ACCRA: (with the bed or the water hidden no bed is seen through it: accra.film.w, accra.origin.z)
  var trans = select(exp(-sigma * pathLen), vec3f(0.0), MAY_HIDE && max(accra.film.w, accra.origin.z) > 0.5);
  // ACCRA (SURF): a wave that stands up is looked into, not down through: the look goes through it to the light behind it, a hand's breadth
  // of water at its top and metres of it lower down; at its foot, where the water turns level, it bends down to the bed before it is
  // through, and so its face goes over into the shallows it stands in with no line between them (Kobina, 23 Dec 2026: "there isn't a proper
  // bend to hit the main water"; a face of one dark colour ended on the pale water along a ruler). `wall`: how much of what is seen here is
  // the wave itself; `through1`: how much water the look goes through in it (m)
  var wall = 0.0;
  var through1 = 9.0;
  // (the lip as far down as it hangs: held to the still sea's level it went dark there, along a ruled line over the water drawn off before it,
  // Kobina, 24 Dec 2026)
  if (S.on > 0.0 && (in.world.y > 0.02 || lip > 0.01)) {
    // (by its own height, the nearest crest's. Told by which way the water slopes, it was half the next wave's on the level top of a gentle
    // swell, which so stood higher than itself: a pale pane with cut edges lay across every swell that passed close by the eye, 23 Dec 2026)
    let own = S.xq < S.xp;
    let high = max(select(S.hp, S.hq, own), 0.1);
    let up = clamp(in.world.y / high, 0.0, 1.0);
    // (as wide as it is there, front and back: a swell far from breaking is metres of water, not glass. Taken as steep as a breaking one it
    // was a stroke of bright paint on the dark sea, seen from 45 m up)
    let far = select(2.4 / max(S.kp, 0.05), 1.6 / max(S.kq, 0.05) + 0.8 / max(S.kb, 0.05), own);
    let thick = mix(high * 0.24 + max(1.9 * high, far) * sqrt(1.0 - up), high * mix(0.36, 0.02, pow(tipK, 0.6)), lip);
    // (by the wave's own slope: by that of the ripples on it the wall ended in a fringe of dark fur, 23 Dec 2026)
    let into = refract(-v, normalize(big + v * max(0.1 - dot(big, v), 0.0)), 0.752);
    through1 = thick / max(length(into.xz), 0.12);
    // (and what is no higher than a knee is no wall. It goes over into the water it stands in slowly, over most of its lower half)
    wall = (1.0 - smoothstep(0.35, 2.4, through1 / max(column / max(-into.y, 0.05), 0.02))) * smoothstep(0.0, 0.35 * high, in.world.y) * smoothstep(0.25, 0.8, high) * (1.0 - sbF);
    // (and from high up one looks down through it like through the rest of the water: with this over it a swell seen from the air was a dark
    // fish, 23 Dec 2026)
    // (and of the wave alone: a ripple on the flat water before it that stood as high as its foot was a dark spot there)
    let near = select(0.8 * S.xp * S.kp, S.xq / max(2.0 * S.hq, 1.2 / max(S.kq, 0.05)), own);
    // (and the look comes out of it again only where its other side falls faster than the look goes down: water bends it to three metres in
    // four and more on the level, to one in four on a face that stands up. A swell has one in ten, and is as deep to look into as the rest)
    let falls = 0.77 * high * select(max(S.kf, S.kp), max(S.kq, S.kb), own);
    let out = smoothstep(0.35, 1.0, falls / max(-into.y / max(length(into.xz), 0.05), 0.1));
    wall = max(wall * out * (1.0 - smoothstep(0.3, 0.62, v.y)) * (1.0 - smoothstep(0.9, 1.6, near)), lip * (1.0 - smoothstep(0.42, 0.72, v.y)));
  }
  let body = 1.0 - wall;
  if (SURF > 0.5) {
    trans *= body;
    // (the bed of a beach with a bar lies at ten metres where the game's own lay at forty, and its pale floor came through as green: the
    // deep water keeps its dark, 23 Dec 2026)
    trans *= 1.0 - smoothstep(5.5, 11.0, -ty);
  }
  // Sampled at the refracted bottom point so the web swims with the surface;
  // defocus fades it with column depth
  let tHit = column * lateral * u.distortionScale;
  let bottomXZ = in.world.xz + refr.xz * tHit;

  // Caustics need some water column to focus in; a centimeters-thin film
  // (or the residual softmax offset on dry sand) must not carry the web
  // ACCRA (SURF): (and none where the waves break and the sheet runs up the sand: Kobina, 22 Dec 2026)
  // (ACCRA (SURF): under cloud the light comes from everywhere, and draws no web)
  let focus = u.causticStrength * select(1.0, smoothstep(0.3, 0.85, accra.air.x), SURF > 0.5) * exp(-column * 0.12) * clamp(1.0 - dist / (120.0 * u.lodScale), 0.0, 1.0) * smoothstep(0.04, 0.25, column)
            * select(1.0, smoothstep(1.0, 2.4, -ty) * accra.air.x, SURF > 0.5);
  // Analytic flat bottom, kept as the fallback wherever the screen-space tap
  // has nothing valid to say
  // The refracted taps below already carry the bed's shadow — they ARE the
  // refraction pass's output. This ANALYTIC FALLBACK does not, and it is what
  // shows wherever a tap is rejected: frame edges, grazing rays, taps landing
  // above water. Left unshadowed, a boulder's shadow flickers back to full
  // brightness along every one of those silhouettes.
  // The footprint comes from in.world.xz rather than bottomXZ, which inherits
  // the ripple normals' wobble and would turn into noise on the shadow edge.
  let fwBed = max(fwWorld, 0.03);
  // ACCRA: all of the bed (the analytic fallback, the two refraction taps) is computed only where the column lets
  // some of it through. Over deep water, most of a sea view, `trans` is zero and it was multiplied away.
  var sand = vec3f(0.0);
  if (max(trans.r, max(trans.g, trans.b)) > 0.003) {
  var bedP = vec3f(bottomXZ.x, in.world.y - column, bottomXZ.y);
  if (SURF > 0.5) {
    // ACCRA (SURF): (the net's place as through level water, and a little of the ripples' bending: with all of it the net was torn to scribbles
    // from a few metres up. As the pass that lays it on the shallows: surfGlsl.ts seaBack)
    let level = refract(-v, vec3f(0.0, 1.0, 0.0), 0.752);
    let there = mix(in.world.xz + level.xz * (column * min(1.0 / max(-level.y, 0.05), 2.0) * u.distortionScale), bottomXZ, 0.15);
    bedP = vec3f(there.x, bedP.y, there.y);
  }
  // ACCRA: (the bed's albedo is the host's, here and in the two places below: gpuocean's was sand, 0.86, 0.78, 0.58)
  var sandA = bedCol * bedLit(bedP, select(focus, 0.0, SURF > 0.5), fwBed);
  if (SURF > 0.5 && focus > 0.0) { let s = sunDirWater(); sandA *= netSeen(bedP.xz + s.xz * (column / max(s.y, 0.2)), column, 0.32 * focus); }
  // ACCRA (SURF): in the shallows the bed is the host's own ground (see `hand` below), farther down this flat floor: no
  // floor pass is drawn for it and nothing is fetched
  sand = sandA;
  if (SURF < 0.5) {
  // Screen-space refraction. The offset is the parallax between where the
  // refracted ray actually lands on the floor and this fragment's own pixel —
  // view-consistent by construction, shrinking with distance through the
  // perspective divide, and scaling with the water column for free because
  // tHit is proportional to it: a centimetres-thin film barely offsets, an 8 m
  // column offsets a lot, with no tuning constant.
  // ACCRA: the refraction target may be smaller than this frame (the host renders it at a fraction of the size), so
  // the pixel's uv comes from the frame's size, not the target's
  let uvSelf = in.clip.xy / accra.frame.xy;
  let hitClip = u.viewProj * vec4f(bottomXZ.x, in.world.y - column + in.lvl, bottomXZ.y, 1.0);
  var uvTap = uvSelf;
  if (hitClip.w > 1e-4) {
    let uvHit = (hitClip.xy / hitClip.w) * vec2f(0.5, -0.5) + 0.5;
    // Near the horizon tHit grows faster than the perspective divide shrinks
    // it, so cap the offset or a grazing tap flies across the frame
    var d = (uvHit - uvSelf) * u.distortionStrength;
    let dl = length(d);
    if (dl > REFR_CLAMP) { d *= REFR_CLAMP / dl; }
    uvTap = uvSelf + d;
  }
  // Explicit LOD: the screen-space uv is discontinuous across ripple detail,
  // and there is a discard earlier in this shader
  let refrBase = textureSampleLevel(refrTex, refrSamp, uvSelf, 0.0);
  // ACCRA: past the frame's edge the bed is taken mirrored: held at the edge (clamp) its last row was drawn out in
  // streaks along the foot of the picture, over shallow water looked down on
  let refrTap = textureSampleLevel(refrTex, refrSamp, vec2f(1.0) - abs(vec2f(1.0) - abs(uvTap)), 0.0);
  // Retreat to the unoffset tap where the offset one landed above water, then
  // to the analytic bottom where even that is invalid
  sand = mix(mix(sandA, refrBase.rgb, refrBase.a), refrTap.rgb, refrTap.a);
  }
  }
  // -v is the ray from the eye toward this fragment
  // ACCRA: (with SURF the underside has been drawn by now: fromBelow)
  let uw = select(underwaterAt(-v, u.camDepth, u.lensR), 0.0, SURF > 0.5);
  // ACCRA (SURF): under cloud the light is the whole sky's: less of it, and without the sun's colour
  let lightTint = mix(vec3f(1.0), sunTint(SKY), 0.6 * select(1.0, accra.air.x, SURF > 0.5));
  // Direct sunlight in the water column fades as the sun drops; the floor
  // stands in for diffuse sky light
  let sunLev = sunLevel(SKY);
  // one shadow lookup per fragment, applied per term below
  let shade = cloudShade(in.world, SKY);
  // Seen from ABOVE, the cone shows as a dimming of the water's own in-scatter
  // along the refracted ray, not of the bed — the bed's share arrives through
  // refrTex and through sandA. Closed form, so this is a handful of ALU on water
  // pixels and one uniform branch when there are no bodies.
  let bedT = column * min(lateral, 8.0);
  let beamS = beamVis(in.world, refr, bedT,
                      sigma.g);
  var water = mix(hue * beamS,
                  sand, trans) * lightTint;
  // ACCRA (SURF): as much of the sun goes into a facet as it is turned to it, and what comes back out shows it: near by, looked down on, this
  // is all there is to see a ripple by (with one light for all of it the water at one's feet was a flat dark sheet, 23 Dec 2026)
  let sunIn = select(-1.0, 1.0, u.sunDir.y > 0.0) * u.sunDir;
  let facet = select(1.0, clamp(1.0 + 0.2 * accra.air.x * (dot(n.xz, sunIn.xz) / max(n.y, 0.3)) / max(sunIn.y, 0.45), 0.5, 1.8), SURF > 0.5);
  water *= facet;
  var lens = 1.0;
  // ACCRA (WAKES): and a boat's waves by as much more: long and low among the wind's own, they are told by one side of each standing in the
  // light and the other out of it (under cloud, by which side is turned to the eye)
  if (WAKES > 0.5) {
    let to = mix(-v0.xz * 0.7, sunIn.xz / max(length(sunIn.xz), 0.25), accra.air.x);
    let s = 9.0 * dot(wake.xy, to);
    lens = 1.0 - 0.62 * s / (1.0 + abs(s));
    water *= lens;
  }
  // ACCRA (SURF): from straight above one looks through to the bright sand; looked along, every wavelet's near side is in its own water and
  // the look goes far through it: the sea is deeper and bluer there, between its strips of sky, and only what stands up thin against the
  // light is as bright as from above (Kobina, 24 Dec 2026: "at the waterline the surface look seems to be the same as the look from straight
  // above. real water is not like that"). Not over the last knee-deep water, whose sand is there to be seen from anywhere
  let along = select(vec3f(1.0), mix(vec3f(1.0), vec3f(0.42, 0.56, 0.66), (1.0 - smoothstep(0.05, 0.5, v0.y)) * smoothstep(0.2, 1.5, -ty) * body), SURF > 0.5);
  water *= along;
  water += vec3f(0.05, 0.45, 0.38) * sss;
  water *= sunLev * mix(1.0, shade, CLOUD_DIRECT_WATER);
  // ACCRA (SURF): the shallows are seen through. gpuocean painted a bed of its own under the water, one flat colour that the
  // game's beach met in a line, with none of its rocks, plants or feet in it. The host has all of those behind this very
  // pixel, so where the still water is no deeper than accra.look.y the water gives here only what is its own (the light it
  // scatters, its mirror, its foam) and in alpha how much it hides; the host lays that over its picture, dimmed by the water
  // under sea level (composite.ts, by the depth it has there). What stands above sea level, a wave's back or the wash on the
  // sand, is known only here: `through` is what still comes through it.
  var through = 0.0;
  // (how full of air the water is: no mirror then)
  var airy = 0.0;
  if (SURF > 0.5) {
    // (looked at along the water the host's picture is of no use: what lies behind the pixel there is a bed far beyond, past
    // the edge of the beach's shelf it was the deep sea's, a navy band ruled along the horizon from eye level; the bent ray
    // comes down a few metres on. There the flat floor of this shader's own stands in, 23 Dec 2026)
    let hand = (1.0 - smoothstep(accra.look.x, accra.look.y, -ty)) * (1.0 - accra.film.w) * (1.0 - uw) * max(smoothstep(0.1, 0.42, v.y), smoothstep(-0.7, -0.1, ty));
    let air = mix(0.55, 1.0, accra.air.x);
    water *= air;
    // (WAKES: water a propeller has been through is full of fine air, and pale from inside)
    if (WAKES > 0.5) { water = mix(water, vec3f(0.17, 0.44, 0.42) * lightTint * (sunLev * air), 0.62 * min(wake.w, 1.0)); }
    if (hand > 0.0) {
      let way = lateral + 1.4;
      let over = max(in.world.y - max(ty, 0.0), 0.0);
      let tOver = exp(-sigma * (over * way) - K.murk * (max(-ty, 0.0) * way)) * body;
      var own = (hue * lightTint * (1.0 - trans) + vec3f(0.05, 0.45, 0.38) * sss) * (sunLev * air * mix(1.0, shade, CLOUD_DIRECT_WATER));
      // (a look's net of light, laid on the host's ground: only the light it adds)
      if (K.net > 0.01) {
        let floor = vec3f(bottomXZ.x, in.world.y - column, bottomXZ.y);
        let on = K.net * exp(-column * 0.12) * clamp(1.0 - dist / (120.0 * u.lodScale), 0.0, 1.0) * smoothstep(0.04, 0.25, column);
        own += bedCol * trans * lightTint * (sunLev * air * (bedLit(floor, on, fwBed) - bedLit(floor, 0.0, fwBed)));
      }
      through = hand * tOver.g;
      own *= along;
      // (the water itself is a little milky: what stands on the bed goes pale into the light of the sand round it the deeper it lies. Black on
      // it the grass and the rocks stood there like cut paper, 24 Dec 2026. The floor's own colour, so the sand stays as it is)
      if (dot(sand, vec3f(1.0)) > 0.0) {
        let veil = 1.0 - exp(-0.045 * pathLen);
        own += sand * trans * along * lightTint * (veil * sunLev * air * mix(1.0, shade, CLOUD_DIRECT_WATER));
        through *= 1.0 - veil;
      }
      through *= along.g;
      if (S.on > 0.0 && S.hq > 0.15) {
        // (a wave that stands over it keeps some of the sky from the water at its foot)
        // (from above it is the bed one sees there, and with this over it every crest had a dark line drawn along it)
        let k = S.on * smoothstep(0.15, 0.6, S.hq) * exp(-max(S.xq - 1.1 * S.hq, 0.0) / (1.1 * S.hq)) * smoothstep(0.0, 0.9 * S.hq, S.xq) * (1.0 - smoothstep(0.25, 0.6, v0.y));
        through *= 1.0 - 0.3 * k;
        own *= 1.0 - 0.2 * k;
      }
      // (the foam's shade on the ground under it, a hand's breadth aside of it: what makes it float)
      if (P.w < 0.028 && column > 0.004) {
        let sunward = u.sunDir.xz / max(abs(u.sunDir.y), 0.3) * column;
        let d = bottomXZ - in.world.xz + sunward;
        var s = 0.0;
        if (filmCover > 0.03) {
          s = frothShade(sheetA + d, 1.0 - pow(1.0 - min(filmCover, 0.999), 1.0 - sheetK), P);
          s = 1.0 - (1.0 - s) * (1.0 - frothShade(sheetB + d + vec2f(0.93, 1.41), 1.0 - pow(1.0 - min(filmCover, 0.999), sheetK), P));
          s *= filmThin * mix(0.2, 1.0, smoothstep(0.3, 0.9, filmCover));
        }
        // (a net of foam keeps little of the light from the sand: as dark as a raft's its shade lay on the bed like stains of oil, with hardly
        // any foam to be seen over them, 23 Dec 2026)
        if (raft > 0.03 && S.roll < 0.9) { s = max(s, frothShade(foamXZ + d, raft, PF) * (1.0 - S.roll) * mix(0.15, 1.0, smoothstep(0.3, 0.9, raft))); }
        s *= 0.42 * accra.air.x * (1.0 - smoothstep(0.010, 0.028, P.w)) * (1.0 - smoothstep(0.5, 1.4, column));
        through *= 1.0 - s;
        own *= 1.0 - 0.6 * s;
      }
      // (water full of air is white from inside: pale turquoise where a wave has just broken, in clouds with clear water between them, and
      // under what foam is left. Over all of the surf from side to side it was a veil: no ripple showed on it, no ground through it, and the
      // sea by the shore looked like a sheet of plastic: Kobina, 23 Dec 2026, "sticky water", "the hazy surface")
      // (gone by where the wash begins, which knows nothing of the surf: it ended there on a line)
      var milk = 0.0;
      // (where foam still lies over it, no farther: soft patches of it with nothing on them were clouds drawn in the water, Kobina, 24 Dec 2026)
      if (S.on > 0.0 && raft > 0.04) {
        // (soft, two hands across at the least: the light goes about in it. With the edges of the torn foam on top it was painted like a
        // soldier's cloth)
        let wide = max(0.42 / max(PF.w, 1e-4), 1.0);
        let cloud = 0.55 * slowAt(foamXZ, 17.0, PF) + 0.45 * plateAt(foamXZ, TURN_B, 11.0, TORN, Px(PF.x * wide, PF.y * wide, PF.w * wide)).x;
        milk = (1.0 - smoothstep(-3.0, -0.1, stX)) * smoothstep(0.08, 0.7, column) * smoothstep(0.04, 0.55, raft) * (0.16 + 0.34 * S.airy) * mix(0.55, 1.0, cloud) * mix(0.25, 1.0, body);
      }
      // (and the sheet that runs up the sand is full of it, the more the newer it is, right out to its edge: clear, it was not seen at all
      // from the air, and the sea ended in a soft dark smear with foam lying about on it, 23 Dec 2026)
      // (its edge stands: water lies on wet sand a few millimetres deep or not at all)
      // (from the air: looked along, it is the sky in it that shows, and with this over it the wet beach was one pale haze)
      // (and thin towards its edge, in patches: as thick there as anywhere it was a grey pane with a ruled end, 24 Dec 2026)
      var cloudy = 0.5;
      if (sbF > 0.0) { cloudy = slowAt(in.world.xz - in.shoreN.xy * in.rode.x, 9.0, P); }
      let sheet = sbF * smoothstep(0.0, 0.0025, column) * mix(0.3, 1.0, smoothstep(0.0, 0.055, column + 0.04 * (cloudy - 0.5))) * mix(0.2, 0.55, smoothstep(0.0, 0.9, filmAcc.b + 0.6 * filmAcc.r) * smoothstep(0.1, 0.7, cloudy))
                * mix(0.25, 1.0, smoothstep(0.12, 0.6, v.y));
      let air0 = clamp(max(max(max(milk, 0.7 * min(wake.w, 1.0) * smoothstep(0.1, 0.8, column)), sheet), 0.5 * filmThin * smoothstep(0.1, 0.8, filmCover) * smoothstep(0.12, 0.45, column)), 0.0, 0.8);
      if (air0 > 0.0) {
        airy = air0;
        // (turquoise in the surf, as white water is once it lies under clear; paler on the sand and behind a boat)
        own = mix(own, mix(vec3f(0.29, 0.58, 0.56), vec3f(0.15, 0.55, 0.50), clamp(milk / air0, 0.0, 1.0)) * lightTint * (sunLev * air), air0);
        through *= 1.0 - air0;
      }
      water = mix(water, own, hand);
      // the sand the wash stirs up and carries: the sheet on the beach is never clear, and less so under its foam
      let stir = accra.look.w * max(sbF * 0.35, 1.0 - smoothstep(0.15, 1.1, -ty)) * (0.35 + 0.65 * smoothstep(0.02, 0.4, foamAcc.r + sbF * 0.2)) * mix(0.2, 1.0, body);
      if (stir > 0.0) {
        let tStir = exp(-vec3f(2.0, 2.6, 3.7) * (stir * min(column, 0.8) * way));
        water = water * tStir + vec3f(0.33, 0.27, 0.18) * lightTint * (sunLev * air) * (1.0 - tStir) * hand;
        through *= tStir.g;
      }
    }
  }
  // ACCRA (SURF): the light that comes through a standing wave (see `wall`): the sky's behind it and the sun's, less of the red and then of
  // all of it the more water there is, and what the water itself gives back on the way
  if (wall > 0.0) {
    let day = lightTint * (sunLev * mix(0.55, 1.0, accra.air.x));
    let behind = accraSky(vec3f(-v.x, 0.4 * length(v.xz) + 0.02, -v.z), SKY);
    let k = exp(-vec3f(1.7, 0.52, 0.60) * through1);
    var glow = (behind * 0.72 + day * (0.09 + 0.42 * towardSun * towardSun * towardSun)) * vec3f(0.20, 0.86, 0.74) * k
             + vec3f(0.010, 0.150, 0.138) * day * (1.0 - exp(-0.8 * through1));
    // (the wall of the hollow has the lip over it)
    glow *= (1.0 - 0.42 * hollow) * facet;
    // (the lip itself is glass when it is thrown, and white with air by the time it comes down, in streaks along the way it falls: a dome of
    // glass stood there till the foam covered it)
    if (lip > 0.02 && in.shoreN.y > 0.25) {
      let g1 = in.seaward / sqrt(max(gOff, 1e-4));
      let a1 = vec2f(-g1.y, g1.x);
      let p1 = surfRoll(S, foamXZ, g1);
      let streaks = plateAt(vec2f(dot(p1, a1), 0.24 * dot(p1, g1)), vec2f(1.0, 0.0), 2.1, TORN,
                            Px(vec2f(dot(PF.x, a1), 0.24 * dot(PF.x, g1)), vec2f(dot(PF.y, a1), 0.24 * dot(PF.y, g1)), PF.w)).x;
      let veil = lip * smoothstep(0.25, 1.05, in.shoreN.y) * smoothstep(0.15, 0.75, 0.25 + 0.6 * tipK + 0.7 * (streaks - 0.5));
      glow = mix(glow, vec3f(0.30, 0.62, 0.57) * day * facet, 0.75 * veil);
      airy = max(airy, veil);
    }
    water = mix(water, glow, wall);
    through *= body;
  }
  // ACCRA (WAKES): over pale sand it is the bed that shows, and a wave gathers and spreads the light on it as it does its own: without this a wake
  // was only its foam as soon as it came over the bar
  if (WAKES > 0.5 && through > 0.0) {
    let k = mix(1.0, lens, 0.6 * smoothstep(0.05, 0.6, column));
    water += vec3f(0.25, 0.42, 0.36) * lightTint * (sunLev * mix(0.55, 1.0, accra.air.x) * through * max(k - 1.0, 0.0));
    through *= min(k, 1.0);
  }
  // ACCRA (SURF): under rain the sea has no blue sky to be turquoise by: grey-green, a little darker (fair weather is as it was)
  if (MAY_RAIN && accra.air.y > 0.0) {
    let g = dot(water, vec3f(0.25, 0.6, 0.15));
    water = mix(water, g * vec3f(0.80, 0.97, 0.90), 0.8 * smoothstep(0.03, 0.5, accra.air.y));
    // (and what runs off the land and is stirred up makes it cloudy: the pale sand came up through it as turquoise as on a fair day)
    let murk = 0.86 * smoothstep(0.03, 0.5, accra.air.y) * (1.0 - exp(-1.1 * column));
    water = mix(water, vec3f(0.150, 0.215, 0.195) * lightTint * (sunLev * mix(0.55, 1.0, accra.air.x)), murk * through);
    through *= 1.0 - murk;
  }
  // ACCRA: the reflected sky is the game's where the host provides it (accraSky below)
  var skyR: vec3f;
  // (over unresolved waves the facets that reflect towards the eye tilt towards it: the mean reflection looks higher)
  let rSky = normalize(vec3f(r.x, mix(r.y, abs(r.y) + 0.05, 0.0), r.z) + vec3f(0.0, 1.5 * roughS, 0.0));
  // (SURF: always the host's, so that none of the other is in the program)
  if (SURF > 0.5 || accra.skyTop.w > 0.5) { skyR = accraSky(rSky, SKY); } else { skyR = skyColorRough(rSky, SKY, 16.0); }
  // ACCRA: the editor's reflection switches (accra.frame.z the sky's, .w the sun's glitter; 1 = gpuocean's own):
  // without the sky's the surface shows the water's own colour at every angle. gpuocean had
  // var color = mix(water, skyR, fresnel) + spec;
  // (SURF: under cloud the sky it mirrors is the cloud's)
  if (SURF > 0.5) {
    let grey = dot(skyR, vec3f(0.25, 0.6, 0.15));
    skyR = mix(vec3f(0.94, 0.98, 1.04) * grey * 0.8, skyR, accra.air.x);
    // (and there are clouds in it: a mirror of an empty sky is a sheet of one colour)
    if (accra.air.w > 0.0 && rSky.y > 0.0) {
      let day = dot(accra.skyHorizon.rgb, vec3f(0.25, 0.6, 0.15));
      skyR = mix(skyR, vec3f(1.0, 1.0, 1.01) * (day * mix(0.7, 1.12, accra.air.x)), 0.3 * cloudsIn(rSky, roughS));
    }
  }
  // (SURF: at the foot of a wave that stands up it is the wave that is mirrored, its green face or its white water: with the sky there it
  // stood on the sea like a thing cut out and laid on it, 23 Dec 2026)
  // (`met`: how much of the mirror that is, which the game lays nothing of its own over: composite.ts envReflect)
  var met = 0.85 * hollow;
  if (S.on > 0.0 && S.hq > 0.15 && S.xq > 0.2) {
    let to = dot(r.xz, in.seaward) / sqrt(gOff);
    let up = (in.world.y + r.y * S.xq / max(to, 0.04)) / S.hq;
    let day = lightTint * (sunLev * mix(0.55, 1.0, accra.air.x));
    // (and the farther off it is the softer its edge there: the ripples turn the look by some degrees either way)
    let soft = 0.325 + 0.1 * max(S.xq - 3.0, 0.0) / (max(to, 0.04) * S.hq);
    let its = 0.85 * S.on * smoothstep(0.02, 0.15, to) * (1.0 - smoothstep(0.725 - soft, 0.725 + soft, up)) * smoothstep(0.15, 0.4, S.hq) * smoothstep(0.0, 5.0, S.xp);
    met = max(met, its);
    skyR = mix(skyR, mix(vec3f(0.03, 0.25, 0.23), vec3f(0.70, 0.78, 0.79), S.bq) * day, its);
  }
  // (SURF: in the hollow of a wave it is the lip that is mirrored, not the sky)
  skyR = mix(skyR * beside, water * 0.9, 0.85 * hollow);
  water *= beside;
  var color = mix(water, skyR, fresnel * accra.frame.z) + spec * (accra.frame.w * beside);
  // (what this pixel hides of what lies behind it: all of it but for SURF's shallows)
  var hides = 1.0 - (1.0 - fresnel * accra.frame.z) * through;
  // Dry sand above the runup line: matte, no fresnel reflection or caustics
  let sandMatte = bedCol * lightTint * sunLev
                * mix(1.0, shade, CLOUD_DIRECT_SAND) * dryLit(in.world, n, fwBed);
  // ACCRA: gpuocean blended to its own dry sand here (color = mix(sandMatte, color, waterM)). The beach is the game's
  // terrain, so above sea level a thin column fades out through the alpha at the end instead. Below sea level the
  // game's terrain is sea bed, not sand, so what the swash lays bare on its way back keeps gpuocean's own (wetted).
  // (and inland water has no swash and no sand of its own: its bank is the game's terrain, and its edge is drawn below)
  // (from a hand or two down: over the last of it, up to the waterline, the game's own wet sand shows where the wash has
  // drawn back, the beach running on under the water. Up to the waterline itself the bed was a flat pale strip that
  // ended on the damp sand in a ruled line, 22 Dec 2026)
  let ownSand = select(1.0 - smoothstep(-0.5, -0.18, ty), 0.0, max(accra.levelRect.w, accra.film.w) > 0.5 || SURF > 0.5);
  color = mix(color, mix(sandMatte * 0.8, color, waterM), ownSand);
  // Seen from underneath, the whole sky squeezes into Snell's window — the
  // ~97 degree cone about vertical set by the critical angle — and outside it
  // the surface is a perfect mirror mailing the view back down into the
  // basin. n was already flipped to face the camera above, so it points down
  // into the water here: exactly the inward normal refract() wants.
  // Small ripples the surface carries break the window's rim up; this is the
  // (uw) ripple control, acting only on the submerged view.
  // Guarded on camDepth/lensR, which are UNIFORMS: when the eye is clear of
  // the surface no fragment can be submerged, so this whole branch is skipped
  // rather than paid for on every above-water pixel. Being uniform, the branch
  // may legally contain texture samples with implicit derivatives.
  // The whole window is inside ONE uniform branch on camDepth/lensR: with the
  // eye clear of the surface no fragment can be submerged, so above water this
  // skips a chop sample AND a full cloud march through skyColorRough — the
  // window's sky lookup costs the same as the mirror reflection's, and paying
  // for it on every above-water pixel was most of the deck's cost.
  if (u.camDepth > -u.lensR && SURF < 0.5) {
    let chop = textureSampleLevel(capTex, samp, in.world.xz * 0.8 + vec2f(0.031, -0.019) * u.time, 0.0).zw
             * (0.28 * u.rippleStrength);
    let nUW = normalize(n + vec3f(chop.x, 0.0, chop.y));
    let tRay = refract(-v, nUW, WATER_TO_AIR);
    let tir = dot(tRay, tRay) < 1e-6;
    // The mirrored ray needs a floor hit: march the reflection down to the
    // flat basin and tint it by the path
    let mRay = reflect(-v, nUW);
    let mPath = min((in.world.y + u.seaDepth) / max(-mRay.y, 0.05), 400.0);
    let mirror = mix(waterFogAlong(mRay, u.camDepth, SKY, u.uwTurbidity, u.chlorophyll), sand * lightTint * sunLev,
                     exp(-waterSigma(u.uwTurbidity, u.chlorophyll) * mPath));
    // Fresnel on the air side; at and past the critical angle it saturates to a
    // full mirror, which is what closes the rim of the window
    let cosAir = clamp(dot(tRay, -nUW), 0.0, 1.0);
    let graze = 1.0 - cosAir;
    let fresUp = select(0.02 + 0.98 * (graze * graze) * (graze * graze) * graze, 1.0, tir);
    // skyColor already carries the sun disc, so the window shows the sun on its
    // own; the above-water spec lobe belongs to the other side of the interface
    let underside = mix(skyColorRough(tRay, SKY, 3.0), mirror, fresUp);
    color = mix(color, underside, uw);
  }
  // The foam pattern rides the water (material coords); as the accumulated
  // foam decays the threshold rises, eroding the pattern from its thin parts
  // so patches fragment into clumps before vanishing
  // In the film the fresh channel (rise-smoothed generation = the film's
  // instantaneous compression) drives the front at full strength and the
  // accumulated trail follows at reduced weight; offshore the accumulated
  // foam renders as before
  // The two foam systems live in different material frames — world for
  // wave foam, (band, alongshore) for film foam — so each erodes its own
  // pattern lookup in its own frame and only the resulting MASKS blend.
  // Eroding a single pattern at blended coordinates smears it into
  // streaks across the handover where the frames diverge.
  // ACCRA: the film's foam only on the ribbon (the grid's st is parked far seaward, where it read as zero), and
  // below, a plate only where its coverage can pass the cut: the densest texel is 1, so under a coverage of 0.0435
  // the mask is zero whatever the plate holds. Most of the sea has no foam on it.
  // The dominant wave direction orients the streak shear
  let waveFlow = u.layers[0].dirScaleAmp.xy;
  // Level from the pixel's world footprint against the plate's tile size, so
  // the film's compressed material frame cannot pick a level that shimmers
  let plateLod = max(log2(max(fwWorld / (5.0 * u.noiseScale), 1e-6) * 1024.0), 0.0);
  var patWave = 0.0;
  // ACCRA: (with SURF the whitecaps are drawn from the same plates below)
  if (accR > 0.04 && SURF < 0.5) { patWave = foamPlate(in.gridXZ, waveFlow, accR, plateLod); }
  // The film's material band compresses onto the still-water wedge about
  // 14:1, so sampling the plate at raw band coordinates squashes every bubble
  // by that factor in the rendered image. Converting the band coordinate to
  // world metres with the LOCAL stretch makes the plate isotropic on screen
  // and keeps it anchored to the water rather than to the ground.
  // Clamped because an unclamped factor lets over-compressed filaments thin
  // without bound, which is what the old fixed coarsening was guarding.
  let restStretch = REST_DEPTH / u.slope / SIM_SPAN;
  let bToWorld = clamp(in.stretch, restStretch * 0.6, restStretch * 3.0);
  var patFilm = 0.0;
  if (filmCover > 0.04 && SURF < 0.5) { patFilm = foamPlate(vec2f(stX * bToWorld, colT(in.st.y)), vec2f(1.0, 0.0), filmCover, plateLod); }
  var maskWave = smoothstep(0.0, 0.15, patWave - (1.05 - 1.15 * accR));
  var maskFilm = smoothstep(0.0, 0.15, patFilm - (1.05 - 1.15 * filmCover));
  // ACCRA (SURF): the foam of froth.wgsl: the surf's where the water lies, or riding with the wave whose roller it is in; the wash's
  var foamNew = vec4f(0.0);
  if (SURF > 0.5) {
    maskWave = 0.0;
    maskFilm = 0.0;
    let white = foamWhite(lightTint) * mix(0.45, 1.0, sunLev) * nightWhite(SKY);
    var I: Lit;
    I.L = u.sunDir * select(-1.0, 1.0, u.sunDir.y > 0.0);
    I.V = v;
    I.sun = white * (FOAM_SUN * accra.air.x);
    // (its shaded side has the water's own colour in it: grey, it was mauve on the turquoise)
    // (and on the sand, with hardly any water under it, the sand's: scraps of it lay there blue, 24 Dec 2026)
    I.sky = white * mix(vec3f(0.80, 1.02, 1.03), vec3f(1.0, 0.97, 0.90), sbF * (1.0 - smoothstep(0.02, 0.12, column))) * mix(FOAM_SKY.x, FOAM_SKY.y, accra.air.x);
    I.mirror = skyR;
    // the whitecaps: gpuocean's own, where its waves fold and as long as it keeps their foam
    if (accR > 0.12) {
      let f = whitecap(in.gridXZ, waveFlow, accR, P, n, I);
      let hide = f.hide * u.opacity * (1.0 - in.calm);
      foamNew = vec4f(f.col * hide, hide);
    }
    var rolls = 0.0;
    let g = in.seaward / sqrt(max(gOff, 1e-4));
    var grain = 0.0;
    if (S.on > 0.0 && S.roll > 0.1 && foamOn) {
      // (its own edge is torn smaller than the rafts are, and it has small dark tears all through, drawn out down its front. It goes
      // over to the wash's own foam as the rafts do: ended where the wash's sheet begins, it was cut off along a ruler)
      let p = surfRoll(S, foamXZ, g);
      // (that picture says how long a place keeps its foam: where it is high there is white, not a tear. The other way up its threads, the strings
      // of old foam, were cut through the white, and every patch of it had a line drawn round it, 24 Dec 2026)
      var torn = 1.0 - plateCast(p, TURN_A, 3.1, TORN, PF, which).x;
      // (close by, its edge and its holes are bubbles, not the smooth line of that picture drawn out: it lay on the wave like spilt paint)
      let near = 1.0 - smoothstep(0.006, 0.03, PF.w);
      if (near > 0.0) {
        // (a little of it: cut out of the picture hard, each of its holes wore a white line, and the line a gap round it, 24 Dec 2026)
        let net = photoOne(p / 1.15, 1, 0.0, PF.x / 1.15, PF.y / 1.15).w;
        torn += near * 0.22 * (0.5 - net);
      }
      let q = vec2f(dot(p, vec2f(-SEAWARD.y, SEAWARD.x)), 0.7 * dot(p, SEAWARD) + 0.8 * u.time);
      grain = 1.0 - plateCast(q, vec2f(1.0, 0.0), 1.3, TORN, PF, which).x;
      // (it thins out over a hand or two: all white, then with holes in it, then a net and strings of it, which are froth's to draw)
      rolls = smoothstep(0.0, mix(0.36, 0.5, smoothstep(0.1, 0.8, PF.w)), S.roll * smoothstep(0.3, 2.6, S.s + accra.surf.x / u.slope) - 0.08 - 0.5 * torn - 0.4 * grain * grain)
            * K.foam;
    }
    // (the lip's edge is torn to drops from the moment it is thrown, and the crest carries flecks of white before it goes)
    if (onSheet && foamOn) {
      let flecks = 0.62 * S.lip * smoothstep(-1.1, -0.1, S.st) * (1.0 - smoothstep(0.1, 0.42, abs(in.sect.x) / max(in.shoreN.z, 0.2))) * smoothstep(0.35, 0.7, in.shoreN.z);
      // (and it is white from the moment it comes down, from its edge up)
      let down = lip * smoothstep(0.75, 1.1, in.shoreN.y) * mix(0.25 + 1.0 * tipK * tipK, 0.95, smoothstep(0.02, 0.09, P.w) * smoothstep(0.95, 1.3, in.shoreN.y));
      let e = max(max(1.15 * edged, flecks), down);
      if (e > 0.02) {
        let p = surfRoll(S, foamXZ, g);
        // (and in larger bits the farther it is: of those too small to be seen only the mean is left, and the lip was a slip of paper from the air)
        let bit = clamp(16.0 * P.w, 1.0, 5.0);
        // (its threads blurred away: each hole wore them as a thin white line round it)
        let soft = max(0.05 / max(PF.w, 1e-4), 1.0);
        let a = 1.0 - plateAt(p, TURN_A, 1.9 * bit, TORN, Px(PF.x * soft, PF.y * soft, PF.w)).x;
        let b = 1.0 - plateAt(p.yx, TURN_B, 0.53 * bit, TORN, Px(PF.x.yx, PF.y.yx, PF.w)).x;
        rolls = max(rolls, smoothstep(0.0, 0.2, e - 0.5 * a - 0.34 * b - 0.8 * (1.0 - smoothstep(0.1, 0.6, select(1.0, in.fold.y, lip > 0.02)))) * K.foam);
      }
    }
    // (foam on the lip's under side is lit from above, through it: by the way that faces it came out brown)
    let nw = select(n, normalize(vec3f(n.x, abs(n.y) + 0.3, n.z)), lip > 0.01);
    if (max(raft, rolls) > 0.01) {
      // (in the roller it is no sheet of foam but the white water itself; where that is spent it is thick foam)
      let wild = smoothstep(0.42, 0.95, rolls) * smoothstep(0.3, 0.75, S.roll);
      var f: Froth;
      if (wild < 0.995) { f = froth(foamXZ, foamXZ, 0.0, max(raft, rolls * mix(0.5, 0.93, smoothstep(0.15, 0.7, S.roll))), PF, nw, I); }
      // (its front stands over the water and sees half the sky, the less the lower down: that shade is what gives it its height)
      let low = select(0.0, 1.0 - smoothstep(0.05, 0.75, in.world.y / max(S.hq, 0.1)), S.xq < 1.3 * S.toe && S.xq > 0.0) * S.bq;
      f.col = mix(f.col, whiteWater(nw, boil.z * (1.0 - 0.62 * low), I) * mix(1.04, 0.80, smoothstep(0.35, 0.95, grain)), wild);
      f.hide = max(f.hide, 0.985 * wild);
      foamNew = vec4f(foamNew.rgb * (1.0 - f.hide) + f.col * f.hide, 1.0 - (1.0 - foamNew.a) * (1.0 - f.hide));
    }
    if (MAY_RAIN && rainWhite > 0.02) {
      let a = 0.8 * min(rainWhite, 1.0);
      foamNew = vec4f(foamNew.rgb * (1.0 - a) + lightTint * (0.62 * mix(0.45, 1.0, sunLev)) * a, 1.0 - (1.0 - foamNew.a) * (1.0 - a));
    }
    // (WAKES: solid where it was just beaten up, then a net, then strings of it)
    if (WAKES > 0.5 && wake.z > 0.02) {
      // (right behind her no foam that lies there but the water itself, thrown over and over: as a wave's roller, in smaller heaps, white on top and
      // the milky water between them. All of it white it trailed behind her like a strip of paper, 24 Dec 2026)
      let wild = smoothstep(0.58, 0.95, wake.z);
      var f = froth(foamXZ, foamXZ, 0.0, min(wake.z, mix(0.9, 0.62, wild)), PF, n, I);
      if (wild > 0.0) {
        let b = churn(foamXZ * 1.6, 0.5, u.sunDir, Px(PF.x * 1.6, PF.y * 1.6, PF.w * 1.6), castAt(foamXZ * 1.6));
        let tears = 1.0 - plateAt(foamXZ, TURN_A, 1.3, TORN, PF).x;
        f.col = mix(f.col, whiteWater(normalize(vec3f(n.x + b.x * n.y, n.y, n.z + b.y * n.y)), b.z * b.z, I) * mix(1.04, 0.74, smoothstep(0.35, 0.95, tears)), wild);
        // (pierced everywhere by small holes the water shows through, the finer the nearer it is seen)
        let fine = mix(tears, 1.0 - plateAt(foamXZ, TURN_B, 0.42, TORN, PF).x, 1.0 - smoothstep(0.012, 0.035, P.w));
        f.hide = max(f.hide * mix(1.0, 0.55, wild), 0.92 * smoothstep(0.30, 0.80, 0.60 * wild + 0.9 * (b.w - 0.42) - 0.42 * (0.5 * tears + 0.5 * fine - 0.42)));
      }
      foamNew = vec4f(foamNew.rgb * (1.0 - f.hide) + f.col * f.hide, 1.0 - (1.0 - foamNew.a) * (1.0 - f.hide));
    }
    if (filmCover > 0.01) {
      var f = froth(sheetA, sheetB, sheetK, filmCover, P, n, I);
      // (what the front left behind it is older, and has a little sand in it)
      let old = smoothstep(0.25, 0.0, filmAcc.b) * smoothstep(0.02, 0.3, filmAcc.r) * sbF;
      f.col *= mix(vec3f(1.0), vec3f(0.95, 0.92, 0.86), old);
      f.hide *= filmThin;
      foamNew = vec4f(foamNew.rgb * (1.0 - f.hide) + f.col * f.hide, 1.0 - (1.0 - foamNew.a) * (1.0 - f.hide));
    }
  }
  // The unbroken lip at the swash front: a thin water column carries a bright
  // rim independently of accumulation, gated so a dead-calm film grows none
  let rim = smoothstep(0.25 * u.contactWidth, 0.0, column) * smoothstep(0.02, 0.15, filmAcc.b) * select(1.0, 0.0, SURF > 0.5);
  // the masks are thresholded 0/1 fields, so foam is present when either
  // system says so — a blend would half-fade both across the handover
  // ACCRA: what remains of the whitecaps where they are no longer resolved is their mean, the share of the sea they
  // cover (see `resolved` above)
  // (and sheltered water does not break)
  let foamCaps = select(0.0, min(maskWave + maskFilm + rim + cover * select(1.0, 0.3, SURF > 0.5) * (1.0 - smoothstep(0.2, 0.75, resolved)) * waterGateF, 1.0) * u.opacity
               * (1.0 - in.calm), foamOn);
  // ACCRA (SURF): (the surf's own foam over them)
  let foamMask = 1.0 - (1.0 - foamCaps) * (1.0 - foamNew.a);
  // The mask is a near-binary cut, so at full coverage the dense plate passes
  // everywhere and the raft renders as flat white paint. Feed the plate's own
  // density back in as shading so its bubble structure survives where the
  // threshold has stopped discriminating.
  let patLit = max(patWave * maskWave, patFilm * maskFilm);
  var foamColor = lightTint * mix(0.45, 1.0, sunLev) * mix(1.0, shade, CLOUD_DIRECT_FOAM)
                * (0.72 + 0.22 * max(n.y, 0.0))
                * (0.60 + 0.55 * patLit);
  if (SURF > 0.5) {
    foamColor *= mix(0.6, 1.0, accra.air.x) * nightWhite(SKY);
    if (foamNew.a > 0.0) { foamColor = (foamColor * (foamCaps * (1.0 - foamNew.a)) + foamNew.rgb) / foamMask; }
  }
  color = mix(color, foamColor, foamMask);
  hides = mix(hides, 1.0, foamMask);
  // ACCRA: the water hidden, its foam and what it mirrors are laid over the game's bed by themselves: the share
  // Fresnel reflects covers the ground, and the foam (none of the mirror from under it)
  if (MAY_HIDE && accra.origin.z > 0.5) {
    let edge = select(1.0, 1.0 - smoothstep(-0.08, 0.0, ty), stX < -500.0);
    let up = waterM * (1.0 - uw);
    let f = fresnel * accra.frame.z * up * (1.0 - foamMask);
    let bare = skyR * f + max(spec, vec3f(0.0)) * (accra.frame.w * up * (1.0 - foamMask)) + foamColor * foamMask;
    let m = up * (1.0 - foamMask) * edge;
    return AccraOut(vec4f(bare * edge, (f + foamMask) * edge), vec4f(vec3f(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, min(roughS, 1.0)) * m, m));
  }
  // ACCRA: the game composites this frame into its own HDR scene (src/render/gpuocean/composite.ts), so the shader
  // ends in linear radiance premultiplied by how much water or foam covers the ground. gpuocean went on from here
  // with its aerial perspective, the submerged view's murk, its tonemap (1 - exp(-1.8 c)) and gamma: the haze,
  // exposure and grade are the game's, and its camera stays above the surface.
  var covered = max(max(waterM, foamMask), ownSand);
  // The grid (st.x parked far seaward) is kept a hair above the sand wherever it runs, which gpuocean hid by cutting
  // it at the junction: where it is not cut, the water ends where the ground comes up through sea level.
  if (stX < -500.0) { covered *= 1.0 - smoothstep(-0.08, 0.0, ty); }
  // Inland water ends in a solid edge (Kobina, 18 Oct 2026: "they have this fluffy edge ... can we give them solid
  // edges?"): it covers the ground wholly out to a line accra.shore.z m (the editor's edge offset) inside the game's
  // own water edge, which is accra.shore.x m inside the shore field's zero, smoothed over a pixel. It thinned out over
  // its bed there, wherever the waves left the column thin, and the terrain cut it along ground classes that wander by
  // up to a cell: between the two lay a band of bare bed under a film, frayed at its outer edge. The bed falls away
  // from the game's edge (accraPond), so the water is never thin inside this line.
  if (MAY_POND && accra.levelRect.w > 0.5) {
    let inside = -(accraTap(sdfTex, accra.coastRect, in.world.xz) + accra.shore.x + accra.shore.z);
    covered = clamp(inside / max(0.7 * fwWorld, 0.02) + 0.5, 0.0, 1.0);
  }
  let mirror = covered * (1.0 - foamMask) * select(1.0, (1.0 - 0.7 * foamMask) * (1.0 - 0.6 * airy) * (1.0 - met), SURF > 0.5);
  // ACCRA (SURF): the game knows the sea as a flat sheet, and a boat a long way out stood in front of the wave that hid it: where
  // nothing is seen through the water its share says over 1 how far off it is (a hundredth a metre; composite.ts `behind`)
  var whole = covered * hides;
  if (S.on > 0.0) {
    whole = mix(whole, 1.0, smoothstep(0.2, 0.5, in.world.y) * smoothstep(0.6, 0.9, whole));
    // (of a wave that stands up near by alone: from flat water spray laid over it read as very near, and cut holes in the boats)
    if (whole > 0.998) { whole = select(1.0, 1.0 + 0.01 * dist, dist < 40.0 && in.world.y > 0.25); }
  }
  // (with the eye by the water all of it says so, in another measure: at that height the sea's level says nothing of how far off it is)
  // (HULLS: and what lies behind a boat says which, by powers of four, the nearest boat's the largest: over 0 where nothing is seen through it, under
  // 0 where it is thin, there with its share. So spray laid over it takes neither away. With the eye by the water it is 2 more than its share)
  let hid = hullBy.z >= 0.0 && whole > 0.002;
  if (MAY_PORT && SURF > 0.5 && u.camDepth > EYE_NEAR) { whole = select(min(whole, 1.0) + select(0.0, 2.0, hid), 4.0 + 64.0 * min(dist, 1000.0), whole > 0.998); }
  else if (SURF > 0.5 && hid) { let k = exp2(15.0 - 2.0 * hullBy.z); whole = select(-k * (1.0 + min(whole, 0.985)), 1.5 * k, whole > 0.998); }
  // (the sheet's edge is torn: bits of it are gone, the more the farther it has come down)
  // (till it is down: left whole for the last of its fall it came down as one ruled edge over a dark line, Kobina, 24 Dec 2026)
  if ((MESH < 0.0 || MESH == 3.0) && lip > 0.15 && tipK > 0.62 && in.shoreN.y < 1.25) {
    let p = surfRoll(S, foamXZ, in.seaward / sqrt(max(gOff, 1e-4)));
    let a = 1.0 - plateAt(p, TURN_A, 1.3, TORN, PF).x;
    let b = 1.0 - plateAt(p.yx, TURN_B, 0.41, TORN, Px(PF.x.yx, PF.y.yx, PF.w)).x;
    if (0.6 * a + 0.4 * b > 1.02 - 0.62 * smoothstep(0.62, 1.0, tipK) * smoothstep(0.1, 0.8, in.shoreN.y) * (1.0 - smoothstep(1.05, 1.25, in.shoreN.y))) { discard; }
  }
  return AccraOut(vec4f(max(color, vec3f(0.0)) * covered, whole),
                  vec4f(vec3f(n.x * 0.5 + 0.5, n.z * 0.5 + 0.5, min(roughS, 1.0)) * mirror, mirror));
}

// Land: the same warped grid as the ocean, lifted to the terrain. Where
// the film thins to nothing at the waterline tip the two surfaces meet;
// the shading below matches the water shader's dry-sand branch exactly,
// so the coincident fragments are indistinguishable. Underwater parts
// are simply occluded by the opaque sea surface.
@vertex
fn vs_land(in: VSIn) -> VSOut {
  let wv = warpVertex(in.pos);
  let xz = wv.xy;
  var out: VSOut;
  out.world = vec3f(xz.x, terrainHeight(xz), xz.y);
  out.boats = 0u;
  out.gridXZ = xz;
  out.cut = -1.0;
  out.st = vec2f(-1000.0, 0.0);
  out.waveXZ = xz;
  out.stretch = 1.0;
  out.lvl = accraLevel(xz);
  out.calm = accraCalm(xz);
  out.clip = u.viewProj * vec4f(out.world.x, out.world.y + out.lvl, out.world.z, 1.0);
  // ACCRA: only the sea floor is ever drawn with this (into the refraction target): the land is the game's, and
  // inland the grid is clipped away as in vs_grid. So is the floor too deep to show through the column (45 m passes
  // under 0.2% of the green; the slope term keeps a clipped vertex's neighbours deep too).
  if (accraInland(xz, wv.z) || out.world.y < -45.0 - 0.06 * wv.z) { out.clip = vec4f(0.0, 0.0, 2.0, 1.0); }
  return out;
}

@fragment
fn fs_land(in: VSOut) -> @location(0) vec4f {
  let SKY = skyState(u.sunDir, u.moonDir, u.skyTurbidity, u.skyRayleigh, u.skyIntensity);
  let e = 0.5;
  let hx = terrainHeight(in.gridXZ + vec2f(e, 0.0)) - terrainHeight(in.gridXZ - vec2f(e, 0.0));
  let hz = terrainHeight(in.gridXZ + vec2f(0.0, e)) - terrainHeight(in.gridXZ - vec2f(0.0, e));
  let n = normalize(vec3f(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)));
  let lightTint = mix(vec3f(1.0), sunTint(SKY), 0.6);
  let sunLev = sunLevel(SKY);
  let shade = cloudShade(in.world, SKY);
  let fwL = max(length(fwidth(in.world.xz)), 0.03);
  var color = vec3f(0.86, 0.78, 0.58) * lightTint * sunLev
            * mix(1.0, shade, CLOUD_DIRECT_SAND) * dryLit(in.world, n, fwL);
  let dist = distance(u.cameraPos, in.world);
  let v = normalize(u.cameraPos - in.world);
  // Submerged, this same mesh IS the basin floor: daylight reaches it filtered
  // by the column above, carrying the caustic web the surface focuses. Above
  // the waterline the column is zero and it stays plain lit sand.
  let uw = underwaterAt(-v, u.camDepth, u.lensR);
  let column = max(-in.world.y, 0.0);
  let focus = u.uwCaustics * exp(-column * 0.12) * clamp(1.0 - dist / (120.0 * u.lodScale), 0.0, 1.0);
  // vs_land sets out.gridXZ = xz and out.world.xz = xz, so in.world.xz IS
  // in.gridXZ here and bedLit's web sample matches the previous code exactly.
  let floorLit = bedLit(in.world, focus, fwL);
  let floor = vec3f(0.86, 0.78, 0.58) * floorLit
            * waterAmbient(column, SKY, waterSigma(u.uwTurbidity, u.chlorophyll)) * (0.55 + 0.45 * max(n.y, 0.0));
  color = mix(color, floor, uw);
  let fog = 1.0 - exp(-dist * 3e-5);
  let air = mix(color, skyColorRough(normalize(vec3f(-v.x, 0.02, -v.z)), SKY, 40.0), fog);
  let ext = exp(-waterSigma(u.uwTurbidity, u.chlorophyll) * u.uwFog * dist);
  let beamU = beamVis(u.cameraPos, -v, dist,
                      waterSigma(u.uwTurbidity, u.chlorophyll).g * u.uwFog);
  var murk = waterFogAlong(-v, u.camDepth, SKY, u.uwTurbidity, u.chlorophyll) * beamU;
  if (u.camDepth > -u.lensR) {
    murk += vec3f(0.9, 1.0, 0.95) * suspended(in.world.xz, 1.0 - ext.g) * beamU;
  }
  color = mix(air, color * ext + murk * (1.0 - ext), uw);
  color = 1.0 - exp(-1.8 * color);
  return vec4f(pow(color, vec3f(1.0 / 2.2)), 1.0);
}

// The submerged scene, in linear radiance with no fog, tonemap or gamma, so
// the surface can attenuate it by Beer-Lambert before its own tonemap. It
// reproduces exactly the expression the surface calls `sand`, so at zero
// offset the swap is a visual no-op.
//
// fs_land cannot be reused: its submerged branch is gated on the camera being
// underwater, which is false exactly when refraction is visible.
@fragment
fn fs_land_refract(in: VSOut) -> @location(0) vec4f {
  let column = max(-in.world.y, 0.0);
  // ACCRA: (the camera in the surface's own frame, see VSOut.lvl)
  let dist = distance(u.cameraPos - vec3f(0.0, in.lvl, 0.0), in.world);
  let focus = u.causticStrength * exp(-column * 0.12) * clamp(1.0 - dist / (120.0 * u.lodScale), 0.0, 1.0);
  let fw = max(length(fwidth(in.world.xz)), 0.03);
  // Both bed paths go through bedLit, so "the refracted floor equals the direct
  // floor at zero offset" is guaranteed by construction, not maintained by hand
  let lit = bedLit(in.world, focus, fw);
  // Soft over ~15 cm of terrain height so the mask ramps instead of popping
  let submerged = smoothstep(0.02, 0.15, column);
  return vec4f(accraBedCol(in.calm, in.world.y) * lit, submerged);
}

@fragment
fn fs_wire(in: VSOut) -> @location(0) vec4f {
  if (in.cut > 0.0) {
    discard;
  }
  return vec4f(0.15, 0.85, 0.5, 1.0);
}

// ===========================================================================
// DRAWING THE BODIES
// ===========================================================================
//
// One shared unit-ball mesh, instanced; the transform comes from
// u.bodies[instance_index]. There is deliberately NO per-body vertex data and
// no per-body instance buffer: the array the shadow test reads is the array the
// vertex shader reads, so there is no second copy and nothing to desync.
//
// Two entry points share this vertex shader:
//   fs_body_refract -> the refraction target (linear radiance, no envelope),
//                      sharing the bed's depth buffer so the rock occludes the
//                      sand. This is what makes the rock visible THROUGH the
//                      surface with ZERO changes to the surface shader: its tap
//                      machinery already handles whatever is in refrTex.
//   fs_body         -> the main pass, for a submerged or breaching camera, with
//                      exactly fs_land's fog tail.
// Nothing is blended and nothing is sorted: everything is opaque and
// depth-tested. That is WHY the from-above case resolves to the refracted image
// automatically — the ocean surface is opaque and nearer, so it wins the depth
// test and what you see is its refracted tap.

const ROCK_ALBEDO: vec3f = vec3f(0.30, 0.29, 0.27);

struct BodyIn {
  // unit sphere direction; the mesh is one shared unit ball
  @location(0) dir: vec3f,
}

struct BodyOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) nrm: vec3f,
  // FLAT: the index the shadow test excludes must be exact, not 2.9999
  @location(2) @interpolate(flat) bi: u32,
}

// Low-frequency silhouette roughening. Deliberately low-frequency: the shadow
// test uses the SMOOTH ellipsoid, so a high-frequency silhouette would visibly
// disagree with its own shadow outline. At +-9% over three lobes the
// disagreement is under 20 cm on a 2 m boulder — inside the penumbra the water
// already imposes (SUN_SPREAD_WATER * distance is ~35 cm at 4 m). This is the
// one approximation the analytic route makes; if it ever matters, either drop
// the bump or fold the same hash into bodyRayGap and give up the closed-form
// cone.
fn bodyBump(dir: vec3f, seed: f32) -> f32 {
  let a = sin(dir.x * 3.1 + seed * 1.7) * sin(dir.y * 2.3 - seed * 2.9) * sin(dir.z * 2.7 + seed * 0.7);
  let b = sin(dir.x * 5.7 - seed * 3.3 + dir.z * 4.1);
  return 1.0 + 0.09 * a + 0.05 * b;
}

// Surface point in world METRES relative to the body centre. Because this
// multiplies by the semi-axes, a normal built from finite differences of THIS
// function is already the world normal — no inverse-transpose needed.
fn bodyLocal(dir: vec3f, r: vec3f, seed: f32) -> vec3f {
  return dir * bodyBump(dir, seed) * r;
}

@vertex
fn vs_body(in: BodyIn, @builtin(instance_index) inst: u32) -> BodyOut {
  let b = u.bodies[i32(inst)];
  // semi-axes back out of the reciprocals the shadow test wants
  let r = vec3f(1.0) / max(b.invRadiusSoft.xyz, vec3f(1e-4));
  let seed = f32(inst) * 3.7 + 1.3;
  let d = normalize(in.dir);
  // Tangent frame, robust at the poles. (t1, t2, d) is right-handed
  // (cross(t1, t2) = d), so the cross product below points outward.
  let t0 = select(vec3f(0.0, 1.0, 0.0), vec3f(1.0, 0.0, 0.0), abs(d.y) > 0.9);
  let t1 = normalize(cross(t0, d));
  let t2 = cross(d, t1);
  let eps = 0.03;
  let p0 = bodyLocal(d, r, seed);
  let pu = bodyLocal(normalize(d + t1 * eps), r, seed);
  let pv = bodyLocal(normalize(d + t2 * eps), r, seed);
  var nrm = normalize(cross(pu - p0, pv - p0));
  if (dot(nrm, d) < 0.0) { nrm = -nrm; }
  var out: BodyOut;
  out.world = b.centerR.xyz + p0;
  out.nrm = nrm;
  out.bi = inst;
  out.clip = u.viewProj * vec4f(out.world, 1.0);
  return out;
}

// The body's lit FACTOR — same shape as bedLit's: a share that survives shadow
// (sky fill) plus one that does not (N.L beam, and caustics).
//
// NO LIGHTING ENVELOPE HERE — no sunLevel, no sunTint, no column extinction.
// This is not an oversight, it is the contract the refraction target already
// has: the surface shader multiplies its refrTex tap by `lightTint`, `sunLev`
// and Beer-Lambert AFTER sampling (exactly as it does for fs_land_refract's
// sand), so including them here would apply them twice. fs_body, which has no
// surface above it, applies its own.
//
// `skip` is this body's own instance index. Excluding self BY INDEX is why this
// whole feature has no depth bias: the lit hemisphere is handled exactly by
// N.L, and there is no epsilon anywhere to tune, leak, or peter-pan.
fn bodyLitFactor(p: vec3f, n: vec3f, skip: u32, dist: f32,
                 causticGain: f32, footprint: f32) -> f32 {
  let column = max(-p.y, 0.0);
  let submerged = smoothstep(0.02, 0.15, column);
  // A body breaking the surface transitions from the air beam to the refracted
  // one over the same 13 cm the sand's submerged mask uses.
  let ldir = normalize(mix(normalize(u.sunDir), sunDirWater(), submerged));
  let vis = bodyShadowSkip(p, ldir, SUN_SPREAD_WATER * submerged,
                           max(footprint, 0.03), skip) * cloudShadow(p.xz);
  let nl = max(dot(n, ldir), 0.0);
  // sky fill: a boulder sees roughly the upper hemisphere. Unoccludable, so it
  // is the body's equivalent of BED_SHADOW_FLOOR — same 0.34 base, so a rock
  // and the sand it sits on go into shadow to the same depth.
  let fill = 0.34 + 0.26 * max(n.y, 0.0);
  // Caustics land on the rock's up-facing surfaces exactly as on the sand, and
  // die in shadow with everything else.
  let focus = causticGain * exp(-column * 0.12)
            * clamp(1.0 - dist / (120.0 * u.lodScale), 0.0, 1.0) * submerged;
  return 0.9 * (fill + nl * vis)
       + focus * vis * max(n.y, 0.0) * (1.6 * causticWeb(p.xz) - 0.18);
}

@fragment
fn fs_body_refract(in: BodyOut) -> @location(0) vec4f {
  let dist = distance(u.cameraPos, in.world);
  let v = normalize(u.cameraPos - in.world);
  var n = normalize(in.nrm);
  if (dot(n, v) < 0.0) { n = -n; }
  let fw = max(length(fwidth(in.world.xz)), 0.03);
  let lit = bodyLitFactor(in.world, n, in.bi, dist, u.causticStrength, fw);
  // `a` is the submerged mask the surface uses to reject taps that land above
  // water — the SAME ramp fs_land_refract uses, so a rock breaching the surface
  // hands back to the unoffset tap over the same 13 cm the sand does.
  let column = max(-in.world.y, 0.0);
  return vec4f(ROCK_ALBEDO * lit, smoothstep(0.02, 0.15, column));
}

@fragment
fn fs_body(in: BodyOut) -> @location(0) vec4f {
  let SKY = skyState(u.sunDir, u.moonDir, u.skyTurbidity, u.skyRayleigh, u.skyIntensity);
  let dist = distance(u.cameraPos, in.world);
  let v = normalize(u.cameraPos - in.world);
  var n = normalize(in.nrm);
  if (dot(n, v) < 0.0) { n = -n; }
  let fw = max(length(fwidth(in.world.xz)), 0.03);
  let column = max(-in.world.y, 0.0);
  let submerged = smoothstep(0.02, 0.15, column);
  let lit = bodyLitFactor(in.world, n, in.bi, dist, u.uwCaustics, fw);
  // This path has no surface above it, so it supplies its own envelope: the
  // column's own extinction of the downwelling beam below water, the plain
  // solar level above.
  let lightTint = mix(vec3f(1.0), sunTint(SKY), 0.6);
  let envelope = mix(vec3f(sunLevel(SKY)) * lightTint,
                     waterAmbient(column, SKY, waterSigma(u.uwTurbidity, u.chlorophyll)),
                     submerged);
  var color = ROCK_ALBEDO * lit * envelope;
  // From here on this is fs_land's tail verbatim. Copied rather than shared
  // because fs_land's tail is inlined; if it is ever factored out, factor this
  // with it.
  let uw = underwaterAt(-v, u.camDepth, u.lensR);
  let fog = 1.0 - exp(-dist * 3e-5);
  let air = mix(color, skyColor(normalize(vec3f(-v.x, 0.02, -v.z)), SKY), fog);
  let ext = exp(-waterSigma(u.uwTurbidity, u.chlorophyll) * u.uwFog * dist);
  let beamU = beamVis(u.cameraPos, -v, dist,
                      waterSigma(u.uwTurbidity, u.chlorophyll).g * u.uwFog);
  var murk = waterFogAlong(-v, u.camDepth, SKY, u.uwTurbidity, u.chlorophyll) * beamU;
  if (u.camDepth > -u.lensR) {
    murk += vec3f(0.9, 1.0, 0.95) * suspended(in.world.xz, 1.0 - ext.g) * beamU;
  }
  color = mix(air, color * ext + murk * (1.0 - ext), uw);
  color = 1.0 - exp(-1.8 * color);
  return vec4f(pow(color, vec3f(1.0 / 2.2)), 1.0);
}
