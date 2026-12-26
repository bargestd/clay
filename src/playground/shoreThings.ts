// The things that go into the sea and stand in the rain on the shore's page (playground/shore.html, dev only): a coconut and a jerrycan
// of the market's own goods (public/textures/trade.bin, src/render/trade.ts), a stone (wasm/accra-shore thing.rs, in the ground's own
// rock), a sack as heavy as a person and one of the street's cars. Each is fetched the first time it is chosen. What water does with
// them is src/render/shore/plunge.ts; how each floats is in its `kind`. (No person falls in: people are Adam's, and the weight is what throws the water.)
import * as THREE from 'three';
import { DATA_ROOT } from '../data/manifest';
import type { LodRec } from '../npc/assets';
import { ANTI_TILE_GLSL, AT_CELL } from '../render/antiTile';
import { loadKtx2 } from '../render/ktx2';
import { wetPatch, type SharedUniforms } from '../render/materials';
import { wetThing } from '../render/rainWet';
import type { PlungeKind } from '../render/shore/plunge';
import { built, loadShore } from '../shore/kernel';

export type ThingId = 'coconut' | 'stone' | 'jerrycan' | 'sack' | 'car';
export const THINGS: Record<ThingId, { name: string; kind: PlungeKind; high: number }> = {
  coconut: { name: 'A coconut', kind: { r: 0.1, tall: 0.1, flat: 0, mass: 1.6, dense: 0.62, leak: 0 }, high: 1 },
  stone: { name: 'A stone', kind: { r: 0.13, tall: 0.1, flat: 0.15, mass: 9, dense: 2.5, leak: 0 }, high: 1.2 },
  jerrycan: { name: 'A jerrycan, half full', kind: { r: 0.17, tall: 0.21, flat: 0.75, mass: 12, dense: 0.55, leak: 0 }, high: 1.2 },
  sack: { name: 'A person\'s weight (a sack, 80 kg)', kind: { r: 0.33, tall: 0.17, flat: 0.5, mass: 80, dense: 1.04, leak: 0 }, high: 2 },
  car: { name: 'A car', kind: { r: 1.15, tall: 0.72, flat: 0.85, mass: 1300, dense: 0.5, leak: 0.025 }, high: 4 },
};
/** a model about its middle, and its points as the kernel takes them */
export interface Thing { id: ThingId; make(soak: { value: THREE.Vector2 }): THREE.Object3D; pos: Float32Array; idx: Uint32Array; tips: Float32Array }

/** a mesh's own copy with its middle at nought, and how far that was */
function middled(g: THREE.BufferGeometry, idx: Uint32Array): THREE.BufferGeometry {
  const c = new THREE.BufferGeometry(), box = new THREE.Box3(), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3();
  for (const [k, a] of Object.entries(g.attributes)) c.setAttribute(k, k === 'position' ? (a as THREE.BufferAttribute).clone() : a);
  for (const i of idx) box.expandByPoint(v.fromBufferAttribute(p, i));
  box.getCenter(v);
  c.translate(-v.x, -v.y, -v.z);
  c.setIndex(new THREE.BufferAttribute(idx, 1));
  return c;
}

/** a coconut in its husk, in the picture of one the coconut carts' are drawn with (those are 21 triangles each: they are seen from the road) */
function coconut(): THREE.BufferGeometry {
  const v = built.husk(0.092, 3), n = (v.length * 3) / 8, many = n / 3, g = new THREE.BufferGeometry(), at = v.slice(2 * n), a = new Uint8Array(many * 4), c = new Uint8Array(many * 4).fill(238);
  for (let i = 0; i < many; i++) { at[i * 2] = COCO.u + COCO.r * at[i * 2]; at[i * 2 + 1] = COCO.v + COCO.r * at[i * 2 + 1]; a.set([COCO.layer, 0, 240, 60], i * 4); c[i * 4 + 3] = 0; }
  g.setAttribute('position', new THREE.BufferAttribute(v.slice(0, n), 3)); g.setAttribute('normal', new THREE.BufferAttribute(v.slice(n, 2 * n), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(at, 2)); g.setAttribute('aA', new THREE.BufferAttribute(a, 4)); g.setAttribute('aCol', new THREE.BufferAttribute(c, 4, true));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: many }, (_, i) => i), 1));
  return g;
}
/** where its picture is in trade.bin's textures (tools/trade/market/produce.py `coco0`): the middle of the disc, its radius, the layer */
const COCO = { u: 0.7305, v: 0.3325, r: 0.055, layer: 5 };

export class Things {
  private readonly made = new Map<ThingId, Promise<Thing>>();
  private trade: Promise<{ geoms: THREE.BufferGeometry[]; mat: THREE.Material }> | null = null;
  /** `rock`: the ground's own pictures (the rock is the eighth of them) */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly shared: SharedUniforms, private readonly rock: { albedo: THREE.Texture; normal: THREE.Texture }) {}

  get(id: ThingId): Promise<Thing> { let t = this.made.get(id); if (!t) this.made.set(id, (t = this.load(id))); return t; }

  private goods() {
    return (this.trade ??= (async () => {
      const m = await import('../render/trade'), root = `${import.meta.env.BASE_URL}textures/`;
      const [buf, tex] = await Promise.all([fetch(`${root}trade.bin`).then((r) => r.arrayBuffer()), loadKtx2(this.renderer, ['albedo', 'normal', 'orm'].map((k) => `${root}trade_${k}.ktx2`), { color: [true, false, false], aniso: 8 })]);
      const p = m.parseTrade(buf);
      return { geoms: p.geoms, mat: m.tradeMaterial(this.shared, { albedo: tex.textures[0], normal: tex.textures[1], orm: tex.textures[2], seen: p.seen }, false, null, true) };
    })());
  }
  private async load(id: ThingId): Promise<Thing> {
    await loadShore();
    const done = (g: THREE.BufferGeometry, make: (soak: { value: THREE.Vector2 }) => THREE.Object3D, tips = 14): Thing => {
      const pos = new Float32Array((g.getAttribute('position') as THREE.BufferAttribute).array), idx = new Uint32Array(g.index ? g.index.array : Array.from({ length: pos.length / 3 }, (_, i) => i));
      return { id, make, pos, idx, tips: built.drip_points(pos, idx, tips, 11) };
    };
    if (id === 'stone') {
      const v = built.stone(0.13, 5), n = v.length / 2, flat = new THREE.BufferGeometry(), mat = stoneMaterial(this.shared, this.rock);
      flat.setAttribute('position', new THREE.BufferAttribute(v.slice(0, n), 3)); flat.setAttribute('normal', new THREE.BufferAttribute(v.slice(n), 3));
      return done(flat, (soak) => new THREE.Mesh(flat, wetThing(mat, false, soak)));
    }
    if (id === 'car') return this.car(done);
    const { geoms, mat } = await this.goods(), src = geoms[id === 'jerrycan' ? 87 : 13];
    const g = id === 'coconut' ? coconut() : middled(src, new Uint32Array(src.index!.array));
    return done(g, (soak) => {
      const c = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(g.attributes)) c.setAttribute(k, a);
      c.setIndex(g.index);
      // (no stand's colours, age or lamps: a yellow can, a brown sack)
      const paint = id === 'jerrycan' ? 0xd9a514 : 0xcdb98e;
      c.setAttribute('aInst', new THREE.InstancedBufferAttribute(new Float32Array([paint, paint, paint, 64 * 20 + 14]), 4));
      c.setAttribute('aLit', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
      const o = new THREE.InstancedMesh(c, wetThing(mat, true, soak), 1);
      o.setMatrixAt(0, new THREE.Matrix4()); o.frustumCulled = false;
      return o;
    });
  }
  /** a Golf as the street has it near by (vehicles0g.bin), in plain paint, glass and rubber */
  private async car(done: (g: THREE.BufferGeometry, make: (soak: { value: THREE.Vector2 }) => THREE.Object3D, tips?: number) => Thing): Promise<Thing> {
    const json = await fetch(`${DATA_ROOT}npc/vehicles.json`).then((r) => r.json()) as { models: { g: LodRec }[]; vertex0: number; atlas: { file: string } }, { carArrays, carKernel } = await import('../npc/carLevels');
    const L = json.models[20].g, size = json.vertex0, ni = L.ni!, from = Math.min(L.v, L.i), to = Math.max(L.v + L.nv * size, L.i + ni * (L.i32 ? 4 : 2));
    const r = await fetch(`${DATA_ROOT}npc/vehicles0g.bin`, { headers: { Range: `bytes=${from}-${to - 1}` } }), b = await r.arrayBuffer(), at = r.status === 206 ? from : 0;
    const v = carArrays(await carKernel(), b, [{ L: { ...L, v: L.v - at, i: L.i - at }, slot: 20 }], size, 0), g0 = new THREE.BufferGeometry(), n = v.pm.length / 2;
    const col = new Float32Array(n * 3), of = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const p = v.pm[i * 2] % 32;
      // (a taxi: its four wings, part 24, are yellow, as npc/materials.ts has them)
      for (let k = 0; k < 3; k++) col[i * 3 + k] = p === 24 ? [0.86, 0.44, 0.02][k] : (v.col[i * 4 + k] / 255) ** 2.2;
      of[i] = p === 24 ? 3 : p === 1 ? 0 : p === 3 ? 1 : p === 2 ? 2 : v.uv && (v.uv[i * 2] || v.uv[i * 2 + 1]) ? 4 : 3;
    }
    g0.setAttribute('position', new THREE.BufferAttribute(v.pos, 3)); g0.setAttribute('normal', new THREE.BufferAttribute(v.nrm, 3, true)); g0.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (v.uv) g0.setAttribute('uv', new THREE.BufferAttribute(v.uv, 2, true));
    const s = built.by_group(new Uint32Array(v.idx), of, 5), g = middled(g0, s.slice(5));
    for (let k = 0, o = 0; k < 5; o += s[k++]) g.addGroup(o, s[k], k);
    const tex = await new THREE.TextureLoader().loadAsync(`${DATA_ROOT}npc/${json.atlas.file}`);
    tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; tex.anisotropy = 8;
    const std = (o: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, ...o });
    const mats = [std({ color: 0x8c1512, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05 }), std({ color: 0x0b0f10, roughness: 0.04, transparent: true, opacity: 0.82 }), std({ color: 0xa8a8a8, metalness: 0.6, roughness: 0.32 }), std({ vertexColors: true, roughness: 0.4 }), std({ map: tex, roughness: 0.55 })];
    return done(g, (soak) => new THREE.Mesh(g, mats.map((m) => wetThing(m, false, soak))), 40);
  }
}

/** square metres of the city's ground to watch the rain on, each in the game's own pictures and with the piece every material of the
 *  city reaches it by (materials.ts wetPatch): earth, concrete, a road's asphalt */
export const SLAB = 3.2;
export async function slabs(renderer: THREE.WebGLRenderer, shared: SharedUniforms, ground: { albedo: THREE.Texture; normal: THREE.Texture }): Promise<THREE.Mesh[]> {
  const root = `${import.meta.env.BASE_URL}textures/`, road = (await loadKtx2(renderer, ['roads_albedo.ktx2', 'roads_normal.ktx2'].map((f) => root + f), { repeat: true, color: [true, false], aniso: 8 })).textures;
  const geo = new THREE.BoxGeometry(SLAB, 0.3, SLAB).translate(0, -0.15, 0);
  // (the layer of the pictures, metres a repeat, how rough it is dry, how much of the rain's shine and dark it takes, how much lighter: a road in the sun is grey)
  return ([['earth', ground.albedo, ground.normal, 1, 2.6, 0.97, 0.5, 1.15, 1], ['concrete', road[0], road[1], 8, 3.2, 0.86, 0.9, 1, 0.55], ['road', road[0], road[1], 1, 3, 0.82, 1.15, 1, 1.9]] as const).map(([name, a, n, layer, tile, rough, gloss, dark, light]) => {
    const m = new THREE.MeshStandardMaterial({ roughness: rough });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uSlA: { value: a }, uSlN: { value: n } });
      wetPatch(sh as never, shared);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSl;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSl = (modelMatrix * vec4(position, 1.0)).xyz - vec3(9000.0, 0.0, 5300.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uSlA, uSlN; varying vec3 vSl;\n${ANTI_TILE_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 slP = vSl.xz / ${tile.toFixed(2)}, slX = dFdx(slP), slY = dFdy(slP); AtS slS = atAt(atHex(slP / ${AT_CELL.toFixed(2)}), slP, vec2(0.0), true); vec3 slC;
          AT_ALB(slC, slS, uSlA, ${layer.toFixed(1)}, slX, slY)
          if (abs(normalize(cross(dFdx(vSl), dFdy(vSl))).y) < 0.5) slC = textureLod(uSlA, vec3(0.5, 0.5, ${layer.toFixed(1)}), 16.0).rgb * 0.6;
          diffuseColor.rgb = slC * ${light.toFixed(2)}; accraWetGloss = ${gloss.toFixed(2)}; accraWetDark = ${dark.toFixed(2)}; accraSpec = 0.6;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec4 slN; AT_NRM3(slN, slS, uSlN, ${layer.toFixed(1)}, slX, slY) vec3 g = (vec4(normal, 0.0) * viewMatrix).xyz; if (g.y > 0.9) normal = normalize((viewMatrix * vec4(slN.x, 1.0, slN.y, 0.0)).xyz); }`);
    };
    m.customProgramCacheKey = () => `slab-${name}`;
    const o = new THREE.Mesh(geo, m); o.name = name; o.receiveShadow = true;
    return o;
  });
}

/** the ground's rock from three sides, blended, on a stone the size of a fist to a head */
function stoneMaterial(shared: SharedUniforms, t: { albedo: THREE.Texture; normal: THREE.Texture }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uRkA: { value: t.albedo } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRkP, vRkN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRkP = position; vRkN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nuniform sampler2DArray uRkA; varying vec3 vRkP, vRkN;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        { vec3 w = pow(abs(normalize(vRkN)), vec3(5.0)); w /= w.x + w.y + w.z; vec3 p = vRkP * 1.7 + 0.37;
          diffuseColor.rgb = texture(uRkA, vec3(p.yz, 7.0)).rgb * w.x + texture(uRkA, vec3(p.xz, 7.0)).rgb * w.y + texture(uRkA, vec3(p.xy, 7.0)).rgb * w.z; }`);
    void shared;
  };
  m.customProgramCacheKey = () => 'shore-stone';
  return m;
}
