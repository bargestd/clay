// One definition for every path in the editor (Kobina, 5 Dec 2026: "since a number of entities use this path
// (open/closed), nodes style to make them editable. why not assess all of them, list out all their features and create a
// single definition like a parent 'class' with all those features from which descendant inherit the feature. a
// descendant then can opt in or opt out ... and customise behaviours if need be. I'm tired of telling you to add support
// for things I expect we already have").
//
// Before, every module that has a line or an outline (kerbs, walls, drains, markings, hedges, power lines, bridges,
// surfaces, grass, planted areas, water, fishing beaches, sea life, settlements, water features, car parks, named areas)
// wired the editor's path tools up by hand: its nodes (src/editor/draw.ts addOutlineOwner), its merge
// (src/editor/merge.ts addMergeKind), its draw tool (addDrawTool), its press and double-click, its gizmo, its Properties'
// Path section. What one forgot it did not have: markings had no merge, hedges no parts, most outlines no merge at all.
// Now a module says what its rows are (how to read and write their nodes, how to make a new one of its own) and gets
// every feature below; it turns one off only by saying why (`off`), and customises one through its spec. The table of
// what each kind has, and why not where it has not: docs/editor-paths.md, or `__pathKinds()` in the console.
import type { MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { lockedNow, shown, type AccraModule, type Gizmo, type PressDrag } from './accra';
import { addNodeOnRun, drawToolFor, handleAt, handleDouble, handlePress, pathLength, type Pt } from './draw';
import { addDrawTool, addOutlineOwner } from './drawKinds';
import { accraMergePlanners, type MergePlan } from '@sculptor/state/mergeEntities';
import { addMergeKind, type MergeKind } from './merge';
import { nearestRun, reversed } from './paths';
import { pickPoint } from './pick';
import { button, note, row, section, type Items } from './ui/panel/items';

/** what every path may do, in the words the table and Properties use */
export const PATH_FEATURES = {
  nodes: 'Drag nodes (Ctrl/⌘ picks more or boxes them, Shift a run), Delete, double-click adds or removes, the node menu',
  bodyAdd: 'A double-click on the thing itself (not only its drawn line) adds a node there',
  round: 'Round a corner (the node menu)',
  parts: 'One line in parts: Break apart, Join, Break away, Delete this stretch',
  merge: 'Merge several into one',
  draw: 'A Draw tool',
  snap: 'A point drawn snaps to a node near it',
  move: 'Move (M) and Turn (R) move it whole',
  flip: 'Turn round (it runs the other way)',
  back: 'Back to where it was (a city one moved or reshaped)',
  stats: 'Path in Properties: length, nodes, parts',
  copy: 'Duplicate',
  raise: 'Ctrl/⌘-drag a node raises or lowers it',
} as const;
export type PathFeature = keyof typeof PATH_FEATURES;
export const PATH_FEATURE_LIST = Object.keys(PATH_FEATURES) as PathFeature[];

/** a path kind as its module describes it */
export interface PathSpec {
  /** the entity kind its rows are */
  kind: string;
  /** what one is called, and more than one ('kerb', 'kerbs') */
  noun: readonly [string, string];
  /** whether a row is one of these */
  is(e: EntityBase): boolean;
  /** its nodes now (local metres) */
  pts(e: EntityBase): Pt[];
  /** its nodes written, and where it is broken when `gaps` is given (undefined: as it was). The history step is the
   *  caller's */
  set(e: EntityBase, q: Pt[], gaps?: number[]): void;
  /** an outline (closed) or a line; by row where it may be either (a marking: a line, or a hatched area) */
  closed: boolean | ((e: EntityBase) => boolean);
  /** a new row of the editor's own along `q`, broken at `gaps`, looking as `look` does (none: as its Draw tool makes
   *  one). What Draw, Merge, Break away and a city line given a gap make */
  make?(q: Pt[], gaps: number[], look?: EntityBase): EntityBase;
  /** where a line is broken now (src/editor/paths.ts): a line in parts */
  gaps?(e: EntityBase): number[];
  /** whether a row is the city's (made by the pipeline): merged or given a gap, a row of the editor's own takes its
   *  place and its edit is `hidden` alone */
  city?(e: EntityBase): boolean;
  /** a line whose way matters (a kerb: its road on its left), or by row (a marking: an arrow, a dashed and solid line):
   *  Join and Merge never turn a part of it round */
  directed?: boolean | ((e: EntityBase) => boolean);
  /** what running the other way means for it, as a refused merge says ("its road on its other side") */
  turned?: string;
  /** the history step a reshape is (none: "Reshape <noun>") */
  label?(e: EntityBase): string;
  /** a city row moved or reshaped, put back where the city has it */
  back?: { moved(e: EntityBase): boolean; run(e: EntityBase): void };
  /** Turn round: its button's words, whether it has it now, what it does (none: its line run the other way). A
   *  directed line has it; any other line only when this is given */
  flip?: { label?(e: EntityBase): string; when?(e: EntityBase): boolean; run?(e: EntityBase): void };
  /** its Draw tool: the tool's id, whether it draws an outline (none: as `closed`), what a point snaps to of its own
   *  (the city's nodes it knows; any node of these rows is snapped to as well), and what it makes (none: `make`) */
  draw?: PathDraw | PathDraw[];
  /** how near a node a point drawn snaps to it (m; none: 1.5) */
  snapReach?: number;
  /** how merging goes where it is not the plain way (a line end to end, an outline into one, `make` in the look of the
   *  first picked): its shape, the widest gap it joins, lone points, refusals, its rings, what it makes */
  merge?: Partial<Pick<MergeKind, 'shape' | 'bridge' | 'points' | 'refuse' | 'geom' | 'make'>> & {
    /** a kind that merges its own way (a bridge: its nodes' heights and settings carried): the whole plan */
    plan?(sources: readonly EntityBase[]): MergePlan;
  };
  /** how high over the ground its nodes are drawn (a power line's at its poles' tops) */
  lift?(e: EntityBase): number;
  /** the height of its path at a point (a bridge's deck) */
  heightAt?(e: EntityBase): ((x: number, y: number) => number) | null;
  /** what goes round with a corner rounded (a kerb's pavement) */
  rounded?(e: EntityBase, corner: Pt, r: number, turn: number, arc: Pt[]): void;
  /** a path with heights of its own: what a Ctrl/⌘-drag on a node does to the picked nodes' heights */
  raise?(e: EntityBase): ((moving: readonly number[]) => (dz: number) => void) | undefined;
  /** how near its line (m) a double-click on the thing itself adds a node (none: 0.8) */
  bodyReach?(e: EntityBase): number;
  /** what the gizmo may do (none: move and turn on the ground) */
  gizmo?: Gizmo;
  /** whether Duplicate may copy a row (none: any row not the city's) */
  duplicable?(e: EntityBase): boolean;
  /** what its Path row says after the numbers (" · laid by the roads stage") */
  origin?(e: EntityBase): string;
  /** features it does not have, each with why (shown in the table) */
  off?: Partial<Record<PathFeature, string>>;
}

/** a Draw tool of a path kind (a kind may have more than one: Draw Surface and Draw Pavement) */
export interface PathDraw {
  tool: string; closed?: boolean | (() => boolean); noun?: string | (() => string); snap?(x: number, y: number): Pt; on?(): boolean; done?(q: Pt[]): void;
}

/** a path kind defined: what it has, its module hooks, its Path section */
export interface PathKind {
  spec: PathSpec;
  has(f: PathFeature): boolean;
  /** why it has not got a feature (undefined: it has it) */
  why(f: PathFeature): string | undefined;
  /** the module hooks every path shares (spread into the module; a module's own come after) */
  hooks: {
    pressAt(probe: MenuProbe): PressDrag | null;
    doubleClickAt(probe: MenuProbe): boolean;
    ownOutline(e: EntityBase): boolean;
    gizmo(e: EntityBase): Gizmo | null;
    duplicable(e: EntityBase): boolean;
  };
  /** the row selected alone, if it is one of these and may be edited */
  selected(): EntityBase | null;
  closed(e: EntityBase): boolean;
  length(e: EntityBase): number;
  nodes(e: EntityBase): number;
  parts(e: EntityBase): number;
  /** Turn round */
  flip(e: EntityBase): void;
  /** the Path section of its Properties */
  panel(e: EntityBase): Items;
}

const kinds: PathKind[] = [];
/** every path kind defined, in the order their modules loaded */
export const pathKinds = (): readonly PathKind[] => kinds;

/** why a feature is off when its kind gave no reason: what was missing from its spec */
const MISSING: Partial<Record<PathFeature, string>> = {
  parts: 'kept as one run (its data has no gaps)',
  merge: 'nothing makes a new one of its own',
  draw: 'not drawn: made another way',
  snap: 'no Draw tool',
  back: 'nothing to go back to: every one is the editor\'s own',
  flip: 'it is the same either way round',
  raise: 'it lies on the ground',
  bodyAdd: 'an outline: a double-click on its line adds a node',
};

/** a path kind: its nodes, merge, draw tool, hooks and Path section from one spec */
export function definePath(spec: PathSpec): PathKind {
  const off = spec.off ?? {};
  const draws: PathDraw[] = spec.draw ? (Array.isArray(spec.draw) ? spec.draw : [spec.draw]) : [];
  const outline = spec.closed === true, line = spec.closed !== true;
  const why: Partial<Record<PathFeature, string>> = {};
  // (an outline's own reasons where a line's would mislead)
  const missing = (f: PathFeature): string => (outline && f === 'parts' ? 'an outline is one closed ring: parts are a line\'s'
    : outline && f === 'flip' ? 'an outline has no way round' : MISSING[f] ?? 'not given');
  const want = (f: PathFeature, can: boolean) => { if (off[f]) why[f] = off[f]; else if (!can) why[f] = missing(f); return !why[f]; };
  const has: Record<PathFeature, boolean> = {
    nodes: true,
    bodyAdd: want('bodyAdd', line),
    round: want('round', true),
    parts: want('parts', line && !!spec.gaps),
    merge: want('merge', !!(spec.make || spec.merge?.make || spec.merge?.plan)),
    draw: want('draw', draws.length > 0),
    snap: want('snap', draws.length > 0),
    move: want('move', true),
    flip: want('flip', line && (!!spec.directed || !!spec.flip)),
    back: want('back', !!spec.back),
    stats: want('stats', true),
    copy: want('copy', true),
    raise: want('raise', !!spec.raise),
  };
  const closedOf = (e: EntityBase): boolean => (typeof spec.closed === 'function' ? spec.closed(e) : spec.closed);
  const gapsOf = (e: EntityBase): number[] => (has.parts && !closedOf(e) ? spec.gaps!(e) : []);
  const labelOf = (e: EntityBase): string => spec.label?.(e) ?? `Reshape ${spec.noun[0]}`;
  const cityOf = (e: EntityBase): boolean => !!spec.city?.(e);
  const dirOf = (e: EntityBase): boolean => (typeof spec.directed === 'function' ? spec.directed(e) : !!spec.directed);
  /** writes the row's nodes by its id (the row as the store has it when the write comes) */
  const write = (id: string) => (q: Pt[], gaps?: number[]): void => { const e = useEditor.getState().entities[id]; if (e) spec.set(e, q, gaps); };
  const selected = (): EntityBase | null => {
    const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
    return s.editing && s.selectedIds.length === 1 && e && spec.is(e) && !lockedNow(e) ? e : null;
  };

  // ---- its nodes: the editor's outline tools (src/editor/draw.ts)
  addOutlineOwner({
    pts: (e) => (spec.is(e) && !lockedNow(e) ? spec.pts(e) : null),
    set: (e, q, gaps) => spec.set(e, q, gaps),
    closed: closedOf,
    label: labelOf,
    ...(has.parts ? { gaps: gapsOf, own: spec.make ? (e: EntityBase, q: Pt[], g: number[]) => spec.make!(q, g, e) : undefined, city: spec.city } : {}),
    ...(spec.directed ? { directed: dirOf } : {}),
    ...(spec.lift ? { lift: spec.lift } : {}),
    ...(spec.heightAt ? { heightAt: spec.heightAt } : {}),
    ...(spec.rounded && has.round ? { rounded: spec.rounded } : {}),
    round: has.round,
  });

  // ---- merging several into one (src/editor/merge.ts)
  if (has.merge && spec.merge?.plan) accraMergePlanners.set(spec.kind, spec.merge.plan);
  else if (has.merge) {
    const m = spec.merge ?? {};
    addMergeKind(spec.kind, {
      noun: spec.noun,
      shape: m.shape ?? ((sources) => (closedOf(sources[0]) ? 'area' : 'line')),
      ...(spec.directed ? { directed: (sources: readonly EntityBase[]) => sources.some(dirOf) } : {}),
      ...(spec.turned ? { turned: spec.turned } : {}),
      ...(m.bridge !== undefined ? { bridge: m.bridge } : {}),
      ...(m.points ? { points: true } : {}),
      geom: m.geom ?? ((e) => (closedOf(e) ? [spec.pts(e)] : spec.pts(e))),
      ...(has.parts ? { gaps: (e: EntityBase) => gapsOf(e) } : {}),
      refuse(sources) {
        // (an entity kind several modules share, the water's bodies and its sea: only this one's rows)
        if (!sources.every(spec.is)) return `Merge takes only ${spec.noun[1]} here.`;
        if (typeof spec.closed === 'function' && new Set(sources.map(closedOf)).size > 1) return `Merge takes ${spec.noun[1]} that are all lines or all outlines, not both.`;
        return m.refuse?.(sources);
      },
      // (an outline merged: its outer ring; a kind whose rows keep holes gives its own `make`)
      make: m.make ?? ((home, geom, gaps) => spec.make!(Array.isArray((geom as unknown[][])[0]?.[0]) ? (geom as Pt[][])[0] : (geom as Pt[]), gaps, home)),
      city: cityOf,
    });
  }

  // ---- its Draw tool, a point snapping to its kind's nodes
  const reach = spec.snapReach ?? 1.5;
  const snapTo = (d: PathDraw) => (x: number, y: number): Pt => {
    const own = d.snap?.(x, y);
    let best: Pt = own ?? [x, y], bd = own && (own[0] !== x || own[1] !== y) ? Math.hypot(own[0] - x, own[1] - y) : reach;
    for (const e of Object.values(useEditor.getState().entities)) {
      if (!spec.is(e) || !shown(e)) continue;
      for (const p of spec.pts(e)) { const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = p; } }
    }
    return [+best[0].toFixed(2), +best[1].toFixed(2)];
  };
  if (has.draw) for (const d of draws) {
    addDrawTool({
      id: d.tool,
      // (read as each is drawn: Draw Marking draws a hatched area's outline, or a line)
      get closed() { return typeof d.closed === 'function' ? d.closed() : d.closed ?? outline; },
      get noun() { return typeof d.noun === 'function' ? d.noun() : d.noun ?? spec.noun[0]; },
      ...(d.on ? { on: d.on } : {}),
      ...(has.snap ? { snap: snapTo(d) } : d.snap ? { snap: d.snap } : {}),
      done: d.done ?? ((q) => { if (spec.make) useEditor.getState().addEntity(spec.make(q, []), true, `Draw ${spec.noun[0]}`); }),
    });
  }

  // ---- what every path's module does with a press, a double-click, the gizmo and Duplicate
  const hooks: PathKind['hooks'] = {
    pressAt(probe) {
      // (while any Draw tool draws, a press is a point drawn, not a node dragged)
      if (drawToolFor(useEditor.getState().activeTool)) return null;
      const e = selected();
      return e ? handlePress(probe, spec.pts(e), write(e.id), labelOf(e), has.raise ? spec.raise!(e) : undefined) : null;
    },
    doubleClickAt(probe) {
      const e = selected();
      if (!e) return false;
      const q = spec.pts(e);
      // (on the thing itself, not a node: a node where the pointer lands on it, on one of its parts, not over a gap)
      if (has.bodyAdd && !closedOf(e) && handleAt(probe.ray, q) < 0) {
        const p = pickPoint(probe.pointer.x, probe.pointer.y);
        const on = p ? nearestRun(q, gapsOf(e), p.x, -p.z, spec.bodyReach?.(e) ?? 0.8) : null;
        if (on && addNodeOnRun(on.k, on.at[0], on.at[1], labelOf(e))) return true;
      }
      return handleDouble(probe, q, closedOf(e), write(e.id), labelOf(e));
    },
    ownOutline: (e) => spec.is(e),
    gizmo: (e) => (has.move && spec.is(e) && !lockedNow(e) ? spec.gizmo ?? { translate: true, rotate: true, planar: true } : null),
    duplicable: (e) => has.copy && spec.is(e) && (spec.duplicable ? spec.duplicable(e) : !cityOf(e)),
  };

  const length = (e: EntityBase): number => pathLength(spec.pts(e), closedOf(e), gapsOf(e));
  const flip = (e: EntityBase): void => {
    if (spec.flip?.run) { spec.flip.run(e); return; }
    const s = useEditor.getState();
    s.pushHistory(`Turn ${spec.noun[0]} round`);
    const r = reversed({ q: spec.pts(e), gaps: gapsOf(e) });
    spec.set(e, r.q, has.parts ? r.gaps : undefined);
  };

  /** what its nodes can do, as Properties says it: only what this kind has */
  const tip = (e: EntityBase): string => {
    const n = spec.noun[0], out = ['Drag a node to move it (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); Shift-click picks the nodes between it and the one picked before'];
    out.push(`${has.bodyAdd && !closedOf(e) ? `a double-click on the ${n}` : 'a double-click on its line'} adds a node, on a node takes it out`);
    if (has.raise) out.push('Ctrl or ⌘ and a drag on a node raises or lowers it (and the picked ones)');
    const menu: string[] = [];
    if (has.round) menu.push('Round this corner');
    if (has.parts && !closedOf(e)) menu.push('Break apart (the node made two, still one ' + n + '), Join (two ends, or the two sides of a gap), Break away (a part whose two end nodes are picked)');
    if (menu.length) out.push(`right-click a node: ${menu.join('; ')}`);
    if (has.parts && !closedOf(e)) out.push('right-click a stretch: Delete this stretch');
    if (has.move) out.push(`Move (M) and Turn (R) move the whole ${n}`);
    if (has.merge) out.push(`pick several ${spec.noun[1]} (Ctrl or ⌘-click) and Merge (right-click) makes them one`);
    return `${out.join('; ')}.`;
  };

  const kind: PathKind = {
    spec, has: (f) => has[f], why: (f) => why[f], hooks, selected, closed: closedOf, length,
    nodes: (e) => spec.pts(e).length,
    parts: (e) => gapsOf(e).length + 1,
    flip,
    panel(e) {
      const closed = closedOf(e), q = spec.pts(e), parts = gapsOf(e).length + 1;
      return [section('Path', [
        has.stats && row(closed ? 'Outline' : 'Line', `${length(e).toFixed(1)} m · ${q.length} node${q.length === 1 ? '' : 's'}${parts > 1 ? ` · in ${parts} parts` : ''}${closed && !outline ? ' · closed' : ''}${spec.origin?.(e) ?? ''}`),
        has.flip && !closed && (spec.flip?.when?.(e) ?? true) && button(spec.flip?.label?.(e) ?? 'Turn round (it runs the other way)', () => flip(e)),
        has.back && spec.back!.moved(e) && button('Back to where it was', () => spec.back!.run(e)),
        hooks.duplicable(e) && button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
        note(tip(e), { tone: 'tip' }),
      ], { key: `path-${spec.kind}` })];
    },
  };
  kinds.push(kind);
  return kind;
}

/** the table of every path kind and what it has (`__pathKinds()` in the console; docs/editor-paths.md is written from
 *  it): a row a kind, a column a feature, ✓ or why not */
export function pathTable(): { kind: string; noun: string; shape: string; features: Record<PathFeature, true | string> }[] {
  return kinds.map((k) => ({
    kind: k.spec.kind, noun: k.spec.noun[0], shape: k.spec.closed === true ? 'outline' : k.spec.closed === false ? 'line' : 'line or outline',
    features: Object.fromEntries(PATH_FEATURE_LIST.map((f) => [f, k.has(f) ? true : k.why(f) ?? 'off'])) as Record<PathFeature, true | string>,
  }));
}
if (typeof window !== 'undefined') (window as unknown as { __pathKinds: typeof pathTable }).__pathKinds = pathTable;
