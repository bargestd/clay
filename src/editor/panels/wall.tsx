// A wall's Properties, the city's or a drawn one (its module: src/editor/modules/walls.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, color, group, note, row, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import { WALL_MATS, WALL_MAT_HEIGHT, wallNameOf } from '../../data/worldEdits';
import { isDrawn, optsForType, wallPath } from '../modules/walls';
import { BARB, FENCES, GATE_RANGE, MEDIAN, PIERED, PIER_RANGE, PLINTH_DEFAULT, PLINTH_RANGE, STAGGER_RANGE, TAPER_DEFAULT, TAPER_RANGE, WALL_MAT, barrierConcrete } from '../../gen/wallStyles';
import { concreteData, concreteSection, type ConcreteOf } from '../ui/look/concreteItems';

/** the mesh fence's top on a median barrier (m above the ground) */
const MESH_TOP = [1.2, 3.5] as const;

const MAT_OPTIONS = WALL_MATS.map((m, i) => ({ value: String(i), label: m }));
/** a steel guard rail's beams (src/gen/wallStyles.ts WallOpts.faces) */
const FACE_OPTIONS = [{ value: '0', label: 'Both faces (a median)' }, { value: '1', label: 'Left of its line' }, { value: '2', label: 'Right of its line' }];

/** a jersey barrier's concrete as its look is kept and drawn (its id as the walls job names it: src/gen/walls.ts) */
export const barrierOf = (e: EntityBase): ConcreteOf =>
  concreteData(e, barrierConcrete(isDrawn(e) ? e.id.replace(/^dwall:/, '') : `${String(e.data.block)}:${Number(e.data.i)}`), 'Barrier concrete');
const barrierConcreteSection = (e: EntityBase) => concreteSection(barrierOf(e), { open: true });

/** which way a fence's barbed wire leans (src/gen/wallStyles.ts WallOpts.barbLean) */
const LEANS = [{ value: 'left', label: 'Left of its line' }, { value: 'right', label: 'Right of its line' }, { value: 'up', label: 'Straight up' }];
/** a wall's length along its line (m) */
const lengthOf = (e: EntityBase): number => ((e.data.local as [number, number][] | undefined) ?? []).reduce((l, p, i, q) => (i ? l + Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) : 0), 0);

/** a wall's pane: the wall (its height, type and colour), then its path */
export function wallsPanel(e: EntityBase): Items {
  const d = e.data, rows = Number(d.barb ?? 0), lean = Number(d.barbLean ?? 0);
  return [group(e.name, [
    section(Number(d.mat) === WALL_MAT.median ? (isDrawn(e) ? 'Drawn jersey barrier' : 'Jersey barrier') : FENCES.has(Number(d.mat)) ? (isDrawn(e) ? 'Drawn fence' : 'Fence')
      : isDrawn(e) ? 'Drawn wall' : 'Compound wall', ([
      Number(d.mat) !== WALL_MAT.median && slider('Height (m)', Number(d.h), [0.5, 6, 0.05], (v) => setData(e.id, 'h', v), { history: 'Wall height',
        ...(Number(d.mat) === WALL_MAT.welded ? { hint: 'The panels\' top over the ground; they come in whole 200 mm rows of wires, so it moves in steps' } : {}) }),
      // (a new type brings its own piers and spikes: the old wall its piers and spikes, a sheet none)
      // (a type with a height of its own, a steel guard rail's 0.75 m, takes it: a 2 m rail is no rail)
      select('Type', String(d.mat), MAT_OPTIONS, (v) => {
        useEditor.getState().pushHistory('Wall type');
        // (a drawn wall still under its type's name takes the new type's: "Wall" made a jersey barrier is one)
        if (isDrawn(e) && e.name === wallNameOf(Number(d.mat))) useEditor.getState().updateEntity(e.id, { name: wallNameOf(Number(v)) });
        setData(e.id, 'mat', Number(v));
        if (Number(v) === WALL_MAT.guardrail || Number(v) === WALL_MAT.barrier || FENCES.has(Number(v))) setData(e.id, 'h', WALL_MAT_HEIGHT[Number(v)]);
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
      (Number(d.mat) === WALL_MAT.welded || Number(d.mat) === WALL_MAT.barrier) && sub('Low wall', [
        toggle(Number(d.mat) === WALL_MAT.barrier ? 'On a low rendered wall' : 'On a low brick wall', Number(d.plinth ?? 0) > 0, (v) => setDataStep(e.id, 'plinth', v ? PLINTH_DEFAULT : 0, 'Fence low wall'),
          { hint: 'Its posts bolted to a brick wall one brick thick under a precast coping, as round many compounds and schools; off, they stand in the ground' }),
        Number(d.plinth ?? 0) > 0 && slider('Wall height (m)', Number(d.plinth), [PLINTH_RANGE[0], PLINTH_RANGE[1], 0.05], (v) => setData(e.id, 'plinth', v),
          { history: 'Fence low wall', hint: 'The brick wall\'s top over the ground, under its coping' }),
      ].filter(Boolean) as Items),
      Number(d.mat) === WALL_MAT.chain && toggle('Top and middle rails', d.rails !== false, (v) => setDataStep(e.id, 'rails', v, 'Fence rails'),
        { hint: 'Pipes along its top and middle; off, the mesh ends in its own twisted points' }),
      Number(d.mat) === WALL_MAT.chain && sub('Gate', [
        toggle('Gate', Number(d.gate ?? 0) > 0, (v) => {
          useEditor.getState().pushHistory('Fence gate');
          if (v && !(Number(d.gateAt) > 0)) setData(e.id, 'gateAt', +(lengthOf(e) / 2).toFixed(1));
          setData(e.id, 'gate', v ? 1.2 : 0);
        }, { hint: 'A framed leaf of the same mesh between two posts, shut; two leaves when it is wide' }),
        ...(Number(d.gate ?? 0) > 0 ? [
          slider('Width (m)', Number(d.gate), [GATE_RANGE[0], GATE_RANGE[1], 0.05], (v) => setData(e.id, 'gate', v), { history: 'Gate width' }),
          slider('Along the fence (m)', Number(d.gateAt ?? 0), [0, Math.max(1, +lengthOf(e).toFixed(1)), 0.1], (v) => setData(e.id, 'gateAt', v), { history: 'Gate place', hint: 'Where its middle stands, from the fence\'s first point' }),
        ] : []),
      ]),
      FENCES.has(Number(d.mat)) && sub('Barbed wire', [
        toggle('Barbed wire', rows > 0, (v) => setDataStep(e.id, 'barb', v ? BARB.first : 0, 'Barbed wire'),
          { hint: 'Flat rows of barbed wire along the top, on a cranked arm on each post' }),
        ...(rows > 0 ? [
          slider('Rows', rows, [BARB.rows[0], BARB.rows[1], 1], (v) => setData(e.id, 'barb', Math.round(v)), { history: 'Barbed wire rows' }),
          slider('Row spacing (m)', Number(d.barbGap), [BARB.gap[0], BARB.gap[1], 0.01], (v) => setData(e.id, 'barbGap', v), { history: 'Barbed wire spacing', hint: 'Up the arm from one row to the next' }),
          select('Leans', lean > 0 ? 'left' : lean < 0 ? 'right' : 'up', LEANS, (v) => setDataStep(e.id, 'barbLean', v === 'up' ? 0 : (v === 'left' ? 1 : -1) * (Math.abs(lean) || 25), 'Barbed wire lean'),
            { hint: 'Left or right of its line, looking from its first point; round a compound drawn clockwise, left is the outside' }),
          lean !== 0 && slider('Lean (degrees)', Math.abs(lean), [BARB.lean[0], BARB.lean[1], 1], (v) => setData(e.id, 'barbLean', Math.sign(lean) * v), { history: 'Barbed wire lean', hint: 'How far the arms lean off upright' }),
          slider('Barb spacing (m)', Number(d.barbEvery), [BARB.every[0], BARB.every[1], 0.01], (v) => setData(e.id, 'barbEvery', v), { history: 'Barb spacing' }),
          slider('Rust', Number(d.barbRust), [0, 1, 0.05], (v) => setData(e.id, 'barbRust', v), { history: 'Barbed wire rust' }),
        ].filter(Boolean) as Items : []),
      ]),
      Number(d.mat) === WALL_MAT.guardrail && select('Beams', String(d.faces ?? 0), FACE_OPTIONS, (v) => setDataStep(e.id, 'faces', Number(v), 'Guard rail beams'),
        { hint: 'A median\'s rail has a beam on each face of its posts; a road\'s edge one, on the side the traffic passes (left or right of its line, looking from its first point)' }),
      Number(d.mat) !== WALL_MAT.balustrade && Number(d.mat) !== WALL_MAT.railing && Number(d.mat) !== WALL_MAT.median && Number(d.mat) !== WALL_MAT.guardrail
        && Number(d.mat) !== WALL_MAT.barrier && !FENCES.has(Number(d.mat)) && toggle('Spikes on top', !!d.spikes, (v) => setDataStep(e.id, 'spikes', v, 'Wall spikes'), { hint: 'Iron spikes and broken glass set along its top (drawn near the camera)' }),
      note(FENCES.has(Number(d.mat)) && isDrawn(e) ? 'Shows on every quality preset, near the ground.' : isDrawn(e) ? "Built like the city's walls (High and Ultra show walls)."
        : 'The eye or Delete hides it (undo brings it back). Walls show on High and Ultra, near the ground.'),
    ].filter(Boolean) as Items)),
    ...(Number(d.mat) === WALL_MAT.median ? [barrierConcreteSection(e)] : []),
    ...wallPath.panel(e),
  ], { tone: 'selection', key: 'wall' })];
}
