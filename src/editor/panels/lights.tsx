// A placed light's Properties (its module: src/editor/modules/lights.tsx): its kind, colour, strength and reach, a
// spot's beam and aim, its height over the ground, when it is lit and its glow.
import * as THREE from 'three';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { host } from '../host';
import { worldOf } from '../accra';
import { isLight, LIGHT_KINDS } from '../modules/lights';

/** several of a light's settings as one undo step (a kind chosen) */
function setMany(id: string, v: Record<string, unknown>, label: string): void {
  const s = useEditor.getState(), cur = s.entities[id];
  if (!cur) return;
  s.pushHistory(label);
  s.updateEntity(id, { data: { ...cur.data, ...v } });
}

/** its height over the ground below it (no history step: the slider opens one) */
function setHeight(e: EntityBase, h: number): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const w = worldOf(cur), g = host().terrain.heightAt(w.x, -w.z);
  // (the row's own position: a light filed in a group keeps the group's offset)
  s.updateEntity(e.id, { position: [cur.position[0], cur.position[1] + (g + h - w.y), cur.position[2]] });
}

/** its bearing (degrees from north; the row's turn about the vertical) */
function setBearing(e: EntityBase, b: number): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const w = worldOf(cur), want = -THREE.MathUtils.degToRad(b);
  s.updateEntity(e.id, { rotation: [cur.rotation[0], cur.rotation[1] + (want - w.rotationY), cur.rotation[2]] });
}

/** a light's pane: what it is, its light, its beam (a spot), where it is, when it is lit */
export function lightPanel(e: EntityBase): Items {
  if (!isLight(e)) return [];
  const d = e.data, w = worldOf(e), spot = d.type === 'spot';
  const cd = Number(d.cd ?? 150), own = typeof d.colour === 'string' && d.colour !== '';
  const above = w.y - host().terrain.heightAt(w.x, -w.z);
  const bearing = ((-THREE.MathUtils.radToDeg(w.rotationY) % 360) + 360) % 360;
  const q = host().q;
  return [group(e.name, [
    section('Kind', [
      select('Kind', String(d.kind ?? 'bulb'), [...Object.entries(LIGHT_KINDS).map(([value, k]) => ({ value, label: k.label })), { value: 'custom', label: 'Custom' }],
        (v) => {
          const k = LIGHT_KINDS[v];
          if (k) { setMany(e.id, { ...k.set, kind: v }, 'Light kind'); useEditor.getState().updateEntity(e.id, { name: k.label }); }
          else setDataStep(e.id, 'kind', v, 'Light kind');
        }),
      select('Shape', spot ? 'spot' : 'point', [{ value: 'point', label: 'Point (all round)' }, { value: 'spot', label: 'Spot (a beam)' }],
        (v) => setDataStep(e.id, 'type', v, 'Light shape')),
      button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])),
      note('Choosing a kind sets its colour, strength, reach and beam; every one can be changed after.'),
    ]),
    section('Light', [
      toggle('Colour of its own', own, (v) => setDataStep(e.id, 'colour', v ? '#ffd9a0' : '', 'Light colour')),
      own
        ? color('Colour', String(d.colour), (v) => setDataStep(e.id, 'colour', v, 'Light colour'))
        : slider('Temperature (K)', Number(d.kelvin ?? 2700), [1500, 8000, 50], (v) => setData(e.id, 'kelvin', v), { history: 'Light temperature' }),
      slider('Strength (log₁₀ cd)', Math.log10(Math.max(1, cd)), [0, 4.6, 0.01], (v) => setData(e.id, 'cd', Math.round(Math.pow(10, v))), { history: 'Light strength' }),
      row('Strength', `${cd.toLocaleString()} cd`),
      slider('Reach (m)', Number(d.range ?? 12), [1, 80, 0.5], (v) => setData(e.id, 'range', v), { history: 'Light reach' }),
      slider('Bulb size (m)', Number(d.size ?? 0.06), [0.02, 1, 0.01], (v) => setData(e.id, 'size', v), { history: 'Light bulb size' }),
      note('A warm bulb is about 100 cd, a street lamp 3,000 to 5,000 cd along its beam, a stadium floodlight tens of thousands. Its light is gone at its reach.'),
    ]),
    spot && section('Beam', [
      slider('Full to (°)', Number(d.inner ?? 25), [1, 89, 0.5], (v) => setData(e.id, 'inner', Math.min(v, Number(e.data.outer ?? 45) - 0.5)), { history: 'Light beam' }),
      slider('Gone at (°)', Number(d.outer ?? 45), [2, 90, 0.5], (v) => setData(e.id, 'outer', v), { history: 'Light beam' }),
      slider('Bearing (° from north)', +bearing.toFixed(1), [0, 360, 1], (v) => setBearing(e, v), { history: 'Light bearing' }),
      slider('Looks down (°)', Number(d.tilt ?? 90), [-90, 90, 0.5], (v) => setData(e.id, 'tilt', v), { history: 'Light tilt' }),
      note('The half angles of its beam from its axis: full light within the first, none past the second. The Move gizmo\'s ring turns it.'),
    ]),
    section('Where and when', [
      slider('Over the ground (m)', +above.toFixed(2), [0, 60, 0.05], (v) => setHeight(e, v), { history: 'Light height' }),
      toggle('Only at night', d.night !== false, (v) => setDataStep(e.id, 'night', v, 'Light at night')),
      toggle('Glow at the lamp', !d.noGlow, (v) => setDataStep(e.id, 'noGlow', !v, 'Light glow')),
      note(q.lights > 0
        ? `It lights the game as its lamps do: the nearest ${q.lights} lights within ${q.lightsRadius} m of the view are drawn on this quality.`
        : 'Lights are not drawn on this quality (Low): it is kept and saved, and lights the game on Medium and above.'),
    ]),
  ], { tone: 'selection', key: 'light' })];
}
