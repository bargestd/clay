// What the people drinking at the beach bars hold (Kobina, 22 Dec 2026: "I'm not impressed with where they serve or the bar
// counters": they lifted an empty hand). The simulation (wasm/accra-sim out.rs H_HELD) lists, in each snapshot, whoever is in
// one of the two drinking motions, by how near they are; a drink's vertices find its drinker's hand themselves, from the same
// snapshot, clips and hold the people are drawn with (src/npc/materials.ts, src/npc/fingers.ts: the fingers closed round a
// glass or a bottle, worked out on Adam's own hands), so nothing is worked out on the page and nothing lags behind the hand.
// The drinks, their outlines, glass, labels and light are the bars' own (src/render/tradeBottles.ts): one mesh and one shader
// for all of them, which of HELD a person has theirs for good (fingers.ts heldPick).
//
// Cost (perf-gate): one draw a level with anybody in it, three at most; at most HELD_CAP drinkers near a preset's reach, a few
// at a counter. Close by 13k triangles a drink (4 m), then 1.4k, then 0.9k; off with Quality.drinks 0 or without the bars'
// motions (Quality.barLife under 2): no list, no mesh. Main thread: six numbers read a snapshot.
import * as THREE from 'three';
import { GLASSES, HOLD_AT, N_SHAPE, fingerGlsl } from '../npc/fingers';
import { H, HELD_LISTS } from '../npc/layout';
import type { StreetLife } from '../npc/life';
import { poseGlsl } from '../npc/materials';
import { memory } from '../stream/memory';
import { type Trade } from './trade';
import { DRINKS, bottleGeometry, drinkRow } from './tradeBottles';
import { LIFE_RIDE, RIDE_AT } from '../npc/materials';
import { warmPrograms } from './warm';

/** what one of sixteen holds: a drink, and how much of it is left at most (1 as it was served). Glasses and cups first */
const HELD: [string, number][] = [
  ['highball', 0.8], ['beer-glass', 0.85], ['cup-lager', 0.8], ['highball', 0.6], ['beer-glass', 0.6], ['cup-juice', 0.8], ['tumbler', 0.7], ['cup-sobolo', 0.75], ['highball', 0.9],
  ['chale-lager', 0.85], ['labadi-gold', 0.8], ['osu-stout', 0.8], ['chale-lager', 0.6], ['harmattan-cider', 0.8], ['kola-glass', 0.75], ['citro-glass', 0.75]];
if (HELD.length !== 16 || HELD.findIndex((h) => !DRINKS[drinkRow(h[0])].open) !== GLASSES) throw new Error('heldDrinks: the glasses come first, GLASSES of them');
/** a level's rings, sides and cap sides (how far each goes: src/npc/layout.ts heldReach); all but the last are seen through */
const LEVELS: [number, number, number][] = [[48, 32, 84], [14, 14, 21], [12, 10, 21]];

const pars = (frames: number, animW: number, grips: readonly [number, number][], legsAt: number): string => /* glsl */ `
        uniform highp sampler2D uLife; uniform highp sampler2D uAnim;
        uniform float uAlpha, uLifeTime;
        uniform vec4 uHeld[16];                   // its row in the drinks' table, its height, how full at most
        attribute float aList;                    // the list's first texel, one for all its instances
        ${LIFE_RIDE}
        vec4 lifeAt(float i) { int k = int(i + 0.5); return texelFetch(uLife, ivec2(k & 255, k >> 8), 0); }
        vec3 turnY(vec3 p, float c, float s) { return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
        ${poseGlsl(frames, true, animW, legsAt)}
        ${fingerGlsl(grips, frames)}
        vec4 heldQuat(mat3 m) {
          vec4 q = vec4(m[1][2] - m[2][1], m[2][0] - m[0][2], m[0][1] - m[1][0], 1.0 + m[0][0] + m[1][1] + m[2][2]);
          if (q.w > 0.02) return normalize(q);
          return normalize(m[0][0] > m[1][1] && m[0][0] > m[2][2] ? vec4(1.0 + m[0][0] - m[1][1] - m[2][2], m[0][1] + m[1][0], m[0][2] + m[2][0], q.x)
            : m[1][1] > m[2][2] ? vec4(m[0][1] + m[1][0], 1.0 - m[0][0] + m[1][1] - m[2][2], m[1][2] + m[2][1], q.y)
            : vec4(m[0][2] + m[2][0], m[1][2] + m[2][1], 1.0 - m[0][0] - m[1][1] + m[2][2], q.z));
        }
        vec3 heldTurn(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`;
const PLACE = (frames: number): string => /* glsl */ `
        {
          float hWho = lifeAt(aList + float(gl_InstanceID >> 2))[gl_InstanceID & 3];
          vec4 hA = lifeAt(hWho), hB = lifeAt(hWho + 1.0), hC = lifeAt(hWho + 2.0), hD = lifeAt(hWho + 3.0);
          rideOf(hA, hB);
          hC = legsOf(hC);
          int hG = fingerGrips(hC.x), hSk = int(floor((hC.x + 0.5) / ${frames.toFixed(1)}));
          vec4 hDrink = uHeld[heldPick(hD.y)];
          // where the hold has its lip and which way it stands, then as the hand goes
          ivec2 hAt = ivec2(${HOLD_AT}, clamp(hSk, 0, textureSize(uFingers, 0).y / ${N_SHAPE} - 1) * ${N_SHAPE} + heldShape(hD.y, hG));
          vec4 hLip = texelFetch(uFingers, hAt, 0), hQ = texelFetch(uFingers, hAt + ivec2(1, 0), 0);
          mat4 hM = poseBone(hC, hD, 10.0);
          float hYaw = mix(hA.w, hB.w, uAlpha), hCs = cos(hYaw), hSn = sin(hYaw);
          vec3 hUp = normalize(turnY(mat3(hM) * heldTurn(hQ, vec3(0.0, 1.0, 0.0)), hCs, hSn)), hZ = turnY(mat3(hM) * heldTurn(hQ, vec3(0.0, 0.0, 1.0)), hCs, hSn);
          hZ = normalize(hZ - hUp * dot(hZ, hUp));
          vec3 hP = turnY((hM * vec4(hLip.xyz, 1.0)).xyz * hD.z, hCs, hSn) + mix(hA.xyz, hB.xyz, uAlpha);
          bool hNone = hC.y < 0.5 || hG < 4 || hLip.w < 0.5;
          // (how full it is, and how cold: the drinker's for good; its cap off, held, under the bar's roof with nothing behind it)
          float hOwn = float((uint(hD.y + 0.5) * 3432918353u) >> 16) / 65536.0;
          aAt = vec4(hP - hUp * hDrink.y, hNone ? -1.0 : hDrink.x);
          aTurn = heldQuat(mat3(cross(hUp, hZ), hUp, hZ));
          aHow = vec4(hDrink.z * (0.55 + 0.45 * hOwn), 0.34 * floor(1.2 + 1.4 * fract(hOwn * 7.31)), hOwn, 15.0);
        }`;

export class HeldDrinks {
  private readonly meshes: { mesh: THREE.Mesh; geom: THREE.InstancedBufferGeometry; list: THREE.InstancedBufferAttribute }[] = [];
  private warmed: (() => boolean) | null = null;

  /** once the bars' drinks and the people are in; null where nobody's drink is drawn. `real`: seen through near by
   *  (Quality.drinksReal) */
  static create(trade: Trade, life: StreetLife, real: boolean): HeldDrinks | null {
    const drinks = trade.drinks, c = life.drinkers;
    if (!drinks || !c) return null;
    const t = new HeldDrinks(), carry = {
      pars: pars(c.frames, c.animW, c.grips, c.legsAt), place: PLACE(c.frames),
      uniforms: { uLife: c.u.uLife, uRide: RIDE_AT, uAnim: { value: c.anim }, uAlpha: c.u.uAlpha, uLifeTime: c.u.uLifeTime, uFingers: { value: c.holds },
        uHeld: { value: HELD.map(([id, full]) => { const k = drinkRow(id); return new THREE.Vector4(k, DRINKS[k].h, full, 0); }) } } };
    // (programs of their own: a load's bottles are placed otherwise)
    const own = <M extends THREE.Material>(m: M): M => { const key = m.customProgramCacheKey.bind(m); m.customProgramCacheKey = () => `${key()}-held`; return m; };
    const plain = own(drinks.carried(carry, false)), clear = real ? own(drinks.carried(carry, true)) : plain;
    const made: { mat: THREE.Material; geom: THREE.BufferGeometry }[] = [];
    LEVELS.forEach(([rings, sides, caps], k) => {
      const src = bottleGeometry(rings, sides, caps), geom = new THREE.InstancedBufferGeometry(), mat = k < LEVELS.length - 1 ? clear : plain;
      const list = new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9);
      for (const [n, a] of Object.entries(src.attributes)) geom.setAttribute(n, a);
      geom.setIndex(src.getIndex());
      geom.setAttribute('aList', list.setUsage(THREE.DynamicDrawUsage));
      geom.instanceCount = 0;
      const mesh = new THREE.Mesh(geom, mat);
      mesh.name = `trade_held${k}`;
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.receiveShadow = true;
      mesh.renderOrder = drinks.order;
      if (real && mat === clear) drinks.looks(mesh);
      c.group.add(trade.out(mesh));
      t.meshes.push({ mesh, geom, list });
      if (!made.some((m) => m.mat === mat)) made.push({ mat, geom: src });
      memory.add('trade', Object.values(src.attributes).reduce((n, a) => n + (a as THREE.BufferAttribute).array.byteLength, src.getIndex()!.array.byteLength));
    });
    // (both programs made now, on a triangle without a size: src/render/warm.ts)
    t.warmed = warmPrograms(c.group, made.map((m) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const [n, a] of Object.entries(m.geom.attributes)) g.setAttribute(n, a);
      g.setIndex([0, 0, 0]);
      g.setAttribute('aList', new THREE.InstancedBufferAttribute(new Float32Array(1), 1, false, 1e9));
      g.instanceCount = 1;
      const w = new THREE.Mesh(g, m.mat);
      w.name = 'trade_held_warm'; w.receiveShadow = true; w.renderOrder = drinks.order;
      return w;
    }), true);
    life.watch((f) => t.snap(f));
    return t;
  }

  /** each snapshot: the lists' places and counts */
  private snap(f: Float32Array): void {
    if (this.warmed?.()) this.warmed = null;
    for (let k = 0; k < HELD_LISTS; k++) {
      const m = this.meshes[k], start = f[H.held + 2 * k], n = f[H.held + 2 * k + 1];
      m.mesh.visible = n > 0;
      m.geom.instanceCount = n;
      if (n > 0 && m.list.array[0] !== start) { m.list.array[0] = start; m.list.needsUpdate = true; }
    }
  }
}
