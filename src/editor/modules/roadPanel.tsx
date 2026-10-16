// A city road's Properties (Kobina, 16 Oct 2026: "full roads edit support like in flight sim (lane count, width,
// furniture and their customisations)"), laid out as Clay's road panel is (src/editor/vendor/sculptor/modules/roads/
// RoadsPanel.tsx): the carriageway, its sides (kerb, footway and its paving, drain, shoulder, guardrail), markings,
// street lights, palms, roadside trade, bus stops and speed bumps at a picked node, and a picked junction's signals. It
// changes the whole road, or the stretch between the nodes picked on it (src/editor/roadEdit.ts Scope); what is left
// "As built" stays as the roads stage lays it out. Every change waits for the bake (shown as a ghost until then).
import { useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { Btn, InfoCard, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity } from '../accra';
import { Note, Row } from '../ui/props';
import { DRAIN_KIND, LANE_W, ROAD_CLASS, lineLength, type RoadSide } from '../roadIndex';
import { DATA_ROOT } from '../../data/manifest';
import { SURFACES, surfaceOfMat } from '../../roads/ways';
import type { LightKind, RoadSideEdit, SideSel } from '../../roads/types';
import { minutesLeft, useBake } from '../bake';
import {
  cannotDelete, deleteNode, dropNode, editsOf, isEdit, isJunction, nodeEdits, nowNodes, patchScope, pendingCount, roadIndex,
  scopeEdit, scopeFor, setNodeSel, setSignalRow, signalEdit, useNodeSel, wholeOf, type EditBody, type Scope,
} from '../roadEdit';

const SURFACE_OPTIONS = [{ value: '', label: 'As built' }, ...SURFACES.map((x) => ({ value: x.k, label: x.label })), { value: 'pavers', label: 'Pavers' }];
const ONEWAY_OPTIONS = [{ value: '', label: 'As built' }, { value: 'one', label: 'One way' }, { value: 'two', label: 'Two way' }];
const KERB_OPTIONS = [{ value: '', label: 'As built' }, { value: '0', label: 'None' }, { value: '1', label: 'Kerb' }, { value: '2', label: 'Painted kerb' }];
const PAVING_OPTIONS = [{ value: '', label: 'As built' }, { value: 'pavers', label: 'Pavers' }, { value: 'concrete', label: 'Concrete' }];
const DRAIN_OPTIONS = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'slab', label: 'Covered (slabs)' }, { value: 'open', label: 'Open' }, { value: 'ditch', label: 'Ditch' }];
const ONOFF_OPTIONS = [{ value: '', label: 'As built' }, { value: 'on', label: 'On' }, { value: 'off', label: 'Off' }];
const CENTRE_OPTIONS = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'dash', label: 'Dashed' }, { value: 'solid', label: 'Solid' }];
const LIGHT_OPTIONS: { value: '' | LightKind; label: string }[] = [{ value: '', label: 'As built' }, { value: 'none', label: 'None' }, { value: 'single', label: 'Single arm' },
  { value: 'solar', label: 'Solar' }, { value: 'double', label: 'Double arm' }, { value: 'pole', label: 'Utility poles' }];
const SIDE_OPTIONS: { value: SideSel; label: string }[] = [{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }, { value: 'both', label: 'Both' }, { value: 'alt', label: 'Alternating' }];
const PALM_OPTIONS = [{ value: '', label: 'As built (none)' }, { value: 'none', label: 'None' }, { value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }, { value: 'both', label: 'Both' }];
const TRADE_OPTIONS = [{ value: '', label: 'As built' }, { value: 'off', label: 'None' }];
const EDIT_SIDES = [{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }, { value: 'both', label: 'Both sides' }];

const r1 = (v: number) => Math.round(v * 10) / 10;

/** the city's signal sites, read once (to say whether a junction has signals as built) */
let sites: { x: number; y: number; r: number }[] | null = null;
let sitesAsked = false;
function signalSites(): { x: number; y: number; r: number }[] | null {
  if (!sitesAsked) {
    sitesAsked = true;
    void fetch(`${DATA_ROOT}signals.json`).then((r) => r.json()).then((d: { sites: { x: number; y: number; r: number }[] }) => {
      sites = d.sites.map((s) => ({ x: s.x, y: s.y, r: s.r }));
    }).catch(() => { sites = []; });
  }
  return sites;
}

/** the road picked as a row (made if it is not one yet) and selected */
function selectRoad(way: number): void {
  const id = `rway:${way}`, w = roadIndex.byId.get(way)?.[0];
  if (!w) return;
  useEditor.setState((st) => st.entities[id] ? {} : {
    entities: { ...st.entities, [id]: entity({ id, name: w.name ?? `${ROAD_CLASS[w.cls] ?? 'Road'} ${way}`, kind: 'roadedit', parentId: 'g:streets', data: { picked: true, way, t: 0.5, transient: true } }) },
  });
  useEditor.getState().select([id]);
}

function BakeLine() {
  const b = useBake(), s = b.state;
  const pending = pendingCount();
  if (s?.running) {
    return <Note>Baking: {s.stage} ({s.step + 1} of {s.steps.length}), {minutesLeft(s)}. The ghosts pulse until it is done; a reload then shows the roads as built.</Note>;
  }
  if (b.finished && s?.ok) return (<><Note>Baked. Reload to see the roads as the city's own.</Note><Btn onClick={() => location.reload()}>Reload</Btn></>);
  if (s && s.ok === false) return <Note>The last bake stopped: {s.error}. {s.tail.slice(-2).join(' ')}</Note>;
  if (!pending) return <Note>Every road edit is in the city.</Note>;
  return (
    <>
      <Note>{pending} road change{pending === 1 ? '' : 's'} wait{pending === 1 ? 's' : ''} for the bake: shown as ghosts until then. Save bakes them{import.meta.env.DEV ? ' (in the background, minutes)' : ' with the next data run (npm run data -- roads pack)'}.</Note>
      {import.meta.env.DEV && <Btn onClick={() => { void import('../actions').then((a) => a.saveAll()); }}>Save and bake now</Btn>}
    </>
  );
}

/** the road's (or stretch's) Properties: for a road picked, and for an edit row of one */
export function RoadPanel({ entity: e }: { entity: EntityBase }) {
  useEditor((s) => s.entities);
  const sel = useNodeSel();
  useBake();
  const [sideSel, setSideSel] = useState<'l' | 'r' | 'both'>('both');
  const [stopSide, setStopSide] = useState<'l' | 'r'>('l');
  const [shelter, setShelter] = useState(false);
  const way = Number(e.data.way), rows = roadIndex.byId.get(way) ?? [];
  if (!rows.length) return <Note>This road is not in the editor's road index{roadIndex.loaded ? '' : ' yet (it is loading)'}.</Note>;
  const sc: Scope = scopeFor(e), ed = scopeEdit(sc), r = (ed?.data.r ?? {}) as Partial<EditBody>;
  const row = rows.find((w) => w.t0 <= sc.t0 + 1e-6 && w.t1 >= sc.t1 - 1e-6) ?? rows[0];
  const ns = nowNodes(way), q = ns.map((n) => [n.x, n.y] as [number, number]), len = lineLength(q);
  const stretch = sc.n0 !== undefined || sc.t0 > 1e-6 || sc.t1 < 1 - 1e-6;
  const nodes = roadIndex.hasNodes;
  // writes: a discrete change is its own undo step; a slider's drag has pushed its step already
  const set = (label: string, f: (b: EditBody) => EditBody) => patchScope(sc, f, label);
  const slide = (f: (b: EditBody) => EditBody) => patchScope(sc, f, null);

  // ---- the carriageway
  const w0 = row.width, lanes0 = row.lanes, laneW = lanes0 > 0 ? w0 / lanes0 : LANE_W(row.cls);
  const width = r.width ?? w0, lanes = r.lanes ?? lanes0;
  const hidden = !!ed && !ed.visible;
  const paved = (r.surface ?? surfaceOfMat(row.mat)) !== 'dirt' && (r.surface ?? surfaceOfMat(row.mat)) !== 'gravel';

  // ---- the sides: what the picked side has (Both: the left's), as set or as built
  const built = (k: 'l' | 'r'): RoadSide | null => row.sides ? row.sides[k === 'l' ? 0 : 1] : null;
  const shownSide = sideSel === 'r' ? 'r' : 'l';
  const sideEd: RoadSideEdit = r.sides?.[shownSide] ?? {}, sideB = built(shownSide);
  const patchSide = (label: string | null, k: keyof RoadSideEdit, v: unknown) => {
    const f = (b: EditBody): EditBody => {
      const sides = { l: { ...(b.sides?.l ?? {}) }, r: { ...(b.sides?.r ?? {}) } };
      for (const t of sideSel === 'both' ? (['l', 'r'] as const) : [sideSel]) (sides[t] as Record<string, unknown>)[k] = v;
      return { ...b, sides };
    };
    if (label) set(label, f); else slide(f);
  };
  const walk = sideEd.walk ?? sideB?.walk ?? 0, drainW = sideEd.drainW ?? (sideB && sideB.drainW > 0 ? sideB.drainW : 0.7), shoulder = sideEd.shoulder ?? sideB?.shoulder ?? 0;

  // ---- the node picked alone, and the junction it may be
  const one = sel.way === way && sel.ids.length === 1 ? ns.find((n) => n.id === sel.ids[0]) ?? null : null;
  const through = one ? roadIndex.waysOf(one.id).length : 0;
  const sig = one ? signalEdit(one.id) : undefined;
  const near = one ? signalSites()?.some((s) => Math.hypot(s.x - one.x, s.y - one.y) < s.r + 15) ?? null : null;
  const mine = nodeEdits().filter((n) => n.way === way || ns.some((m) => m.id === n.id) || roadIndex.wayNodes(way).some((m) => m.id === n.id));

  // ---- bus stops and bumps: kept in the whole road's edit
  const wholeEd = scopeEdit(wholeOf(way)), wr = (wholeEd?.data.r ?? {}) as Partial<EditBody>;

  return (
    <>
      <Section title={stretch ? 'Stretch' : 'Road'}>
        <Row label="Name">{row.name ?? '—'}</Row>
        <Row label="Kind">{ROAD_CLASS[row.cls] ?? 'Road'}{row.oneway ? ', one way' : ''}{row.bridge ? ', on a bridge' : ''}</Row>
        <Row label="Length">{Math.round(len)} m · {ns.length} nodes · OSM way {way}</Row>
        {stretch ? (
          <>
            <Row label="Editing">the stretch {Math.round(sc.t0 * len)}–{Math.round(sc.t1 * len)} m ({Math.round((sc.t1 - sc.t0) * len)} m)</Row>
            <Btn onClick={() => { setNodeSel({ way, ids: [], anchor: null }); if (isEdit(e)) selectRoad(way); }}>Edit the whole road</Btn>
          </>
        ) : <Row label="Editing">the whole road</Row>}
        <InfoCard tone="tip">{nodes
          ? 'Drag a node to move it (a junction\'s larger node moves every road there). Double-click the road to add a node, a node to take it out. Click a node, then Shift-click another, to edit only the stretch between them (picked nodes turn green). Left and right are as you go the way the arrows on the road point.'
          : 'This road index has no node ids (an old ways-edit.json): run tools/editor/edit_index.py to edit nodes.'}</InfoCard>
      </Section>

      <Section title="Carriageway">
        <HistorySlider label="Lanes" history="Road lanes" value={lanes} min={1} max={8} step={1}
          onChange={(v) => slide((b) => ({ ...b, lanes: v, ...(b.width === undefined ? { width: r1(v * laneW) } : {}) }))} />
        <HistorySlider label="Width (m)" history="Road width" value={r1(width)} min={2} max={40} step={0.1} onChange={(v) => slide((b) => ({ ...b, width: v }))} />
        <Note>{lanes} × {r1(width / Math.max(1, lanes))} m lanes{r.width !== undefined || r.lanes !== undefined ? '' : ' (as built)'}</Note>
        {(r.width !== undefined || r.lanes !== undefined) && <Btn onClick={() => set('Road width', (b) => ({ ...b, width: undefined, lanes: undefined }))}>As built ({r1(w0)} m, {lanes0} lane{lanes0 === 1 ? '' : 's'})</Btn>}
        <Select label="Direction" value={r.oneway === undefined ? '' : r.oneway ? 'one' : 'two'} options={ONEWAY_OPTIONS}
          onChange={(v) => set('One way', (b) => ({ ...b, oneway: v === '' ? undefined : v === 'one' }))} />
        <Select label="Surface" value={r.surface ?? ''} options={SURFACE_OPTIONS} onChange={(v) => set('Road surface', (b) => ({ ...b, surface: (v || undefined) as EditBody['surface'] }))} />
        <Note>As built: {SURFACES.find((x) => x.k === surfaceOfMat(row.mat))?.label ?? surfaceOfMat(row.mat)}</Note>
        <Toggle label="Taken out" value={hidden} onChange={(v) => {
          set(v ? 'Take road out' : 'Put road back', (b) => b);
          const now = scopeEdit(sc);
          if (now) useEditor.getState().updateEntity(now.id, { visible: !v });
        }} />
      </Section>

      <Section title="Sides">
        <Select label="Side" value={sideSel} options={EDIT_SIDES} onChange={(v) => setSideSel(v as 'l' | 'r' | 'both')} />
        <Select label="Kerb" value={sideEd.kerb === undefined ? '' : String(sideEd.kerb)} options={KERB_OPTIONS}
          onChange={(v) => patchSide('Kerb', 'kerb', v === '' ? undefined : Number(v))} />
        <HistorySlider label="Footway (m)" history="Footway width" value={r1(walk)} min={0} max={6} step={0.1} onChange={(v) => patchSide(null, 'walk', v)} />
        <Select label="Footway paving" value={sideEd.walkMat ?? ''} options={PAVING_OPTIONS} onChange={(v) => patchSide('Footway paving', 'walkMat', v || undefined)} />
        <Select label="Drain" value={sideEd.drain ?? ''} options={DRAIN_OPTIONS} onChange={(v) => patchSide('Drain', 'drain', v || undefined)} />
        {(sideEd.drain ?? DRAIN_KIND[sideB?.drain ?? 0]) !== 'none' && (
          <HistorySlider label="Drain width (m)" history="Drain width" value={r1(drainW)} min={0.3} max={1.6} step={0.05} onChange={(v) => patchSide(null, 'drainW', v)} />
        )}
        <HistorySlider label="Shoulder (m)" history="Shoulder" value={r1(shoulder)} min={0} max={3} step={0.1} onChange={(v) => patchSide(null, 'shoulder', v)} />
        <Select label="Guardrail" value={sideEd.guard === undefined ? '' : sideEd.guard ? 'on' : 'off'} options={ONOFF_OPTIONS}
          onChange={(v) => patchSide('Guardrail', 'guard', v === '' ? undefined : v === 'on')} />
        <Note>{sideB
          ? `As built (${shownSide === 'l' ? 'left' : 'right'}): ${['no kerb', 'kerb', 'painted kerb'][sideB.kerb] ?? 'kerb'}, ${sideB.walk > 0 ? `a ${r1(sideB.walk)} m footway` : 'no footway'}, ${sideB.drain ? `${DRAIN_KIND[sideB.drain]} drain` : 'no drain'}${sideB.shoulder > 0 ? `, ${r1(sideB.shoulder)} m shoulder` : ''}.`
          : 'The index does not say how it was built here (it is read again after the next bake).'}</Note>
        {!paved && <Note>Kerbs and markings are laid on paved roads only: set a paved surface above for them to show.</Note>}
        <Btn onClick={() => set('Kerb and footway', (b) => ({ ...b, sides: { l: { ...b.sides?.l, kerb: 1, walk: 2.4 }, r: { ...b.sides?.r, kerb: 1, walk: 2.4 } } }))} title="Kerbs and 2.4 m footways on both sides">
          ▤ Kerb &amp; footway both sides
        </Btn>
        {r.sides && <Btn onClick={() => set('Sides as built', (b) => ({ ...b, sides: undefined }))}>✕ Both sides as built</Btn>}
      </Section>

      <Section title="Markings" defaultOpen={false}>
        <Select label="Centre line" value={r.marks?.centre ?? ''} options={CENTRE_OPTIONS} onChange={(v) => set('Centre line', (b) => ({ ...b, marks: { ...b.marks, centre: (v || undefined) as 'none' | 'dash' | 'solid' | undefined } }))} />
        <Select label="Lane lines" value={r.marks?.lanes === undefined ? '' : r.marks.lanes ? 'on' : 'off'} options={ONOFF_OPTIONS}
          onChange={(v) => set('Lane lines', (b) => ({ ...b, marks: { ...b.marks, lanes: v === '' ? undefined : v === 'on' } }))} />
        <Select label="Edge lines" value={r.marks?.edges === undefined ? '' : r.marks.edges ? 'on' : 'off'} options={ONOFF_OPTIONS}
          onChange={(v) => set('Edge lines', (b) => ({ ...b, marks: { ...b.marks, edges: v === '' ? undefined : v === 'on' } }))} />
      </Section>

      <Section title="Street lights">
        <Select label="Lights" value={r.lights?.kind ?? ''} options={LIGHT_OPTIONS}
          onChange={(v) => set('Street lights', (b) => ({ ...b, lights: v === '' ? undefined : { kind: v as LightKind, side: b.lights?.side ?? (row.oneway ? 'l' : 'alt'), spacing: b.lights?.spacing ?? (v === 'pole' ? 38 : 34) } }))} />
        {r.lights && r.lights.kind !== 'none' && (
          <>
            <Select label="Side" value={r.lights.side} options={SIDE_OPTIONS} onChange={(v) => set('Street lights', (b) => ({ ...b, lights: { ...b.lights!, side: v as SideSel } }))} />
            <HistorySlider label="Spacing (m)" history="Light spacing" value={r.lights.spacing} min={12} max={80} step={1} onChange={(v) => slide((b) => ({ ...b, lights: { ...b.lights!, spacing: v } }))} />
          </>
        )}
        {!r.lights && <Note>As built: {row.lit ? 'street lights every 34 m or so' : 'utility poles on the built-up streets'}.</Note>}
        {r.lights && r.lights.kind !== 'none' && <Note>A light (or pole) that would stand in a building or on another road is left out, as the city's own are.</Note>}
      </Section>

      <Section title="Palms" defaultOpen={false}>
        <Select label="Palms" value={r.trees?.side ?? ''} options={PALM_OPTIONS}
          onChange={(v) => set('Palms', (b) => ({ ...b, trees: v === '' ? undefined : { side: v as 'none' | 'l' | 'r' | 'both', spacing: b.trees?.spacing ?? 12, size: b.trees?.size ?? 1 } }))} />
        {r.trees && r.trees.side !== 'none' && (
          <>
            <HistorySlider label="Spacing (m)" history="Palm spacing" value={r.trees.spacing} min={5} max={40} step={0.5} onChange={(v) => slide((b) => ({ ...b, trees: { ...b.trees!, spacing: v } }))} />
            <HistorySlider label="Size" history="Palm size" value={r.trees.size ?? 1} min={0.8} max={1.2} step={0.05} onChange={(v) => slide((b) => ({ ...b, trees: { ...b.trees!, size: v } }))} />
          </>
        )}
      </Section>

      <Section title="Roadside" defaultOpen={false}>
        <Select label="Stalls and kiosks" value={r.trade === false ? 'off' : ''} options={TRADE_OPTIONS} onChange={(v) => set('Roadside stalls', (b) => ({ ...b, trade: v === 'off' ? false : undefined }))} />
        <Select label="Billboards" value={r.boards === false ? 'off' : ''} options={TRADE_OPTIONS} onChange={(v) => set('Billboards', (b) => ({ ...b, boards: v === 'off' ? false : undefined }))} />
      </Section>

      <Section title="Bus stops and bumps">
        <Select label="Stop side" value={stopSide} options={[{ value: 'l', label: 'Left' }, { value: 'r', label: 'Right' }]} onChange={(v) => setStopSide(v as 'l' | 'r')} />
        <Toggle label="Shelter" value={shelter} onChange={setShelter} />
        <Btn onClick={() => { if (one) patchScope(wholeOf(way), (b) => ({ ...b, stops: [...(b.stops ?? []), { x: +one.x.toFixed(2), y: +one.y.toFixed(2), side: stopSide, shelter }] }), 'Bus stop'); }}
          title="A bus stop beside the road at the node picked">
          {one ? '⏹ Bus stop at the node picked' : '⏹ Pick a node first'}
        </Btn>
        <Btn onClick={() => { if (one) patchScope(wholeOf(way), (b) => ({ ...b, bumps: [...(b.bumps ?? []), { x: +one.x.toFixed(2), y: +one.y.toFixed(2) }] }), 'Speed bump'); }}
          title="A speed bump across the road at the node picked">
          {one ? '▬ Speed bump at the node picked' : '▬ Pick a node first'}
        </Btn>
        {(wr.stops ?? []).map((st, i) => (
          <Btn key={`s${i}`} onClick={() => patchScope(wholeOf(way), (b) => ({ ...b, stops: (b.stops ?? []).filter((_, k) => k !== i) }), 'Remove bus stop')} title="Remove this stop">
            ✕ Bus stop {i + 1} · {st.side === 'l' ? 'left' : 'right'}{st.shelter ? ' · shelter' : ''}
          </Btn>
        ))}
        {(wr.bumps ?? []).map((_, i) => (
          <Btn key={`b${i}`} onClick={() => patchScope(wholeOf(way), (b) => ({ ...b, bumps: (b.bumps ?? []).filter((_x, k) => k !== i) }), 'Remove speed bump')} title="Remove this bump">
            ✕ Speed bump {i + 1}
          </Btn>
        ))}
      </Section>

      {one && (
        <Section title={through >= 2 ? 'Junction' : 'Node'}>
          <Row label="Node">{one.added ? 'added in the editor' : `OSM node ${one.id}`}{one.moved ? ', moved' : ''}{through >= 2 ? ` · ${through} roads meet here` : ''}</Row>
          {through >= 2 && (
            <Select label="Traffic signals" value={sig ? (sig.off ? 'off' : 'on') : ''} options={ONOFF_OPTIONS}
              onChange={(v) => { useEditor.getState().pushHistory('Junction signals'); setSignalRow(one.id, v === '' ? null : v === 'on'); }} />
          )}
          {through >= 2 && !sig && near !== null && <Note>As built: {near ? 'signals' : 'no signals'}.</Note>}
          {one.moved && <Btn onClick={() => { useEditor.getState().pushHistory('Put road node back'); dropNode(one.id); }}>Put the node back</Btn>}
          {!cannotDelete(way, one) && <Btn onClick={() => { useEditor.getState().pushHistory('Take road node out'); deleteNode(way, one); setNodeSel({ way, ids: [], anchor: null }); }}>✕ Take the node out</Btn>}
        </Section>
      )}

      {mine.length > 0 && (
        <Section title="Nodes">
          <Note>{mine.filter((n) => n.way === undefined && !n.del).length} moved, {mine.filter((n) => n.way !== undefined).length} added, {mine.filter((n) => n.del).length} taken out.</Note>
          <Btn onClick={() => { useEditor.getState().pushHistory('Road nodes back'); for (const n of mine) dropNode(n.id); setNodeSel({ way, ids: [], anchor: null }); }}>Put this road's nodes back</Btn>
        </Section>
      )}

      {editsOf(way).length > 0 && (
        <Section title="Edits of this road" defaultOpen={false}>
          {editsOf(way).map((x) => {
            const b = x.data.r as EditBody, cur = x.id === ed?.id;
            return (
              <div key={x.id} style={{ display: 'flex', gap: 6 }}>
                <Btn active={cur} onClick={() => useEditor.getState().select([x.id])}>{b.n0 === undefined && b.t0 <= 1e-6 && b.t1 >= 1 - 1e-6 ? 'The whole road' : `${Math.round(b.t0 * len)}–${Math.round(b.t1 * len)} m`}{x.visible ? '' : ' (taken out)'}</Btn>
                <Btn onClick={() => useEditor.getState().removeEntities([x.id])} title="Undo this edit (the road as built here)">✕</Btn>
              </div>
            );
          })}
        </Section>
      )}

      <Section title="Bake"><BakeLine /></Section>
    </>
  );
}
