// The near rubbish and what lives on it (Kobina, 17 Dec 2026: "bump the quality up on the dumpsters. The rubbish looks
// like too flat. There are no bugs. Or sound ... bugs hovering over the garbage in the dumpster with a buzzing sound. and
// like 2 roaches on the floor where some of the trash are on the floor"). Part of src/render/wasteBins.ts, which hands it
// the lists wasm/accra-bins has already chosen; all its shapes are made once by tools/houses/refuse.py:
//
//   rubbish   the skip's fill, the heap of bags and what is in an oil drum, at the near level: things thrown in one on
//             another (tied bags, sacks, checked bags, boxes, husks, sachets, bottles, cans ...) with the sky each vertex
//             sees baked in, over one atlas (refusetex.py). The skips and drums with something in them
//             (an empty one has no fill, and flies over it never land), and the home bins overfull with their lids up
//   litter    what fell round a skip, most of it before its front: its own few instances, each tilted to the drawn
//             ground's slope there; dithered out over its last quarter. On the side of the skip the generation worker
//             found clear of drains, kerbs and walls (src/gen/wasteBins.ts litterSides), the roaches with it; none if neither is.
//             A home bin's is its own (a bag stood by it, bits): there where the editor puts it
//   flies     42 over a skip, 16 over a heap, 9 over a home bin: moved wholly in the vertex shader from the clock. Each has a spot of its
//             own on the rubbish, flies about over it in short straight darts, comes down on it, walks, goes up again
//   roaches   two on the litter's clear ground: dashes and stops along a path made with the litter (so they run round
//             things, not through them), the legs in two tripods, the feelers always going
//
// Each skip, drum and heap has its own say which of these it has (the city's by where it stands, a placed one's by its
// Properties: src/render/gameProps.ts): wasm/accra-bins makes a list of each, this file draws them.
//
// Cost (perf-gate): nothing a frame on the CPU but one clock uniform and a distance or two. Two programs. At most five
// more near draws (fill, drum fill, litter, a home bin's fill and litter; the heap's takes the place of the old) and four small blended ones, only
// within Quality.binBugs of one. The files after the city is ready; with Quality.wasteBins 0 none of it, with
// binBugs 0 no pests.
import * as THREE from 'three';
import { loadImages } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, wetPatch, type SharedUniforms } from './materials';
import { memory } from '../stream/memory';
import type { Bins } from '../wasm/bins/accra_bins.js';

/** refuse.bin's meshes */
export const FILL = 0, HEAP = 1, DRUM = 2, LITTER = 3, BIN = 4, LITTER_BIN = 5;
/** pests.bin's: the flies over a skip, over a heap, the roaches, the flies over a home bin */
const FLIES = 0, FLIES_HEAP = 1, ROACHES = 2, FLIES_BIN = 3;
const PESTS = 4;
/** the roaches' paths: a skip's two, a home bin's two */
const PATHS = 4;
/** path points a roach (tools/houses/refuse.py POINTS) */
const POINTS = 16;

/** the half turn some skips' rubbish gets, by where the skip stands, so two side by side are not the same: the same in
 *  the fill, its middle level (wasteBins.ts) and its flies */
export const REFUSE_TURN = /* glsl */ `
  float refuseTurn(vec3 at) { return fract(sin(dot(at.xz, vec2(12.9898, 78.233))) * 437.585) < 0.5 ? -1.0 : 1.0; }
`;

function refuseMaterial(shared: SharedUniforms, map: THREE.Texture, normalMap: THREE.Texture, fade: { value: THREE.Vector2 }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uLitter: fade }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aA;
        attribute vec4 aCol;
        attribute vec4 aInst;
        uniform vec2 uLitter;
        varying vec3 vTint; varying vec3 vLook; varying vec3 vPW; varying float vGone;
        ${REFUSE_TURN}`)
      // (aA: 1 the skip's fill, turned; 2 the litter, faded)
      .replace('#include <beginnormal_vertex>', `
        float rfTurn = aA.x == 1.0 ? refuseTurn(instanceMatrix[3].xyz) : 1.0;
        vec3 objectNormal = vec3(normal.x * rfTurn, normal.y, normal.z * rfTurn);`)
      .replace('#include <begin_vertex>', `
        vec3 transformed = vec3(position.x * rfTurn, position.y, position.z * rfTurn);
        vTint = pow(aCol.rgb, vec3(2.2)); vLook = vec3(aA.z / 255.0, aA.w / 255.0, aInst.a);
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
        vGone = aA.x == 2.0 ? smoothstep(uLitter.x, uLitter.y, distance(cameraPosition, instanceMatrix[3].xyz)) : 0.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uNight;
        varying vec3 vTint; varying vec3 vLook; varying vec3 vPW; varying float vGone;
        ${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (vGone > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < vGone) discard;
        diffuseColor.rgb *= vTint;
        // (harmattan dust on what lies open to the sky, more with the skip's age; the dark between things: what the vertex
        // sees of the sky, deepened, since the sun's shadow map is too coarse for a bag on a bag)
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.225, 0.155), (0.05 + 0.09 * vLook.z) * smoothstep(0.45, 1.0, vLook.x));
        diffuseColor.rgb *= mix(0.10, 1.0, smoothstep(0.0, 0.85, vLook.x));`)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = mix(0.95, 0.26, vLook.y) + 0.15 * (1.0 - vLook.x);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`)
      // (no shine out of the dark between things)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= smoothstep(0.1, 0.7, vLook.x); reflectedLight.indirectSpecular *= smoothstep(0.05, 0.8, vLook.x);`);
    wetPatch(sh, shared);
  };
  m.customProgramCacheKey = () => 'refuse';
  return m;
}

const PEST_GLSL = /* glsl */ `
  attribute vec4 aAnchor;   // a fly's own spot on the rubbish, its number
  attribute vec4 aUp;       // the normal there, its size
  attribute vec4 aTint;     // sRGB, alpha
  attribute vec4 aPart;     // 0 a skip's fly, 1 a roach, 2 a heap's fly; the part; the legs' phase
  attribute vec4 aInst;     // a: under 0 over an empty one; a roach's: by a home bin
  uniform float uT, uReach;
  uniform vec4 uPath[${PATHS * POINTS}];
  varying vec4 vTint;
  varying vec3 vPW;
  varying float vDull;
  ${REFUSE_TURN}
  vec3 pHash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33);
    return fract((q.xxy + q.yzz) * q.zyx);
  }
  // a fly's k-th mark in the air, about its spot (m); now and then the same one again: it hangs there
  vec3 flyMark(float k, float id) {
    k -= step(0.68, pHash(vec2(k, id + 7.0)).x);
    vec3 h = pHash(vec2(k, id)) * 2.0 - 1.0;
    return vec3(h.x * 0.46, 0.30 + 0.24 * h.y, h.z * 0.40);
  }
  void pest(out vec3 P, out vec3 N) {
    vec3 at = instanceMatrix[3].xyz;
    float seed = floor(fract(sin(dot(at.xz, vec2(39.35, 11.13))) * 91.7) * 512.0), d = distance(cameraPosition, at);
    vTint = vec4(pow(aTint.rgb, vec3(2.2)), aTint.a);
    // (the feelers and the patch under a roach: no shine)
    vDull = aPart.x == 1.0 && aPart.y > 6.5 ? 1.0 : 0.0;
    float size = aUp.w * (1.0 - smoothstep(0.75 * uReach, uReach, d));
    if (size <= 0.0) { P = vec3(0.0, -50.0, 0.0); N = vec3(0.0, 1.0, 0.0); return; }
    vec3 p = position, n = normal;
    if (aPart.x != 1.0) {
      // ---- a fly: 14 mm (a bluebottle's), drawn a little larger as it gets farther, so a swarm is still specks and not nothing
      float id = aAnchor.w + seed * 64.0; vec3 h = pHash(vec2(id, 3.7));
      size *= 1.55 + 1.0 * smoothstep(2.0, 11.0, d);
      float cyc = 8.0 + 9.0 * h.x, c = fract(uT / cyc + h.y), air = aInst.a < 0.0 ? 1.0 : smoothstep(0.0, 0.05, c) * (1.0 - smoothstep(0.70, 0.77, c));   // (nothing in it to sit on: they stay up)
      float beat = 0.24 + 0.26 * h.z, tk = uT / beat + h.x * 97.0, k = floor(tk), f = fract(tk); f = f * f * (3.0 - 2.0 * f);
      vec3 a = flyMark(k, id), b = flyMark(k + 1.0, id), off = mix(a, b, f) + 0.006 * sin(uT * vec3(71.0, 83.0, 67.0) + h * 6.28);
      // (sitting: still, then a few quick steps and a turn)
      float w = floor(uT * 0.9 + h.z * 9.0), g = smoothstep(0.0, 0.18, fract(uT * 0.9 + h.z * 9.0));
      vec3 w0 = pHash(vec2(w - 1.0, id)) - 0.5, w1 = pHash(vec2(w, id)) - 0.5, walk = mix(w0, w1, g);
      float sit = mix(w0.z, w1.z, g) * 6.28, go = atan(-(b.x - a.x), -(b.z - a.z)), yaw = air > 0.2 ? go : sit;
      vec3 up = normalize(mix(aUp.xyz, vec3(0.0, 1.0, 0.0), air));
      if (aPart.y > 0.5) {
        // (the wings: a blur in the air, folded along the back when down)
        float s = aPart.y < 1.5 ? -1.0 : 1.0;
        if (air > 0.2) { p.y += abs(p.x) * 0.9 * sin(uT * 611.0 + id); p.x *= 1.15; vTint.a *= 0.75; }
        else { p.x = s * (0.0004 + abs(p.x) * 0.36); p.z += 0.0022; p.y += 0.0004; }
      }
      p *= size; float cy = cos(yaw), sy = sin(yaw);
      p = vec3(cy * p.x + sy * p.z, p.y, -sy * p.x + cy * p.z); n = vec3(cy * n.x + sy * n.z, n.y, -sy * n.x + cy * n.z);
      vec3 r = normalize(cross(up, vec3(0.0, 0.0, 1.0))), fw = cross(r, up);
      P = aAnchor.xyz + (r * walk.x + fw * walk.y) * 0.035 * (1.0 - air) + off * air + r * p.x + up * p.y + fw * p.z;
      N = r * n.x + up * n.y + fw * n.z;
      float t = aPart.x == 0.0 ? refuseTurn(at) : 1.0; P.xz *= t; N.xz *= t;
      return;
    }
    // ---- a roach: where on its path (x, z, when it gets to each point, when it leaves)
    int o = (aAnchor.w > 0.5 ? ${POINTS} : 0) + (aInst.a < 0.0 ? ${2 * POINTS} : 0);
    float loop = uPath[o].z, t = mod(uT + seed * 0.37, loop); vec2 q = uPath[o].xy; float yaw = 0.0, run = 0.0, gone = 0.0;
    for (int i = 0; i < ${POINTS}; i++) {
      vec4 A = uPath[o + i], B = uPath[o + (i + 1) % ${POINTS}], Z = uPath[o + (i + ${POINTS - 1}) % ${POINTS}];
      float came = i == 0 ? 0.0 : A.z, next = B.z;
      if (t < came || t >= next) continue;
      vec2 dir = B.xy - A.xy, was = A.xy - Z.xy; float y1 = atan(-dir.x, -dir.y), y0 = atan(-was.x, -was.y);
      float turn = mod(y1 - y0 + 3.14159, 6.28318) - 3.14159;
      // (stopped: it looks about a little, and turns the way it will go just before it goes)
      if (t < A.w) { q = A.xy; yaw = y0 + turn * smoothstep(A.w - 0.22, A.w - 0.04, t) + 0.10 * sin(t * 2.3) * smoothstep(0.0, 0.5, t - came) * smoothstep(0.3, 0.6, A.w - t); }
      else { float s = (t - A.w) / (next - A.w); s = s < 0.1 ? 5.0 * s * s : s > 0.9 ? 1.0 - 5.0 * (1.0 - s) * (1.0 - s) : 0.05 + (s - 0.1) * 1.125; q = mix(A.xy, B.xy, clamp(s, 0.0, 1.0)); yaw = y1; run = 1.0; gone = s * length(dir); }
    }
    float part = aPart.y;
    if (part > 0.5 && part < 6.5) {
      // (a leg: its foot forward in the air, back on the ground; three and three)
      float ph = gone * 150.0 + (aPart.z > 60.0 ? 3.14159 : 0.0), out1 = smoothstep(0.005, 0.016, abs(p.x));
      p.z += run * out1 * 0.006 * cos(ph); p.y += run * out1 * 0.0035 * max(0.0, sin(ph));
    } else if (part > 6.5 && part < 8.5) {
      float s = part < 7.5 ? 0.0 : 1.9, far = smoothstep(-0.02, -0.054, p.z);
      p.x += far * 0.011 * sin(uT * 5.1 + s + seed); p.y += far * 0.007 * sin(uT * 7.3 + s * 2.0); p.z += far * run * 0.006;
    }
    p *= size; float cy = cos(yaw), sy = sin(yaw);
    P = vec3(q.x + cy * p.x + sy * p.z, p.y, q.y - sy * p.x + cy * p.z);
    N = vec3(cy * n.x + sy * n.z, n.y, -sy * n.x + cy * n.z);
  }
`;

interface PestUniforms { uT: { value: number }; uReach: { value: number }; uPath: { value: Float32Array } }

function pestMaterial(shared: SharedUniforms, u: PestUniforms): THREE.MeshStandardMaterial {
  // (blended for the wings and the soft patch under a roach, but written to depth: the bodies are solid)
  const m = new THREE.MeshStandardMaterial({ roughness: 0.34, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: true, alphaTest: 0.02 });
  m.forceSinglePass = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${PEST_GLSL}`)
      .replace('#include <beginnormal_vertex>', 'vec3 pestP, pestN; pest(pestP, pestN); vec3 objectNormal = pestN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = pestP; vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight; varying vec4 vTint; varying vec3 vPW; varying float vDull;\n${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', 'diffuseColor = vTint;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        reflectedLight.directSpecular *= 1.0 - vDull; reflectedLight.indirectSpecular *= 1.0 - vDull;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'pests';
  return m;
}

/** pests.bin: four meshes, each a view of the file's bytes, and the roaches' paths */
function parsePests(buf: ArrayBuffer): { geoms: THREE.BufferGeometry[]; path: Float32Array } {
  const dv = new DataView(buf), geoms: THREE.BufferGeometry[] = [];
  let o = 8 + PESTS * 8;
  for (let k = 0; k < PESTS; k++) {
    const nv = dv.getUint32(4 + k * 8, true), ni = dv.getUint32(8 + k * 8, true);
    const f = new THREE.InterleavedBuffer(new Float32Array(buf, o, nv * 16), 16), b = new THREE.InterleavedBuffer(new Uint8Array(buf, o, nv * 64), 64);
    o += nv * 64;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(f, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(f, 3, 3));
    g.setAttribute('aAnchor', new THREE.InterleavedBufferAttribute(f, 4, 6));
    g.setAttribute('aUp', new THREE.InterleavedBufferAttribute(f, 4, 10));
    g.setAttribute('aTint', new THREE.InterleavedBufferAttribute(b, 4, 56, true));
    g.setAttribute('aPart', new THREE.InterleavedBufferAttribute(b, 4, 60, false));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, o, ni), 1));
    o += ni * 2; o += (4 - (o % 4)) % 4;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4);
    geoms.push(g);
  }
  return { geoms, path: new Float32Array(buf, o, dv.getUint32(4 + PESTS * 8, true) * 4) };
}

function dress(m: THREE.InstancedMesh, name: string, shadow: boolean): THREE.InstancedMesh {
  m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false;
  m.name = name; m.castShadow = shadow;
  return m;
}

/** wasm/accra-bins' lists for what is here, from its `FIRST` on: the skips' fill, the drums', the flies over skips and over
 *  heaps, the skips' litter, the roaches, the home bins' fill, flies and litter. Which of them one has is its record's
 *  (src/render/gameProps.ts: each switched on its own in Properties) */
const FIRST = 15;
/** each list's mesh of refuse.bin, or of pests.bin */
const MESH = [FILL, DRUM, -1, -1, LITTER, -1, BIN, -1, LITTER_BIN], PEST = [-1, -1, FLIES, FLIES_HEAP, -1, ROACHES, -1, FLIES_BIN, -1];
const LISTS = MESH.length;
/** `nearest`'s numbers: the distances to a skip's flies, a heap's, a home bin's, the skips' litter, the home bins', the
 *  roaches; where the three swarms are, from N_AT */
const N_LITTER = 3, N_LITTER_BIN = 4, N_ROACHES = 5, N_AT = 6, N_ALL = 15;
/** a swarm's: how near it must be against a skip's to be the one heard, how high over the foot its middle is, how many of
 *  them there are of a skip's */
const SWARM = [[1, 1.9, 1], [0.6, 0.6, 0.5], [0.45, 1.4, 0.3]];

/** a list copied from wasm memory into its mesh's buffers */
export function copyList(m: THREE.InstancedMesh, kept: Bins, buf: ArrayBufferLike, k: number, n: number): void {
  const a = m.geometry.getAttribute('aInst') as THREE.InstancedBufferAttribute;
  (m.instanceMatrix.array as Float32Array).set(new Float32Array(buf, kept.mats_ptr(k), n * 16));
  (a.array as Float32Array).set(new Float32Array(buf, kept.insts_ptr(k), n * 4));
  m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, n * 16); m.instanceMatrix.needsUpdate = true;
  a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true;
}

export class Refuse {
  geoms: THREE.BufferGeometry[] = [];
  mat: THREE.MeshStandardMaterial | null = null;
  private pests: THREE.BufferGeometry[] = [];
  private pestMat: THREE.MeshStandardMaterial | null = null;
  private readonly u: PestUniforms;
  private readonly fade = { value: new THREE.Vector2(1, 2) };
  /** a mesh a list */
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(LISTS).fill(null);
  private kept: Bins | null = null;
  private mem: WebAssembly.Memory | null = null;
  private near = new Float32Array(0);
  private readonly litterTo: number;

  /** `near` the skips' near range (m), `reach` Quality.binBugs (m; 0 no pests), `ground` the drawn ground's height */
  constructor(private readonly group: THREE.Group, private readonly shared: SharedUniforms, near: number, private readonly reach: number,
    private readonly ground: (x: number, y: number) => number) {
    this.u = { uT: { value: 0 }, uReach: { value: Math.max(1, reach) }, uPath: { value: new Float32Array(PATHS * POINTS * 4) } };
    this.litterTo = near * 1.5;
    this.fade.value.set(near * 1.1, near * 1.5);
  }

  /** `parse`: wasteBins.ts's reader (refuse.bin is laid out as bins.bin) */
  async load(renderer: THREE.WebGLRenderer, root: string, parse: (b: ArrayBuffer) => THREE.BufferGeometry[]): Promise<void> {
    const bin = (f: string) => fetch(`${root}${f}`).then((r) => { if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`); return r.arrayBuffer(); });
    const [geo, pst, tex] = await Promise.all([bin('refuse.bin'), this.reach > 0 ? bin('pests.bin') : null, loadImages(renderer, [`${root}refuse_albedo.webp`, `${root}refuse_normal.webp`])]);
    tex.textures[1].colorSpace = THREE.NoColorSpace;
    for (const t of tex.textures) t.anisotropy = 4;
    memory.add('wastebins', tex.gpuBytes + 2 * (geo.byteLength + (pst?.byteLength ?? 0)));
    this.geoms = parse(geo);
    this.mat = refuseMaterial(this.shared, tex.textures[0], tex.textures[1], this.fade);
    if (pst) {
      const p = parsePests(pst);
      this.pests = p.geoms;
      this.u.uPath.value.set(p.path.subarray(0, PATHS * POINTS * 4));
      this.pestMat = pestMaterial(this.shared, this.u);
    }
  }

  /** one of each program, for warmPrograms */
  warm(): THREE.InstancedMesh[] {
    const out: THREE.InstancedMesh[] = [], zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const [g, m, n, s] of [[this.geoms[DRUM], this.mat, 'props', true], [this.pests[ROACHES], this.pestMat, 'detail_pests', false]] as const) {
      if (!g || !m) continue;
      const w = new THREE.InstancedMesh(g.clone(), m, 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero); w.name = n; w.castShadow = s;
      out.push(w);
    }
    return out;
  }

  /** list `l`'s mesh with room for `cap` */
  private mesh(l: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[l];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('wastebins', old.instanceMatrix.count * 80); }
    const pest = PEST[l], src = pest < 0 ? this.geoms[MESH[l]] : this.pests[pest];
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage));
    const m = dress(new THREE.InstancedMesh(g, pest < 0 ? this.mat! : this.pestMat!, cap), pest < 0 ? 'props' : 'detail_pests', pest < 0);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    memory.add('wastebins', cap * 80);
    this.meshes[l] = m;
    this.group.add(m);
    return m;
  }

  /** after `select` chose the lists: what lies on the ground laid on it, and each list copied once */
  refresh(kept: Bins, mem: WebAssembly.Memory): void {
    if (!this.mat) return;
    this.kept = kept; this.mem = mem;
    // (four points each, at most 48 skips and bins: the drawn ground is the page's, its slope and the laying the Rust's)
    const laid = kept.laid();
    if (laid) {
      const at = new Float64Array(mem.buffer, kept.points_ptr(), laid * 8), h = new Float64Array(mem.buffer, kept.heights_ptr(), laid * 4);
      for (let i = 0; i < laid * 4; i++) h[i] = this.ground(at[2 * i], at[2 * i + 1]);
      kept.lay();
    }
    for (let l = 0; l < LISTS; l++) {
      const n = PEST[l] >= 0 && !this.pestMat ? 0 : kept.count(FIRST + l);
      let m = this.meshes[l];
      if (n && (!m || n > m.instanceMatrix.count)) m = this.mesh(l, Math.max(12, Math.ceil(n * 1.5)));
      if (!m) continue;
      m.count = n;
      if (n) copyList(m, kept, mem.buffer, FIRST + l, n);
    }
  }

  /** the nearest of each list to a point, in one call (a view of wasm memory, good until the next call) */
  private nearest(p: THREE.Vector3): Float32Array {
    const buf = this.mem!.buffer;
    if (this.near.buffer !== buf) this.near = new Float32Array(buf, this.kept!.near_ptr(), N_ALL);
    this.kept!.nearest(p.x, p.y, p.z);
    return this.near;
  }

  /** once a frame: the clock, and which of them there is any need to draw */
  update(p: THREE.Vector3, t: number, visible: boolean): void {
    if (!this.kept) return;
    // (an hour's wrap keeps the clock fine enough for the wings)
    this.u.uT.value = t % 3600;
    const n = this.nearest(p), M = this.meshes;
    show(M[0], visible);
    show(M[1], visible);
    show(M[6], visible);
    show(M[2], visible && n[0] < this.reach);
    show(M[3], visible && n[1] < this.reach);
    show(M[7], visible && n[2] < this.reach);
    show(M[4], visible && n[N_LITTER] < this.litterTo);
    show(M[8], visible && n[N_LITTER_BIN] < this.litterTo);
    show(M[5], visible && n[N_ROACHES] < this.reach);
  }

  /** the flies' sound (src/sound/ambience.ts, five times a second): the nearest swarm's middle and how many there are
   *  of it (1 a skip's, 0.5 a heap's, 0.3 a home bin's), or null with none about */
  swarm(p: THREE.Vector3): { x: number; y: number; z: number; of: number } | null {
    if (!this.kept || !this.pestMat) return null;
    const n = this.nearest(p);
    let k = -1, best = Infinity;
    for (let i = 0; i < 3; i++) if (n[i] < this.reach && n[i] / SWARM[i][0] < best) { best = n[i] / SWARM[i][0]; k = i; }
    if (k < 0) return null;
    const o = N_AT + 3 * k;
    return { x: n[o], y: n[o + 1] + SWARM[k][1], z: n[o + 2], of: SWARM[k][2] };
  }
}

function show(m: THREE.InstancedMesh | null, on: boolean): void { if (m) m.visible = on && m.count > 0; }
