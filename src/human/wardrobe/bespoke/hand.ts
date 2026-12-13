// A copy's hand edits (Kobina, 29 Nov 2026: "make me tools to edit the part myself ... all the customisation tools to
// clean up your mess ups"). The part editor (src/editor/human/partedit) saves what was changed by hand in a garment's
// copy, piece by piece, to tools/human/bespoke/copies/hand/<file>.json: each level's pieces, buttons and buckle as the
// hand left them, and the names taken away. A copy is read with them laid over it (the packer's copyOf, the editor's
// open), so the export can be made again (tools/human/bespoke/copy/export_copy.py) and what was done by hand is kept:
// a piece the hand changed is the hand's from then on.
import { pieceKind, type Copy, type CopyButton, type CopyLevel, type CopyPiece, type CopyStitch } from './copy';
import type { Recipe, RecipePart } from './recipe';

type RGB = [number, number, number];
/** a look the hand chose (the part editor's Fabric tab, Kobina, 3 Dec 2026: "cloth fabric+texture editing"): a fabric of
 *  the library (a recipe's `fabric`: `<source>:<id>`; '' plain), drawn in its own colours (`pattern` 'fabric') with
 *  them changed or not, finer or coarser, a tint, and its fabric turned (degrees) and moved (m) on the piece */
export interface HandLook { fabric?: string; pattern?: string; fabricScale?: number; fabricColours?: RGB[]; tint?: RGB; rotate?: number; offset?: [number, number] }
/** the garment's look (its cloth and the pieces in the garment's own), a kind of piece's (a zip's tape, a belt's
 *  webbing, a flag: the recipe's copy looks by kind), and a piece's own (by its name) */
export interface HandLooks { garment?: HandLook; kinds?: Record<string, HandLook>; pieces?: Record<string, HandLook> }

/** what the hand changed in one level (each by its name: a piece or a button the hand left alone is not here) */
export interface HandLevel {
  main?: CopyLevel['main'];
  parts?: Record<string, CopyPiece>;
  buttons?: Record<string, CopyButton>;
  /** the buckle as moved (null: taken away) */
  buckle?: CopyLevel['buckle'] | null;
}
/** the part editor's layers (Kobina, 30 Nov 2026: groups of pieces, and a piece sat on another, kept to its surface:
 *  accra-above-1-files' src/editor/model/layers.ts). Each piece by its saved name: the cloth 'cloth', the buckle
 *  'buckle', a button 'button <its name>', any other piece its own name; a group by its key ('group:1'). Only the editor
 *  reads them: what sitting did to a piece is in its points */
export interface HandLayers {
  /** the list from the top */
  order?: string[];
  groups?: { key: string; name: string; members: string[]; sit?: string; shut?: boolean }[];
  /** each piece that sits: the piece or group it sits on */
  sit?: Record<string, string>;
  /** the pieces locked (not taken by a click in the picture) */
  locked?: string[];
}
export interface Hand {
  version: 1;
  /** the copy's file (police-shirt-gd.men) */
  file: string;
  saved: string;
  levels: HandLevel[];
  /** pieces and buttons taken away, by name */
  removed: string[];
  /** where the hand's own pieces came from (a piece made in the editor: its first's name), for the Paths tab */
  from?: Record<string, string>;
  layers?: HandLayers;
  /** the looks chosen by hand (withHandLooks lays them over the recipe) */
  looks?: HandLooks;
  /** the stitching sewn by hand */
  stitches?: CopyStitch[];
  /** each piece's outline stitched as chosen: its rows' code (0 none), by its name ('cloth' the garment's own edges) */
  outline?: Record<string, number>;
  /** written by tools/human/bespoke/partedit/carry-styles.mjs: the copy whose hand edits were carried here, and when
   *  (it will not carry over this hand again without --again) */
  carried?: { from: string; at: string };
}

/** `copy` with `hand` laid over it */
export function withHand(copy: Copy, hand: Hand | null | undefined): Copy {
  if (!hand || hand.version !== 1) return copy;
  const gone = new Set(hand.removed);
  const levels = copy.levels.map((L, li): CopyLevel => {
    const H = hand.levels[li] ?? {};
    const hp = H.parts ?? {}, hb = H.buttons ?? {};
    const parts = L.parts.filter((p) => !gone.has(p.name)).map((p) => hp[p.name] ?? p);
    for (const [name, p] of Object.entries(hp)) if (!L.parts.some((q) => q.name === name) && !gone.has(name)) parts.push(p);
    const buttons = L.buttons.filter((b) => !gone.has(b.name)).map((b) => hb[b.name] ?? b);
    for (const [name, b] of Object.entries(hb)) if (!L.buttons.some((q) => q.name === name) && !gone.has(name)) buttons.push(b);
    const out: CopyLevel = { main: H.main ?? L.main, parts, buttons };
    const buckle = H.buckle === null ? undefined : H.buckle ?? L.buckle;
    if (buckle) out.buckle = buckle;
    return out;
  });
  return { ...copy, levels, ...(hand.stitches?.length ? { sewn: hand.stitches } : {}), ...(hand.outline && Object.keys(hand.outline).length ? { outline: hand.outline } : {}) };
}

/** a look as a recipe's part's fields (what is set of it) */
const fieldsOf = (l: HandLook): Partial<RecipePart> => {
  const out: Partial<RecipePart> = {};
  if (l.fabric !== undefined) out.fabric = l.fabric || undefined;
  if (l.pattern !== undefined) out.pattern = l.pattern || undefined;
  if (l.fabricScale !== undefined) out.fabricScale = l.fabricScale;
  if (l.fabricColours) out.fabricColours = l.fabricColours;
  if (l.tint) out.tint = l.tint;
  if (l.rotate) out.rotate = l.rotate;
  if (l.offset && (l.offset[0] || l.offset[1])) out.offset = l.offset;
  return out;
};
/** recipe `r` with the hand's looks laid over it: the garment's fabric, colours and tint; each kind's look in the copy's
 *  looks; each piece's its own (copy.ts copyLevel: kind `piece:<its name>`, its own material where it has a fabric or a
 *  tint, its UVs turned and moved) */
export function withHandLooks(r: Recipe, hand: Hand | null | undefined): Recipe {
  const L = hand?.looks;
  if (!L) return r;
  const out: Recipe = { ...r };
  const g = L.garment;
  if (g) {
    if (g.fabric !== undefined) out.fabric = g.fabric || undefined;
    if (g.pattern !== undefined) out.pattern = g.pattern || undefined;
    if (g.fabricScale !== undefined) out.fabricScale = g.fabricScale;
    if (g.fabricColours) out.fabricColours = g.fabricColours;
    if (g.tint) out.tints = { ...(r.tints ?? { main: g.tint }), main: g.tint };
  }
  if (r.copy) {
    const kinds = L.kinds ?? {}, looks: RecipePart[] = (r.copy.looks ?? []).map((p) => (kinds[p.kind] ? { ...p, ...fieldsOf(kinds[p.kind]) } : p));
    for (const [kind, l] of Object.entries(kinds)) if (!looks.some((p) => p.kind === kind)) looks.push({ kind, ...fieldsOf(l) });
    for (const [name, l] of Object.entries(L.pieces ?? {})) looks.push({ kind: pieceKind(name), ...fieldsOf(l) });
    if (g && (g.rotate || g.offset)) looks.push({ kind: pieceKind('cloth'), ...(g.rotate ? { rotate: g.rotate } : {}), ...(g.offset ? { offset: g.offset } : {}) });
    out.copy = { ...r.copy, looks };
  }
  return out;
}
