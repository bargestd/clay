// The beach sand's Properties (its module: src/editor/modules/sand.tsx): a sand patch's, a sand kind's, and the two
// groups'. The settings themselves are the ones the shore playground shows (panels/sandSettings.ts).
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { builtIn, type SandPatchRec } from '../../shore/settings';
import { areaOf, pickedNodes, picksVersion, subscribePicks } from '../draw';
import { ringOf } from '../localRing';
import { SAND_GROUP, ownBeach } from '../beachRows';
import { host } from '../host';
import { SAND_KINDS_GROUP, changeKind, changePatch, copyKindRow, isSandKind, isSandPatch, kindRec, kindRowOf, kindsNow, patchRec, sandPath } from '../modules/sand';
import { armTool } from '../toolAvailability';
import { OBJECT } from '../ui/panel/ObjectGroup';
import { button, buttons, group, note, row, type Items } from '../ui/panel/items';
import { sandKindSettings, sandPatchSettings } from './sandSettings';
import { beachSettings } from './shoreLineSettings';

const patches = (): EntityBase[] => Object.values(useEditor.getState().entities).filter(isSandPatch);
const open = (id: string | undefined) => { if (id) useEditor.getState().select([id], false); };

/** a patch's: a change goes to every patch picked with it (the edge at picked nodes, to it alone) */
function patchPane(e: EntityBase): Items {
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds), p = patchRec(e), n = p.ring.length;
  const nodes = sel.length === 1 && sel[0] === e.id ? pickedNodes().filter((i) => i < n) : [];
  const ids = () => { const s = useEditor.getState(); return s.selectedIds.includes(e.id) ? s.selectedIds.filter((x) => s.entities[x] && isSandPatch(s.entities[x])) : [e.id]; };
  const change = (f: (q: SandPatchRec) => void, what?: string) => {
    if (what) useEditor.getState().pushHistory(what);
    // (an edge set all round is each patch's own number of nodes)
    for (const id of ids()) changePatch(id, (q) => {
      if (id === e.id) { f(q); return; }
      const m = q.ring.length, was = q.edge, as = structuredClone(q);
      f(as);
      const { edge, ...rest } = as;
      Object.assign(q, rest, { ring: q.ring });
      const all = edge && edge.length === n && edge.every((v) => v === edge[0]) ? edge[0] : null;
      q.edge = edge === was || JSON.stringify(edge) === JSON.stringify(was) ? was : all === null ? (edge ? was : undefined) : Array.from({ length: m }, () => all);
    });
  };
  const picked = ids().length;
  return [
    group(e.name, [
      picked > 1 && note(`Changes go to the ${picked} patches picked.`, { inline: true }),
      ...sandPatchSettings(p, kindsNow(), nodes, change, (id) => open(kindRowOf(id)?.id)),
      host().q.shorePrints > 0 && button('Clear prints', () => host().beach()?.prints?.clear(ringOf(e)), { title: 'The prints made in play in this patch gone; tracks laid by hand stay' }),
      button('A kind of its own', () => copyKindRow(p.kind, e.id), { title: 'A copy of its kind, which only this patch has: change it and no other sand changes' }),
    ], { tone: 'selection', key: 'sand-patch' }),
    ...sandPath.panel(e),
    group('Object', [row('Area', `${Math.round(areaOf(ringOf(e))).toLocaleString()} m²`)], { key: OBJECT }),
  ];
}

function kindPane(e: EntityBase): Items {
  const k = kindRec(e), used = patches().filter((p) => patchRec(p).kind === k.id);
  return [group(e.name, [
    ...sandKindSettings(k, used.length, (f, what) => { if (what) useEditor.getState().pushHistory(what); changeKind(e.id, f); }, {
      copy: () => copyKindRow(k.id),
      remove: () => useEditor.getState().removeEntities([e.id]),
      reset() { const made = builtIn(k.id); if (made) { useEditor.getState().pushHistory('Sand kind as it was made'); changeKind(e.id, (q) => { Object.assign(q, structuredClone(made)); }); } },
    }),
    !!used.length && button('Pick its patches', () => useEditor.getState().select(used.map((p) => p.id), false)),
    note('Its eye in Scene entities hides the patches of it.', { inline: true }),
  ], { tone: 'selection', key: 'sand-kind' })];
}

function groupPane(e: EntityBase): Items {
  const kinds = kindsNow(), n = patches().length;
  return [group(e.name, [
    row('Patches', n ? `${n}` : 'none: the beach is laid by itself'),
    row('Kinds', `${kinds.length}`),
    buttons(button('Draw a patch', () => { armTool('sand.draw', 'Sand Patch'); }, { title: 'Click round it on the beach; Enter or a double-click closes it' }),
      button('A new kind', () => copyKindRow('loose'), { title: 'A copy of Loose to start from' })),
    ...(e.id === SAND_GROUP ? beachSettings(ownBeach(), (f, what) => { if (what) useEditor.getState().pushHistory(what); const b = ownBeach(), cur = useEditor.getState().entities[e.id]; f(b); useEditor.getState().updateEntity(e.id, { data: { ...cur.data, beach: b } }); }) : []),
    e.id === SAND_GROUP && host().q.shorePrints > 0 && button('Clear prints', () => host().beach()?.prints?.clear(), { title: 'Every print made in play gone; tracks laid by hand stay' }),
    note('The beach is laid with these kinds by where it lies: loose and trodden high up, crusted and rippled in places, damp and washed by the water. Changing a kind changes it everywhere it lies; a patch is laid over it.', { inline: true }),
  ], { tone: 'selection', key: 'sand-all' })];
}

export function sandPanel(e: EntityBase): Items {
  return isSandPatch(e) ? patchPane(e) : isSandKind(e) ? kindPane(e) : e.id === SAND_GROUP || e.id === SAND_KINDS_GROUP ? groupPane(e) : [];
}
