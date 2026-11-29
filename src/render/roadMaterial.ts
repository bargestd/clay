// Road materials (M4). Solid road geometry samples three KTX2 texture arrays (albedo, normal, AO/roughness; one layer
// per surface material) with world-space UVs: top projection for roads and sidewalks, side projection for kerbs, walls
// and drains. A second, rotated and rescaled albedo sample blended by low-frequency noise breaks up the tiling.
// UVs are taken relative to a floating origin near the camera (uOrigin) plus per-layer fract() offsets computed in
// double precision, so textures stay crisp 20 km from the frame origin where float32 world UVs would swim.
// Decals (markings, ruts, edge dust, patches, potholes, stains) are procedural and alpha-blended over the surface.
// Open drains cut the terrain with the stencil buffer: the mask writes 1, terrain and road surfaces skip those pixels.
import * as THREE from 'three';
import { loadKtx2 } from './ktx2';
import { grainTexture, NOISE_CELLS, wearNoiseTexture } from './wearNoise';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms, wetPatch } from './materials';
import { GRASS_CANOPY_GLSL, GRASS_GLSL, GRASS_WIND, TURF_MASK_GLSL, grassCanopyLight, turfMask } from './grassGlsl';

/** texture-array layers, mirrored in pipeline/accra_pipeline/textures.py LAYERS and src/gen/roads.ts L */
export const ROAD_LAYERS = ['asphalt', 'asphalt_worn', 'asphalt_light', 'concrete', 'concrete_old', 'pavers', 'laterite', 'gravel', 'concrete_clean', 'laterite_rough', 'ballast'];
/** metres per texture repeat (the earth and gravel scans at about their own size: Poly Haven's are 1.5 to 2 m) */
const TILE = [4.0, 4.0, 1.8, 3.0, 2.6, 1.7, 2.2, 2.0, 3.2, 2.2, 2.0];
/** flat colours (sRGB) until the textures arrive: the textures' mean colours */
const FLAT = [0x3c3c3b, 0x464543, 0x77746f, 0xb4aa95, 0x6c6863, 0x939089, 0xa4613f, 0x807a73, 0xc4c4c2, 0x9a5a3a, 0x4f4e4c];
/** albedo multiplier per layer: tones the CC0 scans towards the reference pass (laterite less saturated) */
const TINT = [0xffffff, 0xffffff, 0xf2f0ec, 0xe8e8e8, 0xffffff, 0xdcdcdc, 0xffffff, 0xe0dcd8, 0xffffff, 0xffffff, 0xffffff];
const NL = TILE.length;
/** the relief of earth and gravel close up (Quality.dirtRelief): metres from the scan's lowest to its highest point,
 *  per layer (0: none) */
const RELIEF_M = [0, 0, 0, 0, 0, 0, 0.035, 0.03, 0, 0.09, 0.03];
const ROT = { c: 0.8, s: 0.6, scale: 0.71 };       // second (anti-tiling) sample: uv2 = R * uv * scale
/** the terrain's grass: its ground-texture layer and metres a repeat (src/render/terrain.ts GROUND_LAYERS, GTILE) */
const GRASS_LAYER = 2, GRASS_TILE = 2.6;

export interface RoadUniforms {
  uAlbedo: { value: THREE.Texture | null };
  uNormal: { value: THREE.Texture | null };
  uOrm: { value: THREE.Texture | null };
  uTex: { value: number };
  uOrigin: { value: THREE.Vector3 };
  uOff: { value: THREE.Vector3[] };      // per layer: fract(Ox / tile), fract(Oz / tile), fract(-Oz / tile)
  uOff2: { value: THREE.Vector2[] };     // per layer: fract of the rotated second sample's origin term
  uTile: { value: number[] };
  uFlat: { value: THREE.Color[] };
  uTint: { value: THREE.Color[] };
  /** seconds, for the heat shimmer */
  uTime: { value: number };
  /** 0..1 strength of the hot-asphalt mirage (daytime) */
  uHeat: { value: number };
  /** road wear's lookups (wearNoise.ts): smooth noise and the exposed aggregate; null when Quality.roadWear is off */
  uWearNoise: { value: THREE.Texture | null };
  uGrainTex: { value: THREE.Texture | null };
  /** the terrain's ground textures (albedo, normal arrays: setRoadGrass), for the roads' grass; 1 once they are in */
  uGrAlb: { value: THREE.Texture | null };
  uGrNrm: { value: THREE.Texture | null };
  uGrOn: { value: number };
  /** the grass layer's origin terms, as uOff and uOff2 are the roads' */
  uGrOff: { value: THREE.Vector3 };
  uGrOff2: { value: THREE.Vector2 };
  /** the relief of earth and gravel (Quality.dirtRelief): metres from the camera at which it has faded out */
  uReliefFar: { value: number };
}

/** `wear`: Quality.roadWear; its lookup textures are made only when it is on (WEAR_TEX_BYTES of GPU memory) */
export function createRoadUniforms(wear = 0): RoadUniforms {
  return {
    uWearNoise: { value: wear > 0 ? wearNoiseTexture() : null }, uGrainTex: { value: wear > 0 ? grainTexture() : null },
    uAlbedo: { value: null }, uNormal: { value: null }, uOrm: { value: null }, uTex: { value: 0 },
    uOrigin: { value: new THREE.Vector3() },
    uOff: { value: TILE.map(() => new THREE.Vector3()) },
    uOff2: { value: TILE.map(() => new THREE.Vector2()) },
    uTile: { value: TILE.slice() },
    uFlat: { value: FLAT.map((c) => new THREE.Color(c)) },
    uTint: { value: TINT.map((c) => new THREE.Color(c)) },
    uTime: { value: 0 },
    uHeat: { value: 1 },
    uGrAlb: { value: null }, uGrNrm: { value: null }, uGrOn: { value: 0 }, uGrOff: { value: new THREE.Vector3() }, uGrOff2: { value: new THREE.Vector2() },
    uReliefFar: { value: 30 },
  };
}

/** the terrain's ground textures, once they are in: the roads' grass (planted medians, the drawn roads' verges and
 *  islands) is the terrain's (Quality.grass) */
export function setRoadGrass(u: RoadUniforms, albedo: THREE.Texture, normal: THREE.Texture): void {
  u.uGrAlb.value = albedo; u.uGrNrm.value = normal; u.uGrOn.value = 1;
}

const fract = (x: number) => x - Math.floor(x);

/** Move the floating UV origin near the camera (call every frame; cheap unless the origin changes). */
export function updateRoadOrigin(u: RoadUniforms, camera: THREE.Camera): void {
  const ox = Math.round(camera.position.x / 512) * 512, oz = Math.round(camera.position.z / 512) * 512;
  const o = u.uOrigin.value;
  if (o.x === ox && o.z === oz) return;
  o.set(ox, 0, oz);
  // top projection uv = (x, -z) / tile; the rotated sample is R * uv * scale with R = [[c, -s], [s, c]]
  for (let k = 0; k < TILE.length; k++) {
    const t = TILE[k], ux = ox / t, uy = -oz / t;
    u.uOff.value[k].set(fract(ux), fract(oz / t), fract(uy));
    u.uOff2.value[k].set(fract((ROT.c * ux - ROT.s * uy) * ROT.scale), fract((ROT.s * ux + ROT.c * uy) * ROT.scale));
  }
  { const t = GRASS_TILE, ux = ox / t, uy = -oz / t;
    u.uGrOff.value.set(fract(ux), fract(oz / t), fract(uy));
    u.uGrOff2.value.set(fract((ROT.c * ux - ROT.s * uy) * ROT.scale), fract((ROT.s * ux + ROT.c * uy) * ROT.scale)); }
}

/** grouted riprap's stones about a point (in stone units): the offset from the nearest stone's middle, its hash, and
 *  how high the face is there (0 in the grout, 1 on a stone's crown) */
const RIPRAP_GLSL = /* glsl */ `
  vec4 rrStone(vec2 p0) {
    // (the point warped a little first: the stones' edges wander, not the straight lines between their middles)
    vec2 p = p0 + (vec2(rnoise(p0 * 1.9 + 3.1), rnoise(p0 * 1.9 + 11.7)) - 0.5) * 0.34;
    vec2 si = floor(p), sf = fract(p), near = vec2(0.0), sid = si;
    float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y));
      vec2 o = g + 0.12 + 0.76 * vec2(rhash(si + g), rhash(si + g + 17.31));
      float d = length(o - sf);
      if (d < d1) { d2 = d1; d1 = d; sid = si + g; near = o; } else if (d < d2) d2 = d;
    }
    // (the grout wider here and there; each stone a pillow: its crown flat, rounding down to the grout)
    float gw = 0.03 + 0.04 * rnoise(p0 * 0.7 + 5.0);
    float h = sqrt(smoothstep(gw, gw + 0.2, (d2 - d1) * 0.5));
    return vec4(sf - near, rhash(sid + 5.3), h);
  }`;

const NOISE = /* glsl */ `
  // rhash and rnoise are for coarse cells only: p * 456.21 runs out of float32 digits a few km from the origin, and
  // past about 18,000 cells the hash stops changing along that axis (fine cells then come out as long straight stripes)
  float rhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float rnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rhash(i), rhash(i + vec2(1,0)), u.x), mix(rhash(i + vec2(0,1)), rhash(i + vec2(1,1)), u.x), u.y); }
  // fine cells: p from the floating origin, the cells repeating every n (128 m of them, so that the origin's 512 m
  // steps do not show and the hash keeps all its digits anywhere in the city)
  float rnoiseT(vec2 p, float n){ vec2 i = floor(p), f = p - i; vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(rhash(mod(i, n)), rhash(mod(i + vec2(1,0), n)), u.x), mix(rhash(mod(i + vec2(0,1), n)), rhash(mod(i + vec2(1,1), n)), u.x), u.y); }
  // half the gap between the nearest two cell centres: distance to a crack in a cellular (alligator) pattern
  float cellEdge(vec2 p, float n){ vec2 i = floor(p), f = p - i; float d1 = 8.0, d2 = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), c = mod(i + g, n); vec2 o = vec2(rhash(c), rhash(c + 17.31));
      float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
    return (d2 - d1) * 0.5; }`;


/**
 * Road wear (Quality.roadWear): helpers shared by the surface and decal shaders. Smooth noise is one fetch from a small
 * repeating texture (src/render/wearNoise.ts: 64 cells a side, four independent noises in its channels), where it used
 * to be four integer hashes and an interpolation, twenty to thirty times a pixel. The shader then fetches only where a
 * feature can reach: a pixel away from every crack line, patch outline and pothole pays for the lane and dust lookups
 * (two or three fetches) and nothing else. `salt` moves the lookup to another part of the tile. The tile repeats
 * every 64 cells, and the floating origin moves in 512 m steps, so a world-space noise of f cycles a metre needs no
 * origin term as long as 8 f is whole (`wn`). `ih` is the integer hash, for the few values that belong to a whole cell
 * (a patch, a stretch, a pothole): it is exact however far from the origin.
 */
const WEAR_NOISE = /* glsl */ `
  uniform sampler2D uWearNoise;
  float ih(ivec2 c){ uvec2 u = uvec2(c); uint h = (u.x * 1664525u) ^ (u.y * 22695477u + 2654435769u);
    h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; h *= 3266489917u; h ^= h >> 16u; return float(h & 65535u) / 65535.0; }
  vec4 nz4(vec2 p, int salt){ return textureLod(uWearNoise, (p + vec2(float(salt) * 7.31, float(salt) * 3.17)) * ${(1 / NOISE_CELLS).toFixed(6)}, 0.0); }
  float nz(vec2 p, int salt){ return nz4(p, salt).r; }
  float in1(float x, int salt){ return nz(vec2(x, 0.5), salt); }
  float in2(vec2 p, int salt){ return nz(p, salt); }
  float wn(vec2 rel, float f, int salt){ return nz(rel * f, salt); }
  // coverage of a line w metres wide at distance d from its middle, seen at px metres a pixel: anti-aliased while it
  // resolves, then fading by its share of the pixel
  float lineCov(float d, float w, float px){
    return px < w ? clamp((0.5 * w - abs(d)) / max(px, 1e-5) + 0.5, 0.0, 1.0) : max(0.0, 1.0 - abs(d) / px) * (w / px); }`;

/**
 * Asphalt wear in road coordinates (vRd: metres along the road, offset from its centre line, half width; the vertex
 * colour carries lanes, traffic, wear and a seed: src/gen/roads.ts Axis). Away from any centre line (parking, aprons,
 * bridge decks) the same wear is laid out on map axes without the lane features.
 */
const WEAR_PARS = /* glsl */ `
  // cellular pattern: half the gap between the two nearest cell centres (the distance to a crack) and the cell's number
  vec2 cellCrack(vec2 p, int salt){ vec2 i = floor(p), f = p - i; float d1 = 8.0, d2 = 8.0, id = 0.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec2 c = ivec2(i) + ivec2(x, y) + ivec2(salt * 37, salt * 91);
      vec2 o = vec2(ih(c), ih(c + ivec2(1731, 977)));
      float d = length(vec2(float(x), float(y)) + o - f);
      if (d < d1) { d2 = d1; d1 = d; id = ih(c + ivec2(55, 3)); } else if (d < d2) d2 = d; }
    return vec2((d2 - d1) * 0.5, id); }
  // a repair patch in its cell of the road (cells of len metres along it): the signed distance to its outline (m,
  // negative inside), a random number for its look, and the outward direction of the nearest edge; nothing where the
  // cell's draw is above prob
  vec4 patchAt(float s, float t, float hw, float len, float maxLen, vec2 wid, int salt, float prob){
    float c = floor(s / len); ivec2 ci = ivec2(int(c), salt);
    float h0 = ih(ci);
    if (h0 > prob) return vec4(1e3, 0.0, 0.0, 0.0);
    float h1 = ih(ci + ivec2(0, 1)), h2 = ih(ci + ivec2(0, 2)), h3 = ih(ci + ivec2(0, 3)), h4 = ih(ci + ivec2(0, 4));
    float cs = (c + 0.5 + (h1 - 0.5) * 0.5) * len;
    float room = (0.5 - abs(h1 - 0.5) * 0.5) * len - 0.2;                 // to the cell's nearer end
    float hl = min(mix(0.45, 0.5 * maxLen, h2 * h2), room);
    float hwd = min(mix(wid.x, wid.y, h3), hw - 0.1);
    float ct = (h4 * 2.0 - 1.0) * max(hw - hwd - 0.12, 0.0);
    vec2 q = abs(vec2(s - cs, t - ct)) - vec2(hl, hwd);
    vec2 g = q.x > q.y ? vec2(s < cs ? -1.0 : 1.0, 0.0) : vec2(0.0, t < ct ? -1.0 : 1.0);
    return vec4(length(max(q, 0.0)) + min(max(q.x, q.y), 0.0), h0 / prob, g); }
  // a crack running along one road axis, d metres from its middle: its coverage, and its groove's slope across it
  // (the relief is shaded from slopes worked out here, not from screen derivatives, which sparkle on hairlines)
  float crackLine(float d, float w, float px, float amt, inout float sl){
    float c = lineCov(d, w, px) * amt; sl += (d < 0.0 ? -0.9 : 0.9) * c; return c; }`;

const WEAR_MAIN = /* glsl */ `
          if (top && asphalt) {
            bool ax = vRd.z > 0.05;
            float s = wxz.x, t = wxz.y, hw = 4.0;
            float lanes = 2.0, traffic = 0.3, wearL = 0.5; int seed = 7;
            // (away from a centre line a vertex may still carry its road's parameters, flagged in vRd.w: the junction
            // pads, car parks and bus bays of the roads drawn in the editor, worn as their roads are: src/roads/cityMesh.ts)
            if (ax || vRd.w > 0.5) {
              if (ax) { s = vRd.x; t = vRd.y; hw = vRd.z; }
              vec3 prm = vColor.rgb; diffuseColor.rgb = vec3(1.0);    // the colour is the road, not a tint
              float pa = floor(prm.r * 255.0 + 0.5);
              lanes = max(1.0, mod(pa, 16.0)); traffic = floor(pa / 32.0) / 7.0;
              wearL = prm.g; seed = int(prm.b * 255.0 + 0.5);
            }
            // (a drawn road's or a bridge's dust, carried on top of the fourth coordinate: 64 times a code, the amount in
            // eighths plus 32 with the edge dust off; src/roads/cityMesh.ts dustCode. The city's roads carry none)
            float rw = vRd.w, dustAmt = 1.0, edgeDust = 1.0;
            if (rw > 32.0) {
              float code = floor((rw + 32.0) / 64.0);
              rw -= code * 64.0;
              code -= 1.0;
              if (code >= 31.5) { edgeDust = 0.0; code -= 32.0; }
              dustAmt = code / 8.0;
            }
            float e = hw - abs(t);                              // metres in from the road's own (nominal) edge
            float eK = ax ? clamp(e - rw, 0.0, 6.0) : 6.0;      // metres to the surface's real edge (kerb, verge), up to 6
            float inRoad = ax ? 1.0 - smoothstep(0.15, 1.5, -e) : 0.0;   // lane features fade past the road's width
            float tp = ax ? t : mod(t, 8.0) - 4.0;              // off the roads: rows 8 m wide
            float px = max(fwidth(s), fwidth(t));               // metres a pixel
            vec2 st = vec2(s, t);
            // the road's axes on the map (unit vectors along and across), to turn slopes in road coordinates into normals
            if (ax) {
              vec2 dPx = dFdx(vRel.xz), dPy = dFdy(vRel.xz);
              float det = dPx.x * dPy.y - dPx.y * dPy.x;
              vec2 ds = vec2(dFdx(s), dFdy(s)), dt = vec2(dFdx(t), dFdy(t));
              vec2 a = vec2(ds.x * dPy.y - ds.y * dPx.y, ds.y * dPx.x - ds.x * dPy.x), b = vec2(dt.x * dPy.y - dt.y * dPx.y, dt.y * dPx.x - dt.x * dPy.x);
              if (abs(det) > 1e-14 && dot(a, a) > 0.0 && dot(b, b) > 0.0) { gS = normalize(a / det); gT = normalize(b / det); }
            }

            // ---- the stretch: laid at one time, so one tone, with a joint where the next begins; on some stretches
            // one side of the centre line was relaid later
            float secL = 70.0 + 90.0 * ih(ivec2(seed, 11));
            float sc = s / secL, si = floor(sc);
            float age = ih(ivec2(int(si), seed + 3));
            if (ih(ivec2(int(si), seed + 5)) > 0.7) age = mix(age, ih(ivec2(int(si), seed + 6)), clamp(t / max(px, 1e-4) + 0.5, 0.0, 1.0) * inRoad);
            // (from the air the stretches' tones would read as a patchwork: they close up with distance)
            float tone = mix(1.0, mix(0.8, 1.2, age), (0.25 + 0.5 * wearL) * (1.0 - 0.6 * smoothstep(0.04, 0.25, px)));
            float jd = (0.5 - abs(fract(sc) - 0.5)) * secL;     // metres to the stretch's joint
            float joint = jd < 0.1 + px ? lineCov(jd + (in1(t * 1.7, seed + 8) - 0.5) * 0.06, 0.012, px) * 0.8 : 0.0;

            // ---- lanes: wheel tracks polished dark and swept clean, drips down the middle
            float lw = 2.0 * hw / lanes;
            float lx = (t + hw) / lw, lane = clamp(floor(lx), 0.0, lanes - 1.0);
            float u = (lx - lane - 0.5) * lw;                   // metres from the lane's middle
            float tro = min(0.86, lw * 0.3);
            float qt = (abs(u) - tro) / 0.3, trk = exp(-qt * qt) * inRoad;
            float sideK = lane * 2.0 + step(0.0, u);
            // one fetch for the lane: how polished its left and right tracks are along the road, and the drips
            vec4 ln = nz4(vec2(s * 0.05, lane * 3.1 + 0.5), seed + 12);
            float polish = trk * (0.45 + 0.55 * (u < 0.0 ? ln.r : ln.g)) * (0.3 + 0.7 * traffic);
            float oil = exp(-u * u * 7.716) * inRoad * smoothstep(0.2, 0.7, traffic) * (0.3 + 0.7 * ln.b);

            // ---- repairs: patches, a trench along the road, a trench across it
            vec4 pa1 = vec4(1e3, 0.0, 0.0, 0.0);
            bool patches = px < 0.6;                            // past that a patch is a pixel or two of another grey
            if (patches) {
              pa1 = patchAt(s + float(seed), tp, hw, 9.0, 7.0, vec2(0.35, min(1.8, hw * 0.55)), seed + 30, mix(0.04, 0.6, wearL));
              vec4 pa2 = patchAt(s + float(seed) * 3.0, tp, hw, 37.0, 30.0, vec2(0.28, 0.55), seed + 40, mix(0.02, 0.4, wearL));
              if (pa2.x < pa1.x) pa1 = vec4(pa2.x, fract(pa2.y * 0.6 + 0.4), pa2.zw);
            }
            float c3 = floor(s / 53.0), h3 = patches ? ih(ivec2(int(c3), seed + 50)) : 1.0, p3 = mix(0.03, 0.4, wearL);
            if (ax && h3 < p3) {
              float s3 = (c3 + 0.3 + 0.4 * ih(ivec2(int(c3), seed + 51))) * 53.0 + (ih(ivec2(int(c3), seed + 54)) - 0.5) * 0.5 * t;
              float end3 = ih(ivec2(int(c3), seed + 53)) < 0.45 ? 0.0 : -hw - 2.0;      // nearly half stop at the centre line
              float w3 = abs(s - s3) - 0.26 - 0.3 * ih(ivec2(int(c3), seed + 52));
              float d3 = max(w3, end3 - t);
              if (d3 < pa1.x) pa1 = vec4(d3, fract(h3 / p3 * 0.55 + 0.45), w3 > end3 - t ? vec2(s < s3 ? -1.0 : 1.0, 0.0) : vec2(0.0, -1.0));
            }
            float look = pa1.y, rag = fract(look * 7.31);       // look: 0 fresh .. 1 old; rag: how hand-laid the outline is
            float pd = pa1.x, tarW = 0.07;
            if (abs(pd) < 0.35 + px) {                          // near the outline: how ragged it is, how wide the tar
              vec4 pn = nz4(st * 2.3, seed + 60);
              pd += (pn.r - 0.5) * (rag > 0.6 ? 0.2 : 0.012);
              tarW *= 0.6 + 0.8 * pn.g;
            }
            float pin = clamp(0.5 - pd / max(px, 1e-4), 0.0, 1.0);
            float fresh = pin * (1.0 - smoothstep(0.3, 0.5, look));
            float pTone = look < 0.4 ? 0.56 + 0.3 * look : mix(0.8, 1.2, (look - 0.4) / 0.6);
            float seam = lineCov(pd, 0.014, px) * 0.75;
            float tar = fract(look * 3.17) < 0.3 ? lineCov(pd, tarW, px) : 0.0;
            slope += pa1.zw * lineCov(pd, 0.03, px) * (look < 0.4 ? -0.3 : 0.3);      // a new patch stands proud, an old one has sunk

            // ---- cracks
            float crk = 0.0;
            float thr = mix(0.94, 0.36, wearL);
            // (a crack is 4 to 17 mm wide: past 10 cm a pixel it is a few percent of one, and not worked out)
            float crkFade = 1.0 - smoothstep(0.05, 0.1, px);
            if (px < 0.1) {
              // Each line is worked out only by the pixels it can reach (its nominal place, its wander, a pixel): the
              // rest of the road fetches nothing here.
              // along the road: the paving joints between lanes
              float kj = floor(lx + 0.5), dj = t - (kj * lw - hw);
              if (ax && kj > 0.5 && kj < lanes - 0.5 && abs(dj) < 0.14 + px) {
                float open = smoothstep(thr - 0.2, thr - 0.08, nz(vec2(s * 0.04, kj * 5.3 + 0.5), seed + 20));
                if (open > 0.0) {
                  vec4 a = nz4(vec2(s * 0.45, kj * 9.1 + 0.5), seed + 21);          // r its wander, g its width
                  crk = max(crk, crackLine(dj - (a.r - 0.5) * 0.2 - (in1(s * 3.3, seed + 22) - 0.5) * 0.03, mix(0.005, 0.017, a.g), px, open, slope.y));
                }
              }
              // in the wheel tracks
              float dw = u - (u < 0.0 ? -tro : tro);
              if (abs(dw) < 0.21 + px) {
                float open = smoothstep(thr + 0.06, thr + 0.18, nz(vec2(s * 0.05, sideK * 3.9 + 0.5), seed + 24)) * inRoad;
                if (open > 0.0) {
                  vec4 a = nz4(vec2(s * 0.6, sideK * 4.7 + 0.5), seed + 25);
                  crk = max(crk, crackLine(dw - (a.r - 0.5) * 0.34 - (in1(s * 4.1 + sideK, seed + 26) - 0.5) * 0.04, mix(0.004, 0.012, a.g), px, open, slope.y));
                }
              }
              // half a metre in from the edge
              float sg = t < 0.0 ? -1.0 : 1.0, de = t - sg * (hw - 0.5);
              if (abs(de) < 0.17 + px) {
                float open = smoothstep(thr, thr + 0.12, nz(vec2(s * 0.045, sg * 11.0 + 0.5), seed + 28)) * inRoad;
                if (open > 0.0) crk = max(crk, crackLine(de - (in1(s * 0.5 + sg * 3.0, seed + 29) - 0.5) * 0.3, 0.008, px, open, slope.y));
              }
              // across the road
              float lt = mix(19.0, 6.5, wearL), cz = floor(s / lt);
              if (ih(ivec2(int(cz), seed + 40)) < mix(0.1, 0.85, wearL)) {
                float ds0 = s - (cz + 0.5 + (ih(ivec2(int(cz), seed + 41)) - 0.5) * 0.45) * lt;
                if (abs(ds0) < 0.46 + px) {
                  float mnd = (in1(t * 0.8 + cz * 3.7, seed + 42) - 0.5) * 0.8 + (in1(t * 5.0 + cz, seed + 43) - 0.5) * 0.07;
                  float ext = ih(ivec2(int(cz), seed + 44));
                  float gate = ext < 0.5 ? 1.0 : smoothstep(-0.3, 0.3, (ext < 0.75 ? t : -t) + (ext - 0.75) * hw);
                  gate *= ax ? smoothstep(-0.2, 0.3, e) : smoothstep(0.35, 0.6, in1(t * 0.11 + cz, seed + 45));
                  crk = max(crk, crackLine(ds0 - mnd, mix(0.005, 0.015, ih(ivec2(int(cz), seed + 46))), px, gate, slope.x));
                }
              }
            }
            crk *= crkFade;
            // fatigue (alligator) cracking: in the wheel tracks and along the edges of worn roads, in stretches
            float gband = ax ? max(exp(-qt * qt * 0.2975) * inRoad, smoothstep(1.3, 0.2, eK) * 0.5) : 1.0;
            float gthr = mix(1.02, 0.44, wearL);
            float zone = 0.0, blk = 0.0;
            if (px < 0.07 && gband > 0.02) {
              float z0 = smoothstep(gthr, gthr + 0.12, ax ? in2(vec2(s * 0.07, sideK * 1.7), seed + 50) : in2(st * 0.07, seed + 50));
              if (z0 > 0.0) zone = z0 * smoothstep(0.25, 0.6, gband + (in2(st * 0.9, seed + 51) - 0.5) * 0.5);
            }
            if (zone > 0.01) {
              vec2 cp = vec2(s / 0.17, t / 0.11) + (in2(st * 2.3, seed + 52) - 0.5) * 0.7;
              vec2 ce = cellCrack(cp, seed + 53);
              float a1 = lineCov(ce.x * 0.13, 0.004 + 0.007 * zone * fract(ce.y * 13.7), px) * zone;
              #if ROAD_WEAR > 1
              if (zone > 0.5 && px < 0.02) {                    // the middle of a patch of it breaks up finer
                vec2 ce2 = cellCrack(cp * 2.3 + 7.0, seed + 54);
                a1 = max(a1, lineCov(ce2.x * 0.055, 0.003, px) * smoothstep(0.5, 0.9, zone));
              }
              #endif
              float fadeA = 1.0 - smoothstep(0.025, 0.07, px);
              crk = max(crk, a1 * fadeA);
              blk = (ce.y - 0.5) * zone * fadeA;                // the blocks settle unevenly and weather apart
              slope += (vec2(ce.y, fract(ce.y * 57.31)) - 0.5) * 0.3 * zone * fadeA * (1.0 - a1);
            }
            // potholes: where the cracking has gone furthest, on roads nobody mends; the laterite base shows
            float hole = 0.0, holeRim = 0.0;
            vec3 holeCol = vec3(0.0);
            if (px < 0.3) {
              float cq = floor(s / 17.0); ivec2 ci = ivec2(int(cq), seed + 70);
              if (ih(ci) < smoothstep(0.5, 1.0, wearL) * 0.6 * (1.0 - 0.75 * traffic)) {
                float sp = (cq + 0.25 + 0.5 * ih(ci + ivec2(0, 1))) * 17.0;
                float tq = ax ? (floor(ih(ci + ivec2(0, 2)) * lanes) + 0.5) * lw - hw + (ih(ci + ivec2(0, 3)) < 0.5 ? -tro : tro)
                              : (ih(ci + ivec2(0, 2)) - 0.5) * 6.0;
                float r = mix(0.16, 0.55, ih(ci + ivec2(0, 4)));
                vec2 hq = vec2(s - sp, (tp - tq) * 1.25);
                float dq = length(hq) / r + (in2(st * 3.0, seed + 71) - 0.5) * 0.55 + (in2(st * 11.0, seed + 72) - 0.5) * 0.15;
                hole = 1.0 - smoothstep(0.78, 0.78 + max(px / r, 0.03), dq);
                holeRim = smoothstep(1.5, 0.85, dq) * (1.0 - hole);
                slope += normalize(hq + 1e-4) * smoothstep(0.4, 0.66, dq) * (1.0 - smoothstep(0.7, 0.9, dq)) * 0.8;     // the hole's wall
                if (hole > 0.0) holeCol = vec3(0.2, 0.115, 0.07) * (0.55 + 0.7 * in2(st * 23.0, seed + 73)) * (0.75 + 0.5 * in2(st * 5.0, seed + 74));
              }
            }
            // oil: dark, a little glossy, mostly down the middle of the lane
            float stain = 0.0;
            if (ax && px < 0.25) {
              float cg = floor(s / 5.0); ivec2 ci = ivec2(int(cg), int(lane) * 131 + seed + 80);
              if (ih(ci) < 0.1 + 0.5 * traffic) {
                vec2 c0 = vec2((cg + 0.2 + 0.6 * ih(ci + ivec2(0, 1))) * 5.0, (lane + 0.5) * lw - hw + (ih(ci + ivec2(0, 2)) - 0.5) * 0.9);
                float r = mix(0.08, 0.42, pow(ih(ci + ivec2(0, 3)), 2.0));
                stain = (1.0 - smoothstep(0.3, 1.0, length(st - c0) / r + (in2(st * 6.0, seed + 81) - 0.5) * 0.7)) * inRoad * 0.7;
              }
            }
            // laterite dust: off the wheel tracks, thick towards the edges and in the gutter line, less the busier the road
            // on a road it lies in streaks along the traffic that sweeps it; on open surfaces in drifts
            // (one fetch: r the long streaks, g a finer break-up, b the edge drifts; close up a second for the grain of it)
            vec4 dz = ax ? nz4(vec2(s * 0.06, t * 0.9), seed + 90) : nz4(vRel.xz * 0.25, 3);
            float dfine = px < 0.2 ? mix(0.5, wn(vRel.xz, 1.75, 4), 1.0 - smoothstep(0.03, 0.2, px)) : 0.5;
            float dn = dz.r * 0.6 + dz.g * 0.25 + dfine * 0.15;
            // it gathers against the real edge: the kerb or the verge, wherever the road's nominal width ends
            float dEdge = ax && eK < 3.0 ? (exp(-eK * 2.0) * 0.3 + exp(-eK * 10.0) * 0.45) * (0.45 + 0.55 * (dz.b * 0.6 + dfine * 0.4)) * edgeDust : 0.0;
            float dust = clamp((mix(0.6, 0.2, traffic) * (0.55 + 0.5 * wearL) * (li == 2 ? 1.2 : li == 0 ? 0.7 : 1.0) * 0.55 + dEdge)
              * smoothstep(0.3, 0.8, dn + dEdge * 0.35) * (1.0 - 0.85 * trk) * dustAmt, 0.0, 1.0);

            // ---- put together
            crk *= 1.0 - fresh;                                 // a new patch has not cracked yet
            float dark = max(crk, max(seam, joint));
            float tones = mix(tone, pTone, pin) * (1.0 + blk * 0.25);
            wMul = vec3(tones * (1.0 - 0.2 * polish) * (1.0 - 0.3 * oil * (1.0 - fresh)) * (1.0 - 0.72 * dark) * (1.0 - 0.6 * stain) * (1.0 - 0.4 * holeRim));
            rough = clamp(rough * (1.0 - 0.16 * polish - 0.1 * oil) - 0.05 * fresh, 0.3, 1.0);
            rough = mix(mix(rough, 1.0, max(dark, holeRim * 0.6)), 0.4, stain * 0.7);
            // overlays, each over what is below: tar-sealed edges, the pothole's floor, dust on top of everything
            wKeep = (1.0 - tar) * (1.0 - hole);
            wAdd = mix(vec3(0.012) * tar, holeCol, hole);
            rough = mix(mix(rough, 0.32, tar), 1.0, hole);
            float da = dust * 0.5 + max(crk, hole) * 0.12 * (0.4 + 0.6 * wearL);
            wKeep *= 1.0 - da; wAdd = mix(wAdd, vec3(0.32, 0.205, 0.125), da);
            rough = mix(rough, 0.96, da);
            tn.xy *= 1.0 - 0.6 * max(da, max(tar, fresh * 0.5));
            slope *= (1.0 - smoothstep(0.015, 0.06, px)) * (1.0 - smoothstep(20.0, 50.0, dist));

            // ---- exposed aggregate: where traffic and the sun have taken the binder off, the stones stand proud, paler
            // and a little polished on top, with the dark binder left between them (Kobina's reference, 11 Oct). The
            // more worn the road the more of it, most in the wheel tracks, none on a fresh patch, under oil, tar or dust.
            // Stones of about 14 mm resolve within a few metres; farther off they blur into a paler, rougher grey.
            float expo = max(0.2, smoothstep(0.2, 0.75, wearL + (age - 0.5) * 0.3 + polish * 0.35)) * (li == 0 ? 0.65 : 1.0)
              * (1.0 - fresh) * (1.0 - stain) * wKeep * (1.0 - dark);
            float gpx = sqrt(length(dFdx(vRel.xz)) * length(dFdy(vRel.xz)));      // metres a pixel, mean of the two axes
            float grainVis = 1.0 - smoothstep(0.003, 0.011, gpx);
            if (grainVis > 0.0 && expo > 0.0) {
              // 64 x 64 stones a tile of 8 / 9 m (wearNoise.ts): the floating origin moves by whole tiles
              vec4 gt = textureLod(uGrainTex, vRel.xz * 1.125, 0.0);
              vec2 dm = (gt.rg - 0.5) * 3.0; float stone = gt.b, sid = gt.a;
              float k = expo * grainVis;
              grain = dm * (1.7 * stone + 0.25) * k * (0.6 + 0.8 * sid);         // each stone a dome: slope towards its middle
              wMul *= mix(1.0, mix(0.5, 0.8 + 0.7 * sid, stone), k * 0.85);
              rough = mix(rough, mix(1.0, 0.45 + 0.35 * sid, stone), k * 0.75);
            }
            wMul *= 1.0 + 0.1 * expo * (1.0 - grainVis);
          }`;

/** Precast kerbstones (layer 10, with road wear): vRd = metres along the kerb, back from the road face, above the road. */
const KERB_MAIN = /* glsl */ `
          if (kerb) {
            vec3 paint = vColor.rgb; diffuseColor.rgb = vec3(1.0);    // the colour is the paint (black = bare concrete)
            float ks = vRd.x / 0.915, ku = floor(ks), kh = vRd.z, ko = vRd.y;
            float pxk = max(fwidth(vRd.x), 1e-4);
            float jointK = lineCov((0.5 - abs(ks - ku - 0.5)) * 0.915, 0.012, pxk);
            float fine = 1.0 - smoothstep(0.01, 0.06, pxk);
            vec2 kp = vec2(vRd.x, ko + kh);                     // along the stone and round its section
            float n1 = in2(kp * vec2(1.3, 9.0), 5), n2 = 0.5, n3 = 0.5;
            if (fine > 0.0) { n2 = mix(0.5, in2(kp * vec2(9.0, 40.0), 6), fine); n3 = mix(0.5, in2(kp * vec2(31.0, 120.0), 7), fine); }
            float unit = ih(ivec2(int(ku), 77));
            vec3 conc = base * (0.84 + 0.26 * unit) * (0.9 + 0.2 * n1);
            vec3 col = conc;
            float nose = smoothstep(0.1, 0.145, kh) * (1.0 - smoothstep(0.03, 0.09, ko));    // the rounded top edge takes the knocks
            if (paint.r + paint.g + paint.b > 0.02) {
              // painted block by block; the paint goes from the nose first, chips anywhere, thins with the stone's age
              vec3 pc = mod(ku, 2.0) > 0.5 ? vec3(0.022, 0.022, 0.024) : paint;
              float keep = smoothstep(0.0, 0.14, n1 * 0.35 + n2 * 0.4 + n3 * 0.25 - mix(0.22, 0.5, nose) - 0.22 * unit + 0.14);
              col = mix(conc * 0.92, pc * (0.8 + 0.25 * n1), keep);
              rough = mix(rough, 0.6, keep);
            }
            col = mix(col, conc * 1.25, smoothstep(0.62, 0.8, n2 * 0.5 + n3 * 0.5) * nose * 0.8);     // chipped arris: fresh concrete
            // grime: dark at the foot where water and dust sit, tyre scuffs on the face, dust on the top
            col *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.07, kh)) * (0.5 + 0.5 * n1);
            col = mix(col, vec3(0.018), smoothstep(0.6, 0.85, in2(vec2(vRd.x * 0.7, 3.0), 9)) * smoothstep(0.02, 0.06, kh) * (1.0 - smoothstep(0.1, 0.14, kh)) * (0.4 + 0.6 * n2) * 0.6);
            if (top) col = mix(col, vec3(0.32, 0.205, 0.125), smoothstep(0.35, 0.8, wn(vRel.xz, 0.375, 3) * 0.6 + n2 * 0.4) * 0.3);
            base = col * (1.0 - 0.75 * jointK);
            // each stone bedded a little differently
            tn = normalize(tn + vec3((unit - 0.5) * 0.09, (ih(ivec2(int(ku), 78)) - 0.5) * 0.09, 0.0));
          }`;

/**
 * Interlocking concrete block paving, drawn procedurally so the joints stay crisp at your feet and fade cleanly with
 * distance. The pavers layer's vertex colour carries the pattern (src/gen/roads.ts paverParams): laying direction,
 * pattern (0 herringbone 200 x 100 mm, 1 zig-zag "uni" 225 x 112.5 mm, 2 stretcher bond), colour scheme and tone.
 * Pattern coordinates are relative to the floating origin, reduced by the pattern's period (in double precision terms:
 * the large origin term is wrapped before it meets the per-fragment term), and brick ids are made global again so the
 * per-brick colours never change when the origin moves.
 */
const PAVERS_GLSL = /* glsl */ `
  uint pvHash(ivec3 v){ uvec3 u = uvec3(v) * uvec3(1664525u, 22695477u, 2891336453u);
    uint h = u.x ^ (u.y >> 3u) ^ (u.z << 7u); h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; h *= 3266489917u; h ^= h >> 16u; return h; }
  float pvRand(ivec3 v, uint salt){ return float(pvHash(v + ivec3(int(salt) * 7919, int(salt) * 104729, 0)) & 65535u) / 65535.0; }
  // herringbone of 2 x 1 bricks (units): lattice (1,1), (2,-2); tile A = [0,2]x[0,1] horizontal, B = [0,1]x[1,3] vertical.
  // returns the distance to the brick's edge (units), the outward direction to that edge, and the brick id (m, n, type)
  float pvHerring(vec2 p, out vec2 dir, out ivec3 id){
    vec2 mn = floor(vec2((p.x + p.y) * 0.5, (p.x - p.y) * 0.25));
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 c = mn + vec2(float(i), float(j));
      vec2 q = p - vec2(c.x + 2.0 * c.y, c.x - 2.0 * c.y);
      vec4 e = vec4(-1.0);
      if (q.x >= 0.0 && q.x <= 2.0 && q.y >= 0.0 && q.y <= 1.0) { e = vec4(q.x, 2.0 - q.x, q.y, 1.0 - q.y); id = ivec3(c, 0); }
      else if (q.x >= 0.0 && q.x <= 1.0 && q.y >= 1.0 && q.y <= 3.0) { e = vec4(q.x, 1.0 - q.x, q.y - 1.0, 3.0 - q.y); id = ivec3(c, 1); }
      if (e.x >= 0.0) {
        float d = min(min(e.x, e.y), min(e.z, e.w));
        dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
        return d;
      }
    }
    dir = vec2(0.0); id = ivec3(0); return 1.0;
  }
  // running bond of 2 x 1 bricks along x, every other row shifted half a brick
  float pvStretcher(vec2 p, out vec2 dir, out ivec3 id){
    float r = floor(p.y);
    float x = p.x + mod(r, 2.0);
    float col = floor(x * 0.5);
    float fx = x - col * 2.0, fy = p.y - r;
    vec4 e = vec4(fx, 2.0 - fx, fy, 1.0 - fy);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 2);
    return d;
  }
  // zig-zag "uni" pavers: 2 x 1 units with wavy long sides (two waves a side), rows shifted half a brick
  float pvUni(vec2 p, out vec2 dir, out ivec3 id){
    float w = abs(fract(p.x * 1.0 + 0.25) - 0.5) * 2.0 - 0.5;        // triangle wave, period 1 unit (half a brick)
    float amp = 0.11;
    float y = p.y - amp * w;
    float r = floor(y);
    float x = p.x + mod(r, 2.0);
    float col = floor(x * 0.5);
    float fx = x - col * 2.0, fy = y - r;
    // the wave makes the long-side distance shorter by its slope: scale by cos(atan(2 * 2 * amp))
    float k = 0.75;
    vec4 e = vec4(fx, 2.0 - fx, fy * k, (1.0 - fy) * k);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 3);
    return d;
  }
  // basketweave: 2 x 2 squares of two bricks, laid along x and across it square by square
  float pvBasket(vec2 p, out vec2 dir, out ivec3 id){
    vec2 c = floor(p * 0.5), q = p - c * 2.0;
    bool along = mod(c.x + c.y, 2.0) < 0.5;
    vec4 e; float r;
    if (along) { r = floor(q.y); float fy = q.y - r; e = vec4(q.x, 2.0 - q.x, fy, 1.0 - fy); id = ivec3(int(c.x) * 2 + int(r), int(c.y), 4); }
    else { r = floor(q.x); float fx = q.x - r; e = vec4(fx, 1.0 - fx, q.y, 2.0 - q.y); id = ivec3(int(c.x) * 2 + int(r), int(c.y), 5); }
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    return d;
  }
  // square concrete slabs, 400 mm (four units), in a grid; their joints drawn as the blocks' are (a unit is 0.1 m)
  float pvSlab(vec2 p, out vec2 dir, out ivec3 id){
    vec2 c = floor(p * 0.25), q = p - c * 4.0;
    vec4 e = vec4(q.x, 4.0 - q.x, q.y, 4.0 - q.y);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(c.x), int(c.y), 6);
    return d * 0.5;                                    // (a slab's chamfer and joint read at the blocks' widths)
  }
  // stack bond: 2 x 1 bricks in straight rows and columns
  float pvStack(vec2 p, out vec2 dir, out ivec3 id){
    float r = floor(p.y), col = floor(p.x * 0.5);
    float fx = p.x - col * 2.0, fy = p.y - r;
    vec4 e = vec4(fx, 2.0 - fx, fy, 1.0 - fy);
    float d = min(min(e.x, e.y), min(e.z, e.w));
    dir = d == e.x ? vec2(-1.0, 0.0) : d == e.y ? vec2(1.0, 0.0) : d == e.z ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    id = ivec3(int(col), int(r), 7);
    return d;
  }`;

/** origin-relative world position (exact: the origin is a multiple of 512 m) */
const VERT_REL = /* glsl */ `
  vRel = (modelMatrix * vec4(transformed, 1.0)).xyz - uOrigin;`;

/**
 * Beyond the terrain's finest LOD the terrain mesh is coarser than the roads draped on its 7.8 m grid, and in hollows its
 * chords pass above the road; a lift growing with distance (under a pixel at that range) keeps the road on top.
 */
const FAR_LIFT = /* glsl */ `
  transformed.y += max(length((modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition) - 500.0, 0.0) * 0.0005;`;

function stencilCut(m: THREE.Material): void {
  m.stencilWrite = true;                 // enables the stencil test in three.js
  m.stencilWriteMask = 0x00;
  m.stencilRef = 1;
  m.stencilFunc = THREE.NotEqualStencilFunc;
}

/** Terrain and road surfaces skip pixels inside open drains (drawn after the mask). */
export function applyDrainCut(m: THREE.Material): void { stencilCut(m); }

/**
 * The roads' grass (layer 11: planted medians, the drawn roads' verges, medians and islands) as the terrain's
 * (Kobina, 22 Oct 2026: "the medians ... don't use the grass texture that looks like grass at close ups and also has a
 * grass shader"; terrain.ts, grassGlsl.ts): the grass class's ground scan with its anti-tiling sample and normal, the
 * grass shader's green in its patches over the dry season's straw, as much of it as the terrain's grass covers, darker
 * in the blades' shade within their reach, and with grass level 2 the grain drawn out along the wind and the gusts. The
 * blades stand on it there (grass.ts: road grass is wild grass to the blades' field). It costs the four fetches of the
 * scan it replaces (two albedo, a normal and its mean; the road scan is not fetched for it) and the grass noise.
 */
const GRASS_MAIN = /* glsl */ `
          if (turf) {
            vec2 gw = vec2(wxz.x, -wxz.y);                      // (map axes: grassGlsl.ts)
            float lush = grassLush(uGrass.y), gpch = grassPatch(gw);
            // (the terrain lays the green over its photograph's dry-season straw as far as the grass covers; here the
            // straw, its light and dark in patches as the photograph's, and drier patches where the island is walked on)
            float gdry = smoothstep(0.45, 0.75, rnoise(gw * 0.083 + 41.0));
            vec3 straw = mix(vec3(0.2, 0.17, 0.085), vec3(0.24, 0.18, 0.1), gdry) * (0.85 + 0.3 * rnoise(gw * 0.21 + 3.0));
            float gcov = grassCover(1.0, gpch, lush) * (1.0 - 0.45 * gdry);
            #if GRASS_CANOPY > 0
            gcov = grassSeen(gcov, max(V.y, 0.0));          // (a layer of blades: from low down more of it green)
            grsCanopy = 1.0 - 0.5 * uWet;
            #endif
            vec3 gc = mix(straw, grassGreen(gpch, lush) * (0.9 + 0.25 * rnoise(gw * 0.6 + 9.0)), gcov);
            tn = vec3(0.0, 0.0, 1.0);
            if (uGrOn > 0.5) {
              vec2 guv = vec2(vRel.x, -vRel.z) / ${GRASS_TILE.toFixed(2)} + uGrOff.xz;
              vec2 guv2 = mat2(${ROT.c}, ${ROT.s}, ${-ROT.s}, ${ROT.c}) * ((guv - uGrOff.xz) * ${ROT.scale}) + uGrOff2;
              float gbl = smoothstep(0.3, 0.7, rnoise(gw * 0.045 + 17.0));
              vec3 ga = mix(texture(uGrAlb, vec3(guv, ${GRASS_LAYER}.0)).rgb, texture(uGrAlb, vec3(guv2, ${GRASS_LAYER}.0)).rgb, gbl);
              vec3 gmean = textureLod(uGrAlb, vec3(0.5, 0.5, ${GRASS_LAYER}.0), 12.0).rgb;
              float gl = dot(ga, vec3(0.2126, 0.7152, 0.0722)), gml = max(dot(gmean, vec3(0.2126, 0.7152, 0.0722)), 0.02);
              vec3 gm = clamp(mix(vec3(gl / gml), ga / max(gmean, vec3(0.02)), 0.35), 0.3, 2.2);
              // (as the terrain's splat: a little stronger up close, gone before it can alias)
              float gnear = 1.0 - smoothstep(25.0, 140.0, dist), gs = mix(0.75, 1.0, gnear) * (1.0 - smoothstep(300.0, 500.0, dist));
              gc *= mix(vec3(1.0), gm, gs);
              vec3 gn = texture(uGrNrm, vec3(guv, ${GRASS_LAYER}.0)).xyz * 2.0 - 1.0;
              tn = normalize(vec3(gn.xy * gs * mix(0.55, 1.0, gnear), max(gn.z, 0.2)));
            }
            if (uGrass.z > 0.0) gc *= mix(0.72, 1.0, smoothstep(uGrass.z * 0.45, uGrass.z, dist));
            #if GRASS > 1
            vec2 wdir = vec2(${GRASS_WIND[0]}, ${GRASS_WIND[1]});
            float gust = grassGust(gw, uGrass.x);
            gc *= 1.0 + (0.24 * gust - 0.1) * uGrass.w;
            float gNear = 1.0 - smoothstep(18.0, 75.0, dist);
            if (gNear > 0.0) {
              vec2 bp = vec2(dot(gw, vec2(-wdir.y, wdir.x)) * 11.0, dot(gw, wdir) * 2.6 + gust * 1.5);
              float blade = grsNoise(bp) * 0.6 + grsNoise(bp * 2.7 + 7.3) * 0.4;
              gc *= 1.0 + (blade - 0.5) * 0.55 * gNear;
              tn = normalize(tn + vec3(wdir * (blade - 0.5) * 0.5 * gNear, 0.0));
            }
            tn = normalize(tn + vec3(wdir * (gust - 0.5) * 0.22, 0.0));
            #endif
            #if GRASS_CANOPY > 1
            { // tufts and hollows (grassGlsl.ts)
              vec3 gt = grassTufts(gw, dist * 0.0011 * inversesqrt(max(V.y, 0.05)), max(V.y, 0.0), 1.0);
              tn = normalize(tn - vec3(gt.xy, 0.0));
              gc *= gt.z;
            }
            #endif
            base = gc; rough = 0.94; macro = 0.5; orm = vec3(1.0);
          }`;

/** `wear`: Quality.roadWear (0 off, 1 road wear and kerbstones, 2 with close-range relief); `grass`: Quality.grass
 *  (0 the roads' grass on the laterite scan, 1 the terrain's grass, 2 with its grain and gusts: GRASS_MAIN); `relief`:
 *  Quality.dirtRelief, the steps the earth and gravel's relief takes through their height (0: none, no code) */
export function createRoadMaterial(u: RoadUniforms, shared: SharedUniforms, wear = 0, grass = 0, relief = 0, canopy = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  stencilCut(m);
  const gc = grass > 0 ? canopy : 0;
  m.defines = { ...m.defines, ROAD_WEAR: wear, GRASS: grass, GRASS_CANOPY: gc, DIRT_RELIEF: relief };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight, uHaze: shared.uHaze, uGrass: shared.uGrass }, streetLightUniforms(shared), turfMask);
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute float aLayer;
        flat varying float vLayer;
        varying vec3 vRel;
        uniform vec3 uOrigin;
        #if ROAD_WEAR > 0
        attribute vec4 aRd;
        varying vec4 vRd;
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLayer = aLayer;${FAR_LIFT}${VERT_REL}
        #if ROAD_WEAR > 0
        vRd = aRd;
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2DArray uAlbedo;
        uniform sampler2DArray uNormal;
        uniform sampler2DArray uOrm;
        ${TURF_MASK_GLSL}
        uniform float uTex;
        uniform vec3 uOff[${NL}];
        uniform vec2 uOff2[${NL}];
        uniform float uTile[${NL}];
        uniform vec3 uFlat[${NL}];
        uniform vec3 uTint[${NL}];
        uniform float uReliefFar;
        uniform vec3 uOrigin;
        uniform float uNight;
        uniform float uTime;
        uniform float uHeat;
        ${HAZE_PARS}
        flat varying float vLayer;
        varying vec3 vRel;
        ${NOISE}
        ${RIPRAP_GLSL}
        ${PAVERS_GLSL}
        #if ROAD_WEAR > 0
        varying vec4 vRd;
        uniform sampler2D uGrainTex;
        ${WEAR_NOISE}
        ${WEAR_PARS}
        #endif
        #if GRASS > 0
        uniform vec4 uGrass;
        uniform mediump sampler2DArray uGrAlb;
        uniform mediump sampler2DArray uGrNrm;
        uniform float uGrOn;
        uniform vec3 uGrOff;
        uniform vec2 uGrOff2;
        ${GRASS_GLSL}
        #if GRASS_CANOPY > 0
        ${GRASS_CANOPY_GLSL}
        #endif
        #endif
        ${STREETLIGHT_GLSL}`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #if GRASS_CANOPY > 0
        grsCanopy = 0.0;
        #endif
        {
          int li = int(vLayer + 0.5);
          bool panel = li == 9;                        // precast retaining-wall panels: the clean concrete scan plus joints
          bool kerb = li == 10;                        // precast kerbstones: the same scan, units and paint drawn here
          bool turf = li == 11;                        // grass on a median island: the laterite scan's grain, in green
          // (the medians edited in the editor, grassGlsl.ts turfMask: their grass where their outlines are now, on any
          // road surface but kerbs, panels, paving and the like; bare earth, the laterite's, where they were)
          {
            float tmk = turfMaskAt(vRel.xz + uOrigin.xz);
            if (tmk >= 0.0 && (li <= 4 || li == 6 || li == 7 || li == 8 || li == 11 || li == 13)) turf = tmk > 0.5;
            // (another surface's vertex colour is its own tint, not the grass's)
            if (turf && li != 11) diffuseColor.rgb = vec3(1.0);
          }
          bool pitch = li == 12;                       // stone pitching on a railway bank: the old concrete scan's grain, stones drawn here
          bool tactile = li == 14;                     // blister paving at a dropped kerb: the clean concrete scan, domes drawn here
          bool ballast = li == 15;                     // a railway's ballast: Poly Haven's gravel_stones, the array's eleventh layer
          bool riprap = li == 16;                      // grouted riprap on a bridge's retaining wall: stones drawn here, on the old concrete scan
          bool pav = li == 5;                          // block paving: drawn here, each block a patch of the clean concrete scan
          if (panel || kerb || tactile || pav) li = 8;
          if (turf || li == 11) li = 6;
          if (pitch || riprap) li = 4;
          if (ballast) li = 10;
          if (li == 13) li = 9;                        // rough laterite: its own scan, the array's tenth layer
          float lay = float(li);
          float tile = uTile[li];
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);     // flat geometric normal, world space
          vec2 uv; vec3 T, B;
          bool top = abs(nW.y) > 0.6;
          if (top) { uv = vec2(vRel.x, -vRel.z) / tile + uOff[li].xz; T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, -1.0); }
          else if (abs(nW.x) > abs(nW.z)) { uv = vec2(vRel.z / tile + uOff[li].y, vRel.y / tile); T = vec3(0.0, 0.0, 1.0); B = vec3(0.0, 1.0, 0.0); }
          else { uv = vec2(vRel.x / tile + uOff[li].x, vRel.y / tile); T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 1.0, 0.0); }
          // block paving's pattern first: each block takes its own patch of the concrete scan (an offset per block), so
          // the fetches every layer makes give the blocks their grain, pores and wear (Kobina, 25 Oct 2026: "close up
          // pavement blocks texture"); the joints hide the seams between patches
          float pvD = 1.0, pvCa = 1.0, pvSa = 0.0, pvFw = 1.0; vec2 pvDir = vec2(0.0); ivec3 pvId = ivec3(0); int pvPat = 0, pvScheme = 0;
          if (pav) {
            vec3 prm = vColor.rgb;
            float ang = prm.r * 3.14159265, pg = floor(prm.g * 255.0 + 0.5);
            pvPat = int(pg / 64.0) + 4 * int(mod(pg, 4.0)); pvScheme = int(mod(pg, 64.0) / 4.0);
            if (pvPat == 3) { pvPat = 0; ang += 0.78539816; }       // herringbone laid at 45 degrees to the kerb
            pvCa = cos(ang); pvSa = sin(ang);
            mat2 R = mat2(pvCa, -pvSa, pvSa, pvCa);                 // map axes -> laying axes (x along the long side)
            float U = pvPat == 1 ? 0.1125 : 0.1;                    // a unit: half a brick's length
            vec2 per = pvPat == 1 ? vec2(0.45, 0.225) : vec2(0.4, 0.4);
            vec2 C = R * vec2(uOrigin.x, -uOrigin.z);
            vec2 K = floor(C / per);
            vec2 p = (R * vec2(vRel.x, -vRel.z) + (C - K * per)) / U;
            pvD = pvPat == 0 ? pvHerring(p, pvDir, pvId) : pvPat == 1 ? pvUni(p, pvDir, pvId) : pvPat == 4 ? pvBasket(p, pvDir, pvId)
              : pvPat == 5 ? pvSlab(p, pvDir, pvId) : pvPat == 6 ? pvStack(p, pvDir, pvId) : pvStretcher(p, pvDir, pvId);
            ivec2 k = ivec2(K);
            // global brick id: a period shift is a whole number of lattice steps
            if (pvPat == 0) pvId.xy += ivec2(2 * k.x + 2 * k.y, k.x - k.y);
            else if (pvPat == 1) pvId.xy += ivec2(2 * k.x, 2 * k.y);
            else if (pvPat == 4) pvId.xy += ivec2(2 * k.x, 2 * k.y);
            else if (pvPat == 5) pvId.xy += k;
            else pvId.xy += ivec2(2 * k.x, 4 * k.y);
            pvFw = length(fwidth(p));                               // units per pixel
            if (top) uv += vec2(pvRand(pvId, 11u), pvRand(pvId, 12u)) * 7.0;
          }
          #if DIRT_RELIEF > 0
          // the relief of earth and gravel close up: the view ray steps down through the scan's height (its normal map's
          // blue) until it meets the ground, and every fetch below takes the point it met (parallax occlusion)
          if (top && (li == 6 || li == 7 || li == 9 || li == 10) && !turf) {
            vec3 toC = cameraPosition - (vRel + uOrigin);
            float dC = length(toC);
            float relF = 1.0 - smoothstep(uReliefFar * 0.55, uReliefFar, dC);
            if (relF > 0.0) {
              vec3 Vw = toC / max(dC, 1e-3);
              vec3 Vt = vec3(dot(Vw, T), dot(Vw, B), dot(Vw, nW));
              float depthM = (li == 10 ? ${RELIEF_M[10]} : li == 9 ? ${RELIEF_M[9]} : li == 7 ? ${RELIEF_M[7]} : ${RELIEF_M[6]}) * relF;
              vec2 dTot = -Vt.xy / max(Vt.z, 0.3) * depthM / tile;
              // (the height read a mip coarser than the colour: the relief's shape, not its grain, and half the bandwidth)
              vec2 gx = dFdx(uv) * 2.0, gy = dFdy(uv) * 2.0;
              #if DIRT_RELIEF <= 2
              // High: offset mapping, the point the ray reaches at the depth the height says, refined once (two reads,
              // no occlusion: stones stand out, nothing hides behind them)
              vec2 cuv = uv;
              for (int i = 0; i < DIRT_RELIEF; i++) cuv = uv + dTot * (1.0 - textureGrad(uNormal, vec3(cuv, lay), gx, gy).b);
              uv = cuv;
              #else
              // Ultra: the ray steps down until it meets the ground. As many steps as the view needs: the full count at a
              // grazing angle close up, a third looking down or at the end of the range, where the parallax is a few texels
              float ns = max(3.0, float(DIRT_RELIEF) * mix(1.0, 0.35, clamp(Vt.z, 0.0, 1.0)) * mix(0.5, 1.0, relF));
              vec2 dS = dTot / ns;
              float hL = 1.0, hS = textureGrad(uNormal, vec3(uv, lay), gx, gy).b, pH = hS, pL = hL;
              vec2 cuv = uv;
              for (int i = 0; i < DIRT_RELIEF; i++) {
                if (hS >= hL || float(i) >= ns) break;
                pH = hS; pL = hL;
                hL -= 1.0 / ns; cuv += dS;
                hS = textureGrad(uNormal, vec3(cuv, lay), gx, gy).b;
              }
              // (between the last step above the ground and the first below it)
              float a = hS - hL, b = pH - pL;
              uv = cuv - dS * clamp(a / max(a - b, 1e-4), 0.0, 1.0);
              #endif
            }
          }
          #endif
          vec2 wxz = vRel.xz + uOrigin.xz;                                  // only for low-frequency noise
          // (the roads' grass is the terrain's: GRASS_MAIN fetches its own, not the road scan)
          #if GRASS > 0
          bool grassy = turf;
          #else
          bool grassy = false;
          #endif
          vec3 alb = grassy ? vec3(0.17) : texture(uAlbedo, vec3(uv, lay)).rgb;
          // Worn asphalt pays for its wear here: its stretch tones, dust and wheel tracks break the scan's tiling and
          // give the surface its large-scale variation, and the exposed aggregate is its close-range detail, so it
          // does without the second (anti-tiling) albedo sample, the macro noise and the three close-range detail
          // samples: four texture fetches a pixel near the camera, one beyond.
          #if ROAD_WEAR > 0
          bool worn = (top && li <= 2) || grassy;
          #else
          bool worn = grassy;
          #endif
          if (top && !worn) {
            vec2 uv2 = mat2(${ROT.c}, ${ROT.s}, ${-ROT.s}, ${ROT.c}) * ((uv - uOff[li].xz) * ${ROT.scale}) + uOff2[li];
            vec3 alb2 = texture(uAlbedo, vec3(uv2, lay)).rgb;
            float bl = smoothstep(0.3, 0.7, rnoise(wxz * 0.045 + 17.0));
            alb = mix(alb, alb2, bl);
          }
          vec3 orm = grassy ? vec3(1.0) : texture(uOrm, vec3(uv, lay)).rgb;
          // (the normal's blue is the scan's height: z from x and y)
          vec3 tn = vec3(0.0, 0.0, 1.0);
          if (!grassy) { vec4 nt = texture(uNormal, vec3(uv, lay)); tn.xy = nt.xy * 2.0 - 1.0; tn.z = sqrt(max(0.04, 1.0 - dot(tn.xy, tn.xy))); }
          float macro = worn ? 0.5 : rnoise(wxz * 0.021) * 0.6 + rnoise(wxz * 0.13) * 0.4;
          vec3 toCam = cameraPosition - (vRel + uOrigin);
          float dist = length(toCam);
          vec3 V = toCam / max(dist, 1e-3);
          bool asphalt = li <= 2;
          float rough = mix(0.92, clamp(orm.g * 1.05, 0.35, 1.0), uTex);
          // close range: a 4x detail sample of the same scan (about 1 mm a texel at your feet)
          float nearF = top && !worn ? (1.0 - smoothstep(5.0, 22.0, dist)) * uTex : 0.0;
          if (nearF > 0.0) {
            vec2 duv = uv * 4.03 + 0.37;
            vec3 dA = texture(uAlbedo, vec3(duv, lay)).rgb, dM = textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb;
            float r = dot(dA, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(dM, vec3(0.2126, 0.7152, 0.0722)));
            alb *= mix(1.0, clamp(r, 0.5, 1.6), nearF * 0.55);
            vec2 dN = texture(uNormal, vec3(duv, lay)).xy * 2.0 - 1.0;
            tn = normalize(vec3(tn.xy + dN * nearF * 0.7, tn.z));
          }
          vec3 wMul = vec3(1.0), wAdd = vec3(0.0); float wKeep = 1.0;
          vec2 slope = vec2(0.0), gS = vec2(1.0, 0.0), gT = vec2(0.0, 1.0);    // relief: slopes in road coordinates, the road's axes on the map
          vec2 grain = vec2(0.0);                                              // the aggregate's slope, on the map's axes
          #if ROAD_WEAR > 0
${WEAR_MAIN}
          #else
          // cracking on worn and dusty asphalt, in patches; faded out before it can alias
          if (top && (li == 1 || li == 2) && dist < 60.0 && uTex > 0.5) {
            // ~0.45 m cells in patches a few metres across, hairline and low-contrast like real fatigue cracking
            vec2 cp = vRel.xz * 2.25;
            float wpx = fwidth(cp.x) + fwidth(cp.y);
            float zone = smoothstep(0.62, 0.8, rnoise(wxz * 0.11 + 3.1)) * (li == 1 ? 1.0 : 0.55);
            if (zone > 0.0 && wpx < 0.3) {
              float e = cellEdge(cp + (rnoiseT(vRel.xz * 2.0, 256.0) - 0.5) * 0.45, 288.0);
              float crack = (1.0 - smoothstep(0.018, 0.018 + wpx * 1.2, e)) * zone
                * (1.0 - smoothstep(25.0, 60.0, dist)) * (1.0 - smoothstep(0.12, 0.3, wpx));
              alb *= 1.0 - 0.42 * crack;
              rough = mix(rough, 1.0, crack * 0.5);
            }
          }
          #endif
          // heat shimmer: hot asphalt seen at a grazing angle mirrors the sky in wavering patches (daytime)
          float mir = 0.0;
          if (top && asphalt && uNight < 0.5 && uHeat > 0.0) {
            float graze = 1.0 - smoothstep(0.012, 0.055, abs(dot(V, nW)));
            float win = smoothstep(25.0, 70.0, dist) * (1.0 - smoothstep(450.0, 1000.0, dist));
            if (graze * win > 0.0) {
              float wob = rnoise(wxz * 0.16 + vec2(uTime * 0.33, -uTime * 0.19)) * 0.6
                + rnoise(wxz * 0.52 + vec2(-uTime * 0.85, uTime * 0.47)) * 0.4;
              mir = graze * win * smoothstep(0.35, 0.72, wob) * uHeat;
            }
          }
          // far away: calmer normals and rougher surfaces, so nothing sparkles or swims
          float farF = smoothstep(40.0, 160.0, dist);
          tn.xy *= mix(1.0, 0.35, farF);
          rough = mix(rough, max(rough, 0.85), smoothstep(80.0, 250.0, dist));
          // laterite: keep the scan's detail but pull its colour to the dry-season street tone (sRGB ~180,128,92)
          // (the red earth scan is near it already: a lighter pull than the old brown scan needed)
          if (li == 6 && !turf) { float ll = dot(alb, vec3(0.2126, 0.7152, 0.0722)); alb = mix(alb, ll * vec3(1.62, 0.92, 0.6), 0.3); }
          vec3 base = mix(uFlat[li], alb * uTint[li], uTex) * wMul * wKeep + wAdd;
          #if GRASS > 0
${GRASS_MAIN}
          #else
          if (turf) {
            // the terrain's grass greens (src/render/terrain.ts), in patches a few metres across; the scan's light and
            // dark stay as the grain. No fetch of its own: the scan and the noise are the ones every layer takes
            // a dry-season median: tired grass, straw where it has dried, bare earth where it is walked on
            float tl = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.17;
            vec3 green = mix(vec3(0.17, 0.19, 0.075), vec3(0.075, 0.15, 0.035), smoothstep(0.3, 0.8, macro));
            float dry = smoothstep(0.45, 0.75, rnoise(wxz * 0.083 + 41.0));
            green = mix(green, vec3(0.30, 0.25, 0.12), dry * 0.55);
            base = mix(green * mix(1.0, clamp(tl, 0.55, 1.5), uTex), alb * uTint[li], smoothstep(0.3, 0.05, macro) * 0.7 * uTex);
            rough = 0.95;
          }
          #endif
          #if ROAD_WEAR > 0
${KERB_MAIN}
          #endif
          // stones laid in a face (pitching, riprap): drawn in its own coordinates where its vertices carry them (a
          // bridge's walls and slopes on High and Ultra: metres along and down it, vRd.xy, flagged by vRd.z -1), else
          // on the map's axes (a bank's slope) or an upright face's (a wall), the frame of the stones' normals made from
          // how those coordinates run over the screen
          vec2 faceP = wxz;
          bool faceOwn = false;
          if (pitch || riprap) {
            vec3 wP = vRel + uOrigin;
            #if ROAD_WEAR > 0
            faceOwn = vRd.z < -0.5;
            if (faceOwn) faceP = vRd.xy;
            #endif
            if (!faceOwn && !top) faceP = vec2(abs(nW.x) > abs(nW.z) ? wP.z : wP.x, wP.y);
            if (faceOwn || !top || riprap) {
              vec3 dp1 = dFdx(vRel), dp2 = dFdy(vRel);
              vec2 du1 = dFdx(faceP), du2 = dFdy(faceP);
              vec3 q2 = cross(dp2, nW), q1 = cross(nW, dp1);
              vec3 Tf = q2 * du1.x + q1 * du2.x, Bf = q2 * du1.y + q1 * du2.y;
              float im = inversesqrt(max(max(dot(Tf, Tf), dot(Bf, Bf)), 1e-14));
              T = Tf * im; B = Bf * im;
            }
          }
          if (pitch) {
            // field stones about 0.3 m across bedded in grey mortar, a tone per stone, dust in the joints; laid on the
            // bank's slope, so drawn on the map's axes (stretched a fifth up the 1:1.5 slope), or on its own. From afar
            // their average
            vec2 sp = faceP * 3.3;
            vec2 si = floor(sp), sf = fract(sp), sid = si, near = vec2(0.5);
            float d1 = 8.0, d2 = 8.0;
            for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
              vec2 g = vec2(float(x), float(y)), o = g + 0.15 + 0.7 * vec2(rhash(si + g), rhash(si + g + 17.31));
              float d = length(o - sf);
              if (d < d1) { d2 = d1; d1 = d; sid = si + g; near = o; } else if (d < d2) d2 = d;
            }
            float edge = (d2 - d1) * 0.5, fwS = fwidth(sp.x) + fwidth(sp.y);
            float detailS = 1.0 - smoothstep(0.2, 0.7, fwS);
            float mortar = 1.0 - smoothstep(0.045, 0.045 + fwS, edge);
            float tS = rhash(sid + 5.3), gl = clamp(dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.2, 0.6, 1.4);
            vec3 stone = mix(vec3(0.15, 0.14, 0.11), vec3(0.33, 0.30, 0.24), tS) * gl;
            vec3 mortarC = vec3(0.33, 0.32, 0.29) * mix(1.0, 0.7, smoothstep(0.5, 0.9, rnoise(wxz * 0.9 + 3.0)));
            vec3 avgS = vec3(0.25, 0.23, 0.19);
            base = mix(avgS, mix(stone, mortarC, mortar), detailS) * (1.0 - 0.25 * smoothstep(0.55, 0.9, rnoise(wxz * 0.15 + 21.0)));
            // each stone domed a little, the joints recessed
            vec2 dome = (sf - near) * (1.0 - mortar);
            if (!faceOwn && top) dome.y = -dome.y;                // (tangent space: east, north; the map's z runs south)
            tn = normalize(vec3(tn.xy * 0.4 + dome * 0.5 * detailS, 1.0));
            rough = 0.93;
          }
          if (riprap) {
            // grouted riprap (Kobina, 12 Nov 2026: "the stone pitching retaining wall material is shit, it should be a
            // grouted riprap with depth and a normal map"): quarried granite, rounded and irregular, set in a grey
            // cement grout and standing out of it. The vertex colour says how far (r: 0.25 m at 1), how big the stones
            // are (g: metres across) and a tone (b). Each stone a dome, lit by its own normal; on High and Ultra the view
            // steps into the face once (offset mapping), so the stones stand in front of the grout as the eye moves
            vec3 prm = vColor.rgb;
            diffuseColor.rgb = vec3(1.0);
            float depthM = prm.r * 0.25, size = max(0.15, prm.g), tone0 = prm.b;
            vec2 sp = faceP / size;
            float fwS = fwidth(sp.x) + fwidth(sp.y);
            float detailS = 1.0 - smoothstep(0.15, 0.6, fwS);
            #if DIRT_RELIEF > 0
            if (detailS > 0.0 && depthM > 0.0) {
              vec3 Vw = normalize(cameraPosition - (vRel + uOrigin));
              vec3 Vt = vec3(dot(Vw, T), dot(Vw, B), dot(Vw, nW));
              float h0 = rrStone(sp).w;
              sp -= Vt.xy / max(Vt.z, 0.35) * (1.0 - h0) * (depthM / size) * detailS;
            }
            #endif
            vec4 rs = rrStone(sp);
            float grout = 1.0 - smoothstep(0.0, 0.1 + fwS, rs.w);
            vec3 stoneC = mix(vec3(0.15, 0.145, 0.14), vec3(0.37, 0.355, 0.33), fract(rs.z * 7.13));
            stoneC = mix(stoneC, vec3(0.33, 0.25, 0.18), step(0.84, rs.z) * 0.7);           // the odd rust-brown stone
            stoneC = mix(stoneC, vec3(0.1, 0.1, 0.105), step(0.93, fract(rs.z * 3.7)) * 0.6);   // and the odd dark one
            float gl = clamp(dot(alb, vec3(0.2126, 0.7152, 0.0722)) / 0.2, 0.6, 1.4);
            // granite's speckle and each stone's own weathering, darker towards its rim
            float speck = rnoise(faceP * 23.0 + rs.z * 40.0);
            stoneC *= gl * mix(0.85, 1.12, tone0) * mix(0.82, 1.12, speck) * mix(0.78, 1.0, rs.w);
            vec3 groutC = vec3(0.31, 0.30, 0.28) * mix(1.0, 0.72, smoothstep(0.4, 0.9, rnoise(faceP * 1.7)));
            float ao = mix(0.5, 1.0, smoothstep(0.0, 0.5, rs.w));
            vec3 nearC = mix(stoneC, groutC, grout) * ao;
            // rain streaks down an upright face, a grimy band here and there; from afar their average
            float streak = top ? 0.0 : smoothstep(0.55, 1.0, rnoise(vec2(faceP.x * 2.3, faceP.y * 0.18))) * 0.22;
            base = mix(vec3(0.235, 0.225, 0.205), nearC, detailS) * (1.0 - streak) * (1.0 - 0.2 * smoothstep(0.55, 0.9, rnoise(faceP * 0.15 + 21.0)));
            // (a pillow: gently domed over its crown, falling away steeply at its rim)
            vec2 out2 = rs.xy / max(length(rs.xy), 1e-3);
            vec2 dome = (rs.xy * 0.7 + out2 * (1.0 - rs.w) * 1.5) * (1.0 - grout);
            tn = normalize(vec3(tn.xy * 0.35 + (speck - 0.5) * 0.25 + dome * detailS, 1.0));
            rough = mix(0.8, 0.96, grout);
          }
          if (panel && !top) {
            // 1.5 m panels in staggered rows, 2 cm joints, a tone per panel, rain streaks under the joints
            vec2 wp = vec2(abs(nW.x) > abs(nW.z) ? vRel.z + mod(uOrigin.z, 3.0) : vRel.x + mod(uOrigin.x, 3.0), vRel.y + uOrigin.y);
            float row = floor(wp.y / 1.5);
            vec2 pc = vec2((wp.x + 0.75 * mod(row, 2.0)) / 1.5, wp.y / 1.5);
            vec2 f = fract(pc), fw2 = fwidth(pc);
            float jx = 1.0 - smoothstep(0.012, 0.012 + fw2.x * 1.5, min(f.x, 1.0 - f.x));
            float jy = 1.0 - smoothstep(0.012, 0.012 + fw2.y * 1.5, min(f.y, 1.0 - f.y));
            float joint = max(jx, jy) * (1.0 - smoothstep(0.08, 0.2, max(fw2.x, fw2.y)));
            float tonePanel = rhash(floor(pc) + vec2(row * 3.1, 7.7));
            float streak = smoothstep(0.55, 1.0, rnoise(vec2(wp.x * 3.0, wp.y * 0.25))) * (1.0 - f.y) * 0.25;
            base *= (0.9 + 0.16 * tonePanel) * (1.0 - 0.5 * joint) * (1.0 - streak);
          }
          if (pav) {
            // block paving: the vertex colour is the pattern, not a tint (src/gen/roads.ts paverParams), worked out above
            vec3 prm = vColor.rgb;
            diffuseColor.rgb = vec3(1.0);
            float d = pvD, fw = pvFw, ca = pvCa, sa = pvSa;
            vec2 dir = pvDir; ivec3 id = pvId; int pat = pvPat, scheme = pvScheme;
            float detail = (1.0 - smoothstep(0.35, 1.1, fw)) * (top ? 1.0 : 0.0);
            // colours (linear): grey concrete, faded terracotta, charcoal, ochre, yellow, buff
            vec3 grey = vec3(0.19, 0.185, 0.172), red = vec3(0.25, 0.115, 0.085), dark = vec3(0.06, 0.059, 0.057), ochre = vec3(0.33, 0.2, 0.08);
            vec3 yellow = vec3(0.42, 0.31, 0.06), buff = vec3(0.34, 0.28, 0.19), charcoal = vec3(0.075, 0.073, 0.07);
            float r1 = pvRand(id, 1u), r2 = pvRand(id, 2u);
            vec3 c0 = grey, cAvg = grey;
            if (scheme == 1) { c0 = red; cAvg = red; }
            else if (scheme == 2) { bool band = pat == 0 ? (((id.x % 5) + 5) % 5 == 0) : (((id.y % 7) + 7) % 7 == 0); c0 = band ? red : grey; cAvg = mix(grey, red, 0.2); }
            else if (scheme == 3) { c0 = r2 < 0.18 ? dark : grey; cAvg = mix(grey, dark, 0.18); }
            else if (scheme == 4) { ivec2 b = (pat == 0 ? id.xy / ivec2(3) : id.xy / ivec2(3, 6)); bool odd = ((b.x + b.y) & 1) == 1; c0 = odd ? red : grey; cAvg = mix(grey, red, 0.5); }
            else if (scheme == 5) { c0 = r2 < 0.3 ? ochre : grey; cAvg = mix(grey, ochre, 0.3); }
            else if (scheme == 6) { c0 = charcoal; cAvg = charcoal; }
            else if (scheme == 7) { c0 = r2 < 0.5 ? yellow : grey; cAvg = mix(grey, yellow, 0.5); }
            else if (scheme == 8) { c0 = r2 < 0.34 ? red : r2 < 0.67 ? yellow : grey; cAvg = (red + yellow + grey) / 3.0; }
            else if (scheme == 9) { c0 = buff; cAvg = buff; }
            float tone = 0.8 + prm.b * 0.5;
            float r3 = pvRand(id, 5u);
            vec3 brick = c0 * (0.8 + 0.36 * r1) * tone * (r3 < 0.06 ? 0.72 : 1.0);    // the odd stained or newer brick
            // each block's grain: its patch of the concrete scan, as light and dark about the scan's own mean
            float gl = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
            brick *= mix(1.0, clamp(gl, 0.55, 1.5), 0.75 * uTex);
            // joints: 6 mm, sand and laterite dust; chamfered edges 8 mm, worn and chipped here and there
            float jw = 0.03, bw = 0.08;
            float joint = 1.0 - smoothstep(jw - fw * 0.5, jw + fw * 0.5, d);
            float bevel = 1.0 - smoothstep(jw, bw, d);
            float chip = smoothstep(0.62, 0.9, rnoise(wxz * 9.0 + vec2(float(id.x), float(id.y)) * 0.37)) * bevel;
            vec3 jointCol = vec3(0.07, 0.05, 0.038);
            float dust = smoothstep(0.45, 0.8, rnoise(wxz * 0.6 + 4.0)) * 0.5 + smoothstep(0.6, 0.9, rnoise(wxz * 3.1)) * 0.25;
            float grime = smoothstep(0.35, 0.85, rnoise(wxz * 0.22 + 9.0)) * 0.22 + smoothstep(0.55, 0.9, rnoise(wxz * 1.3 + 2.0)) * 0.12;
            vec3 dustCol = vec3(0.2, 0.12, 0.075);
            vec3 near = mix(brick * (1.0 - 0.22 * bevel) * (1.0 - 0.35 * chip), jointCol, joint * 0.9);
            near = mix(near, dustCol, (dust * 0.4 + chip * 0.3) * (1.0 - joint));
            near *= 1.0 - grime;
            // from afar: the average of bricks and joints, with the same dust and grime
            vec3 far = mix(cAvg * tone * 0.9, dustCol, dust * 0.35) * (1.0 - grime);
            alb = mix(far, near, detail);
            base = alb;
            rough = mix(0.88, mix(0.8 + 0.12 * r2, 0.97, joint), detail);
            // chamfer and a slightly uneven bed: each brick tilts a little; the scan's pores and pits on its face
            vec2 tilt = (vec2(pvRand(id, 3u), pvRand(id, 4u)) - 0.5) * 0.05;
            vec2 g = (dir * bevel * 0.55 + tilt) * detail;
            vec2 gm = vec2(ca * g.x - sa * g.y, sa * g.x + ca * g.y);   // laying axes -> map axes
            tn = normalize(vec3(gm + tn.xy * 0.8 * detail * uTex * (1.0 - joint), 1.0));
            orm.r = mix(1.0, 0.7, joint * detail);
          }
          if (tactile) {
            // blister paving (Kobina: "for blind people"): 400 mm flags, domes 25 mm across on 66.7 mm centres, in the
            // vertex colour (buff or red) over the scan's grain. The origin is a whole number of flags and domes away
            // (512 m = 1280 flags = 7680 domes), so the pattern needs no origin term
            vec2 tp = vec2(vRel.x, -vRel.z);
            vec2 dc = tp / 0.06667, dq = fract(dc) - 0.5;
            vec2 fq = tp / 0.4, ff = fract(fq);
            float fwT = fwidth(dc.x) + fwidth(dc.y);
            float detailT = 1.0 - smoothstep(0.25, 0.7, fwT);
            float rr = length(dq) * 0.06667 / 0.0125;                 // 1 at a dome's rim
            float dome = (1.0 - smoothstep(0.85, 1.0, rr)) * detailT;
            float fwF = fwidth(fq.x) + fwidth(fq.y);
            float jointT = (1.0 - smoothstep(0.01, 0.01 + fwF, min(min(ff.x, 1.0 - ff.x), min(ff.y, 1.0 - ff.y)))) * (1.0 - smoothstep(0.05, 0.15, fwF));
            float gt = dot(alb, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(textureLod(uAlbedo, vec3(0.5, 0.5, lay), 12.0).rgb, vec3(0.2126, 0.7152, 0.0722)));
            base = vec3(0.55) * mix(1.0, clamp(gt, 0.6, 1.4), 0.6) * (1.0 - 0.45 * jointT) * (1.0 - 0.18 * smoothstep(0.7, 1.0, rr) * detailT);
            vec2 dn = dq * dome * 1.6;
            tn = normalize(vec3(dn.x + tn.x * 0.3, -dn.y + tn.y * 0.3, 1.0));
            rough = mix(0.82, 0.7, dome);
          }
          float useTex = pav ? 1.0 : uTex;                      // block paving is procedural: its grain waits for the textures
          #if GRASS > 0
          if (grassy) useTex = uGrOn;                           // (the grass's normal is the terrain's scan's)
          #endif
          diffuseColor.rgb *= base * (0.86 + 0.28 * macro) * mix(1.0, mix(1.0, orm.r, 0.55), useTex);
          // the mirage is a reflection: darker albedo, near-mirror roughness, the sky comes from the environment map
          diffuseColor.rgb *= 1.0 - 0.6 * mir;
          roughnessFactor = mix(rough, 0.04, mir);
          vec3 nP = normalize(T * tn.x * useTex + B * tn.y * useTex + nW * mix(1.0, max(tn.z, 0.2), useTex));
          #if ROAD_WEAR > 0
          { vec2 sw = slope.x * gS + slope.y * gT + grain; nP = normalize(nP - vec3(sw.x, 0.0, sw.y)); }
          #endif
          normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
        }`);
    if (gc > 0) sh.fragmentShader = grassCanopyLight(sh.fragmentShader);
  };
  m.customProgramCacheKey = () => `road-solid-${wear}-${grass}-${relief}-gc${gc}`;
  return m;
}

/** Procedural decals: kinds from src/gen/roads.ts DK. */
export function createDecalMaterial(u: RoadUniforms, shared: SharedUniforms, wear = 0): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    transparent: true, depthWrite: false, flatShading: true, roughness: 0.75, metalness: 0,
    // (DECAL_Y over the road, and drawn a pixel's depth nearer than the road, whose own offset is -1, -4: src/main.ts)
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
  });
  stencilCut(m);
  m.defines = { ...m.defines, ROAD_WEAR: wear };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uOrigin: u.uOrigin, uWearNoise: u.uWearNoise, uNight: shared.uNight, uHaze: shared.uHaze }, streetLightUniforms(shared));
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', /* glsl */ `#include <common>
        attribute vec2 aUv;
        attribute vec4 aPrm;
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vDUv = aUv; vPrm = aPrm;${FAR_LIFT}${VERT_REL}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec2 vDUv;
        flat varying vec4 vPrm;
        varying vec3 vRel;
        uniform vec3 uOrigin;
        uniform float uNight;
        ${HAZE_PARS}
        ${NOISE}
        #if ROAD_WEAR > 0
        ${WEAR_NOISE}
        #endif
        ${STREETLIGHT_GLSL}
        // signed coverage of [a, b] along x, anti-aliased by the pixel footprint w
        float band(float x, float a, float b, float w){ return clamp(min(x - a, b - x) / max(w, 1e-4) + 0.5, 0.0, 1.0); }
        // the lane arrows' shapes: distance to a segment, signed distance to a triangle (negative inside; I. Quilez)
        float arrowSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
        float arrowTri(vec2 p, vec2 p0, vec2 p1, vec2 p2){
          vec2 e0 = p1 - p0, e1 = p2 - p1, e2 = p0 - p2, v0 = p - p0, v1 = p - p1, v2 = p - p2;
          vec2 q0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0), q1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
          vec2 q2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
          float s = sign(e0.x * e2.y - e0.y * e2.x);
          vec2 d = min(min(vec2(dot(q0, q0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(q1, q1), s * (v1.x * e1.y - v1.y * e1.x))),
                       vec2(dot(q2, q2), s * (v2.x * e2.y - v2.y * e2.x)));
          return -sqrt(d.x) * sign(d.y);
        }`)
      .replace('#include <map_fragment>', /* glsl */ `
        float dRough = 0.62;
        {
          int kind = int(vPrm.x + 0.5);
          float fade = vPrm.y / 255.0, seed = vPrm.z;
          float along = vDUv.x, across = vDUv.y;
          vec2 wxz = vRel.xz + uOrigin.xz;
          float fw = fwidth(along) * 1.2;
          vec3 paint = vec3(0.74, 0.73, 0.69);
          vec3 col = paint; float a = 0.0; float rough = 0.62;
          #if ROAD_WEAR > 0
          // road paint: worn through in patches, crazed and chipped close up, greyed by dust and tyres
          int sd = int(seed);
          float mpp = fwidth(vRel.x) + fwidth(vRel.z);                // metres a pixel
          float fineW = 1.0 - smoothstep(0.1, 0.4, mpp);
          float n2 = wn(vRel.xz, 0.375, sd);
          float wear = smoothstep(0.18, 0.62, (fineW > 0.0 ? mix(0.5, wn(vRel.xz, 2.75, sd + 1), fineW) : 0.5) * 0.6 + n2 * 0.4 + fade * 0.45 - 0.2);
          float chipW = 1.0 - smoothstep(0.012, 0.05, mpp);
          if (chipW > 0.0) {
            float chips = smoothstep(0.56, 0.74, wn(vRel.xz, 11.0, sd + 2) * 0.55 + wn(vRel.xz, 37.0, sd + 3) * 0.45 + (1.0 - fade) * 0.22);
            wear *= 1.0 - 0.9 * chips * chipW;
          }
          paint = mix(paint, paint * vec3(0.6, 0.54, 0.46), clamp(smoothstep(0.3, 0.8, n2) * 0.55 + (1.0 - fade) * 0.35 + 0.1, 0.0, 1.0));
          col = paint;
          #else
          float fineW = 1.0 - smoothstep(0.3, 1.0, fwidth(wxz.x * 2.7) + fwidth(wxz.y * 2.7));
          float wear = smoothstep(0.18, 0.62, mix(0.5, rnoise(wxz * 2.7 + seed), fineW) * 0.6 + rnoise(wxz * 0.35 + seed) * 0.4 + fade * 0.45 - 0.2);
          #endif
          if (kind == 1) { float ph = mod(along + seed * 0.03, 9.0); a = band(ph, 0.0, 3.0, fw); }
          else if (kind == 2 || kind == 4 || kind == 5) { a = 1.0; }
          else if (kind == 3) { float ph = mod(along + seed * 0.03, 12.0); a = band(ph, 0.0, 3.0, fw); }
          else if (kind == 6) { float ph = mod(along, 1.0); a = band(ph, 0.25, 0.75, fw); }
          if (kind >= 1 && kind <= 6) {
            // the paint's colour (the size byte: 0 white, 1 yellow, 2 a concrete slab's joint: the roads drawn in the
            // editor, src/roads/cityMesh.ts markingDecals; the city's lines are all 0)
            int pc = int(vPrm.w + 0.5);
            if (pc == 1) col *= vec3(0.86, 0.66, 0.11);
            if (pc == 2) { col = vec3(0.04, 0.039, 0.036); rough = 0.95; a *= 0.8; }
            else a *= fade * wear;
          }
          else if (kind == 7) {                      // wheel ruts: compacted, darker laterite
            col = vec3(0.22, 0.10, 0.055); rough = 0.8;
            a = (1.0 - across * across) * (0.25 + 0.2 * rnoise(wxz * 0.9 + seed));
          } else if (kind == 8) {                    // dust on asphalt edges / loose laterite spilling off unpaved roads
            bool spill = vPrm.w > 0.5;
            col = spill ? vec3(0.30, 0.16, 0.085) : vec3(0.33, 0.21, 0.13); rough = 0.95;
            float t = 1.0 - clamp(across, 0.0, 1.0);
            float br = rnoise(wxz * 0.8 + seed) * 0.65 + rnoise(wxz * 3.1 + seed) * 0.35;
            a = fade * t * t * smoothstep(0.15, 0.75, br) * (spill ? 0.9 : 0.75);
          } else {                                   // blobs: uv in 0..1
            vec2 p = vec2(along, across);
            vec2 q = (p - 0.5) * 2.0;
            float n = rnoise(wxz * 1.7 + seed);
            if (kind == 9) {                         // patch: fresher or greyer asphalt, ragged edges
              float e = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
              a = smoothstep(0.0, 0.08, e + (n - 0.5) * 0.14) * fade * 0.45;
              col = mod(seed, 2.0) < 1.0 ? vec3(0.022, 0.022, 0.021) : vec3(0.07, 0.068, 0.064);
              rough = 0.9;
            } else if (kind == 12) {                 // gully grate: iron frame with slots, along the kerb
              float fr = min(min(p.x, 1.0 - p.x), min(p.y, 1.0 - p.y));
              float slots = step(0.5, fract(p.x * 7.0)) * step(0.16, fr);
              a = 0.95; col = mix(vec3(0.05, 0.048, 0.045), vec3(0.006), slots); rough = 0.55;
            } else if (kind == 13) {                 // manhole cover: round, ringed, a little shiny
              float r = length(q);
              a = 1.0 - smoothstep(0.9, 1.0, r);
              float ring = smoothstep(0.78, 0.82, r) * (1.0 - smoothstep(0.86, 0.9, r));
              float hatch = step(0.5, fract((p.x + p.y) * 9.0)) * 0.3;
              col = mix(vec3(0.045, 0.043, 0.04) * (0.85 + hatch), vec3(0.11, 0.1, 0.09), ring); rough = 0.45;
            } else if (kind == 14) {                 // lane arrow, in metres: qa.x along from the tail, qa.y across
              // types (src/gen/roads.ts arrowDecal): 1 straight, 2 left, 3 right, 4 straight and left, 5 straight and
              // right, 6 left and right. The quad is 5 m long and +-0.45 m (straight) or +-1.1 m across, +y the left
              // of travel. A stem, a straight head, and a turn that leaves the stem in a curve and ends in a head
              // pointing 60 degrees out (Kobina, 15 Nov 2026: the turn arrows "look ugly", and bent the wrong way)
              int at = int(vPrm.w + 0.5);
              vec2 qa = vec2(p.x * 5.0, p.y * (at == 1 ? 0.45 : 1.1));
              float aa = max(fwidth(qa.x), fwidth(qa.y)) * 0.75 + 0.004;
              bool ahead = at == 1 || at == 4 || at == 5;
              float d = arrowSeg(qa, vec2(0.0), vec2(ahead ? 3.42 : 3.02, 0.0)) - 0.09;
              if (ahead) d = min(d, arrowTri(qa, vec2(3.3, 0.43), vec2(3.3, -0.43), vec2(5.0, 0.0)));
              if (at != 1) {
                float b0 = ahead ? 1.15 : 3.0;       // where the turn leaves the stem (lower beside a straight head)
                for (int k = 0; k < 2; k++) {
                  if (k == 1 && at != 6) break;
                  float side = (at == 3 || at == 5 || k == 1) ? -1.0 : 1.0;
                  vec2 r = vec2(qa.x, qa.y * side);
                  vec2 A = vec2(b0, 0.0), C = vec2(b0 + 0.6, 0.0), E = vec2(b0 + 0.85, 0.45);
                  vec2 P1 = mix(mix(A, C, 0.34), mix(C, E, 0.34), 0.34), P2 = mix(mix(A, C, 0.67), mix(C, E, 0.67), 0.67);
                  float dc = min(min(arrowSeg(r, A, P1), arrowSeg(r, P1, P2)), arrowSeg(r, P2, E)) - 0.09;
                  vec2 nn = normalize(E - C), pp = vec2(-nn.y, nn.x);
                  d = min(d, min(dc, arrowTri(r, E + pp * 0.38, E - pp * 0.38, E + nn * 0.7)));
                }
              }
              a = clamp(0.5 - d / aa, 0.0, 1.0) * fade * wear;
            } else if (kind == 16) {                 // a steel finger joint across a deck, in metres: p.x along from its line, p.y across
              // (src/gen/deck.ts deckJoints; Kobina's picture, 15 Nov 2026): two plates 0.34 m each side, a row of bolts
              // on each, their fingers interlocking across the open gap between them, which is dark; a black seal where
              // they meet the asphalt. Each edge is smoothed by its own footprint on the screen; where the fingers are
              // finer across than the pixels, the gap is drawn as its share of the cross-section at that point along
              // (darkest beyond the fingers' tips), so seen down the road it stays a dark band, not a shimmer
              float ax = fwidth(p.x) + 0.001;
              float fineY = 1.0 - smoothstep(0.01, 0.026, fwidth(p.y));
              const float JP = 0.13, JW = 0.019, JR = 0.13, JT = 0.105;
              float uA = (fract(p.y / JP) - 0.5) * JP, uB = (fract(p.y / JP + 0.5) - 0.5) * JP;
              float fA = arrowSeg(vec2(p.x, uA), vec2(-JR - 0.05, 0.0), vec2(JT - JW, 0.0)) - JW;
              float fB = arrowSeg(vec2(p.x, uB), vec2(JR + 0.05, 0.0), vec2(-JT + JW, 0.0)) - JW;
              float jsd = min(min(fA, fB), min(p.x + JR, JR - p.x));         // under 0 on the steel
              float sharp = clamp(0.5 + jsd / (fwidth(jsd) + 1e-4), 0.0, 1.0);
              float ex = abs(p.x);
              float share = mix(1.0 - 4.0 * JW / JP, 1.0 - 2.0 * JW / JP, smoothstep(JT - 2.0 * JW, JT, ex)) * clamp(0.5 + (JR - ex) / ax, 0.0, 1.0);
              float gap = mix(share, sharp, fineY);
              float by = (fract(p.y / 0.3 + (p.x > 0.0 ? 0.5 : 0.0)) - 0.5) * 0.3;
              float bd = length(vec2(ex - 0.235, by)) - 0.022;
              float bolt = clamp(0.5 - bd / (fwidth(bd) + 1e-4), 0.0, 1.0) * fineY;
              float rim = clamp(0.5 - (abs(bd + 0.008) - 0.006) / (fwidth(bd) + 1e-4), 0.0, 1.0) * fineY;
              float seal = clamp(0.5 + (ex - 0.31) / ax, 0.0, 1.0);
              vec3 steel = vec3(0.2, 0.198, 0.19) * (0.84 + 0.3 * n);
              col = mix(steel, vec3(0.01, 0.0095, 0.009), gap);
              col = mix(mix(col, steel * 0.6, bolt * 0.8), steel * 1.2, rim * 0.5);
              col = mix(col, vec3(0.016, 0.015, 0.014), seal);
              a = clamp(0.5 - (ex - 0.34) / ax, 0.0, 1.0);
              rough = mix(mix(0.58, 0.95, gap), 0.9, seal);
            } else if (kind == 15) {                 // puddle in a laterite low spot: dark, wet, glossy, muddy rim
              float r = length(q) + (n - 0.5) * 0.45;
              a = (1.0 - smoothstep(0.55, 0.95, r)) * 0.85;
              col = mix(vec3(0.045, 0.03, 0.022), vec3(0.16, 0.085, 0.05), smoothstep(0.35, 0.85, r));
              rough = mix(0.08, 0.7, smoothstep(0.4, 0.8, r));
            } else if (kind == 10) {                 // pothole: dark hollow, crumbly rim
              float r = length(q) + (n - 0.5) * 0.35;
              a = (1.0 - smoothstep(0.75, 0.95, r)) * fade;
              col = mix(vec3(0.008, 0.007, 0.006), vec3(0.09, 0.07, 0.055), smoothstep(0.3, 0.85, r));
              rough = 1.0;
            } else {                                 // oil stain: soft and a little glossy
              float r = length(q);
              a = (1.0 - smoothstep(0.15, 1.0, r)) * (0.55 + 0.45 * n) * 0.5 * fade;
              col = vec3(0.006, 0.006, 0.006); rough = 0.35;
            }
          }
          if (a < 0.004) discard;
          diffuseColor = vec4(col, a * opacity);
          dRough = rough;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dRough;')
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, '(vRel + uOrigin)'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vRel + uOrigin));      // by day the night texture is not read`);
  };
  m.customProgramCacheKey = () => `road-decal-${wear}`;
  return m;
}

/** Writes 1 into the stencil buffer over open drains; drawn after opaque geometry that may occlude it. */
export function createDrainMaskMaterial(): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    colorWrite: false, depthWrite: false, depthTest: true,
    stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
    stencilWriteMask: 0xff, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
}

/** Load the three road texture arrays (KTX2, Basis Universal transcoded to what the GPU supports). */
export async function loadRoadTextures(renderer: THREE.WebGLRenderer, u: RoadUniforms, albedoVariant: 'uastc' | 'etc1s', aniso = 0): Promise<{ bytes: number; gpuBytes: number; format: string }> {
  const base = `${import.meta.env.BASE_URL}textures/`;
  const files = [albedoVariant === 'etc1s' ? 'roads_albedo_etc1s.ktx2' : 'roads_albedo.ktx2', 'roads_normal.ktx2', 'roads_orm.ktx2'];
  const r = await loadKtx2(renderer, files.map((f) => base + f), { repeat: true, color: [true, false, false], aniso });
  [u.uAlbedo.value, u.uNormal.value, u.uOrm.value] = r.textures;
  u.uTex.value = 1;
  return r;
}
