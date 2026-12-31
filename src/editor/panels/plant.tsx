// A plant's Properties (its module: src/editor/ext/plants/module.tsx, the plants extension's).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, select, slider, type Items } from '../ui/panel/items';
import { leavesSection } from './fallenLeaves';
import { become, choiceOf, choices } from '../ext/plants/choice';
import { newTree } from '../modules/ownTrees';
import { treeByName } from '../../veg/own';
import { SPECIES_NAMES, hashOf, recOf } from '../ext/plants/module';
import { VEG_BEND_MAX, VEG_BEND_STEP, VEG_HT, VEG_S0, VEG_SSTEP } from '../../veg/species';
import { vegTreeAt } from '../../veg/dealt';
import { vegBendAt, vegYawOf } from '../../gen/vegetation';
import { SHRUB_HELICONIA, SHRUB_NAMES, STRELITZIA_TONE, SHRUB_SCALE, SHRUB_SP } from '../../veg/shrubs';
import { SHRUB_MODEL_INFO } from '../../veg/shrubs.gen';

const TONES = ['Green', 'Darker green', 'Lighter green', 'Yellow-green', 'Yellow flowers', 'Pink flowers', 'White flowers', 'Red flowers (flamboyant)'];

/** a plant's pane: what it is (and hiding or deleting it), its size, its trunk and the way it faces */
export function plantsPanel(e: EntityBase): Items {
  const d = e.data;
  const r = recOf(e);
  const s = VEG_S0 * Math.pow(VEG_SSTEP, r.k);
  const shrub = r.sp === SHRUB_SP;
  // (a shrub: its kind's model, at SHRUB_SCALE times its scale; a hibiscus's height where its kind is its own)
  const h = hashOf(e, r);
  // (a tree: its dealt model's height at its scale, src/veg/dealt.ts, the class and size already in it)
  const own = choices(), is = own && choiceOf(r);
  const tree = shrub ? null : r.tree ? treeByName(r.tree, r.sp, r.k, r.h) : vegTreeAt(r.sp, r.tone, r.x, r.y, h, r.k, r.h, !!d.placed);
  const tall = shrub ? SHRUB_MODEL_INFO[r.kind ?? 4].height * SHRUB_SCALE : tree!.geo.height * tree!.scale / (s * (VEG_HT[r.h] ?? 1));
  const bend = r.bend ?? vegBendAt(r.sp, h), yaw = r.yaw ?? vegYawOf(h);
  // (the sliders whose label reads their value are keyed, so a drag keeps its slider)
  return [group(e.name, [
    section('Plant', [
      own ? select('Plant', is?.id ?? '', [...(is ? [] : [{ value: '', label: 'A tree that was deleted' }]), ...own.map((c) => ({ value: c.id, label: c.name }))], (v) => { const c = own.find((x) => x.id === v); if (c) become(e.id, c); })
        : row('From', d.placed ? 'placed here' : `the pipeline (${String(d.qx)},${String(d.qy)} in block ${String(d.block)})`),
      !own && select('Species', String(r.sp), SPECIES_NAMES.map((n, i) => ({ value: String(i), label: n })), (v) => setDataStep(e.id, 'sp', +v, 'Species')),
      // (Kobina, 28 Oct 2026: sixteen shrubs, "all shapes and colors"; each kind's tones are its own flower and leaf colours)
      ...(shrub && !own ? [select('Kind', String(r.kind ?? -1), [{ value: '-1', label: 'Its own' }, ...SHRUB_NAMES.map((n, i) => ({ value: String(i), label: n }))],
        (v) => setDataStep(e.id, 'kind', +v < 0 ? undefined : +v, 'Shrub kind'))] : []),
      select(shrub ? 'Colour' : 'Tone', String(r.tone), (shrub ? TONES.map((_, i) => (r.kind === SHRUB_HELICONIA && i >= STRELITZIA_TONE ? `Bird of paradise ${i - STRELITZIA_TONE + 1}` : `Colour ${i + 1}`)) : own ? TONES.slice(0, 4) : TONES).map((n, i) => ({ value: String(i), label: n })), (v) => setDataStep(e.id, 'tone', +v, 'Tone')),
      buttons(
        button(e.visible ? 'Hide' : 'Show', () => { const st = useEditor.getState(); st.pushHistory(e.visible ? 'Hide plant' : 'Show plant'); st.updateEntity(e.id, { visible: !e.visible }); }),
        button('Delete', () => useEditor.getState().removeEntities([e.id])),
        !!own && !!r.tree && (is?.group === 'Your own' ? button('Change this tree', () => useEditor.getState().select([`tree:${r.tree!.slice(4)}`])) : button('Make my own from it', () => void newTree(r.tree, e.id))),
      ),
      note(`Move (M) puts it elsewhere. Its sway comes from where it stands, as for every plant, and so do its facing and its trunk's bend until they are set (a coconut palm leans, a royal palm stands straight).${own ? '' : ' Plants are drawn when Trees are on.'}`),
    ]),
    section('Size', [
      slider(`Size (${(tall * s * (VEG_HT[r.h] ?? 1)).toFixed(1)} m tall)`, r.k, [0, 31, 1], (v) => setData(e.id, 'k', v), { history: 'Plant size', key: 'size' }),
      slider('Crown width', r.w, [0, 7, 1], (v) => setData(e.id, 'w', v), { history: 'Crown width' }),
      slider('Height', r.h, [0, 3, 1], (v) => setData(e.id, 'hc', v), { history: 'Plant height' }),
    ]),
    // (Kobina, 17 Oct 2026: "a trunk bend setting"): the trunk an arc leaning that far by its top, towards where the
    // plant faces; both its own from where it stands until set
    section(shrub ? 'Facing' : 'Trunk and facing', [
      ...(shrub ? [] : [slider(`Trunk bend (${bend * VEG_BEND_STEP}°${r.bend === undefined ? ', its own' : ''})`, bend, [0, VEG_BEND_MAX, 1], (v) => setData(e.id, 'bend', Math.round(v)), { history: 'Trunk bend', key: 'bend' })]),
      slider(`Facing (${Math.round(yaw)}° from east${r.yaw === undefined ? ', its own' : ''})`, yaw, [0, 359, 1], (v) => setData(e.id, 'yaw', Math.round(v)), { history: 'Plant facing', key: 'yaw' }),
    ]),
    !own && leavesSection(e),
  ], { tone: 'selection', key: 'plant' })];
}
