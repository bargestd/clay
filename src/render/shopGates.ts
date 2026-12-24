// Shop gates on High and Ultra (Quality.shopGates; Kobina, 24 Oct 2026: "the one you used across the city seems like the
// building shader. Let's make it better"). The building detail job (src/gen/buildingDetail.ts) puts a record on every
// shopfront bay of the mixed and market buildings, where the facade shader draws its opening: the gate's kind (the
// building's, from its seed or the editor's BuildingEdit.shopGate), shut or open, and the opening's width; here they are
// the kit's models (src/render/kit/shopGates.ts) stood in the openings, in their paint. Within Quality.shopGateFar m the
// facade shader draws every shop's inside behind its opening (FACADE.uShopR) and the model closes it or not; beyond, the
// shader's own shutters stay, for nothing.
//
// Cost (perf-gate): one program (the kit's, with the paint, the punched slats and the glass); a draw per archetype in use
// (5 kinds x shut or open x two levels, 18 at most). The gates of the loaded building-detail chunks within the far range
// sorted into near (the full model, within Quality.shopGates m, a shadow caster with the props) and far (the curtain, the
// leaves or the panes as boxes, no shadow) when the chunks change or the camera has moved REFRESH m; nothing a frame
// otherwise. Models made once, the first time an archetype is needed, one a frame at most.
import * as THREE from 'three';
import { kitMaterial, kitMeans } from './kit/material';
import { GLASS, KINDS, OPEN_Y0, OPEN_Y1, PAINTED, PERF, SHOP_W, shopGate } from './kit/shopGates';
import type { SharedUniforms } from './materials';
import { PROP } from './props';
import { hash32 } from '../core/hash';
import { memory } from '../stream/memory';
import { shareGeometry } from './streetLights';
import { warmPrograms } from './warm';
import { viewCull } from './viewCull';

/** floats a record: x, y, ground, heading (radians clockwise from north: out of the shop), opening's width, archetype
 *  at the near level, paint (0xrrggbb), its height as a share of the models' */
const REC = 8;
const REFRESH = 20;
const UP = new THREE.Vector3(0, 1, 0);
/** archetypes: kind x (shut, open) x (near, far); the glass doors are the same shut or open */
const arch = (kind: number, open: boolean, near: boolean) => (kind * 2 + (open && kind !== 2 ? 1 : 0)) * 2 + (near ? 0 : 1);
const ARCHES = KINDS * 4;
/** the paints a kind's gates come in (sRGB): the perforated grilles charcoal, the shutters greys and off-white, the
 *  lattices galvanised (unpainted: white here), the ribbed doors maroon, green, blue, charcoal */
const PAINTS: number[][] = [[0x2b2d30, 0x34363a, 0x3d3a36], [0x9ea2a6, 0xb6b9bb, 0xd8d6cf, 0x8c9196], [0xffffff], [0xffffff], [0x4a1c1c, 0x23402c, 0x22324f, 0x2b2d30, 0x5a2a18]];

/** the kit's material with the shops' paint, the grille's punched slats (the shop's inside through the holes, lit at
 *  night) and the glass (dark, smooth, the inside lit at night) */
function shopMaterial(shared: SharedUniforms, clear = false): THREE.MeshStandardMaterial {
  const m = kitMaterial(shared, THREE.FrontSide);
  const kit = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (sh, r) => {
    kit(sh, r);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aInst;      // the paint (linear rgb)')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aKit.z > ${PAINTED - 0.5} && aKit.z < ${PERF + 0.5}) vColor.rgb *= aInst.rgb;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('float roughnessFactor = clamp(kO.g, 0.04, 1.0);', /* glsl */ `float roughnessFactor = clamp(kO.g, 0.04, 1.0);
        // (the marker in the metal byte: 247 the punched slats, 248 the glass)
        float sMark = vKit.z * 255.0, sHole = 0.0, sGlass = 0.0;
        if (abs(sMark - ${PERF}.0) < 0.5) {
          // slats 100 mm deep, their seams; oblong holes 105 by 40 mm every 150 mm, staggered row by row (metres: the
          // plastic layer's tile is a metre)
          vec2 q = vKUv;
          float row = floor(q.y / 0.1), yr = fract(q.y / 0.1);
          float hx = fract((q.x + mod(row, 2.0) * 0.075) / 0.15);
          vec2 fw = fwidth(q) * vec2(1.0 / 0.15, 1.0 / 0.1);
          float inX = smoothstep(0.15 - fw.x, 0.15 + fw.x, hx) * (1.0 - smoothstep(0.85 - fw.x, 0.85 + fw.x, hx));
          float inY = smoothstep(0.3 - fw.y, 0.3 + fw.y, yr) * (1.0 - smoothstep(0.7 - fw.y, 0.7 + fw.y, yr));
          // (fading out as the holes get smaller than a pixel: then the slats' average)
          float far = smoothstep(0.25, 0.6, max(fw.x, fw.y));
          sHole = inX * inY * (1.0 - far) + 0.28 * far;
          float seam = (1.0 - smoothstep(0.0, 0.08 + fw.y, yr)) * (1.0 - far);
          diffuseColor.rgb *= 1.0 - 0.45 * seam;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), sHole);
        } else if (abs(sMark - ${GLASS}.0) < 0.5) {
          // (dark tinted glass that mirrors the street: its metalness below)
          sGlass = 1.0;
          diffuseColor.rgb = vec3(0.05, 0.06, 0.065);
          roughnessFactor = 0.04;${clear ? `
          // (seen through, Quality.shopRoom: more of the street in it the flatter it is looked along)
          diffuseColor.a = mix(0.3, 0.92, pow(1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal))), 3.0));` : ''}
        }`)
      .replace('float metalnessFactor = vKit.z * (1.0 - kPaint);', 'float metalnessFactor = sGlass > 0.5 ? 0.65 : sHole > 0.0 ? 0.0 : vKit.z * (1.0 - kPaint);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // the shop's lights inside, through the grille's holes and the glass, at night
        totalEmissiveRadiance += uNight * vec3(1.0, 0.74, 0.44) * (sHole * 0.28 + sGlass * 0.03);`);
  };
  if (clear) { m.transparent = true; m.depthWrite = false; }
  m.customProgramCacheKey = () => (clear ? 'propskit-shopglass' : 'propskit-shopgate');
  return m;
}

const GLASS_DOORS = 2;
/** a gate's triangles with its glass last, the metal and the panes a group each (the kit's models have no index). Once a
 *  model, some hundred triangles */
function panesLast(g: THREE.BufferGeometry): void {
  const kit = g.getAttribute('aKit'), solid: number[] = [], panes: number[] = [];
  for (let i = 0; i < kit.count; i += 3) {
    const z = kit.getZ(i);
    (Math.abs((z <= 1 ? z * 255 : z) - GLASS) < 0.5 ? panes : solid).push(i, i + 1, i + 2);
  }
  const order = [...solid, ...panes];
  for (const at of Object.values(g.attributes) as THREE.BufferAttribute[]) {
    const from = at.array.slice(), n = at.itemSize;
    order.forEach((v, k) => { for (let c = 0; c < n; c++) at.array[k * n + c] = from[v * n + c]; });
  }
  g.clearGroups();
  g.addGroup(0, solid.length, 0);
  g.addGroup(solid.length, panes.length, 1);
}
/** a gate's model for an instanced mesh of its own, its groups with it */
function ownGeometry(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = shareGeometry(geom);
  for (const q of geom.groups) g.addGroup(q.start, q.count, q.materialIndex);
  return g;
}

export class ShopGates {
  readonly group = new THREE.Group();
  readonly material: THREE.MeshStandardMaterial;
  /** the glass doors' panes, seen through to the shop's shelves (Quality.shopRoom; null: dark panes that show nothing) */
  private readonly glass: THREE.MeshStandardMaterial | null;
  /** gates in the instance buffers now, near and far */
  shown = [0, 0];
  private readonly chunks = new Map<number, Float32Array>();
  private readonly meshes: (THREE.InstancedMesh | null)[] = new Array(ARCHES).fill(null);
  private readonly geoms: (THREE.BufferGeometry | null)[] = new Array(ARCHES).fill(null);
  private readonly fill = new Int32Array(ARCHES);
  private readonly wanted = new Set<number>();
  private dirty = false;
  private visible = true;
  private lastX = Infinity; private lastY = Infinity;
  /** the view's version the gates were sorted for (Quality.viewCull) */
  private cullVersion = -1;
  private warmed: (() => boolean) | null;
  private readonly m4 = new THREE.Matrix4(); private readonly q = new THREE.Quaternion();
  private readonly p = new THREE.Vector3(); private readonly s = new THREE.Vector3(); private readonly c = new THREE.Color();

  /** `near`: Quality.shopGates (m of full models), `far`: Quality.shopGateFar (m of any; the facade shader draws the
   *  insides within it) */
  constructor(scene: THREE.Scene, shared: SharedUniforms, private readonly near: number, private readonly far: number, rooms = false) {
    void kitMeans();
    this.material = shopMaterial(shared);
    this.glass = rooms ? shopMaterial(shared, true) : null;
    this.group.name = 'shopgates';
    scene.add(this.group);
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    this.warmed = warmPrograms(scene, [arch(1, false, true), arch(0, false, false), ...(rooms ? [arch(GLASS_DOORS, false, false)] : [])].map((a) => {
      const w = new THREE.InstancedMesh(ownGeometry(this.geom(a)), this.look(a), 1);
      w.geometry.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      w.setMatrixAt(0, zero);
      w.name = 'props';
      return w;
    }), true);
  }

  private look(a: number): THREE.Material | THREE.Material[] {
    return this.glass && Math.floor(a / 4) === GLASS_DOORS ? [this.material, this.glass] : this.material;
  }

  private geom(a: number): THREE.BufferGeometry {
    let g = this.geoms[a];
    if (g) return g;
    const kind = Math.floor(a / 4), open = (a >> 1) % 2 === 1, near = a % 2 === 0;
    g = shopGate(kind, open, near).done().single!;
    if (this.glass && kind === GLASS_DOORS) panesLast(g);
    memory.add('shopgates', g.getAttribute('position').count * 36);
    this.geoms[a] = g;
    return g;
  }

  private mesh(a: number, cap: number): THREE.InstancedMesh {
    const old = this.meshes[a];
    if (old) { this.group.remove(old); old.dispose(); memory.remove('shopgates', old.instanceMatrix.count * 80); }
    const g = ownGeometry(this.geom(a));
    const inst = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
    inst.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInst', inst);
    const m = new THREE.InstancedMesh(g, this.look(a), cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.visible = false;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    m.name = a % 2 === 0 ? 'props' : 'detail_shopgates';
    memory.add('shopgates', cap * 80);
    this.meshes[a] = m;
    this.group.add(m);
    return m;
  }

  /** the shop gates among a chunk's building detail (Props.set's array: type, x, y, z, heading, variant), or null */
  set(chunkKey: number, props: Float32Array | null): void {
    let n = 0;
    if (props) for (let i = 0; i < props.length; i += 6) if (props[i] === PROP.shopGate) n++;
    if (!n) { if (this.chunks.delete(chunkKey)) this.dirty = true; return; }
    const out = new Float32Array(n * REC);
    let k = 0;
    for (let i = 0; i < props!.length; i += 6) {
      if (props![i] !== PROP.shopGate) continue;
      const x = props![i + 1], y = props![i + 2], v = props![i + 5] | 0, kind = v & 7, open = (v & 8) !== 0, w = ((v >> 4) & 127) / 20;
      // (the opening's height over its foot: 2 m and tenths of a metre in bits 11 to 15; 0 the city's shops' 2.41 m)
      const hc = (v >> 11) & 31, h = hc ? 2 + hc * 0.1 : OPEN_Y1 - OPEN_Y0;
      // (the building's paint for its kind, by its first bay's place: the variant's high bits carry the building's seed)
      const pal = PAINTS[kind] ?? PAINTS[1], hp = hash32(((v >> 16) * 2654435761) >>> 0);
      out.set([x, y, props![i + 3], props![i + 4], w, arch(kind, open, true), pal[hp % pal.length], h / (OPEN_Y1 - OPEN_Y0)], k * REC);
      k++;
    }
    this.chunks.set(chunkKey, out);
    this.dirty = true;
  }

  /** the gates of the chunks loaded now (x, y, ground, heading, width, archetype, paint, height share a record), by
   *  chunk key: the tools' */
  each(f: (chunkKey: number, recs: Float32Array) => void): void { for (const [k, r] of this.chunks) f(k, r); }

  /** shown or hidden with the buildings (the editor's Layers eye) */
  setShown(on: boolean): void {
    this.visible = on;
    for (const m of this.meshes) if (m) m.visible = on && m.count > 0;
  }

  /** once a frame: the camera's local position (x east, y north) */
  update(x: number, y: number): void {
    if (this.warmed?.()) this.warmed = null;
    if (this.wanted.size) {
      const a = this.wanted.values().next().value as number;
      this.wanted.delete(a);
      this.geom(a);
      this.dirty = true;
    }
    if (!this.dirty && Math.abs(x - this.lastX) < REFRESH && Math.abs(y - this.lastY) < REFRESH && this.cullVersion === viewCull.version) return;
    this.dirty = false;
    this.lastX = x; this.lastY = y;
    this.cullVersion = viewCull.version;
    const near2 = this.near * this.near, far2 = this.far * this.far, f = this.fill;
    // (the view's choice, Quality.viewCull: a gate's sphere about the middle of its opening, half its width and 1.5 m
    // more (its height, 2.45 m at most of the models' times its share, and what stands out of the wall); the near level
    // casts with the props, so its shadow's reach counts too, the far one none)
    const kept = (r: Float32Array, i: number, near: boolean) => viewCull.keeps(r[i], r[i + 2] + OPEN_Y1 * r[i + 7] * 0.5, -r[i + 1],
      r[i + 4] * 0.5 + 1.5, near ? OPEN_Y1 * r[i + 7] + 0.3 : 0);
    f.fill(0);
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        const dx = r[i] - x, dy = r[i + 1] - y, d2 = dx * dx + dy * dy;
        if (d2 >= far2) continue;
        const a = r[i + 5] + (d2 < near2 ? 0 : 1);
        if (kept(r, i, d2 < near2)) f[a]++;
        // (one out of view has its model made all the same, before the view turns to it)
        else if (!this.geoms[a]) this.wanted.add(a);
      }
    }
    for (let a = 0; a < ARCHES; a++) {
      if (!f[a]) continue;
      if (!this.geoms[a]) { this.wanted.add(a); f[a] = 0; continue; }
      const m = this.meshes[a];
      if (!m || f[a] > m.instanceMatrix.count) this.mesh(a, Math.max(16, Math.ceil(f[a] * 1.5)));
    }
    const want = f.slice();
    f.fill(0);
    let nearN = 0, farN = 0;
    for (const r of this.chunks.values()) {
      for (let i = 0; i < r.length; i += REC) {
        const dx = r[i] - x, dy = r[i + 1] - y, d2 = dx * dx + dy * dy;
        if (d2 >= far2) continue;
        const nl = d2 < near2, a = r[i + 5] + (nl ? 0 : 1);
        if (!kept(r, i, nl)) continue;
        if (!want[a]) continue;
        if (nl) nearN++; else farN++;
        const m = this.meshes[a]!, n = f[a]++;
        this.q.setFromAxisAngle(UP, -r[i + 3]);
        this.m4.compose(this.p.set(r[i], r[i + 2], -r[i + 1]), this.q, this.s.set(r[i + 4] / SHOP_W, r[i + 7], 1)).toArray(m.instanceMatrix.array, n * 16);
        this.c.setHex(r[i + 6]);
        const inst = m.geometry.getAttribute('aInst').array as Float32Array;
        inst[n * 4] = this.c.r; inst[n * 4 + 1] = this.c.g; inst[n * 4 + 2] = this.c.b;
      }
    }
    for (let a = 0; a < ARCHES; a++) {
      const m = this.meshes[a];
      if (!m) continue;
      m.count = f[a];
      m.visible = this.visible && m.count > 0;
      if (m.count) { m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('aInst').needsUpdate = true; }
    }
    this.shown[0] = nearN; this.shown[1] = farN;
  }

  get draws(): number { let n = 0; for (const m of this.meshes) if (m?.count) n++; return n; }
}
