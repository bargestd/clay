// The grass's look in one place, for the three things that draw grass: the terrain's grass shader (terrain.ts, where the
// ground classes say grass), the hand-built sites' lawns (heroMaterial.ts, the `lawn` finish) and the blades that stand
// on both (grass.ts). Each takes the patches, the green, the share of the ground that is grass and the gusts from here,
// so a blade has the colour of the ground it grows from and the blades are as dense as the ground is green.
// Coordinates are local map metres (x east, y north): vec2(world.x, -world.z).
import * as THREE from 'three';
import { SEA_BREEZE, wind } from '../core/wind';

/** The medians edited in the editor (Kobina, 10 Nov 2026: "Yes, do it", the median's green strip to follow its
 *  outline): a mask over their rectangle (src/render/grass.ts draws it from their outlines: r 1 where a median's grass
 *  is now, 0 where it was picked and is no longer; g 1 inside either), read by the roads' material on its surfaces and by
 *  the grass field's road stand-ins. Its rectangle: world x, z of its corner and its size (size 0: none edited). */
export const turfMask = { uTurfMask: { value: null as THREE.Texture | null }, uTurfMaskR: { value: new THREE.Vector4() } };
export const TURF_MASK_GLSL = /* glsl */ `
  uniform sampler2D uTurfMask;
  uniform vec4 uTurfMaskR;
  // at world (x, z): 1 an edited median's grass, 0 where one was and no longer is, -1 neither
  float turfMaskAt(vec2 wxz) {
    if (uTurfMaskR.z <= 0.0) return -1.0;
    vec2 tm = (wxz - uTurfMaskR.xy) / uTurfMaskR.zw;
    if (tm.x <= 0.0 || tm.y <= 0.0 || tm.x >= 1.0 || tm.y >= 1.0) return -1.0;
    vec2 mk = texture(uTurfMask, tm).rg;
    return mk.g < 0.5 ? -1.0 : mk.r;
  }`;

/** the wind over the grass, the world's one (src/core/wind.ts; Kobina, 7 Dec 2026: one wind for everything): the way it
 *  blows (x east, y north, a unit vector), its speed as a share of the sea breeze the grass was tuned in (1 at 4.5 m/s, 0
 *  still air: each patch's own Wind is times this), its gust. Before, a fixed east-north-east and the patch's Wind alone.
 *  `uWindAir` in the grass's shaders (the blades, the plants, the terrain's and the roads' grass); kept in step by
 *  grassWindSync, once a frame and only on a change */
export const grassWind = { uWindAir: { value: new THREE.Vector4() } };
let grassWindAt = -1;
export function grassWindSync(): void {
  if (grassWindAt === wind.version) return;
  grassWindAt = wind.version;
  const to = ((wind.from + 180) * Math.PI) / 180;
  grassWind.uWindAir.value.set(Math.sin(to), Math.cos(to), wind.speed / SEA_BREEZE.speed, wind.gust);
}
grassWindSync();

export const GRASS_GLSL = /* glsl */ `
  float grsHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float grsNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grsHash(i), grsHash(i + vec2(1,0)), u.x), mix(grsHash(i + vec2(0,1)), grsHash(i + vec2(1,1)), u.x), u.y); }
  // patches of a few tens of metres, and smaller ones in them: greener and denser where high
  float grassPatch(vec2 wxz) { return grsNoise(wxz * 0.031) * 0.6 + grsNoise(wxz * 0.19 + 3.1) * 0.4; }
  // lushness from the season's dryness (0 the rains .. 1 harmattan)
  float grassLush(float dry) { return 1.0 - 0.7 * dry; }
  // the grass's colour (linear): straw-olive where the patch is low, deep green where it is high, greener in the rains
  vec3 grassGreen(float pch, float lush) {
    return mix(vec3(0.21, 0.23, 0.085), vec3(0.085, 0.19, 0.04), clamp(smoothstep(0.2, 0.75, pch) * lush + 0.25 * lush, 0.0, 1.0));
  }
  // how much of the ground is grass, from the ground classes' share of grass (g): thinner in the dry season and the low patches
  float grassCover(float g, float pch, float lush) { return g * (0.45 + 0.45 * lush) * (0.7 + 0.3 * smoothstep(0.15, 0.5, pch)); }
  // gusts crossing the grass (0..1): bands of a few tens of metres and smaller, travelling downwind; t in seconds
  float grassGust(vec2 wxz, float t) {
    return grsNoise(wxz * 0.045 + t * vec2(0.42, 0.29)) * 0.65 + grsNoise(wxz * 0.16 + t * vec2(0.9, 0.62)) * 0.35;
  }
  // how withered the grass is at p (0 green .. 1 dead): k.x how much of it, k.y how patchy (0: all of it alike; 1: that
  // share of the ground dead, the rest green), k.z one over a patch's size (m), k.w the noise's level that share of the
  // ground lies over (settings.ts witherOf). Nothing looked up where none is
  float grassWither(vec2 p, vec4 k) {
    if (k.x <= 0.0 || k.y <= 0.0) return k.x;
    vec2 q = p * k.z;
    float n = grsNoise(q + 17.3) * 0.6 + grsNoise(mat2(0.8, 0.6, -0.6, 0.8) * q * 2.7 + 5.1) * 0.28 + grsNoise(q * 7.9) * 0.12;
    return mix(k.x, smoothstep(k.w - 0.09, k.w + 0.15, n), k.y);
  }
  // dried (x, as grassWither) and wilted (y; w: its share and level) at p, the noise looked up once
  vec2 grassWither2(vec2 p, vec4 k, vec2 w) {
    if (k.y <= 0.0 || max(k.x, w.x) <= 0.0) return vec2(k.x, w.x);
    vec2 q = p * k.z;
    float n = grsNoise(q + 17.3) * 0.6 + grsNoise(mat2(0.8, 0.6, -0.6, 0.8) * q * 2.7 + 5.1) * 0.28 + grsNoise(q * 7.9) * 0.12;
    return vec2(k.x > 0.0 ? mix(k.x, smoothstep(k.w - 0.09, k.w + 0.15, n), k.y) : 0.0, w.x > 0.0 ? mix(w.x, smoothstep(w.y - 0.09, w.y + 0.15, n), k.y) : 0.0);
  }
  // the ground's grass colour c withered by w: to straw, then the bleached straw of grass long dead
  vec3 grassStraw(vec3 c, float w) {
    float l = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)) / 0.15, 0.5, 1.5);
    return mix(c, mix(vec3(0.27, 0.235, 0.065), vec3(0.36, 0.29, 0.12), smoothstep(0.35, 1.0, w)) * l, smoothstep(0.0, 0.7, w));
  }
  // the mower's way at p, over one swath and back over the next: 1 going along, -1 coming back. pat: 2 stripes, 3 squares
  // (cut twice, across), 4 rings round c; wid a swath (m), ang the way (radians from north, clockwise), px a pixel there
  // (m): drawn no finer than that, and gone to its mean where a swath is under a pixel
  float grassSwath(float x, float fw) {
    return clamp((abs(fract(x * 0.5) - 0.5) * 4.0 - 1.0) / max(2.0 * fw, 0.06), -1.0, 1.0) * (1.0 - smoothstep(0.5, 1.5, fw));
  }
  float grassMow(vec2 p, vec2 c, float pat, float wid, float ang, float px, out vec2 along) {
    vec2 q = p - c;
    along = vec2(sin(ang), cos(ang));
    if (pat < 1.5) return 0.0;
    float fw = px / wid;
    if (pat > 3.5) { float r = length(q); if (r > 0.05) along = vec2(q.y, -q.x) / r; return grassSwath(r / wid, fw); }
    float s = grassSwath(dot(q, vec2(along.y, -along.x)) / wid, fw);
    return pat > 2.5 ? s * grassSwath(dot(q, along) / wid, fw) : s;
  }
  // its shade: blades laid away from the eye throw more light back than blades laid towards it, most looking along the
  // swaths; tc: towards the eye (map axes, its level part of a unit vector)
  float grassMowShade(float s, vec2 along, vec2 tc, float strength) { return 1.0 - 0.34 * strength * s * (0.65 + 0.35 * dot(along, tc)); }`;

/** the withering of the grass in no patch (All grass's) and of the roads' grass (Road grass's), as grassWither takes it:
 *  set from their settings on every preset (src/render/turfMap.ts setGrassDry) */
export const grassDry = { uGDry: { value: new THREE.Vector4(0, 0, 0.1, 1) }, uGDryR: { value: new THREE.Vector4(0, 0, 0.1, 1) }, uGWilt: { value: new THREE.Vector2(0, 1) } };

/** The turf map (20 Dec 2026, Kobina: "an option for sharp edges ... select one or more nodes and define which kind of
 *  edge should be there"; src/render/turfMap.ts makes it, wasm/accra-grass turf.rs draws it): the grass patches round the
 *  camera as signed distances to their outlines, at three sizes of texel, with each patch's settings for the ground. It
 *  lies in rows of its own under the ground classes in their texture (uCls, declared by the shader), so it takes no
 *  sampler: the terrain's shader has none left. */
/** a texture of the map's two bytes a texel */
export function turfTexture(w: number, h: number): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(w * h * 2), w, h, THREE.RGIntegerFormat, THREE.UnsignedByteType);
  t.internalFormat = 'RG8UI';
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
export const turfU = {
  uTfOn: { value: 0 }, uTfN: { value: 0 },
  uTfA: { value: new THREE.Vector4() }, uTfB: { value: new THREE.Vector4() }, uTfC: { value: new THREE.Vector4() },
  uTfOA: { value: new THREE.Vector2() }, uTfOB: { value: new THREE.Vector2() }, uTfOC: { value: new THREE.Vector2() }, uTfOT: { value: new THREE.Vector2() },
  uTfMap: { value: turfTexture(1, 1) },
};
const turfGlsl = (tex: string, oA: string, oB: string, oC: string) => /* glsl */ `
  uniform float uTfOn;                     // 1 while there are patches
  uniform float uTfN;                      // a level's texels a side
  uniform vec4 uTfA; uniform vec4 uTfB; uniform vec4 uTfC;   // the levels, finest first: west and north edges (world x, z), 1 / a texel (m), metres a step of distance
  uniform vec2 uTfOA; uniform vec2 uTfOB; uniform vec2 uTfOC; uniform vec2 uTfOT;   // where each lies in the texture, and the settings' rows
  // at a point: the distance to the nearest outline that shows (m, more than 0 inside it), how sharp it is there, the
  // patch inside it and the one outside (0: the ground's own), the way in (a unit vector, world x and z, or none)
  float tfD; float tfS; int tfI; int tfO; vec2 tfW;
  bool turfAt(vec2 w) {
    tfD = -1e3; tfS = 0.0; tfI = 0; tfO = 0; tfW = vec2(0.0);
    if (uTfOn < 0.5) return false;
    vec4 L = uTfA; vec2 o = ${oA}, q = (w - L.xy) * L.z;
    if (min(q.x, q.y) < 1.0 || max(q.x, q.y) > uTfN - 1.0) {
      L = uTfB; o = ${oB}; q = (w - L.xy) * L.z;
      if (min(q.x, q.y) < 1.0 || max(q.x, q.y) > uTfN - 1.0) {
        L = uTfC; o = ${oC}; q = (w - L.xy) * L.z;
        if (min(q.x, q.y) < 1.0 || max(q.x, q.y) > uTfN - 1.0) return false;
      }
    }
    uvec2 sl = texelFetch(${tex}, ivec2(o + vec2(uTfN, 0.0) + floor(q)), 0).rg;
    if (sl.r == 0u) return false;
    tfI = int(sl.r); tfO = int(sl.g);
    q -= 0.5;
    ivec2 i = ivec2(o + floor(q));
    vec2 f = fract(q);
    vec2 a = vec2(texelFetch(${tex}, i, 0).rg), b = vec2(texelFetch(${tex}, i + ivec2(1, 0), 0).rg);
    vec2 c = vec2(texelFetch(${tex}, i + ivec2(0, 1), 0).rg), e = vec2(texelFetch(${tex}, i + ivec2(1, 1), 0).rg);
    vec4 d = (vec4(a.x, b.x, c.x, e.x) - 128.0) * L.w;
    // (a corner whose nearest outline is another, on its other side, jumps by more than a texel can: it counts as the
    // nearest corner's, or an outline would show where the two meet)
    float dn = f.y < 0.5 ? (f.x < 0.5 ? d.x : d.y) : (f.x < 0.5 ? d.z : d.w), j = 1.7 / L.z + 2.0 * L.w;
    d = mix(d, vec4(dn), step(vec4(j), abs(d - dn)));
    tfD = mix(mix(d.x, d.y, f.x), mix(d.z, d.w, f.x), f.y);
    tfS = mix(mix(a.y, b.y, f.x), mix(c.y, e.y, f.x), f.y) / 255.0;
    vec2 g = vec2(mix(d.y - d.x, d.w - d.z, f.y), mix(d.z - d.x, d.w - d.y, f.x));
    float l = dot(g, g);
    tfW = l > 1e-8 ? g * inversesqrt(l) : vec2(0.0);
    return true;
  }
  // how far a natural edge wanders from its outline (m), from the ground classes' own border noises (terrain.ts gj)
  // (gone by 3.8 m either side: the finest level knows no further than 4 m, and there no edge is near, sharp or not; a
  // wander of 4 m there let bare ground through in the middle of a pitch, 20 Dec 2026)
  float turfWander(vec4 j) { return ((j.x - 0.5) * 6.0 + (j.z - 0.5) * 2.0) * (1.0 - smoothstep(2.2, 3.8, abs(tfD))); }
  // a patch's grass cover as the map draws it, or -1: the ground classes draw it (no sharp node)
  float turfCover(int sl) {
    if (sl == 0) return -1.0;
    uint c = texelFetch(${tex}, ivec2(uTfOT) + ivec2(4, sl), 0).r;
    return c > 200u ? -1.0 : float(c) / 200.0;
  }`;
export const TURF_MAP_GLSL = turfGlsl('uCls', 'uTfOA', 'uTfOB', 'uTfOC');
/** the same for the blades' vertices, from a copy of the levels in a texture of their own (turfMap.ts): one read of the
 *  classes' texture there cost Ultra 3 ms a frame, of a texture of their own nothing (20 Dec 2026). No turfCover in it */
export const TURF_BLADES_GLSL = `uniform highp usampler2D uTfMap;\n${turfGlsl('uTfMap', 'vec2(0.0)', 'vec2(0.0, uTfN)', 'vec2(0.0, 2.0 * uTfN)')}`;
/** what a patch's grass looks like on the ground (needs TURF_MAP_GLSL, GRASS_GLSL, uGrass, uGDry, uDB): how withered, the
 *  mowing's shade, 1 where it is mown, the season's dryness */
export const TURF_LOOK_GLSL = /* glsl */ `
  vec4 turfLook(int sl, vec2 p, float px, vec2 tc) {
    if (sl == 0) return vec4(grassWither(p, uGDry), 1.0, 0.0, uGrass.y);
    ivec2 t = ivec2(uTfOT) + ivec2(0, sl);
    vec2 a = vec2(texelFetch(uCls, t, 0).rg), b = vec2(texelFetch(uCls, t + ivec2(1, 0), 0).rg);
    uint se = texelFetch(uCls, t + ivec2(4, 0), 0).g;
    uvec2 m = texelFetch(uCls, t + ivec2(2, 0), 0).rg;
    vec4 r = vec4(grassWither(p, vec4(a / 255.0, 2.0 / max(b.x, 1.0), b.y / 255.0)), 1.0, 0.0, se > 200u ? uGrass.y : float(se) / 200.0);
    if (m.x > 0u) {
      vec2 n = vec2(texelFetch(uCls, t + ivec2(3, 0), 0).rg), cx = vec2(texelFetch(uCls, t + ivec2(5, 0), 0).rg), cy = vec2(texelFetch(uCls, t + ivec2(6, 0), 0).rg);
      vec2 c = uDB.xy + vec2(cx.x * 256.0 + cx.y, cy.x * 256.0 + cy.y) / 65535.0 * (uDB.zw - uDB.xy), al;
      float s = grassMow(p, c, float(m.x), float(m.y) * 0.1, n.x * ${(Math.PI * 2 / 256).toFixed(8)}, px, al);
      r.y = grassMowShade(s, al, tc, n.y / 255.0);
      r.z = 1.0;
    }
    return r;
  }`;

/**
 * The grass lit as a layer of blades, not as a surface (Quality.grassCanopy; Kobina, 9 Nov 2026: "it only looks like
 * grass when looking at it directly from above, in other views it shows a glossy surface"). three lights a material as a
 * rough flat surface, which throws the sun and the sky back strongest at low angles: on the grass, looking towards a
 * sun 30 degrees up from 5 degrees above the ground, the sun's reflection came to 2.7 times the grass's own colour (18
 * times with the sun 12 degrees up), and the sky's reflection laid a pale film over it at any angle. In a lawn the
 * blades hide and shade each other's sheen. So, where the grass is (grsCanopy, set by each material in main):
 *  - its mirror-like reflection, the sun's and the sky's, is cut to a sixth (grassCanopyLight);
 *  - the sun's light on it goes by the direction it is seen from (grassSunShape: the RPV model of vegetation, Rahman,
 *    Pinty and Verstraete 1993, with a lawn's terms, over the same seen from straight above, so the view from above is
 *    as it was): brighter with the sun behind you and most round the shadow of your eye (the hot spot), darker looking
 *    towards the sun, where the shaded sides of the blades face you;
 *  - seen from low down, more of it is grass and less the ground between the blades (grassSeen);
 *  - level 2: tufts and hollows about 1 and 3 m across, lit from their side, the hollows darker, less so from low
 *    down, where the tufts in front hide them (grassTufts), faded out before they can alias.
 * Arithmetic on the pixel only: no texture, draw, pass or memory. Needs GRASS_GLSL before it. Cost (High, 1080p, a
 * field filling the view): level 1 +0.05 ms, level 2 +0.23 ms (quality.ts grassCanopy).
 */
export const GRASS_TUFT_GLSL = /* glsl */ `
  #define GRS_R1 mat2(0.825, 0.565, -0.565, 0.825)
  #define GRS_R2 mat2(-0.129, 0.992, -0.992, -0.129)
  // gradient noise (about -0.5..0.5) and its gradient, eased to the second derivative (quintic): value noise's plateaus
  // showed as blocks from above. A corner's gradient comes from its hash (no sin or cos)
  vec2 grsGrad(vec2 i) { float h = grsHash(i); return vec2(h, fract(h * 67.31)) * 2.0 - 1.0; }
  vec3 grsNoised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    vec2 ga = grsGrad(i), gb = grsGrad(i + vec2(1.0, 0.0)), gc = grsGrad(i + vec2(0.0, 1.0)), gd = grsGrad(i + vec2(1.0, 1.0));
    float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
    float k = va - vb - vc + vd;
    return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,
      ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va));
  }
  // the tufts' and mounds' height at p (map metres; about -0.6..0.6), as grassTufts lays them: the blades stand taller
  // on their tops (src/render/grass.ts)
  float grassTuftHeight(vec2 p) { return grsNoised(GRS_R1 * p * 0.3 + 11.0).x * 0.5 + grsNoised(GRS_R2 * p * 0.9 + 37.0).x * 0.75; }`;

export const GRASS_CANOPY_GLSL = /* glsl */ `
  // how much of the pixel is grass (0..1), set in main() before the lights: three's light loop reads it
  float grsCanopy;
  ${GRASS_TUFT_GLSL}
  // the sun on the grass, seen along v, over the same seen from straight above (l: towards the sun; up: the vertical,
  // which the blades stand along whatever the slope; one space for the three). RPV with k 0.9 (the bowl: a little
  // brighter towards the horizon), theta -0.12 (more light scattered back towards the sun) and a hot spot of 0.4: with
  // the sun 40 degrees up, seen from 15 degrees above the ground, 1.3 times with the sun behind, 0.7 towards it
  float grassSunShape(vec3 up, vec3 l, vec3 v) {
    float ms = max(dot(up, l), 0.08), mv = max(dot(up, v), 0.08), cg = dot(l, v);
    float bowl = pow((ms + 1.0) / (mv * (ms + mv)), 0.1);
    float hg = (1.0144 - 0.24 * ms) / (1.0144 - 0.24 * cg);
    hg *= sqrt(hg);
    float g = sqrt(max((1.0 - ms * ms) / (ms * ms) + (1.0 - mv * mv) / (mv * mv) - 2.0 * (cg - ms * mv) / (ms * mv), 0.0));
    float hot = (1.0 + 0.4 / (1.0 + g)) / (1.0 + 0.4 / (1.0 + sqrt(1.0 - ms * ms) / ms));
    return clamp(bowl * hg * hot, 0.5, 1.8);
  }
  // how much of the ground is seen to be grass from mv (the cosine of the view from the vertical), when c of it is from
  // straight above: the gaps between the blades close up towards the horizon (softened from the canopy's 1 / mv)
  float grassSeen(float c, float mv) { return 1.0 - pow(1.0 - clamp(c, 0.0, 1.0), pow(max(mv, 0.1), -0.35)); }
  // tufts and hollows at p (map metres): the height's slope (xy, to take from a tangent normal: n - vec3(xy, 0)) and a
  // shade (z: darker in the hollows). px: a pixel's size there (m), each size of tuft fading out from 12 to 4 pixels a
  // tuft; mv: the view's cosine from the vertical; amp: their height (1: a field's; less for a mown lawn). Each size is
  // turned to its own angle, so no two line up with each other, the roads or the screen
  vec3 grassTufts(vec2 p, float px, float mv, float amp) {
    const mat2 R1 = GRS_R1, R2 = GRS_R2;
    vec3 s = vec3(0.0);
    float k1 = 1.0 - smoothstep(0.08, 0.25, 0.3 * px);     // mounds, ~3 m, 25 cm high
    float k2 = 1.0 - smoothstep(0.08, 0.25, 0.9 * px);     // tufts, ~1 m, 12 cm (finer is the scan's and the blades')
    if (k1 > 0.0) { vec3 n = grsNoised(R1 * p * 0.3 + 11.0); s += vec3((n.yz * R1) * (0.25 * 0.3), n.x * 0.5) * k1; }
    if (k2 > 0.0) { vec3 n = grsNoised(R2 * p * 0.9 + 37.0); s += vec3((n.yz * R2) * (0.12 * 0.9), n.x * 0.75) * k2; }
    return vec3(s.xy * amp, 1.0 + 0.6 * s.z * mix(0.35, 1.0, mv) * min(amp, 1.0));
  }`;

/** where three's lighting meets the grass (grsCanopy): the sun's light on it by the direction it is seen from, and its
 *  mirror-like reflection (sun and sky) cut to a sixth. For a MeshStandardMaterial's fragment shader that has
 *  GRASS_CANOPY_GLSL, and sets grsCanopy before its lights. */
export function grassCanopyLight(fs: string): string {
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lambert = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
  if (!pars.includes(lambert) || !fs.includes('#include <lights_physical_pars_fragment>') || !fs.includes('#include <lights_physical_fragment>')) {
    throw new Error('grass canopy: three\'s lighting changed');
  }
  return fs
    .replace('#include <lights_physical_pars_fragment>', pars.replace(lambert, `${lambert.slice(0, -1)}
      * (grsCanopy > 0.0 ? mix(1.0, grassSunShape(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), directLight.direction, geometryViewDir), grsCanopy) : 1.0);`))
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (grsCanopy > 0.0) {
        float grsSpec = 1.0 - 0.83 * grsCanopy;
        material.specularColor *= grsSpec;
        material.specularF90 *= grsSpec;
        material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
      }`);
}
