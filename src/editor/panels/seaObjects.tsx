// The Properties of the sea's things (their module: src/editor/modules/seaObjects.tsx), made from the one table of what each
// has (src/sea/objects.ts): a change goes to every one of the kind picked together; what a control does is its tooltip.
import { useSyncExternalStore } from 'react';
import type { EntityBase, ToolId } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { BOATS_MOST, goesRound, SEA_KIND, SEA_KINDS, SURF_FIELDS, type SeaField, type SeaKindDef } from '../../sea/objects';
import { areaOf, pickedNodes, picksVersion, subscribePicks } from '../draw';
import { rowPts } from '../lines';
import { STYLES_GROUP, changeSea, changeStyle, isWaveStyle, newStyle, removeStyle, rowsOf, seaPaths, seaRec, styleFrom, styleRec, styleRowOf, stylesNow } from '../modules/seaObjects';
import { armTool } from '../toolAvailability';
import { OBJECT } from '../ui/panel/ObjectGroup';
import { button, buttons, color, group, note, row, section, select, slider, type Item, type Items } from '../ui/panel/items';

const step = (what: string) => useEditor.getState().pushHistory(what);
/** the rows a change goes to: every one of the kind picked with this one */
const together = (e: EntityBase): string[] => { const s = useEditor.getState(); return s.selectedIds.includes(e.id) ? s.selectedIds.filter((x) => s.entities[x]?.kind === e.kind) : [e.id]; };
/** (a choice is a list; km/h back to m/s without the rounding's tail) */
const field = (f: SeaField, v: number, set: (v: number) => void, what: string): Item => f.of
  ? select(f.label, `${v}`, f.of.map((label, i) => ({ value: `${i}`, label })), (x) => { step(`${what}: ${f.label.toLowerCase()}`); set(+x); }, { key: f.k, hint: f.hint })
  : slider(f.label, +(v * (f.by ?? 1)).toFixed(3), [f.lo * (f.by ?? 1), f.hi * (f.by ?? 1), f.step * (f.by ?? 1)], (x) => set(+(x / (f.by ?? 1)).toFixed(6)), { key: f.k, suffix: f.suffix, hint: f.hint, history: `${what}: ${f.label.toLowerCase()}` });
const bySection = (fields: readonly SeaField[], of: (f: SeaField) => Item, open = true): Item[] => [...new Set(fields.map((f) => f.sec))].map((t) => section(t, fields.filter((f) => f.sec === t).map(of), { key: t, open }));
const settings = (fields: readonly SeaField[], of: (f: SeaField) => Item, name: string): Items => { const secs = new Set(fields.map((f) => f.sec)); return secs.size > 1 || !secs.has(name) ? bySection(fields, of) : fields.map(of); };
export const drawButton = (d: SeaKindDef, label = `Draw a ${d.noun[0]}`): Item => button(label, () => { armTool(d.tool as ToolId, d.title); }, { title: `${d.draw[0].toUpperCase()}${d.draw.slice(1)}; Enter or a double-click ${d.closed ? 'closes' : 'ends'} it` });

/** how many boats all the runs that are shown have together */
const allBoats = (): number => rowsOf('boatrun').map(seaRec).reduce((n, r) => n + (r.hidden || r.pts.length < 2 ? 0 : r.set.boats), 0);
function thingPane(e: EntityBase, d: SeaKindDef): Items {
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds), r = seaRec(e), n = together(e).length, styles = d.kind === 'surf' ? stylesNow() : [], style = styles.find((s) => s.id === r.style);
  const each = (f: (q: typeof r) => void) => { for (const id of together(e)) changeSea(id, f); };
  const nodes = d.node && sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < r.pts.length) : [];
  const nf = d.node, at = nodes.length && nf ? nodes.reduce((a, i) => a + (r.by?.[i] ?? nf.def), 0) / nodes.length : 0;
  const path = seaPaths.get(d.kind)!;
  return [
    group(e.name, [
      n > 1 && note(`Changes go to the ${n} ${d.noun[1]} picked.`, { inline: true }),
      note(d.what, { inline: true }),
      d.kind === 'boatrun' && row('They go', goesRound(r.pts) ? 'round it, as a ring' : 'out and back'),
      d.kind === 'boatrun' && allBoats() > BOATS_MOST && note(`${allBoats()} boats are asked for on all the boat runs together. ${BOATS_MOST} go at most, the rest stay away.`, { inline: true }),
      d.kind === 'surf' && styles.length > 0 && select('Wave style', r.style ?? '', [{ value: '', label: 'Its own' }, ...styles.map((s) => ({ value: s.id, label: s.name }))],
        (v) => { step('Wave style'); each((q) => { if (!v && q.style) q.set = { ...(stylesNow().find((s) => s.id === q.style)?.set ?? q.set) }; q.style = v || undefined; }); }),
      d.kind === 'surf' && style && button('Open the style', () => { const s = styleRowOf(style.id); if (s) useEditor.getState().select([s.id], false); }, { title: 'Its numbers are the style’s: a change there goes to every surf that has it' }),
      r.colour !== undefined && color('Colour', r.colour, (v) => { step('Water look: colour'); each((q) => { q.colour = v; }); }, { key: 'colour' }),
      ...(style ? [] : settings(d.fields.filter((f) => !f.when || f.when(r)), (f) => field(f, r.set[f.k], (v) => each((q) => { q.set[f.k] = v; }), d.title), d.title)),
      nf && nodes.length > 0 && section(nodes.length > 1 ? `At the ${nodes.length} nodes picked` : 'At the node picked', [
        field(nf, at, (v) => changeSea(e.id, (q) => { q.by = Array.from({ length: q.pts.length }, (_x, i) => (nodes.includes(i) ? v : q.by?.[i] ?? nf.def)); }), d.title)], { key: 'node' }),
      nf && !nodes.length && r.by && button('Same height all along', () => { step('Same height all along'); each((q) => { delete q.by; }); }, { title: 'The numbers set at its nodes taken off' }),
      d.kind === 'surf' && !style && button('Keep as a wave style', () => styleFrom(e), { title: 'Its numbers under a name, for other surf to take' }),
      d.kind === 'seabar' && note('A break in its line (Path, below) is a gap where a rip runs out. The bar bends with the shore, at the distance it was drawn.', { inline: true }),
      // (its numbers only: what it is, a jet ski or a canoe, is not one of them)
      button('As it starts', () => { step(`${d.title} as it starts`); each((q) => { q.set = Object.fromEntries(d.fields.filter((f) => f.of).map((f) => [f.k, q.set[f.k]])); delete q.by; delete q.style; }); }, { title: 'Its numbers as a new one has them' }),
      note(`Deleted: ${d.gone}.`, { inline: true }),
    ], { tone: 'selection', key: d.kind }),
    ...path.panel(e),
    d.closed && group('Object', [row('Area', `${Math.round(areaOf(rowPts(e))).toLocaleString()} m²`)], { key: OBJECT }),
  ];
}
function stylePane(e: EntityBase): Items {
  const s = styleRec(e), used = rowsOf('surf').filter((q) => seaRec(q).style === s.id);
  return [group(e.name, [
    row('Surf that has it', used.length ? `${used.length}` : 'none'),
    ...bySection(SURF_FIELDS, (f) => field(f, s.set[f.k], (v) => { for (const id of together(e)) changeStyle(id, (q) => { q.set[f.k] = v; }); }, 'Wave style')),
    buttons(button('Copy it', () => newStyle(s)), button('Delete it', () => removeStyle(e), { title: 'The surf that has it keeps its numbers' }), !!used.length && button('Pick its surf', () => useEditor.getState().select(used.map((q) => q.id), false))),
  ], { tone: 'selection', key: 'wavestyle' })];
}
/** what is drawn on a part of the Sea, on that part's pane: how many of each, and their tools */
export function drawnItems(part: string): Items {
  const kinds = SEA_KINDS.filter((d) => d.part === part);
  if (!kinds.length || !useEditor.getState().entities[STYLES_GROUP]) return [];
  return [section('Drawn here', [
    ...kinds.map((d) => { const n = rowsOf(d.kind).length; return row(d.noun[1][0].toUpperCase() + d.noun[1].slice(1), n ? `${n}` : 'none', { key: `n:${d.kind}` }); }),
    buttons(...kinds.map((d) => drawButton(d, d.title) as ReturnType<typeof button>)),
  ], { key: 'drawn' })];
}
export function seaObjectsPanel(e: EntityBase): Items {
  const d = SEA_KIND.get(e.kind);
  if (d) return thingPane(e, d);
  if (isWaveStyle(e)) return stylePane(e);
  return e.id === STYLES_GROUP ? [group(e.name, [
    row('Styles', `${stylesNow().length || 'none'}`), button('A new style', () => newStyle(), { title: 'The coast’s own waves to start from' }),
    note('Waves under a name: any number of surf lines can take their numbers from one, and a change to it goes to all of them.', { inline: true })], { tone: 'selection', key: 'wavestyles' })] : [];
}
