// The plants and flowers that grow in the grass (Quality.grassPlants, High and Ultra; the kinds, how many and whether they
// flower are the editor's Grass settings: src/grass/settings.ts PLANT_KINDS). Kobina, 9 Nov 2026: "many a time, some
// shrubs grow in grassy places. let's add support for those kinds, some even with colored flowers and all".
//
// Where they stand is decided in the grass worker (wasm/accra-grass `plants`): one a cell at most, by the dice, the
// kind's patches, the grass under it (the ground classes, lawns and roads' grass) and the view, near ones and far ones
// apart. Each kind is two instanced draws, its near model and its far one (made once in the grass worker:
// src/grass/plants.ts), over exactly the plants in the worker's lists (an instance each: where, two seeds). The vertex
// shader drops a plant whose ground the blades' field says is not grass after all (a road, paving, a floor inside a
// grass class's cell), sets it on the ground, gives it its size, turn and colours, shrinks it away towards the reach,
// and sways it with the grass's gusts.
import * as THREE from 'three';
import { GRASS_GLSL, grassWind } from './grassGlsl';
import { HAZE_FOG, HAZE_PARS, STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { MISSION, PATCH_CUM, PLUME_REACH, PATCH_FLOWER, PATCH_PLANT, PLANT_MODELS, PLUME_KIND, ROAD_ROW, type GrassRec } from '../grass/settings';
import type { PlantMesh } from '../grass/plants';
import { PRESS_PARS, type PressUniforms } from './grassPress';

/** a cell holds a plant this often where its kind is thickest (wasm/accra-grass) */
const FILL = 0.85;

const PLANT_PARS = /* glsl */ `
  attribute vec4 aCol;        // colour (linear), a: 0 a leaf, 1 a petal (r its shade), 0.5 a flower's part in its own colour
  attribute float aSway;
  attribute vec4 aPlant;      // where (x, z from the mesh's origin), two seeds (the worker's list)
  uniform sampler2D uGField;  // the blades' field (src/render/grass.ts): ground height above its base, density, colour, patch
  uniform vec4 uPFld;         // the field's west and north edges from the mesh's origin (x, z), 1 / its size (m), -
  uniform vec4 uPKind;        // -, -, shortest and tallest (m)
  uniform vec4 uPRange;       // -, -, the reach (m), the flowers on (1)
  uniform vec4 uPInfo;        // the kind's index, the model's height (m), the number of colours, its plants a m² where a patch asks most
  uniform float uGPatch;      // 1 while grass patches have settings of their own (src/render/grass.ts): their slots and table
  uniform float uGRoad;       // 1 while the roads' grass has settings of its own (its row in the table)
  uniform sampler2D uGSlot;
  uniform sampler2D uGPT;
  uniform vec3 uPPal[4];      // its flowers' colours (linear)
  uniform vec4 uGrass;        // time (s), dryness, -, wind
  uniform vec4 uWindAir;      // the one wind: the way it blows (east, north), its speed (a share of the sea breeze), gust
  varying vec3 vPCol;
  varying vec3 vPW;
  varying float vPT;
  ${GRASS_GLSL}
  #ifdef GRASS_PRESS
  ${PRESS_PARS}
  #endif
  vec3 pP; vec3 pN; bool pGone;
  void grassPlant() {
    pGone = true; pP = vec3(0.0); pN = vec3(0.0, 1.0, 0.0); vPCol = vec3(0.0); vPT = 0.0;
    // flowers off: their petals, eyes and throats are not drawn
    if (uGPatch < 0.5 && uGRoad < 0.5 && uPRange.w < 0.5 && aCol.a > 0.25) return;
    vec2 local = aPlant.xy;
    // the field: is the ground grass here after all (not a road or a floor in a grass cell), and its height
    vec2 uv = (local - uPFld.xy) * uPFld.z;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0) return;
    vec4 f = textureLod(uGField, uv, 0.0);
    if (f.g < 0.12) return;
    // its patch's settings (row 0: All grass's): the worker placed this kind for the patch that asks most of it, so
    // here as many as this one asks; its flowers, wind and season
    float pWind = uGrass.w, pDry = uGrass.y, pH = 1.0;
    // (Mission grass's heads, the last model: only where the blades' varieties make Mission grass, by its patch's shares
    // (row 0 All grass's), as tall as its patch's grass; grass.ts's variety, without a blade's own jitter)
    bool plume = uPInfo.x > ${(PLANT_MODELS.length - 1).toFixed(1)} - 0.5;
    if (plume) {
      int sp = uGPatch > 0.5 ? int(texelFetch(uGSlot, ivec2(uv * vec2(textureSize(uGSlot, 0))), 0).r * 255.0 + 0.5) : 0;
      // (the blades' variety cell's dice at it, worked out by the worker when it placed it: the second seed's whole
      // part, wasm/accra-grass make.rs variety)
      float ku = floor(aPlant.w) / 1023.0;
      if (ku < texelFetch(uGPT, ivec2(${PATCH_CUM} + ${MISSION - 1} / 4, sp), 0)[${(MISSION - 1) % 4}]) return;
      pH = texelFetch(uGPT, ivec2(0, sp), 0).y;
    }
    if (uGPatch > 0.5 || uGRoad > 0.5) {
      int sl = uGPatch > 0.5 ? int(texelFetch(uGSlot, ivec2(uv * vec2(textureSize(uGSlot, 0))), 0).r * 255.0 + 0.5) : 0, ki = int(uPInfo.x + 0.5);
      // (on the roads' grass: its row)
      if (uGRoad > 0.5 && sl == 0 && texelFetch(uGField, ivec2(uv * vec2(textureSize(uGField, 0))), 0).a > 3.5) sl = ${ROAD_ROW};
      float kd = texelFetch(uGPT, ivec2(${PATCH_PLANT} + ki / 4, sl), 0)[ki % 4];
      if (fract(aPlant.z * 13.13 + fract(aPlant.w) * 7.77) * uPInfo.w >= kd) return;
      if (texelFetch(uGPT, ivec2(${PATCH_FLOWER}, sl), 0).x < 0.5 && aCol.a > 0.25) return;
      vec4 t1 = texelFetch(uGPT, ivec2(1, sl), 0);
      pWind = t1.x; pDry = t1.y;
    }
    vec3 wp = (modelMatrix * vec4(local.x, 0.0, local.y, 1.0)).xyz;
    #ifdef GRASS_PRESS
    // none beside a vehicle (src/render/grassPress.ts): a plant is wider than a blade
    if (grassPressed(wp.xz) > 0.1) return;
    #endif
    float d = length(cameraPosition.xz - wp.xz);
    float s2 = aPlant.z, s3 = fract(aPlant.w), s4 = fract(s2 * 7.13 + s3 * 3.71);
    float hgt = mix(uPKind.z, uPKind.w, s2) * pH;
    // (Mission grass's heads fade by the straight line from the eye: from high up they are specks, not worth models, and
    // the blades' own heads carry them)
    float dr = plume ? distance(cameraPosition, (modelMatrix * vec4(local.x, f.r, local.y, 1.0)).xyz) : d;
    float k = hgt / uPInfo.y * (1.0 - smoothstep(uPRange.z * 0.8, uPRange.z, dr));
    if (k < 0.02) return;
    pGone = false;
    float yaw = s3 * 6.2831853, cy = cos(yaw), sy = sin(yaw);
    vec3 q = position * k;
    q = vec3(cy * q.x - sy * q.z, q.y, sy * q.x + cy * q.z);
    pN = normalize(vec3(cy * normal.x - sy * normal.z, normal.y, sy * normal.x + cy * normal.z));
    // the wind: the grass's gusts move its tops
    vec2 wxz = vec2(wp.x, -wp.z);
    float gust = grassGust(wxz, uGrass.x);
    vec2 wd = vec2(uWindAir.x, -uWindAir.y);
    float sw = aSway * hgt * pWind * uWindAir.z * (0.05 + 0.1 * gust + 0.025 * sin(uGrass.x * (1.7 + s4) + s3 * 6.28));
    q.xz += wd * sw;
    pP = vec3(local.x, f.r - 0.01, local.y) + q;
    vPT = aSway;
    // its colours: leaves and stems as made, a little of its own; petals in one of its kind's colours, by its seed
    int pi = int(min(floor(s4 * uPInfo.z), uPInfo.z - 1.0));
    vec3 leafCol = aCol.rgb * (0.85 + 0.3 * s2) * mix(vec3(1.0), vec3(1.15, 1.05, 0.7), 0.4 * pDry * aSway);
    vPCol = aCol.a > 0.75 ? uPPal[pi] * aCol.r * (0.9 + 0.2 * s3) : aCol.a > 0.25 ? aCol.rgb : leafCol;
  }`;

/** one kind's material: its uniforms its own, its program shared by every kind and both models; `press`: the
 *  vehicles' press map (Quality.grassPress) */
function plantMaterial(u: Record<string, { value: unknown }>, shared: SharedUniforms, press: PressUniforms | null): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0, side: THREE.DoubleSide });
  if (press) mat.defines = { GRASS_PRESS: 1 };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, streetLightUniforms(shared), { uNight: shared.uNight, uHaze: shared.uHaze, uGrass: shared.uGrass }, grassWind, press ?? {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${PLANT_PARS}`)
      .replace('#include <beginnormal_vertex>', 'grassPlant();\nvec3 objectNormal = pN;')
      .replace('#include <begin_vertex>', 'vec3 transformed = pP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vPW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        if (pGone) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPCol; varying vec3 vPW; varying float vPT; uniform float uNight;
        ${HAZE_PARS}
        ${STREETLIGHT_GLSL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPCol;')
      // (a leaf's back is lit as its front: its normal leans up already, src/grass/plants.ts)
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 normal = normalize(vNormal);
        vec3 nonPerturbedNormal = normal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW));`)
      .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vPW'));
  };
  mat.customProgramCacheKey = () => (press ? 'grass-plant-gp' : 'grass-plant');
  mat.name = 'grass-plant';
  return mat;
}

/** a kind's draw at one level of detail */
interface Draw {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  list: THREE.InstancedBufferAttribute;
  range: THREE.Vector4; fld: THREE.Vector4; info: THREE.Vector4;
  k: number; near: boolean;
}

export class GrassPlants {
  readonly root = new THREE.Group();
  /** how far plants stand (m), and how far the near models reach */
  readonly reach: number;
  readonly near: number;
  private readonly draws: Draw[] = [];
  private rec: GrassRec | null = null;
  /** each kind's plants a m² where All grass or a patch asks most (GrassBlades: the worker places this many) */
  private most: number[] | null = null;
  private bytes = 0;
  private ox = 0;
  private oz = 0;

  /** `patch`: the grass patches' slots and table (GrassBlades' uniforms, shared) */
  constructor(meshes: PlantMesh[][], field: { value: THREE.Texture | null }, shared: SharedUniforms, reach: number, layer: number, cap: number,
    press: PressUniforms | null, patch: Record<'uGPatch' | 'uGRoad' | 'uGSlot' | 'uGPT', { value: unknown }>) {
    this.reach = reach;
    this.near = Math.min(10, reach * 0.33);
    meshes.forEach((lods, k) => lods.forEach((m, lod) => {
      const geo = new THREE.InstancedBufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3, true));
      geo.setAttribute('aCol', new THREE.BufferAttribute(m.col, 4, true));
      geo.setAttribute('aSway', new THREE.BufferAttribute(m.sway, 1, true));
      const list = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
      list.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aPlant', list);
      geo.setIndex(new THREE.BufferAttribute(m.index, 1));
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
      geo.instanceCount = 0;
      this.bytes += m.pos.byteLength + m.nrm.byteLength + m.col.byteLength + m.sway.byteLength + m.index.byteLength + cap * 16;
      const kind = PLANT_MODELS[k];
      const kd = new THREE.Vector4(0, kind.patch, kind.h[0], kind.h[1]), range = new THREE.Vector4(0, 0, kind === PLUME_KIND ? Math.min(reach, PLUME_REACH) : reach, 1);
      const info = new THREE.Vector4(k, (kind.h[0] + kind.h[1]) / 2, Math.max(1, kind.flowers.length), 0);
      const pal = [0, 1, 2, 3].map((i) => { const c = new THREE.Color(kind.flowers[Math.min(i, kind.flowers.length - 1)] ?? '#ffffff'); return new THREE.Vector3(c.r, c.g, c.b); });
      const fld = new THREE.Vector4();
      const mat = plantMaterial({ uGField: field, uPFld: { value: fld }, uPKind: { value: kd }, uPRange: { value: range }, uPInfo: { value: info }, uPPal: { value: pal }, ...patch }, shared, press);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = `grassplant_${k}_${lod}`;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.layers.set(layer);
      mesh.visible = false;
      this.root.add(mesh);
      this.draws.push({ mesh, list, range, fld, info, k, near: lod === 0 });
    }));
  }

  /** GPU bytes of the models and lists */
  get gpuBytes(): number { return this.bytes; }

  /** the settings: whether they flower (the kinds and how many are the worker's: kindsTable) */
  set(rec: GrassRec): void {
    this.rec = rec;
    for (const d of this.draws) d.range.w = rec.plants.flowers ? 1 : 0;
  }

  /** for the worker: per kind its plants a m² on average (none while the plants are off), its patches' size, its
   *  tallest, how full a cell is where it is thickest */
  kindsTable(): Float32Array {
    const out = new Float32Array(PLANT_MODELS.length * 4);
    const p = this.rec?.plants;
    if (!p) return out;
    const tot = p.mix.reduce((a, b) => a + b, 0) || 1;
    PLANT_MODELS.forEach((k, i) => {
      const own = k === PLUME_KIND ? this.plumes : p.on ? (p.density * (p.mix[i] ?? 0)) / tot : 0;
      // (the heads' tallest as their tallest patch may make them: Height up to 2)
      // (Mission grass's heads: minus their reach and the least share before Mission grass any patch has, the worker's
      // place for them: lib.rs plants)
      out.set([this.most ? this.most[i] : own, k === PLUME_KIND ? -(PLUME_REACH + this.plumeLeast) : k.patch, k === PLUME_KIND ? k.h[1] * 2 : k.h[1], FILL], i * 4);
    });
    return out;
  }

  /** Mission grass's heads a m² where All grass's Mission grass grows (GrassBlades.set: settings.ts plumesOf) */
  plumes = 0;
  /** the least share of the blades' varieties before Mission grass any patch has (0..0.999): no head stands in a cell
   *  of the varieties under it (GrassBlades.fillTable) */
  plumeLeast = 0;

  /** each kind's plants a m² where All grass or a patch asks most (null: All grass's alone): the worker places this
   *  many, the shader keeps as many as each patch asks */
  setMost(most: number[] | null): void {
    this.most = most;
    for (const d of this.draws) d.info.w = most ? most[d.k] : 0;
  }

  /** the worker's plants, each kind's near ones then its far ones, as many as `counts` says, from `origin` (world x, z) */
  apply(list: Float32Array, counts: Uint32Array, origin: [number, number]): void {
    this.ox = origin[0]; this.oz = origin[1];
    // (the draws are in the lists' order: a kind's near model, its far one)
    let o = 0;
    for (let i = 0; i < this.draws.length; i++) {
      const d = this.draws[i], n = counts[i] ?? 0;
      if (n > 0) {
        (d.list.array as Float32Array).set(list.subarray(o, o + n * 4));
        d.list.clearUpdateRanges();
        d.list.addUpdateRange(0, n * 4);
        d.list.needsUpdate = true;
      }
      d.mesh.geometry.instanceCount = n;
      o += n * 4;
    }
  }

  /** a frame: the draws at the lists' origin on the field's base, the field's place (its west and north edges, world;
   *  its size, m) */
  place(fx0: number, fz0: number, size: number, y: number): void {
    for (const d of this.draws) {
      d.mesh.visible = d.mesh.geometry.instanceCount > 0;
      if (!d.mesh.visible) continue;
      d.mesh.position.set(this.ox, y, this.oz);
      d.mesh.updateMatrix();
      d.fld.set(fx0 - this.ox, fz0 - this.oz, 1 / size, 0);
    }
  }

  hide(): void { for (const d of this.draws) d.mesh.visible = false; }

  /** while the programs are warmed: each draw one plant (none standing: the field's place is not set) */
  warmUp(on: boolean): void {
    for (const d of this.draws) { d.mesh.geometry.instanceCount = on ? 1 : 0; d.mesh.visible = on; }
  }

  dispose(): void {
    for (const d of this.draws) { d.mesh.geometry.dispose(); d.mesh.material.dispose(); }
  }
}
