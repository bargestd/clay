// Shared by the ocean surface shader and the foam simulation pass, which bind
// the same uniform buffer and wave-field texture.

struct Layer {
  // xy: direction, z: 1 / tile size, w: amplitude
  dirScaleAmp: vec4f,
  // xy: uv scroll offset
  scroll: vec4f,
}

// --- submerged bodies -------------------------------------------------------
// A small set of analytic ellipsoids. This one array is the SINGLE source of
// truth: the vertex shader that draws them reads it, the sun-visibility test
// reads it, and the mid-water cone reads it. A rock and its shadow therefore
// cannot drift apart the way a mesh and a shadow map can — they are not two
// representations of the same object, they are the same eight floats.
//
// This struct lives in wave_common because Uniforms does. Note the constraint
// that forces every shadow FUNCTION into ocean.wgsl instead: main.js builds the
// foam shaders as `waveCommonCode + foamCode`, with NO atmosphere.wgsl, so
// nothing in this file may reference an atmosphere symbol (SKY_PI, WATER_TO_AIR,
// waterSigma, ...). Only the data lives here.
struct Body {
  // xyz: centre, world metres. w: mean semi-axis in metres — used solely to
  // turn the shadow test's normalized-space gap back into metres for the
  // penumbra width.
  centerR: vec4f,
  // xyz: 1 / semi-axis, i.e. the affine map that takes this ellipsoid to the
  // unit sphere. w: shadow opacity — 1 for rock, < 1 for something the beam
  // partly gets through (a kelp clump), and 0 to disable one body's shadow
  // while still drawing it.
  invRadiusSoft: vec4f,
}

// Must match MAX_BODIES in src/ocean.js AND the literal in the array below.
const MAX_BODIES: i32 = 8;

struct Uniforms {
  viewProj: mat4x4f,
  cameraPos: vec3f,
  time: f32,
  sunDir: vec3f,
  islandArcStep: f32,
  numLayers: f32,
  choppiness: f32,
  dGrad: f32,
  hGrad: f32,
  // world foam window: center follows the camera (snapped to texels);
  // delta is the center's move since last frame in uv units
  foamCX: f32,
  foamCZ: f32,
  foamDX: f32,
  foamDZ: f32,
  layers: array<Layer, 8>,
  capLayers: array<Layer, 6>,
  capHGrad: f32,
  rippleBias: f32,
  sssStrength: f32,
  ampInv: f32,
  seaDepth: f32,
  causticStrength: f32,
  causticScale: f32,
  leanX: f32,
  leanY: f32,
  foamThreshold: f32,
  foamRegion: f32,
  foamDecay: f32,
  foamDecayG: f32,
  foamRise: f32,
  foamLife: f32,
  slope: f32,
  foamDecaySwallow: f32,
  simDt: f32,
  waveK: f32,
  padC: f32,
  // retired: the foam plates carry their own scale via noiseScale
  foamScaleUnused: f32,
  // mainland film window: center z (follows the camera in whole-column
  // steps) and this frame's shift in film-foam buffer rows
  simZBase: f32,
  simZShift: f32,
  // camera's coast arclength, snapped to the ribbon row pitch
  simTCam: f32,
  // Meters the camera sits below the local water surface; negative in air
  camDepth: f32,
  // Camera port radius: the width of the waterline split (waterlineThickness)
  lensR: f32,
  // (uw) group
  uwTurbidity: f32,
  uwFog: f32,
  uwCaustics: f32,
  distortionStrength: f32,
  distortionScale: f32,
  particleDensity: f32,
  rippleStrength: f32,
  // (s) group
  sTurbidity: f32,
  sChlorophyll: f32,
  // (b) group: one value used by both sides
  chlorophyll: f32,
  lodScale: f32,
  // foam plates
  noiseScale: f32,
  noiseSpeed: f32,
  laceLow: f32,
  laceHigh: f32,
  crestStart: f32,
  crestFull: f32,
  opacity: f32,
  crestScale: f32,
  contactWidth: f32,
  streaks: f32,
  shoreWidth: f32,
  lapOvershoot: f32,
  surgeRate: f32,
  // sky model
  skyTurbidity: f32,
  skyRayleigh: f32,
  skyIntensity: f32,
  // must match the lattice the vertex buffer was built with
  warpCell: f32,
  warpLinear: f32,
  // <0 blends across the coverage ramp; 0/1/2 force one plate, 3 the
  // procedural pattern the plates replaced
  plateSel: f32,
  qPad1: f32,
  // vec3f aligns to 16 B, so it starts at float index 200
  moonDir: vec3f,
  // Count of ACTIVE bodies; the array is packed from index 0. Being a uniform,
  // this bounds every body loop as UNIFORM control flow, which is what lets the
  // loops sit in the same shaders as texture samples with implicit derivatives.
  numBodies: f32,
  // literal 8, matching the existing `array<Layer, 8>` style in this file
  bodies: array<Body, 8>,
}

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var waveTex: texture_2d<f32>;

fn layerUV(xz: vec2f, i: i32) -> vec2f {
  let l = u.layers[i];
  let dir = l.dirScaleAmp.xy;
  return vec2f(dot(xz, dir), dot(xz, vec2f(-dir.y, dir.x))) * l.dirScaleAmp.z + l.scroll.xy;
}

// ACCRA: the coast is the game's own, not the authored one (gpuocean baked src/coast.js into a 768 m signed-distance
// texture here, with a straight shore beyond it). Binding 9 is the terrain's coast field: signed distance to its smooth
// waterline in metres, + on land, valid within ~60 m of it and +-4096 with the right sign elsewhere. 13 and 14 are the
// sea bed (m) from the detail and ring heightmaps (land capped at 0.5 m). The rects are in the ocean's local frame
// (world minus accra.origin, which the host moves in whole kilometres to keep coordinates small).
@group(0) @binding(9) var sdfTex: texture_2d<f32>;
@group(0) @binding(13) var bedDetailTex: texture_2d<f32>;
@group(0) @binding(14) var bedRingTex: texture_2d<f32>;
// Inland water (lagoons, the reservoir, rivers) is the same renderer over other textures (accraPond): binding 9 is then
// the distance to the banks, 13 says where there is any water at all (accraInland), and this is the height of the
// water's surface (accraLevel).
@group(0) @binding(17) var levelTex: texture_2d<f32>;
// The sea is not all open sea: 1 where it is sheltered water (a lagoon open to it, a harbour basin), on the detail
// heightmap's grid. See accraCalm.
@group(0) @binding(18) var calmTex: texture_2d<f32>;

// ACCRA: what there may be in this frame, a bit each (../../programs.ts MAY). A pixel's program pays for all that is written in it, asked for or not:
// these, with none of them there, were 1.5 ms of the sea from 30 m up (24 Dec 2026). So the sea has a program for what there is; the
// one with every bit set can draw anything, and each of the others gives the same picture where what it lacks is not there.
override MAY: u32 = 0xffffffffu;
override MAY_PORT: bool = (MAY & 1u) != 0u;   // the eye at the water or in it
override MAY_RAIN: bool = (MAY & 2u) != 0u;
override MAY_DECK: bool = (MAY & 4u) != 0u;   // gpuocean's own clouds
override MAY_LOOKS: bool = (MAY & 8u) != 0u;  // water looks drawn in the editor
override MAY_HIDE: bool = (MAY & 16u) != 0u;  // a part of the sea hidden there
override MAY_BODIES: bool = (MAY & 32u) != 0u; // gpuocean's own rocks
override MAY_POND: bool = (MAY & 64u) != 0u;  // inland water
override MAY_OWN: bool = (MAY & 128u) != 0u;  // a bed drawn in the editor

struct AccraUniforms {
  // x of the west edge, z of the north edge, 1 / texel size, 1 when the texture is there
  coastRect: vec4f,
  detailRect: vec4f,
  ringRect: vec4f,
  // min x, min z, max x, max z
  coastBounds: vec4f,
  detailBounds: vec4f,
  // xy: world xz of the local frame's origin; z, w: 1 where the water, the foam is hidden (the editor's eyes on the
  // Sea's parts; 0, 0 is gpuocean's own)
  origin: vec4f,
  // The stretch of shore where the film and its ribbon are drawn: xy its centre (the coast point nearest the camera),
  // z its radius (0: no film, the camera is far from any beach). Only there does the grid end at the junction. w: 1
  // where the bed under the water is hidden (deep water everywhere)
  film: vec4f,
  // the game's sky, in gpuocean's radiance units: colour high up (w: 1 = the sea reflects this sky rather than
  // gpuocean's own) and at the horizon (w: strength of the glow around the sun)
  skyTop: vec4f,
  skyHorizon: vec4f,
  // xy: size of the surface's frame in pixels (the refraction target may be smaller); z, w: how much of the sky's
  // reflection and of the sun's glitter the surface shows (the editor's switches; 1, 1 is gpuocean's own)
  frame: vec4f,
  // binding 17's rect; w: 1 when the water's surface is at that height (inland water), 0 when it is at sea level
  levelRect: vec4f,
  // inland water. x: how far (m) the water in binding 9 reaches beyond the game's own water edge, y: the slope its bed
  // falls away at from that edge, down to u.seaDepth, z: how far inside that edge the water is drawn (its edge offset)
  shore: vec4f,
  // rgb: albedo of the ground under the water (gpuocean's sand is 0.86, 0.78, 0.58)
  bedColor: vec4f,
  // sheltered water (binding 18). x: its turbidity, y: its chlorophyll, z: the share of the waves it does not have,
  // w: 1 when the texture is there
  calmLook: vec4f,
  // rgb: albedo of the ground under it, w: the first wave that has a strip of the surf's own mesh (../surfMesh.wgsl)
  calmBed: vec4f,
  // The new look (ocean.wgsl SURF; Quality.surf). x, y: the still depths (m) over which the sea hands its bed over to the
  // host, which shows its own ground through the water in the shallows; z: how much the ripples differ from patch to
  // patch; w: how much sand the wash carries
  look: vec4f,
  // the weather over it. x: the share of the sun that reaches the water (1 a clear sky), y: rain, 0 to 1, z: the wind's
  // strength against the sea breeze's (1), w: free
  air: vec4f,
  // xy: the way the wind blows (x, z), zw: how far the wind has carried the ruffled patches (m)
  wind: vec4f,
  // the foam's body. x: how much shows through its thin parts, y: its relief close up, z: its bubbles, w: free
  foamLook: vec4f,
  // the surf (../surf.wgsl). x: the tide (m over the mean sea), y: how much surf there is, z: the seconds between waves,
  // w: how many of `waves` there are
  surf: vec4f,
  // the map of places near the camera: xy its north-west corner, z 1 / its side (1/m), w: whether the surf's own
  // mesh is drawn
  place: vec4f,
  // the waves on their way in, the newest first: seconds since it set out, its height in deep water (m), a number of its
  // own; and in w, one of these a wave: seconds later a metre along x, along z, what is added to that, how much foam
  waves: array<vec4f, 20>,
  // the spray (../surfMesh.wgsl). x: how many drops, y: how many waves have a strip, z: the view's height, 1 / tan(half its
  // angle), w: how many boats are near (../hull.wgsl)
  spray: vec4f,
  // the wind's own short waves (../windsea.wgsl), two of these a sheet: the way its tile lies (cos, sin), 1 / its side (1/m), the mean
  // square of its slopes; where the local frame's origin lies in it (u, v), how many times their own length its waves are, how far its
  // water goes round
  sheets: array<vec4f, 6>,
  // the water seen from in it (../../composite.ts under()): the light it gives back looked along level just under the surface (rgb, this
  // frame's radiance), w: how fast the daylight goes with depth, against what a ray loses; and what a ray loses a metre (rgb)
  under: vec4f,
  underSigma: vec4f,
  // where the wakes' tiles lie (../../wakeRead.wgsl): the corner in the local frame (x, z), 1 / its side, 1 while there is a wake in it
  wakes: array<vec4f, 4>,
  // how finely the surface's meshes are drawn (wasm/accra-sea lod.rs). x: how many pixels a cell is to be (0: every cell there is), y: how
  // many pixels a metre takes a metre off
  lod: vec4f,
  // what of the frame boats can take from the sea or lay foam on, in its pixels: left, top, right, bottom (hull.rs seen)
  hullRect: vec4f,
}
@group(0) @binding(16) var<uniform> accra: AccraUniforms;

// (the shared sampler repeats; these textures must not, so the lookup is clamped to the texel centres)
fn accraTap(tex: texture_2d<f32>, rect: vec4f, xz: vec2f) -> f32 {
  let size = vec2f(textureDimensions(tex, 0));
  let uv = clamp((xz - rect.xy) * rect.z / size, 0.5 / size, 1.0 - 0.5 / size);
  return textureSampleLevel(tex, samp, uv, 0.0).r;
}

fn accraEdge(xz: vec2f, b: vec4f) -> f32 {
  return min(min(xz.x - b.x, b.z - xz.x), min(xz.y - b.y, b.w - xz.y));
}

// the heightmaps as the terrain blends them: the ring outside the detail domain, cross-faded over its last 600 m
fn accraBed(xz: vec2f) -> f32 {
  let eD = accraEdge(xz, accra.detailBounds);
  if (eD >= 600.0) { return accraTap(bedDetailTex, accra.detailRect, xz); }
  let ring = accraTap(bedRingTex, accra.ringRect, xz);
  if (eD <= 0.0) { return ring; }
  return mix(ring, accraTap(bedDetailTex, accra.detailRect, xz), smoothstep(0.0, 600.0, eD));
}

// Whether a grid vertex with cells of `cell` metres has only land around it (itself and four points beyond where its
// neighbours can be): the vertex shaders put such vertices behind the far plane, so the triangles over the city are
// clipped rather than shaded. gpuocean's own land was a beach, hidden under its land mesh.
fn accraInland(xz: vec2f, cell: f32) -> bool {
  // Inland water is the other way round: land with a little water in it, and a channel is narrower than a far cell,
  // so point samples would miss it. Binding 13 is then a pyramid of "any water in this texel" (-1000, else 0.5), read
  // at the level whose texels are as large as the vertex's triangles reach.
  if (MAY_POND && accra.levelRect.w > 0.5) {
    let size = vec2f(textureDimensions(bedDetailTex, 0));
    let lod = clamp(ceil(log2(2.0 * (2.4 * cell + 8.0) * accra.detailRect.z)), 0.0, f32(textureNumLevels(bedDetailTex)) - 1.0);
    let uv = clamp((xz - accra.detailRect.xy) * accra.detailRect.z / size, vec2f(0.0), vec2f(1.0));
    return textureSampleLevel(bedDetailTex, samp, uv, lod).r > 0.45;
  }
  let r = 2.2 * cell + 4.0;
  return accraBed(xz) > 0.45 && accraBed(xz + vec2f(r, 0.0)) > 0.45 && accraBed(xz - vec2f(r, 0.0)) > 0.45
      && accraBed(xz + vec2f(0.0, r)) > 0.45 && accraBed(xz - vec2f(0.0, r)) > 0.45;
}

// Height of the water's surface above sea level: the tide's for the sea (0 without the surf); inland, the terrain's where the nearest water is (the
// pipeline flattened it under every water body, and the game paints it as water there).
fn accraLevel(xz: vec2f) -> f32 {
  if (!MAY_POND || accra.levelRect.w < 0.5) { return accra.surf.x; }
  return accraTap(levelTex, accra.levelRect, xz);
}

// Inland water, as accraSea gives the sea: the distance to the bank, and a bed that lies 0.3 m under the surface out
// to the game's own water edge and shelves from there to the look's depth.
fn accraPond(xz: vec2f) -> vec2f {
  let s = accraTap(sdfTex, accra.coastRect, xz);
  let bed = select(-min(0.3 + max(-s - accra.shore.x, 0.0) * accra.shore.y, u.seaDepth), 0.5, s > 0.0);
  return vec2f(s, bed);
}

// How sheltered the sea is here, 0 to 1: gpuocean's sea is one water, open to the swell everywhere; Accra's has
// lagoons and basins behind the beach that are at sea level too, and are still, silted water.
fn accraCalm(xz: vec2f) -> f32 {
  if (accra.calmLook.w < 0.5) { return 0.0; }
  return accraTap(calmTex, accra.detailRect, xz) * smoothstep(0.0, 300.0, accraEdge(xz, accra.detailBounds));
}

// x: signed distance to the waterline (negative in the sea), y: height of the ground under the sea
fn accraSea(xz: vec2f) -> vec2f {
  if (MAY_POND && accra.levelRect.w > 0.5) { return accraPond(xz); }
  var bed = accraBed(xz);
  // Away from the coast field the heightmap stands in for the distance: the shelf falls 1:50 from 0.3 m at the shore,
  // so in the sea the depth IS the distance offshore; on land only the sign matters.
  var s = select(max(bed / 0.06, 0.5), min((bed + 0.3) / 0.02, -0.5), bed < 0.0);
  let eC = accraEdge(xz, accra.coastBounds);
  if (accra.coastRect.w > 0.5 && eC > 0.0) {
    let dw = accraTap(sdfTex, accra.coastRect, xz);
    let fade = smoothstep(0.0, 300.0, eC);
    // (a lookup next to an unstored texel interpolates towards +-4096: it fades out before it can mislead)
    s = mix(s, dw, (1.0 - smoothstep(55.0, 90.0, abs(dw))) * fade);
    // the terrain's own beach under the water (TerrainSampler coastModel): 1:29 within 20 m, blended out by 45 m; with the
    // surf a real beach's bed (surf.wgsl). x: its height, y: how much of it there is
    let beach = accraBeach(dw, xz);
    bed = mix(bed, beach.x, beach.y * fade);
  }
  // (the water is worked out as if it lay at 0: where the tide has it higher, the ground lies as much lower and the
  // waterline further up the beach)
  return vec2f(s - accra.surf.x / u.slope, bed - accra.surf.x);
}

fn coastSDF(xz: vec2f) -> f32 {
  return accraSea(xz).x;
}

// Beach rising along the landward normal, capped at a flat berm above the waterline. ACCRA: the film's wedge and the
// beach face stay exactly slope * distance, which is what the chain assumes (and the terrain's beach is that slope);
// from 6 to 14 m out the real shelf takes over from gpuocean's flat sea floor at -seaDepth.
fn terrainHeight(xz: vec2f) -> f32 {
  let sea = accraSea(xz);
  let wedge = u.slope * sea.x;
  return min(mix(wedge, min(sea.y, wedge * 0.5), smoothstep(6.0, 14.0, -sea.x)), 3.0);
}

// Heightless film chain state, indexed by (band coordinate b, column):
// x = s-displacement relative to the REST state, y = velocity,
// z = column tip s, w = unused. Columns 0..MAIN_COLS-1 run along the
// mainland (z in ±80); the rest loop around the island (wrapping).
// ACCRA: as whole numbers of 1/1024 m, from 32 m below nothing (wasm/accra-sea chain.rs sent): half the bytes
@group(0) @binding(7) var simTex: texture_2d<u32>;
fn simAt(at: vec2i) -> vec4f { return vec4f(textureLoad(simTex, at, 0)) / 1024.0 - 32.0; }

const SIM_NODES: i32 = 64;
const SIM_COLS: i32 = 256;
const MAIN_COLS: i32 = 160;
const ISLAND_COLS: i32 = 96;
const SIM_SPAN: f32 = 24.0;
// Seaward width of the wave-to-film handover band (also the shore ribbon's
// seaward margin and the open-ocean grid's dive-under ramp)
const SIM_BAND: f32 = 4.0;
// Junction depth: waves hand over to the film at this isobath, and the film
// thickness runs from this value at the junction to zero at the tip, exactly
// canceling the terrain rise so the resting film is the flat sea surface
const REST_DEPTH: f32 = 0.25;

// Band coordinate b (0 at the first node, SIM_SPAN at the tip node) ->
// rest s (normal distance from the static shoreline): the material band
// compresses onto the still-water wedge [-REST_DEPTH/slope, 0]; identity
// outside the band
fn simRestS(b: f32) -> f32 {
  let m = clamp(b, 0.0, SIM_SPAN);
  return -REST_DEPTH / u.slope + b + m * (REST_DEPTH / u.slope / SIM_SPAN - 1.0);
}

// Island columns wrap; mainland columns clamp at their segment
fn wrapCol(col: f32) -> f32 {
  if (col >= f32(MAIN_COLS)) {
    return f32(MAIN_COLS) + fract((col - f32(MAIN_COLS)) / f32(ISLAND_COLS)) * f32(ISLAND_COLS);
  }
  return clamp(col, 0.0, f32(MAIN_COLS - 1));
}

// Approximate alongshore arclength of a column, for material-anchored
// pattern coordinates
fn colT(col: f32) -> f32 {
  if (col < f32(MAIN_COLS)) {
    return u.simZBase + (col / f32(MAIN_COLS - 1) - 0.5) * 160.0;
  }
  return (col - f32(MAIN_COLS)) * u.islandArcStep;
}

fn simState(b: f32, col: f32) -> vec4f {
  let fx = clamp(b / (SIM_SPAN / f32(SIM_NODES - 1)), 0.0, f32(SIM_NODES - 1));
  let c = wrapCol(col);
  let i0 = i32(floor(fx));
  let i1 = min(i0 + 1, SIM_NODES - 1);
  var j0 = i32(floor(c));
  var j1 = j0 + 1;
  if (j0 >= MAIN_COLS) {
    if (j1 >= SIM_COLS) { j1 = MAIN_COLS; }
  } else {
    j1 = min(j1, MAIN_COLS - 1);
  }
  let a = fx - floor(fx);
  let fb = c - floor(c);
  return mix(
    mix(simAt(vec2i(i0, j0)), simAt(vec2i(i1, j0)), a),
    mix(simAt(vec2i(i0, j1)), simAt(vec2i(i1, j1)), a), fb);
}

// Where the chain owns the surface, fading at the alongshore edges. The
// ramp sits SEAWARD of the junction, where the film mapping extrapolates
// as identity plus the driven displacement and so nearly agrees with the
// wave mapping — ramping inside the film would mix the identity mapping
// with the rest-compressed one and fold the mesh over itself. No landward
// fade: the last node keeps its full displacement so the discarded-region
// boundary is exactly the tip polyline.
// No alongshore fade: rows beyond the simulated columns reuse the clamped
// edge column's state instead. A fade would create a zone where the film's
// world position is partially rest-compressed while the wave side still
// renders — world-anchored foam seen through that mixed mapping smears
// into streaks, and the normals kink the same way.
fn simBlend(b: f32) -> f32 {
  return smoothstep(-SIM_BAND, 0.0, b);
}
