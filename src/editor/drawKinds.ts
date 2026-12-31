// What each kind of thing drawn on the ground tells the draw tools and the nodes of itself (src/editor/draw.ts): said as the kinds' files
// load, so this file loads nothing itself and is there whichever of them comes first.
import type { EntityBase } from '@sculptor/core/types';
import type { Pt } from '../gen/place/geom';

export interface DrawTool {
  id: string;
  /** an area (closed) or a line */
  closed: boolean;
  /** what it is called in the status line ("lake", "river") */
  noun: string;
  /** the outline drawn: what the tool makes of it */
  done(pts: Pt[]): void;
  /** where a clicked point goes (a wall's corner snaps to a wall's within 1.5 m) */
  snap?(x: number, y: number): Pt;
  /** whether the tool draws now (none: always). A tool that places some things and draws others (Water Feature: a
   *  wall is drawn, a fountain placed) draws only while what it makes is drawn; otherwise its clicks are a place tool's */
  on?(): boolean;
}
export const tools = new Map<string, DrawTool>();
export const addDrawTool = (t: DrawTool): void => { tools.set(t.id, t); };

/** what owns outlines: given the selected row, its outline (null: not one of its); with `set`, how a reshaped one is
 *  written (its history step is pushed before), whether it is closed, and what the step is called */
export interface OutlineOwner {
  pts(e: EntityBase): readonly Pt[] | null;
  /** the reshaped line written; with `gaps` (an owner that has `gaps`), where it is broken as well */
  set?(e: EntityBase, q: Pt[], gaps?: number[]): void;
  closed?(e: EntityBase): boolean;
  label?(e: EntityBase): string;
  /** how high over the ground its path and nodes are drawn, picked and dragged (m; none: on the ground): a power line's at
   *  its poles' tops, along its wires (Kobina, 7 Nov 2026: on the ground they were a hairline under the poles' feet) */
  lift?(e: EntityBase): number;
  /** the height of its path at a point (absolute, m): its nodes and line drawn, picked and dragged there, not on the
   *  ground (a bridge's deck: src/editor/modules/bridgePaths.tsx) */
  heightAt?(e: EntityBase): ((x: number, y: number) => number) | null;
  /** a line that may be in parts (Kobina, 6 Nov 2026): where it is broken now (src/gen/clip.ts Gaps) */
  gaps?(e: EntityBase): readonly number[];
  /** a line whose way matters (a kerb: its road on its left): Join never turns a part of it round */
  directed?(e: EntityBase): boolean;
  /** a new row of the editor's own along `q`, broken at `gaps`, in the look of row `e`: a part broken away, or a city
   *  row given a gap (the city's lines are one run each) */
  own?(e: EntityBase, q: Pt[], gaps: number[]): EntityBase;
  /** whether a row is the city's (made by the pipeline): given a gap, a row of the editor's own (`own`) takes its place
   *  and it is deleted as a merge deletes it (its edit `hidden` alone: src/editor/merge.ts) */
  city?(e: EntityBase): boolean;
  /** after corner `corner` (a node where it stood, local metres) was rounded to radius `r` (`turn`: the way the
   *  outline turned there, +1 left, -1 right, as it runs): what goes round with it (a kerb's pavement, a pavement's
   *  kerb). In the same history step */
  rounded?(e: EntityBase, corner: Pt, r: number, turn: number, arc: Pt[]): void;
  /** false: its corners are not rounded from the node menu (a path kind that opted out: src/editor/pathKind.ts) */
  round?: boolean;
}
export const owners: OutlineOwner[] = [];
export const addOutlineOwner = (f: ((e: EntityBase) => readonly Pt[] | null) | OutlineOwner): void => { owners.push(typeof f === 'function' ? { pts: f } : f); };
