// A water body's Properties (a lake, a river, the city's own water, a row of the city's water in several pieces) and the
// Sea outline row's (their module: src/editor/modules/water.tsx). A body's pane is in the bands the Sea's is
// (src/editor/panels/sea.tsx): its Features (its level, its look, its reflections, the view under it), its Bed, its
// Water settings (the look's numbers, shut), and the Object group last with what it is (Kobina, 18 Oct 2026). What a
// control does is its label's tooltip, not a line of prose under it.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { areaOf, lengthOf } from '../draw';
import { kindBed, type BodyBed } from '../../gen/place/water';
import type { WaterLookRec } from '../../data/worldEdits';
import { OCEAN_LOOKS, oceanSections } from './waterLook';
import { button, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { OBJECT } from '../ui/panel/ObjectGroup';
import {
  bodyParams, cityEdited, isBody, isCity, isMulti, isRiver, isSea, kindLook, lookRec, ownLook, piecesOf, ptsOf, seaReset, shoreLevel, type Num,
} from '../modules/water';

const HANDLES = 'Drag a round handle to reshape it; a double-click on the outline adds one, on a handle removes it.';

// ------------------------------------------------------------------ the sea's outline's pane
function seaOutlinePanel(e: EntityBase): Items {
  const q = ptsOf(e);
  return [
    group('Features', [section('Outline', [
      !!e.data.edited && button('Back to the traced outline', () => void seaReset()),
    ], { hint: `Where there may be sea. Its edge is the ground's (where the bed is below sea level, and the beach); this outline only says where it may be, so ground lowered below sea level outside it, sculpted or left by a reshape, stays dry ground. ${HANDLES}` })],
    { tone: 'selection', key: 'features' }),
    group('Object', [row('Outline', `${q.length} points, ${(areaOf(q) / 1e6).toFixed(0)} km²${e.data.edited ? ', reshaped' : ', traced from the data'}`)], { key: OBJECT }),
  ];
}

// ------------------------------------------------------------------ a body's pane
/** its own section: its level (a river's at its ends), its width, its kind (a row of several has none of these) */
function bodySection(e: EntityBase): Items {
  const d = e.data, q = ptsOf(e), river = isRiver(e), t = host().terrain;
  if (isMulti(e)) return [];
  if (isCity(e)) {
    const lo = Math.floor(Number(d.origLevel) - 6), hi = Math.ceil(Number(d.origLevel) + 6);
    return [section('City water', [
      slider('Level (m)', Number(d.level), [lo, hi, 0.1], (v) => setData(e.id, 'level', v), { history: 'Water level' }),
      cityEdited(e) && button('Back to as mapped', () => { const st = useEditor.getState(); st.pushHistory('Water as mapped'); st.updateEntity(e.id, { data: { ...st.entities[e.id].data, pts: d.orig, level: d.origLevel, bed: undefined } }); }),
    ], { key: 'body', hint: `The city's own water, as the pipeline made it from the map. Reshaped (or its bed shaped), it is made as a drawn lake is: the ground inside laid at its level, its cells water; what it no longer covers becomes land again (the dry ground row). Its layers are the rows under it. ${HANDLES}` })];
  }
  const lo = Math.floor(Math.min(...q.map((p) => t.unsculptedAt(p[0], p[1]))) - 15), hi = Math.ceil(Math.max(...q.map((p) => t.unsculptedAt(p[0], p[1]))) + 5);
  return [section(river ? 'River' : 'Water body', [
    ...(river ? [
      slider('Width (m)', Number(d.width ?? 16), [12, 120, 1], (v) => setData(e.id, 'width', v), { history: 'River width' }),
      slider('Level at its source (m)', Number(d.level), [lo, hi, 0.1], (v) => setData(e.id, 'level', v), { history: 'River level' }),
      slider('Level at its mouth (m)', Number(d.level1), [lo, hi, 0.1], (v) => setData(e.id, 'level1', Math.min(v, Number(d.level))), { history: 'River level' }),
    ] : [
      slider('Level (m)', Number(d.level), [lo, hi, 0.1], (v) => setData(e.id, 'level', v), { history: 'Water level' }),
      button('Fill to its shore', () => setDataStep(e.id, 'level', shoreLevel(q), 'Water level'), { title: 'The level of the lowest ground round its outline: the water stays in its basin' }),
    ]),
    select('Kind', String(d.look ?? (river ? 'river' : 'lake')), [{ value: 'lake', label: 'Lake, pond, reservoir' }, { value: 'lagoon', label: 'Lagoon' }, { value: 'river', label: 'River, stream, drain' }],
      (v) => setDataStep(e.id, 'look', v, 'Water kind'), { hint: 'Which of the inland water’s looks it wears, and how deep its bed goes, unless it has a look or a bed of its own.' }),
  ], { key: 'body', hint: `The ground inside is laid at the water's level and the ground class there is water, as the city's own water is: the terrain paints it (Low, Medium) or the inland water lies on it (High, Ultra). Its bed and water are the rows under it. ${HANDLES}` })];
}

/** what it is, for the Object group: what the map calls it and how big it is */
function objectRows(e: EntityBase): Items {
  const d = e.data, q = ptsOf(e);
  if (isMulti(e)) {
    const { rings, lines } = piecesOf(e), km = lines.reduce((s, l) => s + lengthOf(l.pts), 0) / 1000;
    return [
      row('Mapped as', lines.length ? `${String(d.cityKind)}: ${lines.length} mapped line${lines.length > 1 ? 's' : ''} (OSM waterways)` : `${rings.length} patches (OSM water and what only the satellite saw)`),
      lines.length > 0 && row('Length', `${km.toFixed(1)} km`),
      rings.length > 0 && row('Area', `${(rings.reduce((s, r) => s + areaOf(r), 0) / 1e4).toFixed(2)} ha`),
    ];
  }
  if (isCity(e)) {
    return [
      row('Mapped as', `${String(d.cityKind)} (OSM ${String(d.city).replace(/^w/, 'way ').replace(/^r/, 'relation ')})`),
      row('Area', `${(areaOf(q) / 1e4).toFixed(2)} ha${cityEdited(e) ? ', reshaped' : ', as mapped'}`),
    ];
  }
  return [row(isRiver(e) ? 'Length' : 'Area', isRiver(e) ? `${Math.round(lengthOf(q))} m` : `${(areaOf(q) / 1e4).toFixed(2)} ha`)];
}

/** a water body's pane: its Features, its Bed, its Water settings, and the Object group */
function bodyPanel(e: EntityBase): Items {
  const own = ownLook(e), kind = kindLook(e), g = host().gpuSea(), gpu = !!g, multi = isMulti(e);
  const setOwn = (o: WaterLookRec, label: string | null) => {
    if (label) useEditor.getState().pushHistory(label);
    const cur = useEditor.getState().entities[e.id], data = { ...cur.data }, r = lookRec(o);
    if (r) data.ocean = r; else delete data.ocean;
    useEditor.getState().updateEntity(e.id, { data });
  };
  /** an amount moved: no step of its own (the slider's drag opened one) */
  const setAmt = (k: 'skyAmt' | 'sunAmt' | 'envAmt', v: number) => setOwn({ ...(ownLook(useEditor.getState().entities[e.id]) ?? {}), [k]: v }, null);
  const bed = (e.data.bed as BodyBed | undefined) ?? kindBed(isCity(e) ? String(e.data.cityKind) : kind);
  const setBed = (k: keyof BodyBed, v: number) => setData(e.id, 'bed', { ...bed, [k]: v });
  const setParam = (id: string, v: Num, isStep: boolean) => {
    const cur = ownLook(useEditor.getState().entities[e.id]) ?? {};
    setOwn({ ...cur, params: { ...(cur.params ?? {}), [id]: v } }, isStep ? `${e.name}: ${id}` : null);
  };
  const params = bodyParams(e), envOk = gpu && (g?.pass.envSteps ?? 0) > 0, envOn = own?.env ?? g?.inland?.env ?? false;
  return [
    group('Features', [
      ...bodySection(e),
      section('Look', [
        select('Preset', own?.preset ?? '', [{ value: '', label: `As its kind (${kind})` }, ...OCEAN_LOOKS], (v) => setOwn({ ...own, preset: v || undefined, params: undefined }, 'Water look'),
          { hint: `A preset sets every number under Water settings, each free to move after. As its kind, it wears the ${kind} look the Water bodies group sets for all of them.` }),
      ]),
      section('Reflections', gpu ? [
        toggle('Sky', own?.sky !== false, (v) => setOwn({ ...own, sky: v ? undefined : false }, 'Water reflects the sky')),
        own?.sky !== false && slider('Sky amount', own?.skyAmt ?? 1, [0, 2, 0.01], (v) => setAmt('skyAmt', v), { history: 'Water: sky amount', hint: 'How much of the sky it mirrors (1: as the water has it).' }),
        toggle('Sun glitter', own?.sun !== false, (v) => setOwn({ ...own, sun: v ? undefined : false }, 'Water reflects the sun')),
        own?.sun !== false && slider('Sun glitter amount', own?.sunAmt ?? 1, [0, 2, 0.01], (v) => setAmt('sunAmt', v), { history: 'Water: sun glitter amount', hint: 'How bright the sun’s glitter on it is (1: as the water has it).' }),
        envOk && toggle('Surroundings (city, land, boats)', envOn, (v) => setOwn({ ...own, env: v }, 'Water reflects its surroundings'),
          { hint: 'What is on screen of the city, the land and the boats, taken in by Fresnel. As the Water bodies group says until set here.' }),
        envOk && envOn && slider('Surroundings amount', own?.envAmt ?? g?.inland?.envAmount ?? 1, [0, 2, 0.01], (v) => setAmt('envAmt', v), { history: 'Water: surroundings amount', hint: 'How much of its surroundings it mirrors (1: as its Fresnel has it).' }),
      ] : [note('Reflections are drawn on High and Ultra; here the terrain paints the water.', { inline: true })]),
      section('Under the water', gpu ? [
        toggle('Underwater view', own?.dive === true, (v) => setOwn({ ...own, dive: v || undefined }, 'Water: underwater view'),
          { hint: "On: the camera may go below its surface, down to its bed (never into the ground), and sees the water from inside. Off: its surface is the camera's floor." }),
      ] : [note('The view from under the water is drawn on High and Ultra.', { inline: true })]),
    ], { tone: 'selection', key: 'features' }),
    !multi && group('Bed', [section('Shape', [
      slider(`Depth (m)${e.data.bed ? ' •' : ''}`, bed.depth, [0.3, 30, 0.1], (v) => setBed('depth', v), { history: 'Water bed depth', hint: 'How deep it is, away from every shore.' }),
      slider('Edge (m)', bed.edge, [0, 100, 0.5], (v) => setBed('edge', v), { history: 'Water bed edge', hint: 'How far out from a shore the water stays shallow.' }),
      slider('Falloff (m)', bed.falloff, [1, 300, 1], (v) => setBed('falloff', v), { history: 'Water bed falloff', hint: 'Over how far past the edge the bed falls to its depth.' }),
      slider('Taper', bed.taper, [0, 1, 0.01], (v) => setBed('taper', v), { history: 'Water bed taper', hint: 'The fall’s shape: 0 drops at the edge and levels out, 0.5 an even slope, 1 slopes gently and then drops.' }),
      !!e.data.bed && button("Back to its kind's bed", () => { const st = useEditor.getState(); st.pushHistory('Water bed as its kind'); const data = { ...st.entities[e.id].data }; delete data.bed; st.updateEntity(e.id, { data }); }),
    ], { hint: isCity(e) ? 'Ground inside it that stands more than a metre above its level is an island: left as it is, no water on it, and its shore counts as a shore.'
      : 'An island: ground inside it raised with the brushes to more than a metre above its level. It is left as it is, with no water on it, and its shore counts as a shore. The rest of the ground inside is dug to the bed.' })],
    { tone: 'selection', key: 'bed' }),
    group('Water settings', oceanSections(params, setParam, e.name, ['Edge', 'Waves', 'Ripples', 'Seen from above', 'Seen from under', 'Above and under', 'Foam']), { tone: 'plain', open: false, key: 'settings' }),
    group('Object', objectRows(e), { key: OBJECT }),
  ];
}

/** the pane of a row of the water module: a body's, or the Sea outline's */
export function waterPanel(e: EntityBase): Items {
  return isSea(e) ? seaOutlinePanel(e) : isBody(e) ? bodyPanel(e) : [];
}
