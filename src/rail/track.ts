// The railway's track modelled round the camera (Quality.track, trackNear, trackMid, trackFar; docs/research/railways
// README D3, D4). Kobina, 10 Dec 2026: "our railways tracks and sleepers look basic ... great for mid maybe. but not
// high and ultra. AAA is the goal."
//
// What is drawn, by the line's kind (pipeline/accra_pipeline/rail_track.py decides it once, per stretch):
//   - new (the standard-gauge line, 1,435 mm): 60E1 rail welded end to end; prestressed concrete sleepers 2.6 m long,
//     0.6 m apart, each with its rubber pads, cast shoulders and four e-clips; the heads polished where the trains run;
//   - old (Cape gauge, 1,067 mm), open and buried alike for now: 80 lb (BS 80A) rail in 60 ft (18.288 m) lengths joined
//     by four-bolt fishplates over a gap; steel trough and hardwood sleepers 1.98 m long, 26 to a rail length, mixed and
//     some gone as the line has them, a little out of square, keys on the steel ones and spikes on the hardwood.
// The ballast stays the road worker's (src/gen/roads.ts ballastOn); with this on, its merged sleepers and box rails are
// left out (setTrackModelled).
//
// How: the track's samples (one every 2 m along each line: x, y and the ground's or the formation's height) sit in a
// float texture, one row a stretch of 240 samples (480 m) with its own origin, so the vertex shader works in small
// numbers. A piece of track (9.6 m of the new line, one 18.288 m rail length of the old) is one model in the piece's own
// frame (along, up, across); an instance is a piece's place on its line, and the vertex shader bends the model along the
// line (a Catmull-Rom spline through the samples: smooth rails on the curves). Three levels by the piece's distance:
// the detailed model (clips, pads, keys, spikes, fishplates and bolts) within trackNear; simple sleepers and rails within
// trackMid; the rails alone within trackFar. A row's heights are taken from the ground (drawnAt, the triangles the
// ballast lies on) the first time a piece of it comes into range, and again when a road chunk's ground laid flat
// changes under it.
//
// Where: the file read, the pieces picked and the heights taken in a worker of its own (src/workers/track.worker.ts,
// src/rail/trackPick.ts); this side swaps the worker's instance arrays into the attributes (sent back for the next pick,
// so none is made after the first) and hands rows' bytes to texSubImage. Main thread a frame: a comparison, and when
// the camera has moved 4 m, one message out and one in with six sub-uploads.
//
// Cost: loaded after the city is flyable, only with `track` > 0 (track.json, about 15 kB gzipped). Drawn: one instanced
// draw a model in range (six at most), one program. Not a shadow caster (the rails' shadows are thin; to be measured).
import * as THREE from 'three';
import { DATA_ROOT } from '../data/manifest';
import type { TerrainData } from '../gen/terrainSampler';
import type { CrossingFile, RailMade } from './crossings';
import { BATCHES, CAP, NEW, OLD, ROW, type TrackFile, type TrackIn, type TrackOut } from './trackPick';
import initPieces, { TrackPiece } from '../wasm/ground/accra_ground.js';
import { memory } from '../stream/memory';
import initTrain, { loose_stones } from '../wasm/train/accra_train.js';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from '../render/materials';
import { wearNoiseTexture } from '../render/wearNoise';

/** what a face is, the look the fragment shader gives it: aS.y (wasm/accra-ground pieces.rs has the rest: 0 the heads, 1 rust, 2 concrete ... 8 iron) */
const STONE = 9;

/** a piece of the new line or the old at a level, its rails, sleepers and fastenings (made in Rust since 29 Dec 2026: wasm/accra-ground pieces.rs) */
function piece(old: boolean, lod: number): { geometry(): THREE.InstancedBufferGeometry; readonly bytes: number } {
  const k = new TrackPiece(old, lod), p = k.places(), n = k.normals(), c = k.colours(), s = k.marks(), i = k.index();
  k.free();
  return {
    bytes: p.byteLength + n.byteLength + c.byteLength + s.byteLength + i.byteLength,
    geometry() {
      const g = new THREE.InstancedBufferGeometry(), set = (name: string, a: Float32Array, of: number): void => { g.setAttribute(name, new THREE.BufferAttribute(a, of)); };
      set('position', p, 3); set('normal', n, 3); set('color', c, 3); set('aS', s, 4); g.setIndex(new THREE.BufferAttribute(i, 1));
      return g;
    },
  };
}

// --------------------------------------------------------------------------------------------- the material
const VERT_PARS = /* glsl */ `
  uniform highp sampler2D uTrack, uFeet;
  uniform float uStones;  // the loose stones' reach (m)
  attribute vec4 aS;
  attribute vec4 iLine;   // the row's first texel, the piece's start along the row (m), the row's samples, the step (m)
  attribute vec4 iOrg;    // the row's origin from the mesh's (x, y in the map's axes), the line's end along the row, the piece's seed
  attribute vec4 iLook;   // kind (0 new, 1 old open, 2 old buried), the heads' polish, the steel sleepers' share, the gone ones'
  varying vec4 vTk;       // part, band coordinate, the element's random, kind
  varying vec2 vTg;       // along the element from its middle, across the track (m)
  varying vec3 vPW;
  uint tkHash(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
  vec4 tkTexel(float i) {
    int k = int(iLine.x) + int(clamp(i, 0.0, iLine.z - 1.0));
    return texelFetch(uTrack, ivec2(k & 255, k >> 8), 0);
  }
  // the ballast's feet at s: the right one's distance and height over the track's ground, the left's
  vec4 tkFeet(float s) {
    float f = clamp(s / iLine.w, 0.0, iLine.z - 1.001), i = floor(f);
    int k = int(iLine.x) + int(i);
    return mix(texelFetch(uFeet, ivec2(k & 255, k >> 8), 0), texelFetch(uFeet, ivec2((k + 1) & 255, (k + 1) >> 8), 0), f - i);
  }
  vec3 tkAt(float i) { return tkTexel(i).xyz; }
  // how far s is into a stretch the road worker leaves out (m; negative outside one)
  float tkGap(float s) {
    float f = clamp(s / iLine.w, 0.0, iLine.z - 1.001), i = floor(f);
    return mix(tkTexel(i).w, tkTexel(i + 1.0).w, f - i);
  }
  // the line at s (m along the row): its point (map x, map y, height) and its tangent, by Catmull-Rom
  void tkSpline(float s, out vec3 P, out vec3 T) {
    float f = clamp(s / iLine.w, 0.0, iLine.z - 1.001);
    float i = floor(f), t = f - i;
    vec3 p1 = tkAt(i), p2 = tkAt(i + 1.0);
    vec3 p0 = i < 0.5 ? 2.0 * p1 - p2 : tkAt(i - 1.0);
    vec3 p3 = i + 2.0 > iLine.z - 0.5 ? 2.0 * p2 - p1 : tkAt(i + 2.0);
    vec3 a = p0 - p1, c = p2 - p1, d = p3 - p1;    // (small numbers: p1 stays out of the sums)
    vec3 k1 = 0.5 * (c - a), k2 = 0.5 * (2.0 * a + 4.0 * c - d), k3 = 0.5 * (-a - 3.0 * c + d);
    P = p1 + ((k3 * t + k2) * t + k1) * t;
    T = (3.0 * k3 * t + 2.0 * k2) * t + k1;
  }`;

const VERT_MAIN = /* glsl */ `
  vec3 tkPos, tkNrm;
  {
    float uc = aS.x;
    float part = aS.y, variant = aS.z;
    // the element's own random (a sleeper, its fastenings and keys share it: one per sleeper's middle along the line)
    uint sd = tkHash(uint(iOrg.w) * 128u + uint(floor(uc * 4.0)));     // (uc * 4 < 74: no two pieces share one)
    float r0 = float(sd & 0xffffu) / 65535.0, r1 = float(sd >> 16) / 65535.0;
    // the old line's mix: gone, steel or hardwood
    bool gone = r0 < iLook.w;
    bool steel = !gone && (r0 - iLook.w) / max(1e-3, 1.0 - iLook.w) < iLook.z;
    bool show = variant < 0.5 || (variant < 1.5 ? steel : (variant < 2.5 ? (!gone && !steel) : !gone));
    float sMid = iLine.y + uc;
    // (a sleeper and what is on it clear of the gap by its half width and a little; a rail's length by its middle)
    show = show && sMid < iOrg.z && sMid > 0.0 && tkGap(sMid) < (part < 1.5 ? 0.0 : -0.3);
    vec3 lp = position;
    // a loose stone on the ballast (wasm/accra-train stones.rs): the same few hundred for every piece, each set down here by the
    // piece's own dice, so no two pieces are alike: where along and across, turned how, how big, or not there at all
    if (part > 8.5) {
      bool nw = iLook.x < 0.5;
      float len = nw ? 9.6 : 18.288, sp = nw ? 0.6 : 0.7034, top = nw ? 0.3 : 0.345, rail = nw ? 0.7535 : 0.5653;
      uint h1 = tkHash(uint(iOrg.w) * 512u + uint(aS.w * 511.0) + uint(uc * 977.0)), h2 = tkHash(h1 + 77u);
      vec4 d = vec4(float(h1 & 0xffffu), float(h1 >> 16), float(h2 & 0xffffu), float(h2 >> 16)) / 65535.0;
      uc = mod(uc + d.x * 3.0, len);
      sMid = iLine.y + uc;
      // (most lie down the bank and round its foot, where they have rolled; some between the sleepers and on the shoulder)
      float w = fract(aS.z * 0.5 + 0.5 + d.y), sd2 = d.z < 0.5 ? -1.0 : 1.0, q = w * 3.0;
      vec4 ft = tkFeet(sMid);
      vec2 foot = sd2 > 0.0 ? ft.xy : ft.zw;
      float across, high;
      if (q < 0.6) { across = q / 0.6 * 1.58; high = top; }
      else if (q < 1.7) { float k = pow((q - 0.6) / 1.1, 0.7); across = mix(1.58, foot.x, k); high = mix(top, foot.y, k); }
      else { float k = (q - 1.7) / 1.3; k *= k; across = foot.x - 0.1 + k * 0.75; high = foot.y + 0.03 * smoothstep(-0.06, 0.06, across - foot.x) - 0.004; }
      float du = abs(mod(uc, sp) - sp * 0.5);
      bool onTie = across < 1.36 && du < 0.16, onRail = abs(across - rail) < 0.12;
      show = sMid < iOrg.z && sMid > 0.0 && tkGap(sMid) < -0.5 && d.w > 0.12 && !onTie && !onRail;
      float ta = d.x * 6.2832, tb = (d.y - 0.5) * 1.6, ca = cos(ta), sa = sin(ta), cb = cos(tb), sb = sin(tb);
      vec3 o = lp * (0.75 + 0.7 * d.w * d.w);
      o = vec3(o.x * cb - o.y * sb, o.x * sb + o.y * cb, o.z);
      o = vec3(o.x * ca - o.z * sa, o.y, o.x * sa + o.z * ca);
      // (shrunk away towards the end of their reach, measured from the piece's place: no line where they stop)
      vec3 P0, T0; tkSpline(clamp(sMid, 0.0, iOrg.z), P0, T0);
      float away = distance(cameraPosition, (modelMatrix * vec4(P0.x + iOrg.x, P0.z, -(P0.y + iOrg.y), 1.0)).xyz);
      float k = 1.0 - smoothstep(0.55, 1.0, away / uStones + (d.y - 0.5) * 0.25);
      show = show && k > 0.02;
      lp = o * k + vec3(uc, high + 0.002, sd2 * across);
      r1 = d.w;
    }
    // the old line's sleepers a little out of square and off their spacing (what sits on them goes with them)
    if (variant > 0.5 && iLook.x > 0.5) {
      float a = (r1 - 0.5) * 0.04, du = lp.x - uc;
      lp.x = uc + (r1 - 0.5) * 0.05 + du - a * lp.z;
      lp.z += a * du;
    }
    vec3 P, T;
    tkSpline(show ? iLine.y + lp.x : sMid, P, T);
    // the frame: along (in three's axes), right of the way (level), up
    vec3 t3 = normalize(vec3(T.x, T.z, -T.y));
    vec3 r3 = normalize(vec3(-t3.z, 0.0, t3.x));
    vec3 u3 = cross(r3, t3);
    vec3 base = vec3(P.x + iOrg.x, P.z, -(P.y + iOrg.y));
    tkPos = show ? base + u3 * lp.y + r3 * lp.z : base;
    tkNrm = t3 * normal.x + u3 * normal.y + r3 * normal.z;
    vTk = vec4(part, aS.w, r1, iLook.x + 4.0 * iLook.y);
    vTg = vec2(lp.x - uc, lp.z);
  }`;

const FRAG_PARS = /* glsl */ `
  uniform sampler2D uTkNoise;
  varying vec4 vTk;
  varying vec2 vTg;
  varying vec3 vPW;`;

// after the colour: the part's look (two noise reads at incommensurate scales, so no period shows)
const FRAG_LOOK = /* glsl */ `
  float tkPart = floor(vTk.x + 0.5);
  float tkFw = fwidth(vTg.x) * 41.4;          // (the grain's periods a pixel, taken before the branches)
  float tkKind = mod(vTk.w, 4.0), tkBand = floor(vTk.w / 4.0 + 0.001) / 255.0;
  // (tiles of 20 m and 4.8 m, cells of 31 and 7.5 cm: no finer, the texture has no mips)
  vec4 tn = textureLod(uTkNoise, vPW.xz * 0.05 + vPW.y * 0.013, 0.0);
  vec4 tm = textureLod(uTkNoise, vPW.xz * 0.21 + vec2(0.31, 0.77), 0.0);
  float tkN = tn.r * 0.6 + tm.g * 0.4;
  float tkRough = 0.85, tkMetal = 0.0;
  if (tkPart < 0.5) {
    // the head's top: the running band polished bright where the trains run, rust and dark oxide beside it
    float b = tkBand * (1.0 - smoothstep(0.55, 0.9, abs(vTk.y))) * (0.75 + 0.25 * tm.b);
    diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * tkN), vec3(0.46, 0.46, 0.48), b);
    // (half metal: the environment is the sky alone, so a mirror steel reflects a sky darker than the sunlit ballast
    // round it; the photos show the band brighter than the ballast)
    tkMetal = mix(0.0, 0.6, b); tkRough = mix(0.8, 0.35, b);
  } else if (tkPart < 1.5) {
    diffuseColor.rgb *= 0.7 + 0.6 * tkN; tkRough = 0.85;
  } else if (tkPart < 2.5) {
    // concrete: its own shade a sleeper; mottling and pores at 0.5 m and 0.12 m (held until a texel is a pixel); grime
    // along its edges from the ballast, darker towards the ends; rust run off the rails and clips round each seat
    vec2 cq = vec2(vTg.x + vTk.z * 7.3, vTg.y + vTk.z * 3.1);
    float cf = 1.0 - smoothstep(0.004, 0.012, fwidth(vTg.y));
    float cm = (textureLod(uTkNoise, cq * 2.0, 0.0).b - 0.5) * 0.22 + (textureLod(uTkNoise, cq * 8.3, 0.0).a - 0.5) * 0.18 * cf;
    float edge = smoothstep(0.075, 0.125, abs(vTg.x)) * 0.18 + smoothstep(0.9, 1.3, abs(vTg.y)) * 0.12;
    float seat = exp(-pow((abs(vTg.y) - 0.79) / 0.16, 2.0)) * (0.5 + tn.a) * 0.35;
    diffuseColor.rgb *= (0.88 + 0.16 * vTk.z) * (1.0 + cm) * (1.0 - edge);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.6, 0.45), seat);
    tkRough = 0.93;
  } else if (tkPart < 3.5) {
    // weathered hardwood: grain along the sleeper, checks, its own shade
    // (the grain's waves bent by the noise along the sleeper, so no two lines run parallel; a few dark checks)
    // (the bend a few times over the sleeper's 2 m, a centimetre or two each way: wood, not a printed wave)
    float gw = textureLod(uTkNoise, vec2(vTg.y * 0.07 + vTk.z, vTk.z * 3.0), 0.0).r;
    float grain = sin(vTg.x * 260.0 + gw * 6.0 + vTk.z * 20.0) * (1.0 - smoothstep(0.25, 0.6, tkFw));
    float check = smoothstep(0.95, 0.995, sin(vTg.x * 61.0 + gw * 3.0 + vTk.z * 9.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.1, 0.4, tkFw));
    diffuseColor.rgb *= (0.75 + 0.45 * vTk.z) * (0.9 + 0.1 * grain) * (0.85 + 0.3 * tkN) * (1.0 - 0.45 * check);
    tkRough = 0.9;
  } else if (tkPart < 4.5) {
    diffuseColor.rgb *= (0.7 + 0.5 * vTk.z) * (0.65 + 0.7 * tkN); tkRough = 0.85;
  } else if (tkPart < 5.5) {
    diffuseColor.rgb *= 0.8 + 0.4 * tkN; tkRough = 0.6; tkMetal = 0.15;
  } else if (tkPart < 6.5) {
    tkRough = 0.95;
  } else if (tkPart < 7.5) {
    diffuseColor.rgb *= 0.7 + 0.6 * tkN; tkRough = 0.8;
  } else if (tkPart > 8.5) {
    // a loose stone: the ballast's own greys (gravel_stones under its tint and gain), a few brown, a few dark; dust on its top
    float s1 = fract(vTk.z * 7.13), s2 = fract(vTk.z * 31.7);
    diffuseColor.rgb = mix(vec3(0.1, 0.092, 0.08), vec3(0.27, 0.245, 0.21), s1) * (0.65 + 0.7 * tm.g);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.17, 0.11), step(0.86, s2) * 0.7);
    tkRough = 0.92;
  } else {
    diffuseColor.rgb *= 0.85 + 0.3 * tkN; tkRough = 0.85;
  }`;

function trackMaterial(shared: SharedUniforms, track: THREE.Texture, feet: THREE.Texture, stones: number): THREE.MeshStandardMaterial {
  // (the ballast's surface is drawn a little nearer than it lies, so that the ground never cuts it: seen along the line that swallowed the sleepers, which
  //  stand 1.6 cm over it. They are drawn nearer by twice as much)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTrack: { value: track }, uFeet: { value: feet }, uStones: { value: stones }, uTkNoise: { value: wearNoiseTexture() }, uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
      .replace('#include <beginnormal_vertex>', `${VERT_MAIN}\nvec3 objectNormal = tkNrm;\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif`)
      .replace('#include <begin_vertex>', 'vec3 transformed = tkPos;\nvPW = (modelMatrix * vec4(tkPos, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\n${FRAG_PARS}\n${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAG_LOOK}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (tkPart > 8.5) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))) * sign(dot(cross(dFdx(vViewPosition), dFdy(vViewPosition)), vViewPosition));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = tkRough;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = tkMetal;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'rail-track';
  return m;
}

/** a piece's loose stones (wasm/accra-train stones.rs): each corner from its stone's middle, the stone's place and seed where the track's
 *  parts keep theirs (aS: along, part, across, seed) */
function stonesGeo(P: number, n: number): { geometry(): THREE.InstancedBufferGeometry; readonly bytes: number } {
  const m = loose_stones(P, n, 0x5bd1), v = m.vertices(), s = m.marks(STONE), i = m.indices(), c = v.length / 6;
  m.free();
  return {
    bytes: c * 40 + i.length * 2,
    geometry() {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.InterleavedBuffer(v, 6);
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(b, 3, 0));
      g.setAttribute('aS', new THREE.BufferAttribute(s, 4));
      // (no normals and no colours of their own: the shader's; three asks for both)
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(c * 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(c * 4).fill(255), 4, true));
      g.setIndex(new THREE.BufferAttribute(Uint16Array.from(i), 1));
      return g;
    },
  };
}

// --------------------------------------------------------------------------------------------- the system
/** a model drawn for the pieces at one level of one kind: its instance arrays, preallocated */
class Batch {
  readonly mesh: THREE.Mesh;
  readonly attrs: THREE.InstancedBufferAttribute[];
  count = 0;
  constructor(scene: THREE.Scene, geo: { geometry(): THREE.InstancedBufferGeometry; readonly bytes: number }, mat: THREE.Material, name: string) {
    const g = geo.geometry();
    this.attrs = [0, 1, 2].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4));
    for (const a of this.attrs) a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iLine', this.attrs[0]); g.setAttribute('iOrg', this.attrs[1]); g.setAttribute('iLook', this.attrs[2]);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.name = name;
    this.mesh.frustumCulled = false;      // (the pieces spread round the camera: the vertex shader places them)
    this.mesh.matrixAutoUpdate = false;
    this.mesh.visible = false;
    memory.add('track', geo.bytes + CAP * 48);
    scene.add(this.mesh);
  }
  /** the worker's arrays (CAP x 4 each, as the attributes' own) in place of the attributes' arrays, the first `count`
   *  sent; the arrays they replace into `back`, for the worker to write the next pick into */
  take(bufs: Float32Array[], o: number, count: number, ox: number, oy: number, back: Float32Array[]): void {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry;
    for (let i = 0; i < 3; i++) {
      const a = this.attrs[i];
      back.push(a.array as Float32Array);
      a.array = bufs[o + i];
      a.clearUpdateRanges();
      if (count) { a.addUpdateRange(0, count * 4); a.needsUpdate = true; }
    }
    this.count = count;
    g.instanceCount = count;
    this.mesh.visible = count > 0;
    if (!count) return;
    this.mesh.position.set(ox, 0, -oy);
    this.mesh.updateMatrix();
    this.mesh.updateMatrixWorld();
  }
}

export class Track {
  private worker: Worker | null = null;
  private tex: THREE.DataTexture | null = null;
  /** the ballast's feet, a texel a sample as `tex` (Quality.ballast's loose stones; none: one texel) */
  private feet: THREE.DataTexture | null = null;
  /** a row's upload: a view of the worker's bytes (src/rail/trackPick.ts ROW x 4 floats) */
  private readonly stage = new THREE.DataTexture(new Float32Array(ROW * 4), ROW, 1, THREE.RGBAFormat, THREE.FloatType);
  private readonly at = new THREE.Vector2();
  private batches: Batch[] = [];       // [kind new|old][lod 0..2]
  private mat: THREE.MeshStandardMaterial | null = null;
  private lastX = 1e18; private lastY = 1e18; private lastZ = 1e18;
  /** a pick asked for and not yet in */
  private asked = false;
  /** the attributes' arrays the last pick replaced, sent back with the next camera */
  private back: Float32Array[] = [];
  private rowsIn = 0;
  private ready = false;
  /** the main thread's own time on the track (ms, summed) and the picks taken: the stats' meter */
  private mainMs = 0; private picks = 0;

  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly renderer: THREE.WebGLRenderer,
    private readonly near: number, private readonly mid: number, private readonly far: number,
    private readonly terrain: TerrainData, private readonly crossings = false,
    /** loose stones on the ballast within so many metres (Quality.ballast), and a track in place of the city's (the playground's) */
    private readonly stones = 0, private readonly file?: TrackFile,
    /** the editor's railway, laid with the city's */ private readonly made: RailMade | null = null) {}

  /** the worker started, the file read and laid out there; the texture and the batches made here */
  async load(): Promise<void> {
    const w = this.worker = new Worker(new URL('../workers/track.worker.ts', import.meta.url), { type: 'module', name: 'track' });
    const rows = await new Promise<number>((resolve, reject) => {
      w.onmessage = (e: MessageEvent<TrackOut>) => {
        if (e.data.type === 'ready') resolve(e.data.rows);
        else if (e.data.type === 'error') reject(new Error(e.data.message));
      };
      w.onerror = (e) => reject(new Error(e.message));
      const init: TrackIn = { type: 'init', url: new URL(`${DATA_ROOT}rail/track.json`, location.href).href, terrain: this.terrain,
        near: this.near, mid: this.mid, far: this.far, stones: this.stones, ...(this.file ? { file: this.file } : {}), made: this.made,
        ...(this.crossings ? { crossings: new URL(`${DATA_ROOT}rail/crossings.json`, location.href).href } : {}) };
      w.postMessage(init);
    });
    // the texture: a row a stretch, filled as the worker sends it
    const H = Math.max(1, rows);
    this.tex = new THREE.DataTexture(new Float32Array(ROW * H * 4), ROW, H, THREE.RGBAFormat, THREE.FloatType);
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter;
    this.tex.generateMipmaps = false;
    this.tex.needsUpdate = true;
    this.stage.minFilter = this.stage.magFilter = THREE.NearestFilter;
    this.stage.generateMipmaps = false;
    memory.add('track', ROW * H * 16);
    const some = this.stones > 0;
    this.feet = new THREE.DataTexture(new Float32Array(some ? ROW * H * 4 : 4), some ? ROW : 1, some ? H : 1, THREE.RGBAFormat, THREE.FloatType);
    this.feet.minFilter = this.feet.magFilter = THREE.NearestFilter;
    this.feet.generateMipmaps = false;
    this.feet.needsUpdate = true;
    if (some) { memory.add('track', ROW * H * 16); await initTrain(); }
    // (the module the page already holds for its ground: nothing more to load in the game)
    await initPieces();
    this.mat = trackMaterial(this.shared, this.tex, this.feet, this.stones);
    const names = ['track_new', 'track_old'];
    for (const kind of [0, 1]) {
      for (let lod = 0; lod < 3; lod++) this.batches[kind * 3 + lod] = new Batch(this.scene, piece(kind === 1, lod), this.mat!, `${names[kind]}${lod}`);
    }
    if (some) for (const [k, P, n] of [[6, NEW.P, 760], [7, OLD.P, 1440]] as const) this.batches[k] = new Batch(this.scene, stonesGeo(P, n), this.mat!, `track_stones${k - 6}`);
    w.onmessage = (e: MessageEvent<TrackOut>) => this.got(e.data);
    w.onerror = (e) => console.error('track worker', e.message);
    this.ready = true;
  }

  /** another file in place of the one drawn (a line drawn by hand has changed); the pieces of the old one stay until the new one's first are in */
  /** the editor's railway as it now is, with the city's */
  lay(made: RailMade | null): void { this.worker?.postMessage({ type: 'made', made } satisfies TrackIn); }
  renew(file: TrackFile, crossings: CrossingFile | null): void { this.worker?.postMessage({ type: 'file', file, crossings } satisfies TrackIn); }
  private room(rows: number): void {
    // (a texture too small for the new file's rows: one with a third to spare)
    if (this.tex && rows > this.tex.image.height) for (const k of ['tex', 'feet'] as const) {
      const t = this[k]!; if (k === 'feet' && t.image.width < ROW) continue; const H = Math.ceil(rows * 1.33); memory.add('track', ROW * (H - t.image.height) * 16); t.dispose(); t.image = { data: new Float32Array(ROW * H * 4), width: ROW, height: H }; t.needsUpdate = true;
    }
    this.lastX = 1e18;
  }

  /** a road chunk's ground laid flat under its roads, as it now is (null: gone): the worker takes the rows over it again */
  bed(ci: number, cj: number, tile: Float32Array | null): void {
    this.worker?.postMessage({ type: 'bed', ci, cj, tile: tile ? tile.slice() : null } satisfies TrackIn);
  }

  /** the camera, to the worker when it has moved 4 m and the pick before is in */
  update(cam: THREE.Vector3, agl: number): void {
    if (!this.ready || this.asked) return;
    const cx = cam.x, cy = -cam.z, cz = cam.y;
    if (Math.abs(cx - this.lastX) < 4 && Math.abs(cy - this.lastY) < 4 && Math.abs(cz - this.lastZ) < 4) return;
    const t0 = performance.now();
    this.lastX = cx; this.lastY = cy; this.lastZ = cz;
    this.asked = true;
    const back = this.back;
    this.back = [];
    this.worker!.postMessage({ type: 'cam', x: cx, y: cy, z: cz, agl, back } satisfies TrackIn, back.map((b) => b.buffer));
    this.mainMs += performance.now() - t0;
  }

  private got(m: TrackOut): void {
    const t0 = performance.now();
    if (m.type === 'pick') {
      if (m.data) this.upload(m.rows, m.data, m.feet);
      for (let b = 0; b < BATCHES; b++) if (this.batches[b]) this.batches[b].take(m.bufs, b * 3, m.counts[b], m.ox, m.oy, this.back); else for (let i = 0; i < 3; i++) this.back.push(m.bufs[b * 3 + i]);
      this.asked = false;
      this.picks++;
    } else if (m.type === 'ready') this.room(m.rows);
    else if (m.type === 'rows') this.upload(m.rows, m.data, m.feet);
    else if (m.type === 'error') { console.error('track worker', m.message); this.asked = false; }
    this.mainMs += performance.now() - t0;
  }

  /** rows' bytes into the texture's rows, one sub-upload a row */
  private upload(rows: number[], data: Float32Array, feet: Float32Array | null): void {
    const img = this.stage.image as { data: Float32Array; width: number; height: number };
    for (let k = 0; k < rows.length; k++) {
      img.data = data.subarray(k * ROW * 4, (k + 1) * ROW * 4);
      this.renderer.copyTextureToTexture(this.stage, this.tex!, null, this.at.set(0, rows[k]));
      if (!feet) continue;
      img.data = feet.subarray(k * ROW * 4, (k + 1) * ROW * 4);
      this.renderer.copyTextureToTexture(this.stage, this.feet!, null, this.at.set(0, rows[k]));
    }
    this.rowsIn += rows.length;
  }

  /** what is drawn: pieces at each level, rows sent, picks taken, the main thread's time on the track so far (ms; its
   *  WebGL calls are three's, at the next render) */
  stats(): { pieces: number[]; rowsFilled: number; picks: number; mainMs: number } {
    return { pieces: this.batches.map((b) => b.count), rowsFilled: this.rowsIn, picks: this.picks, mainMs: Math.round(this.mainMs * 1000) / 1000 };
  }
}
