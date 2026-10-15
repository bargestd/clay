// The city's roads changed in the editor (Kobina, 15 Oct 2026: "select roads / road segments and edit them"; edits
// recorded for the pipeline, with "a ghost road showing the edit" until it takes effect). The roads are the pipeline's
// (merged surfaces, kerbs, markings, the lane graph, the walls that follow them), so a change is written for its roads
// stage (city-edits.json `roads`: roads.py road_edits) and baked by it; until then the stretch is a ghost over the road
// (src/editor/roadGhost.ts). With the select tool a click on a road picks it (any class: the editor's road index,
// src/editor/roadIndex.ts); its Properties make an edit of the whole road or of a stretch round the click, a row
// under "Road edits": the stretch (from, to), its width, lanes and surface, taken out (or the eye), or reshaped (round
// handles on the ghost, dragged along the ground; a double-click adds or removes one). Save writes the file and, on
// the dev server, starts the bake (src/editor/bake.ts): the roads stage and what follows from it, in the background;
// a reload when it is done shows the edits as the city's own.
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { groundPointUnder } from '@sculptor/state/canvasMenu';
import { Btn, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, type AccraModule, type PressDrag } from '../accra';
import { host } from '../host';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { LANE_W, ROAD_CLASS, RoadIndex, lineLength } from '../roadIndex';
import { RoadGhosts, handlePoints } from '../roadGhost';
import { place } from '../../render/placeWorker';
import type { GhostArrays } from '../../gen/place/ghost';
import { bakeStatus, bakedVersion, currentBake, isBaked, loadBaked, minutesLeft, onBake, startBake, useBake } from '../bake';
import { SURFACES, surfaceOfMat } from '../../roads/ways';
import type { RoadEdit, SurfaceKind } from '../../roads/types';

export const GROUP_EDITS = 'g:roadedits';
const GROUP_STREETS = 'g:streets';
const SURFACE_OPTIONS = [{ value: '', label: 'As it is' }, ...SURFACES.map((x) => ({ value: x.k, label: x.label })), { value: 'pavers', label: 'Pavers' }];

export const roadIndex = new RoadIndex();
let indexFailed = false;
/** whether the editor's road index can pick roads (else the old pickers do: minor roads and named streets) */
export const roadIndexUsable = () => !indexFailed;
function indexReady(): Promise<boolean> {
  if (roadIndex.loaded) return Promise.resolve(true);
  return roadIndex.load().then(() => { refreshGhosts(); return true; }, (e: unknown) => {
    indexFailed = true;
    console.warn('road index', e);
    useEditor.getState().setStatus('No editor road index (public/data/v1/ways-edit.json: run tools/editor/edit_index.py or the roads stage)');
    return false;
  });
}

const isEdit = (e: EntityBase) => e.kind === 'roadedit' && e.data.edit === true;
const pidOf = (e: EntityBase) => e.id.slice('redit:'.length);

// ------------------------------------------------------------------ the ghost and the handles
let ghosts: RoadGhosts | null = null;
let handles: THREE.Points | null = null;
let queued = false;

/** the ghosts made again (in the place worker, once a frame at most; a newer ask replaces one on its way) */
let asked = 0;
export function refreshGhosts(): void {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const h = host(), s = useEditor.getState();
    if (!roadIndex.loaded) return;
    ghosts ??= new RoadGhosts(h.scene);
    const baking = !!currentBake()?.running;
    const items = h.cityEdits.data.roads.filter((r) => baking || !isBaked(r))
      .map((edit) => ({ edit, baking, selected: s.selectedIds.includes(`redit:${edit.id}`) }));
    const mine = ++asked;
    void place<GhostArrays>({ type: 'ghost', items }).then((a) => { if (mine === asked) ghosts?.set(a, useEditor.getState().editing); })
      .catch((e: unknown) => console.warn('road ghosts', e));
    drawHandles();
  });
}

/** the selected edit's line, if it is being reshaped */
function reshaping(): { e: EntityBase; line: [number, number][] } | null {
  const s = useEditor.getState(), e = s.entities[s.selectedIds[0] ?? ''];
  if (!s.editing || !e || !isEdit(e) || !Array.isArray(e.data.line) || s.selectedIds.length !== 1) return null;
  return { e, line: e.data.line as [number, number][] };
}

function drawHandles(): void {
  const r = reshaping(), h = host();
  if (!r) { if (handles) handles.visible = false; return; }
  if (!handles) {
    handles = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: /* glsl */ `attribute float aEnd; varying float vEnd;
        void main() { vEnd = aEnd; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aEnd > 0.5 ? 11.0 : 15.0; }`,
      fragmentShader: /* glsl */ `varying float vEnd;
        void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = length(p); if (d > 1.0) discard;
          vec3 c = vEnd > 0.5 ? vec3(0.55) : vec3(0.15, 0.75, 0.95); gl_FragColor = vec4(d > 0.7 ? vec3(1.0) : c, 1.0); }`,
    }));
    handles.name = 'editor_road_handles';
    handles.frustumCulled = false;
    handles.renderOrder = 1000;
    h.scene.add(handles);
  }
  const pos = new Float32Array(r.line.length * 3), end = new Float32Array(r.line.length);
  r.line.forEach(([x, y], i) => { pos.set([x, h.terrain.heightAt(x, y) + 0.5, -y], i * 3); end[i] = i === 0 || i === r.line.length - 1 ? 1 : 0; });
  handles.geometry.dispose();
  handles.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)).setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
  handles.visible = true;
}

/** the handle under a ray (within a few pixels' worth of its distance) */
function handleUnder(ray: THREE.Ray, line: [number, number][]): number {
  const h = host(), v = new THREE.Vector3();
  let best = -1, bd = Infinity;
  line.forEach(([x, y], i) => {
    v.set(x, h.terrain.heightAt(x, y) + 0.5, -y);
    const d = ray.distanceToPoint(v), tol = 0.012 * ray.origin.distanceTo(v) + 0.3;
    if (d < tol && d < bd) { bd = d; best = i; }
  });
  return best;
}

// ------------------------------------------------------------------ rows
/** an edit as the file keeps it, from its row */
function editOf(e: EntityBase): RoadEdit {
  const d = e.data;
  const r: RoadEdit = { id: pidOf(e), way: Number(d.way), t0: +Number(d.t0).toFixed(5), t1: +Number(d.t1).toFixed(5) };
  if (typeof d.width === 'number') r.width = +d.width.toFixed(2);
  if (typeof d.lanes === 'number') r.lanes = d.lanes;
  if (d.surface) r.surface = d.surface as SurfaceKind;
  if (!shown(e)) r.hidden = true;
  if (Array.isArray(d.line) && d.line.length >= 2) r.line = (d.line as [number, number][]).map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]);
  if (e.name !== d.base) r.note = e.name;
  return r;
}

function editEntity(r: RoadEdit): EntityBase {
  const w = roadIndex.byId.get(r.way)?.[0];
  const base = `${w?.name ?? ROAD_CLASS[w?.cls ?? 11] ?? 'Road'}${r.t0 > 0 || r.t1 < 1 ? ' (stretch)' : ''}`;
  const [x, y] = roadIndex.stretch(r.way, r.t0, r.t1)[0] ?? [0, 0];
  return entity({
    id: `redit:${r.id}`, name: r.note ?? base, kind: 'roadedit', parentId: GROUP_EDITS, visible: !r.hidden,
    position: [x, host().terrain.heightAt(x, y), -y],
    data: { edit: true, way: r.way, t0: r.t0, t1: r.t1, width: r.width ?? null, lanes: r.lanes ?? null, surface: r.surface ?? '', line: r.line ?? null, base },
  });
}

function groupEntity(): EntityBase {
  return entity({ id: GROUP_EDITS, name: 'Road edits', kind: 'group', data: { undeletable: true } });
}

/** a road picked with the select tool, as a row under "Streets picked" (made when the click lands) */
function pickEntity(way: number, t: number): EntityBase | null {
  const w = roadIndex.byId.get(way)?.[0];
  if (!w) return null;
  const [x, y] = [w.pts[0], w.pts[1]];
  return entity({
    id: `rway:${way}`, name: w.name ?? `${ROAD_CLASS[w.cls] ?? 'Road'} ${way}`, kind: 'roadedit', parentId: GROUP_STREETS,
    position: [x, host().terrain.heightAt(x, y), -y], data: { picked: true, way, t, transient: true },
  });
}

/** a new edit of a picked road: the whole road, or 120 m round where it was clicked */
function newEdit(way: number, whole: boolean, t: number): void {
  const len = roadIndex.wayLength(way), half = len > 0 ? 60 / len : 0.5;
  const t0 = whole ? 0 : Math.max(0, t - half), t1 = whole ? 1 : Math.min(1, t + half);
  const r: RoadEdit = { id: nextId('road'), way, t0: +t0.toFixed(5), t1: +t1.toFixed(5) };
  const e = editEntity(r);
  useEditor.getState().addEntities(useEditor.getState().entities[GROUP_EDITS] ? [e] : [groupEntity(), e], [e.id], 'Edit road');
}

/** the stretch's ends moved: a reshaped line keeps its middle and takes the new ends */
function setStretch(e: EntityBase, t0: number, t1: number): void {
  const d = e.data, line = Array.isArray(d.line) ? (d.line as [number, number][]).map((p) => [...p] as [number, number]) : null;
  const q = roadIndex.stretch(Number(d.way), t0, t1);
  if (line && q.length >= 2) { line[0] = q[0]; line[line.length - 1] = q[q.length - 1]; }
  useEditor.getState().updateEntity(e.id, { data: { ...d, t0, t1, ...(line ? { line } : {}) } });
}

// ------------------------------------------------------------------ picking
function hitTest(probe: MenuProbe): MenuHitCandidate | null {
  if (indexFailed) return null;
  const p = groundPointUnder(probe.ray);
  if (!p) return null;
  if (!roadIndex.loaded) { void indexReady(); return null; }
  const x = p.x, y = -p.z, dist = probe.ray.origin.distanceTo(new THREE.Vector3(p.x, p.y, p.z));
  // an edit's stretch (its new line, or where it is now) wins over the road under it
  const s = useEditor.getState();
  for (const r of host().cityEdits.data.roads) {
    const q = r.line ?? roadIndex.stretch(r.way, r.t0, r.t1);
    const hw = (r.width ?? roadIndex.byId.get(r.way)?.[0]?.width ?? 6) / 2 + 1;
    if (q.length >= 2 && distTo(x, y, q) < hw && s.entities[`redit:${r.id}`]) {
      return { entityId: `redit:${r.id}`, kind: 'roadedit', subject: { edit: r.id }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.5 };
    }
  }
  const n = roadIndex.nearest(x, y, 1.5);
  if (!n) return null;
  return { entityId: `rway:${n.w.id}`, kind: 'roadedit', subject: { way: n.w.id, t: n.t }, specificity: MENU_HIT.BODY - 1, distance: dist + 0.9 };
}

function distTo(x: number, y: number, q: readonly (readonly [number, number])[]): number {
  let d = Infinity;
  for (let i = 0; i + 1 < q.length; i++) {
    const ax = q[i][0], ay = q[i][1], ex = q[i + 1][0] - ax, ey = q[i + 1][1] - ay, l2 = ex * ex + ey * ey || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2));
    d = Math.min(d, Math.hypot(ax + ex * t - x, ay + ey * t - y));
  }
  return d;
}

function materialise(hit: MenuHitCandidate): void {
  const sub = hit.subject as { way?: number; t?: number };
  if (sub.way === undefined) return;
  const s = useEditor.getState(), id = `rway:${sub.way}`;
  if (s.entities[id]) { setData(id, 't', sub.t ?? 0.5); return; }
  const e = pickEntity(sub.way, sub.t ?? 0.5);
  if (!e) return;
  useEditor.setState((st) => {
    const add: Record<string, EntityBase> = { [e.id]: e };
    if (!st.entities[GROUP_STREETS]) add[GROUP_STREETS] = entity({ id: GROUP_STREETS, name: 'Streets picked', kind: 'group', data: {} });
    return { entities: { ...st.entities, ...add }, order: st.entities[GROUP_STREETS] ? st.order : [...st.order, GROUP_STREETS] };
  });
}

/** a press on a handle of the reshaped stretch drags it along the ground (its ends stay with the road) */
function pressAt(probe: MenuProbe): PressDrag | null {
  const r = reshaping();
  if (!r) return null;
  const i = handleUnder(probe.ray, r.line);
  if (i <= 0 || i >= r.line.length - 1) return null;
  const id = r.e.id;
  useEditor.getState().pushHistory('Reshape road');
  return {
    move(ray) {
      const q = groundPointUnder(ray), cur = useEditor.getState().entities[id];
      if (!q || !cur) return;
      const line = (cur.data.line as [number, number][]).map((p) => [...p] as [number, number]);
      line[i] = [+q.x.toFixed(2), +(-q.z).toFixed(2)];
      useEditor.getState().updateEntity(id, { data: { ...cur.data, line } });
    },
    end() { /* the history step was pushed at the press */ },
  };
}

/** a double-click on a handle removes it; on the reshaped ghost, adds one there */
function doubleClickAt(probe: MenuProbe): boolean {
  const r = reshaping();
  if (!r) return false;
  const i = handleUnder(probe.ray, r.line);
  if (i > 0 && i < r.line.length - 1) {
    setDataStep(r.e.id, 'line', r.line.filter((_, k) => k !== i), 'Reshape road');
    return true;
  }
  const p = groundPointUnder(probe.ray);
  if (!p) return false;
  const x = p.x, y = -p.z;
  let best = -1, bd = 6;
  for (let k = 0; k + 1 < r.line.length; k++) { const d = distTo(x, y, [r.line[k], r.line[k + 1]]); if (d < bd) { bd = d; best = k; } }
  if (best < 0) return false;
  const line = [...r.line.slice(0, best + 1), [+x.toFixed(2), +y.toFixed(2)] as [number, number], ...r.line.slice(best + 1)];
  setDataStep(r.e.id, 'line', line, 'Reshape road');
  return true;
}

// ------------------------------------------------------------------ properties
function BakeLine() {
  const b = useBake(), s = b.state;
  const pending = host().cityEdits.data.roads.filter((r) => !isBaked(r)).length;
  if (s?.running) {
    return <Note>Baking: {s.stage} ({s.step + 1} of {s.steps.length}), {minutesLeft(s)}. The ghosts pulse until it is done; a reload then shows the roads as built.</Note>;
  }
  if (b.finished && s?.ok) return (<><Note>Baked. Reload to see the roads as the city's own.</Note><Btn onClick={() => location.reload()}>Reload</Btn></>);
  if (s && s.ok === false) return <Note>The last bake stopped: {s.error}. {s.tail.slice(-2).join(' ')}</Note>;
  if (!pending) return <Note>Every road edit is in the city.</Note>;
  return (
    <>
      <Note>{pending} road edit{pending === 1 ? '' : 's'} wait{pending === 1 ? 's' : ''} for the bake: shown as ghosts until then. Save bakes them{import.meta.env.DEV ? ' (in the background, minutes)' : ' with the next data run (npm run data -- roads pack)'}.</Note>
      {import.meta.env.DEV && <Btn onClick={() => { void import('../actions').then((a) => a.saveAll()); }}>Save and bake now</Btn>}
    </>
  );
}

function PickedProps({ entity: e }: { entity: EntityBase }) {
  const way = Number(e.data.way), rows = roadIndex.byId.get(way) ?? [], w = rows[0];
  const edits = host().cityEdits.data.roads.filter((r) => r.way === way);
  if (!w) return <Note>This road is not in the editor's road index.</Note>;
  return (
    <>
      <Section title="Road">
        <Row label="Name">{w.name ?? '—'}</Row>
        <Row label="Kind">{ROAD_CLASS[w.cls] ?? 'Road'}{w.oneway ? ', one way' : ''}{w.bridge ? ', on a bridge' : ''}</Row>
        <Row label="Width">{w.width.toFixed(1)} m, {w.lanes} lane{w.lanes === 1 ? '' : 's'}</Row>
        <Row label="Surface">{w.mat >= 0 ? SURFACES.find((x) => x.k === surfaceOfMat(w.mat))?.label ?? surfaceOfMat(w.mat) : '—'}</Row>
        <Row label="Length">{Math.round(roadIndex.wayLength(way))} m (OSM way {way})</Row>
      </Section>
      <Section title="Change it">
        <Btn onClick={() => newEdit(way, false, Number(e.data.t ?? 0.5))}>A stretch here</Btn>
        <Btn onClick={() => newEdit(way, true, 0)}>The whole road</Btn>
        {edits.map((r) => <Btn key={r.id} onClick={() => useEditor.getState().select([`redit:${r.id}`])}>Edit: {Math.round(r.t0 * roadIndex.wayLength(way))}–{Math.round(r.t1 * roadIndex.wayLength(way))} m</Btn>)}
      </Section>
      <Note>An edit is a row under Road edits: its width, lanes, surface and line, or the stretch taken out. The pipeline builds the roads, so it shows as a ghost until it is baked.</Note>
    </>
  );
}

function EditProps({ entity: e }: { entity: EntityBase }) {
  useBake();
  const d = e.data, way = Number(d.way), len = roadIndex.wayLength(way);
  const row = roadIndex.byId.get(way)?.find((w) => w.t0 <= Number(d.t0) + 1e-6 && w.t1 >= Number(d.t1) - 1e-6) ?? roadIndex.byId.get(way)?.[0];
  const w0 = row?.width ?? 6, lanes0 = row?.lanes ?? 2;
  const width = typeof d.width === 'number' ? d.width : w0, lanes = typeof d.lanes === 'number' ? d.lanes : lanes0;
  const line = Array.isArray(d.line) ? (d.line as [number, number][]) : null;
  const r = editOf(e);
  if (!row || len <= 0) return <Note>This road is not in the editor's road index yet.</Note>;
  return (
    <>
      <Section title="Stretch">
        <Row label="Road">{row.name ?? ROAD_CLASS[row.cls]} (way {way}){isBaked(r) ? ', baked' : ''}</Row>
        <HistorySlider label="From (m)" history="Road stretch" value={Math.round(Number(d.t0) * len)} min={0} max={Math.round(len)} step={1}
          onChange={(v) => setStretch(useEditor.getState().entities[e.id] ?? e, Math.min(v / len, Number(d.t1) - 2 / len), Number(d.t1))} />
        <HistorySlider label="To (m)" history="Road stretch" value={Math.round(Number(d.t1) * len)} min={0} max={Math.round(len)} step={1}
          onChange={(v) => setStretch(useEditor.getState().entities[e.id] ?? e, Number(d.t0), Math.max(v / len, Number(d.t0) + 2 / len))} />
        <Row label="Length">{Math.round((Number(d.t1) - Number(d.t0)) * len)} m</Row>
      </Section>
      <Section title="As it will be">
        <Toggle label="Taken out" value={!shown(e)} onChange={(v) => { useEditor.getState().pushHistory(v ? 'Take road out' : 'Put road back'); useEditor.getState().updateEntity(e.id, { visible: !v }); }} />
        <HistorySlider label="Width (m)" history="Road width" value={width} min={2} max={40} step={0.1} onChange={(v) => setData(e.id, 'width', v)} />
        <HistorySlider label="Lanes" history="Road lanes" value={lanes} min={1} max={8} step={1}
          onChange={(v) => { const cur = useEditor.getState().entities[e.id]; if (!cur) return; useEditor.getState().updateEntity(e.id, { data: { ...cur.data, lanes: v, ...(typeof cur.data.width === 'number' ? {} : { width: +(v * LANE_W(row.cls)).toFixed(1) }) } }); }} />
        {(typeof d.width === 'number' || typeof d.lanes === 'number') && <Btn onClick={() => { useEditor.getState().pushHistory('Road width'); const cur = useEditor.getState().entities[e.id]!; useEditor.getState().updateEntity(e.id, { data: { ...cur.data, width: null, lanes: null } }); }}>Width and lanes as built ({w0.toFixed(1)} m, {lanes0})</Btn>}
        <Select label="Surface" value={String(d.surface ?? '')} options={SURFACE_OPTIONS} onChange={(v) => setDataStep(e.id, 'surface', v, 'Road surface')} />
      </Section>
      <Section title="Line">
        {line ? (
          <>
            <Row label="Handles">{line.length} ({Math.round(lineLength(line))} m)</Row>
            <Btn onClick={() => setDataStep(e.id, 'line', [line[0], line[line.length - 1]], 'Straighten road')}>Straighten</Btn>
            <Btn onClick={() => setDataStep(e.id, 'line', null, 'Road line')}>Back to its line</Btn>
            <Note>Drag a round handle along the ground; a double-click on the ghost adds one, on a handle removes it. The ends stay where the stretch meets the rest of the road.</Note>
          </>
        ) : (
          <Btn onClick={() => setDataStep(e.id, 'line', handlePoints(roadIndex.stretch(way, Number(d.t0), Number(d.t1)), 20), 'Reshape road')}>Reshape</Btn>
        )}
      </Section>
      <Section title="Bake"><BakeLine /></Section>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function cityRoadsModule(): AccraModule {
  return {
    id: 'cityroads',
    title: 'Road edits',
    kind: 'roadedit',
    seed() {
      const roads = host().cityEdits.data.roads;
      if (!roads.length) return [];
      // (the rows need the index for their names and places: made now, named again when it arrives)
      void Promise.all([indexReady(), loadBaked(), bakeStatus()]).then(() => {
        const s = useEditor.getState();
        for (const r of roads) {
          const cur = s.entities[`redit:${r.id}`], e = editEntity(r);
          if (cur && cur.name !== e.name && !r.note) s.updateEntity(cur.id, { name: e.name, position: e.position, data: { ...cur.data, base: e.data.base } });
        }
        refreshGhosts();
      });
      return [groupEntity(), ...roads.map(editEntity)];
    },
    apply(e) {
      if (!isEdit(e)) return;
      const h = host(), want = editOf(e), cur = h.cityEdits.data.roads.find((r) => r.id === want.id);
      if (!cur || JSON.stringify(cur) !== JSON.stringify(want)) h.cityEdits.setRoad(want.id, want);
      void indexReady();
      void loadBaked();
      refreshGhosts();
    },
    removed(e) {
      if (!isEdit(e)) return;
      host().cityEdits.setRoad(pidOf(e), null);
      refreshGhosts();
    },
    // a stretch is the road's own: a copy would be the same stretch twice
    duplicable: () => false,
    canReparent: (e, parent) => !isEdit(e) || parent?.id === GROUP_EDITS,
    gizmo: () => null,
    pressAt,
    doubleClickAt,
    bounds(e, out) {
      const d = e.data, q = Array.isArray(d.line) ? (d.line as [number, number][]) : d.edit ? roadIndex.stretch(Number(d.way), Number(d.t0), Number(d.t1)) : (roadIndex.byId.get(Number(d.way)) ?? []).flatMap((w) => Array.from({ length: w.pts.length / 2 }, (_, i) => [w.pts[2 * i], w.pts[2 * i + 1]] as [number, number]));
      if (!q.length) return false;
      const h = host();
      out.makeEmpty();
      for (const [x, y] of q) out.expandByPoint(new THREE.Vector3(x, h.terrain.heightAt(x, y), -y));
      out.expandByScalar(4);
      out.max.y += 5;
      return true;
    },
    editing() { refreshGhosts(); },
    save() { /* the city edits are kept as they change (apply) */ },
    saved(to) {
      // the dev server bakes what waits for it (in the background); a static build leaves it to the next data run
      const pending = host().cityEdits.data.roads.filter((r) => !isBaked(r)).length;
      if (!pending || to !== 'file') return '';
      void startBake().then(() => refreshGhosts());
      return `; baking ${pending} road edit${pending === 1 ? '' : 's'} in the background (minutes: reload when Road edits says it is done)`;
    },
    contextMenu: { hitTest, provider: () => null },
    materialise: (hit) => { if (hit.kind === 'roadedit') materialise(hit); },
    PropertiesComponent: ({ entity: e }) => (isEdit(e) ? <EditProps entity={e} /> : <PickedProps entity={e} />),
  };
}

/** a picked road's centreline, drawn over it while it is selected */
let pickLine: THREE.Line | null = null;
function showPicked(e: EntityBase | undefined, on: boolean): void {
  const h = host();
  const rows = e && e.kind === 'roadedit' && e.data.picked && on ? roadIndex.byId.get(Number(e.data.way)) ?? [] : [];
  if (!rows.length) { if (pickLine) pickLine.visible = false; return; }
  const pos: number[] = [];
  for (const w of rows) {
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(w.pts[i + 2] - w.pts[i], w.pts[i + 3] - w.pts[i + 1]) / 5));
      for (let k = 0; k < n; k++) {
        for (const f of [k / n, (k + 1) / n]) {
          const x = w.pts[i] + (w.pts[i + 2] - w.pts[i]) * f, y = w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * f;
          pos.push(x, h.terrain.heightAt(x, y) + 0.6, -y);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (!pickLine) {
    pickLine = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xf06808, depthTest: false, transparent: true }));
    pickLine.renderOrder = 999;
    pickLine.frustumCulled = false;
    pickLine.name = 'editor_road_picked';
    h.scene.add(pickLine);
  } else { pickLine.geometry.dispose(); pickLine.geometry = g; }
  pickLine.visible = true;
}

// the selection and the bake change what the ghosts, handles and the picked road's line show
let lastSel: readonly string[] = [];
let lastLine: unknown = null;
let lastEditing = false;
useEditor.subscribe((s) => {
  const e = s.entities[s.selectedIds[0] ?? ''];
  const line = e && isEdit(e) ? e.data.line : null;
  if (s.selectedIds === lastSel && line === lastLine && s.editing === lastEditing) return;
  const touches = [...s.selectedIds, ...lastSel].some((id) => id.startsWith('redit:'));
  const picked = [...s.selectedIds, ...lastSel].some((id) => id.startsWith('rway:'));
  lastSel = s.selectedIds; lastLine = line; lastEditing = s.editing;
  if (touches) refreshGhosts();
  if (picked || pickLine?.visible) showPicked(e, s.editing && s.selectedIds.length === 1);
});
// (the bake starting or ending: the ghosts pulse, or go)
let lastRunning = false, lastVersion = 0;
onBake(() => {
  const running = !!currentBake()?.running;
  if (running !== lastRunning || bakedVersion !== lastVersion) { lastRunning = running; lastVersion = bakedVersion; refreshGhosts(); }
});
