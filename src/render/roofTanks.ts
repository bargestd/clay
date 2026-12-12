// The water tanks on the roofs, as Kobina's own tank model (overhead_water_tank.glb, Pixel_Monster, CC BY 4.0;
// tools/houses/tanks.py; Kobina, 11 Dec 2026: "use his tank model for the roof tanks"). The building detail job
// (src/gen/buildingDetail.ts) places them on flat roofs and on secret roofs' open decks, straight on the slab (no
// stand: "only tanks not on roofs stand on a platform"). A record's variant is its look: 0 his worn black tank, 1 his
// worn white one, 2 a new black one (his black tank's geometry and normal map, its colour and roughness clean glossy
// plastic: the research's "new one's look on the old one's geometry"). Within Quality.roofTanks m his model, textured;
// beyond, the plain cylinder of the props (src/render/props.ts tankModel) in the look's mean colour, as before.
// The yard tanks' stands too (Quality.yardTanks, src/render/props.ts standModel): their full models within STAND_NEAR m
// (angle iron, braces, boards, pipes: 300 to 700 triangles), beyond it a far model of legs or piers and a deck (about
// 50), one for the steel stands and towers, one for the block ones; a pad is its own model everywhere.
//
// Cost (perf-gate): one program (a standard material with his three textures, 1024 px KTX2) and the props' program for
// the far ones; three draws at most (black near, white near, far), the near ones shadow casters with the props. His
// tank is 254 triangles against the cylinder's 60. The records of the loaded building-detail chunks sorted into the
// buffers when the chunks change, the view changes (Quality.viewCull) or the camera has moved REFRESH m; nothing a
// frame otherwise. The stands: up to ten more draws (eight near models, two far), with the props' program. Downloads 22 KB of geometry and his three textures (1 MB, KTX2) after the city is ready.
import * as THREE from 'three';
import { loadKtx2 } from './ktx2';
import { STREETLIGHT_GLSL, streetLightUniforms, type SharedUniforms } from './materials';
import { PROP, TANK_FAR, farStandModel, standColour, standModel, tankModel } from './props';
import { DECK, STAND, STAND_H, standScale } from '../gen/stands';
import { memory } from '../stream/memory';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';

/** floats a record: x, y, deck, heading, look, scale */
const REC = 6;
const REFRESH = 20;
const UP = new THREE.Vector3(0, 1, 0);
const TEX_ROOT = `${import.meta.env.BASE_URL}textures/`;
/** the meshes: his black tank near (worn and new), his white tank near, the cylinder far */
const BLACK = 0, WHITE = 1, FAR = 2;
/** within this (m) a stand is its full model: beyond, its 50 mm angle iron is under a pixel at 1080p */
const STAND_NEAR = 80;
/** the stands' meshes: kind * 2 + (two tanks) near, then the far steel frame and the far block stand */
const FAR_FRAME = 8, FAR_BLOCK = 9;

/** his tank's material: his colour, roughness and metalness, and normal map; a new tank (aLook 1) clean glossy black
 *  plastic on his normal map; the street lights' pools at night as the props have them */
function tankMaterial(shared: SharedUniforms, t: THREE.Texture[]): THREE.MeshStandardMaterial {
  const [albedo, orm, normal] = t;
  // (double-sided, as his file's material is: the walls under the shoulder's notches face in, and Blender and his
  // viewer draw them from behind; three lights a back face with its normal turned)
  const m = new THREE.MeshStandardMaterial({ map: albedo, roughnessMap: orm, metalnessMap: orm, normalMap: normal, roughness: 1, metalness: 1, side: THREE.DoubleSide });
  // (no tangents: three's derivative frame wants glTF's normal maps' green flipped, as its glTF loader does)
  m.normalScale.set(1, -1);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight }, streetLightUniforms(shared));
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aLook;\nvarying float vNew;\nvarying vec3 vPW;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNew = aLook;
        vPW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying float vNew;\nvarying vec3 vPW;\n${STREETLIGHT_GLSL}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // (a new tank: clean black plastic, a little of his texture's grain kept in it)
        if (vNew > 0.5) diffuseColor.rgb = vec3(0.016, 0.017, 0.018) * (0.85 + 0.3 * diffuseColor.g);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        if (vNew > 0.5) roughnessFactor = 0.33;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
        if (vNew > 0.5) metalnessFactor = 0.0;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (uNight > 0.0) totalEmissiveRadiance += uNight * streetLit(diffuseColor.rgb, streetLight(vPW)) * 0.5;`);
  };
  m.customProgramCacheKey = () => 'roof-tank';
  return m;
}

/** tanks.bin (tools/houses/tanks.py): his two tanks' geometries, black then white */
function parseTanks(buf: ArrayBuffer): THREE.BufferGeometry[] {
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  const sizes: [number, number][] = [];
  for (let i = 0; i < n; i++) sizes.push([dv.getUint32(8 + i * 8, true), dv.getUint32(12 + i * 8, true)]);
  let o = 8 + n * 8;
  return sizes.map(([nv, ni]) => {
    const v = new Float32Array(buf, o, nv * 8); o += nv * 32;
    const idx = new Uint16Array(buf.slice(o, o + ni * 2)); o += ni * 2; o += (4 - (o % 4)) % 4;
    const ib = new THREE.InterleavedBuffer(new Float32Array(v), 8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
    g.setAttribute('uv', new THREE.InterleavedBufferAttribute(ib, 2, 6));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere();
    return g;
  });
}

export class RoofTanks {
  readonly group = new THREE.Group();
  /** tanks in the buffers now: near (his model), far (the cylinder) */
  shown = [0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  private readonly meshes: (THREE.InstancedMesh | null)[] = [null, null, null];
  private geoms: THREE.BufferGeometry[] | null = null;
  private material: THREE.MeshStandardMaterial | null = null;
  private readonly fill = new Int32Array(3);
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  private cullVersion = -1;
  private warmed: (() => boolean) | null = null;
  private readonly farGeom: THREE.BufferGeometry;
  /** the yard tanks' stands by chunk: x, y, ground, heading, variant, two tanks (0 or 1) */
  private readonly stands = new Map<number, Float32Array>();
  private readonly standGeoms: THREE.BufferGeometry[];
  private readonly standMeshes: (THREE.InstancedMesh | null)[] = new Array(10).fill(null);
  private readonly standFill = new Int32Array(10);
  /** stands in the buffers now: near, far */
  standsShown = [0, 0];
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Color();

  /** `near`: Quality.roofTanks (m of his model); `farMaterial`: the props' (its instance colour tints the cylinder) */
  constructor(scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly farMaterial: THREE.Material, private readonly near: number) {
    this.group.name = 'rooftanks';
    scene.add(this.group);
    this.farGeom = tankModel().geometry();
    this.standGeoms = [0, 1, 2, 3].flatMap((k) => [standModel(k, false).geometry(), standModel(k, true).geometry()]);
    this.standGeoms.push(farStandModel(false).geometry(), farStandModel(true).geometry());
    for (const g of this.standGeoms) g.computeBoundingSphere();
  }

  private standMesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.standMeshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('rooftanks', old.instanceMatrix.count * 76); }
    const m = new THREE.InstancedMesh(this.standGeoms[k], this.farMaterial, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (near: a small shadow caster with the props; far: as the far tanks)
    m.name = k < FAR_FRAME ? 'props' : 'detail_stands';
    memory.add('rooftanks', cap * 76);
    this.standMeshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** his model and textures, after the city is ready; until then every tank is the cylinder */
  async load(renderer: THREE.WebGLRenderer): Promise<void> {
    const [bin, tex] = await Promise.all([
      fetch(`${TEX_ROOT}tanks.bin`).then((r) => { if (!r.ok) throw new Error(`tanks.bin: HTTP ${r.status}`); return r.arrayBuffer(); }),
      loadKtx2(renderer, ['albedo', 'orm', 'normal'].map((k) => `${TEX_ROOT}tank_${k}.ktx2`), { color: [true, false, false], aniso: 4 }),
    ]);
    memory.add('rooftanks', tex.gpuBytes + bin.byteLength);
    this.geoms = parseTanks(bin);
    this.material = tankMaterial(this.shared, tex.textures);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(this.group, [this.geoms[0]].map((g) => {
      const w = new THREE.InstancedMesh(g.clone(), this.material!, 1);
      w.geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
      w.setMatrixAt(0, zero);
      w.name = 'props';
      return w;
    }), true);
    this.dirty = true;
  }

  private mesh(k: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[k];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('rooftanks', old.instanceMatrix.count * 68); }
    const src = k === FAR ? this.farGeom : this.geoms![k];
    const g = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(src.attributes)) g.setAttribute(n, a);
    g.setIndex(src.getIndex());
    g.boundingSphere = src.boundingSphere;
    const m = new THREE.InstancedMesh(g, k === FAR ? this.farMaterial : this.material!, cap);
    if (k === FAR) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    else g.setAttribute('aLook', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = k === FAR ? 'detail_tanks' : 'props';
    memory.add('rooftanks', cap * 68);
    this.meshes[k] = m;
    this.group.add(m);
    return m;
  }

  /** the tanks among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    this.setStands(chunkKey, props);
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP.tank) n++;
    if (!n) { if (this.chunks.delete(chunkKey)) this.dirty = true; return; }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      if (props![i] !== PROP.tank) continue;
      const v = props![i + 5] | 0;
      // (the look in the low bits; the size in bits 2 to 5: 1000 L as his file is, up to about 1500 L)
      out[k * REC] = props![i + 1]; out[k * REC + 1] = props![i + 2]; out[k * REC + 2] = props![i + 3];
      out[k * REC + 3] = props![i + 4]; out[k * REC + 4] = Math.min(2, v & 3); out[k * REC + 5] = 1 + ((v >> 2) & 15) * 0.01;
      k++;
    }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  private setStands(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP.tankStand || props[i] === PROP.tankStand2) n++;
    if (!n) { if (this.stands.delete(chunkKey)) this.dirty = true; return; }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      const t = props![i];
      if (t !== PROP.tankStand && t !== PROP.tankStand2) continue;
      out.set(props!.subarray(i + 1, i + 6), k * REC);
      out[k * REC + 5] = t === PROP.tankStand2 ? 1 : 0;
      k++;
    }
    this.stands.set(chunkKey, out);
    this.dirty = true;
  }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
    for (const m of this.standMeshes) if (m) m.visible = on && m.count > 0;
  }

  /** the stands into their meshes: near ones their full models, far ones the far frame or block (a pad its own) */
  private fillStands(x: number, y: number): void {
    const f = this.standFill, near2 = STAND_NEAR * STAND_NEAR;
    const which = (r: Float32Array, i: number): number => {
      const kind = r[i + 4] & 3, dx = r[i] - x, dy = r[i + 1] - y;
      if (kind === STAND.plinth || dx * dx + dy * dy < near2) return kind * 2 + r[i + 5];
      return kind === STAND.block ? FAR_BLOCK : FAR_FRAME;
    };
    const kept = (r: Float32Array, i: number) => {
      const h = STAND_H[r[i + 4] & 3];
      return viewCull.keeps(r[i], r[i + 2] + h / 2, -r[i + 1], 1.2 + h / 2, h);
    };
    f.fill(0);
    for (const r of this.stands.values()) for (let i = 0; i < r.length; i += REC) if (kept(r, i)) f[which(r, i)]++;
    for (let k = 0; k < 10; k++) {
      const m = this.standMeshes[k];
      if (f[k] && (!m || f[k] > m.instanceMatrix.count)) this.standMesh(k, Math.max(16, Math.ceil(f[k] * 1.5)));
    }
    f.fill(0);
    for (const r of this.stands.values()) {
      for (let i = 0; i < r.length; i += REC) {
        if (!kept(r, i)) continue;
        const k = which(r, i), m = this.standMeshes[k]!, n = f[k]++, v = r[i + 4], kind = v & 3, sy = standScale(v);
        this.q.setFromAxisAngle(UP, -r[i + 3]);
        // (a far model is a unit one: its deck and height from the instance)
        if (k >= FAR_FRAME) { const d = r[i + 5] ? DECK.double : DECK.single; this.s.set(d[0], STAND_H[kind] * sy, d[1]); } else this.s.set(1, sy, 1);
        this.m4.compose(this.p.set(r[i], r[i + 2], -r[i + 1]), this.q, this.s).toArray(m.instanceMatrix.array, n * 16);
        standColour(v, this.c).toArray(m.instanceColor!.array, n * 3);
      }
    }
    for (let k = 0; k < 10; k++) {
      const m = this.standMeshes[k];
      if (!m) continue;
      m.count = f[k];
      m.visible = this.visible && m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      m.instanceColor!.clearUpdateRanges(); m.instanceColor!.addUpdateRange(0, m.count * 3); m.instanceColor!.needsUpdate = true;
    }
    let near = 0;
    for (let k = 0; k < FAR_FRAME; k++) near += f[k];
    this.standsShown[0] = near; this.standsShown[1] = f[FAR_FRAME] + f[FAR_BLOCK];
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.geoms ? this.near * this.near : -1, f = this.fill;
    // (the view's choice: a tank's sphere about its middle; the near ones cast with the props, so their height counts)
    const kept = (r: Float32Array, i: number) => viewCull.keeps(r[i], r[i + 2] + 0.62, -r[i + 1], 0.9 * r[i + 5], 1.3);
    f.fill(0);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        if (!kept(r, i)) continue;
        const dx = r[i] - x, dy = r[i + 1] - y;
        f[dx * dx + dy * dy < near2 ? (r[i + 4] === 1 ? WHITE : BLACK) : FAR]++;
      }
    }
    for (let k = 0; k < 3; k++) {
      const m = this.meshes[k];
      if (f[k] && (!m || f[k] > m.instanceMatrix.count)) this.mesh(k, Math.max(16, Math.ceil(f[k] * 1.5)));
    }
    f.fill(0);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        if (!kept(r, i)) continue;
        const dx = r[i] - x, dy = r[i + 1] - y, look = r[i + 4];
        const k = dx * dx + dy * dy < near2 ? (look === 1 ? WHITE : BLACK) : FAR;
        const m = this.meshes[k]!, n = f[k]++;
        this.q.setFromAxisAngle(UP, -r[i + 3]);
        this.m4.compose(this.p.set(r[i], r[i + 2], -r[i + 1]), this.q, this.s.setScalar(r[i + 5])).toArray(m.instanceMatrix.array, n * 16);
        if (k === FAR) { this.c.setHex(TANK_FAR[look]); this.c.toArray(m.instanceColor!.array, n * 3); }
        else (m.geometry.getAttribute('aLook').array as Float32Array)[n] = look === 2 ? 1 : 0;
      }
    }
    for (let k = 0; k < 3; k++) {
      const m = this.meshes[k];
      if (!m) continue;
      m.count = f[k];
      m.visible = this.visible && m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      if (k === FAR) m.instanceColor!.needsUpdate = true;
      else m.geometry.getAttribute('aLook').needsUpdate = true;
    }
    this.shown[0] = f[BLACK] + f[WHITE]; this.shown[1] = f[FAR];
    this.fillStands(x, y);
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; for (const m of this.standMeshes) if (m?.count) n++; return n; }
}
