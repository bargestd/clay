// A city road's Properties (its module: src/editor/modules/cityRoads.tsx; Kobina, 16 Oct 2026: "full roads edit support
// like in flight sim (lane count, width, furniture and their customisations)"), as config (src/editor/ui/panel) in every
// road's compact tabs (./roadTabs.ts; Kobina, 18 Dec 2026: the same settings on every road): Node (the node or junction
// picked: a junction's signals), Road (its carriageway), Surface (its material, wear, dust, details), Markings, Sides
// (kerb, footway and its paving, drain, shoulder, guard rail), Furniture (street lights, palms, roadside trade, bus stops
// and speed ramps at a picked node), and Edits: the road's edits and the bake. It changes the whole road, or the stretch
// between the nodes picked on it (src/editor/roadEdit.ts Scope); what is left "As built" stays as the roads stage lays it
// out. Its look but for the material, its kerbs' section and paint and its footways' paving show at once
// (src/roads/cityLook.ts); every other change waits for the bake (shown as a ghost, or laid out live, until then).
import { useState } from 'react';
import { rampLookItems } from './speedRamp';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { DRAIN_KIND, LANE_W, ROAD_CLASS, lineLength, type RoadSide } from '../../roads/roadIndex';
import { surfaceOfMat } from '../../roads/ways';
import { KIND_OF, MATERIAL_OF, cityLook, citySeed } from '../../roads/cityLook';
import { DEFAULT_PAVERS, MATERIAL_LABELS, type RoadLook } from '../../roads/look';
import { CURB_PAINTS, CURB_PAINT_LABELS, CURB_STYLES, CURB_STYLE_LABELS, FOOTWAY_MATERIALS, type CurbPaint, type CurbStyle, type FootwayMaterial } from '../../roads/sides';
import { paintSection, paverItems, surfaceItems, type LookModel } from './roadLook';
import { roadTabs } from './roadTabs';
import type { LightKind, RoadSideEdit, SideSel } from '../../roads/types';
import { BAKE_STEP, minutesLeft, minutesToRoads, startBake, useBake } from '../bake';
import {
  cannotBreak, cannotDelete, dropNode, editsOf, isEdit, isNodeRow, isSignalRow, nodeEdits, nowNodes, patchScope, pendingCount,
  roadIndex, scopeEdit, scopeFor, setNodeSel, setSignalRow, signalEdit, takeOutNodes, useNodeSel, waysThrough, wholeOf, type EditBody, type Scope,
} from '../roadEdit';
import { isAddedEdit, isJoin, isWayDel } from '../../roads/nodeEdits';
import { breakEnds, selectRoad, signalSites } from '../modules/cityRoads';
import { button, buttons, group, note, row, section, select, slider, sub, tab, toggle, type Items } from '../ui/panel/items';
import { SERVED } from '../../core/served';

const ONEWAY_OPTIONS = [{ value: '', label: 'As built' }, { value: 'one', label: 'One way' }, { value: 'two', label: 'Two way' }];
const KERB_OPTIONS = [{ value: '', label: 'As built' }, { value: '0', label: 'None' }, { value: '1', label: 'Kerb' }, { value: '2', label: 'Painted kerb' }];
const PAVING_OPTIONS = [{ value: '', label: 'As built' }, ...FOOTWAY_MATERIALS.map((k) => ({ value: k, label: MATERIAL_LABELS[k] }))];
const STYLE_OPTIONS = [{ value: '', label: "As the city's" }, ...CURB_STYLES.map((k) => ({ value: k, label: CURB_STYLE_LABELS[k] }))];
const PAINT_OPTIONS = [{ value: '', label: 'As built' }, ...CURB_PAINTS.map((k) => ({ value: k, label: CURB_PAINT_LABELS[k] }))];
const DRAIN_OPTIONS = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'slab', label: 'Covered (slabs)' }, { value: 'open', label: 'Open' }, { value: 'ditch', label: 'Ditch' }];
const ONOFF_OPTIONS = [{ value: '', label: 'As built' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }];
const CENTRE_OPTIONS = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'dash', label: 'Dashed' }, { value: 'solid', label: 'Solid' }];
const LIGHT_OPTIONS: { value: '' | LightKind; label: string }[] = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'single', label: 'Single arm' },
  { value: 'solar', label: 'Solar' }, { value: 'double', label: 'Double arm' }, { value: 'pole', label: 'Utility poles' }];
const SIDE_OPTIONS: { value: SideSel; label: string }[] = [{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }, { value: 'both', label: 'Both' }, { value: 'alt', label: 'Alternating' }];
const PALM_OPTIONS = [{ value: '', label: 'As built (none)' }, { value: 'none', label: 'None' }, { value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }, { value: 'both', label: 'Both' }];
const TRADE_OPTIONS = [{ value: '', label: 'As built' }, { value: 'off', label: 'None' }];
const STOP_SIDES = [{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }];
/** a speed ramp's styles: Ghana's (a paved table, concrete ramps) or an asphalt hump; both come with their signs */
const BUMP_STYLES = [{ value: '', label: 'Speed ramp (paved)' }, { value: 'hump', label: 'Asphalt hump' }];

const r1 = (v: number) => Math.round(v * 10) / 10;

/** the bake: running, done, stopped, or what waits for it */
function bakeItems(b: ReturnType<typeof useBake>): Items {
  const s = b.state, pending = pendingCount();
  const follows = (owed: string[]) => owed.map((k) => BAKE_STEP[k] ?? k).join(', ');
  if (s?.running && s.phase === 'roads') {
    return [note(`Baking: ${BAKE_STEP[s.stage] ?? s.stage} (${s.step + 1} of ${s.steps.length}), ${minutesToRoads(s)} until the roads show. Their ghosts pulse until then; the roads come in by themselves.`, { inline: true })];
  }
  if (s?.running) {
    return [note(`The roads are in the city. Following them now: ${BAKE_STEP[s.stage] ?? s.stage} (${s.step + 1} of ${s.steps.length}), ${minutesLeft(s)}; the walls come in by themselves, the traffic drives the new roads after a page reload.`, { inline: true })];
  }
  if (s && s.ok === false) return [note(`The last bake stopped: ${s.error}. ${s.tail.slice(-2).join(' ')}`, { inline: true })];
  if (b.finished && s?.ok && !pending) return [note('Baked: every road edit is in the city. The traffic drives the new roads after a page reload.', { inline: true }), button('Reload', () => location.reload())];
  if (!pending && s?.owed?.length && SERVED) {
    return [note(`Every road edit is in the city; ${follows(s.owed)} still to follow them.`, { inline: true }), button('Finish now', () => { void startBake(); })];
  }
  if (!pending) return [note('Every road edit is in the city.', { inline: true })];
  return [
    note(`${pending} road change${pending === 1 ? '' : 's'} wait${pending === 1 ? 's' : ''} for the bake: shown as ghosts until then. Save bakes them${SERVED ? ' (in the background: they show by themselves in a few minutes)' : ' with the next data run (npm run data -- roads pack)'}.`, { inline: true }),
    SERVED && button('Save and bake now', () => { void import('../actions').then((a) => a.saveAll()); }),
  ];
}

/** the road's (or stretch's) Properties: for a road picked, and for an edit row of one (it reads the store, the nodes
 *  picked and the bake, and holds three choices of its own: its hooks come first, before anything is decided) */
function cityRoadPanel(e: EntityBase): Items {
  useEditor((s) => s.entities);
  const sel = useNodeSel(), bake = useBake();
  const [stopSide, setStopSide] = useState<'l' | 'r'>('l');
  const [shelter, setShelter] = useState(false);
  const [bumpStyle, setBumpStyle] = useState<'' | 'hump'>('');
  const way = Number(e.data.way), rows = roadIndex.byId.get(way) ?? [];
  if (!rows.length) return [note(`This road is not in the editor's road index${roadIndex.loaded ? '' : ' yet (it is loading)'}.`, { inline: true })];
  const sc: Scope = scopeFor(e), ed = scopeEdit(sc), r = (ed?.data.r ?? {}) as Partial<EditBody>;
  const w = rows.find((x) => x.t0 <= sc.t0 + 1e-6 && x.t1 >= sc.t1 - 1e-6) ?? rows[0];
  const ns = nowNodes(way), q = ns.map((n) => [n.x, n.y] as [number, number]), len = lineLength(q);
  const stretch = sc.n0 !== undefined || sc.t0 > 1e-6 || sc.t1 < 1 - 1e-6;
  const nodes = roadIndex.hasNodes;
  // writes: a discrete change is its own undo step; a slider's drag has pushed its step already
  const set = (label: string, f: (b: EditBody) => EditBody) => patchScope(sc, f, label);
  const slide = (f: (b: EditBody) => EditBody) => patchScope(sc, f, null);

  // ---- the carriageway
  const w0 = w.width, lanes0 = w.lanes, laneW = lanes0 > 0 ? w0 / lanes0 : LANE_W(w.cls);
  const width = r.width ?? w0, lanes = r.lanes ?? lanes0;
  const hidden = !!ed && !ed.visible;
  const paved = (r.surface ?? surfaceOfMat(w.mat)) !== 'dirt' && (r.surface ?? surfaceOfMat(w.mat)) !== 'gravel';

  // ---- its look: as the city has it, the whole road's edit under a stretch's, what is set here
  const mid = q[q.length >> 1] ?? [0, 0];
  const under = stretch ? ((scopeEdit(wholeOf(way))?.data.r ?? {}) as Partial<EditBody>) : {};
  const own: Partial<RoadLook> = { ...r.look, ...(r.surface ? { material: MATERIAL_OF[r.surface] } : {}) };
  const base = { ...cityLook(w.cls, mid[0], mid[1], citySeed(way), MATERIAL_OF[under.surface ?? surfaceOfMat(w.mat)]), ...under.look };
  const look: LookModel = {
    look: { ...base, ...own }, own, shoulder: true, median: w.oneway, built: true,
    set: (p, label) => {
      const { material, ...rest } = p;
      patchScope(sc, (b) => ({ ...b, ...(material ? { surface: KIND_OF[material] } : {}), ...(Object.keys(rest).length ? { look: { ...b.look, ...rest } } : {}) }), label);
    },
    reset: {
      label: stretch ? 'As the rest of the road' : 'As built', title: 'Nothing set of its look here',
      run: () => set('Road look reset', (b) => ({ ...b, look: undefined, surface: undefined })),
    },
    first: [r.surface !== undefined && r.surface !== surfaceOfMat(w.mat) && note(`Built as ${MATERIAL_LABELS[MATERIAL_OF[surfaceOfMat(w.mat)]].toLowerCase()}: the new material goes into the city with the next bake. Everything else of the look shows at once.`, { inline: true })],
  };

  // ---- the sides: what a side has (both: the left's shown), as set or as built
  const built = (k: 'l' | 'r'): RoadSide | null => w.sides ? w.sides[k === 'l' ? 0 : 1] : null;
  const citySide = (target: 'l' | 'r' | 'both'): Items => {
    const shownSide = target === 'r' ? 'r' : 'l';
    const sideEd: RoadSideEdit = r.sides?.[shownSide] ?? {}, sideB = built(shownSide);
    const patchSide = (label: string | null, p: Partial<RoadSideEdit>) => {
      const f = (b: EditBody): EditBody => {
        const sides = { l: { ...(b.sides?.l ?? {}) }, r: { ...(b.sides?.r ?? {}) } };
        for (const t of target === 'both' ? (['l', 'r'] as const) : [target]) Object.assign(sides[t], p);
        return { ...b, sides };
      };
      if (label) set(label, f); else slide(f);
    };
    const walk = sideEd.walk ?? sideB?.walk ?? 0, drainW = sideEd.drainW ?? (sideB && sideB.drainW > 0 ? sideB.drainW : 0.7), shoulder = sideEd.shoulder ?? sideB?.shoulder ?? 0;
    const pavers = sideEd.pavers ?? DEFAULT_PAVERS;
    return [
      target === 'both' && JSON.stringify(r.sides?.l ?? {}) !== JSON.stringify(r.sides?.r ?? {})
        && note('The two sides are set differently: this shows the left side, and what is changed here is set on both.', { tone: 'warn', inline: true }),
      note(sideB
        ? `As built (${shownSide === 'l' ? 'left' : 'right'}): ${['no kerb', 'kerb', 'painted kerb'][sideB.kerb] ?? 'kerb'}, ${sideB.walk > 0 ? `a ${r1(sideB.walk)} m footway` : 'no footway'}, ${sideB.drain ? `${DRAIN_KIND[sideB.drain]} drain` : 'no drain'}${sideB.shoulder > 0 ? `, ${r1(sideB.shoulder)} m shoulder` : ''}.`
        : 'The index does not say how it was built here (it is read again after the next bake).', { inline: true }),
      target === 'both' && button('▤ Kerb & footway both sides', () => patchSide('Kerb and footway', { kerb: 1, walk: 2.4 }), { title: 'Kerbs and 2.4 m footways on both sides' }),
      (target === 'both' ? r.sides : r.sides?.[target]) && button(target === 'both' ? '✕ Both sides as built' : '✕ This side as built',
        () => set('Sides as built', (b) => ({ ...b, sides: target === 'both' ? undefined : { ...b.sides, [target]: undefined } }))),
      section('Kerb', [
        select('Kerb', sideEd.kerb === undefined ? '' : String(sideEd.kerb), KERB_OPTIONS, (v) => patchSide('Kerb', { kerb: v === '' ? undefined : Number(v) as 0 | 1 | 2 })),
        select('Section', sideEd.kerbStyle ?? '', STYLE_OPTIONS, (v) => patchSide('Kerb section', { kerbStyle: (v || undefined) as CurbStyle | undefined })),
        select('Paint', sideEd.kerbPaint ?? '', PAINT_OPTIONS, (v) => patchSide('Kerb paint', { kerbPaint: (v || undefined) as CurbPaint | undefined })),
      ], { key: 'kerb' }),
      section('Footway', [
        slider('Width (m)', r1(walk), [0, 6, 0.1], (v) => patchSide(null, { walk: v }), { history: 'Footway width' }),
        select('Paving', sideEd.walkMat ?? '', PAVING_OPTIONS, (v) => patchSide('Footway paving', { walkMat: (v || undefined) as FootwayMaterial | undefined })),
        ...(sideEd.walkMat === 'pavers' ? paverItems(pavers, (p, label) => patchSide(label, { pavers: { ...pavers, ...p } }), 'Footway') : []),
      ], { key: 'footway' }),
      section('Drain', [
        select('Kind', sideEd.drain ?? '', DRAIN_OPTIONS, (v) => patchSide('Drain', { drain: (v || undefined) as RoadSideEdit['drain'] })),
        (sideEd.drain ?? DRAIN_KIND[sideB?.drain ?? 0]) !== 'none'
          && slider('Width (m)', r1(drainW), [0.3, 1.6, 0.05], (v) => patchSide(null, { drainW: v }), { history: 'Drain width', key: 'drainW' }),
      ], { key: 'drain' }),
      section('Shoulder and guard rail', [
        slider('Shoulder (m)', r1(shoulder), [0, 3, 0.1], (v) => patchSide(null, { shoulder: v }), { history: 'Shoulder' }),
        select('Guard rail', sideEd.guard === undefined ? '' : sideEd.guard ? 'on' : 'off', ONOFF_OPTIONS,
          (v) => patchSide('Guardrail', { guard: v === '' ? undefined : v === 'on' })),
      ], { key: 'shoulder' }),
    ];
  };

  // ---- the node picked alone, and the junction it may be
  const one = sel.way === way && sel.ids.length === 1 ? ns.find((n) => n.id === sel.ids[0]) ?? null : null;
  const through = one ? waysThrough(one.id).length : 0, breaks = one ? !cannotBreak(way, one) : false;
  const sig = one ? signalEdit(one.id) : undefined;
  const near = one ? signalSites()?.some((s) => Math.hypot(s.x - one.x, s.y - one.y) < s.r + 15) ?? null : null;
  // (this road's: its nodes moved or taken out, those added to it or taken out of it alone; not another road's taking
  // out of a junction they share)
  const mine = nodeEdits().filter((n) => n.way === way || (n.way === undefined && (ns.some((m) => m.id === n.id) || roadIndex.wayNodes(way).some((m) => m.id === n.id))));

  // ---- bus stops and bumps: kept in the whole road's edit
  const wholeEd = scopeEdit(wholeOf(way)), wr = (wholeEd?.data.r ?? {}) as Partial<EditBody>;
  const stops = wr.stops ?? [], bumps = wr.bumps ?? [];
  const edits = editsOf(way);

  return roadTabs({
    name: e.name,
    node: one && group(through >= 2 ? 'Junction picked' : 'Node picked', [
      section(through >= 2 ? 'Junction' : 'Node', [
        row('Node', `${one.added ? 'added in the editor' : `OSM node ${one.id}`}${one.moved ? ', moved' : ''}${one.joined ? ', joined in the editor' : ''}${through >= 2 ? ` · ${through} roads meet here` : ''}`),
        through >= 2 && select('Traffic signals', sig ? (sig.off ? 'off' : 'on') : '', ONOFF_OPTIONS,
          (v) => { useEditor.getState().pushHistory('Junction signals'); setSignalRow(one.id, v === '' ? null : v === 'on'); },
          { hint: !sig && near !== null ? `As built: ${near ? 'signals' : 'no signals'}.` : undefined }),
        one.moved && button('Put the node back', () => { useEditor.getState().pushHistory('Put road node back'); dropNode(one.id); }),
        breaks && button('⇤ Break away from the junction', () => breakEnds(way, [one.id]),
          { title: 'This road ends on its own, pulled back off the other roads; the other roads keep the junction (Ctrl/⌘ K does it too)' }),
        !cannotDelete(way, one) && button(through >= 2 ? '✕ Take the node out of this road' : '✕ Take the node out', () => takeOutNodes(way, [one.id]),
          { title: through >= 2 ? 'This road no longer goes through it; the other roads there keep it (Delete or Backspace does it too)' : 'Delete or Backspace does it too' }),
      ], { key: 'node' }),
    ], { tone: 'selection', key: 'node' }),
    road: [
      section(stretch ? 'Stretch' : 'Road', [
        row('Name', w.name ?? '—'),
        row('Kind', `${ROAD_CLASS[w.cls] ?? 'Road'}${w.oneway ? ', one way' : ''}${w.bridge ? ', on a bridge' : ''}`),
        row('Length', `${Math.round(len)} m · ${ns.length} nodes · OSM way ${way}`),
        row('Editing', stretch ? `the stretch ${Math.round(sc.t0 * len)}–${Math.round(sc.t1 * len)} m (${Math.round((sc.t1 - sc.t0) * len)} m)` : 'the whole road'),
        stretch && button('Edit the whole road', () => { setNodeSel({ way, ids: [], anchor: null }); if (isEdit(e)) selectRoad(way); }),
        note(nodes
          ? 'Drag a node to move it (a junction\'s larger node moves every road there). Let go of the road\'s end on another road to place it there: the bake makes the junction (a T, a V, a +) and that road is not changed; a T\'s stem end slides along the road it meets. Ctrl/⌘ K breaks a picked end away from its junction. Double-click the road to add a node, a node to take it out. Click a node, then Shift-click another, to edit only the stretch between them (picked nodes turn green). Left and right are as you go the way the arrows on the road point.'
          : 'This road index has no node ids (an old ways-edit.json): run tools/editor/edit_index.py to edit nodes.', { tone: 'tip' }),
      ], { key: 'road' }),
      section('Carriageway', [
        slider('Lanes', lanes, [1, 8, 1], (v) => slide((b) => ({ ...b, lanes: v, ...(b.width === undefined ? { width: r1(v * laneW) } : {}) })), { history: 'Road lanes' }),
        slider('Width (m)', r1(width), [2, 40, 0.1], (v) => slide((b) => ({ ...b, width: v })),
          { history: 'Road width', hint: `${lanes} × ${r1(width / Math.max(1, lanes))} m lanes${r.width !== undefined || r.lanes !== undefined ? '' : ' (as built)'}` }),
        (r.width !== undefined || r.lanes !== undefined) && button(`As built (${r1(w0)} m, ${lanes0} lane${lanes0 === 1 ? '' : 's'})`, () => set('Road width', (b) => ({ ...b, width: undefined, lanes: undefined }))),
        select('Direction', r.oneway === undefined ? '' : r.oneway ? 'one' : 'two', ONEWAY_OPTIONS, (v) => set('One way', (b) => ({ ...b, oneway: v === '' ? undefined : v === 'one' }))),
        toggle('Taken out', hidden, (v) => {
          set(v ? 'Take road out' : 'Put road back', (b) => b);
          const now = scopeEdit(sc);
          if (now) useEditor.getState().updateEntity(now.id, { visible: !v });
        }),
      ]),
    ],
    surface: surfaceItems(look),
    markings: [
      section('Lines', [
        select('Centre line', r.marks?.centre ?? '', CENTRE_OPTIONS, (v) => set('Centre line', (b) => ({ ...b, marks: { ...b.marks, centre: (v || undefined) as 'none' | 'dash' | 'solid' | undefined } }))),
        select('Lane lines', r.marks?.lanes === undefined ? '' : r.marks.lanes ? 'on' : 'off', ONOFF_OPTIONS,
          (v) => set('Lane lines', (b) => ({ ...b, marks: { ...b.marks, lanes: v === '' ? undefined : v === 'on' } }))),
        select('Edge lines', r.marks?.edges === undefined ? '' : r.marks.edges ? 'on' : 'off', ONOFF_OPTIONS,
          (v) => set('Edge lines', (b) => ({ ...b, marks: { ...b.marks, edges: v === '' ? undefined : v === 'on' } }))),
      ], { key: 'lines' }),
      paintSection(look),
    ],
    sides: {
      both: citySide('both'), l: citySide('l'), r: citySide('r'),
      note: [
        !paved && note('Kerbs and markings are laid on paved roads only: set a paved material in the Surface tab for them to show.', { tone: 'warn', inline: true }),
      ],
    },
    furniture: [
      section('Street lights', [
        select('Lights', r.lights?.kind ?? '', LIGHT_OPTIONS,
          (v) => set('Street lights', (b) => ({ ...b, lights: v === '' ? undefined : { kind: v as LightKind, side: b.lights?.side ?? (w.oneway ? 'l' : 'alt'), spacing: b.lights?.spacing ?? (v === 'pole' ? 38 : 34) } })),
          { hint: r.lights ? undefined : `As built: ${w.lit ? 'street lights every 34 m or so' : 'utility poles on the built-up streets'}.` }),
        ...(r.lights && r.lights.kind !== 'none' ? [
          select('Side', r.lights.side, SIDE_OPTIONS, (v) => set('Street lights', (b) => ({ ...b, lights: { ...b.lights!, side: v as SideSel } }))),
          slider('Spacing (m)', r.lights.spacing, [12, 80, 1], (v) => slide((b) => ({ ...b, lights: { ...b.lights!, spacing: v } })), { history: 'Light spacing' }),
          note('A light (or pole) that would stand in a building or on another road is left out, as the city\'s own are.'),
        ] : []),
        slider('Working', look.look.lamps, [0, 1, 0.05], (v) => look.set({ lamps: v }, null), { history: 'Working street lights',
          hint: 'How many of its street lights come on at night; the same ones stay dark. One lamp is set in its own Properties' }),
      ]),
      section('Palms', [
        select('Palms', r.trees?.side ?? '', PALM_OPTIONS,
          (v) => set('Palms', (b) => ({ ...b, trees: v === '' ? undefined : { side: v as 'none' | 'l' | 'r' | 'both', spacing: b.trees?.spacing ?? 12, size: b.trees?.size ?? 1 } }))),
        ...(r.trees && r.trees.side !== 'none' ? [
          slider('Spacing (m)', r.trees.spacing, [5, 40, 0.5], (v) => slide((b) => ({ ...b, trees: { ...b.trees!, spacing: v } })), { history: 'Palm spacing' }),
          slider('Size', r.trees.size ?? 1, [0.8, 1.2, 0.05], (v) => slide((b) => ({ ...b, trees: { ...b.trees!, size: v } })), { history: 'Palm size' }),
        ] : []),
      ]),
      section('Roadside trade', [
        select('Stalls and kiosks', r.trade === false ? 'off' : '', TRADE_OPTIONS, (v) => set('Roadside stalls', (b) => ({ ...b, trade: v === 'off' ? false : undefined }))),
        select('Billboards', r.boards === false ? 'off' : '', TRADE_OPTIONS, (v) => set('Billboards', (b) => ({ ...b, boards: v === 'off' ? false : undefined }))),
      ]),
      // (the whole road's, whichever stretch is picked)
      section('Bus stops and speed ramps', [
        sub('At the node picked', [
          select('Stop side', stopSide, STOP_SIDES, (v) => setStopSide(v as 'l' | 'r')),
          toggle('Shelter', shelter, setShelter),
          button(one ? '⏹ Bus stop at the node picked' : '⏹ Pick a node first',
            () => { if (one) patchScope(wholeOf(way), (b) => ({ ...b, stops: [...(b.stops ?? []), { x: +one.x.toFixed(2), y: +one.y.toFixed(2), side: stopSide, shelter }] }), 'Bus stop'); },
            { title: 'A bus stop beside the road at the node picked' }),
          select('Ramp style', bumpStyle, BUMP_STYLES, (v) => setBumpStyle(v as '' | 'hump')),
          button(one ? '▬ Speed ramp at the node picked' : '▬ Pick a node first',
            () => { if (one) patchScope(wholeOf(way), (b) => ({ ...b, bumps: [...(b.bumps ?? []), { x: +one.x.toFixed(2), y: +one.y.toFixed(2), ...(bumpStyle ? { style: bumpStyle } : {}) }] }), 'Speed ramp'); },
            { title: 'A speed ramp across the road at the node picked, kerb to kerb, with a warning sign each way' }),
        ]),
        stops.length > 0 && sub('On this road', [
          ...stops.map((st, i) => button(`✕ Bus stop ${i + 1} · ${st.side === 'l' ? 'left' : 'right'}${st.shelter ? ' · shelter' : ''}`,
            () => patchScope(wholeOf(way), (b) => ({ ...b, stops: (b.stops ?? []).filter((_, k) => k !== i) }), 'Remove bus stop'), { title: 'Remove this stop', key: `s${i}` })),
        ]),
        // (each ramp's own look: its height, top width, steepness, width across; read by the road worker, no bake)
        ...bumps.map((bp, i) => sub(`Speed ramp ${i + 1} · ${bp.style === 'hump' ? 'asphalt hump' : 'paved'}`, [
          ...rampLookItems(bp, bp.style === 'hump', (patch, label) => patchScope(wholeOf(way),
            (b) => ({ ...b, bumps: (b.bumps ?? []).map((x, k) => (k === i ? { ...x, ...patch } : x)) }), label), `bump${i}`),
          button('✕ Remove this ramp', () => patchScope(wholeOf(way), (b) => ({ ...b, bumps: (b.bumps ?? []).filter((_x, k) => k !== i) }), 'Remove speed ramp'),
            { title: 'Remove this ramp and its signs', key: `b${i}` }),
        ], { key: `ramp${i}` })),
      ], { key: 'stops' }),
    ],
    more: [
      // the road's edits (its nodes, its rows) and the bake that puts every one into the city
      tab('edits', 'Edits', [group('Edits and bake', [
      mine.length > 0 && section('Nodes', [
        note(`${mine.filter((n) => !n.del && !isAddedEdit(n) && !isJoin(n)).length} moved, ${mine.filter(isAddedEdit).length} added, ${mine.filter((n) => n.del).length} taken out${mine.some(isJoin) ? `, ${mine.filter(isJoin).length} joined` : ''}.`, { inline: true }),
        button("Put this road's nodes back", () => { useEditor.getState().pushHistory('Road nodes back'); for (const n of mine) dropNode(n.id, isWayDel(n) || isJoin(n) ? n.way : undefined); setNodeSel({ way, ids: [], anchor: null }); }),
      ]),
      edits.length > 0 && section('Edits of this road', edits.map((x) => {
        const b = x.data.r as EditBody, cur = x.id === ed?.id;
        return {
          ...buttons(
            button(`${b.n0 === undefined && b.t0 <= 1e-6 && b.t1 >= 1 - 1e-6 ? 'The whole road' : `${Math.round(b.t0 * len)}–${Math.round(b.t1 * len)} m`}${x.visible ? '' : ' (taken out)'}`,
              () => useEditor.getState().select([x.id]), { active: cur }),
            button('✕', () => useEditor.getState().removeEntities([x.id]), { title: 'Undo this edit (the road as built here)' }),
          ),
          key: x.id,
        };
      }), { open: false }),
      section('Bake', bakeItems(bake)),
    ], { tone: 'plain', key: 'edits' })], { title: "What was changed on this road, and the bake that puts it into the city" }),
    ],
  });
}

/** the module's pane: a road picked or an edit row of one (a node's or a signal's row shows nothing: its road's pane is
 *  where it is changed) */
export function cityRoadsPanel(e: EntityBase): Items {
  return isNodeRow(e) || isSignalRow(e) ? [] : cityRoadPanel(e);
}
