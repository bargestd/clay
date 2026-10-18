// A placed asset's Properties (its module: src/editor/modules/assets.tsx; its record, drawing and library:
// src/editor/modules/placedAssets.tsx).
import { useMemo, useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, type Items, note, row, section, select, slider, toggle } from '../ui/panel/items';
import { recOf } from '../modules/placedAssets';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { isKit } from '../../render/kit/models';

/** a placed asset's pane: what it is (its model, swapped here), its size and lift, its paint (the props kit's and
 *  Clay's procedural ones), and the model it stands in for */
export function assetsPanel (e: EntityBase): Items {
  const all = useSyncExternalStore(assetStore.subscribe, assetStore.list, assetStore.list);
  const d = e.data, r = recOf(e), def = assetStore.get(r.asset);
  const models = useMemo(() => all.filter((a) => a.kind !== 'group').map((a) => ({
    value: a.id,
    label: `${a.category}: ${a.name}`
  })), [all]);
  const stands = useMemo(() => [
    { value: '', label: 'nothing: it is the model' },
    ...LANDMARKS.map((l) => ({ value: `landmark:${l.id}`, label: `Hand-built: ${l.name.split(':')[0]}` })),
    ...all.filter((a) => a.kind === 'gltf' && a.id !== r.asset).map((a) => ({
      value: a.id,
      label: `${a.category}: ${a.name}`
    })),
  ], [all, r.asset]);
  return [group(e.name, [
    section('Placed asset', [
      row('Model', `${def ? `${def.icon} ${def.name}` : r.asset}${def?.ephemeral ? ' (session only)' : ''}`),
      select('Swap model', r.asset, models, (v) => {
        const st = useEditor.getState();
        st.pushHistory('Swap model');
        st.updateEntity(e.id, { name: assetStore.get(v)?.name ?? e.name, data: { ...d, assetId: v } });
      }),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
    ]),
    section('Size and lift', [
      slider('Scale', e.scale[0], [0.05, 20, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [v, v, v] }), { history: 'Scale' }),
      slider('Lift (m)', Number(d.dz ?? 0), [-20, 120, 0.1], (v) => setData(e.id, 'dz', v), { history: 'Lift' }),
      def?.kind === 'gltf' && toggle('Fit to world scale', d.fit !== false, (v) => setDataStep(e.id, 'fit', v, 'Fit')),
      note('Move (M) and Turn (R) place it on the ground; Stretch (S) scales it along its own axes.'),
    ]),
    (isKit(r.asset) || def?.kind === 'procedural') && section('Paint', [
      color('Paint', String(d.colour || '#ffffff'), (v) => setDataStep(e.id, 'colour', v, 'Paint')),
      !!d.colour && button('Its own paint', () => setDataStep(e.id, 'colour', '', 'Paint')),
    ]),
    section('Stands in for', [
      select('Custom model', String(d.model ?? ''), stands, (v) => {
        // (linked, the model is taken at its own size: a hand-built one at the scale it has now, a library one at 1;
        // from then on the placeholder's stretch is the model's)
        const st = useEditor.getState(), lm = v.startsWith('landmark:') ? st.entities[`lm:${v.slice(9)}`] : undefined;
        const scale: [number, number, number] = lm ? [lm.scale[0], lm.scale[1], lm.scale[2]] : v ? [1, 1, 1] : [e.scale[0], e.scale[1], e.scale[2]];
        st.pushHistory('Stands in for');
        st.updateEntity(e.id, { scale, data: { ...d, model: v } });
      }),
      note("As a placeholder, a hand-built model stands, turns and scales with it (written into the model's own row, which saves it) and the placeholder is not drawn; a custom model of the library is drawn where it is."),
    ]),
  ], { tone: 'selection', key: 'asset' })];
}
