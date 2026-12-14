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
//   L0     400 px +    editor: strands, body hair, the full mesh     live      each frame  yes    corrected  yes     yes     L0
//   L1     200 px +    close: Clay's cards, the face's strands       skinned   each frame  yes    corrected  yes     yes     L0
//   L2     110 px +    near: the street's cards, the face painted    skinned   30 a s      yes    full       yes     yes     L1
//   L3      60 px +    middle: the scalp map, folds off              skinned   20 a s      held   full       yes     yes     L1
//           35 px +      its lower part                                        12 a s             street             no      L2
//   L4      18 px +    far: colour a vertex, its own normals         skinned    8 a s      held   street     no      no      L2
//            8 px +      its lower part                                         5 a s
//   L5     under 8     not drawn, not posed (its rig a frame in 4, as one out of view)
//
// Who skins (13 Dec 2026): the GPU from L2 down (gpuSkin.ts: the full rig's palette at L2 and L3, the street's in L3's
// lower part and L4; Quality.humanGpuSkinNear, humanGpuSkin), the body's worker sending only the pose's bones; the
// workers skin L0 and L1, live cloth and held poses, and a level's first pose after a switch.
//
// Textures: the skin's, the wrinkles', the eyes' are one set for every person (skin.ts shared) and their mips shrink
// them with the distance; the materials step down with the body's level (the wrinkle maps and the details with the
// near level's face, the far level's colour a vertex in place of the skin's maps).
// Who picks: the page, once a frame, over the people it has (Ladder.pick); a Human takes its level (Human.setLevel)
// and switches as the Adam window switches its Levels: the body's level, the hair at it, the clothes fitted again
// at it, shown together once posed. Where the street's crowds go (the instanced levels) this pick moves to the crowd's
// worker in Rust; a page's few dozen people are a sort of a few dozen numbers.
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
  /** the shoes' level drawn (wardrobe/shoes/placed.ts: as lightened close up, the middle one, the far one) */
  shoe: number;
  /** the level's lower part, if it has one */
  low?: LowerPart;
}

export const LADDER: readonly Rung[] = [
  { body: 'editor', cloth: 'live', poseHz: 0, face: true, skin: 'corrected', shadow: true, jewels: true, drawn: true, px: 400, shoe: 0 },
  { body: 'close', cloth: 'skinned', poseHz: 0, face: true, skin: 'corrected', shadow: true, jewels: true, drawn: true, px: 200, shoe: 0 },
  { body: 'near', cloth: 'skinned', poseHz: 30, face: true, skin: 'full', shadow: true, jewels: true, drawn: true, px: 110, shoe: 1 },
  { body: 'middle', cloth: 'skinned', poseHz: 20, face: false, skin: 'full', shadow: true, jewels: true, drawn: true, px: 35, shoe: 1,
    low: { under: 60, poseHz: 12, skin: 'street', jewels: false, shoe: 2 } },
  { body: 'far', cloth: 'skinned', poseHz: 8, face: false, skin: 'street', shadow: false, jewels: false, drawn: true, px: 8, shoe: 2,
    low: { under: 18, poseHz: 5, skin: 'street', jewels: false, shoe: 2 } },
  { body: 'far', cloth: 'skinned', poseHz: 0, face: false, skin: 'street', shadow: false, jewels: false, drawn: false, px: 0, shoe: 2 },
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
/** a person holding a capped level keeps it against one this much taller on the screen (the same room as the lines') */
const KEEP = UP;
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
  private since = new Float64Array(0);
  private t = 0;

  constructor(caps: readonly number[]) { this.caps = caps; }

  /** `people`'s levels for `camera` drawing `heightPx` pixels tall, `dt` s on */
  pick(people: readonly OnLadder[], camera: THREE.PerspectiveCamera, heightPx: number, dt: number): void {
    this.t += dt;
    const n = people.length;
    if (this.px.length < n) {
      const since = new Float64Array(Math.max(16, 2 * n));
      since.set(this.since);
      this.since = since;
      this.px = new Float64Array(since.length);
    }
    // (a person h m tall, d m off: h / (2 d tan(fov / 2)) of the screen's height)
    const k = heightPx / (2 * Math.tan((camera.fov * Math.PI) / 360) * (camera.zoom ? 1 / camera.zoom : 1));
    const c = camera.matrixWorld.elements, cx = c[12], cy = c[13], cz = c[14];
    this.order.length = 0;
    for (let i = 0; i < n; i++) {
      const p = people[i], m = p.object.matrixWorld.elements;
      _p.x = m[12] - cx; _p.y = m[13] + 0.5 * p.statureM - cy; _p.z = m[14] - cz;
      const d = Math.max(0.05, Math.hypot(_p.x, _p.y, _p.z));
      this.px[i] = (p.statureM * k) / d;
      p.screenPx = this.px[i];
      // (one made at a fixed level is not the ladder's)
      if (p.inView && p.ladderLevel >= 0) this.order.push(i);
    }
    // (the tallest on the screen first; one holding a capped level keeps its place against one not much taller)
    const px = this.px, keepAt = (i: number) => px[i] * (people[i].ladderLevel < HIDDEN_LEVEL && people[i].ladderLevel <= levelForPx(px[i], people[i].ladderLevel) ? KEEP : 1);
    const last = LADDER_RANK.shadowLast;
    this.order.sort((a, b) => (last ? +!!people[a].byShadow - +!!people[b].byShadow : 0) || keepAt(b) - keepAt(a));
    this.counts.fill(0);
    let switches = 0;
    for (const i of this.order) {
      const p = people[i], now = p.ladderLevel;
      let want = levelForPx(px[i], now);
      // (held after a change, unless going coarser past the line's room: a level kept too long costs, one left too
      // soon flickers)
      if (want < now && this.t - this.since[i] < HOLD_S) want = now;
      let l = want;
      while (l < HIDDEN_LEVEL && this.counts[l] >= (this.caps[l] ?? Infinity)) l++;
      // (a switch of the body's level past this frame's: kept at its level, unless that one is full)
      if (l !== now && LADDER[l].drawn && LADDER[now].drawn && LADDER[l].body !== LADDER[now].body) {
        if (switches >= BODY_SWITCHES_A_FRAME && this.counts[now] < (this.caps[now] ?? Infinity)) l = now;
        else switches++;
      }
      this.counts[l]++;
      // (within the level, its lower part by the height: a change of rate, skinning, jewellery and shoes, no switch.
      // Its line has the room the levels' have, from below for one in it or coming from a coarser level, and the same
      // hold after a change; one taken a level down by the caps is in its lower part)
      const lowNow = !!p.ladderLow;
      let low = l > want ? !!LADDER[l].low : lowFor(px[i], l, l < now || (l === now && lowNow));
      if (l === now && lowNow && !low && this.t - this.since[i] < HOLD_S) low = true;
      if (l !== now || low !== lowNow) { this.since[i] = this.t; p.setLevel(l, low); }
    }
  }
}
