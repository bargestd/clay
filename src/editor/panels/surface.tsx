// A road surface's Properties, the city's or a drawn one (its module: src/editor/modules/surfaces.tsx): what it is made
// of, a paved one's design (pattern, colours, tone, laying direction), a drawn one's height and whether it cuts the
// city's away under it, its outline.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, sub, toggle, type Items } from '../ui/panel/items';
import { PAVE_PATTERNS, PAVE_SCHEMES, SURFACE_MATS, type PaveLook } from '../../data/worldEdits';
import { DEFAULT_PAVE, cityKind, isDrawnSurf, matName, matNow, raisedNow, surfArea, surfBack, surfMoved, surfPoints, surfaceName } from '../modules/surfaces';

const MATS = SURFACE_MATS.map(([v, l]) => ({ value: String(v), label: l }));
const PATTERNS = PAVE_PATTERNS.map((p, i) => ({ value: String(i), label: p }));
const SCHEMES = PAVE_SCHEMES.map((p, i) => ({ value: String(i), label: p }));
const PAVERS = 5;

/** a surface's pane: what it is made of and its paving, then (drawn) how it lies, then its outline */
export function surfacesPanel(e: EntityBase): Items {
  const d = e.data, drawn = isDrawnSurf(e), mat = matNow(e), raised = raisedNow(e);
  const city = drawn ? null : cityKind(String(d.block), Number(d.j));
  const options = drawn ? MATS : [{ value: '-1', label: `As the city has it (${matName(city!.mat).toLowerCase()})` }, ...MATS];
  const pave = (d.pave as PaveLook | null) ?? null, look = pave ?? DEFAULT_PAVE;
  const setPave = (k: keyof PaveLook, v: number | undefined, label: string) => {
    const next: PaveLook = { ...look, [k]: v };
    if (v === undefined) delete next[k];
    setDataStep(e.id, 'pave', next, label);
  };
  const what = drawn ? (raised ? 'Drawn pavement' : 'Drawn surface') : surfaceName(city!.kind, mat);
  return [group(e.name, [
    section(what, [
      select('Made of', String(drawn ? mat : Number(d.mat)), options, (v) => setDataStep(e.id, 'mat', Number(v), 'Surface material'),
        { hint: 'The road layers: asphalt as laid, worn or dusty; concrete; block paving; laterite, rough laterite with its stones and ruts; gravel; grass' }),
      mat === 13 && note('Rough laterite: stones and ruts in red earth, for the uneven dirt roads. Its relief shows close up on High and Ultra.'),
      note(drawn ? (raised ? 'A pavement a kerb\'s height up, faced all round. A dropped kerb by it lowers it.' : 'Flat, at the roads\' level.')
        : 'Delete or the eye takes it out: the ground shows (undo brings it back). It is one of its block\'s surfaces: the road pack joins each material\'s roads, footpaths and grounds in a block into one, so a change of material changes all of it; draw a surface over part of it to change only that part.'),
    ]),
    mat === PAVERS && section('Paving design', [
      select('Pattern', String(look.pattern), PATTERNS, (v) => setPave('pattern', Number(v), 'Paving pattern')),
      select('Colours', String(look.scheme), SCHEMES, (v) => setPave('scheme', Number(v), 'Paving colours')),
      slider('Tone', +look.tone.toFixed(2), [0, 1, 0.01], (v) => setData(e.id, 'pave', { ...look, tone: v }), { history: 'Paving tone' }),
      toggle('Laid along its edges', look.angle === undefined, (v) => setPave('angle', v ? undefined : 0, 'Paving direction'),
        { hint: 'Each piece of it laid along its nearest long edge (a pavement along its kerb), or all of it one way' }),
      look.angle !== undefined && slider('Direction (° from east)', look.angle, [0, 179, 1], (v) => setData(e.id, 'pave', { ...look, angle: v }), { history: 'Paving direction' }),
      !drawn && !pave && note('As the city has it: chosen from where it is. A change here gives it a design of its own.'),
      !drawn && pave && button('Paving as the city has it', () => { useEditor.getState().pushHistory('Paving'); setData(e.id, 'pave', null); }),
    ]),
    drawn && section('How it lies', [
      toggle('Raised (a pavement)', raised, (v) => setDataStep(e.id, 'raised', v, v ? 'Raise surface' : 'Lower surface')),
      toggle('Over the city\'s surfaces (keep them)', !!d.keep, (v) => setDataStep(e.id, 'keep', v, 'Surface over the city'),
        { hint: 'Off: it cuts the city\'s road surfaces, pavements and dirt away under it (with Made of: Grass, or nothing laid where you want bare ground). On: it lies a centimetre over them.' }),
    ]),
    section('Outline', [
      row('Area', `${surfArea(e).toFixed(1)} m² · ${surfPoints(e)} corners${drawn ? '' : ' · laid by the roads stage'}`),
      surfMoved(e) && button('Back to where it was', () => surfBack(e)),
      sub('Editing', [
        note('Drag a corner (Ctrl or ⌘ picks more, or draws a box round them: they move together, Delete takes them out); a double-click on the outline adds a corner, on a corner takes it out. The context menu on a corner rounds it (a pavement\'s kerb by it goes round with it). Move (M) and Turn (R) move all of it.', { tone: 'tip' }),
      ]),
    ]),
  ].filter(Boolean) as Items, { tone: 'selection', key: 'surface' })];
}
