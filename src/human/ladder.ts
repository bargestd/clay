// The six levels of an Adam person (Kobina, 7 Dec 2026: "I want 8 LODs which get shown by distance from camera
// even on playground. LODs shouldn't just be about tris but also about texture and so on ... progressively and
// gracefully degrade"; 13 Dec 2026: "If 8 LODs is too much let's reduce it to 6 or 5"). One level a body mesh: of the
// eight, two pairs drew the same mesh and differed only in how often they posed, their skinning and their jewellery,
// which now change within the level, at its lower part's line, at no switch. What each part of a person is drawn as
// and how often it moves at each level, and the pick of each person's level by how tall they stand on the screen: a cap
// a level (the preset's, Quality.humanLadder), the nearest first, and room either side of each line so no one flickers
// between two. The plan and its sources: docs/adam/research/crowds/README.md §3.
//
//   level  on screen   body (its mesh, hair, clothes: hair/lod.ts)   clothes   poses       face   skin       shadow  jewels  shoes
//   L0     400 px +    editor: Clay's cards, strands, body hair       skinned*  each frame  yes    corrected  yes     yes     L0
//   L1     200 px +    close: Clay's cards, the face's strands       skinned   each frame  yes    corrected  yes     yes     L1
//   L2     110 px +    near: the street's cards, the face painted    skinned   30 a s      yes    full       yes     yes     L2
//   L3      60 px +    middle: the scalp map, folds off              skinned   20 a s      held   full       yes     yes     L2
//           35 px +      its lower part                                        12 a s             street             no      L3
//   L4      18 px +    far: colour a vertex, its own normals         skinned    8 a s      held   street     no      no      L3
//            8 px +      its lower part                                         5 a s
//   L5     under 8     not drawn, not posed (its rig a frame in 4, as one out of view)
//   (* live cloth where a person is spawned with `cloth: 'live'`; nobody is by default, 20 Dec 2026)
//
// Who skins (13 Dec 2026): the GPU from L2 down (gpuSkin.ts: the full rig's palette at L2 and L3, the street's in L3's
// lower part and L4; Quality.humanGpuSkinNear, humanGpuSkin), the body's worker sending only the pose's bones; the
// workers skin L0 and L1, live cloth and held poses, and a level's first pose after a switch.
//
// Textures: the skin's, the wrinkles', the eyes' are one set for every person (skin.ts shared) and their mips shrink
// them with the distance; the materials step down with the body's level (the wrinkle maps and the details with the
// near level's face, the far level's colour a vertex in place of the skin's maps).
// Who picks: the page, once a frame, over the people it has (Ladder.pick: accra-ladder's Rust, wasm/accra-ladder, its
// TypeScript here bit for bit, ?ladder=ts); a Human takes its level (Human.setLevel) and switches as the Adam window
// switches its Levels: the body's level, the hair at it, the clothes fitted again at it, shown together once posed.
// Where the street's crowds go (the instanced levels) this pick moves to the crowd's worker.
import type * as THREE from 'three';
import type { BodyLevel } from './hair/lod';
import type { Skin } from './protocol';

/** what changes within a level under its lower part's line (the rest is the level's) */
export interface LowerPart {
  /** the line: under this height on the screen (drawn pixels) a person is in the lower part */
  under: number;
  poseHz: number;
  skin: Skin;
  jewels: boolean;
  shoe: number;
}

export interface Rung {
  /** the body's level (hair/lod.ts): its mesh, its hair (HAIR_AT), its clothes at the garments' own of it */
  body: BodyLevel;
  /** the clothes as live cloth (where the cap and the person allow) or skinned */
  cloth: 'live' | 'skinned';
  /** poses a second (0: every frame); the rig steps with them, the walker's travel carried between */
  poseHz: number;
  /** the face's weights made each frame (expressions, the mouth's clip, idle life), or held as they were */
  face: boolean;
  /** the skinning the workers pose with (protocol.ts SKINS) */
  skin: Skin;
  /** casts into the shadow map */
  shadow: boolean;
  /** the jewellery drawn */
  jewels: boolean;
  /** drawn at all */
  drawn: boolean;
  /** the least height on the screen (drawn pixels) a person has at this level */
  px: number;
  /** the shoes' level drawn (wardrobe/shoes/placed.ts: as lightened close up, close, near and middle, far) */
  shoe: number;
  /** the level's lower part, if it has one */
  low?: LowerPart;
}

export const LADDER: readonly Rung[] = [
  { body: 'editor', cloth: 'live', poseHz: 0, face: true, skin: 'corrected', shadow: true, jewels: true, drawn: true, px: 400, shoe: 0 },
  { body: 'close', cloth: 'skinned', poseHz: 0, face: true, skin: 'corrected', shadow: true, jewels: true, drawn: true, px: 200, shoe: 1 },
  { body: 'near', cloth: 'skinned', poseHz: 30, face: true, skin: 'full', shadow: true, jewels: true, drawn: true, px: 110, shoe: 2 },
  { body: 'middle', cloth: 'skinned', poseHz: 20, face: false, skin: 'full', shadow: true, jewels: true, drawn: true, px: 35, shoe: 2,
    low: { under: 60, poseHz: 12, skin: 'street', jewels: false, shoe: 3 } },
  { body: 'far', cloth: 'skinned', poseHz: 8, face: false, skin: 'street', shadow: false, jewels: false, drawn: true, px: 8, shoe: 3,
    low: { under: 18, poseHz: 5, skin: 'street', jewels: false, shoe: 3 } },
  { body: 'far', cloth: 'skinned', poseHz: 0, face: false, skin: 'street', shadow: false, jewels: false, drawn: false, px: 0, shoe: 3 },
];
/** each level as its lower part draws it (the level itself where it has none): made once, read a frame */
/** the levels whose small parts cast shadows: the base layer (on the skin, a few mm off it: its shadow falls inside the
 *  body's) and the jewellery (a stud, a bracelet: under a texel of the shadow map at these heights). From `below` on,
 *  their meshes cast none, a draw each saved in the shadow pass (13 Dec 2026, Adam at scale: about 40 at 60 people on
 *  High). `below` HIDDEN_LEVEL: all as before (the playground's ?smallshadows=5, for the A/B) */
export const SMALL_SHADOWS = { below: 2 };
export const LADDER_LOW: readonly Rung[] = LADDER.map((r) => (r.low ? { ...r, poseHz: r.low.poseHz, skin: r.low.skin, jewels: r.low.jewels, shoe: r.low.shoe } : r));

/** the face's largest move, mm a metre of stature, by the body's level drawn and what the face does: idle life (the
 *  blink at 1 and the breath; a saccade's 1.8 degrees moves the eye 0.7 mm) and a mouth that moves (each viseme and
 *  each preset at 1), against Neutral, over the vertices the level draws, the largest of seed 7's eight people
 *  (tools/human/scale/facemoves.mjs, 14 Dec 2026; .cache/human-scale/facemoves.json). A face is ticked (its weights made
 *  and drawn) while that move is FACE.px or more on the screen, held as it was below: under half a pixel it cannot be
 *  seen. By the height on the screen, not by level: a crowd's caps take people down a level whatever their height (60
 *  on High walking round the camera: the middle level's lower part held people 154 to 1,392 px tall, 249 at the
 *  median, where a held face missed 1.5 px blinks and 3 px visemes). The lines, at 0.5 px: idle 33 / 45 / 82 / 93 px,
 *  a moving mouth 33 / 33 / 38 / 50 px at the close, near, middle and far levels */
export const FACE_MOVE: Readonly<Record<BodyLevel, { idle: number; mouth: number }>> = {
  editor: { idle: 15.36, mouth: 15.36 },
  close: { idle: 15.36, mouth: 15.36 },
  near: { idle: 11.03, mouth: 15.31 },
  middle: { idle: 6.12, mouth: 13.11 },
  far: { idle: 5.38, mouth: 9.97 },
};
/** the least move on the screen (px) a face is ticked for (street-life's ?facepx=; 0: by the level's own `face`, the
 *  ladder before 14 Dec 2026). Half a pixel since 14 Dec 2026: it ticks the middle level's tall faces the levels held
 *  (60 people on High: 18.1 faces a frame against 12.3; the main thread +0.06 ms by the alternated blocks' pairs, in
 *  the noise; the heads drawn as with every face made, where the levels' rule left their eyes stale) */
export const FACE = { px: 0.5 };
/** whether a face `px` tall on the screen at body level `body` is ticked: its largest move (`mouth` moving, or idle life
 *  alone) at least FACE.px, with the levels' room either side of the line (`on`: ticked now) */
export function faceShows(px: number, body: BodyLevel, mouth: boolean, on: boolean): boolean {
  const m = FACE_MOVE[body], perM = (mouth ? m.mouth : m.idle) / 1000;
  return px * perM >= FACE.px * (on ? DOWN : UP);
}
export const LEVEL_COUNT = LADDER.length;
/** the last level: not drawn, uncapped */
export const HIDDEN_LEVEL = LADDER.length - 1;

/** a step to a finer level takes this much more height than its line, a step to a coarser this much less: no one
 *  stands on a line flickering across it */
const UP = 1.12, DOWN = 0.9;
/** after a change a person keeps its level this long (s), but for a step out of view or to the last level */
const HOLD_S = 0.4;
/** a person holding a capped level keeps it against one this much taller on the screen (the same room as the lines'):
 *  the pick before 14 Dec 2026, CAP.takeS 0 */
const KEEP = UP;
/** a person holding a level its own height still asks for (in view and on the screen since the last pick, its height
 *  at its level's line or over) keeps it against the caps. One asking for that same level takes it only once it has been
 *  `keep` times taller on the screen for `takeS` seconds on end; one asking for a finer level (kept from it by that
 *  level's own holders) takes it at once if it is `below` times taller, so no one tall sits two levels under its height
 *  for a holder's sake. A seat whose holder has left the view, or whose height no longer asks for it, is taken at once,
 *  as before; one back in view holds no seat by the level it left with. (Kobina, 14 Dec 2026: "one character keeps going
 *  from LOD 0 to LOD 1 even they're standing still and the camera hasn't moved": High's one L0 went to whoever was 1.12
 *  times taller on the screen, the frame it was, and came back once they had walked by, each time her live cloth for the
 *  skinned dress and back.) Twice as tall for 4 s: the walkers crossing between the camera and a woman standing 4.5 m
 *  off were twice her height for up to 3.7 s, and 1.5 to 2 s still took her L0 from her two to six times a minute; the
 *  one-level bound kept the people over 800 px tall two levels under theirs to 2 to 7 s a minute in 40 to 60 people
 *  (0.5 before; 75 to 120 without it). Recorded crowds replayed: docs/worklog/adam-scale-session.md, 14 Dec 2026.
 *  takeS 0: the pick before (street-life's ?captake=0, the A/B) */
export const CAP = { keep: 2, takeS: 4, below: 2 };
/** the pick in TypeScript (street-life's ?ladder=ts, the A/B), not accra-ladder's twin of it (wasm/accra-ladder, bit for
 *  bit) */
export const LADDER_TS = { on: false };
/** switches of the body's level (a refit of the clothes, the body's level geometry and maybe a grow of the hair on the
 *  page) started a frame, the tallest on the screen first: the rest wait their turn at the level they have, so a crowd
 *  coming into view does not land in one frame. A change within one body level is free and always taken */
const BODY_SWITCHES_A_FRAME = 1;
/** the people whose bodies are on the screen given the levels first, the tallest first, and then those seen by their
 *  shadow alone, the tallest first (14 Dec 2026: ranked with the rest by their distance, the people just behind and
 *  beside the camera, whose shadows fall into view, took the few finer levels (High's 1, 6 and 16) from people on the
 *  screen; Kobina saw a man at L3 filling the view). The caps of the levels that cast (L3: 52 to 220) still hold them
 *  all, so their shadows stay. Off (street-life's ?shadowrank=0, the A/B): all by their height, as before */
export const LADDER_RANK = { shadowLast: true };

/** one person as the ladder sees it */
export interface OnLadder {
  /** the person's middle in the world, and its stature (m) */
  readonly object: THREE.Object3D;
  readonly statureM: number;
  /** its level now (0 … 5), whether it is in its level's lower part, and whether it is in view (crowd culling:
   *  Human.see) */
  readonly ladderLevel: number;
  readonly ladderLow?: boolean;
  readonly inView: boolean;
  /** in view by its shadow alone (Human.see): its body off the screen */
  readonly byShadow?: boolean;
  setLevel(level: number, low?: boolean): void;
  /** its height on the screen (drawn px), set by each pick: what its face is ticked by (faceShows) */
  screenPx?: number;
}

const _p = { x: 0, y: 0, z: 0 };

/** the distances the lines keep each level to, taken this many times over: every level's and every lower part's line
 *  (px) divided by it, so a person keeps each level out to `scale` times as far. 1: the ladder's own (street-life's ?linescale=, Kobina's "the distances for switching seem
 *  too short", 14 Dec 2026: what longer lines cost, measured before any is chosen) */
export const LINES = { scale: 1 };

/** whether a person `px` tall is in level `level`'s lower part, from where it is (`low`: in it now, or coming from a
 *  coarser level): the same room either side of the line as the levels' */
export function lowFor(px: number, level: number, low: boolean): boolean {
  const part = LADDER[level]?.low;
  return !!part && px < (part.under / LINES.scale) * (low ? UP : DOWN);
}

/** the level its height asks for alone, from the level it is at (the room either side of each line) */
export function levelForPx(px: number, now: number): number {
  for (let l = 0; l < HIDDEN_LEVEL; l++) {
    const line = (LADDER[l].px / LINES.scale) * (l < now ? UP : l >= now ? DOWN : 1);
    if (px >= line) return l;
  }
  return HIDDEN_LEVEL;
}

/** the pick, once a frame: each person's height on the screen, then the nearest first into the finest level its height
 *  and the caps allow (a level full, the next one down). Out of view: no level changes (a finer one would be made for
 *  nothing; it is picked again when it comes back, and shown once posed at it). Allocates once, for the most people
 *  seen */
export class Ladder {
  /** the most people at each level but the last (Quality.humanLadder), and the count at each this frame */
  caps: readonly number[];
  readonly counts = new Array<number>(LEVEL_COUNT).fill(0);
  private order: number[] = [];
  private px = new Float64Array(0);
  /** what the order is sorted by: the height, with the holder's room (KEEP) in the pick before (CAP.takeS 0) */
  private key = new Float64Array(0);
  /** on the screen by its shadow alone, ranked last (LADDER_RANK) */
  private shade = new Uint8Array(0);
  /** when its level last changed (s, the ladder's clock) */
  private since = new Float64Array(0);
  /** how long it has been kept out of a finer level by a holder it is CAP.keep times taller than (s) */
  private press = new Float64Array(0);
  /** placed by the last pick (in view): the level it has is a seat it holds */
  private seated = new Uint8Array(0);
  /** holding a seat its height asks for, this pick (CAP) */
  private own = new Uint8Array(0);
  /** a level's holders of a seat their height asks for, not yet placed this pick, and the least height among them */
  private readonly held = new Array<number>(LEVEL_COUNT).fill(0);
  private readonly heldPx = new Float64Array(LEVEL_COUNT);
  private last = true;
  private t = 0;
  /** the tallest on the screen first (those seen by their shadow alone after the rest) */
  private readonly byKey = (a: number, b: number): number => (this.last ? this.shade[a] - this.shade[b] : 0) || this.key[b] - this.key[a];
  /** accra-ladder's twin of the pick, its state taken from this one's the first pick it makes */
  private rs: LadderPickRs | null = null;
  private views: { cap: number; io: Float64Array; changes: Int32Array; counts: Int32Array } | null = null;

  constructor(caps: readonly number[]) {
    this.caps = caps;
    void loadLadderRs();
  }

  /** `people`'s levels for `camera` drawing `heightPx` pixels tall, `dt` s on */
  pick(people: readonly OnLadder[], camera: THREE.PerspectiveCamera, heightPx: number, dt: number): void {
    // (a person h m tall, d m off: h / (2 d tan(fov / 2)) of the screen's height)
    const k = heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360) * (camera.zoom ? 1 / camera.zoom : 1));
    const c = camera.matrixWorld.elements;
    if (!LADDER_TS.on && ladderWasm) this.pickRs(ladderWasm, people, k, c[12], c[13], c[14], dt);
    else this.pickTs(people, k, c[12], c[13], c[14], dt);
  }

  private grow(n: number): void {
    if (this.px.length >= n) return;
    const m = Math.max(16, 2 * n);
    const since = new Float64Array(m), press = new Float64Array(m), seated = new Uint8Array(m);
    since.set(this.since);
    press.set(this.press);
    seated.set(this.seated);
    this.since = since;
    this.press = press;
    this.seated = seated;
    this.px = new Float64Array(m);
    this.key = new Float64Array(m);
    this.shade = new Uint8Array(m);
    this.own = new Uint8Array(m);
  }

  private pickTs(people: readonly OnLadder[], k: number, cx: number, cy: number, cz: number, dt: number): void {
    this.t += dt;
    const n = people.length;
    this.grow(n);
    const sticky = CAP.takeS > 0, last = (this.last = LADDER_RANK.shadowLast);
    const { px, key, own, seated, held, heldPx } = this;
    this.order.length = 0;
    held.fill(0);
    heldPx.fill(Infinity);
    for (let i = 0; i < n; i++) {
      const p = people[i], m = p.object.matrixWorld.elements;
      _p.x = m[12] - cx; _p.y = m[13] + 0.5 * p.statureM - cy; _p.z = m[14] - cz;
      const d = Math.max(0.05, Math.sqrt(_p.x * _p.x + _p.y * _p.y + _p.z * _p.z));
      px[i] = (p.statureM * k) / d;
      p.screenPx = px[i];
      const now = p.ladderLevel, shade = +!!p.byShadow;
      this.shade[i] = shade;
      // (one holding a capped level keeps its place: by a seat its height asks for, CAP; before, by its height taken
      // KEEP times over, against one not much taller)
      own[i] = 0;
      if (sticky) {
        if (seated[i] && p.inView && !(last && shade) && now >= 0 && now < HIDDEN_LEVEL && levelForPx(px[i], now) <= now) {
          own[i] = 1;
          held[now]++;
          if (px[i] < heldPx[now]) heldPx[now] = px[i];
        }
        key[i] = px[i];
      } else key[i] = px[i] * (now < HIDDEN_LEVEL && now <= levelForPx(px[i], now) ? KEEP : 1);
      seated[i] = 0;
      // (one made at a fixed level is not the ladder's)
      if (p.inView && now >= 0) this.order.push(i);
    }
    this.order.sort(this.byKey);
    this.counts.fill(0);
    let switches = 0;
    for (const i of this.order) {
      const p = people[i], now = p.ladderLevel;
      let want = levelForPx(px[i], now);
      // (held after a change, unless going coarser past the line's room: a level kept too long costs, one left too
      // soon flickers)
      if (want < now && this.t - this.since[i] < HOLD_S) want = now;
      if (own[i]) held[now]--;
      // (the finest level from the one it asks for with a seat for it: its own, or one no holder still to come needs;
      // or, past CAP.takeS of being CAP.keep times taller than the least of those holders, one of theirs; or, a level
      // past the one it asks for, the least holder's at once if it is CAP.below times taller: no one tall sits two
      // levels under its height for a holder's sake)
      const may = this.press[i] + dt >= CAP.takeS;
      let l = want, pressAt = -1;
      for (; l < HIDDEN_LEVEL; l++) {
        const free = (this.caps[l] ?? Infinity) - this.counts[l];
        if (free <= 0) continue;
        if (free > held[l] || (own[i] && l === now)) break;
        if (px[i] > CAP.keep * heldPx[l]) {
          if (pressAt < 0) pressAt = l;
          if (may) break;
        }
        if (l > want && px[i] > CAP.below * heldPx[l]) break;
      }
      // (a switch of the body's level past this frame's: kept at its level, unless it has no seat there)
      if (l !== now && LADDER[l].drawn && LADDER[now].drawn && LADDER[l].body !== LADDER[now].body) {
        const free = (this.caps[now] ?? Infinity) - this.counts[now];
        if (switches >= BODY_SWITCHES_A_FRAME && free > 0 && (free > held[now] || own[i])) l = now;
        else switches++;
      }
      this.press[i] = pressAt >= 0 && l !== pressAt ? this.press[i] + dt : 0;
      this.counts[l]++;
      seated[i] = 1;
      // (within the level, its lower part by the height: a change of rate, skinning, jewellery and shoes, no switch.
      // Its line has the room the levels' have, from below for one in it or coming from a coarser level, and the same
      // hold after a change; one taken a level down by the caps is in its lower part)
      const lowNow = !!p.ladderLow;
      let low = l > want ? !!LADDER[l].low : lowFor(px[i], l, l < now || (l === now && lowNow));
      if (l === now && lowNow && !low && this.t - this.since[i] < HOLD_S) low = true;
      if (l !== now || low !== lowNow) { this.since[i] = this.t; p.setLevel(l, low); }
    }
  }

  /** the pick by accra-ladder (wasm/accra-ladder): the people's places and states written into its memory, one call, then the
   *  changes it lists taken in its order (the TypeScript's: setLevel in the pick's order) */
  private pickRs(C: LadderWasm, people: readonly OnLadder[], k: number, cx: number, cy: number, cz: number, dt: number): void {
    const n = people.length;
    let rs = this.rs;
    if (!rs) {
      // (the state so far, the TypeScript's)
      this.grow(n);
      rs = this.rs = new C.LadderPick(LADDER_LINES, LADDER_LOWS, LADDER_BODIES);
      rs.reserve(this.since.length);
      rs.set_clock(this.t);
      for (let i = 0; i < this.since.length; i++) rs.set_person(i, this.since[i], this.press[i], this.seated[i]);
    }
    rs.reserve(n);
    // (views of its memory, made again when it grew or its buffers moved: none made a frame)
    const buf = C.memory.buffer, cap = rs.capacity();
    let v = this.views;
    if (!v || v.io.buffer !== buf || v.io.byteOffset !== rs.io_ptr() || v.cap !== cap) {
      v = this.views = { cap, io: new Float64Array(buf, rs.io_ptr(), cap * IO), changes: new Int32Array(buf, rs.changes_ptr(), 2 * cap), counts: new Int32Array(buf, rs.counts_ptr(), LEVEL_COUNT) };
    }
    const io = v.io;
    for (let i = 0; i < n; i++) {
      const p = people[i], m = p.object.matrixWorld.elements, o = i * IO;
      io[o] = m[12]; io[o + 1] = m[13]; io[o + 2] = m[14]; io[o + 3] = p.statureM;
      io[o + 4] = p.ladderLevel;
      io[o + 5] = (p.inView ? 1 : 0) | (p.byShadow ? 2 : 0) | (p.ladderLow ? 4 : 0);
    }
    const caps = this.caps;
    const changes = rs.pick(n, k, cx, cy, cz, dt, LINES.scale, LADDER_RANK.shadowLast, CAP.keep, CAP.takeS, CAP.below, BODY_SWITCHES_A_FRAME,
      caps[0] ?? Infinity, caps[1] ?? Infinity, caps[2] ?? Infinity, caps[3] ?? Infinity, caps[4] ?? Infinity);
    for (let i = 0; i < n; i++) people[i].screenPx = io[i * IO + 6];
    const ch = v.changes, counts = v.counts;
    for (let j = 0; j < changes; j++) {
      const i = ch[2 * j], w = ch[2 * j + 1];
      people[i].setLevel(w >> 1, (w & 1) === 1);
    }
    for (let l = 0; l < LEVEL_COUNT; l++) this.counts[l] = counts[l];
  }
}

/** a person's numbers in accra-ladder's io block: x, y, z (its matrix's place), stature, level, flags (in view 1, by its
 *  shadow 2, in its lower part 4); then the pick's height on the screen */
const IO = 7;
/** the ladder's lines, lower parts' lines (0: none) and body levels (-1: not drawn), for accra-ladder */
const LADDER_LINES = new Float64Array(LADDER.map((r) => r.px));
const LADDER_LOWS = new Float64Array(LADDER.map((r) => r.low?.under ?? 0));
const BODY_INDEX: Record<BodyLevel, number> = { editor: 0, close: 1, near: 2, middle: 3, far: 4 };
const LADDER_BODIES = new Int32Array(LADDER.map((r) => (r.drawn ? BODY_INDEX[r.body] : -1)));

/** what this reads of accra-ladder (src/wasm/ladder/accra_ladder.js) */
interface LadderPickRs {
  reserve(n: number): void;
  capacity(): number;
  set_clock(t: number): void;
  set_person(i: number, since: number, press: number, seated: number): void;
  io_ptr(): number;
  changes_ptr(): number;
  counts_ptr(): number;
  pick(n: number, k: number, cx: number, cy: number, cz: number, dt: number, scale: number, shadowLast: boolean, keep: number, takeS: number, below: number,
    switches: number, c0: number, c1: number, c2: number, c3: number, c4: number): number;
}
interface LadderWasm {
  LadderPick: new (lines: Float64Array, lows: Float64Array, bodies: Int32Array) => LadderPickRs;
  memory: WebAssembly.Memory;
}
let ladderWasm: LadderWasm | null = null;
let ladderLoading: Promise<void> | null = null;
/** accra-ladder on the page, made once (a crate of its own: wasm-bindgen's glue keeps one instance a module, and the
 *  far crowd's, accra-crowd, is made by farBatch.ts) */
function loadLadderRs(): Promise<void> {
  return (ladderLoading ??= (async () => {
    try {
      const C = await import('../wasm/ladder/accra_ladder.js');
      const out = await C.default();
      ladderWasm = { LadderPick: C.LadderPick as unknown as LadderWasm['LadderPick'], memory: out.memory };
    } catch (e) {
      console.warn(`accra-ladder: the ladder picked by the TypeScript (${e instanceof Error ? e.message : String(e)})`);
    }
  })());
}
/** accra-ladder loaded (or failed to: the TypeScript picks), for the tools that replay the pick */
export const ladderRsReady = (): Promise<void> => loadLadderRs();
