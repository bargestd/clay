// A wall's Properties, the city's or a drawn one (its module: src/editor/modules/walls.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, row, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import { WALL_MATS, WALL_MAT_HEIGHT } from '../../data/worldEdits';
import { dataPts, isDrawn, optsForType, wallLine } from '../modules/walls';
import { MEDIAN, PIERED, PIER_RANGE, STAGGER_RANGE, TAPER_DEFAULT, TAPER_RANGE, WALL_MAT } from '../../gen/wallStyles';

/** the mesh fence's top on a median barrier (m above the ground) */
const MESH_TOP = [1.2, 3.5] as const;
import { pathLength } from '../draw';

const MAT_OPTIONS = WALL_MATS.map((m, i) => ({ value: String(i), label: m }));
/** a steel guard rail's beams (src/gen/wallStyles.ts WallOpts.faces) */
const FACE_OPTIONS = [{ value: '0', label: 'Both faces (a median)' }, { value: '1', label: 'Left of its line' }, { value: '2', label: 'Right of its line' }];

/** a wall's pane: the wall (its height, type and colour), then its path */
export function wallsPanel(e: EntityBase): Items {
  const d = e.data, { q, gaps } = wallLine(e), len = pathLength(q, false, gaps);
  const moved = !isDrawn(e) && !!host().worldEdits.data.blocks[String(d.block)]?.walls?.edits?.[Number(d.i)]?.pts;
  return [group(e.name, [
    section(isDrawn(e) ? 'Drawn wall' : 'Compound wall', ([
      Number(d.mat) !== WALL_MAT.median && slider('Height (m)', Number(d.h), [0.5, 6, 0.05], (v) => setData(e.id, 'h', v), { history: 'Wall height' }),
      // (a new type brings its own piers and spikes: the old wall its piers and spikes, a sheet none)
      // (a type with a height of its own, a steel guard rail's 0.75 m, takes it: a 2 m rail is no rail)
      select('Type', String(d.mat), MAT_OPTIONS, (v) => {
        useEditor.getState().pushHistory('Wall type');
        setData(e.id, 'mat', Number(v));
        if (Number(v) === WALL_MAT.guardrail || Number(v) === WALL_MAT.barrier) setData(e.id, 'h', WALL_MAT_HEIGHT[Number(v)]);
        for (const [k, x] of Object.entries(optsForType(e, Number(v)))) setData(e.id, k, x);
      }),
      color('Colour', String(d.colour || '#d8cfc0'), (v) => setDataStep(e.id, 'colour', v, 'Wall colour')),
      !!d.colour && button("Colour as its house's", () => setDataStep(e.id, 'colour', '', 'Wall colour')),
      Number(d.mat) === WALL_MAT.staggered && slider('Stagger depth (m)', Number(d.stagger ?? 0.07), [STAGGER_RANGE[0], STAGGER_RANGE[1], 0.01], (v) => setData(e.id, 'stagger', v),
        { history: 'Stagger depth', hint: 'How far each panel stands out of the wall\'s line, or back from it: neighbours step by twice this' }),
      PIERED.has(Number(d.mat)) && sub('Piers', [
        toggle('Piers', !!d.piers, (v) => setDataStep(e.id, 'piers', v, 'Wall piers')),
        ...(d.piers ? [
          slider('Width (m)', Number(d.pierW), [PIER_RANGE.w[0], PIER_RANGE.w[1], 0.01], (v) => setData(e.id, 'pierW', v), { history: 'Pier width', hint: 'Along the wall' }),
          slider('Depth (m)', Number(d.pierD), [PIER_RANGE.d[0], PIER_RANGE.d[1], 0.01], (v) => setData(e.id, 'pierD', v), { history: 'Pier depth', hint: 'How far each pier stands proud of each face of the wall' }),
          slider('Every (m)', Number(d.pierEvery), [PIER_RANGE.every[0], PIER_RANGE.every[1], 0.1], (v) => setData(e.id, 'pierEvery', v), { history: 'Pier spacing', hint: 'About this far apart, evenly between the ends and sharp corners (each has one)' }),
        ] : []),
      ]),
      Number(d.mat) === WALL_MAT.median && sub('Mesh fence', [
        toggle('Mesh fence on top', Number(d.h) > MEDIAN.h + 0.2, (v) => setDataStep(e.id, 'h', v ? WALL_MAT_HEIGHT[WALL_MAT.median] : MEDIAN.h, 'Barrier mesh'),
          { hint: 'A square wire mesh on rusted posts along the barrier\'s top, as on the N1 between Lapaz and Kwashieman and round the Circle' }),
        Number(d.h) > MEDIAN.h + 0.2 && slider('Mesh top (m)', Number(d.h), [MESH_TOP[0], MESH_TOP[1], 0.05], (v) => setData(e.id, 'h', v),
          { history: 'Mesh height', hint: 'Above the ground; the barrier itself is 0.81 m' }),
      ].filter(Boolean) as Items),
      Number(d.mat) === WALL_MAT.median && sub('Ends', [
        toggle('Taper the start', Number(d.taperA ?? 0) > 0, (v) => setDataStep(e.id, 'taperA', v ? TAPER_DEFAULT : 0, 'Barrier taper'),
          { hint: 'The top slopes down to its foot at the first point, like a precast end unit' }),
        Number(d.taperA ?? 0) > 0 && slider('Start taper (m)', Number(d.taperA), [0.5, TAPER_RANGE[1], 0.1], (v) => setData(e.id, 'taperA', v),
          { history: 'Barrier taper', hint: 'How far along the barrier its top slopes down' }),
        toggle('Taper the end', Number(d.taperB ?? 0) > 0, (v) => setDataStep(e.id, 'taperB', v ? TAPER_DEFAULT : 0, 'Barrier taper'),
          { hint: 'The top slopes down to its foot at the last point' }),
        Number(d.taperB ?? 0) > 0 && slider('End taper (m)', Number(d.taperB), [0.5, TAPER_RANGE[1], 0.1], (v) => setData(e.id, 'taperB', v),
          { history: 'Barrier taper', hint: 'How far along the barrier its top slopes down' }),
      ].filter(Boolean) as Items),
      Number(d.mat) === WALL_MAT.guardrail && select('Beams', String(d.faces ?? 0), FACE_OPTIONS, (v) => setDataStep(e.id, 'faces', Number(v), 'Guard rail beams'),
        { hint: 'A median\'s rail has a beam on each face of its posts; a road\'s edge one, on the side the traffic passes (left or right of its line, looking from its first point)' }),
      Number(d.mat) !== WALL_MAT.balustrade && Number(d.mat) !== WALL_MAT.railing && Number(d.mat) !== WALL_MAT.median && Number(d.mat) !== WALL_MAT.guardrail
        && Number(d.mat) !== WALL_MAT.barrier && toggle('Spikes on top', !!d.spikes, (v) => setDataStep(e.id, 'spikes', v, 'Wall spikes'), { hint: 'Iron spikes and broken glass set along its top (drawn near the camera)' }),
      note(isDrawn(e) ? "Built like the city's walls (High and Ultra show walls)."
        : 'The eye or Delete hides it (undo brings it back). Walls show on High and Ultra, near the ground.'),
    ].filter(Boolean) as Items)),
    section('Path', [
      row('Line', `${len.toFixed(1)} m · ${q.length} points${gaps.length ? ` · in ${gaps.length + 1} parts` : ''}${isDrawn(e) ? '' : d.src === 1 ? ' · mapped in OpenStreetMap' : d.src === 2 ? ' · a median barrier laid along its road' : ' · laid out by the plots stage'}`),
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
      note('Drag a node to move a corner (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); a double-click on the wall adds a corner, on a node takes it out. Shift-click picks the nodes between it and the one picked before. Right-click a node: Break apart (the node made two, the wall parted there, still one wall), Join (two nodes either side of a gap), Break away (a part whose two end nodes are picked becomes a wall of its own). Right-click a stretch: Delete this stretch. Move (M) and Turn (R) move the whole wall; it stands on the ground point by point.', { tone: 'tip' }),
    ]),
  ], { tone: 'selection', key: 'wall' })];
}
