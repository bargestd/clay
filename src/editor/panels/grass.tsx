// The grass's Properties (the Grass group's row, All grass and the patches; their module: src/editor/modules/grass.tsx):
// the blades (how thick, how far, how full far off, how tall, how bumpy), the new growth between them, the wind and the
// season, the varieties, the plants and flowers in the grass; All grass's also what grows on which ground. Kobina, 9 Nov
// 2026: "use it [his scrub slider] first in the grass properties dock panel. also clean up the grass properties dock
// panel, it has noise": every number with its unit, the description and the preset's cap in its tooltip, no rows of
// their own; the blades round the camera in the Object group; the varieties and the plant kinds shut until opened. Which
// numbers are scrub fields is the editor's rule (a range of few steps: src/editor/ui/ScrubField.tsx); density, reach and
// the plants' density are Clay's sliders.
// A patch's pane (and Road grass's) is the same settings less the reach and fullness far off (the blades' levels of
// detail, the same for all the grass) and what grows where; a patch's are its own, and a change goes to every patch picked
// with it (Ctrl or Cmd: the editor's rule). A patch has its fullness besides: how full its outline is of grass.
import { useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { button, buttons, group, note, row, section, slider, type Items } from '../ui/panel/items';
import { grassCounts, grassMowing, grassSettings } from './grassSettings';
import { OBJECT } from '../ui/panel/ObjectGroup';
import { pickedNodes, picksVersion, subscribePicks } from '../draw';
import { GRASS_ALL, areaText, edgesOf, effectiveRec, hasEdges, isGrass, isGrassGroup, isGrassPatch, isGrassRoad, patchArea, ringOf, setEdges } from '../modules/grass';
import { host } from '../host';
import { PATCH_KINDS, defaultGrass, edgeText, type GrassRec } from '../../grass/settings';

/** the rows a change to `id` goes to: it, and the other patches picked with it */
function targets(id: string): string[] {
  const s = useEditor.getState(), e = s.entities[id];
  if (!e || !isGrassPatch(e) || !s.selectedIds.includes(id)) return [id];
  return s.selectedIds.filter((x) => { const o = s.entities[x]; return !!o && isGrassPatch(o); });
}

/** the rows' data changed by `f` (a patch's marked edited: its outline is its grass from then on): a field's move (its
 *  gesture is one undo step) or, with `label`, a step of its own */
function changeData(id: string, f: (d: Record<string, unknown>, e: EntityBase) => Record<string, unknown>, label?: string): void {
  const ids = targets(id);
  if (label) useEditor.getState().pushHistory(label);
  for (const x of ids) {
    const s = useEditor.getState(), e = s.entities[x];
    if (e) s.updateEntity(x, { data: { ...e.data, ...f(e.data, e), ...(isGrassPatch(e) ? { edited: true } : {}) } });
  }
}
/** the rows' settings changed by `f` */
function change(id: string, f: (r: GrassRec) => GrassRec, label?: string): void {
  changeData(id, (_d, e) => ({ rec: f(structuredClone(effectiveRec(e))) }), label);
}

const fmt = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} million` : n >= 1e4 ? `${Math.round(n / 1000)} thousand` : n.toLocaleString());

/** a patch's edge: how sharp, from natural to cut, at the nodes picked, or all round */
function edgeSection(e: EntityBase, which: number[]): Items[number] {
  const n = ringOf(e).length, all = Array.from({ length: n }, (_, i) => i), ed = all.map((i) => edgesOf(e)?.[i] ?? 0), on = which.length ? which : all;
  const at = which.length ? (which.length === 1 ? 'this node' : `the ${which.length} nodes`) : 'all round', least = Math.min(...on.map((i) => ed[i])), most = Math.max(...on.map((i) => ed[i]));
  return section('Edge', [
    row('Edge', edgeText(ed)),
    slider('Sharpness', Math.round(most * 100), [0, 100, 5], (v) => { const now = useEditor.getState().entities[e.id]; if (now) setEdges(now, on, v / 100); }, { suffix: '%', history: 'Grass edge sharpness',
      hint: `How sharp the edge is at ${which.length ? (which.length === 1 ? 'the node picked' : 'the nodes picked') : 'every node'}. 0%: ragged and thinning out, as grass grows; 100%: cut along the line${least < most ? `. Now ${Math.round(least * 100)} to ${Math.round(most * 100)}% among them; moved, all take the one` : ''}` }),
    buttons(
      least < 1 && button(`Sharp, ${at}`, () => setEdges(e, on, 1, 'Sharp grass edge'), { title: 'Cut along the line between two sharp nodes, as a kept lawn or a pitch is' }),
      most > 0 && button(`Natural, ${at}`, () => setEdges(e, on, 0, 'Natural grass edge'), { title: 'Ragged and thinning out, as grass grows' }),
    ),
    !which.length && note('Pick nodes (Ctrl/⌘-click adds, Shift-click a run) to set the edge at them alone. Between two nodes the edge passes from the one\'s sharpness to the other\'s.', { inline: true }),
  ], { key: 'grass-edge' });
}

/** a patch's fullness: how much of its outline grows grass */
function fullnessSlider(e: EntityBase): Items[number] {
  return slider('Fullness', Math.round(Number(e.data.fullness ?? 0.8) * 100), [0, 100, 5], (v) => changeData(e.id, () => ({ fullness: v / 100 })),
    { suffix: '%', history: 'Grass patch fullness', hint: 'How much of the ground in its outline grows grass, in tufts and patches as grass does (as picked: how much its ground did); never on roads, paving, floors or buildings' });
}

function grassPanel(e: EntityBase): Items {
  useSyncExternalStore(subscribePicks, picksVersion);
  const sel = useEditor((s) => s.selectedIds);
  const r = effectiveRec(e), q = host().q, id = e.id, blades = q.grassBlades > 0;
  const patch = isGrassPatch(e), road = isGrassRoad(e), all = !patch && !road;
  const n = grassCounts(all ? r : { ...r, reach: effectiveRec(useEditor.getState().entities[GRASS_ALL] ?? e).reach }, q);
  const picked = patch ? targets(id).length : 1;
  return [
    group(e.name, [
      !blades && note('Blades are drawn on High and Ultra; on this quality the ground\'s grass shader shows the grass.', { inline: true }),
      all && note('The grass in no patch. A click on grass picks its patch.', { inline: true }),
      road && note('The roads\' grass in no patch: medians, islands, verges, the cuttings\' banks. A click on one picks it as a patch.', { inline: true }),
      patch && note(`Its outline is its grass: drag its nodes (double-click the line for another, a node to take it out), or move, turn and scale it with the gizmo.${picked > 1 ? ` Changes go to the ${picked} patches picked.` : ''}`, { inline: true }),
      patch && section('Grass', [fullnessSlider(e)]),
      hasEdges(e) && edgeSection(e, sel.length === 1 && sel[0] === id ? pickedNodes().filter((i) => i < ringOf(e).length) : []),
      patch && grassMowing(r, (f, label) => change(id, f, label)),
      ...grassSettings(r, q, (f, label) => change(id, f, label), all),
      buttons(button('Reset to defaults', () => change(id, () => defaultGrass(), 'Grass: defaults'), { title: 'Every grass setting back to the defaults' })),
    ], { tone: 'selection', key: 'grass' }),
    group('Object', [
      patch && row('Ground', PATCH_KINDS[Number(e.data.kind)]?.name ?? 'Grass'),
      patch && row('Area', areaText(patchArea(e))),
      blades && row('In view at eye level', `about ${fmt(n.blades)} blades${n.plants ? `, ${fmt(n.plants)} plants` : ''}`),
    ], { key: OBJECT }),
  ];
}

/** a grass row's pane, or the Grass group's (All grass's) */
export function grassPanelOf(e: EntityBase): Items {
  if (isGrass(e)) return grassPanel(e);
  if (isGrassGroup(e)) {
    const all = useEditor.getState().entities[GRASS_ALL];
    return all ? grassPanel(all) : [];
  }
  return [];
}
