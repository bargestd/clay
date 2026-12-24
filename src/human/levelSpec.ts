// What a street level's body may cost, by part (wasm/accra-human/src/cut.rs): the pack's own in tools/human/levels.json,
// cut by tools/human/levels.mjs, and the Adam window's Levels panel's, cut live in the body's worker.
export const CUT_LEVELS = ['close', 'near', 'middle', 'far'] as const;
export type CutLevel = (typeof CUT_LEVELS)[number];
/** cut.rs's order: the body's regions, the face's parts, the face's share of the error */
export const CUT_PARTS = ['head', 'hands', 'feet', 'body', 'eyes', 'teeth', 'tongue', 'lashes', 'face'] as const;
export type CutPart = (typeof CUT_PARTS)[number];
export type LevelBudget = Record<CutPart, number>;
export type LevelSpec = Record<CutLevel, LevelBudget>;

/** cut_levels' numbers */
export const specNumbers = (s: LevelSpec): Float32Array => Float32Array.from(CUT_LEVELS.flatMap((l) => CUT_PARTS.map((p) => Math.max(0, s[l][p] || 0))));

/** what the head's hair may cost, in triangles: at the editor's level, at close, and from near on (hair/lod.ts) */
export const HAIR_LEVELS = ['editor', 'close', 'street'] as const;
export type HairBudget = Record<(typeof HAIR_LEVELS)[number], number>;

/** the most a whole person may cost at L1, the close level: head, body, clothes, hair and shoes (Kobina, 20 Dec 2026) */
export const PERSON_MOST = 60000;

/** tools/human/levels.json: what Save in the Levels panel writes and levels.mjs cuts to */
export interface LevelFile { spec: LevelSpec; hair: HairBudget }
