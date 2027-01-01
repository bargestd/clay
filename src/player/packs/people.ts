// The People pack (src/data/packs.ts): Adam's people (src/human), made by its own kit from its own files, standing where they are put and walking the
// paths drawn for them. Nothing of a person is made here (CLAUDE.md "Adam is the single source of truth for people"): this writes who each one is (an
// archetype of Adam's, varied by their number, in Adam's own clothes; or a character made in Adam's window), says where they are, and picks each one's
// level by the preset. Where the walkers go is Rust (wasm/accra-crowd/src/paths.rs).
//
// Nothing is fetched until somebody is placed or a path has people on it. Only the nearest are made (Quality.ownPeople: how many, and how far), a few at
// a time; the rest only walk on, unseen, for next to nothing.
import * as THREE from 'three';
import type { Quality } from '../../core/quality';
import { charactersIn, peopleSeen, personKind, POSES, walksOpen, type PlacedPerson } from '../../data/people';
import type { WorldRead } from '../../data/worldEdits';
import type { Variant } from '../../human/archetypes';
import { DNA_DEFAULT, type HumanDNA } from '../../human/dna.gen';
import { Ladder, LINES, levelForPx, HIDDEN_LEVEL, SMALL_SHADOWS } from '../../human/ladder';
import { hairKeep } from '../../human/hair/runtime';
import { peopleFrom } from '../../human/roots';
import { SHADOW_TWINS } from '../../human/shadowTwin';
import { crowdView, HumanKit, type CrowdView, type Human } from '../../human/spawn';
import type { LibraryGarment } from '../../human/wardrobe/look/library';
import { MAP_LEVELS } from '../../human/wardrobe/mapLevels';
import type { Post } from '../../render/lighting/post';
import initCrowd, { PathWalk } from '../../wasm/crowd/accra_crowd';

interface In { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; q: Quality; ground(x: number, y: number): number; data(): WorldRead;
  /** the picture's own passes, where a pack makes it in passes */ post: Post | null; sun(): THREE.Light; hemi: THREE.HemisphereLight }

/** hair by Adam's styles, as its street playground picks them */
const MEN_HAIR = ['curly-top-fade', 'buzz-cut', 'crew-cut', 'high-top-fade', 'waves-360', 'twists-fade', 'afro-taper', 'short-locs-fade', 'braided-fade', 'twa'];
const WOMEN_HAIR = ['afro-puff', 'box-braids', 'twist-out', 'silk-press', 'bantu-knots', 'feed-in-cornrows', 'long-locs', 'tapered-natural', 'curly-afro', 'loc-bob', 'long-twists', 'two-puffs'];
const WALKS = [['walkF', 'walk', 'walkStroll'], ['walk', 'walkBrisk', 'walkStroll']] as const;
/** the colours clothes come in (Adam's own tints, 0..1 as its Wardrobe keeps them) */
const TOPS = ['#f1efe8', '#2b3a55', '#a8322d', '#d9a441', '#3f6b4f', '#7a93ad', '#5a3b5f', '#c96f4a', '#1f2023', '#9db7a0'], LEGS = ['#22283a', '#3a3631', '#8b7a5e', '#5c6166', '#1d1e21', '#c0b397'], GOWNS = ['#b23a48', '#e0b04c', '#2f5d8a', '#49785a', '#7d4a86', '#d98157', '#efe6d6'];
const tintOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)) as [number, number, number];
const OUT = 4;
const ROOT = new URL(`${import.meta.env.BASE_URL}people/own/`, location.href).href;
const random = (n: number) => (): number => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** who number `seed` of a kind is */
function dnaOf(kind: string, seed: number, variants: readonly Variant[], library: readonly LibraryGarment[]): HumanDNA {
  const { man, older } = personKind(kind), rnd = random(seed * 7919 + (man ? 17 : 3));
  const between = (a: number, b: number): number => a + (b - a) * rnd(), pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length) % a.length];
  const of = variants.filter((v) => v.sex === (man ? 'm' : 'f') && v.band === (older ? 'older' : 'adult'));
  let r = rnd() * of.reduce((s, v) => s + v.weight, 0), v = of[0];
  for (const x of of) { r -= x.weight; if (r <= 0) { v = x; break; } }
  const d: HumanDNA = { ...structuredClone(DNA_DEFAULT), ...structuredClone(v.dna) };
  d.name = `${kind} ${seed}`;
  d.body.age = Math.round(older ? between(58, 76) : between(20, 44));
  d.body.sex = man ? between(0.9, 1) : between(0, 0.1);
  for (const k of ['height', 'weight', 'muscle', 'bodyFat'] as const) d.body[k] = Math.min(0.85, Math.max(0.15, d.body[k] + between(-0.15, 0.15)));
  const w = d.face.presetBlend.map(() => rnd() ** 2), sum = w.reduce((s, x) => s + x, 0) || 1;
  d.face.presetBlend = d.face.presetBlend.map((p, i) => ({ ...p, weight: +(w[i] / sum).toFixed(3) }));
  d.skin = { ...d.skin, melanin: between(0.45, 0.92), hemoglobin: between(0.4, 0.6) };
  d.hair = { ...d.hair, slot: '', style: pick(man ? MEN_HAIR : WOMEN_HAIR) };
  const mine = (...cats: string[]): LibraryGarment[] => library.filter((g) => !g.placed && g.ageBands.includes('adult') && cats.includes(g.category) && (man ? /\/(men|unisex)-/ : /\/(women|unisex)-/).test(g.id));
  const wear = (l: LibraryGarment[], colours?: readonly string[]): HumanDNA['wardrobe'] => {
    if (!l.length) return [];
    const g = pick(l), t = g.tintSlots[0];
    // (denim and checks are their fabric's own colour)
    return [{ id: g.id, slot: g.layer, ...(colours && t && !/jeans|denim|dress-sun/.test(g.id) && { tint: { [t.name]: tintOf(pick(colours)) } }) }];
  };
  const dress = !man && rnd() < 0.35 ? wear(mine('dress'), GOWNS)! : [], shoes = library.filter((g) => !!g.placed && g.ageBands.includes('adult') && (!man || g.placed.cut !== 'women'));
  d.wardrobe = [...(dress.length ? dress : [...wear(mine('top.shortSleeve', 'top.longSleeve', 'top.sleeveless'), TOPS)!, ...wear(mine('bottom.trousers', man ? 'bottom.shorts' : 'bottom.skirt'), LEGS)!]), ...wear(shoes)!];
  return d;
}

/** somebody there is: a walker (`slot` its number in the kernel) or one placed */
interface Person { key: string; dna(): HumanDNA | string; man: boolean; clips: readonly string[]; place: PlacedPerson | null; seed: number }
interface Made { who: Person; h: Human; i: number; clip: string; pace: number; z: number }

export function peoplePack({ renderer, scene, camera, q, ground, data, post, sun, hemi }: In) {
  const [MOST, RANGE] = q.ownPeople;
  // (under a group of their own: what the lighting flags by name on the scene itself would take away the shadow Adam gives each level)
  const group = new THREE.Group(); group.name = 'people';
  let kit: HumanKit | null = null, walk: PathWalk | null = null, memory: WebAssembly.Memory | null = null, begun: Promise<void> | null = null, note = '';
  let variants: Variant[] = [], all: Person[] = [], walkers = 0, pickT = 0, lightN = 0, making = 0, turn = 0;
  const made = new Map<string, Made>(), busy = new Set<string>(), failed = new Set<string>(), shown: Human[] = [];
  const ladder = new Ladder(q.humanLadder);
  let view: CrowdView | null = null, out = new Float32Array(0), travel = new Float32Array(0);
  const any = (): boolean => MOST > 0 && (peopleSeen(data()).length > 0 || walksOpen(data()).length > 0);

  // (the sun as Adam reads it, a light with a target: the lighting's own shines from its place toward the middle and has none. src/rail/flagmen.ts has the same)
  const proxy = new THREE.DirectionalLight();
  const sunNow = (): THREE.DirectionalLight => {
    const s = sun();
    if ((s as THREE.DirectionalLight).isDirectionalLight) return s as THREE.DirectionalLight;
    s.updateMatrixWorld();
    proxy.position.setFromMatrixPosition(s.matrixWorld);
    if (proxy.position.lengthSq() < 1e-12) proxy.position.set(0, 1, 0);
    proxy.position.normalize(); proxy.color.copy(s.color); proxy.intensity = s.intensity;
    proxy.castShadow = s.castShadow; // core: read by Adam's culling, never drawn
    return proxy;
  };
  const views = (): void => {
    if (!walk || !memory || (out.buffer === memory.buffer && out.length === walkers * OUT)) return;
    out = new Float32Array(memory.buffer, walk.out_ptr(), walkers * OUT); travel = new Float32Array(memory.buffer, walk.travel_ptr(), walkers);
  };
  const drop = (m: Made): void => { m.h.dispose(); made.delete(m.who.key); };
  const put = (m: Made): void => {
    const o = m.h.object, p = m.who.place;
    if (p) { o.position.set(p.x, ground(p.x, p.y) + (p.up ?? 0), -p.y); o.rotation.y = Math.PI - ((p.rot ?? 0) * Math.PI) / 180; return; }
    const k = m.i * OUT, x = out[k], y = out[k + 1];
    o.position.set(x, ground(x, y), -y); o.rotation.y = out[k + 2];
  };
  const still = (p: PlacedPerson, man: boolean): readonly string[] => { const c = (POSES.find((x) => x.id === p.pose) ?? POSES[0]).clips; return [c[man ? 1 : 0]]; };

  /** who there is, from the world: those drawn stay as they are where they are still who they were */
  const lay = (people = peopleSeen(data())): void => {
    if (!walk || !kit) return;
    const k = kit, chars = charactersIn(data());
    all = []; walk.clear(); walkers = 0;
    for (const w of walksOpen(data())) {
      const was = walkers; walkers = walk.path(Float64Array.from(w.pts.flat()), !!w.closed, w.width, w.people, w.seed);
      for (let n = was; n < walkers; n++) {
        const seed = w.seed * 101 + n - was, r = random(seed), man = r() < 0.5, kind = `${r() < 0.15 ? 'older-' : ''}${man ? 'man' : 'woman'}`;
        all.push({ key: `${w.id}#${n - was}#${w.seed}`, dna: () => dnaOf(kind, seed, variants, k.library), man, clips: [WALKS[man ? 1 : 0][Math.floor(r() * 3)], man ? 'idle' : 'idle2'], place: null, seed });
      }
    }
    for (const p of people) {
      const own = p.character !== undefined ? chars[p.character] : undefined, man = own ? (JSON.parse(own) as HumanDNA).body.sex > 0.5 : personKind(p.kind).man;
      all.push({ key: `${p.id}#${own ?? `${p.kind}#${p.seed}`}`, dna: () => own ?? dnaOf(p.kind, p.seed, variants, k.library), man, clips: still(p, man), place: p, seed: p.seed });
    }
    walk.stand(Float64Array.from(people.flatMap((p) => [p.x, p.y])));
    views();
    const at = new Map(all.map((p, i) => [p.key, i]));
    for (const m of [...made.values()]) {
      const i = at.get(m.who.key);
      if (i === undefined) { drop(m); continue; }
      m.i = i; m.who = all[i]; walk.set_made(i, true);
      if (i < walkers) walk.set_v(i, paceOf(m)); else if (m.clip !== m.who.clips[0]) m.h.play(m.clip = m.who.clips[0], { blendIn: 0.4 });
    }
    failed.clear(); pickT = 0;
  };
  /** its clip's own pace on its body (m/s) */
  const paceOf = (m: Made): number => { const c = kit!.clips.clips.find((x) => x.name === m.who.clips[0]); return c ? (c.stride / c.len) * kit!.clips.fps * (m.h.statureM / 1.75) : 1.2; };

  async function make(i: number): Promise<void> {
    const who = all[i], t = turn; making++; busy.add(who.key);
    try {
      const k = i < walkers ? [out[i * OUT], out[i * OUT + 1]] : [who.place!.x, who.place!.y];
      const px = (1.7 * renderer.domElement.height) / (2 * Math.tan((camera.fov * Math.PI) / 360) * Math.max(0.3, Math.hypot(k[0] - camera.position.x, camera.position.y - 0.85, k[1] + camera.position.z)));
      let l = levelForPx(px, HIDDEN_LEVEL);
      while (l < HIDDEN_LEVEL && ladder.counts[l] >= (ladder.caps[l] ?? Infinity)) l++;
      ladder.counts[l]++;
      const h = await kit!.spawn(who.dna(), { ladder: l, id: who.key, gpuSkin: q.humanGpuSkin, gpuSkinNear: q.humanGpuSkinNear, sharedFar: q.humanSharedFar });
      const at = all.findIndex((p) => p.key === who.key);
      if (at < 0 || t !== turn) { h.dispose(); return; }
      const m: Made = { who: all[at], h, i: at, clip: all[at].clips[0], pace: 1, z: 0 };
      h.setFace({ idle: true });
      h.play(m.clip, { blendIn: 0 });
      h.light([sunNow()], hemi);
      made.set(who.key, m); walk!.set_made(at, true);
      if (at < walkers) walk!.set_v(at, paceOf(m));
      views(); put(m); m.z = h.root[2];
      group.add(h.object);
    } catch (e) { failed.add(who.key); console.error('people:', e); } finally { making--; busy.delete(who.key); }
  }

  const begin = async (): Promise<void> => {
    peopleFrom(ROOT);
    MAP_LEVELS.on = q.humanMapLevels; hairKeep(q.humanHairKeep, false); SMALL_SHADOWS.below = q.humanSmallShadows; SHADOW_TWINS.on = q.humanShadowTwins; LINES.scale = q.humanLineScale;
    const there = await fetch(`${ROOT}human/archetypes.json`);
    if (!there.ok || !/json/.test(there.headers.get('content-type') ?? '')) { note = 'The people\'s files are not in this copy of Clay, so nobody is drawn.'; console.warn(note); return; }
    variants = ((await there.json()) as { variants: Variant[] }).variants;
    const [k, x] = await Promise.all([HumanKit.load({ packUrl: `${ROOT}human/`, garmentsUrl: `${ROOT}garments/`, peopleUrl: ROOT, pool: q.humanPool, rigPool: q.humanRigPool }), initCrowd()]);
    k.drawnBy(renderer, scene, camera, post?.composer.inputBuffer ?? null);
    memory = x.memory; walk = new PathWalk(); kit = k;
    scene.add(group);
    lay();
  };
  const look = (people?: readonly PlacedPerson[]): void => {
    if (!begun) { if (any()) begun = begin().catch((e: unknown) => { note = 'The people could not be loaded.'; console.error('people', e); }); return; }
    lay(people ? [...people] : undefined);
  };
  look();
  const stats = () => ({ there: all.length, walkers, made: made.size, making, failed: failed.size, seen: [...made.values()].filter((m) => m.h.inView).length,
      people: [...made.values()].map((m) => ({ key: m.who.key, x: m.h.object.position.x, y: -m.h.object.position.z, level: m.h.ladderLevel, clip: m.clip, pace: m.pace })) });
  group.userData.stats = stats;

  return {
    get loaded(): Promise<void> { return begun ?? Promise.resolve(); },
    /** why nobody is drawn, where that is so */
    get note(): string { return note; },
    /** people or paths changed; `list`: the placed ones as one is held while it is dragged, not written yet */
    changed(list?: readonly PlacedPerson[]): void { look(list); },
    /** how many there are, how many are made, each made one's place and level */
    stats,
    frame(dt: number): void {
      if (!kit || !walk || !all.length) return;
      views();
      if ((pickT -= dt) <= 0) {
        pickT = 0.4;
        const near = walk.nearest(camera.position.x, -camera.position.z, MOST, RANGE), keep = new Set<string>();
        for (const i of near) keep.add(all[i].key);
        for (const m of [...made.values()]) if (!keep.has(m.who.key)) { walk.set_made(m.i, false); if (m.i < walkers) travel[m.i] = -1; drop(m); }
        for (const i of near) { if (making >= kit.makeAtOnce) break; const key = all[i].key; if (!made.has(key) && !busy.has(key) && !failed.has(key)) void make(i); }
      }
      if (made.size) {
        const light = sunNow();
        view = crowdView(camera, light, view ?? undefined);
        shown.length = 0;
        for (const m of made.values()) { m.h.see(view); shown.push(m.h); }
        ladder.pick(shown, camera, renderer.domElement.height, dt || 1 / 60);
        const relight = ++lightN % 30 === 0;
        for (const m of made.values()) {
          m.h.update(dt);
          if (relight) m.h.light([light], hemi);
          if (m.i < walkers) { const z = m.h.root[2], d = z - m.z; m.z = z; travel[m.i] = d >= 0 && d < 1 && m.pace > 0 ? d : 0; }
        }
      }
      // (one who stands has no travel to go by: the kernel's own pace sets it off again)
      if (walkers && dt > 0) for (const m of made.values()) if (m.i < walkers && m.pace === 0) travel[m.i] = -1;
      if (walkers) walk.step(dt);
      for (const m of made.values()) {
        if (m.i >= walkers) continue;
        const pace = out[m.i * OUT + 3];
        if (pace === 0 && m.pace > 0) { m.h.play(m.clip = m.who.clips[1], { blendIn: 0.35 }); m.z = m.h.root[2]; }
        else if (pace > 0 && m.pace === 0) { m.h.play(m.clip = m.who.clips[0], { blendIn: 0.3, speed: pace }); m.z = m.h.root[2]; }
        else if (pace > 0 && Math.abs(pace - m.pace) > 0.01) m.h.rig?.anim.setSpeed(pace);
        m.pace = pace; put(m);
      }
    },
    /** round each picture of the scene: what each shows by the camera, then put back */
    beforeRender(): void { for (const m of made.values()) m.h.beforeRender(camera); },
    afterRender(): void { for (const m of made.values()) m.h.afterRender(); },
    /** those placed stand where they were put, also while they are moved */
    put(): void { for (const m of made.values()) if (m.who.place) put(m); },
  };
}
export type PeoplePack = ReturnType<typeof peoplePack>;
