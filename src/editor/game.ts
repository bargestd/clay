// What the editor is open on, as the page that opens it says (src/main.ts: the city, games/accra/editor.ts; project.html: a project,
// src/editor/blank/game.ts). The editor asks this and never names a game: which rows there are, which tools make sense, what to call it.

import type { ComponentType } from 'react';
import type { BlockSource } from './blockSource';
import type { BrowsePage } from './frame/browse';

export interface EditorGame {
  /** its tab in the top bar, and how a sentence says it ("Pick something in the city") */
  name: string;
  place: string;
  /** it is laid out as the city is: 500 m blocks with buildings in them, streets with people and vehicles, places to fly to */
  city: boolean;
  /** it can be played: Play, the game's camera and sound, and the graphs, tables and panels behind it. (Those are the city's own files as
   *  yet: a project without them must not open them, or it would write the city's) */
  plays: boolean;
  /** its things and blocks can have scripts, and Play runs them where it stands (src/editor/scripts) */
  scripts?: boolean;
  /** its blocks, for the Blocks window and tool; none: it has neither */
  blocks?: BlockSource;
  /** the tools it has (their ids; one of several kinds by its base), or null: every one there is */
  tools: ReadonlySet<string> | null;
  /** its rows, tools and panes put in (src/editor/accra.ts registerAccra), once */
  register(): void;
  /** windows of its own, over the view (src/editor/boot.tsx draws them), and what opens them from the + menu */
  Windows?: ComponentType;
  opens?: readonly { id: string; label: string; icon: string; /** its key's action (src/editor/frame/keys.ts) */ at?: string; run(): void }[];
  /** Adam's window (the People tool), where it has people */
  adam?(): void;
  /** the Assets window's pages of its own, beside the library */
  pages?: readonly BrowsePage[];
  /** the ids a delete really takes out (the rest it sees to itself) */
  remove?(ids: string[]): string[];
}
/** nothing said: a page with one of the editor's windows and no world (Adam's own: apps/sandbox/human.ts) */
let own: EditorGame = { name: 'Clay', place: 'the world', city: false, plays: false, tools: null, register() { /* no rows */ } };
export const setGame = (g: EditorGame): void => { own = g; };
export const game = (): EditorGame => own;
