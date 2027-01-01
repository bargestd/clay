// Where the Blocks window and the Blocks tool get their blocks from (src/editor/ui/BlocksModal.tsx, src/editor/modules/blocks.tsx): what is
// open says so, with its rows and tools (src/editor/game.ts): the city (games/accra/blocks.ts) its 500 m grid, names from the places near by
// and the map painted in the worker; a project (src/editor/blank/blocks.tsx) its floor's blocks, its own ground seen from above, and who
// holds which. The window knows neither. A block is "i,j" in the frame's grid everywhere; how a person says it is `said`.
import type { MenuItem } from '@sculptor/core/contextMenu';
import { game } from './game';
import { host } from './host';

export type Rect4 = [number, number, number, number];
export interface BlockMark { label?: string; locked?: boolean }
/** a picture of the ground, and the ground it is of (x0, y0, x1, y1 in metres, north up) */
export interface GroundPicture { image: CanvasImageSource; rect: Rect4 }

/** blocks that can be added and taken out */
export interface BlockShape {
  /** where one can be added: beside those there are */
  free(): string[];
  add(keys: string[]): void;
  /** taken out, or why not */
  take(keys: string[]): string | null;
}
/** who holds which, where people work together */
export interface BlockClaims {
  on(): boolean;
  /** who holds it (null: it is free), in their colour */
  of(key: string): { name: string; letters: string; colour: string; mine: boolean } | null;
  /** what may be done about it */
  menu(key: string): MenuItem[];
  claim(keys: string[]): void;
  release(keys: string[]): void;
}

export interface BlockSource {
  /** the window's name, and how all of it is said ("the whole city") */
  title: string; whole: string;
  /** the status bar's count */
  count(): string;
  /** the ground the map shows; outside it there is nothing */
  regions(): Rect4[];
  /** there is such a block */
  has(key: string): boolean;
  said(key: string): string;
  /** the place it is in, where it has no name of its own ('' for none) */
  place(key: string): string;
  /** what has been made in it, in a few words ('' for nothing), and the blocks with something */
  edits(key: string): string; edited(): string[];
  words: { edits: string; edited: string; noPlace: string };
  /** its own name and lock, and the blocks with either */
  own(key: string): Readonly<BlockMark>; marked(): string[];
  /** names and locks them, as one step; `within`: as part of the step being made */
  mark(keys: string[], patch: BlockMark, within?: boolean): void;
  /** why nobody here can touch it, besides its own lock: somebody else holds it */
  held?(key: string): string | null;
  /** the whole ground from above; `near`: a part of it, `w` pixels across, as the map comes closer (none: the whole is all there is) */
  ground(): Promise<GroundPicture | null>;
  near?(rect: Rect4, w: number): Promise<GroundPicture | null>;
  /** isolated blocks have rows of their own for what is in them */
  opens: boolean;
  /** only these blocks are shown (null: all) */
  only?(keys: string[] | null): void;
  /** what darkens the ground outside stands so far over it (m), and is only where there are blocks */
  veil?: { lift: number };
  shape?: BlockShape;
  claims?: BlockClaims;
  /** told when what a block is, or who holds it, changed from outside the window */
  watch?(f: () => void): void;
}

/** a page with a grid and nothing said about it */
const PLAIN: BlockSource = {
  title: 'Blocks', whole: 'the whole world', count: () => '', regions: () => [host().frame.detail as Rect4], has: () => true, said: (k) => k, place: () => '', edits: () => '', edited: () => [],
  words: { edits: 'Edits', edited: 'Edited', noPlace: 'no name' }, own: () => ({}), marked: () => [], mark: () => {}, ground: () => Promise.resolve(null), opens: false,
};
export const blockSource = (): BlockSource => game().blocks ?? PLAIN;
