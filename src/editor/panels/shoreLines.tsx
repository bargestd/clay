// The Properties of wrack lines, tracks and print shapes (their module: src/editor/modules/shoreLines.tsx), and of their
// groups. The settings themselves are the ones the shore playground shows (panels/shoreLineSettings.ts).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import type { TrackRec, WrackRec } from '../../shore/lines';
import { PRINT_SHAPES } from '../../shore/prints';
import { SHAPES_GROUP, TRACKS_GROUP, WRACKS_GROUP, changeLine, changeShape, copyShape, isPrintShape, isTrack, isWrack, shapeRec, shapeRowOf, shapesNow, trackPath, trackRec, wrackPath, wrackRec } from '../modules/shoreLines';
import { armTool } from '../toolAvailability';
import { button, group, note, row, type Items } from '../ui/panel/items';
import { printShapeSettings, trackSettings, wrackSettings } from './shoreLineSettings';

const all = (is: (e: EntityBase) => boolean): EntityBase[] => Object.values(useEditor.getState().entities).filter(is);
const step = (what?: string) => { if (what) useEditor.getState().pushHistory(what); };
/** the rows a change goes to: every one of the kind picked with this one */
function together(e: EntityBase, is: (e: EntityBase) => boolean): string[] {
  const s = useEditor.getState();
  return s.selectedIds.includes(e.id) ? s.selectedIds.filter((x) => s.entities[x] && is(s.entities[x])) : [e.id];
}

function wrackPane(e: EntityBase): Items {
  const n = together(e, isWrack).length;
  return [group(e.name, [
    n > 1 && note(`Changes go to the ${n} wrack lines picked.`, { inline: true }),
    ...wrackSettings(wrackRec(e), (f, what) => { step(what); for (const id of together(e, isWrack)) changeLine<WrackRec>(id, f); }),
  ], { tone: 'selection', key: 'wrack' }), ...wrackPath.panel(e)];
}
function trackPane(e: EntityBase): Items {
  const n = together(e, isTrack).length;
  return [group(e.name, [
    n > 1 && note(`Changes go to the ${n} tracks picked.`, { inline: true }),
    ...trackSettings(trackRec(e), shapesNow(), (f, what) => { step(what); for (const id of together(e, isTrack)) changeLine<TrackRec>(id, f); }, (id) => { const r = shapeRowOf(id); if (r) useEditor.getState().select([r.id], false); }),
  ], { tone: 'selection', key: 'track' }), ...trackPath.panel(e)];
}
function shapePane(e: EntityBase): Items {
  const s = shapeRec(e), used = all(isTrack).filter((t) => trackRec(t).shape === s.id);
  return [group(e.name, [
    ...printShapeSettings(s, used.length, (f, what) => { step(what); changeShape(e.id, f); }, {
      copy: () => copyShape(s.id),
      remove: () => useEditor.getState().removeEntities([e.id]),
      reset() { const m = PRINT_SHAPES.find((x) => x.id === s.id); if (m) { step('Print shape as it was made'); changeShape(e.id, (q) => { Object.assign(q, m); }); } },
    }),
    !!used.length && button('Pick its tracks', () => useEditor.getState().select(used.map((t) => t.id), false)),
  ], { tone: 'selection', key: 'print-shape' })];
}
function groupPane(e: EntityBase): Items {
  if (e.id === WRACKS_GROUP) return [group(e.name, [
    row('Wrack lines', `${all(isWrack).length || 'none'}`), button('Draw a wrack line', () => { armTool('wrack.draw', 'Wrack Line'); }, { title: 'Click along the beach; Enter or a double-click ends it' }),
    note('What a tide left along the beach: weed and twigs, shells, rubbish. The beach has a line of its own, which Beach sand can turn down.', { inline: true })], { tone: 'selection', key: 'wracks' })];
  if (e.id === TRACKS_GROUP) return [group(e.name, [
    row('Tracks', `${all(isTrack).length || 'none'}`), button('Draw a track', () => { armTool('track.draw', 'Track'); }, { title: 'Click along the way they went; Enter or a double-click ends it' }),
    note('Prints laid by hand, which stay. The prints of people, animals and cars in play come by themselves and are gone in about a quarter of an hour.', { inline: true })], { tone: 'selection', key: 'tracks' })];
  return [group(e.name, [row('Shapes', `${shapesNow().length}`), button('A new shape', () => copyShape('bare'), { title: 'A copy of the bare foot to start from' }),
    note('What feet, hooves, paws and tyres leave. Changing one changes every print of it made from then on, and every track of it.', { inline: true })], { tone: 'selection', key: 'print-shapes' })];
}
export function shoreLinesPanel(e: EntityBase): Items {
  return isWrack(e) ? wrackPane(e) : isTrack(e) ? trackPane(e) : isPrintShape(e) ? shapePane(e) : [WRACKS_GROUP, TRACKS_GROUP, SHAPES_GROUP].includes(e.id) ? groupPane(e) : [];
}
