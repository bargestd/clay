// What people carry on their heads: the hawkers' and porters' basins, boxes and sacks (Kobina, 19 Dec 2026: "hawkers.
// selling bofrot and nkate cake and bottled water and drinks"). The simulation (wasm/accra-sim hawk.rs) says in each
// snapshot who carries what, as lists of the people's records (src/npc/layout.ts H.load); a load's vertices find their
// carrier's head themselves, from the same snapshot and clips the people are drawn with (src/npc/materials.ts skinGlsl,
// the head bone alone), so nothing is worked out on the page and nothing lags. It is kept level and turned with the body:
// a load that nods with the head would spill. One draw a kind and level, none for a kind nobody near carries; the
// meshes, pictures and shading are the stands' own (src/render/trade.ts). They cast no shadow of their own: the
// carrier's is drawn flattened on the ground (materials.ts FLATTEN), without the load. The bottles in a pan are the bars'
// own (22 Dec 2026, src/render/tradeDrinks.ts), one instance a bottle: which stand where is laid once in Rust, in LOOKS
// ways, into a small texture their vertices read; they follow the same head.
import * as THREE from 'three';
import { ANIM_BAND } from '../npc/clips';
import { H, LOADS } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { memory } from '../stream/memory';
import { tradeMaterial, type Trade } from './trade';
import { closeClearMaterial } from './tradeClose';
import { BOTTLE_REC, bottleMesh } from './tradeBottles';
import KINDS from './tradeKinds.json';
import { warmPrograms } from './warm';

/** how far over the crown the ring's foot and the load's stand (m). The crown in the rest pose is the carrier's own body's
 *  (src/npc/life.ts crowns: Adam's bodies are 1.59 to 1.81 m to it), by the skeleton the clips' row tells */
const RING = 0.0, LOAD = 0.03;
/** the rig's bones and the clips' bands of rows (src/npc/materials.ts NB, src/npc/clips.ts) */
const MAX_BASES = 8;
const NB = 18, BAND = ANIM_BAND, HEAD = 4;
/** a pan of bottles is packed so many ways, a carrier's for good */
const LOOKS = 4;     // (trade.ts SEEN_GLSL knows it: a load's painted drinks)
/** which of the drinks' meshes (tradeBottles.ts MESHES) a carried bottle is drawn on, one for all in a list: close by (Quality.tradeClose),
 *  and near; and near where there is no close form (Low, Medium), at arm's length too */
const CLOSE = 1, NEAR = 4, NEAR_ALONE = 3;

const pars = (frames: number, animW: number, bottles = false) => /* glsl */ `
        uniform highp sampler2D uLife; uniform highp sampler2D uAnim;
        uniform float uAlpha, uLifeTime; uniform vec2 uCrown[16];
        // the list's first texel, and how high over the crown it stands: one for all its instances${bottles ? ` (and the first row of
        // its packings in uPack, how many bottles one has)
        uniform highp sampler2D uPack;
        attribute vec4 aList;` : `
        attribute vec2 aList;`}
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
const PLACE = (who = 'gl_InstanceID') => /* glsl */ `
        int cyI = ${who};
        float cyWho = lifeAt(aList.x + float(cyI >> 2))[cyI & 3];
        vec4 cyA = lifeAt(cyWho), cyB = lifeAt(cyWho + 1.0), cyC = lifeAt(cyWho + 2.0), cyD = lifeAt(cyWho + 3.0);
        // (who carries does not sit; the legs of one who does would be over C.x: src/npc/materials.ts legsOf)
        cyC.x = mod(cyC.x, 65536.0);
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
/** and a bottle in it: its place in the pan, turned and carried as the pan is */
const BOTTLE = /* glsl */ `${PLACE('gl_InstanceID / int(aList.w + 0.5)')}
        {
          ivec2 cyT = ivec2(4 * (gl_InstanceID - cyI * int(aList.w + 0.5)), int(aList.z + 0.5) + int(mod(floor(cyD.y), ${LOOKS}.0)));
          vec4 b0 = texelFetch(uPack, cyT, 0), b1 = texelFetch(uPack, cyT + ivec2(1, 0), 0), b2 = texelFetch(uPack, cyT + ivec2(2, 0), 0);
          vec2 cyH = vec2(sin(0.5 * cyYaw), cos(0.5 * cyYaw));
          aAt = vec4(turnY(b0.xyz, cyCs, cySn) + cyAt, cyGone ? -1.0 : b0.w);
          aTurn = vec4(cyH.y * b1.xyz + vec3(cyH.x * b1.z, cyH.x * b1.w, -cyH.x * b1.x), cyH.y * b1.w - cyH.x * b1.y);
          aHow = vec4(b2.x, 0.34 * floor(0.35 + 3.0 * fract(floor(cyD.y) * 0.381966)), b2.z, 4.0 + mod(floor(b2.w), 2.0));
        }`;

export class TradeLoads {
  /** (`each`: how many instances a carrier's is) */
  private readonly meshes: { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; list: THREE.InstancedBufferAttribute; at: number; each: number }[] = [];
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
    const carry = { pars: pars(c.frames, c.animW), place: PLACE(), uniforms: { uLife: c.u.uLife, uAnim: { value: c.anim }, uAlpha: c.u.uAlpha, uLifeTime: c.u.uLifeTime, uCrown: { value: c.crowns } } };
    const mats = [false, true].map((clear) => tradeMaterial(s.shared, s.maps, clear, carry));
    const closeMats = s.close ? [tradeMaterial(s.shared, s.close.maps, false, carry, true), closeClearMaterial(s.shared, s.close.maps, carry)] : [];
    const loads = KINDS.loads as unknown as Record<string, number[]>;
    // the bottles: their packings laid, a row each, and their two materials (seen through close by: Quality.drinksReal)
    const drinks = trade.drinks, laid = LOADS.map((name) => (drinks && loads[name]?.[3] >= 0 ? trade.packed(loads[name][3], LOOKS) : null));
    const wide = Math.max(1, ...laid.map((l) => (l ? l.each : 0))), packs = new Float32Array(wide * BOTTLE_REC * LOOKS * laid.length), rows = laid.map(() => 0);
    let row = 0;
    laid.forEach((l, k) => { if (l) { rows[k] = row; for (let i = 0; i < LOOKS; i++) packs.set(l.recs.subarray(i * l.each * BOTTLE_REC, (i + 1) * l.each * BOTTLE_REC), (row++) * wide * BOTTLE_REC); } });
    const bottles: { mat: THREE.Material; geom: THREE.BufferGeometry }[] = [];
    if (drinks && row) {
      const tex = new THREE.DataTexture(packs.subarray(0, row * wide * BOTTLE_REC), wide * BOTTLE_REC / 4, row, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      const bCarry = { pars: pars(c.frames, c.animW, true), place: BOTTLE, uniforms: { ...carry.uniforms, uPack: { value: tex } } };
      for (const [i, k] of [CLOSE, far ? NEAR : NEAR_ALONE].entries()) bottles.push({ mat: drinks.carried(bCarry, i === 0 && far > 0), geom: bottleMesh(k) });
      memory.add('trade', packs.byteLength);
    }
    // (without the painted ones the middle mesh has, for where the real ones stand in it)
    const bare = far || !drinks ? mats[0] : tradeMaterial(s.shared, s.maps, false, carry, false, true);
    const make = (src: THREE.BufferGeometry, mat: THREE.Material, level: number, kind: number, each = 1) => {
      const geom = new THREE.InstancedBufferGeometry(), up = kind ? LOAD : RING, n = each > 1 ? 4 : 2;
      const list = new THREE.InstancedBufferAttribute(new Float32Array(n === 4 ? [0, up, rows[kind], each] : [0, up]), n, false, 1e9);
      for (const [n, a] of Object.entries(src.attributes)) geom.setAttribute(n, a);
      geom.setIndex(src.getIndex());
      geom.setAttribute('aList', list.setUsage(THREE.DynamicDrawUsage));
      geom.instanceCount = 0;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `trade_load_${LOADS[kind]}${level}`;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true;
      if (each > 1) { mesh.name += '_bottles'; mesh.renderOrder = drinks!.order; if (mat === bottles[0].mat && far) drinks!.looks(mesh); }
      c.group.add(trade.out(mesh));
      t.meshes.push({ mesh, geom, list, at: H.load + 2 * (level * LOADS.length + kind), each });
    };
    LOADS.forEach((name, kind) => {
      const k = loads[name];
      if (!k) return;
      const [near, glass, mid] = k;
      // (with no near level of the stands the middle mesh is the nearest)
      const held = laid[kind];
      if (far) make(s.geoms[near], mats[0], 0, kind); else make(s.geoms[mid], held ? bare : mats[0], 0, kind);
      if (held) make(bottles[1].geom, bottles[1].mat, 0, kind, held.each);
      if (far && glass >= 0) make(s.geoms[glass], mats[1], 0, kind);
      make(s.geoms[mid], mats[0], 1, kind);
      if (!far) return;
      if (held) make(bottles[0].geom, bottles[0].mat, 2, kind, held.each);
      // (at arm's reach: its own, or its near one where it has none)
      const c = s.close?.loads[name];
      // (a box's panes are the near level's own mesh, in its own picture: the bottles' shading is not for them)
      if (c) c.forEach((g, i) => { if (g >= 0) make(s.geoms[g], i && g === glass ? mats[1] : closeMats[i], 2, kind); });
      else { make(s.geoms[near], mats[0], 2, kind); if (glass >= 0) make(s.geoms[glass], mats[1], 2, kind); }
    });
    // (both programs made now, drawn on nothing: a triangle without a size)
    t.warmed = warmPrograms(c.group, [...mats.slice(0, 1 + far), ...closeMats].map((m): THREE.Mesh => {
      const g = new THREE.InstancedBufferGeometry();
      for (const [n, a] of Object.entries(s.geoms[0].attributes)) g.setAttribute(n, a);
      g.setIndex([0, 0, 0]);
      g.setAttribute('aDrop', new THREE.BufferAttribute(new Uint16Array(s.geoms[0].getAttribute('position').count * 2), 2, true));
      g.setAttribute('aList', new THREE.InstancedBufferAttribute(new Float32Array(2), 2, false, 1e9));
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, m);
      w.frustumCulled = false; w.name = 'trade_load_warm';
      return w;
    }).concat(bottles.map((b) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', b.geom.getAttribute('position'));
      g.setIndex([0, 0, 0]);
      g.setAttribute('aList', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 1]), 4, false, 1e9));
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, b.mat);
      w.frustumCulled = false; w.name = 'trade_load_warm';
      return w;
    })), true);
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
      m.geom.instanceCount = n * m.each;
      if (n > 0 && m.list.array[0] !== start) { m.list.array[0] = start; m.list.needsUpdate = true; }
    }
  }
}
