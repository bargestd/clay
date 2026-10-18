// A hand-built model's Properties (its module: src/editor/modules/landmarks.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { button, buttons, group, note, row, section, type Items } from '../ui/panel/items';
import { LANDMARKS } from '../../hero/landmarks.gen';
import { placementOf } from '../modules/landmarks';

/** a model's pane: what it is, and where it stands */
export function landmarksPanel(e: EntityBase): Items {
  const l = LANDMARKS[Number(e.data.i)];
  const p = placementOf(e);
  return [group(e.name, [
    section('Hand-built model', [
      row('Id', l.id),
      row('Replaces', `${l.replace.length} footprint${l.replace.length === 1 ? '' : 's'} of the data`),
      note(`Built in Blender: its shape is changed there (blender/landmarks/${l.id.replace(/-/g, '_')}.py).`),
    ]),
    section('Placement', [
      row('Moved', p.dx || p.dy ? `${(p.dx ?? 0).toFixed(1)} m east, ${(p.dy ?? 0).toFixed(1)} m north` : 'no'),
      row('Turned', p.turn ? `${((p.turn * 180) / Math.PI).toFixed(1)}°` : 'no'),
      buttons(
        button(e.visible ? 'Hide' : 'Show', () => { const s = useEditor.getState(); s.pushHistory(e.visible ? 'Hide model' : 'Show model'); s.updateEntity(e.id, { visible: !e.visible }); }),
        button('Reset to its site', () => {
          const s = useEditor.getState();
          s.pushHistory(`Reset ${e.name}`);
          const t = host().terrain;
          s.updateEntity(e.id, { visible: true, rotation: [0, 0, 0], position: [l.anchor[0], t.heightAt(l.anchor[0], l.anchor[1]), -l.anchor[1]] });
        }),
      ),
      note('Move (M) and Turn (R) place it; the footprints it replaces stay out where it stood.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'landmark' })];
}
