// The ground of the waterfall page: a plateau with a river in its channel, a cliff curving round a plunge pool, the
// valley below it with the outflow, hills beyond; boulders and bushes. One heightfield, its grid fine near the fall
// (0.3 m) and coarse beyond, coloured once by slope, height and wetness (rock, moss in the spray, wet gravel at the
// water, grass), with a triplanar rock texture so the cliff is not stretched. Made once at load; the pool's floor takes
// the fountain's underwater material (caustics). Static: drawn in the shadow map only when the sun moves.
import * as THREE from 'three';
import { patchUnderwater } from '../fountain/pool';
import { rockTexture } from './textures';

/** the shape of the place (world metres): the lip, the pool, the levels */
export const GORGE = {
  lipZ: -8, top: 16, water: 0.5, poolX: 0, poolZ: -2, poolR: 9.2, riverHalf: 5.4, outHalf: 3.2,
};

const hash = (x: number, y: number): number => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
function vnoise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const fbm = (x: number, y: number, o = 4): number => { let s = 0, a = 0.5, f = 1; for (let k = 0; k < o; k++) { s += a * vnoise(x * f, y * f); a *= 0.5; f *= 2.03; } return s; };
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** where the cliff's foot is at x: straight behind the fall, curving forward either side round the pool */
export const cliffZ = (x: number): number => GORGE.lipZ + 0.011 * x * x + 0.6 * (fbm(x * 0.15, 3.1, 3) - 0.5);

/** the outflow's line down the valley (x at z) */
export const outflowX = (z: number): number => 3.4 * Math.sin(z * 0.045) * sstep(4, 24, z);

/** the ground's height */
export function heightAt(x: number, z: number): number {
  const G = GORGE;
  // the valley: gently up from the pool, hills further off
  const dp = Math.hypot(x - G.poolX, z - G.poolZ);
  let valley = G.water + 0.9 + 0.012 * dp + 4 * sstep(25, 80, dp) * fbm(x * 0.03, z * 0.03) + 0.4 * (fbm(x * 0.2, z * 0.2) - 0.5);
  // the outflow's channel, downstream
  const half = G.outHalf * (0.85 + 0.35 * fbm(z * 0.05, 2.0, 2));
  const out = sstep(half + 2.5, half, Math.abs(x - outflowX(z))) * sstep(4, 9, z);
  valley = valley * (1 - out) + (G.water - 0.8) * out;
  // the plunge pool: a bowl under the water, its shore rising out of it
  // (its shore wanders: no circle)
  const shore = sstep(G.poolR - 2.5, G.poolR + 2.2, dp + 3.2 * (fbm(x * 0.12 + 9, z * 0.12) - 0.5) + 0.9 * (fbm(x * 0.5, z * 0.5) - 0.5));
  const bowl = G.water - 3.2 * (1 - (dp / G.poolR) ** 2);
  valley = valley * shore + Math.min(bowl, G.water - 0.25) * (1 - shore);
  // the plateau above the cliff, the river in its channel running to the lip
  let plateau = G.top + 1.6 + 2.5 * fbm(x * 0.04 + 7, z * 0.04) + 0.5 * (fbm(x * 0.3, z * 0.3) - 0.5);
  const ch = sstep(G.riverHalf + 1.8, G.riverHalf - 0.3, Math.abs(x + 1.2 * Math.sin(z * 0.05)));
  const bed = G.top - 0.5 + 0.12 * (fbm(x * 0.5, z * 0.5) - 0.5) - 0.002 * Math.max(0, -z + G.lipZ);
  plateau = plateau * (1 - ch) + bed * ch;
  // the lip itself: the bed rises to a crest just under the water at the edge
  const crest = sstep(G.lipZ - 2.5, G.lipZ - 0.15, z) * ch;
  plateau = plateau * (1 - crest) + (G.top - 0.12) * crest;
  // the cliff: from the plateau to the valley over less than a metre, ragged
  const cz = cliffZ(x);
  const t = sstep(cz - 0.05, cz + 0.85, z + 0.35 * (fbm(x * 0.6, z * 0.6 + 4) - 0.5));
  return plateau * (1 - t) + valley * t;
}

/** a coordinate list fine within [a, b] (step `fine`) and coarser outside it out to [lo, hi] */
function axis(lo: number, a: number, b: number, hi: number, fine: number, coarse: number): number[] {
  const out: number[] = [];
  for (let v = lo; v < a; v += coarse) out.push(v);
  for (let v = a; v < b; v += fine) out.push(v);
  for (let v = b; v <= hi; v += coarse) out.push(v);
  return out;
}

export class Gorge {
  readonly group = new THREE.Group();
  rock: THREE.Texture | null = null;

  constructor(detail: number, uw: Record<string, THREE.IUniform> | undefined, caustics: number, sim: boolean) {
    this.group.name = 'gorge';
    const rock = rockTexture();
    // ---- the ground: fine near the fall and the pool, coarse beyond
    const f = 0.32 / detail, c = 2.4 / detail;
    // (the fine band covers the whole horseshoe of cliff: it reaches z = 30 at x = +-58)
    const xs = axis(-160, -60, 60, 160, f * 1.25, c), zs = axis(-170, -18, 36, 140, f, c);
    const nx = xs.length, nz = zs.length;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), wet = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = xs[i], z = zs[j];
      pos[k * 3] = x; pos[k * 3 + 1] = heightAt(x, z); pos[k * 3 + 2] = z;
    }
    const idx: number[] = [];
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, d = a + nx, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(nx * nz > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // ---- its colour: rock on the steep, moss and wet rock in the fall's spray, wet gravel at the water, grass
    const nrm = g.getAttribute('normal');
    const G = GORGE;
    const rockC = new THREE.Color(0.36, 0.33, 0.3), mossC = new THREE.Color(0.16, 0.22, 0.1), grassC = new THREE.Color(0.24, 0.36, 0.12);
    const gravelC = new THREE.Color(0.3, 0.27, 0.22), dryC = new THREE.Color(0.42, 0.38, 0.26), tmp = new THREE.Color();
    for (let k = 0; k < nx * nz; k++) {
      const x = pos[k * 3], y = pos[k * 3 + 1], z = pos[k * 3 + 2], ny = nrm.getY(k);
      const steep = sstep(0.82, 0.55, ny);
      const n = fbm(x * 0.35, z * 0.35);
      tmp.copy(grassC).lerp(dryC, sstep(0.45, 0.75, fbm(x * 0.05 + 3, z * 0.05)) * 0.6).multiplyScalar(0.8 + 0.4 * n);
      // (near the water: gravel and mud, and on the river's banks)
      const nearWater = Math.max(sstep(G.water + 1.2, G.water + 0.1, y) * sstep(30, 12, Math.hypot(x, z - G.poolZ)), sstep(G.top + 0.6, G.top - 0.2, y) * sstep(G.riverHalf + 2.5, G.riverHalf, Math.abs(x)));
      tmp.lerp(gravelC, nearWater);
      // (rock in strata: bands by height, broken up along the cliff)
      const strata = 0.75 + 0.45 * fbm(y * 0.9 + 0.3 * fbm(x * 0.08, z * 0.08) * 6, x * 0.02 + 5, 3);
      tmp.lerp(rockC.clone().multiplyScalar((0.7 + 0.5 * n) * strata), steep);
      // the spray: the cliff and banks near the fall are wet, mossy low down
      const spray = sstep(16, 4, Math.hypot(x * 0.8, (z - G.lipZ - 3) * 1.4)) * sstep(G.top + 1, G.top - 4, y);
      tmp.lerp(mossC, spray * 0.55 * sstep(G.top - 2, G.water + 2, y) * (0.6 + 0.4 * n));
      wet[k] = Math.max(spray, nearWater * 0.8, sstep(G.water + 0.4, G.water - 0.1, y));
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aWet', new THREE.BufferAttribute(wet, 1));
    const mat = rockMaterial(true);
    this.rock = rock;
    if (uw) patchUnderwater(mat, uw as never, caustics, sim);
    chainTriplanar(mat, rock, true);
    const ground = new THREE.Mesh(g, mat);
    ground.receiveShadow = true;
    ground.castShadow = true;
    ground.matrixAutoUpdate = false;
    this.group.add(ground);
    // ---- boulders: one lumpy rock, instanced, by the pool, in the river, along the outflow, at the cliff's foot
    const rockGeo = lumpy(1, 3, 0.35, 11);
    const boulders = new THREE.InstancedMesh(rockGeo, chainTriplanar(rockMaterial(false), rock, false), 90);
    const m = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0;
    const put = (x: number, z: number, s: number, sink: number) => {
      // (none on the cliff's face itself)
      if (n >= 90 || Math.abs(z - (cliffZ(x) + 0.4)) < 1.6) return;
      qn.setFromEuler(new THREE.Euler(hash(x, z) * 6, hash(z, x) * 6, hash(x + 1, z) * 6));
      sc.set(s * (0.8 + 0.5 * hash(x, 2)), s * (0.55 + 0.4 * hash(z, 3)), s * (0.8 + 0.5 * hash(4, x)));
      p.set(x, heightAt(x, z) - sink * sc.y, z);
      boulders.setMatrixAt(n++, m.compose(p, qn, sc));
    };
    for (let k = 0; k < 26; k++) {
      // the pool's shore, not under the fall
      const a = (k / 26) * Math.PI * 2 + hash(k, 1) * 0.2;
      if (Math.sin(a) < -0.55 && Math.abs(Math.cos(a)) < 0.6) continue;
      const r = G.poolR + 0.4 + hash(k, 2) * 2.5;
      put(G.poolX + Math.cos(a) * r, G.poolZ + Math.sin(a) * r, 0.5 + hash(k, 3) * 1.3, 0.35);
    }
    for (let k = 0; k < 14; k++) put((hash(k, 7) - 0.5) * 2 * (G.riverHalf - 0.6), G.lipZ - 4 - hash(k, 8) * 45, 0.35 + hash(k, 9) * 0.6, 0.45);
    for (let k = 0; k < 18; k++) { const z = 10 + hash(k, 11) * 70; put(outflowX(z) + (hash(k, 12) > 0.5 ? 1 : -1) * (G.outHalf + hash(k, 13) * 3), z, 0.4 + hash(k, 14) * 1.1, 0.3); }
    for (let k = 0; k < 16; k++) { const x = (hash(k, 15) - 0.5) * 50; if (Math.abs(x) < 7) continue; put(x, cliffZ(x) + 2.6 + hash(k, 16) * 2, 0.8 + hash(k, 17) * 1.6, 0.3); }
    boulders.count = n;
    boulders.castShadow = true;
    boulders.receiveShadow = true;
    boulders.computeBoundingSphere();
    this.group.add(boulders);
    // ---- trees on the grass: a crown of five lumps (darker beneath) on a trunk, one geometry, instanced
    const crown = treeCrown();
    const trunkGeo = new THREE.CylinderGeometry(0.09, 0.16, 1, 6);
    trunkGeo.translate(0, 0.5, 0);
    const crowns = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), 360);
    const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x4a3b2c, roughness: 0.95 }), 360);
    let b = 0;
    for (let k = 0; k < 5000 && b < 360; k++) {
      const x = (hash(k, 21) - 0.5) * 240, z = (hash(k, 22) - 0.5) * 260 - 15;
      const y = heightAt(x, z), sl = Math.abs(heightAt(x + 1, z) - y) + Math.abs(heightAt(x, z + 1) - y);
      if (sl > 0.45 || y < G.water + 1.1 || Math.hypot(x, z - G.poolZ) < G.poolR + 4) continue;
      if (Math.abs(x) < G.riverHalf + 2.5 && z < G.lipZ) continue;
      if (Math.abs(x - outflowX(z)) < G.outHalf + 2.5 && z > 4) continue;
      // (fewer on the valley floor in front of the fall, more in clumps on the plateau and the slopes)
      if (z > G.lipZ && Math.abs(x) < 25 && hash(k, 26) < 0.7) continue;
      if (fbm(x * 0.03 + 11, z * 0.03) < 0.42) continue;
      const s = 2.2 + hash(k, 23) * 3.2, h = s * (0.9 + 0.5 * hash(k, 25));
      qn.setFromEuler(new THREE.Euler(0, hash(k, 24) * 6, 0));
      trunks.setMatrixAt(b, m.compose(p.set(x, y - 0.2, z), qn, sc.set(s * 0.6, h * 0.75, s * 0.6)));
      crowns.setMatrixAt(b, m.compose(p.set(x, y + h * 0.62, z), qn, sc.set(s, s * (0.8 + 0.3 * hash(k, 27)), s)));
      b++;
    }
    for (const t of [crowns, trunks]) {
      t.count = b;
      t.castShadow = true;
      t.receiveShadow = true;
      t.computeBoundingSphere();
      this.group.add(t);
    }
  }
}

/** a tree's crown: five lumps, darker underneath and inside, a little different green each */
export function treeCrown(detail = 2): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const lumps: [number, number, number, number][] = [[0, 0.1, 0, 0.62], [0.42, -0.05, 0.1, 0.45], [-0.38, 0, -0.18, 0.48], [0.05, 0.42, -0.1, 0.42], [-0.1, -0.1, 0.4, 0.42]];
  lumps.forEach(([x, y, z, r], i) => {
    const g = lumpy(r, detail, 0.3, 20 + i);
    g.translate(x, y, z);
    parts.push(g);
  });
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  let base = 0;
  for (const g of parts) {
    const p = g.getAttribute('position'), n = g.getAttribute('normal');
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      const shade = 0.55 + 0.45 * Math.max(0, n.getY(i) * 0.5 + 0.5) * (0.7 + 0.3 * Math.min(1, Math.hypot(p.getX(i), p.getZ(i)) / 0.6));
      col.push(0.17 * shade, 0.27 * shade, 0.09 * shade);
    }
    for (let i = 0; i < g.index!.count; i++) idx.push(g.index!.getX(i) + base);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  out.computeVertexNormals();
  return out;
}

/** a rock: an icosphere pushed in and out by noise */
export function lumpy(r: number, detail: number, amount: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(r, detail);
  const p = g.getAttribute('position'), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 1.3 + seed, v.y * 1.3 + v.z * 0.7, 4);
    v.multiplyScalar(1 + amount * (n - 0.5) * 2);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  const m = mergeVertices(g);
  m.computeVertexNormals();
  return m;
}

/** an icosphere's seams welded (so its normals are smooth after the noise) */
function mergeVertices(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = g.getAttribute('position'), map = new Map<string, number>(), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
    let j = map.get(key);
    if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); }
    idx.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

export function rockMaterial(vertexColors: boolean): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color: vertexColors ? 0xffffff : 0x6d675e, vertexColors, roughness: 0.92, metalness: 0 });
}

/** the rock texture from three planes by the surface's slope (no stretching down a cliff), and the wet parts darker
 *  and glossier. Chained after any patch already on the material */
export function chainTriplanar(mat: THREE.MeshStandardMaterial, rock: THREE.Texture, wetAttr: boolean): THREE.MeshStandardMaterial {
  const before = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    before(sh, r);
    sh.uniforms.uRock = { value: rock };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTriPos; varying vec3 vTriN;${wetAttr ? '\nattribute float aWet; varying float vWet;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        #ifdef USE_INSTANCING
          vTriPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vTriN = normalize(mat3(modelMatrix * instanceMatrix) * objectNormal);
        #else
          vTriPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vTriN = normalize(mat3(modelMatrix) * objectNormal);
        #endif${wetAttr ? '\n        vWet = aWet;' : ''}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D uRock; varying vec3 vTriPos; varying vec3 vTriN;${wetAttr ? '\nvarying float vWet;' : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float triH;
        {
          vec3 w = pow(abs(normalize(vTriN)), vec3(4.0)); w /= w.x + w.y + w.z;
          // two scales: the rock's grain and its larger fractures
          vec4 a = texture2D(uRock, vTriPos.zy * 0.22) * w.x + texture2D(uRock, vTriPos.xz * 0.22) * w.y + texture2D(uRock, vTriPos.xy * 0.22) * w.z;
          vec4 b = texture2D(uRock, vTriPos.zy * 0.05 + 0.3) * w.x + texture2D(uRock, vTriPos.xz * 0.05 + 0.3) * w.y + texture2D(uRock, vTriPos.xy * 0.05 + 0.3) * w.z;
          triH = a.r * 0.6 + b.r * 0.9;
          diffuseColor.rgb *= mix(0.85 + 0.3 * b.g, 0.45 + 0.9 * (a.g * 0.55 + b.g * 0.45), smoothstep(0.85, 0.55, abs(normalize(vTriN).y)));
          ${wetAttr ? 'diffuseColor.rgb *= 1.0 - 0.35 * vWet;' : ''}
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${wetAttr ? '\n        roughnessFactor = mix(roughnessFactor, 0.28, vWet);' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // its relief, from the same height by screen derivatives (no tangents needed with three planes)
          // (rock only: grass and gravel keep their own gentle shape)
          float rockiness = smoothstep(0.85, 0.55, abs(normalize(vTriN).y));
          vec2 dH = vec2(dFdx(triH), dFdy(triH)) * mix(0.08, 0.6, rockiness);
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dH.x * r1 + dH.y * r2));
        }`);
  };
  mat.customProgramCacheKey = () => `${key()}-tri${wetAttr ? 1 : 0}`;
  return mat;
}
