// The shadows of what the game draws itself (src/game/draw.ts): the player, the game's vehicles, its people and the head
// loads lying loose. Without one they looked afloat (found 24 Dec 2026 on the beach; Quality.gameShadows).
//
// They are the street's own shadows (src/npc/materials.ts castMaterial, shadowMaterial): the thing's model drawn a second
// time laid flat along the sun's rays, on ground the sun reaches only, a stencil bit keeping any pixel from being darkened
// twice (the same bit as the street's and the animals', so a car of the game's beside one of the street's adds nothing
// where theirs overlap); and a soft patch under it. What differs is where they lie. A thing of the street's stands
// upright on its ground, so its record's height is enough; the game's jump, fall, roll over and drive over kerbs, so the
// physics measures the ground under each and along its shadow (wasm/accra-phys shade.rs) and the vertex shader lays the
// shape on that (GROUND).
//
// Cost: on the main thread, for each thing three texels and a matrix, in the record texture that is sent anyway. Draws:
// a patch each, and where shapes are drawn (Quality.gameShadows 2) one more of its model: a car's middle level (1,000 to
// 6,800 triangles; a motorbike's or a bicycle's the body drawn, 15,000 to 28,000), someone's (1,290), the main
// character's own (his skinning again), nothing at night. Off: none of it
// is made.
import * as THREE from 'three';
import type { LifeKit } from '../npc/life';
import { castFragment, castMaterial, castSun, type Laying, type LifeUniforms } from '../npc/materials';
import { TEX_W } from '../npc/layout';
import { warmPrograms } from '../render/warm';
import type { Whole } from '../render/water/driven';
import { CHR_CAP, SHADE_CAP, SHADE_OFF, SHADE_REC, VEH_CAP } from './shared';

/** each thing's ground in the game's record texture, after its vehicles and people (src/game/draw.ts VEH_AT, PED_AT):
 *  three texels a thing, the vehicles by slot, the people by their place, then the loads. Texel 0: the ground's height
 *  under it, half way along its shadow and at the end (from the mesh's origin), its slope across; 1: the shadow's way
 *  (x, z), how far the end is, the slope along; 2: the patch: half its length, half its width, its height, how dark (0 to
 *  1), with how much of the shape there is above that (in 64ths, twice) */
const SHADE_AT = TEX_W + 144;
/** ground lower than this may have the sea over it (m) */
const SHORE = 1.5;
/** where the people's and the loads' start among the things */
const PEOPLE = VEH_CAP, LOADS_AT = VEH_CAP + CHR_CAP;

/** the shape laid on the ground the physics measured, in place of the street's flat ground at the record's height */
const GROUND: Laying = {
  id: 'g',
  pars: /* glsl */ `
      varying float vCast;
      // (a vehicle's record starts at ${TEX_W} + 3 a slot, someone's at ${TEX_W + 48} + 6 each: src/game/draw.ts)
      vec4 shadeAt(float i) { return lifeAt((aStart < ${(TEX_W + 47.5).toFixed(1)} ? aStart + 144.0 : ${(SHADE_AT + PEOPLE * 3).toFixed(1)} + (aStart - ${(TEX_W + 48).toFixed(1)}) * 0.5) + i); }
      // the ground's height s metres along the shadow and c across it. Between the three heights measured it goes
      // straight; where it drops (off a kerb) the thing's own ground goes on level to where it does, so what falls on
      // the pavement is not under it
      float shadeGround(vec4 g0, vec4 g1, float s, float c) {
        float t = s / (g1.z * 0.5);
        float h = s < 0.0 ? g0.x + g1.w * s : t < 1.0 ? mix(g0.x, g0.y, t) : mix(g0.y, g0.z, t - 1.0);
        return max(h, min(g0.x + g1.w * s, h + 0.16)) + g0.w * c;
      }
      // off the ground (a jump, someone swimming over the bed) it lies a little higher: the ground is measured at three places, and where it
      // bends more than that the drawn one hid half a swimmer's
      float shadeOver(vec4 g0) { return 0.1 * smoothstep(0.25, 1.0, -g0.x); }
      // how far out a metre of height goes: a low sun's shadow is cut off at about four times the height, as the street's
      float shadeReach() { return length(uSun.xz) / max(uSun.y, 0.24); }`,
  flat: /* glsl */ `
        {
          vec4 g0 = shadeAt(0.0), g1 = shadeAt(1.0);
          vCast = floor(shadeAt(2.0).w * 0.5) / 64.0;
          // (from the mesh's origin, in the world's axes: a thing rolled over is laid as it is)
          vec3 gP = mat3(modelMatrix) * transformed;
          float gS = dot(gP.xz, g1.xy), gC = dot(gP.xz, vec2(-g1.y, g1.x)), gK = shadeReach(), gSl = (g0.z - g0.x) / max(g1.z, 0.5);
          // its height over the ground's line, and where the ray through it comes down on that
          float gH = max(gP.y - g0.x - gSl * gS - g0.w * gC, 0.0), gD = gH * gK / max(1.0 + gSl * gK, 0.4);
          // (what stands on the ground lies close on it, so a foot's shadow meets the foot)
          float gY = shadeGround(g0, g1, gS + gD, gC) + 0.015 + 0.025 * smoothstep(0.1, 0.8, gH) + shadeOver(g0);
          transformed = vec3(gP.x + g1.x * gD, gY, gP.z + g1.y * gD) * mat3(modelMatrix);
        }`,
  up: 'vec3( 0.0, 1.0, 0.0 ) * mat3( modelMatrix )',
  patch: (vehicle) => /* glsl */ `
        vec4 g0 = shadeAt(0.0), g1 = shadeAt(1.0), g2 = shadeAt(2.0);
        // the thing's middle over its foot (a car on its side lies beside its origin), and how high it is off the ground
        vec3 gM = mat3(modelMatrix) * vec3(0.0, g2.z * 0.5, 0.0);
        float gap = max(gM.y - g2.z * 0.5 - g0.x - 0.05, 0.0), lit = 1.0 - uNight;
        vec2 dir = g1.xy;
        // (shorter up a slope, longer down one, as the shape is; none under a roof, where the length is given as less than nothing)
        lit *= step(0.0, g1.z);
        g1.z = abs(g1.z);
        float reach = min(g2.z * shadeReach(), g2.z * 2.2) * 0.5 * lit / clamp(1.0 + (g0.z - g0.x) / max(g1.z, 0.5) * shadeReach(), 0.6, 2.5);
        ${vehicle ? /* glsl */ `// (a narrow thing's, a bicycle's, is soft to its middle: a box's edge shows on it)
        vShape = vec2(g2.y < 0.25 ? 0.15 : 0.72, 0.6);
        vec2 fw = modelMatrix[0].xz;
        fw = dot(fw, fw) > 0.04 ? normalize(fw) : dir;
        vec2 q = position.xz * (g2.yx + 0.25);
        vec2 w = vec2(fw.y, -fw.x) * q.x + fw * q.y + dir * reach;` : /* glsl */ `vShape = vec2(0.0, 0.75);
        float far = min(reach, g2.z * 0.75);
        vec2 q = position.xz * vec2(min(g2.x, g2.y) + 0.16, far * 0.8 + max(g2.x, g2.y) + 0.12);
        vec2 w = vec2(dir.y, -dir.x) * q.x + dir * (q.y + far * 0.8);`}
        vFeet = w;
        // (in the air it is further out along the sun's way, as what it stands for is)
        w += gM.xz + dir * gap * shadeReach() * lit;
        vec3 p = vec3(w.x, shadeGround(g0, g1, dot(w, dir), dot(w, vec2(-dir.y, dir.x))) + 0.03 + shadeOver(g0), w.y) * mat3(modelMatrix);
        vFade = mod(g2.w, 2.0);`,
};

/** a craft's shape: her model as it is, its bow and its turn in the matrix (src/render/water/driven.ts) */
function craftShape(u: LifeUniforms, night: { value: number }): THREE.Material {
  const m = castMaterial();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLife: u.uLife, uSun: u.uSun, uNight: night });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', /* glsl */ `#include <common>
        uniform highp sampler2D uLife; uniform vec3 uSun; attribute float aStart;
        vec4 lifeAt(float i) { int k = int(i + 0.5); return texelFetch(uLife, ivec2(k & 255, k >> 8), 0); }`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `vec3 transformed = position;${GROUND.flat}`);
    castFragment(sh, GROUND);
  };
  m.customProgramCacheKey = () => 'craft-shade';
  return m;
}

/** the same vertex buffers under another instance attribute (src/game/draw.ts alias) */
type Alias = (g: THREE.BufferGeometry, start: number) => THREE.InstancedBufferGeometry;

/** what a thing's shadow is made of this frame */
export interface Shape {
  /** its shape, over its own record; null: the patch alone */
  geom: THREE.BufferGeometry | null;
  mat: THREE.Material | null;
  /** half its length, half its width, its height (m), for the patch; `patch` false: none */
  long: number; wide: number; tall: number; patch: boolean;
}

export class GameShade {
  /** a thing's two meshes, made with the first of it at its place */
  private readonly cast: (THREE.Mesh | null)[] = new Array(SHADE_CAP).fill(null);
  private readonly patch: (THREE.Mesh | null)[] = new Array(SHADE_CAP).fill(null);
  private readonly on = new Uint8Array(SHADE_CAP);
  private readonly patchMat: [THREE.Material, THREE.Material];
  private readonly vehMat: THREE.Material | null = null;
  private readonly pedMat = new Map<number, THREE.Material>();
  heroMat: THREE.Material | null = null;
  private warming: (() => boolean) | null = null;
  /** by day, where shapes are drawn */
  private shapes = true;
  /** a shape's own geometry, a vehicle's middle level or someone's second, over the record at its place: by the place and
   *  the model. Kept (as the loads' are): they are the street's vertex buffers under one number of their own */
  private readonly geoms = new Map<number, THREE.InstancedBufferGeometry>();
  /** filled and handed to `put` */
  readonly shape: Shape = { geom: null, mat: null, long: 0, wide: 0, tall: 0, patch: true };

  /** `mode`: Quality.gameShadows, 1 or 2 */
  constructor(private readonly kit: LifeKit, private readonly scene: THREE.Scene, private readonly layer: number, private readonly mode: number,
    private readonly u: LifeUniforms, private readonly anim: THREE.Texture, private readonly rec: Float32Array, private readonly alias: Alias) {
    const s = kit.shade!, day = mode > 1 ? 0.2 : 0.5;
    this.patchMat = [s.patch(u, true, day, GROUND), s.patch(u, false, day, GROUND)];
    // (the programs used first now and not on the frame the player gets into his first car: src/render/warm.ts)
    const warm: THREE.Mesh[] = this.patchMat.map((m) => this.stand(s.quad(), m));
    if (mode > 1) {
      const g = kit.veh?.mid.find((x) => x);
      if (s.vehicle) this.vehMat = s.vehicle(u, GROUND);
      if (this.vehMat && g) warm.push(this.stand(alias(g, TEX_W), this.vehMat));
      const levels = kit.ppl?.lods.find((l) => l.some((x) => x));
      if (levels) for (const l of new Set([this.level(levels), levels[3] ? 3 : levels[0] ? 0 : levels[1] ? 1 : 2])) warm.push(this.stand(alias(levels[l]!, TEX_W + 48), this.person(l)!));
    }
    this.warm(warm);
  }

  /** a triangle of no size with a material on a geometry like those it will draw */
  private stand(g: THREE.InstancedBufferGeometry, mat: THREE.Material): THREE.Mesh {
    g.setDrawRange(0, 3);
    g.instanceCount = 1;
    if (!g.getAttribute('aStart')) g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([TEX_W]), 1, false, 1e9));
    const m = this.mesh('warm', g, mat, 19);
    m.matrix.makeScale(0, 0, 0);
    this.scene.remove(m);
    return m;
  }

  private warm(meshes: THREE.Mesh[]): void {
    const was = this.warming, now = warmPrograms(this.scene, meshes, true);
    this.warming = () => { const a = !was || was(); return now() && a; };
  }

  private mesh(name: string, geom: THREE.BufferGeometry, mat: THREE.Material, order: number): THREE.Mesh {
    const m = new THREE.Mesh(geom, mat);
    m.name = `game_shade_${name}`;
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    // (what it asks the city's shadows with, wherever it is put into the scene)
    m.receiveShadow = true;
    m.layers.set(this.layer);
    m.renderOrder = order;
    this.scene.add(m);
    return m;
  }

  /** the level someone's shape is drawn with: the second, else the far one */
  private level(levels: (THREE.BufferGeometry | null)[]): number { return levels[1] ? 1 : levels[2] ? 2 : levels[0] ? 0 : 3; }
  /** someone's shape's material at a level of the people's */
  person(level: number): THREE.Material | null {
    let m = this.pedMat.get(level);
    if (!m && this.kit.shade?.person) { m = this.kit.shade.person(this.u, this.anim, level, GROUND); this.pedMat.set(level, m); }
    return m ?? null;
  }

  /** the main character's own shape, over the geometry he is drawn with (what he wears goes with it) */
  hero(geom: THREE.BufferGeometry, tex: Parameters<NonNullable<LifeKit['hero']>>[2]): void {
    const s = this.kit.shade;
    if (this.mode < 2 || !s?.hero) return;
    this.heroMat = s.hero(this.u, this.anim, tex, GROUND);
    this.warm([this.stand(this.alias(geom, TEX_W + 48), this.heroMat)]);
  }

  private own(i: number, model: number, g: THREE.BufferGeometry, start: number): THREE.InstancedBufferGeometry {
    const key = i * 1024 + model;
    let a = this.geoms.get(key);
    if (!a) { a = this.alias(g, start); this.geoms.set(key, a); }
    return a;
  }

  /** a vehicle's: its model's middle level where it has one, a motorbike's or a bicycle's the very body drawn (its rider
   *  comes and goes with its triangles) */
  vehicle(slot: number, model: number, body: THREE.Mesh, twoWheels: boolean): Shape {
    const s = this.shape, v = this.kit.veh!, g = twoWheels ? null : v.mid[model];
    // (a motorbike's or a bicycle's width is its handlebars': under them is little of it)
    s.long = v.half[model]; s.wide = v.halfW[model] * (twoWheels ? 0.3 : 1); s.tall = v.height[model]; s.patch = true;
    s.mat = this.vehMat;
    s.geom = this.vehMat ? (g ? this.own(slot, model, g, TEX_W + slot * 3) : body.geometry) : null;
    return s;
  }

  /** a craft's: all of her at her leanest (src/render/water/driven.ts `whole`); null: her patch alone, until she has come */
  craft(whole: Whole | null, slot: number): Shape | null {
    if (!whole) return null;
    const s = this.shape, b = whole.box;
    s.long = (b.max.x - b.min.x) * 0.42; s.wide = (b.max.z - b.min.z) * 0.36; s.tall = b.max.y * 0.7; s.patch = true;
    s.geom = null; s.mat = null;
    if (this.mode < 2) return s;
    // (a slot's shape is of the craft there: another one's is another geometry)
    const had = this.crafts[slot];
    if (!had || had.of !== whole.geom) this.crafts[slot] = { of: whole.geom, geom: this.alias(whole.geom, TEX_W + slot * 3) };
    if (!this.craftMat) { this.craftMat = craftShape(this.u, this.kit.shade!.night); this.warm([this.stand(this.alias(whole.geom, TEX_W), this.craftMat)]); }
    // (its program is made off the frame first)
    if (!this.warming) { s.geom = this.crafts[slot]!.geom; s.mat = this.craftMat; }
    return s;
  }
  private readonly crafts: ({ of: THREE.BufferGeometry; geom: THREE.InstancedBufferGeometry } | undefined)[] = [];
  private craftMat: THREE.Material | null = null;

  /** someone's: `variant`'s (null: the main character's, `body`); `down`: they lie on the ground */
  someone(k: number, variant: number, body: THREE.Mesh | null, down: boolean, tall: number): Shape {
    const s = this.shape;
    s.long = down ? 0.45 : 0.3 * tall; s.wide = down ? 0.45 : 0.34 * tall; s.tall = down ? 0.3 : 1.7 * tall; s.patch = true;
    s.geom = null; s.mat = null;
    if (this.mode < 2) return s;
    if (body) { s.geom = body.geometry; s.mat = this.heroMat; return s; }
    const levels = this.kit.ppl?.lods[variant];
    if (!levels) return s;
    const l = this.level(levels), g = levels[l];
    if (g) { s.geom = this.own(PEOPLE + k, variant, g, TEX_W + 48 + k * 6); s.mat = this.person(l); }
    return s;
  }

  /** a head load's lying loose: the triangles it is drawn with, at that level of its person's */
  load(body: THREE.Mesh, level: number): Shape {
    const s = this.shape;
    s.long = s.wide = 0.16; s.tall = 0.3; s.patch = true;
    s.geom = this.mode > 1 ? body.geometry : null;
    s.mat = this.mode > 1 ? this.person(level) : null;
    return s;
  }

  /** the player is under a roof: no shape along the sun's rays (src/game/game.ts) */
  roof = false;
  /** a frame begins: none is there until it is put; `night`, 0 to 1, as the street's shadows go by it */
  begin(): void {
    if (this.warming && this.warming()) this.warming = null;
    this.on.fill(0);
    this.shapes = this.mode > 1 && !this.roof && this.kit.shade!.night.value < 0.99 && castSun.value > 0.01;
  }

  /** The shadow of the thing at place `i` (a vehicle's slot, PEOPLE + a person's place, LOADS + a load's), drawn at `m`.
   *  `k`, `pk`: its record in the snapshots `c` and `p` (-1: not in `p`), blended by `f` as the thing is */
  put(i: number, s: Shape, m: THREE.Matrix4, p: Float32Array, pk: number, c: Float32Array, k: number, f: number): void {
    const a = SHADE_OFF + k * SHADE_REC;
    // (how much of a shadow: all of it but for a craft's by the water; under 0 the patch alone, on a deck)
    const much = Math.abs(c[a + 8]);
    if (much < 0.02) return;
    let b = pk < 0 ? a : SHADE_OFF + pk * SHADE_REC, q = p;
    if (pk < 0 || p[b + 8] === 0 || (p[b + 8] < 0) !== (c[a + 8] < 0)) { b = a; q = c; }
    const r = this.rec, t = (SHADE_AT + i * 3) * 4, y = m.elements[13];
    const at = (j: number) => q[b + j] + (c[a + j] - q[b + j]) * f;
    r[t] = at(0) - y; r[t + 1] = at(1) - y; r[t + 2] = at(2) - y; r[t + 3] = at(3);
    // (the sun's way is the newest: it turns by nothing in a step)
    r[t + 4] = c[a + 4]; r[t + 5] = c[a + 5]; r[t + 6] = this.roof ? -at(6) : at(6); r[t + 7] = at(7);
    r[t + 8] = s.long; r[t + 9] = s.wide; r[t + 10] = s.tall;
    // under the shape, the patch is the light a body keeps off the ground it is on, gone as it leaves it; alone, it is
    // the shadow, softer the higher the thing is
    const gap = Math.max(0, m.elements[5] * s.tall * 0.5 - s.tall * 0.5 - r[t]);
    const e = Math.min(1, Math.max(0, (gap - 0.1) / 1.1));
    const dark = s.patch || c[a + 8] < 0 ? much * (this.mode > 1 ? 1 - e * e * (3 - 2 * e) : 1 / (1 + 0.35 * gap)) : 0;
    // (under a roof it is all the shadow there is, from lamps all over the ceiling)
    r[t + 11] = (this.roof && (this.mode > 1 || this.kit.shade!.night.value > 0.5) ? Math.min(1.95, dark * 1.95) : dark) + 2 * Math.round(much * 64);
    // (on a bed the sea may stand over, before Low's and Medium's sheet, src/render/water/plainSea.ts: it lay on the foam over a swimmer)
    const order = at(0) < SHORE ? 10.5 : 19;
    let what = 0;
    if (this.shapes && s.geom && s.mat && c[a + 8] > 0) {
      let x = this.cast[i];
      if (!x) x = this.cast[i] = this.mesh(`cast${i}`, s.geom, s.mat, order);
      else { if (x.geometry !== s.geom) x.geometry = s.geom; if (x.material !== s.mat) x.material = s.mat; }
      x.matrix.copy(m);
      x.matrixWorldNeedsUpdate = true;
      x.renderOrder = order;
      what |= 1;
    }
    if (dark > 0.02) {
      let x = this.patch[i];
      if (!x) {
        const g = this.kit.shade!.quad();
        g.setAttribute('aStart', new THREE.InstancedBufferAttribute(new Float32Array([i < PEOPLE ? TEX_W + i * 3 : TEX_W + 48 + (i - PEOPLE) * 6]), 1, false, 1e9));
        g.instanceCount = 1;
        x = this.patch[i] = this.mesh(`patch${i}`, g, this.patchMat[i < PEOPLE ? 0 : 1], order + 0.1);
      }
      x.matrix.copy(m);
      x.matrixWorldNeedsUpdate = true;
      x.renderOrder = order + 0.1;
      what |= 2;
    }
    this.on[i] = what;
  }

  /** the frame's things are all put: the rest are not drawn */
  end(): void {
    for (let i = 0; i < SHADE_CAP; i++) {
      const a = this.cast[i], b = this.patch[i], w = this.on[i];
      if (a) a.visible = (w & 1) !== 0;
      if (b) b.visible = (w & 2) !== 0;
    }
  }

  /** the shadows drawn this frame, shapes and patches (the look checks' count) */
  get drawn(): number { let n = 0; for (const w of this.on) n += (w & 1) + (w >> 1); return n; }
}

export { LOADS_AT as SHADE_LOADS_AT, PEOPLE as SHADE_PEOPLE_AT };
