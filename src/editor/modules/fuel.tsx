// The fuel stations (src/fuel, Kobina 15 Oct 2026: "most of these fuel stations are not positioned right. I want to be
// able to fix that by hand"). Not in Layers (six hundred and more): a station is picked with a click on its canopy,
// islands, totem or signs, or chosen in Fly-to, and only then becomes entities: the station (the canopy and its
// islands) and, filed under it, its totem and its entry and exit signs, each picked on its own. Move (M) and Turn (R)
// the station and everything moves with it; move or turn the totem or a sign alone; resize the canopy, set its
// height, its islands and its brand in Properties; hide or delete any of them, add a totem or a sign. Each change is
// saved as the station's edit (public/edits/world.json `fuel`: only what differs from its row), sent to the workers,
// and the chunks it reaches are generated again (src/editor/regen.ts regenRect).
import * as THREE from 'three';
import { MENU_HIT, type MenuHitCandidate, type MenuProbe } from '@sculptor/core/contextMenu';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { decomposeFrames } from '@sculptor/state/sceneGraph';
import { Btn, Section, Select, Toggle } from '@sculptor/ui/controls';
import { HistorySlider } from '@sculptor/ui/HistorySlider';
import { entity, shown, teardown, worldOf, type AccraModule } from '../accra';
import { EDITOR_LINE, FatLine } from '../fatLine';
import { host } from '../host';
import { regenRect } from '../regen';
import { Note, Row, setData, setDataStep } from '../ui/props';
import { STATIONS } from '../../fuel/stations.gen';
import { stationAsIs } from '../../fuel/index';
import { LIVERIES, liveryOf } from '../../fuel/brands';
import { BRAND_LABEL, stationName, type PlacePt } from '../../fuel/names';
import type { FuelEdit, StationRow } from '../../fuel/types';
import type { LayerKind } from '../../workers/protocol';

const BY_ID = new Map(STATIONS.map((s) => [s.id, s]));
const SID = (sid: string) => `fuel:${sid}`;
const TID = (sid: string) => `fuel:${sid}:totem`;
const EID = (sid: string, k: number) => `fuel:${sid}:sign${k}`;
/** the layers a station is in: its structure, its small parts, the roofs and walls round it, the kiosks by the road */
const LAYERS: LayerKind[] = ['buildings', 'hdetail', 'bdetail', 'walls', 'detail'];
const deg = (r: number) => (r * 180) / Math.PI, rad = (d: number) => (d * Math.PI) / 180;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

const edits = (): Record<string, FuelEdit> => (host().worldEdits.data.fuel ??= {});
/** the station as the data and the overrides have it (what an edit is measured against) */
const baseOf = (sid: string): StationRow => stationAsIs(BY_ID.get(sid)!, undefined);
/** the station as it stands now, with its saved edit */
const asIs = (sid: string): StationRow => stationAsIs(BY_ID.get(sid)!, edits()[sid]);

/** the neighbourhoods, for the stations' names ("Goil filling station Tabora"; places.json, read once) */
let places: PlacePt[] = [];
let placesAsked = false;
function askPlaces(): void {
  if (placesAsked) return;
  placesAsked = true;
  const h = host();
  fetch(h.dataRoot + h.manifest.files.places).then((r) => (r.ok ? r.json() : [])).then((p: PlacePt[]) => { places = p; }).catch(() => {});
}
const nameOf = (s: StationRow) => stationName(s, places);

/** stations made into entities this session: for them, a totem or sign missing from the scene graph was deleted */
const made = new Map<string, number>();
/** entities just put in the scene graph as the data has them: their first `apply` writes nothing */
const quiet = new Set<string>();

// ------------------------------------------------------------------ entities
function frameOfPoint(x: number, y: number, bearing: number) {
  return { x, y: host().terrain.heightAt(x, y), z: -y, rotationY: rad(90 - bearing) };
}

/** a station's entities (the station, its totem, its signs) as it stands now; filed under the station, out of Layers */
function stationEntities(sid: string): EntityBase[] {
  const s = asIs(sid), ed = edits()[sid];
  const sf = frameOfPoint(s.x, s.y, s.h);
  const out: EntityBase[] = [entity({
    id: SID(sid), name: nameOf(s), kind: 'fuel', visible: !s.hidden,
    position: [sf.x, sf.y, sf.z], rotation: [0, sf.rotationY, 0],
    data: { part: 'station', sid, offLayers: true, b: s.b, L: s.L, D: s.D, H: s.H, rows: s.i?.[0] ?? 1, per: s.i?.[1] ?? 1, keep: ed?.keep === true },
  })];
  const child = (id: string, name: string, x: number, y: number, bearing: number, data: Record<string, unknown>) => {
    const l = decomposeFrames(sf, frameOfPoint(x, y, bearing));
    out.push(entity({ id, name, kind: 'fuel', parentId: SID(sid), position: [l.x, l.y, l.z], rotation: [0, l.rotationY, 0],
      data: { sid, offLayers: true, ...data } }));
  };
  if (s.t) child(TID(sid), `Totem of ${nameOf(s)}`, s.t[0], s.t[1], s.t[2], { part: 'totem' });
  (s.e ?? []).forEach(([x, y, f, k], i) => child(EID(sid, i), `${k ? 'Exit' : 'Entry'} sign of ${nameOf(s)}`, x, y, f, { part: 'sign', k: i, kind: k }));
  made.set(sid, (s.e ?? []).length);
  return out;
}

/** put a station into the scene graph (no history step) if it is not there yet */
function materialiseStation(sid: string): void {
  if (!BY_ID.has(sid) || useEditor.getState().entities[SID(sid)]) return;
  const list = stationEntities(sid);
  for (const e of list) quiet.add(e.id);
  useEditor.setState((st) => {
    const add: Record<string, EntityBase> = {};
    for (const e of list) add[e.id] = e;
    return { entities: { ...st.entities, ...add } };
  });
}

/** Fly-to chose a station: into the scene graph and selected */
export function selectFuelStation(sid: string): void {
  materialiseStation(sid);
  if (useEditor.getState().entities[SID(sid)]) useEditor.getState().select([SID(sid)]);
}

// ------------------------------------------------------------------ the row the entities say, and its edit
/** the station's row from its entities (the station's placement and settings, its totem's and signs' places) */
function rowOf(sid: string): StationRow {
  const all = useEditor.getState().entities, st = all[SID(sid)];
  const row: StationRow = { ...asIs(sid) };
  if (!st) return row;
  const w = worldOf(st), d = st.data;
  row.x = w.x; row.y = -w.z; row.h = norm360(90 - deg(w.rotationY));
  row.b = String(d.b); row.L = Number(d.L); row.D = Number(d.D); row.H = Number(d.H);
  row.i = [Math.max(1, Math.round(Number(d.rows))), Math.max(1, Math.round(Number(d.per)))];
  if (shown(st)) delete row.hidden; else row.hidden = true;
  const at = (e: EntityBase): [number, number, number] => { const p = worldOf(e); return [p.x, -p.z, norm360(90 - deg(p.rotationY))]; };
  if (made.has(sid)) {
    const te = all[TID(sid)];
    if (te && te.visible) row.t = at(te); else delete row.t;
    const signs: [number, number, number, number][] = [];
    for (let k = 0; k < (made.get(sid) ?? 0); k++) {
      const e = all[EID(sid, k)];
      if (e && e.visible) signs.push([...at(e), Number(e.data.kind) ? 1 : 0]);
    }
    row.e = signs;
  }
  return row;
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const roundPt = (p: number[]) => p.map((v, i) => (i < 2 ? r1(v) : i === 2 ? Math.round(norm360(v)) : v));

/** what a row says that its base does not */
function editOf(sid: string, row: StationRow, keep: boolean): FuelEdit {
  const b = baseOf(sid), out: FuelEdit = {};
  if (row.b !== b.b) out.b = row.b;
  if (Math.abs(row.x - b.x) > 0.05 || Math.abs(row.y - b.y) > 0.05) { out.x = r1(row.x); out.y = r1(row.y); }
  const dh = Math.abs(((row.h - b.h + 540) % 360) - 180);
  if (dh > 0.05) out.h = r1(norm360(row.h));
  if (Math.abs(row.L - b.L) > 0.01) out.L = r1(row.L);
  if (Math.abs(row.D - b.D) > 0.01) out.D = r1(row.D);
  if (Math.abs(row.H - b.H) > 0.01) out.H = r1(row.H);
  if (!same(row.i, b.i)) out.i = row.i;
  const t = row.t ? roundPt(row.t) as [number, number, number] : null, tb = b.t ? roundPt(b.t) : null;
  if (!same(t, tb)) out.t = t;
  const e = (row.e ?? []).map(roundPt), eb = (b.e ?? []).map(roundPt);
  if (!same(e, eb)) out.e = e as [number, number, number, number][];
  if (row.hidden) out.hidden = true;
  if (keep) out.keep = true;
  return out;
}

/** the area a station reaches (its canopy, totem and signs), local metres */
function reach(s: StationRow): [number, number, number, number] {
  const r = Math.max(s.L, s.D) / 2 + 2;
  let x0 = s.x - r, y0 = s.y - r, x1 = s.x + r, y1 = s.y + r;
  for (const p of [...(s.t ? [s.t] : []), ...(s.e ?? [])]) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  return [x0, y0, x1, y1];
}

/** the station's entities changed: its edit as they now say, and the chunks it reaches (before and after) again */
function write(sid: string): void {
  const before = asIs(sid);
  const st = useEditor.getState().entities[SID(sid)];
  const row = rowOf(sid), want = editOf(sid, row, st?.data.keep === true);
  const all = edits();
  if (same(all[sid] ?? {}, want)) return;
  if (Object.keys(want).length) all[sid] = want; else delete all[sid];
  hitRows = null;
  // (the walls cut round a forecourt reach 90 m, the kiosks kept off it as far: 100 m round both)
  const a = reach(before), b = reach(asIs(sid)), m = 100;
  regenRect(LAYERS, Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[2], b[2]) + m, Math.max(a[3], b[3]) + m);
}

// ------------------------------------------------------------------ picking
/** every station as it stands, for the hit test (made again after an edit) */
let hitRows: StationRow[] | null = null;
const rowsNow = () => (hitRows ??= STATIONS.map((s) => stationAsIs(s, edits()[s.id])));

/** sizes of a station's totem and signs (width, depth, height), from its brand */
function signSize(s: StationRow, part: 'totem' | 'sign'): [number, number, number] {
  const lv = liveryOf(s.b, s.id);
  if (part === 'sign') { const b = lv.signs?.entry; return b ? [b.w, b.d + 0.1, b.h + b.foot] : [0.8, 0.3, 2.2]; }
  const t = lv.totem;
  return t.kind === 'blade' && t.blade ? [t.blade.w, t.blade.d + 0.2, t.h] : [t.w + (t.edge?.w ?? 0), t.d + 0.1, t.h];
}

const tmpO = new THREE.Vector3(), tmpD = new THREE.Vector3();
/** the ray's entry into a box standing on (x, y) at height g, turned to `bearing` (its width along it), or -1 */
function boxHit(ray: THREE.Ray, x: number, y: number, g: number, bearing: number, w: number, d: number, h: number): number {
  const t = rad(bearing), ux = Math.sin(t), uz = -Math.cos(t), vx = Math.cos(t), vz = Math.sin(t);
  tmpO.copy(ray.origin).sub(new THREE.Vector3(x, g, -y));
  tmpD.copy(ray.direction);
  // the ray in the box's axes (u along, v across, up)
  const o = [tmpO.x * ux + tmpO.z * uz, tmpO.x * vx + tmpO.z * vz, tmpO.y], dd = [tmpD.x * ux + tmpD.z * uz, tmpD.x * vx + tmpD.z * vz, tmpD.y];
  const lo = [-w / 2, -d / 2, -0.3], hi = [w / 2, d / 2, h];
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(dd[i]) < 1e-9) { if (o[i] < lo[i] || o[i] > hi[i]) return -1; continue; }
    let a = (lo[i] - o[i]) / dd[i], b = (hi[i] - o[i]) / dd[i];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return -1;
  }
  return t0;
}

function fuelHit(probe: MenuProbe): MenuHitCandidate | null {
  if (!host().q.fuel) return null;
  const ray = probe.ray, t = host().terrain;
  let best: MenuHitCandidate | null = null;
  for (const s of rowsNow()) {
    // (a station far off the ray is passed over before any box is tried)
    const cx = s.x - ray.origin.x, cz = -s.y - ray.origin.z;
    const along = cx * ray.direction.x + cz * ray.direction.z;
    if (along < -60) continue;
    const hd = Math.hypot(ray.direction.x, ray.direction.z) || 1e-6;
    const off = Math.abs(cx * ray.direction.z - cz * ray.direction.x) / hd;
    if (off > Math.max(s.L, s.D) / 2 + 60) continue;
    const try1 = (id: string, part: string, x: number, y: number, bearing: number, w: number, d: number, h: number) => {
      const dist = boxHit(ray, x, y, t.heightAt(x, y), bearing, w, d, h);
      if (dist < 0 || (best && dist >= (best.distance ?? Infinity))) return;
      best = { entityId: id, kind: 'fuel', subject: { sid: s.id, part }, specificity: MENU_HIT.BODY, distance: dist };
    };
    if (s.L > 0) try1(SID(s.id), 'station', s.x, s.y, s.h, s.L, s.D, s.H + 1.6);
    if (s.t) { const [w, d, h] = signSize(s, 'totem'); try1(TID(s.id), 'totem', s.t[0], s.t[1], s.t[2], w, d, h); }
    (s.e ?? []).forEach(([x, y, f], k) => { const [w, d, h] = signSize(s, 'sign'); try1(EID(s.id, k), 'sign', x, y, f, w, d, h); });
    if (s.L <= 0) try1(SID(s.id), 'station', s.x, s.y, s.h, 6, 4, 3);
  }
  return best;
}

// ------------------------------------------------------------------ the outline of the one being edited
let lines: FatLine | null = null;
const pts: number[] = [];

/** a box's edges (world), standing on the ground at (x, y), turned to `bearing` */
function boxEdges(x: number, y: number, bearing: number, w: number, d: number, y0: number, y1: number): void {
  const t = rad(bearing), ux = Math.sin(t), uy = Math.cos(t), vx = uy, vy = -ux;
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + ux * a * w / 2 + vx * b * d / 2, y + uy * a * w / 2 + vy * b * d / 2]);
  for (let k = 0; k < 4; k++) {
    const [ax, ay] = c[k], [bx, by] = c[(k + 1) % 4];
    pts.push(ax, y0, -ay, bx, y0, -by, ax, y1, -ay, bx, y1, -by, ax, y0, -ay, ax, y1, -ay);
  }
}

function drawOutline(s: StationRow | null): void {
  const h = host();
  if (!lines) { lines = new FatLine(512, EDITOR_LINE.select, 2.5, 'editor_fuel'); h.scene.add(lines.group); }
  if (!s) { lines.visible = false; return; }
  pts.length = 0;
  const t = h.terrain, g = t.heightAt(s.x, s.y);
  if (s.L > 0) boxEdges(s.x, s.y, s.h, s.L, s.D, g + 0.15, g + s.H);
  if (s.t) { const [w, d, hh] = signSize(s, 'totem'), gt = t.heightAt(s.t[0], s.t[1]); boxEdges(s.t[0], s.t[1], s.t[2], w, d, gt + 0.1, gt + hh); }
  for (const [x, y, f] of s.e ?? []) { const [w, d, hh] = signSize(s, 'sign'), gs = t.heightAt(x, y); boxEdges(x, y, f, w, d, gs + 0.1, gs + hh); }
  lines.segments(pts, pts.length / 6);
  lines.visible = true;
}

const sidOf = (e: EntityBase | undefined) => (e?.kind === 'fuel' ? String(e.data.sid) : null);

function redraw(): void {
  const s = useEditor.getState();
  const sid = sidOf(s.entities[s.selectedIds[0] ?? '']);
  drawOutline(sid && s.editing ? rowOf(sid) : null);
}

// ------------------------------------------------------------------ Properties
const BRANDS = [...Object.keys(LIVERIES), 'generic'].map((b) => ({ value: b, label: BRAND_LABEL[b] ?? (b === 'generic' ? 'Other (generic)' : b) }));

function addSign(sid: string, kind: 0 | 1 | 'totem'): void {
  const s = rowOf(sid), st = useEditor.getState().entities[SID(sid)];
  if (!st) return;
  // in front of the canopy, on its road side if it has a totem, else beside it
  const t = rad(s.h), vx = Math.cos(t), vy = -Math.sin(t), ux = Math.sin(t), uy = Math.cos(t);
  const side = s.t && ((s.t[0] - s.x) * vx + (s.t[1] - s.y) * vy) < 0 ? -1 : 1;
  const off = s.D / 2 + 6, lat = kind === 'totem' ? 0 : (kind ? 1 : -1) * (s.L / 2 + 1);
  const x = s.x + vx * off * side + ux * lat, y = s.y + vy * off * side + uy * lat;
  const facing = norm360(s.h + 90 * side);
  const sf = { x: st.position[0], y: st.position[1], z: st.position[2], rotationY: worldOf(st).rotationY };
  const l = decomposeFrames(sf, frameOfPoint(x, y, facing));
  let id: string, name: string, data: Record<string, unknown>;
  if (kind === 'totem') { id = TID(sid); name = `Totem of ${nameOf(s)}`; data = { sid, offLayers: true, part: 'totem' }; }
  else {
    const k = made.get(sid) ?? 0;
    made.set(sid, k + 1);
    id = EID(sid, k); name = `${kind ? 'Exit' : 'Entry'} sign of ${nameOf(s)}`; data = { sid, offLayers: true, part: 'sign', k, kind };
  }
  useEditor.getState().addEntity(entity({ id, name, kind: 'fuel', parentId: SID(sid), position: [l.x, l.y, l.z], rotation: [0, l.rotationY, 0], data }), true,
    kind === 'totem' ? 'Add totem' : `Add ${kind ? 'exit' : 'entry'} sign`);
}

/** the station back as the data has it: its edit cleared, its entities made again */
function reset(sid: string): void {
  const s = useEditor.getState();
  s.pushHistory(`Reset ${nameOf(asIs(sid))}`);
  const before = asIs(sid);
  delete edits()[sid];
  hitRows = null;
  const ids = Object.keys(s.entities).filter((id) => id === SID(sid) || id.startsWith(`${SID(sid)}:`));
  teardown.on = true;
  try { useEditor.setState((st) => { const next = { ...st.entities }; for (const id of ids) delete next[id]; return { entities: next }; }); } finally { teardown.on = false; }
  made.delete(sid);
  selectFuelStation(sid);
  const a = reach(before), b = reach(asIs(sid)), m = 100;
  regenRect(LAYERS, Math.min(a[0], b[0]) - m, Math.min(a[1], b[1]) - m, Math.max(a[2], b[2]) + m, Math.max(a[3], b[3]) + m);
}

function Slider({ e, k, label, min, max, step }: { e: EntityBase; k: string; label: string; min: number; max: number; step: number }) {
  return <HistorySlider label={label} value={Number(e.data[k])} min={min} max={max} step={step} onChange={(v) => setData(e.id, k, v)} />;
}

function FuelProps({ entity: e }: { entity: EntityBase }) {
  const sid = String(e.data.sid), part = String(e.data.part);
  const st = useEditor((s) => s.entities[SID(sid)]);
  const s = useEditor.getState();
  const row = rowOf(sid), base = baseOf(sid);
  const pick = (id: string) => s.select([id]);
  if (part === 'totem' || part === 'sign') {
    return (
      <>
        <Section title={part === 'totem' ? 'Totem' : 'Entry or exit sign'}>
          <Row label="Station">{st?.name ?? sid}</Row>
          {part === 'sign' && (
            <Select label="Says" value={String(e.data.kind)} options={[{ value: '0', label: 'Entry' }, { value: '1', label: 'Exit' }]}
              onChange={(v) => setDataStep(e.id, 'kind', Number(v), 'Entry or exit')} />
          )}
        </Section>
        <div className="btn-row">
          <Btn onClick={() => pick(SID(sid))}>Select the station</Btn>
          <Btn onClick={() => s.removeEntities([e.id])}>Remove</Btn>
        </div>
        <Note>Move (M) and Turn (R) place it on its own; the station's own move takes it along.</Note>
      </>
    );
  }
  const moved = Math.hypot(row.x - base.x, row.y - base.y);
  return (
    <>
      <Section title="Fuel station">
        <Row label="OSM">{sid}</Row>
        {base.n && <Row label="Name">{base.n}</Row>}
        <Select label="Brand" value={String(e.data.b)} options={BRANDS} onChange={(v) => setDataStep(e.id, 'b', v, 'Brand')} />
        <Row label="Moved">{moved > 0.05 ? `${moved.toFixed(1)} m` : 'no'}</Row>
        <Row label="Facing">{`${Math.round(row.h)}°`}</Row>
      </Section>
      <Section title="Canopy">
        <Slider e={e} k="L" label="Length (m)" min={0} max={60} step={0.1} />
        <Slider e={e} k="D" label="Depth (m)" min={0} max={30} step={0.1} />
        <Slider e={e} k="H" label="Height to the soffit (m)" min={3.5} max={8} step={0.1} />
        <Slider e={e} k="per" label="Islands along it" min={1} max={8} step={1} />
        <Slider e={e} k="rows" label="Rows of islands" min={1} max={4} step={1} />
        {base.fp && <Toggle label="Show the building it stood on" value={e.data.keep === true} onChange={(v) => setDataStep(e.id, 'keep', v, 'Show the building it stood on')} />}
      </Section>
      <div className="btn-row">
        {s.entities[TID(sid)] ? <Btn onClick={() => pick(TID(sid))}>Totem</Btn> : <Btn onClick={() => addSign(sid, 'totem')}>Add totem</Btn>}
        <Btn onClick={() => addSign(sid, 0)}>Add entry sign</Btn>
        <Btn onClick={() => addSign(sid, 1)}>Add exit sign</Btn>
      </div>
      <div className="btn-row">
        <Btn onClick={() => { s.pushHistory(e.visible ? 'Hide station' : 'Show station'); s.updateEntity(e.id, { visible: !e.visible }); }}>{e.visible ? 'Hide' : 'Show'}</Btn>
        <Btn onClick={() => reset(sid)}>Reset to the data</Btn>
      </div>
      <Note>Move (M) and Turn (R): the canopy, its islands, totem and signs go together. Click the totem or a sign to place
        it alone. Length 0 leaves only the pumps. Saved with the world edits; the chunks round it are made again.</Note>
    </>
  );
}

// ------------------------------------------------------------------ the module
export function fuelModule(): AccraModule {
  askPlaces();
  return {
    id: 'fuel',
    title: 'Fuel stations',
    kind: 'fuel',
    apply(e) {
      if (quiet.delete(e.id)) { redraw(); return; }
      write(String(e.data.sid));
      redraw();
    },
    removed(e) {
      if (teardown.on) return;
      const sid = String(e.data.sid);
      if (e.data.part === 'station') {
        // deleting a station hides it (undo brings it back); what was filed under it goes with it
        const ed = edits()[sid] ?? {};
        edits()[sid] = { ...ed, hidden: true };
        hitRows = null;
        made.delete(sid);
        const a = reach(asIs(sid)), m = 100;
        regenRect(LAYERS, a[0] - m, a[1] - m, a[2] + m, a[3] + m);
        drawOutline(null);
        return;
      }
      if (!useEditor.getState().entities[SID(sid)]) return;
      write(sid);
      redraw();
    },
    gizmo: () => ({ translate: true, rotate: true, planar: true }),
    duplicable: () => false,
    canReparent: () => false,
    preview(e, o) {
      // the outline follows the gizmo: the station and what is filed under it, or the totem or sign alone
      const sid = String(e.data.sid), row = rowOf(sid);
      if (e.data.part === 'station') {
        const w = worldOf(e), dth = o.rotation.y - w.rotationY, c = Math.cos(dth), sn = Math.sin(dth);
        const nx = o.position.x, ny = -o.position.z;
        const move = (p: number[]) => {
          // about the old centre (three.js turn: counter-clockwise seen from above), then to the new one
          const dx = p[0] - row.x, dy = p[1] - row.y;
          return [nx + dx * c - dy * sn, ny + dx * sn + dy * c, norm360(p[2] - deg(dth)), ...p.slice(3)];
        };
        if (row.t) row.t = move(row.t) as [number, number, number];
        row.e = (row.e ?? []).map((p) => move(p) as [number, number, number, number]);
        row.x = nx; row.y = ny; row.h = norm360(row.h - deg(dth));
      } else {
        const p: [number, number, number] = [o.position.x, -o.position.z, norm360(90 - deg(o.rotation.y))];
        if (e.data.part === 'totem') row.t = p;
        else {
          const k = Number(e.data.k), signs = row.e ?? [];
          const all = useEditor.getState().entities;
          // (row.e lists the shown signs in order: find this one's place among them)
          let at = 0;
          for (let j = 0; j < k; j++) if (all[EID(sid, j)]?.visible) at++;
          if (signs[at]) signs[at] = [...p, signs[at][3]];
        }
      }
      drawOutline(row);
    },
    bounds(e, out) {
      const s = rowOf(String(e.data.sid)), t = host().terrain;
      let x = s.x, y = s.y, r = Math.max(s.L, s.D) / 2 + 2, h = s.H + 2;
      if (e.data.part === 'totem' && s.t) { x = s.t[0]; y = s.t[1]; r = 3; h = 8; }
      if (e.data.part === 'sign') { const w = worldOf(e); x = w.x; y = -w.z; r = 2; h = 3; }
      const g = t.heightAt(x, y);
      out.set(new THREE.Vector3(x - r, g, -y - r), new THREE.Vector3(x + r, g + h, -y + r));
      return true;
    },
    editing(on) { if (!on) drawOutline(null); else redraw(); },
    materialise(hit) { materialiseStation((hit.subject as { sid: string }).sid); },
    contextMenu: { hitTest: fuelHit, provider: () => null },
    PropertiesComponent: FuelProps,
  };
}

// the outline follows the selection
let lastSel = '';
useEditor.subscribe((s) => {
  const id = s.selectedIds[0] ?? '';
  if (id === lastSel) return;
  lastSel = id;
  redraw();
});
