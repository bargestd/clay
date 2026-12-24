// The street's hairstyles (Kobina, 19 Nov 2026: "bring it in as our new hair system, by default, wire the hairstyles
// into the NPCs"): his hair project's styles (src/hair/vendor, ~/WebstormProjects/web-3D-hair-PoC copied as it is) in
// the simulation's sixteen slots, a man's eight then a woman's (wasm/accra-sim ped.rs dress: how common each is, which
// lie flat enough for a cap or a head load, the schools' cuts), and the four colours the simulation picks from.
//
// A slot is one of his styles with his settings and grooming on it (what his editor makes: a style's settings, its
// brush and razor edits, the head's hairline), saved by the editor's hair library in the world edits (settings.hair)
// and baked onto the street people's heads by tools/hair/bake.ts, which writes public/data/v1/npc/hair.bin. The game
// draws a slot's cards for everyone who wears it (src/hair/street.ts).
//
// Shared by the bake (bun), the game and the editor: no three.js here, nothing that needs a page.
import type { StyleSettings } from './vendor/hair/settings';
import type { GroomOp } from './vendor/hair/groom';
import type { HairColor } from './vendor/hair/style';
import { DEFAULT_SCALP, HAIRLINE_PRESETS, cloneScalpConfig, type HairlineKnot, type ScalpConfig } from './vendor/head/scalp';

export const HAIR_SLOTS = 16;

/** what the simulation's slot was before his styles came (ped.rs: kept for the caps, loads and schools that rely on it) */
export const SLOT_ROLES = ['shaved', 'low', 'fade', 'waves', 'short', 'high top', 'locs', 'afro', 'puff', 'bun', 'short', 'braids', 'cornrows', 'flat', 'afro', 'laid'] as const;

export interface HairSlot {
  /** his style's id (src/hair/vendor/hair/styles) */
  style: string;
  /** how common it is among the people of its sex: a weight against the other seven */
  weight: number;
  /** his settings on it (fade, texture, length and volume, sections, part, razor lines) */
  settings: StyleSettings;
  /** his brush and razor edits on it, in order */
  edits: GroomOp[];
  /** the head's hairline, sideburns and ears for it (his editor's Head tab); none: his defaults */
  scalp?: ScalpConfig;
}

/** As built: Accra's own first, in the slots whose roles they keep. The men's (Kobina, 6 Dec 2026: "for the males limit
 *  it to the buzz cut & waves (+/- fade) as well as the dreads and braids"): the buzz cut plain and over a low skin fade,
 *  the waves over their low taper and with no fade (the four that lie flat under a cap or a load: ped.rs FLAT_M), short
 *  locs and freeform locs, a braided top and two braids, both over fades. The women's: puffs, braids, cornrows, laid
 *  hair (any women's style may be put in their slots). Weights against the sex's other seven, in tenths. The head tie's
 *  slot (13: cloth, not hair) is a ponytail sleeked flat, as a head load wants. `settings`: his settings on the style as
 *  it comes (a fade put on or taken off) */
export const SLOT_DEFAULTS: readonly { style: string; weight: number; settings?: StyleSettings }[] = [
  { style: 'buzz-cut', weight: 2.0 }, { style: 'buzz-cut', weight: 2.6, settings: { fade: { height: 0.024, blend: 0.026, drop: 0.45, burst: 0, bottom: 0, top: 0.009, connect: 0.03, curve: 1.25 } } },
  { style: 'waves-360', weight: 2.4 }, { style: 'waves-360', weight: 1.4, settings: { fade: null } },
  { style: 'short-locs-fade', weight: 0.8 }, { style: 'braided-fade', weight: 0.6 }, { style: 'freeform-locs', weight: 0.4 }, { style: 'two-braids-fade', weight: 0.4 },
  { style: 'afro-puff', weight: 1.4 }, { style: 'high-bun-bangs', weight: 1.2 }, { style: 'twa', weight: 1.2 }, { style: 'box-braids', weight: 2.2 },
  { style: 'feed-in-cornrows', weight: 1.2 }, { style: 'short-ponytail', weight: 1.2 }, { style: 'curly-afro', weight: 0.6 }, { style: 'silk-press', weight: 1.0 },
];

/** whose head a slot's style is worn on: a man's eight, then a woman's */
export const slotSex = (k: number): 'm' | 'f' => (k < 8 ? 'm' : 'f');

/** Each street head's own scalp, where a slot has none of its own (his editor's Head tab makes one). His hairline and
 *  ear clearance are drawn for his reference head; the street heads are fitted to its cranium (tools/hair/heads), not
 *  its face. Measured 19 Nov 2026 in his head space against his head.bin (the midline's profile, the ears' outer rims):
 *  the man's face is shorter, his nose 16 mm and his ears 17 mm higher and 3.5 mm further back, so his hair came down
 *  to the brows and over the ears; his hairline and ears are raised as much (a fade's line is measured from the ears,
 *  so it rises with them). The woman's face is where his is, her ears 4.5 mm higher and 4 mm forward.
 *  6 Dec 2026: the street's men are Adam's (their heads fitted onto the Sketchfab man's, src/hair/scalp.ts), and with
 *  the hairline 16 mm up a plain buzz cut's front sat 7 cm over the brows and read as receding (half of it, 8 mm, still
 *  did in the game): the man's hairline is his reference head's as drawn, as the woman's is, about 19 mm of an Adam
 *  head lower.
 *  6 Dec 2026, Kobina: "men's hairline should use the lined up hairline": the man's is his barbered "Lineup (square)"
 *  (HAIRLINE_PRESETS.lineup: the front straight across, squared at the temples, a 2 mm edge), the woman's his natural one */
const HEAD_FIT = { m: { line: 0, earY: 0.017, earZ: -0.0035 }, f: { line: 0, earY: 0.0045, earZ: 0.004 } };
export function headScalp(sex: 'm' | 'f'): ScalpConfig {
  const d = HEAD_FIT[sex], c = cloneScalpConfig(sex === 'm' ? { ...DEFAULT_SCALP, hairline: HAIRLINE_PRESETS.lineup.shape } : DEFAULT_SCALP);
  c.hairline.knots = c.hairline.knots.map((p) => { const q = p.slice() as HairlineKnot; q[1] += d.line; return q; });
  c.ears = { ...c.ears, y: c.ears.y + d.earY, z: c.ears.z + d.earZ };
  return c;
}

export const slotKey = (k: number): string => `s${k}`;
export const colourKey = (k: number): string => `c${k}`;

/** a slot as the world edits keep it (their settings hold numbers, strings and lists of numbers: a slot is its JSON) */
export function slotString(s: HairSlot): string { return JSON.stringify(s); }

/** the slots from the world edits' settings.hair (a slot by slotKey: the JSON of { style, weight, settings, edits,
 *  scalp }), the rest as built */
export function slotsFrom(saved: Record<string, unknown> | undefined): HairSlot[] {
  return SLOT_DEFAULTS.map((d, k) => {
    let raw = saved?.[slotKey(k)];
    if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch { raw = undefined; } }
    const s = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<HairSlot>;
    return {
      style: typeof s.style === 'string' ? s.style : d.style,
      weight: Number.isFinite(Number(s.weight)) && s.weight !== undefined ? Number(s.weight) : d.weight,
      settings: s.settings && typeof s.settings === 'object' ? s.settings : structuredClone(d.settings ?? {}),
      edits: Array.isArray(s.edits) ? s.edits : [],
      ...(s.scalp && typeof s.scalp === 'object' ? { scalp: s.scalp } : {}),
    };
  });
}

/** The four colours the simulation picks between (ped.rs dress: black, a softer black, brown, grey), in his pigment
 *  model (src/hair/vendor/hair/color.ts): eumelanin, the share of pheomelanin, the share of grey strands */
export const COLOUR_NAMES = ['Black', 'Soft black', 'Brown', 'Grey'];
export const COLOUR_DEFAULTS: readonly HairColor[] = [
  { melanin: 1, redness: 0.02, grey: 0 }, { melanin: 0.9, redness: 0.06, grey: 0 }, { melanin: 0.72, redness: 0.14, grey: 0 }, { melanin: 0.72, redness: 0.05, grey: 0.55 },
];
/** the colours from the world edits' settings.hair (a colour by colourKey: [melanin, redness, grey]), the rest as built */
export function coloursFrom(saved: Record<string, unknown> | undefined): HairColor[] {
  return COLOUR_DEFAULTS.map((d, k) => {
    const c = saved?.[colourKey(k)];
    if (!Array.isArray(c) || c.length < 3) return { ...d };
    const n = (v: unknown, f: number) => (Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : f);
    return { melanin: n(c[0], d.melanin), redness: n(c[1], d.redness), grey: n(c[2], d.grey) };
  });
}
export function colourArray(c: HairColor): number[] { return [c.melanin, c.redness, c.grey].map((x) => +x.toFixed(3)); }

// ---- the pack (tools/hair/bake.ts -> public/data/v1/npc/hair.bin + hair.json)
export const PACK_VERSION = 1;
/** bytes a vertex, in five arrays a slot, one after another (each a multiple of four bytes a vertex, so each is a view
 *  the GPU takes as it is): position (3 x f32, the person's rest pose, metres), the hair's volume normal (3 x i8) and
 *  what the vertex is (i8: 0 a style's card, 1 short hair standing in for strands, 2 a clump of coils on an afro's coat,
 *  3 an afro's body), the strand's direction (4 x i8), the atlas place (2 x u16), root to tip, the card's own number,
 *  occlusion and the place across the card (4 x u8) */
export const HAIR_VERTEX = 28;

export interface PackedSlot {
  slot: number; style: string; name: string;
  vertices: number; indices: number; wide: boolean; triangles: number;
  cards: number; standIns: number; body: number;
  roughness: number; softness: number; color: HairColor;
  /** where its vertices and its indices start in hair.bin */
  vbyte?: number; ibyte?: number;
}
export interface HairPackMeta {
  v: number; lod: number; vertex: number; bytes: number;
  slots: PackedSlot[];
  /** the slots' scalp maps (tools/hair/bake.ts scalpCover): SCALP_SIZE square each, one after another from `byte` */
  scalp: { size: number; byte: number };
  /** the bone each sex's hair rides on, where it turns in the rest pose, and where the scalp maps are looked up from */
  heads: Record<'m' | 'f', { bone: number; joint: number[]; centre: number[] }>;
}

/** texels across a slot's scalp map: an octahedral map of directions from the head's centre (y up), 3 mm a texel
 *  over the crown */
export const SCALP_SIZE = 64;
/** a direction (out, unit) from a place on the octahedral map (u, v in 0..1); the GLSL is src/hair/street.ts OCT_GLSL */
export function octDecode(u: number, v: number, out: number[]): number[] {
  let x = u * 2 - 1, z = v * 2 - 1;
  const y = 1 - Math.abs(x) - Math.abs(z);
  if (y < 0) { const ox = x; x = (1 - Math.abs(z)) * (ox >= 0 ? 1 : -1); z = (1 - Math.abs(ox)) * (z >= 0 ? 1 : -1); }
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
  return out;
}
