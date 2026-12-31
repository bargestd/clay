// A placed asset's Properties (its module: src/editor/modules/assets.tsx; its record, drawing and library:
// src/editor/modules/placedAssets.tsx).
import { useMemo, useSyncExternalStore } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { assetStore } from '@sculptor/modules/assets/assetRegistry';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, type Items, note, row, section, select, slider, toggle } from '../ui/panel/items';
import { afloat, canFloat, recOf } from '../modules/placedAssets';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { isKit } from '../../render/kit/models';
import { gamePropPaints, wasteVariant } from '../../render/gameProps';
import { carModelName } from '../carLibrary';
import { useCarSection } from './car';
import { adStandItems } from './adStand';
import { wasteItems } from './waste';
import { mastItems } from './mast';
import { tradeItems } from './trade';
import { useBoatSection } from './hullHoles';
import { useCarriedLights } from './lights';
import { useThingScripts } from '../scripts/panel';
import { canOpenAsset, openAssetModel } from '../model/assetModel';

/** a placed asset's pane: what it is (its model, swapped here), its size and lift, its paint (the props kit's and
 *  Clay's procedural ones), and the model it stands in for */
export function assetsPanel (e: EntityBase): Items {
  const all = useSyncExternalStore(assetStore.subscribe, assetStore.list, assetStore.list);
  const d = e.data, r = recOf(e), def = assetStore.get(r.asset);
  // (a car of the Assets panel's Cars: not in the library, known by its id; src/editor/panels/car.tsx)
  const car = useCarSection(e), boat = useBoatSection(e);
  const lit = useCarriedLights(e, def?.name ?? r.asset, canOpenAsset(r.model ?? r.asset) ? () => openAssetModel(r.model ?? r.asset, 'window', e.id) : null);
  const scripts = useThingScripts(e);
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
      row('Model', `${def ? def.name : car ? carModelName(r.asset) : r.asset}${def?.ephemeral ? ' (session only)' : ''}`),
      select('Swap model', r.asset, car ? [{ value: r.asset, label: `Cars: ${e.name}` }, ...models] : models, (v) => {
        const st = useEditor.getState();
        st.pushHistory('Swap model');
        st.updateEntity(e.id, { name: assetStore.get(v)?.name ?? e.name, data: { ...d, assetId: v } });
      }),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
    ]),
    car,
    // (an advert stand: its pictures, size and fit; its size is its face's, so the gizmo's scale does not apply)
    ...(adStandItems(e) ?? []),
    // (a dumpster, a home bin, a drum bin, a refuse heap: the trash in and round it, its flies and roaches)
    ...(wasteItems(r.asset, wasteVariant(r.asset), r.waste, (w, label) => setDataStep(e.id, 'waste', w, label)) ?? []),
    // (a telecom mast: its paint, age, guy wires, compound and lamp)
    ...(mastItems(e) ?? []),
    // (a market stand, booth or umbrella: its colours, stock, age and hours)
    ...(tradeItems(e) ?? []),
    // (a canoe: how she is, her load, age, engine, water and holes)
    boat,
    // (the lights its model carries, this copy's and every copy's)
    lit,
    scripts,
    section('Size and lift', [
      slider('Scale', e.scale[0], [0.05, 20, 0.05], (v) => useEditor.getState().updateEntity(e.id, { scale: [v, v, v] }), { history: 'Scale' }),
      canFloat(e) && toggle('Floats', d.buoyant !== false, (v) => setDataStep(e.id, 'buoyant', v ? undefined : false, v ? 'Float' : 'Sink')),
      slider(afloat(e) ? 'Height on the water (m)' : 'Lift (m)', Number(d.dz ?? 0), afloat(e) ? [-3, 3, 0.01] : [-20, 120, 0.1], (v) => setData(e.id, 'dz', v), { history: 'Lift' }),
      def?.kind === 'gltf' && toggle('Fit to world scale', d.fit !== false, (v) => setDataStep(e.id, 'fit', v, 'Fit')),
      note(afloat(e)
        ? 'Afloat: it rides the waves at its waterline. Move (M) slides it over the water, its up arrow sets how high it sits and its ring turns it; Floats off lays it on the bed under the water.'
        : canFloat(e) && d.buoyant === false
          ? 'Sunk: it lies on the ground, under the water or not. Move (M) and Turn (R) place it on the ground; Floats on and over water it floats.'
          : 'Move (M) and Turn (R) place it on the ground; Stretch (S) scales it along its own axes.'),
    ]),
    (isKit(r.asset) || def?.kind === 'procedural') && gamePropPaints(r.asset) && section('Paint', [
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
