// A wall's Properties, the city's or a drawn one (its module: src/editor/modules/walls.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, row, section, select, slider, type Items } from '../ui/panel/items';
import { WALL_MATS } from '../../data/worldEdits';
import { dataPts, isDrawn, lineOf } from '../modules/walls';

const MAT_OPTIONS = WALL_MATS.map((m, i) => ({ value: String(i), label: m }));

/** a wall's pane: the wall (its height, type and colour), then its path */
export function wallsPanel(e: EntityBase): Items {
  const d = e.data, line = lineOf(e);
  let len = 0;
  for (let k = 0; k + 3 < line.length; k += 2) len += Math.hypot(line[k + 2] - line[k], line[k + 3] - line[k + 1]);
  const moved = !isDrawn(e) && !!host().worldEdits.data.blocks[String(d.block)]?.walls?.edits?.[Number(d.i)]?.pts;
  return [group(e.name, [
    section(isDrawn(e) ? 'Drawn wall' : 'Compound wall', [
      slider('Height (m)', Number(d.h), [0.5, 6, 0.05], (v) => setData(e.id, 'h', v), { history: 'Wall height' }),
      select('Type', String(d.mat), MAT_OPTIONS, (v) => setDataStep(e.id, 'mat', Number(v), 'Wall type')),
      color('Colour', String(d.colour || '#d8cfc0'), (v) => setDataStep(e.id, 'colour', v, 'Wall colour')),
      !!d.colour && button("Colour as its house's", () => setDataStep(e.id, 'colour', '', 'Wall colour')),
      note(isDrawn(e) ? "Built like the city's walls (High and Ultra show walls)."
        : 'The eye or Delete hides it (undo brings it back). Walls show on High and Ultra, near the ground.'),
    ]),
    section('Path', [
      row('Line', `${len.toFixed(1)} m · ${line.length / 2} points${isDrawn(e) ? '' : d.src === 1 ? ' · mapped in OpenStreetMap' : ' · laid out by the plots stage'}`),
      moved && button('Back to where it was', () => {
        const s = useEditor.getState(), cur = s.entities[e.id];
        if (!cur) return;
        // (its row back on the line's middle, not turned: the line as the data has it)
        const q = dataPts(String(d.block), Number(d.i));
        let cx = 0, cy = 0;
        for (const [x, y] of q) { cx += x / q.length; cy += y / q.length; }
        s.pushHistory('Wall line');
        s.updateEntity(e.id, { position: [cx, host().terrain.heightAt(cx, cy), -cy], rotation: [0, 0, 0], data: { ...cur.data, local: q.map(([x, y]) => [x - cx, y - cy]) } });
      }),
      note('Drag a node to move a corner (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); a double-click on the wall adds a corner, on a node takes it out. Move (M) and Turn (R) move the whole wall; it stands on the ground point by point.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'wall' })];
}
