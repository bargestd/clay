// The sand's window (Quality.shoreSand; docs/research/sea-shore/03-interaction.md 4.2, 4.3): squares of sand round the camera,
// a texel half a centimetre (round the feet) to a few, into which feet, hooves, paws and tyres are pressed (Kobina, 22 Dec 2026: "walking in it
// does nothing"). The ground's shader (sandGlsl.ts SAND_WIN) marches the eye's line down into them as it does into the
// scans, so a print has walls, a rim, its own shade.
//
// Each square is a layer of one half-float texture: how deep it is pressed (m), how high it is thrown up (m), how freshly
// turned it is, and WHEN it was last wetted (s), so sand dries with no pass over it. A square wraps round: moving on, it
// clears the strip it comes onto, asks the shore's worker for the prints that lie there (wasm/accra-shore prints.rs), and
// presses them in again. Prints wear away by themselves: every half second an eighth of each square is scaled down a little.
//
// Where the sea runs up, the wash is drawn in (washRibbon.ts): it wipes what is pressed in, wets the sand and leaves its foam, kept as
// turned sand under nought.
//
// How deep a print goes is the sand's to say where it lies: the patch there and its own "how deep a foot sinks", or the
// beach's kind by how far from the water, read in the stamp's vertex shader from what the ground itself reads.
//
// Cost: nothing at all with no sand near or nothing pressed in it (one compare a frame; the ground keeps its plain
// program). A print: a quad a square. The wearing: an eighth of each square twice a second.
//
// (TypeScript: GPU calls and the hand-over from the worker; the prints are Rust's.)
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { onSheets, printsIn, printsKeep, sheetBack, type PrintSheet } from '../../shore/client';
import { PRINT_LIFE, PRINT_PICS, printsKept, shapeTable, type PrintShapeRec } from '../../shore/prints';
import { SAND_KIND_MOST } from '../../shore/settings';
import { SAND_MAP_GLSL, SAND_REACH_GLSL, sandU, winU } from './sandGlsl';
import { NOISE, SEA, WashRibbon } from './washRibbon';
import { shoreNow } from '../../shore/clock';
import { CLOUD_FOR, CLOUD_GLSL, CLOUD_LOOK_GLSL, Clouds, SPREAD_FOR } from './clouds';

const N = 1024, BLOCKS = 8, INST = 12, CAP = 2048;
/** the time a texel no water has touched carries */
const DRY = -1e4, EPOCH = 512;
/** how long the wash's wetting shows (s): e^-5 of it */
const WET_FOR = 450;
/** the squares' sides (m) by how many there are */
const SIDES = [[], [15.36], [7.68, 30.72], [5.12, 15.36, 51.2], [4.096, 10.24, 25.6, 81.92]];

const HEAD = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D; precision highp usampler2D; precision highp sampler2DArray;
  uniform usampler2D uCls;
  ${SAND_MAP_GLSL}`;
/** the print laid in the square: four copies of its quad, for the seams it may lie over */
const STAMP_VS = (coast: string) => /* glsl */ `
  ${HEAD}
  ${coast}
  in vec3 aC;
  in vec4 iA; in vec4 iB; in vec4 iC;
  uniform vec4 uAt;       // the prints' origin from the square's corner (m, x and z), 1 / its side, where the corner lies in it (x)
  uniform float uAtZ;
  uniform vec2 uAbs;      // the prints' origin in the world (x, z)
  uniform float uSoft[${SAND_KIND_MOST}];
  uniform float uWet, uSwP;      // (how wet the rain has it; how far up the waves have planed it)
  out vec2 vIn; out vec2 vUv; out vec3 vW; flat out vec4 vK; flat out vec3 vSz; flat out vec2 vPic;      // (the picture, how dry the sand is)
  void main() {
    // (256: a track's laid by hand, which lasts)
    float code = floor(iB.z), left = fract(iB.z) / 0.99, laid = step(255.5, code); code -= 256.0 * laid;
    float tyre = step(127.5, code), mir = step(63.5, code - 128.0 * tyre), s = sin(iA.z), c = cos(iA.z);
    vPic.x = code - 128.0 * tyre - 64.0 * mir;
    vUv = vec2(0.5 - 0.5 * aC.x * (1.0 - 2.0 * mir), mix(iC.x, iC.y, 0.5 + 0.5 * aC.y));
    // how soft the sand is there (cm a person's weight goes in): the beach's own by how near the water, or the patch's
    vec2 w = uAbs + iA.xy, g = coastAtlas(vec2(w.x - uCoastR.x, uCoastR.y + w.y) * uCoastR.z);
    float dw = g.x < 0.0 ? 100.0 : textureLod(uCoast, g / vec2(textureSize(uCoast, 0)), 0.0).x;
    float damp = (1.0 - smoothstep(3.0, 18.0, dw)) * (1.0 - smoothstep(0.9, 1.9, iC.w)), wash = (1.0 - smoothstep(1.5, 7.0, dw)) * (1.0 - smoothstep(0.55, 1.1, iC.w));
    // (and by how far the waves come: at high water that is under the tables)
    if (uSwP > -50.0) {
      float low = 1.0 - smoothstep(uSwP * 0.06 + 0.4, uSwP * 0.06 + 1.0, iC.w);
      damp = max(damp, low * (1.0 - smoothstep(uSwP - 2.0, uSwP + 6.0, dw))); wash = max(wash, low * (1.0 - smoothstep(uSwP - 9.0, uSwP - 3.0, dw)));
    }
    float soft = mix(mix(uSoft[0], uSoft[4], damp), uSoft[5], wash), wet = max(max(damp, wash), uWet);
    if (sandAt(w)) {
      int sl = sandTop();
      if (sl > 0) {
        ivec2 t = ivec2(uSmOT) + ivec2(0, sl);
        uvec2 a = texelFetch(uCls, t, 0).rg, b = texelFetch(uCls, t + ivec2(3, 0), 0).rg;
        float own = b.x > 200u ? uSoft[int(a.x)] * mix(1.0, 0.65, max(damp, wash)) : float(b.x) * 0.06;
        soft = mix(soft, own, float(a.y) / 200.0);
        // (a patch whose prints last as long as it says)
        if (b.y <= 200u && laid < 0.5) left = pow(left, ${PRINT_LIFE.toFixed(1)} / max(float(b.y) * 36.0, 2.0));
        uint d = texelFetch(uCls, t + ivec2(1, 0), 0).r;
        if (d <= 200u) wet = max(uWet, mix(wet, float(d) / 200.0, float(a.y) / 200.0));
      }
    }
    vPic.y = 1.0 - smoothstep(0.1, 0.6, wet);
    // (a foot in dry sand leaves a print a fifth bigger than itself: the walls have run in from round it)
    vec2 at = iA.xy + (vec2(s, c) * (aC.y * iB.x) + vec2(-c, s) * (aC.x * iB.y)) * (tyre > 0.5 ? 1.0 : 1.0 + 0.2 * vPic.y);
    vIn = (at + uAt.xy) * uAt.z;
    vW = vec3(mod(uAbs, 256.0) + at, (aC.y + 1.0) * iB.x); vSz = vec3(iB.x, iB.y, tyre);
    vK = vec4(min(soft * 0.01 * iA.w * mix(1.0, 0.65, uWet), 0.09), iC.z, iB.w, left);
    vec2 t = vec2(uAt.w, uAtZ) + vIn - vec2(mod(aC.z, 2.0), floor(aC.z * 0.5));
    gl_Position = vec4(t * 2.0 - 1.0, 0.0, 1.0);
  }`;
const STAMP_FS = /* glsl */ `
  ${HEAD}
  uniform sampler2DArray uPics;
  in vec2 vIn; in vec2 vUv; in vec3 vW; flat in vec4 vK; flat in vec3 vSz; flat in vec2 vPic;
  out vec4 o;
  float hsh(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float nse(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + 1.0), f.x), f.y); }
  void main() {
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0) discard;
    // (dry sand holds no edge: its walls run in and the print is a soft bowl; damp sand keeps every ridge of the tread)
    // (and no edge is as clean as the sole's: it crumbles by a few millimetres, dry sand by a centimetre, by a noise
    // fixed to the ground, so a rut's stretches run on)
    float n1 = nse(vW.xy * 31.0) - 0.5, n2 = nse(vW.xy * 31.0 + 71.7) - 0.5, n3 = nse(vW.xy * 83.0);
    vec2 cr = vec2(n1, n2) * mix(0.004, 0.012, vPic.y) * min(min(vSz.x, vSz.y) * 9.0, 1.0);
    vec2 uv = vUv + vec2(cr.x / (2.0 * vSz.y), vSz.z > 0.5 ? 0.0 : cr.y / (2.0 * vSz.x));
    // (the walls run in by a coarser picture, but never one so small that it is its square: where the window's own texels are
    // coarse they blur it enough; and nothing of it reaches the square's edge)
    vec2 dx = dFdx(vUv) * vec2(64.0, 128.0), dy = dFdy(vUv) * vec2(64.0, 128.0);
    float l0 = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy))), 0.0);
    float lod = min(l0 + vPic.y * 3.0 * (1.0 - smoothstep(2.0, 3.4, l0)), 4.2);
    vec2 t = textureLod(uPics, vec3(uv, vPic.x), lod).rg;
    vec2 off = abs(vUv - 0.5), in2 = smoothstep(vec2(0.0), vec2(0.1, 0.07), 0.5 - off);
    // (a foot's, the coarser its picture, inside a round and not a square: at four texels across, a shoe's lay some metres off as a faint box with corners)
    if (vSz.z > 0.5) t *= in2.x;
    else if (vPic.x > 7.5) t *= in2.x * in2.y;
    else { vec2 q = 2.0 * off; q *= q; t *= mix(in2.x * in2.y, 1.0 - smoothstep(0.5, 1.0, sqrt(dot(q * q, vec2(1.0)))), smoothstep(1.2, 3.0, lod)); }
    t.g *= mix(1.0, 0.35 + 1.3 * n3, 0.75) * (1.0 + 1.2 * n1);
    // the sole pressed down until its lowest point is as deep as the sand lets it: what is higher on it goes in less
    float in_ = smoothstep(0.02, mix(0.14, 0.95, vPic.y), t.r), pit = vK.y > 0.0 ? in_ * max(vK.x - (1.0 - t.r) * vK.y, 0.0) : t.r * vK.x;
    // (what is thrown up stands no higher than sand can: 14 mm, dry sand 20)
    float most = mix(0.014, 0.02, vPic.y), rim = most * (1.0 - exp(-t.g * vK.z * vK.x * (1.0 + 1.6 * vPic.y) / most)), 
      // (it takes the place of what lay there wherever it is more than a trace: laid half over itself, stretch after stretch and
      // the hind wheels on the fore ones' track, its walls went deeper at every lap and its edge was scalloped)
      a = max(smoothstep(0.02, 0.3, in_), smoothstep(0.02, 0.3, t.g));
    if (a < 0.004) discard;
    // (a stretch of tyre comes in over the end of the last: prints.rs RUN_IN)
    float on = vSz.z > 0.5 ? smoothstep(0.0, 0.1, vW.z) : 1.0;
    if (vSz.z > 0.5 && vW.z < 0.125) a = 1.0;
    o = vec4(vec2(pit, rim) * vK.w, max(in_ * 0.5, t.g * 0.9) * vK.w, a) * on;
  }`;
/** a drop's dark spot: the sand there as wet as if the wash had left it a quarter of a minute ago */
const SPOT_VS = /* glsl */ `
  precision highp float;
  in vec3 aC; in vec4 iA;      // its place (x, z), how wide it is (m), when it fell
  uniform vec4 uAt; uniform float uAtZ;
  out vec2 vIn; out vec2 vC; flat out float vT;
  void main() {
    vC = aC.xy; vT = iA.w;
    vIn = (iA.xy + aC.xy * iA.z * 1.3 + uAt.xy) * uAt.z;
    gl_Position = vec4((vec2(uAt.w, uAtZ) + vIn - vec2(mod(aC.z, 2.0), floor(aC.z * 0.5))) * 2.0 - 1.0, 0.0, 1.0);
  }`;
const SPOT_FS = /* glsl */ `
  precision highp float;
  in vec2 vIn; in vec2 vC; flat in float vT;
  out vec4 o;
  void main() {
    float a = atan(vC.y, vC.x), r = length(vC) * 1.3;
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0 || r > 0.92 + 0.08 * sin(a * 3.0 + vT * 17.0)) discard;
    o = vec4(0.0, 0.0, 0.0, vT - 16.0 - 34.0 * r * r * r * r);
  }`;
/** a cloud of stirred sand (clouds.ts): the time of wetting set ahead of now by as much as there is of it */
const CLOUD_VS = /* glsl */ `
  precision highp float;
  in vec3 aC; in vec4 iA; in vec4 iB;
  uniform vec4 uAt; uniform float uAtZ, uAge;      // (uAge: now by the clouds' own clock)
  out vec2 vIn; out vec2 vC; out vec2 vP; flat out vec2 vK;
  ${CLOUD_GLSL}
  void main() {
    vec2 off; float r, c; cloudAt(iA, iB, uAge - iA.w, off, r, c);
    // (its billows and its torn rim lie where they are on the ground, and it goes over them: what is drawn stays till it has thinned out, and a cloud that
    // took them along on the backwash was combed into streaks with ruled sides, 25 Dec 2026)
    vC = aC.xy * 1.3; vP = iA.xy + off + vC * r; vK = vec2(c, iB.w);
    vIn = (vP + uAt.xy) * uAt.z;
    gl_Position = c > 0.01 ? vec4((vec2(uAt.w, uAtZ) + vIn - vec2(mod(aC.z, 2.0), floor(aC.z * 0.5))) * 2.0 - 1.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const CLOUD_FS = /* glsl */ `
  precision highp float;
  in vec2 vIn; in vec2 vC; in vec2 vP; flat in vec2 vK;
  uniform float uNow;
  out vec4 o;
  ${CLOUD_LOOK_GLSL}
  void main() {
    float c = min(cloudLook(vC, vP, vK.y) * vK.x, 1.0);
    if (min(vIn.x, vIn.y) < 0.0 || max(vIn.x, vIn.y) >= 1.0 || c < 0.01) discard;
    o = vec4(0.0, 0.0, 0.0, uNow + ${CLOUD_FOR.toFixed(1)} * c);
  }`;
const FULL_VS = /* glsl */ `
  precision highp float;
  in vec3 position;
  out vec2 vT;
  void main() { vT = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
/** the wearing down: what is left of each after the time since that slice's last turn */
const WEAR_FS = /* glsl */ `
  ${HEAD}
  uniform vec4 uWin;      // the square's corner (world x, z), its side, how long since (s)
  uniform vec2 uAt;       // where the corner lies in it
  uniform float uLife;
  in vec2 vT;
  out vec4 o;
  void main() {
    float life = uLife;
    vec2 w = uWin.xy + fract(vT - uAt) * uWin.z;
    if (sandAt(w)) {
      int sl = sandTop();
      if (sl > 0) { uint b = texelFetch(uCls, ivec2(uSmOT) + ivec2(3, sl), 0).g; if (b <= 200u) life = max(float(b) * 36.0, 2.0); }
    }
    // (the rims go sooner than the pits: the wind takes what stands up)
    o = vec4(exp(-2.5 * uWin.w / life), exp(-3.3 * uWin.w / life), exp(-uWin.w / 60.0), 1.0);
  }`;
/** what the wash left on the ground from the next wider square: how wet it is still and how much foam shows are smoothed between its texels, not
 *  the time and the strength they are kept as (sandGlsl.ts swWet, swFoam) */
const TAKEN_FS = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D uFrom; uniform vec4 uLie; uniform vec2 uAt; uniform float uNow;
  out vec4 o;
  void main() {
    vec2 p = uLie.xy + (mod(floor(gl_FragCoord.xy) - uAt, ${N}.0) + 0.5) * uLie.z - 0.5; ivec2 i = ivec2(floor(p)); vec2 f = p - floor(p);
    float wet = 0.0, foam = 0.0;
    for (int k = 0; k < 4; k++) {
      ivec2 c = ivec2(k & 1, k >> 1); vec4 v = texelFetch(uFrom, i + c, 0); float w = (c.x == 1 ? f.x : 1.0 - f.x) * (c.y == 1 ? f.y : 1.0 - f.y);
      wet += w * exp(max((v.a - uNow) / 90.0, -20.0));
      foam += w * (v.b < -0.2 ? clamp(-v.b - 0.22 - (uNow - v.a) / 22.0, -0.3, 0.88) : -0.3);
    }
    float t = wet > 2e-3 ? uNow + 90.0 * log(wet) : ${DRY.toFixed(1)};
    // (foam lies on sand that is wet yet)
    if (foam > 0.0) t = max(t, uNow - 22.0 * (0.9 - foam));
    o = vec4(0.0, 0.0, foam > 0.0 ? -(foam + 0.22 + max(uNow - t, 0.0) / 22.0) : 0.0, t);
  }`;
/** a strip the widest square comes onto, beside the sand it keeps: that sand's own wet and foam carried on into it (turned over at the join, so
 *  nothing jumps there) and giving way, in patches, to the guess of how far the water came. The guess alone met the kept sand in a ruled line across
 *  the beach, a sharp corner where the eye had gone aside as well: wetter on one side, the foam cut off (25 Dec 2026) */
const JOIN_FS = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D uFrom;      // the kept sand's half block beside the join, and over it the guess's: a block of the strip beside the next
  uniform ivec4 uHow;           // whether the strip runs along x; its half block's first texel; whether the kept sand lies before it
  uniform vec4 uWin; uniform vec2 uAt; uniform float uNow;
  in vec2 vT;
  out vec4 o;
  ${NOISE}
  float foam(vec4 v) { return v.b < -0.2 ? clamp(-v.b - 0.22 - (uNow - v.a) / 22.0, -0.3, 0.88) : -0.3; }
  void main() {
    const int H = ${N / BLOCKS / 2}, T = ${N / BLOCKS};
    ivec2 at = ivec2(gl_FragCoord.xy); if (uHow.x == 1) at = at.yx;      // (across the join, along it)
    int d = uHow.z == 1 ? at.x - uHow.y : H - 1 - (at.x - uHow.y), b = at.y / T, q = at.y - b * T;
    // (the kept half block lies with the join at its end, the guess's at its start; the other way about where the kept sand lies after)
    ivec2 kept = ivec2(uHow.z == 1 ? H - 1 - d : d, q), new_ = ivec2(at.x - uHow.y, q);
    if (uHow.x == 1) { kept = kept.yx; new_ = new_.yx; }
    ivec2 lie = ivec2(b * T, 0), over = uHow.x == 1 ? ivec2(0, H) : ivec2(H, 0);
    vec4 k = texelFetch(uFrom, lie + kept, 0), g = texelFetch(uFrom, lie + over + new_, 0);
    vec2 p = uWin.xy + fract(vT - uAt) * uWin.z;
    float x = (float(d) + 0.5) / float(H), w = 1.0 - smoothstep(0.0, 1.0, x + (nse(p * 2.1) * 0.6 + nse(p * 6.7 + 3.1) * 0.4 - 0.5) * 3.2 * x * (1.0 - x));
    float wet = mix(exp(max((g.a - uNow) / 90.0, -20.0)), exp(max((k.a - uNow) / 90.0, -20.0)), w), f = mix(foam(g), foam(k), w);
    float t = wet > 2e-3 ? uNow + 90.0 * log(wet) : ${DRY.toFixed(1)};
    if (f > 0.0) t = max(t, uNow - 22.0 * (0.9 - f));
    o = vec4(0.0, 0.0, f > 0.0 ? -(f + 0.22 + max(uNow - t, 0.0) / 22.0) : 0.0, t);
  }`;
/** ground new to the squares: as wet as the waves left it, by the record kept of them along the shore (sandGlsl.ts sandReach), its edge as uneven as the ribbon's own */
const KNOWN_FS = /* glsl */ `
  precision highp float; precision highp int; precision highp sampler2D;
  uniform sampler2D uCoast; uniform vec4 uWin; uniform vec2 uAt, uFrom; uniform float uNow;      // (uWin: the square's corner for the noise, its side; uFrom: its corner from the line's place)
  in vec2 vT;
  out vec4 o;
  ${NOISE}${SAND_REACH_GLSL}
  void main() {
    vec2 w = fract(vT - uAt) * uWin.z, p = uWin.xy + w;
    float wet = sandReach(uFrom + w + vec2(-uSwR.w, uSwR.z) * (0.5 * (nse(p * 1.9 + 7.1) * 0.6 + nse(p * 7.3) * 0.4) - 0.25)).x;
    if (wet < 0.004) discard;
    o = vec4(1.0, 1.0, 1.0, uNow + 90.0 * log(min(wet, 1.0)));
  }`;
const PLAIN_FS = /* glsl */ `
  precision highp float;
  uniform vec4 uV;
  out vec4 o;
  void main() { o = uV; }`;

/** the pictures (tools/shore/printbake.py): the texture, and each one's square over its mark's length, along and across */
export async function printPics(url: string): Promise<{ tex: THREE.DataArrayTexture; squares: Float32Array }> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const b = await r.arrayBuffer(), { n, w, h } = PRINT_PICS, tex = new THREE.DataArrayTexture(new Uint8Array(b, n * 8, n * w * h * 2), w, h, n);
  tex.format = THREE.RGFormat; tex.type = THREE.UnsignedByteType; tex.internalFormat = 'RG8';
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
  tex.wrapS = THREE.ClampToEdgeWrapping; tex.wrapT = THREE.RepeatWrapping; tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  memory.add('shore', Math.round((n * w * h * 2 * 4) / 3));
  return { tex, squares: new Float32Array(b.slice(0, n * 8)) };
}

interface Layer { side: number; x: number; z: number; gen: number; still: boolean }

export class SandWindow {
  readonly target: THREE.WebGLArrayRenderTarget;
  private readonly layers: Layer[];
  private readonly buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * INST), INST);
  private readonly stamp: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial>;
  private readonly wear: THREE.RawShaderMaterial;
  private readonly spot: THREE.RawShaderMaterial;
  private readonly spots: { a: Float32Array; ox: number; oz: number }[] = [];
  /** the sand stirred up under the water, drawn in ten times a second while any spreads (null: Quality.shoreCloud is 0) */
  private readonly clouds: Clouds | null;
  private readonly cloud: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.RawShaderMaterial> | null = null;
  private clouded = 0;
  private readonly t0 = shoreNow();
  private readonly plain: THREE.RawShaderMaterial;
  private readonly full: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly queue: PrintSheet[] = [];
  private readonly clear = new THREE.Color();
  private epoch = shoreNow();
  /** until when anything pressed in may still show (s): the prints made in play, and all of it while a track lies in a square */
  private live = 0;
  private get until(): number { return this.layers.some((l) => l.still) ? Infinity : this.live; }
  private asking = 0;
  private fresh = 0;
  private turn = 0;
  private turned = 0;
  private readonly last: Float64Array;
  private near = false;
  /** prints drawn so far, for the playground and the checks */
  drawn = 0;
  /** where the squares lie, for the ground (terrain.ts setSandWindow): told when it moves, or null with nothing to show */
  onBox: ((box: readonly [number, number, number, number] | null) => void) | null = null;
  private box: [number, number, number, number] | null = null;
  private ribbon: WashRibbon | null = null;
  private readonly known: THREE.RawShaderMaterial;
  private readonly coast: { value: THREE.Texture | null };

  constructor(private readonly renderer: THREE.WebGLRenderer, ground: Record<string, { value: unknown }>, coast: string, pics: { tex: THREE.DataArrayTexture; squares: Float32Array },
    count: number, told: number, shapes: readonly PrintShapeRec[], soft: Float32Array, wet: { value: number }, private readonly foam: THREE.Texture | null, clouds = 0) {
    const sides = SIDES[Math.max(1, Math.min(4, Math.round(count)))];
    this.layers = sides.map((side) => ({ side, x: NaN, z: NaN, gen: 0, still: false }));
    this.last = new Float64Array(BLOCKS);
    this.target = new THREE.WebGLArrayRenderTarget(N, N, sides.length, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false, generateMipmaps: false });
    this.target.scissorTest = true;
    memory.add('shore', N * N * 8 * sides.length);
    const map = { uCls: ground.uCls, uSmOn: sandU.uSmOn, uSmN: sandU.uSmN, uSmA: sandU.uSmA, uSmB: sandU.uSmB, uSmC: sandU.uSmC, uSmOA: sandU.uSmOA, uSmOB: sandU.uSmOB, uSmOC: sandU.uSmOC, uSmOT: sandU.uSmOT };
    const raw = (o: THREE.ShaderMaterialParameters) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, side: THREE.DoubleSide, forceSinglePass: true, ...o });
    const g = new THREE.InstancedBufferGeometry(), c: number[] = [], ix: number[] = [];
    for (let k = 0; k < 4; k++) { ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4 + 2, k * 4 + 1, k * 4 + 3); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) c.push(x, y, k); }
    g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 3));
    g.setIndex(ix);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC'].forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    g.instanceCount = 0;
    // (new sand over old inside the print, the time of wetting left as it is)
    this.stamp = new THREE.Mesh(g, raw({ vertexShader: STAMP_VS(coast), fragmentShader: STAMP_FS, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...map, uSwP: winU.uSwP, uCoast: ground.uCoast, uCoastR: ground.uCoastR, uCoastB: ground.uCoastB, uCoastBand: ground.uCoastBand, uCoastW: ground.uCoastW, uPics: { value: pics.tex }, uSoft: { value: soft }, uWet: wet,
        uAt: { value: new THREE.Vector4() }, uAtZ: { value: 0 }, uAbs: { value: new THREE.Vector2() } } }));
    this.wear = raw({ vertexShader: FULL_VS, fragmentShader: WEAR_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { ...map, uWin: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector2() }, uLife: { value: PRINT_LIFE } } });
    this.spot = raw({ vertexShader: SPOT_VS, fragmentShader: SPOT_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uAt: this.stamp.material.uniforms.uAt, uAtZ: this.stamp.material.uniforms.uAtZ } });
    this.clouds = clouds > 0 ? new Clouds(clouds) : null;
    if (this.clouds) {
      const cg = new THREE.InstancedBufferGeometry(), b = this.clouds.buf;
      cg.setAttribute('aC', g.getAttribute('aC')); cg.setIndex(ix);
      ['iA', 'iB'].forEach((n, k) => cg.setAttribute(n, new THREE.InterleavedBufferAttribute(b, 4, k * 4)));
      cg.instanceCount = 0;
      this.cloud = new THREE.Mesh(cg, raw({ vertexShader: CLOUD_VS, fragmentShader: CLOUD_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
        uniforms: { uAt: this.stamp.material.uniforms.uAt, uAtZ: this.stamp.material.uniforms.uAtZ, uNow: { value: 0 }, uAge: { value: 0 } } }));
      this.cloud.frustumCulled = false;
    }
    this.plain = raw({ vertexShader: FULL_VS, fragmentShader: PLAIN_FS, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uV: { value: new THREE.Vector4() } } });
    this.coast = ground.uCoast as { value: THREE.Texture | null };
    this.known = raw({ vertexShader: FULL_VS, fragmentShader: KNOWN_FS, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquationAlpha: THREE.MaxEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uCoast: this.coast, uSwR: winU.uSwR, uSwQ: winU.uSwQ, uWin: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector2() }, uNow: { value: 0 } } });
    this.taken = raw({ vertexShader: FULL_VS, fragmentShader: TAKEN_FS, blending: THREE.NoBlending, uniforms: { uFrom: { value: null }, uLie: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector2() }, uNow: { value: 0 } } });
    this.join = raw({ vertexShader: FULL_VS, fragmentShader: JOIN_FS, blending: THREE.NoBlending, uniforms: { uFrom: { value: null }, uHow: { value: new THREE.Vector4() }, uWin: { value: new THREE.Vector4() }, uAt: { value: new THREE.Vector2() }, uNow: { value: 0 } } });
    if (foam) {
      this.beside = new THREE.WebGLRenderTarget(N, N / BLOCKS, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
      this.join.uniforms.uFrom.value = this.beside.texture;
      memory.add('shore', (N * N * 8) / BLOCKS);
    }
    const fg = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.full = new THREE.Mesh(fg, this.plain);
    for (const m of [this.stamp, this.full]) m.frustumCulled = false;
    winU.uSwT.value = this.target.texture;
    onSheets((s) => { if (this.queue.length < 64) this.queue.push(s); else sheetBack(s.data); });
    printsKeep(printsKept(told), PRINT_LIFE, pics.squares, shapeTable(shapes));
    // (each program's first use here, not with the first step on the beach)
    this.within((r) => {
      if (this.beside) r.setRenderTarget(this.beside);
      this.target.scissor.set(0, 0, 1, 1);
      r.setRenderTarget(this.target, 0);
      this.stamp.geometry.instanceCount = 1; r.render(this.stamp, this.cam);
      const own = this.stamp.material; this.stamp.material = this.spot; r.render(this.stamp, this.cam); this.stamp.material = own; this.stamp.geometry.instanceCount = 0;
      for (const m of [this.wear, this.plain, this.taken, this.join, this.known]) { this.full.material = m; r.render(this.full, this.cam); }
      if (this.cloud) { this.cloud.geometry.instanceCount = 1; r.render(this.cloud, this.cam); this.cloud.geometry.instanceCount = 0; }
    });
  }

  /** the shapes, or a setting of one, changed */
  setShapes(told: number, squares: Float32Array, shapes: readonly PrintShapeRec[]): void { printsKeep(printsKept(told), PRINT_LIFE, squares, shapeTable(shapes)); }

  /** a frame: `camera` in three's world, `origin` what the ground's own places are about, `sand` whether any is near, `sea`
   *  the sea block (docs/research/sea-shore/CONTRACT.md) where a sea runs */
  update(camera: THREE.Vector3, origin: THREE.Vector3, sand: boolean, sea: Float32Array | null = null): void {
    const now = shoreNow();
    if (!sand && !this.near) { if (this.queue.length) this.drop(); return; }
    if (sand !== this.near) {
      this.near = sand;
      if (!sand) { for (const l of this.layers) { l.x = NaN; l.gen++; l.still = false; } this.live = 0; this.drop(); this.show(false); return; }
    }
    const stirred = !!this.clouds && this.clouds.on(now) && now - this.clouded > 0.1;
    let work = stirred || this.queue.length > 0 || this.spots.length > 0 || (now < this.until && now - this.turned > 0.5) || now - this.epoch > EPOCH;
    for (const l of this.layers) { const b = l.side / BLOCKS; if (Math.round(camera.x / b) - BLOCKS / 2 !== l.x || Math.round(camera.z / b) - BLOCKS / 2 !== l.z) { work = true; break; } }
    const wash = !!sea && !!this.foam && sea[SEA.version] >= 1 && (this.ribbon ??= new WashRibbon(sea[SEA.columns], sea[SEA.nodes], this.foam, this.renderer, this.coast)).due(sea, camera.x, camera.z, this.layers[this.layers.length - 1].side / 2);
    // (how far the waves come, for the whole beach in view: near the water or not, and left as it was when no sand is near)
    this.ribbon?.tell(!!sea, origin);
    if (wash) { work = true; this.live = Math.max(this.live, now + WET_FOR); }
    else if (!sea || (this.ribbon && this.ribbon.far)) this.bare = true;
    if (work) this.within((r) => {
      if (now - this.epoch > EPOCH) this.rebase(r);
      if (wash) this.ribbon!.take(sea!);
      // (the widest first: a finer square takes from it what the wash left on the ground it comes onto)
      for (let k = this.layers.length - 1; k >= 0; k--) this.move(r, this.layers[k], k, camera, now);
      for (const s of this.queue) this.press(r, s, now);
      this.queue.length = 0;
      for (const d of this.spots) this.drip(r, d.a, d.ox, d.oz);
      this.spots.length = 0;
      if (wash) {
        for (let k = 0; k < this.layers.length; k++) {
          this.into(r, k, 0, 0, N, N);
          if (this.bare || this.ribbon!.moved) this.fill(r, this.layers[k], now);
          this.wetted(r, this.layers[k], now);
        }
        // (every square alike, and so with the block's every move along the beach: after a jump of the eye the old block reached
        // over half of the new square, and the wet sand ended in a line straight up the beach)
        this.bare = this.ribbon!.moved = false;
      }
      if (stirred) {
        const m = this.cloud!, u = m.material.uniforms, at = this.clouds!.at;
        this.clouded = now;
        u.uNow.value = now - this.epoch; u.uAge.value = now - this.t0;
        this.layers.forEach((l, k) => { if (l.x === l.x) { this.place(l, at.x, at.z); this.into(r, k, 0, 0, N, N); r.render(m, this.cam); } });
      }
      if (now < this.until && now - this.turned > 0.5) this.wearOne(r, now);
    });
    // (a track does not wear: a square of it asked again every few seconds, before what the wearing took of it shows)
    if (now < this.until && now - this.fresh > 5 && this.layers.some((l) => l.still)) { this.fresh = now; const k = this.asking++ % this.layers.length; if (this.layers[k].still) this.again(this.layers[k], k); }
    this.show(now < this.until);
    if (now >= this.until) return;
    this.layers.forEach((l, k) => {
      const a = winU.uSwA.value[k], fx = origin.x / l.side, fz = origin.z / l.side;
      a.set(fx - Math.floor(fx), fz - Math.floor(fz), 1 / l.side, l.side * (0.5 - 0.5 / BLOCKS) - 0.35);
    });
    winU.uSwC.value.x = now - this.epoch;
  }

  /** every print gone (the worker forgets its own: client.ts printsForget) */
  wipe(): void { for (const l of this.layers) { l.x = NaN; l.gen++; l.still = false; } this.clouds?.wipe(); this.drop(); this.live = 0; }
  /** every square asked for again as the worker has it now, each drawn anew when it comes (a track or a shape changed) */
  refresh(): void { this.layers.forEach((l, k) => { if (l.x === l.x) this.again(l, k); }); }
  private again(l: Layer, k: number): void {
    const b = l.side / BLOCKS, strips = [0, 0, l.side, l.side];
    l.gen++;
    printsIn(k, l.gen, l.x * b, l.z * b, new Float32Array(strips));
    (this.asked[k] ??= []).push({ gen: l.gen, ox: l.x * b, oz: l.z * b, strips, anew: true });
  }

  private show(on: boolean): void {
    winU.uSwC.value.y = on ? 1 : 0;
    const l = this.layers[this.layers.length - 1], b = l.side / BLOCKS;
    const box: [number, number, number, number] | null = on ? [l.x * b, -(l.z * b + l.side), l.x * b + l.side, -l.z * b] : null;
    if (!box === !this.box && (!box || box.every((v, i) => v === this.box![i]))) return;
    this.box = box;
    this.onBox?.(box);
  }
  private drop(): void { for (const s of this.queue) sheetBack(s.data); this.queue.length = 0; }

  /** drawing into the squares, the renderer left as it was found */
  private within(f: (r: THREE.WebGLRenderer) => void): void {
    const r = this.renderer, target = r.getRenderTarget(), alpha = r.getClearAlpha(), auto = r.autoClear, shadows = r.shadowMap.autoUpdate;
    r.getClearColor(this.clear);
    r.autoClear = false;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, DRY);
    f(r);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    r.autoClear = auto;
    r.shadowMap.autoUpdate = shadows;
  }
  private into(r: THREE.WebGLRenderer, k: number, x: number, y: number, w: number, h: number): void { this.target.scissor.set(x, y, w, h); r.setRenderTarget(this.target, k); }

  /** the square moved on in steps of an eighth: the strips it comes onto cleared, and their prints asked for */
  private move(r: THREE.WebGLRenderer, l: Layer, k: number, c: THREE.Vector3, now: number): void {
    const b = l.side / BLOCKS, x = Math.round(c.x / b) - BLOCKS / 2, z = Math.round(c.z / b) - BLOCKS / 2, T = N / BLOCKS;
    if (x === l.x && z === l.z) return;
    const strips: number[] = [], dx = x - l.x, dz = z - l.z, ox = x * b, oz = z * b, wrap = (i: number) => ((i % BLOCKS) + BLOCKS) % BLOCKS;
    const over = Math.abs(dx) < BLOCKS && Math.abs(dz) < BLOCKS;
    if (!over) {
      this.into(r, k, 0, 0, N, N); r.clear(true, false, false);
      strips.push(0, 0, l.side, l.side);
    } else {
      for (let i = 0; i < Math.abs(dx); i++) {
        const col = dx > 0 ? x + BLOCKS - 1 - i : x + i;
        this.into(r, k, wrap(col) * T, 0, T, N); r.clear(true, false, false);
        strips.push((col - x) * b, 0, (col - x + 1) * b, l.side);
      }
      for (let i = 0; i < Math.abs(dz); i++) {
        const row = dz > 0 ? z + BLOCKS - 1 - i : z + i;
        this.into(r, k, 0, wrap(row) * T, N, T); r.clear(true, false, false);
        strips.push(0, (row - z) * b, l.side, (row - z + 1) * b);
      }
    }
    l.x = x; l.z = z; l.gen++;
    if (this.ribbon && !this.bare) {
      if (k + 1 < this.layers.length) this.handDown(r, l, k, strips, now);
      else {
        for (let q = 0; q < strips.length; q += 4) {
          // (only there: laid over the rest too, the widest square was wetter than the finer ones in it, and they ended in a line)
          const wide = strips[q + 2] - strips[q] > b * 1.5, tall = strips[q + 3] - strips[q + 1] > b * 1.5;
          this.into(r, k, wide ? 0 : wrap(x + Math.round(strips[q] / b)) * T, tall ? 0 : wrap(z + Math.round(strips[q + 1] / b)) * T, wide ? N : T, tall ? N : T);
          this.fill(r, l, now);
        }
        // (the sides first, then the ends over the whole width: the corner carries on from both)
        if (over && dx) this.joined(r, l, k, false, dx > 0 ? x + BLOCKS - dx : x - dx - 1, dx > 0, now);
        if (over && dz) this.joined(r, l, k, true, dz > 0 ? z + BLOCKS - dz : z - dz - 1, dz > 0, now);
      }
    }
    printsIn(k, l.gen, ox, oz, new Float32Array(strips));
    (this.asked[k] ??= []).push({ gen: l.gen, ox, oz, strips });
  }
  /** no square knows yet what the wash has wetted (none has been in reach): all of them are filled at once, alike */
  private bare = true;
  /** the wash as it runs, into the square bound now */
  private wetted(r: THREE.WebGLRenderer, l: Layer, now: number): void {
    const b = l.side / BLOCKS;
    this.ribbon!.draw(r, l.x * b, l.z * b, l.side, l.x / BLOCKS - Math.floor(l.x / BLOCKS), l.z / BLOCKS - Math.floor(l.z / BLOCKS), now - this.epoch);
  }
  /** what the waves wetted before the square came there (KNOWN_FS), into the part of it bound now */
  private fill(r: THREE.WebGLRenderer, l: Layer, now: number): void {
    const u = this.known.uniforms, b = l.side / BLOCKS, [x, z] = this.ribbon!.from;
    (u.uWin.value as THREE.Vector4).set((((l.x * b) % 512) + 512) % 512, (((l.z * b) % 512) + 512) % 512, l.side, 0);
    (u.uAt.value as THREE.Vector2).set(l.x / BLOCKS - Math.floor(l.x / BLOCKS), l.z / BLOCKS - Math.floor(l.z / BLOCKS));
    (u.uFrom.value as THREE.Vector2).set(l.x * b - x, l.z * b - z); u.uNow.value = now - this.epoch;
    this.full.material = this.known;
    r.render(this.full, this.cam);
  }
  /** what the wash left (its time and its foam) on ground a square comes onto, from the next wider one: else the foam went
   *  out in a line as one walked up to it. Drawn (TAKEN_FS), and only where the sea runs: copied with the GPU's own smoothing, a wet place
   *  beside a dry one (DRY: wet hours ago) came out dry, and the foam's edge was a stair of the wider square's texels (25 Dec 2026) */
  private handDown(r: THREE.WebGLRenderer, l: Layer, k: number, strips: readonly number[], now: number): void {
    const gl = r.getContext() as WebGL2RenderingContext, tex = (r.properties.get(this.target.texture) as { __webglTexture?: WebGLTexture }).__webglTexture, w = this.layers[k + 1];
    if (!tex) return;
    // the wider square's own texels under all of this one, a border of one round them, into a small picture (a square cannot be drawn into
    // from another of the same texture); they lie in it wrapped, so in up to four pieces
    const b = l.side / BLOCKS, T = N / BLOCKS, tw = w.side / N, wide_ = Math.ceil(l.side / tw) + 3, x0 = Math.floor((l.x * b) / tw) - 1, z0 = Math.floor((l.z * b) / tw) - 1;
    if (!this.lent || this.lent.width < wide_) {
      if (this.lent) { memory.add('shore', -this.lent.width * this.lent.width * 8); this.lent.dispose(); }
      this.lent = new THREE.WebGLRenderTarget(wide_, wide_, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false });
      memory.add('shore', wide_ * wide_ * 8);
    }
    r.setRenderTarget(this.lent);
    this.reader ??= gl.createFramebuffer();
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, this.reader);
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k + 1);
    const fx = ((x0 % N) + N) % N, fz = ((z0 % N) + N) % N, nx = Math.min(wide_, N - fx), nz = Math.min(wide_, N - fz);
    const piece = (sx: number, sz: number, dx: number, dz: number, n: number, m: number) => { if (n > 0 && m > 0) gl.blitFramebuffer(sx, sz, sx + n, sz + m, dx, dz, dx + n, dz + m, gl.COLOR_BUFFER_BIT, gl.NEAREST); };
    piece(fx, fz, 0, 0, nx, nz); piece(0, fz, nx, 0, wide_ - nx, nz); piece(fx, 0, 0, nz, nx, wide_ - nz); piece(0, 0, nx, nz, wide_ - nx, wide_ - nz);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    // (the prints come from the worker, sharp)
    const m = this.taken, u = m.uniforms, wrap = (v: number) => ((v % BLOCKS) + BLOCKS) % BLOCKS;
    u.uFrom.value = this.lent.texture; u.uNow.value = now - this.epoch;
    (u.uLie.value as THREE.Vector4).set((l.x * b) / tw - x0, (l.z * b) / tw - z0, l.side / w.side, 0);
    (u.uAt.value as THREE.Vector2).set(wrap(l.x) * T, wrap(l.z) * T);
    this.full.material = m;
    for (let q = 0; q < strips.length; q += 4) {
      const wide = strips[q + 2] - strips[q] > b * 1.5, tall = strips[q + 3] - strips[q + 1] > b * 1.5;
      this.into(r, k, wide ? 0 : wrap(l.x + Math.round(strips[q] / b)) * T, tall ? 0 : wrap(l.z + Math.round(strips[q + 1] / b)) * T, wide ? N : T, tall ? N : T);
      r.render(this.full, this.cam);
    }
  }
  /** the strip `at` (a column of blocks, or with `row` a row of them), new beside kept sand (which lies before it, or after): JOIN_FS over its half block next to it.
   *  Cost: two copies of 512 kB and 65,536 texels drawn, each time the eye has gone an eighth of the square */
  private joined(r: THREE.WebGLRenderer, l: Layer, k: number, row: boolean, at: number, before: boolean, now: number): void {
    const gl = r.getContext() as WebGL2RenderingContext, tex = (r.properties.get(this.target.texture) as { __webglTexture?: WebGLTexture }).__webglTexture;
    if (!tex || !this.beside) return;
    const T = N / BLOCKS, H = T / 2, wrap = (v: number) => ((v % BLOCKS) + BLOCKS) % BLOCKS;
    // the strip's half block by the join, and the kept sand's half block on the other side of it
    const own = wrap(at) * T + (before ? 0 : H), kept = before ? wrap(at - 1) * T + H : wrap(at + 1) * T;
    r.setRenderTarget(this.beside);
    this.reader ??= gl.createFramebuffer();
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, this.reader);
    gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k);
    const copy = (sx: number, sy: number, w: number, h: number, dx: number, dy: number) => gl.blitFramebuffer(sx, sy, sx + w, sy + h, dx, dy, dx + w, dy + h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    if (row) { copy(0, kept, N, H, 0, 0); copy(0, own, N, H, 0, H); }
    else for (let i = 0; i < BLOCKS; i++) { copy(kept, i * T, H, T, i * T, 0); copy(own, i * T, H, T, i * T + H, 0); }
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    const u = this.join.uniforms, b = l.side / BLOCKS;
    (u.uHow.value as THREE.Vector4).set(row ? 1 : 0, own, before ? 1 : 0, 0); u.uNow.value = now - this.epoch;
    (u.uWin.value as THREE.Vector4).set((((l.x * b) % 512) + 512) % 512, (((l.z * b) % 512) + 512) % 512, l.side, 0);
    (u.uAt.value as THREE.Vector2).set(wrap(l.x) / BLOCKS, wrap(l.z) / BLOCKS);
    this.full.material = this.join;
    if (row) this.into(r, k, 0, own, N, H); else this.into(r, k, own, 0, H, N);
    r.render(this.full, this.cam);
  }
  private readonly join: THREE.RawShaderMaterial;
  /** joined's two half blocks */
  private readonly beside: THREE.WebGLRenderTarget | null = null;
  private reader: WebGLFramebuffer | null = null;
  /** handDown's small picture, and what draws it into a square */
  private lent: THREE.WebGLRenderTarget | null = null;
  private readonly taken: THREE.RawShaderMaterial;
  /** what is pressed in there taken out, the times of wetting left, and the foam: it is under nought */
  private unpress(r: THREE.WebGLRenderer, k: number, x: number, y: number, w: number, h: number): void {
    const m = this.plain;
    this.full.material = m; (m.uniforms.uV.value as THREE.Vector4).set(0, 0, 0, 0);
    m.blendEquation = THREE.MinEquation; m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    this.into(r, k, x, y, w, h); r.render(this.full, this.cam);
    m.blendEquation = THREE.AddEquation; m.blendEquationAlpha = null; m.blendSrcAlpha = null; m.blendDstAlpha = null;
  }
  /** what each square has asked for and not had yet */
  private readonly asked: { gen: number; ox: number; oz: number; strips: number[]; anew?: boolean }[][] = [];

  /** a sheet of prints pressed in: new ones into every square, asked-for ones into their strips alone */
  private press(r: THREE.WebGLRenderer, s: PrintSheet, now: number): void {
    const from = s.layer < 0 ? null : this.asked[s.layer]?.find((a) => a.gen === s.gen), src = new Float32Array(s.data, 0, s.n * INST);
    if (s.layer >= 0) this.asked[s.layer] = (this.asked[s.layer] ?? []).filter((a) => a.gen > s.gen);
    if (from) {
      const l = this.layers[s.layer];
      // (moved on since it was asked: again, where it is now; unless it has been asked again already, or two of them would
      // put each other off for ever)
      if (from.anew && l.gen !== from.gen) { sheetBack(s.data); if (l.x === l.x && !this.asked[s.layer].some((a) => a.anew)) this.again(l, s.layer); return; }
      if (from.anew) {
        this.unpress(r, s.layer, 0, 0, N, N);
        l.still = false;
      }
      if (s.still) l.still = true;
    }
    if (s.n && (s.layer < 0 || from)) {
      if (s.n > s.still) this.live = Math.max(this.live, now + PRINT_LIFE * 1.2);
      for (let at = 0; at < s.n; at += CAP) {
        const n = Math.min(CAP, s.n - at);
        (this.buf.array as Float32Array).set(src.subarray(at * INST, (at + n) * INST));
        this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * INST); this.buf.needsUpdate = true;
        this.stamp.geometry.instanceCount = n;
        this.layers.forEach((l, k) => {
          if (l.x !== l.x || (s.layer >= 0 && s.layer !== k)) return;
          this.place(l, s.ox, s.oz);
          (this.stamp.material.uniforms.uAbs.value as THREE.Vector2).set(s.ox, s.oz);
          if (!from) { this.into(r, k, 0, 0, N, N); r.render(this.stamp, this.cam); return; }
          // (into the strips alone, wherever they lie now: what was pressed in since over the rest stays on top)
          const T = N / l.side;
          for (let q = 0; q < from.strips.length; q += 4) {
            const x0 = from.ox + from.strips[q], z0 = from.oz + from.strips[q + 1], w = Math.round((from.strips[q + 2] - from.strips[q]) * T), h = Math.round((from.strips[q + 3] - from.strips[q + 1]) * T);
            // (a strip is as long as the square, which starts anywhere in the texture: that way it is all of it)
            const m = (v: number, len: number) => (len >= N ? 0 : ((Math.round(v * T) % N) + N) % N);
            this.into(r, k, m(x0, w), m(z0, h), w, h);
            r.render(this.stamp, this.cam);
          }
        });
        this.drawn += n;
      }
      this.stamp.geometry.instanceCount = 0;
    }
    sheetBack(s.data);
  }

  /** the dark spots drops leave (wasm/accra-shore splash.rs: x, z, how wide, when; INST floats each), about (ox, oz) */
  spotted(a: Float32Array, ox: number, oz: number): void {
    if (!this.near || this.spots.length > 15) return;
    this.spots.push({ a, ox, oz });
    this.live = Math.max(this.live, shoreNow() + WET_FOR);
  }
  /** sand stirred up (wasm/accra-shore splash.rs stir), about (ox, oz) */
  stirred(a: Float32Array, ox: number, oz: number): void {
    if (!this.near || !this.clouds) return;
    this.clouds.put(a, ox, oz, this.t0);
    this.cloud!.geometry.instanceCount = this.clouds.count;
    this.live = Math.max(this.live, shoreNow() + SPREAD_FOR + CLOUD_FOR);
  }
  private drip(r: THREE.WebGLRenderer, a: Float32Array, ox: number, oz: number): void {
    const n = Math.min(CAP, a.length / INST), b = this.buf.array as Float32Array, own = this.stamp.material;
    for (let k = 0; k < n; k++) { b.set(a.subarray(k * INST, k * INST + 4), k * INST); b[k * INST + 3] -= this.epoch; }
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * INST); this.buf.needsUpdate = true;
    this.stamp.geometry.instanceCount = n;
    this.stamp.material = this.spot;
    this.layers.forEach((l, k) => { if (l.x === l.x) { this.place(l, ox, oz); this.into(r, k, 0, 0, N, N); r.render(this.stamp, this.cam); } });
    this.stamp.material = own;
    this.stamp.geometry.instanceCount = 0;
  }
  private place(l: Layer, ox: number, oz: number): void {
    const b = l.side / BLOCKS, u = this.stamp.material.uniforms, frac = (v: number) => v / BLOCKS - Math.floor(v / BLOCKS);
    (u.uAt.value as THREE.Vector4).set(ox - l.x * b, oz - l.z * b, 1 / l.side, frac(l.x));
    u.uAtZ.value = frac(l.z);
  }

  private wearOne(r: THREE.WebGLRenderer, now: number): void {
    const s = this.turn++ % BLOCKS, since = Math.min(now - (this.last[s] || now - 0.5), 30), T = N / BLOCKS, u = this.wear.uniforms;
    this.turned = now;
    this.last[s] = now;
    this.full.material = this.wear;
    this.layers.forEach((l, k) => {
      if (l.x !== l.x) return;
      const b = l.side / BLOCKS, frac = (v: number) => v / BLOCKS - Math.floor(v / BLOCKS);
      (u.uWin.value as THREE.Vector4).set(l.x * b, l.z * b, l.side, since);
      (u.uAt.value as THREE.Vector2).set(frac(l.x), frac(l.z));
      this.into(r, k, s * T, 0, T, N);
      r.render(this.full, this.cam);
    });
  }

  /** the times of wetting told from a later beginning, before they grow too big for half floats; never further back than DRY */
  private rebase(r: THREE.WebGLRenderer): void {
    const m = this.plain, v = m.uniforms.uV.value as THREE.Vector4;
    this.epoch += EPOCH;
    this.full.material = m;
    for (let k = 0; k < this.layers.length; k++) {
      this.into(r, k, 0, 0, N, N);
      m.blendEquationAlpha = THREE.AddEquation; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneFactor;
      v.set(0, 0, 0, -EPOCH); r.render(this.full, this.cam);
      m.blendEquationAlpha = THREE.MaxEquation;
      v.set(0, 0, 0, DRY); r.render(this.full, this.cam);
    }
    m.blendEquationAlpha = THREE.AddEquation;
  }
}
