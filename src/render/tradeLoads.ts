// What people carry on their heads: the hawkers' and porters' basins, boxes and sacks (Kobina, 19 Dec 2026: "hawkers.
// selling bofrot and nkate cake and bottled water and drinks"). The simulation (wasm/accra-sim hawk.rs) says in each
// snapshot who carries what, as lists of the people's records (src/npc/layout.ts H.load); a load's vertices find their
// carrier's head themselves, from the same snapshot and clips the people are drawn with (src/npc/materials.ts skinGlsl,
// the head bone alone), so nothing is worked out on the page and nothing lags. It is kept level and turned with the body:
// a load that nods with the head would spill. One draw a kind and level, none for a kind nobody near carries; the
// meshes, pictures and shading are the stands' own (src/render/trade.ts). They cast no shadow of their own: the
// carrier's is drawn flattened on the ground (materials.ts FLATTEN), without the load.
import * as THREE from 'three';
import { H, LOADS } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { tradeMaterial, type Trade } from './trade';
import { closeClearMaterial } from './tradeClose';
import KINDS from './tradeKinds.json';
import { warmPrograms } from './warm';

/** how far over the crown the ring's foot and the load's stand (m). The crown in the rest pose is the carrier's own body's
 *  (src/npc/life.ts crowns: Adam's bodies are 1.59 to 1.81 m to it), by the skeleton the clips' row tells */
const RING = 0.0, LOAD = 0.03;
/** the rig's bones and the clips' bands of rows (src/npc/materials.ts NB, src/npc/assets.ts ANIM_BAND) */
const MAX_BASES = 8;
const NB = 18, BAND = 2048, HEAD = 4;

const pars = (frames: number, animW: number) => /* glsl */ `
        uniform highp sampler2D uLife; uniform highp sampler2D uAnim;
        uniform float uAlpha, uLifeTime; uniform vec2 uCrown[16];
        attribute vec2 aList;      // the list's first texel, and how high over the crown it stands: one for all its instances
        vec4 lifeAt(float i) { int k = int(i + 0.5); return texelFetch(uLife, ivec2(k & 255, k >> 8), 0); }
        vec3 turnY(vec3 p, float c, float s) { return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
        // where the crown is in a whole row of the clips
        vec3 crownAt(float row) {
          float sk = floor((row + 0.5) / ${frames.toFixed(1)});
          int fr = int(row + 0.5 - sk * ${frames.toFixed(1)}), x0 = (fr / ${BAND}) * ${animW};
          fr -= (fr / ${BAND}) * ${BAND};
          ivec2 c = ivec2(x0 + ${HEAD * 3}, fr);
          vec4 r0 = texelFetch(uAnim, c, 0), r1 = texelFetch(uAnim, c + ivec2(1, 0), 0), r2 = texelFetch(uAnim, c + ivec2(2, 0), 0);
          if (sk > 0.5) { vec3 t = texelFetch(uAnim, ivec2(x0 + ${NB * 3 + HEAD} + (int(sk) - 1) * ${NB}, fr), 0).xyz; r0.w = t.x; r1.w = t.y; r2.w = t.z; }
          vec4 q = vec4(0.0, uCrown[min(int(sk), 15)], 1.0);
          return vec3(dot(r0, q), dot(r1, q), dot(r2, q));
        }`;
const PLACE = /* glsl */ `
        float cyWho = lifeAt(aList.x + float(gl_InstanceID >> 2))[gl_InstanceID & 3];
        vec4 cyA = lifeAt(cyWho), cyB = lifeAt(cyWho + 1.0), cyC = lifeAt(cyWho + 2.0), cyD = lifeAt(cyWho + 3.0);
        float cyFr = mod((uLifeTime - cyC.w) * cyC.z * 30.0, cyC.y), cyF0 = min(floor(cyFr), cyC.y - 1.0), cyF1 = cyF0 + 1.0 >= cyC.y ? 0.0 : cyF0 + 1.0;
        vec3 cyP = mix(crownAt(cyC.x + cyF0), crownAt(cyC.x + cyF1), cyFr - cyF0);
        float cyW = clamp((uLifeTime - cyD.w) * 4.0, 0.0, 1.0);
        if (cyW < 1.0) cyP = mix(crownAt(floor(cyD.x)), cyP, cyW);
        float cyYaw = mix(cyA.w, cyB.w, uAlpha), cyCs = cos(cyYaw), cySn = sin(cyYaw), cySize = 1.0;
        bool cyGone = cyC.y < 0.5;
        vec3 cyAt = turnY(cyP * cyD.z, cyCs, cySn) + mix(cyA.xyz, cyB.xyz, uAlpha) + vec3(0.0, aList.y, 0.0);
        // (its basin's or cloth's colour: one of six, the carrier's for good)
        float cyK = mod(floor(cyD.y), 6.0);
        float cyC0 = cyK < 1.0 ? 2379930.0 : cyK < 2.0 ? 11936049.0 : cyK < 3.0 ? 2915146.0 : cyK < 4.0 ? 14203680.0 : cyK < 5.0 ? 13553358.0 : 7087502.0;
        vec4 cyInst = vec4(cyC0, cyC0, cyC0, 17.0 + 64.0 * mod(floor(cyD.y), 64.0)
          // (how cold what they sell is, trade.ts: out of the ice chest an hour ago, or a minute)
          + 8192.0 * floor(0.35 + 3.0 * fract(floor(cyD.y) * 0.381966)));`;

export class TradeLoads {
  private readonly meshes: { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; list: THREE.InstancedBufferAttribute; at: number }[] = [];
  private warmed: (() => boolean) | null = null;

  /** the hawkers' stores by their lights as last told, four numbers each */
  private readonly bases = new Float32Array(4 * MAX_BASES);
  private baseCount = 0;

  private constructor(private readonly trade: Trade) {}

  /** once both the stands' meshes and the people are in; null when no load is drawn (Quality.hawkers 0) */
  static create(trade: Trade, life: StreetLife): TradeLoads | null {
    const s = trade.stuff, c = life.carriers;
    if (!s || !c) return null;
    const t = new TradeLoads(trade), far = s.near > 0 ? 1 : 0;
    const carry = { pars: pars(c.frames, c.animW), place: PLACE, uniforms: { uLife: c.u.uLife, uAnim: { value: c.anim }, uAlpha: c.u.uAlpha, uLifeTime: c.u.uLifeTime, uCrown: { value: c.crowns } } };
    const mats = [false, true].map((clear) => tradeMaterial(s.shared, s.maps, clear, carry));
    const closeMats = s.close ? [tradeMaterial(s.shared, s.close.maps, false, carry, true), closeClearMaterial(s.shared, s.close.maps, carry)] : [];
    const loads = KINDS.loads as unknown as Record<string, number[]>;
    const make = (src: THREE.BufferGeometry, mat: THREE.Material, level: number, kind: number) => {
      const geom = new THREE.InstancedBufferGeometry(), list = new THREE.InstancedBufferAttribute(new Float32Array([0, kind ? LOAD : RING]), 2, false, 1e9);
      for (const [n, a] of Object.entries(src.attributes)) geom.setAttribute(n, a);
      geom.setIndex(src.getIndex());
      geom.setAttribute('aList', list.setUsage(THREE.DynamicDrawUsage));
      geom.instanceCount = 0;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `trade_load_${LOADS[kind]}${level}`;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true;
      c.group.add(mesh);
      t.meshes.push({ mesh, geom, list, at: H.load + 2 * (level * LOADS.length + kind) });
    };
    LOADS.forEach((name, kind) => {
      const k = loads[name];
      if (!k) return;
      const [near, glass, mid] = k;
      // (with no near level of the stands the middle mesh is the nearest)
      if (far) make(s.geoms[near], mats[0], 0, kind); else make(s.geoms[mid], mats[0], 0, kind);
      if (far && glass >= 0) make(s.geoms[glass], mats[1], 0, kind);
      make(s.geoms[mid], mats[0], 1, kind);
      if (!far) return;
      // (at arm's reach: its own, or its near one where it has none)
      const c = s.close?.loads[name];
      // (a box's panes are the near level's own mesh, in its own picture: the bottles' shading is not for them)
      if (c) c.forEach((g, i) => { if (g >= 0) make(s.geoms[g], i && g === glass ? mats[1] : closeMats[i], 2, kind); });
      else { make(s.geoms[near], mats[0], 2, kind); if (glass >= 0) make(s.geoms[glass], mats[1], 2, kind); }
    });
    // (both programs made now, drawn on nothing: a triangle without a size)
    t.warmed = warmPrograms(c.group, [...mats.slice(0, 1 + far), ...closeMats].map((m) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const [n, a] of Object.entries(s.geoms[0].attributes)) g.setAttribute(n, a);
      g.setIndex([0, 0, 0]);
      g.setAttribute('aDrop', new THREE.BufferAttribute(new Uint16Array(s.geoms[0].getAttribute('position').count * 2), 2, true));
      g.setAttribute('aList', new THREE.InstancedBufferAttribute(new Float32Array(2), 2, false, 1e9));
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, m);
      w.frustumCulled = false; w.name = 'trade_load_warm';
      return w;
    }), true);
    life.onSnapshot = (f) => t.snap(f);
    return t;
  }

  /** the water bags, ice chests and stools the hawkers at the lights sell from, where they stand: told when one comes or
   *  goes (a junction left behind), compared each snapshot, at most 32 numbers (14 ns here, 63 as a call into
   *  wasm/accra-trade: 20 Dec 2026, so it stays) */
  private stores(f: Float32Array): void {
    const n = Math.min(MAX_BASES, f[H.bases]), b = this.bases;
    let same = n === this.baseCount;
    for (let i = 0; i < n; i++) {
      const o = H.base + i * 4, x = f[o] + f[H.ox], y = f[H.oy] - f[o + 2], h = f[o + 1];
      if (Math.abs(b[i * 4] - x) > 0.05 || Math.abs(b[i * 4 + 1] - y) > 0.05 || Math.abs(b[i * 4 + 2] - h) > 0.02) same = false;
      b[i * 4] = x; b[i * 4 + 1] = y; b[i * 4 + 2] = h; b[i * 4 + 3] = -f[o + 3];
    }
    if (same) return;
    this.baseCount = n;
    this.trade.setBases(b.subarray(0, n * 4));
  }

  /** each snapshot (20 a second): the lists' places and counts, up to fifty numbers */
  private snap(f: Float32Array): void {
    this.stores(f);
    if (this.warmed?.()) this.warmed = null;
    for (const m of this.meshes) {
      const start = f[m.at], n = f[m.at + 1];
      m.mesh.visible = n > 0;
      m.geom.instanceCount = n;
      if (n > 0 && m.list.array[0] !== start) { m.list.array[0] = start; m.list.needsUpdate = true; }
    }
  }
}
