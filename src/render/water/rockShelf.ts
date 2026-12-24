// The rock shelves drawn at the water's edge (world.json `rockShelves`; Quality.surf): one mesh a shelf, made in the place worker
// by the ground's kernel (wasm/accra-sea rock.rs) when a shelf is drawn or changed, in the ground's own rock scan (the texture
// arrays the terrain has loaded: nothing of its own but the vertices). The scan is read from three sides through the
// anti-tiling sampler, sand lies in the hollows, the rock is dark and wet as high as the sea reaches, and its pools stand level.
// A shelf out of view is not drawn, one past FAR is hidden; no shelf: nothing here at all.
import * as THREE from 'three';
import { memory } from '../../stream/memory';
import { ANTI_TILE_GLSL } from '../antiTile';
import { HAZE_FOG, HAZE_PARS, type SharedUniforms } from '../materials';
import { place } from '../placeWorker';
import type { Beach } from './beach';

/** the most vertices a shelf has, by Quality.surf's level (Low and Medium 1, High 2, Ultra 3), and how far it is drawn, m */
const MOST = [0, 5000, 14000, 26000], FAR = 1600;
/** the ground arrays' layers (terrain.ts GROUND_LAYERS): rock, sand, and metres a repeat */
const ROCK = 7, SAND = 5, TILE = 3.4;

type Textures = { uGAlb: { value: THREE.Texture | null }; uGNrm: { value: THREE.Texture | null }; uTide: { value: number }; uCurv: { value: number } };

const VERT_PARS = /* glsl */ `
  attribute float pool;
  varying vec3 vHazeW, vRock, vUp;
  varying float vPool;
  uniform float uCurv;
  // the scans' mean colours, the same at every pixel (their last mip): read at the vertices, two reads a pixel fewer
  flat varying float vRockMean; flat varying vec3 vSandMean;
  uniform mediump sampler2DArray uGAlb;`;
const VERT = /* glsl */ `#include <begin_vertex>
  // (about its own middle, whole tiles taken off: the kilometres are not in the scan's coordinates)
  vHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vRock = transformed + vec3(mod(modelMatrix[3].x, ${(TILE * 100).toFixed(1)}), 0.0, mod(modelMatrix[3].z, ${(TILE * 100).toFixed(1)})); vPool = pool; vUp = normal;
  vRockMean = max(dot(textureLod(uGAlb, vec3(0.5, 0.5, ${ROCK}.0), 12.0).rgb, vec3(0.333)), 0.02); vSandMean = textureLod(uGAlb, vec3(0.5, 0.5, ${SAND}.0), 12.0).rgb;
  { vec2 d = vHazeW.xz - cameraPosition.xz; transformed.y -= uCurv * dot(d, d); }`;
const FRAG_PARS = /* glsl */ `
  varying vec3 vHazeW, vRock, vUp;
  varying float vPool;
  flat varying float vRockMean; flat varying vec3 vSandMean;
  uniform float uTide;
  uniform mediump sampler2DArray uGAlb, uGNrm;
  ${HAZE_PARS}
  ${ANTI_TILE_GLSL}
  // one side of it: the scan on that side's own plane, its colour and its normal's lean
  void rockSide(vec2 p, inout vec3 c, inout vec2 n, float w) {
    if (w < 0.02) return;
    vec2 uv = p / ${TILE.toFixed(1)}, dx = dFdx(uv), dy = dFdy(uv);
    AtS a = atAt(atHex(p / 1.7), uv, vec2(0.0), true);
    vec3 col; AT_ALB(col, a, uGAlb, ${ROCK}.0, dx, dy);
    vec4 nr; AT_NRM1(nr, a, uGNrm, ${ROCK}.0, dx, dy);
    c += col * w; n = nr.xy * w + n;
  }`;
const COLOUR = /* glsl */ `#include <color_fragment>
  vec3 rkN = normalize(vUp), rkW = pow(abs(rkN), vec3(4.0)); rkW /= rkW.x + rkW.y + rkW.z;
  vec3 rkC = vec3(0.0); vec2 rkX = vec2(0.0), rkY = vec2(0.0), rkZ = vec2(0.0);
  rockSide(vRock.xz, rkC, rkY, rkW.y); rockSide(vRock.zy, rkC, rkX, rkW.x); rockSide(vRock.xy, rkC, rkZ, rkW.z);
  // sand in what lies low and level; weed on what the sea is over most of the day, in patches
  float rkBig = dot(textureLod(uGAlb, vec3(vRock.xz / 11.3, ${ROCK}.0), 5.0).rgb, vec3(0.333)) / vRockMean;
  float rkSand = smoothstep(0.93, 0.99, rkN.y + 0.05 * (rkBig - 1.0)) * smoothstep(0.75, 0.35, rkBig) * step(vPool, 0.001);
  rkC = mix(rkC, vSandMean, rkSand * 0.7);
  float rkWeed = smoothstep(0.35, -0.25, vRock.y) * smoothstep(0.85, 1.25, rkBig) * smoothstep(0.6, 0.9, rkN.y);
  rkC = mix(rkC, vec3(0.052, 0.062, 0.02), rkWeed * 0.75);
  // wet as high as the sea throws itself, higher on what faces it
  float rkWet = smoothstep(uTide + 0.95, uTide + 0.35, vRock.y + 0.3 * (rkBig - 1.0));
  float rkPool = smoothstep(0.0, 0.05, vPool);
  rkC *= mix(1.0, 0.46, rkWet);
  // a pool: what is under it, greener with its depth
  rkC = mix(rkC, mix(rkC * vec3(0.55, 0.8, 0.72), vec3(0.03, 0.075, 0.07), 1.0 - exp(-2.6 * vPool)), rkPool);
  diffuseColor.rgb = rkC;`;
const ROUGH = /* glsl */ `#include <roughnessmap_fragment>
  roughnessFactor = mix(mix(0.93, 0.42, rkWet), 0.05, rkPool);`;
const NORMAL = /* glsl */ `#include <normal_fragment_maps>
  { vec3 lean = vec3(0.0, rkX.y, rkX.x) + vec3(rkY.x, 0.0, rkY.y) + vec3(rkZ.x, rkZ.y, 0.0);
    vec3 n = normalize(rkN + lean * 0.9 * (1.0 - rkPool) * (1.0 - 0.6 * rkSand));
    n = normalize(mix(n, vec3(0.0, 1.0, 0.0), rkPool));
    normal = normalize((viewMatrix * vec4(n, 0.0)).xyz); }`;

export class RockShelves {
  readonly object = new THREE.Group();
  private readonly mat: THREE.MeshStandardMaterial;
  private asked = 0;
  private readonly bytes = { rocks: 0 };
  constructor(private readonly level: number, tex: Textures, shared: SharedUniforms) {
    this.object.name = 'rock shelves';
    this.object.matrixAutoUpdate = false;
    const m = this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.7 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uHaze: shared.uHaze, uCurv: tex.uCurv, uGAlb: tex.uGAlb, uGNrm: tex.uGNrm, uTide: tex.uTide });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <begin_vertex>', VERT);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_PARS}`).replace('#include <fog_fragment>', HAZE_FOG)
        .replace('#include <color_fragment>', COLOUR).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <normal_fragment_maps>', NORMAL);
    };
    m.customProgramCacheKey = () => 'rock-shelf';
  }

  /** the shelves as they are drawn now: made again in the place worker, the old ones shown until then. `rough`: while one is
   *  dragged, a quarter of the vertices */
  async set(b: Beach, rough = false): Promise<void> {
    const n = b.rocks?.length ?? 0, mine = ++this.asked;
    if (!n && !this.object.children.length) return;
    const made = n ? await place<Float32Array[]>({ type: 'searocks', count: n, most: Math.round(MOST[Math.min(3, this.level)] * (rough ? 0.25 : 1)) }) : [];
    if (mine !== this.asked) return;
    for (const o of [...this.object.children]) { (o as THREE.Mesh).geometry.dispose(); this.object.remove(o); }
    let bytes = 0;
    for (const v of made) {
      const nv = v[0], nt = v[1];
      if (!nt) continue;
      const g = new THREE.BufferGeometry(), a = (o: number, k: number) => new THREE.BufferAttribute(v.slice(o, o + nv * k), k);
      g.setAttribute('position', a(4, 3)); g.setAttribute('normal', a(4 + nv * 3, 3)); g.setAttribute('pool', a(4 + nv * 6, 1));
      const i0 = 4 + nv * 7, idx = nv < 65536 ? new Uint16Array(v.subarray(i0, i0 + nt * 3)) : new Uint32Array(v.subarray(i0, i0 + nt * 3));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat);
      m.position.set(v[2], 0, -v[3]); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true);
      m.receiveShadow = true;
      m.name = 'rock shelf';
      this.object.add(m);
      bytes += nv * 28 + idx.byteLength;
    }
    memory.add('rock shelves', bytes - this.bytes.rocks);
    this.bytes.rocks = bytes;
  }
  /** each frame: what is too far off is not drawn */
  update(x: number, z: number): void {
    for (const o of this.object.children) o.visible = Math.hypot(o.position.x - x, o.position.z - z) < FAR;
  }
  get triangles(): number { return this.object.children.reduce((n, o) => n + ((o as THREE.Mesh).geometry.index?.count ?? 0) / 3, 0); }
}
