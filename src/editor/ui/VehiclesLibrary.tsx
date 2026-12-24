// The vehicles' viewer (Kobina, 21 Oct 2026: "I want to be able to view the vehicles in the assets browser like the
// people"): every model the traffic draws, the eight built here and his converted cars, as cards (the Assets panel's
// Vehicles, the Cars row under Street life) and a window over the editor like the people library's: the cards at the
// left, the vehicle large in the middle at the level of detail chosen, drawn as the game draws it
// (src/editor/vehiclePreview.ts), and what it is and costs at the right. What the picture wears (paint, a taxi's wings,
// brakes, night, the steering) is the picture's only. Esc or the close button close it; ← → the next.
// Its Edit tab, a converted car's editor (Kobina: "can we add tools to manually edit the car like we do for the people?",
// then "add tools for selecting the parts, like wheels panels etc. with transform tools ... icons and mouse cursors
// should match", "view the mesh and change the part a triangle belong to and also edit the triangles", number plates
// shown and placed, a taxi's weight): the main editor's tools down the picture's side, with its icons, cursors and keys
// (src/editor/gizmo.ts: Select V, Move M, Turn R, Stretch S, Orbit O, Pan H) and the part brush (B, E); a selection of
// triangles (one, a piece, a part, a wheel, a box), moved, turned or stretched with the editor's gizmo, made a part,
// deleted, split, flipped (src/editor/carMesh.ts); the wheels; the number plates, shown where they will be and moved
// with the gizmo; how common it is and how often a taxi. They are the Cars row's (src/editor/modules/carEdits.tsx,
// src/npc/carEdits.ts): an undo takes one back, Save keeps them, and Pack makes them the game's. And SketchUp's way with
// edges and vertices (Kobina, 22 Oct 2026): Select Vertices and Edges (A, the main editor's node arrow and cursor) and the
// Line tool (L, with SketchUp's Endpoint, Midpoint and On Edge), their rules in src/editor/carTopo.ts.
import { Component, Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { create } from 'zustand';
import { ArrowUpFromLine, Circle, ScanEye, Triangle, CircleDot, CircleHelp, DoorOpen, Eraser, FlipVertical2, Grid3x3, Hexagon, Merge, Package, Pencil, Plus, RectangleHorizontal, Scissors, Shapes, Sparkles, Square, Trash2 } from 'lucide-react';
import { Matrix4, Ray, Vector3 } from 'three';
import { useEditor } from '@sculptor/state/store';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { contextMenuSession, openMenuAt } from '@sculptor/ui/ContextMenu';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useHoldGame } from '../hold';
import { saveAll } from '../actions';
import { UndoRedo } from './HistoryMenu';
import { Panel } from './panel/Panel';
import { button, buttons, custom, group, note, row, section, select, slider, toggle, type Items } from './panel/items';
import { setData, setDataStep } from './props';
import {
  HOME_TILT, HOME_TURN, LEVELS, LEVEL_WHERE, PARTS, PART_CLASSES, VehicleStage, defaultCarLook, packedEdits, partName, partsFrom, partsRuns, vehicleList, vehiclePictures,
  type CarEdits, type CarLook, type GizmoDone, type Snap, type VehicleInfo, type WheelRec,
} from '../vehiclePreview';
import { OP, PLATE_H, PLATE_W, idsAfter, idsOfRuns, opsArray, opsFrom, platesArray, platesFrom, platesFromModel, runsOf, type GeoOp, type Plate } from '../carMesh';
import { closeTriangle, closeVertices, collapse, connect, deleteEdges, edgeThrough, edgesOn, facesOn, fills, noSiblingWhy, siblings, splitEdgeAt, vpos, type Topo } from '../carTopo';
import { flatRegion, imprint, normalOf, planeOf, polygon, pushPull, rayPlane, rectangle, rimOf, standing, type Plane } from '../carShapes';
import { ARROW as NODE_ARROW, NODE_CURSOR } from '../handleHover';
import { filledPointerCursor, pointerCursor } from '../pathCursor';
import { GLASSES, MATERIALS, fromLibrary, isGlass, sameLook, specsFrom, specsValue, type MaterialSpec } from '../../render/surfaceMaterial';
import { LookPanel } from './look/LookPanel';
import { CAMERA_TOOLS, TRANSFORM_TOOLS, gizmoMode, toolCursor } from '../gizmo';
import { authorOf, carsRoot, licenceOf, useCars, type Car } from '../carLibrary';
import { colourWord, inRuns, modelLooks, nameless, sourceMaterials, type ModelLook, type SourceMaterial } from '../carSource';
import {
  CARS, TAXI_ROLES, cabinKey, driverKey, finishKey, geoKey, headlightsKey, matsKey, offKey, partsKey, piecesKey, platesKey, reflectorsKey, taxiKey, useKey, weightKey, wheelMovesKey,
  wheelSecKey, wheelsKey, panelMarksKey, outlinesKey, gripsKey, hingesKey,
} from '../../npc/carEdits';
import { BODY_COLOUR, GRIP_MARKS, HINGES, OPEN_ALL, PANEL_KINDS, gripsNow, hingeOf, hingeWhole, hingesNow, outlinesNow, usualDeg, type Hinge } from '../carPanels';
import type { PanelOutline } from '../../npc/assets';
import { DRIVER_CONTROLS } from '../../npc/driverPose';
import { poseItems } from './poseItems';
import { HEADLIGHT_FIELDS, headlightDefault } from '../../npc/headlights';
import { LAMP_NAMES, LAMP_PARTS, reflectorSettings } from '../../npc/reflectors';
import { addCar, editsHash, needsPack, onPacked, packBlocked, packCars, packedWith, readCatalogue, removeCar, useCatalogue, usePack, type NewCar } from '../carPack';
import { PickIcon } from './pickIcons';
import { GRIP_PATH } from './gripIcon';
import { ViewGizmo, type GizmoKey, type ViewGizmoDriver } from './ViewGizmo';
import './carsLibrary.css';

const root = () => `${host().dataRoot}npc/`;

// the car editor's own glyphs, in the editor's registry (so its cursors are built from them as the main tools' are)
registerIcon('car.erase', Eraser);
registerIcon('car.mesh', Grid3x3);
registerIcon('car.through', ScanEye);
registerIcon('car.close', Triangle);
registerIcon('car.parts', Shapes);
registerIcon('car.outline', Hexagon);
// (where the hands go: a hand on a steering wheel, traced from Kobina's picture: src/editor/ui/gripIcon.ts)
registerIcon('car.grip', (p: { size?: number | string; className?: string }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="currentColor" stroke="none" className={p.className}>
    <path d={GRIP_PATH} fillRule="evenodd" />
  </svg>
));
registerIcon('car.panels', DoorOpen);
registerIcon('car.finish', Sparkles);
registerIcon('car.split', Scissors);
registerIcon('car.flip', FlipVertical2);
registerIcon('car.wheel', CircleDot);
registerIcon('car.plate', RectangleHorizontal);
registerIcon('car.delete', Trash2);
registerIcon('car.help', CircleHelp);
registerIcon('car.line', Pencil);
registerIcon('car.merge', Merge);
registerIcon('car.pack', Package);
registerIcon('car.add', Plus);
registerIcon('car.rect', Square);
registerIcon('car.circle', Circle);
registerIcon('car.poly', Hexagon);
registerIcon('car.push', ArrowUpFromLine);
// (the vertex and edge selection's: Kobina's node arrow, the main editor's cursor over a path's nodes, src/editor/handleHover.ts)
registerIcon('car.vsel', (p: { size?: number | string; strokeWidth?: number | string; className?: string }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={p.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" className={p.className}>
    <path d={NODE_ARROW} transform="translate(1.5 0.5)" />
  </svg>
));

/** the roles, in the order the cards show them (layout.ts MODELS) */
const ROLE_TITLES: Record<string, string> = { sedan: 'Sedans', hatch: 'Hatchbacks', suv: 'SUVs', pickup: 'Pickups', trotro: 'Trotros', truck: 'Lorries', bus: 'Buses', moto: 'Okadas' };
const ROLE_ONE: Record<string, string> = { sedan: 'sedan', hatch: 'hatchback', suv: 'SUV', pickup: 'pickup', trotro: 'trotro', truck: 'lorry', bus: 'bus', moto: 'okada' };

// ---- the list and the cards' pictures, read and drawn once a session (when the cards are first shown), and again once
// the cars are packed
const useList = create<{ list: VehicleInfo[] | null; urls: Record<number, string>; failed: string; version: number }>(() => ({ list: null, urls: {}, failed: '', version: 0 }));
let asked = false;
/** a car to open once the list is read again (one just added) */
let openAfter: string | null = null;
function loadList(): void {
  if (asked) return;
  asked = true;
  vehicleList(root())
    .then(async (list) => {
      useList.setState({ list, failed: '' });
      packedWith(await packedEdits(root()));
      void readCatalogue();
      if (openAfter) { const n = list.find((x) => x.name === openAfter); openAfter = null; if (n) openVehicles(n.slot); }
      // (the window on a slot there is no longer, the last car removed: the last there is)
      const o = useOpen.getState().slot;
      if (o !== null && list.length && !list.some((x) => x.slot === o)) openVehicles(list[list.length - 1].slot);
      const urls = await vehiclePictures(root(), list.map((v) => v.slot));
      useList.setState({ urls: Object.fromEntries(urls) });
    })
    .catch((e: unknown) => { asked = false; useList.setState({ failed: e instanceof Error ? e.message : String(e) }); });
}
onPacked(() => {
  asked = false;
  useList.setState((s) => ({ list: null, urls: {}, failed: '', version: s.version + 1 }));
  loadList();
});

// ---- the window's state: open on a model's slot, or closed
const useOpen = create<{ slot: number | null }>(() => ({ slot: null }));
export const openVehicles = (slot: number) => useOpen.setState({ slot });
const close = () => useOpen.setState({ slot: null });

/** the cars' edits now (the Cars row's record) */
const useEdits = () => useEditor((s) => s.entities[CARS]?.data);
type Edits = Record<string, unknown> | undefined;
const num = (ed: Edits, k: string): number | undefined => (typeof ed?.[k] === 'number' ? ed[k] as number : undefined);
const weightOf = (v: VehicleInfo, ed: Edits): number => num(ed, weightKey(v.name)) ?? v.weight;
/** how often it is the car a taxi is (src/npc/carEdits.ts taxiNow) */
const taxiOf = (v: VehicleInfo, ed: Edits): number => num(ed, taxiKey(v.name)) ?? (TAXI_ROLES.has(v.roleIndex) && !v.built ? weightOf(v, ed) : 0);

/** what a model is in the traffic now (Quality.lifeCars 2: the converted cars in place of the built models of their roles) */
function inTraffic(v: VehicleInfo, list: readonly VehicleInfo[], ed: Edits): string {
  const mates = list.filter((x) => x.role === v.role && weightOf(x, ed) > 0), sum = mates.reduce((a, x) => a + weightOf(x, ed), 0);
  if (v.built && v.weight <= 0) return `Its far level only: every ${ROLE_ONE[v.role]} beyond the middle range. Up close, the converted cars take its place.`;
  const w = weightOf(v, ed), share = sum > 0 ? Math.round((100 * w) / sum) : 0;
  return w <= 0 ? 'Not in the traffic (weight 0)' : `${share}% of the ${ROLE_ONE[v.role]}s${mates.length > 1 ? ` (weight ${+w.toFixed(2)} of ${+sum.toFixed(2)})` : ''}`;
}
function asTaxi(v: VehicleInfo, list: readonly VehicleInfo[], ed: Edits): string {
  const t = taxiOf(v, ed), sum = list.filter((x) => !x.built).reduce((a, x) => a + taxiOf(x, ed), 0);
  return t <= 0 ? 'Never a taxi.' : `${Math.round((100 * t) / Math.max(sum, 1e-6))}% of the taxis (a fifth of the traffic is taxis).`;
}

/** a converted car left out of the game (`<id>:o` 0) */
const offOf = (v: VehicleInfo, ed: Edits): boolean => !v.built && num(ed, offKey(v.name)) === 0;

/** which cars have edits */
const editedIds = (ed: Edits): Set<string> => new Set(Object.keys(ed ?? {}).filter((k) => /:[kpwxgndq]$/.test(k)).map((k) => k.slice(0, -2)));

function Card({ v, on, onPick }: { v: VehicleInfo; on: boolean; onPick: (slot: number) => void }) {
  const url = useList((s) => s.urls[v.slot]);
  const list = useList((s) => s.list) ?? [];
  const ed = useEdits();
  const tris = v.levels[0]?.tris ?? 0;
  const off = v.built && v.weight <= 0, changed = editedIds(ed).has(v.name), hidden = offOf(v, ed);
  return (
    <button type="button" className={`face-card veh-card ${on ? 'on' : ''} ${hidden ? 'veh-card-off' : ''}`} onClick={() => onPick(v.slot)}
      title={`${v.title}: ${v.len.toFixed(2)} × ${v.wid.toFixed(2)} × ${v.hgt.toFixed(2)} m, ${tris.toLocaleString()} triangles near\n${hidden ? 'Not in the game' : inTraffic(v, list, ed)}${changed ? '\nEdited in this viewer' : ''}\n\nClick to view it`}>
      {url ? <img src={url} alt="" draggable={false} /> : <span className="face-card-wait" />}
      <span className="face-card-name">{changed ? '• ' : ''}{v.title.replace(/ \(built here\)$/, '')}</span>
      {(v.built || off || hidden) && <span className="face-card-sub">{hidden ? 'not in game' : off ? 'far only' : 'built'}</span>}
    </button>
  );
}

/** the traffic's models as cards by role; `selected` marked; a click opens the window on it (or `onPick`) */
export function VehicleCards({ selected, onPick }: { selected?: number; onPick?: (slot: number) => void }) {
  useEffect(() => { loadList(); }, []);
  const list = useList((s) => s.list), failed = useList((s) => s.failed);
  if (failed) return <p className="veh-note">The vehicles could not be read: {failed}</p>;
  if (!list) return <p className="veh-note">Reading the vehicles…</p>;
  const roles = Object.keys(ROLE_TITLES).filter((r) => list.some((v) => v.role === r));
  return (
    <div className="face-cards">
      {roles.map((r) => (
        <div key={r}>
          <h4>{ROLE_TITLES[r]}</h4>
          <div className="face-grid veh-grid">
            {list.filter((v) => v.role === r).map((v) => <Card key={v.slot} v={v} on={selected === v.slot} onPick={onPick ?? openVehicles} />)}
          </div>
        </div>
      ))}
    </div>
  );
}

/** the same cards in the window's list: a panel group a role, each collapsible */
function VehicleGroups({ selected, onPick }: { selected: number; onPick: (slot: number) => void }) {
  const list = useList((s) => s.list), failed = useList((s) => s.failed);
  const removed = useCatalogue((s) => s.removed), busy = useCatalogue((s) => s.busy), packing = usePack((s) => s.running);
  if (failed) return <p className="veh-note">The vehicles could not be read: {failed}</p>;
  if (!list) return <p className="veh-note">Reading the vehicles…</p>;
  const roles = Object.keys(ROLE_TITLES).filter((r) => list.some((v) => v.role === r));
  return <Panel body items={[...roles.map((r) => {
    const of = list.filter((v) => v.role === r);
    return group(`${ROLE_TITLES[r]} · ${of.length}`, [custom(r, () => (
      <div className="face-grid veh-grid">{of.map((v) => <Card key={v.slot} v={v} on={selected === v.slot} onPick={onPick} />)}</div>
    ))], { tone: 'plain', key: r });
  }), removed.length > 0 && group(`Removed · ${removed.length}`, [
    note('Out of the catalogue, kept in models/removed-cars: Restore brings one back (and packs the cars).', { inline: true }),
    custom('removed', () => (
      <div className="veh-removed">{removed.map((c) => (
        <div key={c.id} className="veh-removed-row" title={c.id}>
          <span>{c.title}<small>{ROLE_ONE[c.role] ?? c.role}</small></span>
          <button type="button" className="car-btn" disabled={!!busy || packing} onClick={() => void removeCar(c.id, true)}>{busy === c.id ? 'Restoring…' : 'Restore'}</button>
        </div>
      ))}</div>
    )),
  ], { tone: 'plain', key: 'removed', open: false })].filter(Boolean) as Items} />;
}

/** the packer's progress: running, its last lines, or how it ended */
export function PackStatus() {
  const st = usePack();
  if (!st.running && st.ok === null) return null;
  return (
    <div className={`veh-pack ${st.ok === false ? 'bad' : ''}`}>
      <div className="veh-pack-head"><span>{st.running ? 'Packing the cars…' : st.ok ? `Packed at ${new Date(st.at).toLocaleTimeString()}: Reload to see them in the traffic` : `Not packed: ${st.error}`}</span>
        {!st.running && <button type="button" className="veh-ghost" title="Hide" aria-label="Hide" onClick={() => usePack.setState({ ok: null })}><Icon name="x" size={13} /></button>}</div>
      {st.tail.length > 0 && <pre title="The packer's last lines">{st.tail.slice(-6).join('\n')}</pre>}
    </div>
  );
}

// ---- the window
export function VehiclesModal() {
  const slot = useOpen((s) => s.slot);
  const editing = useEditor((s) => s.editing);
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('vehicles', slot !== null && editing);
  if (slot === null || !editing) return null;
  return <Guard><Window slot={slot} /></Guard>;
}

/** (a fault in the window shows here and closes with it, instead of taking the editor down) */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
  override state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fmod clay" role="dialog" aria-label="Vehicles">
        <header className="fmod-title"><h2><Icon name="streetlife" size={18} /> Vehicles</h2><p>The viewer failed: {this.state.err}</p></header>
        <button type="button" className="bgrid-x fmod-x" title="Close" aria-label="Close" onClick={() => { this.setState({ err: null }); close(); }}><Icon name="x" size={20} /></button>
      </div>
    );
  }
}

const mb = (b: number) => (b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** what a model is in the traffic, in a few words (the whole of it in `inTraffic`) */
function trafficShort(v: VehicleInfo, list: readonly VehicleInfo[], ed: Edits): string {
  if (v.built && v.weight <= 0) return 'Far level only';
  const mates = list.filter((x) => x.role === v.role && weightOf(x, ed) > 0), sum = mates.reduce((a, x) => a + weightOf(x, ed), 0), w = weightOf(v, ed);
  return w <= 0 ? 'Not in the traffic' : `${sum > 0 ? Math.round((100 * w) / sum) : 0}% of the ${ROLE_ONE[v.role]}s`;
}

/** what the panel says of a model: what it is, and each level's triangles and download (where each is drawn: its tip) */
function infoItems(v: VehicleInfo, list: readonly VehicleInfo[], ed: Edits, credit: ReactNode | null, lv: number, game: Items): Items {
  const far = v.built ? null : list.find((x) => x.built && x.role === v.role);
  const role = ROLE_ONE[v.role];
  return [
    group('This vehicle', [
      row('Role', role[0].toUpperCase() + role.slice(1)),
      row('Size', `${v.len.toFixed(2)} × ${v.wid.toFixed(2)} × ${v.hgt.toFixed(2)} m`),
      row('In traffic', <span title={inTraffic(v, list, ed)}>{offOf(v, ed) ? 'Not in the game' : trafficShort(v, list, ed)}</span>),
      row('Wheels', v.wheels ? 'Turn and steer' : 'Stand still'),
      credit ? custom('credit', () => credit) : null,
    ], { tone: 'plain', key: 'what' }),
    ...game,
    group('Levels of detail', [
      custom('levels', () => (
        <table className="veh-levels">
          <thead><tr><th /><th>Triangles</th><th>Download</th></tr></thead>
          <tbody>{LEVELS.map((name, k) => {
            const L = v.levels[k] ?? (k === 2 && far ? far.levels[2] : null);
            return (
              <tr key={k} className={lv === k ? 'on' : ''} title={`${name}: ${LEVEL_WHERE[k]}${L ? `\n${L.verts.toLocaleString()} vertices` : ''}`}>
                <th>{name.replace(/ \(.*\)/, '')}</th><td>{L ? L.tris.toLocaleString() : '–'}</td><td>{L ? mb(L.bytes) : '–'}</td>
              </tr>
            );
          })}</tbody>
        </table>
      )),
      far && note(`Far: the ${far.title.replace(/ \(built here\)$/, '').toLowerCase()} built here.`, { inline: true }),
    ], { tone: 'plain', key: 'levels' }),
  ];
}

/** take a key of the Cars row's record away (back to as packed), one step */
function resetKey(key: string, label: string): void {
  const st = useEditor.getState(), e = st.entities[CARS];
  if (!e || e.data[key] === undefined) return;
  st.pushHistory(label);
  const data = { ...e.data };
  delete data[key];
  st.updateEntity(CARS, { data });
}

/** a row of small buttons (the panel's own are wide and loud: these are the selection's quick verbs) */
interface Mini { label: ReactNode; title?: string; on?: boolean; off?: boolean; onClick: (e: { ctrlKey: boolean; metaKey: boolean }) => void }
/** a panel's name in words (src/editor/carPanels.ts PANEL_KINDS: by name or id; 0 the body) */
const panelLabel = (k: string | number) => PANEL_KINDS.find((x) => x.name === k || x.id === k)?.label.toLowerCase() ?? 'body';
/** the parts explorer shut, whole and showing everything */
const NO_EXPLORE: { open: number[]; only: string[] } = { open: Array.from({ length: 16 }, () => 0), only: [] };
const minis = (key: string, list: (Mini | false | null | undefined)[]) => custom(key, () => (
  <div className="veh-btns">{list.filter(Boolean).map((b, k) => {
    const x = b as Mini;
    return <button key={k} type="button" className={`car-btn ${x.on ? 'on' : ''}`} title={x.title} disabled={x.off} onClick={x.onClick}>{x.label}</button>;
  })}</div>
));

/** the parts as swatches: a click makes the selection that part (or chooses the brush's) */
function PartPicker({ part, onPick, label, now }: { part: number | null; onPick: (id: number) => void; label: string; now?: readonly PartCount[] }) {
  const total = now?.reduce((a, x) => a + x.n, 0) ?? 0;
  return (
    <div className="veh-parts" role="group" aria-label={label}>
      {PARTS.map((p) => {
        const c = now?.find((x) => x.part === p.id)?.n ?? 0;
        return (
          <button key={p.id} type="button" className={`${p.id === part ? 'on' : ''} ${c ? 'now' : ''}`} onClick={() => onPick(p.id)}
            title={`${p.hint}${c ? `\n\nNow: ${c === total ? 'all' : c.toLocaleString()} of the ${total.toLocaleString()} selected` : ''}`}>
            <span className="veh-sw" style={{ background: p.colour }} />{p.name}{c > 0 && <span className="veh-part-n">{c === total ? 'all' : c.toLocaleString()}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** what a selection is now: a part each, how many of it */
interface PartCount { part: number; n: number }

/** the panels and the body in the Panels view's colours (src/editor/carPanels.ts PANEL_KINDS; 0 the body) */
const PANEL_ROWS: readonly { id: number; label: string; colour: string }[] = [...PANEL_KINDS.map((k) => ({ id: k.id as number, label: k.label as string, colour: k.colour as string })),
  { id: 0, label: 'Body', colour: BODY_COLOUR }];
const panelRow = (id: number) => PANEL_ROWS.find((r) => r.id === id) ?? PANEL_ROWS[PANEL_ROWS.length - 1];
/** what a selection is now: a panel each, how many of it */
interface PanelCount { panel: number; n: number }

/** the panels as swatches, as the parts are (PartPicker): a click puts the selection in that panel, Body in none */
function PanelPicker({ now, onPick }: { now: readonly PanelCount[]; onPick: (id: number) => void }) {
  const total = now.reduce((a, x) => a + x.n, 0);
  return (
    <div className="veh-parts" role="group" aria-label="Put the selection in a panel">
      {PANEL_ROWS.map((r) => {
        const c = now.find((x) => x.panel === r.id)?.n ?? 0;
        return (
          <button key={r.id} type="button" className={c ? 'now' : ''} onClick={() => onPick(r.id)}
            title={`${r.id ? `Make them part of the ${r.label.toLowerCase()} (on the side each is on)` : 'No panel: they stay with the body'}${c ? `\n\nNow: ${c === total ? 'all' : c.toLocaleString()} of the ${total.toLocaleString()} selected` : ''}`}>
            <span className="veh-sw" style={{ background: r.colour }} />{r.label}{c > 0 && <span className="veh-part-n">{c === total ? 'all' : c.toLocaleString()}</span>}
          </button>
        );
      })}
    </div>
  );
}

/** the selection's panels as chips, most first (as PartsNow's parts) */
function PanelsNow({ now, max = 4 }: { now: readonly PanelCount[]; max?: number }) {
  if (!now.length) return null;
  const total = now.reduce((a, x) => a + x.n, 0), shown = now.slice(0, max), more = now.length - shown.length;
  return (
    <span className="veh-isnow" title={now.map((x) => `${panelRow(x.panel).label}: ${x.n.toLocaleString()}`).join('\n')}>
      {shown.map((x) => (
        <span key={x.panel} className="veh-chip">
          <span className="veh-sw" style={{ background: panelRow(x.panel).colour }} />
          {panelRow(x.panel).label}{now.length > 1 && <b>{x.n === total ? '' : ` ${Math.round((100 * x.n) / total)}%`}</b>}
        </span>
      ))}
      {more > 0 && <span className="veh-chip veh-chip-more">+{more} more</span>}
    </span>
  );
}

/** the selection's parts as chips, most first (`max`: the first few, then "and n more") */
function PartsNow({ now, edited, max = 4 }: { now: readonly PartCount[]; edited?: number; max?: number }) {
  if (!now.length) return null;
  const total = now.reduce((a, x) => a + x.n, 0), shown = now.slice(0, max), more = now.length - shown.length;
  return (
    <span className="veh-isnow" title={`${now.map((x) => `${partName(x.part)}: ${x.n.toLocaleString()}`).join('\n')}${edited ? `\n\n${edited.toLocaleString()} of them set here, the rest as the packer found them` : '\n\nAs the packer found them'}`}>
      {shown.map((x) => (
        <span key={x.part} className="veh-chip">
          <span className="veh-sw" style={{ background: PARTS.find((p) => p.id === x.part)?.colour ?? '#777' }} />
          {partName(x.part)}{now.length > 1 && <b>{x.n === total ? '' : ` ${Math.round((100 * x.n) / total)}%`}</b>}
        </span>
      ))}
      {more > 0 && <span className="veh-chip veh-chip-more">+{more} more</span>}
    </span>
  );
}

/** the editor's tools down the picture's side: the main editor's transform tools and camera tools (their icons, names
 *  and keys: src/editor/gizmo.ts), and the part brush */
type Tool = 'select' | 'move' | 'rotate' | 'scale' | 'paint' | 'erase' | 'orbit' | 'pan' | 'vsel' | 'line' | 'rect' | 'circle' | 'poly' | 'push' | 'outline' | 'grip';
/** SketchUp's: vertices and edges selected (the main editor's node arrow), and its line tool */
const PATH_TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: 'vsel', icon: 'car.vsel', label: 'Select Vertices and Edges (A): click near one, or drag a box; Delete erases them', key: 'a' },
  { id: 'line', icon: 'car.line', label: 'Line (L): click point after point on vertices and edges; a line across a face splits it, a loop that closes makes a face; Esc ends', key: 'l' },
];
const BRUSH_TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: 'paint', icon: 'paint', label: 'Paint Part (B): paint the part (or the panel: a door, the bonnet, the boot, a bumper) chosen over what is under the brush', key: 'b' },
  { id: 'erase', icon: 'car.erase', label: 'Erase Part (E): paint triangles back to what the packer found (their panel, with a panel chosen)', key: 'e' },
  { id: 'outline', icon: 'car.outline', label: 'Panel Outline (K): where a panel is cut, seen from the side: drag its points, click its edge for a new one, Delete takes the one in hand away', key: 'k' },
  { id: 'grip', icon: 'car.grip', label: 'Hands (G): where the hands go, the steering wheel and the doors\' handles: choose one in the Panel section and click it on the car', key: 'g' },
];
/** a place in the car's frame (a vertex selected is kept by its place: the model is made again after every edit) */
type P3 = [number, number, number];
const p3 = (v: Vector3): P3 => [v.x, v.y, v.z];
const same3 = (a: P3, b: P3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2 < 1e-10;
/** what a click of the vertex and edge selection takes */
type PathPick = 'both' | 'verts' | 'edges';
type Pick = 'triangle' | 'piece' | 'part' | 'wheel';
/** the key held to add to a selection (Kobina, 21 Oct 2026: Ctrl, or Cmd on a Mac), as its name shows */
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const ADD_KEY = MAC ? '⌘' : 'Ctrl';
/** SketchUp's shapes and Push/Pull (src/editor/carShapes.ts; Kobina, 24 Oct 2026); the Rectangle's key is Shift+R (R
 *  turns) */
const SHAPE_TOOLS: { id: Tool; icon: string; label: string; key: string }[] = [
  { id: 'rect', icon: 'car.rect', label: `Rectangle (⇧R): click two corners on a face, or drag from one to the other; ${ADD_KEY} makes it a square; type its sides (mm, as 400,200) and Enter`, key: '' },
  { id: 'circle', icon: 'car.circle', label: 'Circle (C): click its middle on a face, then its edge, or drag; type its radius (mm) and Enter, or its sides as 32s', key: 'c' },
  { id: 'poly', icon: 'car.poly', label: `Polygon (N): click its middle on a face, then a corner, or drag; ${ADD_KEY} keeps it upright (a side level at its foot); type its radius (mm) and Enter, or its sides as 8s`, key: 'n' },
  { id: 'push', icon: 'car.push', label: `Push/Pull (P): click a face (or the selection) and move, then click, or drag; ${ADD_KEY} leaves a face where it was; type the distance (mm) and Enter`, key: 'p' },
];
const SHAPES = new Set<Tool>(['rect', 'circle', 'poly']);
/** the tools a press and a drag draw with, not turn the camera */
const DRAWS = new Set<Tool>(['line', 'rect', 'circle', 'poly', 'push']);
const TOOL_KEYS: Record<string, Tool> = Object.fromEntries([...TRANSFORM_TOOLS, ...PATH_TOOLS, ...SHAPE_TOOLS, ...BRUSH_TOOLS, ...CAMERA_TOOLS].filter((t) => t.key).map((t) => [t.key, t.id as Tool]));
const SHAPE_NAMES: Record<string, string> = { rect: 'rectangle', circle: 'circle', poly: 'polygon' };
/** a length for the measurements (m in, mm out) */
const mmOf = (m: number) => `${Math.round(m * 1000).toLocaleString()} mm`;
/** (on a Mac, Ctrl-click is the right-click: the menu) */
const adds = (e: { ctrlKey: boolean; metaKey: boolean }) => (MAC ? e.metaKey : e.ctrlKey || e.metaKey);
/** what a click takes, in the order the Select tool's shortcut cycles them (V again; 1, 2, 3, 4) */
const PICKS: readonly Pick[] = ['triangle', 'piece', 'part', 'wheel'];
/** the wheels by their number in a wheel selection and in `<id>:v` (the left at -z) */
const WHEEL_NAMES = ['front left', 'front right', 'rear left', 'rear right'];
const wheelWords = (ws: readonly number[]) => (ws.length === 4 ? 'every wheel' : ws.length === 1 ? `the ${WHEEL_NAMES[ws[0]]} wheel` : `the ${ws.map((w) => WHEEL_NAMES[w]).join(', ')} wheels`);

/** how far over and under the car the camera goes in Edit (radians from level: all but straight down or up) */
const TILT_MAX = 1.569;
/** the view gizmo's bubbles here: the car's own axes (X its nose, Y up, Z its right) */
const CAR_GIZMO_TITLES: Record<GizmoKey, string> = {
  'x+': 'From the front (+X, its nose)',
  'x-': 'From the back (−X)',
  'y+': 'From above (+Y), the nose up',
  'y-': 'From under (−Y), the nose up',
  'z+': 'From its right side (+Z)',
  'z-': 'From its left side (−Z)',
  home: 'Reset the view: the whole car, as at first',
};
/** where a click on a bubble turns the car and tilts the camera: level from the ends and sides, the nose up the
 *  picture from above and under */
const GIZMO_TO: Record<Exclude<GizmoKey, 'home'>, [number, number]> = {
  'x+': [-Math.PI / 2, 0], 'x-': [Math.PI / 2, 0], 'z+': [0, 0], 'z-': [Math.PI, 0], 'y+': [Math.PI / 2, TILT_MAX], 'y-': [-Math.PI / 2, -TILT_MAX],
};

/** what the picture wears and the edit tools' settings, kept while the window moves from car to car */
let kept: CarLook = defaultCarLook();
let keptLevel = 0;
const tk = { mode: 'view' as 'view' | 'edit', tool: 'select' as Tool, pick: 'piece' as Pick, part: 3, brush: 14, tol: 1, crease: 180, view: 'parts' as 'finish' | 'parts' | 'panels', wire: false,
  /** the mesh's edges and vertices behind the faces seen shown too (X; Kobina, 24 Oct 2026: off, only those facing the
   *  camera show, "then put the current behaviour behind a toggle") */
  through: false,
  /** the selection alone shown (View menu: Selection only) */
  alone: false,
  driver: null as 'm' | 'f' | null, lib: true, ctl: true, path: 'both' as PathPick, segs: 24, sides: 6,
  /** the Shapes group's tool shown on its button (the last chosen) */
  shape: 'rect' as Tool };

/** a shape being drawn: its tool, its plane (the face's under its first click), its first point, the triangle it starts
 *  on (whose look it takes) and the flat face it may be cut into, of the model as it was then */
interface Draft { tool: Tool; P: Plane; a: Vector3; from: number; region: number[]; of: Topo }
/** a face Push/Pull takes: its triangles (as drawn in model `of`), the way they face, where the pointer met them, their
 *  rim, whether they stand free (no face beside them: a copy stays as the floor), the triangle whose look the walls take,
 *  whether they are the selection */
interface PushFace { of: Topo; tris: number[]; n: Vector3; at: Vector3; rim: [Vector3, Vector3][]; free: boolean; from: number; sel: boolean }
/** a point's place along the line through `o` along unit `n` nearest the ray (line to line; the line square to the view:
 *  NaN) */
function axisT(o: Vector3, n: Vector3, ray: Ray): number {
  const w0 = o.clone().sub(ray.origin), b = n.dot(ray.direction), den = 1 - b * b;
  return den < 1e-9 ? NaN : (b * ray.direction.dot(w0) - n.dot(w0)) / den;
}

/** the floating panels' widths and the room round them (px; the window's frame: 18 round the picture, 50 at its top) */
const LIB_W = 300, CTL_W = 340, GAP = 10, EDGE = 18, RAIL = 36;

function Window({ slot }: { slot: number }) {
  const list = useList((s) => s.list);
  const version = useList((s) => s.version);
  const { cars } = useCars(true);
  const ed = useEdits();
  const v = list?.find((x) => x.slot === slot) ?? null;
  const [look, setLookState] = useState<CarLook>(kept);
  // the parts explorer (View's Parts): its doors, windows, lids and bumper halves as set here, and the parts shown alone;
  // the picture's only, back to shut and whole with another car
  const [explore, setExplore] = useState<{ open: number[]; only: string[] }>(NO_EXPLORE);
  /** Edit's Open: the panels opened as they are designated here, saved or not, each on its own, a door apart from its
   *  pair (VehicleStage.openMask: bit k, the hinges' slot k: PANEL_KINDS[k >> 1], its left then its right) */
  const [openMask, setOpenMask] = useState(0);
  /** the packer's own result for this car shown in place of the editor's copy (tools/npc/carpreview.py): on, being
   *  made, what went wrong, and a step each time one arrives */
  const [prev, setPrev] = useState<{ on: boolean; busy: boolean; error: string; n: number }>({ on: false, busy: false, error: '', n: 0 });
  const setLook = (l: CarLook) => { kept = l; setLookState(l); };
  const [level, setLevelState] = useState(keptLevel);
  const setLevel = (l: number) => { keptLevel = l; setLevelState(l); };
  const [t, setT] = useState(tk);
  const setTk = (p: Partial<typeof tk>) => { Object.assign(tk, p); setT({ ...tk }); };
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const stage = useRef<VehicleStage | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [drawn, setDrawn] = useState<{ tris: number; calls: number } | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [marquee, setMarquee] = useState<[number, number, number, number] | null>(null);
  const [help, setHelp] = useState(false);
  // the vertices and edges selected (by place), what is under the pointer to snap to, the line tool's last point
  const [vsel, setVsel] = useState<P3[]>([]);
  const [esel, setEsel] = useState<[P3, P3][]>([]);
  const [hover, setHover] = useState<Snap | null>(null);
  const [chain, setChain] = useState<Snap | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  // a shape being drawn, the face Push/Pull would take and the one it pushes (with where the press was), the numbers typed
  // for either (SketchUp's measurements), and whether the modifier is held (a square, upright, a face left)
  const [draft, setDraft] = useState<Draft | null>(null);
  const [pushFace, setPushFace] = useState<PushFace | null>(null);
  const [push, setPush] = useState<(PushFace & { t0: number; p0: { x: number; y: number } }) | null>(null);
  const [typed, setTyped] = useState('');
  const [held, setHeld] = useState(false);
  const pushKey = useRef<{ of: Topo | null; id: number }>({ of: null, id: -1 });
  const flyout = useRef(false);
  const helpOpen = useRef(false);
  helpOpen.current = help;
  // (the picture's pixels the floating panels cover: the car is framed in the room between them)
  const insetL = t.lib ? GAP + LIB_W + GAP : 0, insetR = t.ctl ? GAP + CTL_W + GAP : 0;
  // the selection: triangles by id, or a plate (0 front, 1 rear)
  const [sel, setSel] = useState<number[]>([]);
  const [plateSel, setPlateSel] = useState<number | null>(null);
  // a selection of wheels (0 front left .. 3 rear right): their triangles are `sel`, which the gizmo moves as the wheels
  // (`<id>:v`), the centres they turn about with them; any other selection ends it
  const [wsel, setWsel] = useState<number[]>([]);
  const wselIds = useRef<number[] | null>(null);
  const wheelSel = wsel.length > 0 && sel === wselIds.current;
  // the questions over the window: before it closes with changes not saved or packed, a car to add, removing this one
  const [asking, setAsking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(false);
  const want = useRef('');
  const packing = usePack((s) => s.running), packOk = usePack((s) => s.ok), packedHash = usePack((s) => s.packed);
  const dirty = useEditor((s) => s.dirty);
  // (changes the packer reads that the game does not have yet)
  const unpacked = useMemo(() => packedHash !== null && packedHash !== editsHash(ed), [ed, packedHash]);
  // (the packer's preview of this car: made from the edits as they are, out of date once they change)
  const previewMade = ready && v && !v.built ? stage.current?.previewOf(slot) ?? null : null;
  const previewStale = previewMade !== null && previewMade !== editsHash(ed);
  const runPreview = () => {
    const st = stage.current;
    if (!st || prev.busy || packBlocked()) return;
    setPrev((o) => ({ ...o, busy: true, error: '' }));
    st.previewPack(slot, (ed ?? {}) as Record<string, unknown>, editsHash(ed))
      .then(() => { setPrev((o) => ({ on: true, busy: false, error: '', n: o.n + 1 })); setTk({ view: 'finish' }); })
      .catch((e: unknown) => setPrev((o) => ({ ...o, busy: false, error: String(e instanceof Error ? e.message : e) })));
  };
  // (a click: hidden when shown, else packed afresh, a couple of seconds, so it is the packer as it is now)
  const previewClick = () => (prev.on && previewMade && !previewStale ? setPrev((o) => ({ ...o, on: false })) : runPreview());
  /** closed, or first asked what to do with changes not saved, or saved and not packed (Kobina, 24 Oct 2026: "it should
   *  ask you to save and pack if not done"); while a pack runs it has the changes already */
  const tryClose = () => { if (!usePack.getState().running && (useEditor.getState().dirty > 0 || needsPack())) setAsking(true); else close(); };
  const endDraw = () => { setDraft(null); setPush(null); setPushFace(null); setTyped(''); pushKey.current = { of: null, id: -1 }; };
  useEffect(() => { setSel([]); setPlateSel(null); setVsel([]); setEsel([]); setChain(null); setWsel([]); setRemoving(false); endDraw(); }, [slot]);
  useEffect(() => { if (t.tool !== 'line') setChain(null); setHover(null); endDraw(); }, [t.tool, t.mode]);
  // (the modifier as held, for the shapes and Push/Pull as they are drawn)
  useEffect(() => {
    const k = (e: KeyboardEvent) => setHeld(adds(e));
    const off = () => setHeld(false);
    addEventListener('keydown', k, true);
    addEventListener('keyup', k, true);
    addEventListener('blur', off);
    return () => { removeEventListener('keydown', k, true); removeEventListener('keyup', k, true); removeEventListener('blur', off); };
  }, []);

  const car: Car | undefined = v && !v.built ? cars?.find((c) => c.id === v.name) : undefined;
  // (the edit tools are a converted car's: its near level's triangles are its source's, which the packer reads)
  const editable = !!v && !v.built;
  const edit = t.mode === 'edit' && editable;
  // its source's triangles (the packer may add tyres after them, for a car without wheels)
  const nSrc = car?.levels[0]?.triangles ?? v?.levels[0]?.tris ?? 0;
  const id = v?.name ?? '';
  const opsRec = ed?.[geoKey(id)] as number[] | undefined, partsRec = ed?.[partsKey(id)] as number[] | undefined, platesRec = ed?.[platesKey(id)] as number[] | undefined;
  const ops = useMemo(() => opsFrom(opsRec, nSrc), [opsRec, nSrc]);
  // (the ids the operations can have made: the source's, and three a split triangle)
  const nIds = useMemo(() => idsAfter(ops, nSrc), [ops, nSrc]);
  const parts = useMemo(() => partsFrom(partsRec, nSrc, nIds), [partsRec, nSrc, nIds]);
  const plates = useMemo(() => platesFrom(platesRec), [platesRec]);
  // the surfaces' materials (src/render/surfaceMaterial.ts): the list, and each id's slot (255: none)
  const matsRec = ed?.[matsKey(id)] as string | undefined, useRec = ed?.[useKey(id)] as number[] | undefined;
  const specs = useMemo(() => specsFrom(matsRec), [matsRec]);
  const matOf = useMemo(() => partsFrom(useRec, nSrc, nIds), [useRec, nSrc, nIds]);
  // the surfaces given to a wheel (1 front left .. 4 rear right; 255 none)
  const wheelRec = ed?.[wheelSecKey(id)] as number[] | undefined;
  // the wheels moved (`<id>:v`)
  const movesRec = ed?.[wheelMovesKey(id)] as number[] | undefined;
  const wheelOf = useMemo(() => partsFrom(wheelRec, nSrc, nIds), [wheelRec, nSrc, nIds]);
  // its panels: marked by triangle (`<id>:b`; 255 as packed) and its outlines now (as packed with the editor's over
  // them: `<id>:l`; src/editor/carPanels.ts)
  const marksRec = ed?.[panelMarksKey(id)] as number[] | undefined, outlinesRec = ed?.[outlinesKey(id)] as string | undefined;
  const marks = useMemo(() => partsFrom(marksRec, nSrc, nIds), [marksRec, nSrc, nIds]);
  const outlines = useMemo(() => (ready && v && !v.built ? outlinesNow(stage.current?.packedOutlines(slot), outlinesRec) : null), [outlinesRec, slot, ready, v]);
  // where the hands go: the steering wheel and the doors' handles as packed, those placed here over them (`<id>:i`)
  const gripsRec = ed?.[gripsKey(id)] as string | undefined;
  const grips = useMemo(() => (ready && v && !v.built ? gripsNow(stage.current?.packedGrips(slot), gripsRec) : null), [gripsRec, slot, ready, v]);
  const [gripAt, setGripAt] = useState<string>('wheel');
  // its panels' hinges as set here (`<id>:e`), and the panel whose hinge is in hand (none: '')
  const hingesRec = ed?.[hingesKey(id)] as string | undefined;
  const hinges = useMemo(() => hingesNow(hingesRec), [hingesRec]);
  const [hPanel, setHPanel] = useState('');
  const [hingeRow, setHingeRow] = useState<number[] | null>(null);
  const edits = useMemo<CarEdits>(() => ({ nSrc, ops, parts, plates, mats: matOf, specs: matsRec ? specs : null, wheels: wheelOf, moves: movesRec ?? null, marks, outlines, hinges }),
    [nSrc, ops, parts, plates, matOf, specs, matsRec, wheelOf, movesRec, marks, outlines, hinges]);
  // the Panel Outline tool: the panel whose outline is drawn, its point in hand, the outline as it is being dragged
  const [oPanel, setOPanel] = useState('door');
  const [oPoint, setOPoint] = useState(-1);
  const [oDraft, setODraft] = useState<number[][] | null>(null);
  const oDrag = useRef<{ i: number; at: number[][] } | null>(null);
  const outlinesShown = outlines && oDraft && outlines[oPanel] ? { ...outlines, [oPanel]: { ...outlines[oPanel], at: oDraft } } : outlines;
  const edited = parts ? parts.reduce((a, p) => a + (p !== 255 ? 1 : 0), 0) : 0;
  // the pieces grouped here (src/npc/carEdits.ts `<id>:q`: a name and triangles each; a triangle is in one at most), and
  // which piece each id is in
  const piecesRec = ed?.[piecesKey(id)] as string | undefined;
  const pieces = useMemo<{ name: string; ids: number[] }[]>(() => {
    try { return (JSON.parse(piecesRec ?? '[]') as { n: string; r: number[] }[]).map((g) => ({ name: g.n, ids: idsOfRuns(g.r) })); } catch { return []; }
  }, [piecesRec]);
  const pieceOf = useMemo(() => { const m = new Map<number, number>(); pieces.forEach((g, k) => { for (const x of g.ids) m.set(x, k); }); return m; }, [pieces]);
  const wEdit = ed?.[wheelsKey(id)] as number[] | undefined;
  const dEdit = ed?.[driverKey(id)] as number[] | undefined;
  const [drvOk, setDrvOk] = useState<boolean | null>(null);
  const wheels: WheelRec | null = wEdit && wEdit.length >= 4 ? { axles: [wEdit[0], wEdit[1]], r: wEdit[2], track: wEdit[3], steer: wEdit[4] ?? 1 } : v?.wheelRec ?? null;

  useEffect(() => { loadList(); }, []);
  useEffect(() => {
    if (!canvas.current) return;
    let st: VehicleStage;
    try { st = new VehicleStage(canvas.current, root()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); return; }
    stage.current = st;
    st.onChange = () => draw();
    // (for scripted checks: tools/editor/vehedit.mjs)
    if (import.meta.env.DEV) (window as unknown as { __vehicleStage?: VehicleStage }).__vehicleStage = st;
    st.ready().then(() => setReady(true)).catch((e: unknown) => setErr(e instanceof Error ? e.message : String(e)));
    return () => { st.dispose(); stage.current = null; setReady(false); };
  }, [version]);

  const pictureLook = (): CarLook => (edit ? { ...look, steer: 0 } : look);
  const draw = () => {
    const st = stage.current, b = box.current;
    if (!st || !b || !ready || busy) return;
    st.showParts = edit && t.view === 'parts';
    st.showPanels = edit && t.view === 'panels';
    st.outline = edit && outlinesShown && t.tool === 'outline' ? { all: outlinesShown, active: oPanel, point: oPoint } : null;
    st.grips = edit && grips && t.tool === 'grip' ? { all: grips, active: gripAt } : null;
    st.explore = edit ? NO_EXPLORE : explore;
    st.onlySel = edit && t.alone && sel.length ? sel : null;
    st.packedView = !edit;
    st.previewOn = edit && prev.on;
    st.openMask = edit && v && !v.built ? openMask : 0;
    st.hinge = edit && v && !v.built && hPanel ? hPanel : null;
    st.showDriver = drvOk ? t.driver : null;
    st.showWire = edit && t.wire;
    st.seeThrough = edit && t.through;
    st.showEdges = edit && (t.tool === 'vsel' || DRAWS.has(t.tool));
    st.showDots = edit && t.tool === 'vsel';
    st.showLoose = edit;
    // (the wheels' rings in the parts view and on wheels selected: the finish is the car as the game draws it)
    st.wheels = edit && (t.view === 'parts' || wheelSel) && wheels ? { ...wheels, moves: movesRec ?? null } : null;
    st.inset = { l: insetL, r: insetR };
    st.draw(pictureLook(), Math.max(64, b.clientWidth), Math.max(64, b.clientHeight));
    const d = st.drawn;
    setDrawn((o) => (o && o.tris === d.tris && o.calls === d.calls ? o : d));
  };
  const drawNow = useRef(draw);
  drawNow.current = draw;

  // the view gizmo (the main editor's, src/editor/ui/ViewGizmo.tsx) over this camera: the car's own axes; a drag turns
  // the car as the picture's drag does, a click turns to look along an axis over 0.35 s, the middle puts the view back
  const gizmo = useMemo<ViewGizmoDriver>(() => {
    let anim: { turn0: number; turn1: number; tilt0: number; tilt1: number; t: number; at: [number, number] } | null = null;
    const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
    return {
      titles: CAR_GIZMO_TITLES,
      axes: (out) => stage.current?.axesInView(out) ?? out.identity(),
      frames: (cb) => {
        let id = 0, last = performance.now();
        const f = (now: number) => {
          const dt = Math.min(0.1, (now - last) / 1000), st = stage.current;
          last = now;
          // (the turn of a click, unless the car was turned some other way meanwhile)
          if (anim && st && (st.turn !== anim.at[0] || st.tilt !== anim.at[1])) anim = null;
          if (anim && st) {
            anim.t = Math.min(1, anim.t + dt / 0.35);
            const k = ease(anim.t);
            st.turn = anim.turn0 + (anim.turn1 - anim.turn0) * k;
            st.tilt = anim.tilt0 + (anim.tilt1 - anim.tilt0) * k;
            anim.at = [st.turn, st.tilt];
            if (anim.t >= 1) anim = null;
            drawNow.current();
          }
          cb(dt);
          id = requestAnimationFrame(f);
        };
        id = requestAnimationFrame(f);
        return () => cancelAnimationFrame(id);
      },
      drag: (dx, dy) => {
        const st = stage.current;
        if (!st) return;
        anim = null;
        st.turn += dx * 0.01;
        st.tilt = Math.max(-TILT_MAX, Math.min(TILT_MAX, st.tilt + dy * 0.006));
        drawNow.current();
      },
      look: (key) => {
        const st = stage.current;
        if (!st) return;
        const [turn1, tilt1] = key === 'home' ? [HOME_TURN, HOME_TILT] : GIZMO_TO[key];
        if (key === 'home') { st.panX = st.panY = st.panZ = 0; st.zoom = 1; }
        anim = { turn0: st.turn, turn1: st.turn + Math.atan2(Math.sin(turn1 - st.turn), Math.cos(turn1 - st.turn)), tilt0: st.tilt, tilt1, t: 0, at: [st.turn, st.tilt] };
      },
    };
  }, []);

  // the level shown: fetched and made the first time (a converted car's near level can be tens of megabytes); editing
  // is on the near level
  const lv = edit ? 0 : v && level === 0 && !v.levels[0] ? 1 : level;
  useEffect(() => {
    const st = stage.current;
    if (!st || !ready || !v) return;
    const key = `${slot}:${lv}`;
    want.current = key;
    const L = v.levels[lv];
    setBusy(lv === 0 && L ? `Fetching the near level (${mb(L.bytes)})…` : 'Making it…');
    setErr(null);
    if (editable) st.setEdits(slot, edits);
    st.load(slot, lv)
      .then(() => { if (want.current === key) { st.pick(slot, lv); setBusy(''); } })
      .catch((e: unknown) => { if (want.current === key) { setBusy(''); setErr(e instanceof Error ? e.message : String(e)); } });
  }, [ready, slot, lv, v]);
  useEffect(() => setExplore(NO_EXPLORE), [slot]);
  // (the edits shown at once: an edit, an undo)
  useEffect(() => { if (editable) stage.current?.setEdits(slot, edits); draw(); }, [edits]);

  // the driver: the people's models fetched when first asked for, posed as edited
  useEffect(() => {
    const st = stage.current;
    if (!st || !ready || !t.driver) return;
    st.loadDriver().then((ok) => { setDrvOk(ok); draw(); }).catch(() => setDrvOk(false));
  }, [ready, t.driver]);
  useEffect(() => { if (drvOk && v) { stage.current?.poseDriver(slot, dEdit ?? null); draw(); } }, [drvOk, slot, dEdit]);

  // the selection marked, and the gizmo on it for the transform tools
  useEffect(() => {
    const st = stage.current;
    if (!st || busy) return;
    st.highlight(edit && plateSel === null ? sel : null);
    // (wheels are moved, not turned or stretched: the Move gizmo whatever the tool)
    const m0 = edit ? gizmoMode(t.tool) : null, mode = wheelSel && m0 ? 'translate' : m0;
    const T = edit && (vsel.length || esel.length) ? st.topo() : null, path = T ? resolvePath(T) : null;
    st.markPath(path?.vs ?? [], path?.es ?? []);
    // (a panel's hinge in hand, and no transform tool: the gizmo on where it turns about)
    const hinge = edit && v && !v.built && hPanel && !mode ? hPanel : null;
    st.openMask = edit && v && !v.built ? openMask : 0;
    st.hinge = edit && v && !v.built && hPanel ? hPanel : null;
    if (hinge) st.attachHinge(hinge);
    else if (path && !sel.length && plateSel === null) st.attach(mode, null, null, pathVerts(T!, path));
    else st.attach(mode, plateSel === null ? sel : null, plateSel);
    draw();
    setHingeRow(hPanel ? st.hingePlace(hPanel) : null);
  }, [sel, plateSel, vsel, esel, t.tool, edit, busy, edits, ready, wsel, hPanel, openMask]);

  useEffect(draw);
  // (the turn signals blink with the steering past where they come on: the clock moved on, the picture drawn again)
  useEffect(() => {
    if (edit || Math.abs(look.steer) <= 0.16) return;
    const h = setInterval(() => { stage.current?.tick(0.125); draw(); }, 125);
    return () => clearInterval(h);
  }, [edit, look.steer, ready, slot]);
  useEffect(() => {
    const ro = new ResizeObserver(() => draw());
    if (box.current) ro.observe(box.current);
    return () => ro.disconnect();
  }, [ready, slot, lv, look, busy, t, wheels]);

  // ---- the edits
  const title = v ? v.title.replace(/ \(built here\)$/, '') : '';
  const plural = (n: number) => `${n.toLocaleString()} triangle${n === 1 ? '' : 's'}`;
  const setParts = (ids: readonly number[], part: number | null, label: string) => {
    if (!v || !ids.length) return;
    const cur = parts ? parts.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    let n = 0;
    for (const x of ids) if (x < cur.length && cur[x] !== (part ?? 255)) { cur[x] = part ?? 255; n++; }
    // (made a part, a surface takes that part's look: its colour (src/npc/partColours.json) and finish, any look of its
    // own given up, in the same step (Kobina, 7 Nov 2026: "yes set it"))
    const looked = part !== null && !!matOf && ids.some((x) => x < matOf.length && matOf[x] !== 255 && matOf[x] !== 0);
    if (!n && !looked) return;
    const out = partsRuns(cur, nSrc);
    setKeys({ [partsKey(id)]: out.length ? out : undefined, ...(looked ? { [useKey(id)]: matRuns(ids, 0) } : {}) }, label);
  };
  /** the surfaces `ids` given material `slot` (0: the part's own) */
  const matRuns = (ids: readonly number[], slot: number, from: Uint8Array | null = matOf) => {
    const cur = from ? from.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    for (const x of ids) if (x < cur.length) cur[x] = slot > 0 ? slot : 255;
    const out = partsRuns(cur, nSrc);
    return out.length > 1 ? out : undefined;
  };
  const setMats = (ids: readonly number[], slot: number, label: string) => { if (v && ids.length) setKeys({ [useKey(id)]: matRuns(ids, slot) }, label); };

  /** the triangles `ids` made part of panel `pid` (src/editor/carPanels.ts PANEL_KINDS' ids; 0 the body; null: as packed) */
  const setMarks = (ids: readonly number[], pid: number | null, label: string) => {
    if (!v || !ids.length) return;
    const cur = marks ? marks.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    for (const x of ids) if (x < cur.length) cur[x] = pid ?? 255;
    const out = partsRuns(cur, nSrc);
    setKeys({ [panelMarksKey(id)]: out.length > 1 ? out : undefined }, label);
  };
  const selPanel = useMemo(() => {
    const s = new Set<number>();
    for (const x of sel) { s.add(marks && x < marks.length ? marks[x] : 255); if (s.size > 1) return -1; }
    return s.size ? [...s][0] : 255;
  }, [sel, marks]);
  /** panel `name`'s outline as the editor has it (null: taken away; undefined: as packed) */
  const saveOutline = (name: string, val: PanelOutline | null | undefined, label: string) => {
    let own: Record<string, PanelOutline | null> = {};
    try { own = outlinesRec ? JSON.parse(outlinesRec) as Record<string, PanelOutline | null> : {}; } catch { own = {}; }
    if (val === undefined) delete own[name]; else own[name] = val;
    setKeys({ [outlinesKey(id)]: Object.keys(own).length ? JSON.stringify(own) : undefined }, label);
  };
  /** grip `key` (wheel, or a door's handle: `0o` .. `3i`) as placed here (undefined: as packed) */
  const saveGrip = (key: string, val: number[] | undefined, label: string | null) => {
    let own: Record<string, number[]> = {};
    try { own = gripsRec ? JSON.parse(gripsRec) as Record<string, number[]> : {}; } catch { own = {}; }
    if (val === undefined) delete own[key]; else own[key] = val.map((x) => Math.round(x * 1e4) / 1e4);
    const json = Object.keys(own).length ? JSON.stringify(own) : undefined;
    // (a slider's drag: one step of history, its own)
    if (label) setKeys({ [gripsKey(id)]: json }, label); else setData(CARS, gripsKey(id), json);
  };
  /** panel `name`'s hinge as set here: `val` over what it has (undefined: as found), a slider's drag (`label` null) one
   *  step of history */
  const saveHinge = (name: string, val: Hinge | undefined, label: string | null) => {
    const own: Record<string, Hinge> = { ...(hinges ?? {}) };
    if (val === undefined) delete own[name];
    else {
      const h: Hinge = { ...own[name], ...val };
      for (const k of Object.keys(h) as (keyof Hinge)[]) if (h[k] === undefined) delete h[k];
      if (Object.keys(h).length) own[name] = h; else delete own[name];
    }
    const json = Object.keys(own).length ? JSON.stringify(own) : undefined;
    if (label) setKeys({ [hingesKey(id)]: json }, label); else setData(CARS, hingesKey(id), json);
  };
  const gripLabel = (key: string) => GRIP_MARKS.find((g) => g.key === key)?.label.toLowerCase() ?? key;
  /** a panel's first outline: a box where that panel usually is, from the car's size, to be dragged into place */
  const newOutline = (name: string): PanelOutline => {
    const L = v?.len ?? 4.4, H = v?.hgt ?? 1.5, box = (x0: number, x1: number, y0: number, y1: number) => [[x0 * L, y0 * H], [x1 * L, y0 * H], [x1 * L, y1 * H], [x0 * L, y1 * H]];
    const at = { door: box(-0.05, 0.2, 0.2, 0.85), door2: box(-0.25, -0.05, 0.2, 0.85), bonnet: box(0.25, 0.55, 0.55, 1.0), boot: box(-0.55, -0.4, 0.4, 1.0),
      bumper: box(0.42, 0.55, 0, 0.3), bumper2: box(-0.55, -0.42, 0, 0.3) }[name] ?? box(-0.1, 0.1, 0.2, 0.8);
    return { at: at.map((q) => q.map((x) => +x.toFixed(3))) };
  };
  const removePoint = () => {
    const o = outlines?.[oPanel];
    if (!o || oPoint < 0 || o.at.length <= 3) return;
    saveOutline(oPanel, { ...o, at: o.at.filter((_, i) => i !== oPoint) }, `${title}: a point of the ${panelLabel(oPanel)}'s outline taken away`);
    setOPoint(-1);
  };
  /** the surfaces `ids` given to wheel `w` (1 front left .. 4 rear right; 0: as packed) */
  const setWheel = (ids: readonly number[], w: number, label: string) => {
    if (!v || !ids.length) return;
    const cur = wheelOf ? wheelOf.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    for (const x of ids) if (x < cur.length) cur[x] = w > 0 ? w : 255;
    const out = partsRuns(cur, nSrc);
    setKeys({ [wheelSecKey(id)]: out.length > 1 ? out : undefined }, label);
  };
  const selWheel = useMemo(() => {
    const s = new Set<number>();
    for (const x of sel) { const q = wheelOf && x < wheelOf.length ? wheelOf[x] : 255; s.add(q === 255 ? 0 : q); if (s.size > 1) return -1; }
    return s.size ? [...s][0] : 0;
  }, [sel, wheelOf]);
  /** the inside of these triangles: each copied facing the other way, as cabin trim (one undo step) */
  const insides = (ids: readonly number[]) => {
    if (!v || !ids.length) return;
    const sorted = [...new Set(ids)].sort((a, b) => a - b), at = nIds;
    const cur = parts ? parts.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    const grown = new Uint8Array(at + sorted.length).fill(255);
    grown.set(cur.subarray(0, Math.min(cur.length, grown.length)));
    for (let i = 0; i < sorted.length; i++) grown[at + i] = 10;
    setKeys({ [geoKey(id)]: opsArray([...ops, { op: OP.BACK, ids: sorted }], nSrc), [partsKey(id)]: partsRuns(grown, nSrc) }, `${title}: ${plural(sorted.length)} given an inside`);
  };
  // (the selection's materials: one slot, several (-1), none (0))
  const selMat = useMemo(() => {
    const s = new Set<number>();
    for (const x of sel) { const q = matOf && x < matOf.length ? matOf[x] : 255; s.add(q === 255 ? 0 : q); if (s.size > 1) return -1; }
    return s.size ? [...s][0] : 0;
  }, [sel, matOf]);
  const addOp = (g: GeoOp, label: string) => { if (v && g.ids.length) setDataStep(CARS, geoKey(id), opsArray([...ops, g], nSrc), label); };
  const addOps = (gs: readonly GeoOp[], label: string) => { if (v && gs.length) setDataStep(CARS, geoKey(id), opsArray([...ops, ...gs], nSrc), label); };

  // ---- vertices and edges (src/editor/carTopo.ts): the selection by place, found again in the model as it is now
  const resolvePath = (T: Topo, V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => ({
    vs: [...new Set(V.map((q) => T.find(q[0], q[1], q[2])).filter((x) => x >= 0))],
    es: [...new Set(Es.map(([a, b]) => T.edgeOf(T.find(a[0], a[1], a[2]), T.find(b[0], b[1], b[2]))).filter((x) => x >= 0))],
  });
  const pathVerts = (T: Topo, r: { vs: number[]; es: number[] }) => [...new Set([...r.vs, ...r.es.flatMap((e) => [T.edges[e].a, T.edges[e].b])])];
  const pathWords = (nv: number, ne: number) => [nv && `${nv} vert${nv === 1 ? 'ex' : 'ices'}`, ne && `${ne} edge${ne === 1 ? '' : 's'}`].filter(Boolean).join(', ');
  const clearPath = () => { setVsel([]); setEsel([]); };
  /** erased (SketchUp's Eraser): a vertex takes every edge on it; an edge between coplanar faces joins them, else they go */
  const erasePath = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const st = stage.current, T = st?.topo();
    if (!T) return;
    const r = resolvePath(T, V, Es), gs = deleteEdges(T, new Set([...r.es, ...edgesOn(T, r.vs)]));
    if (gs.length) addOps(gs, `${title}: ${pathWords(r.vs.length, r.es.length)} erased`);
    clearPath();
  };
  /** merged at their middle (Vertex Tools' Merge): the triangles between them go */
  const mergePath = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const st = stage.current, T = st?.topo();
    if (!T) return;
    const r = resolvePath(T, V, Es), vs = pathVerts(T, r), gs = collapse(T, vs);
    if (!gs.length) return;
    addOps(gs, `${title}: ${vs.length} vertices merged`);
    const mid = new Vector3();
    for (const x of vs) mid.add(vpos(T, x));
    setVsel([p3(mid.divideScalar(vs.length))]);
    setEsel([]);
  };
  /** how many corners the selection has: its vertices and its edges' ends, each once */
  const cornersOf = (V: readonly P3[], Es: readonly [P3, P3][]) => {
    const out: P3[] = [];
    for (const q of [...V, ...Es.flat()]) if (!out.some((x) => same3(x, q))) out.push(q);
    return out.length;
  };
  /** a selection Close can make a triangle of: two edges, or three corners (two edges' ends, an edge and a vertex, three
   *  vertices: Kobina, 7 Nov 2026, "close should work if all 3 vertices of 2 edges with a common connected vertex are
   *  selected", then any three, joined by edges or not) */
  const closeable = (V: readonly P3[], Es: readonly [P3, P3][]) => (Es.length === 2 && !V.length) || cornersOf(V, Es) === 3;
  /** what closing the selection into a triangle makes, or why it cannot (null: not a selection Close is for; two vertices
   *  alone: why not, the vertex joining them wanted too) */
  const closing = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const st = stage.current, T = st?.topo();
    if (!st || !T) return null;
    if (V.length === 2 && !Es.length) {
      const r = resolvePath(T, V, Es);
      if (r.vs.length !== 2) return { why: 'Select two vertices' };
      return { why: siblings(T, r.vs[0], r.vs[1]).length ? 'Select the vertex joining them too (Select common sibling vertex), then Close' : noSiblingWhy(T, r.vs[0], r.vs[1]) };
    }
    if (!closeable(V, Es)) return null;
    const r = resolvePath(T, V, Es);
    if (Es.length === 2 && !V.length) return r.es.length === 2 ? closeTriangle(T, r.es[0], r.es[1], st.eye()) : { why: 'Select two edges that meet' };
    return closeVertices(T, pathVerts(T, r), st.eye());
  };
  /** of two vertices selected, the vertex joined to both by edges (null: not two vertices) */
  const siblingOf = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel): { at: P3; of: number; fill: boolean } | { why: string } | null => {
    const T = stage.current?.topo();
    if (!T || V.length !== 2 || Es.length) return null;
    const r = resolvePath(T, V, Es);
    if (r.vs.length !== 2) return { why: 'Select two vertices' };
    const s = siblings(T, r.vs[0], r.vs[1]);
    return s.length ? { at: p3(vpos(T, s[0])), of: s.length, fill: fills(T, r.vs[0], r.vs[1], s[0]) } : { why: noSiblingWhy(T, r.vs[0], r.vs[1]) };
  };
  /** the vertex joined to both selected too (Kobina, 7 Nov 2026: "select common sibling vertex"): the three corners,
   *  for Close */
  const selectSibling = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const s = siblingOf(V, Es);
    if (!s) return;
    if ('why' in s) { status(`${title}: ${s.why}`); return; }
    setVsel([...V, s.at]);
    setEsel([]);
    setSel([]);
    setPlateSel(null);
    status(`${title}: ${s.of > 1 ? `of the ${s.of} vertices joined to both, the one at the gap` : 'the vertex joined to both'} selected: ${s.fill ? 'Close makes the triangle' : 'but no triangle on them fills a gap (Close says why)'}`);
  };
  /** the two edges closed into a triangle: the edge between their far ends and the face (one undo step) */
  const closePath = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const c = closing(V, Es);
    if (c && 'ops' in c) {
      addOps(c.ops, `${title}: a triangle closed${c.over ? ' over a face' : ''}`);
      const note = 'note' in c ? c.note : undefined;
      if (c.over || note) status(`${title}: a triangle closed${c.over ? ' over a face there' : ''}${note ? `; ${note}` : ''} (Undo takes it away)`);
    }
    else if (c) status(`${title}: not closed: ${c.why.toLowerCase()}`);
  };
  /** the faces on them selected (SketchUp's Select > Connected Faces) */
  const facesOfPath = (V: readonly P3[] = vsel, Es: readonly [P3, P3][] = esel) => {
    const T = stage.current?.topo();
    if (!T) return;
    const r = resolvePath(T, V, Es), ids = facesOn(T, r.vs, r.es);
    clearPath();
    setPlateSel(null);
    setSel(ids);
  };
  /** a click or a box of the vertex and edge selection, added (Ctrl/⌘), taken away (Alt), or in place of what was */
  const combinePath = (vs: P3[], es: [P3, P3][], addTo: boolean, alt: boolean) => {
    const sameE = (a: [P3, P3], b: [P3, P3]) => (same3(a[0], b[0]) && same3(a[1], b[1])) || (same3(a[0], b[1]) && same3(a[1], b[0]));
    setSel([]);
    setPlateSel(null);
    if (alt) { setVsel(vsel.filter((q) => !vs.some((x) => same3(x, q)))); setEsel(esel.filter((q) => !es.some((x) => sameE(x, q)))); return; }
    if (addTo) {
      setVsel([...vsel, ...vs.filter((x) => !vsel.some((q) => same3(x, q)))]);
      setEsel([...esel, ...es.filter((x) => !esel.some((q) => sameE(x, q)))]);
      return;
    }
    setVsel(vs);
    setEsel(es);
  };
  const snapWant = () => (t.tool === 'line' || SHAPES.has(t.tool) ? { verts: true, edges: true, mid: true, loose: false } : { verts: t.path !== 'edges', edges: t.path !== 'verts', mid: false, loose: true });
  const clickPath = (x: number, y: number, addTo: boolean, alt: boolean) => {
    const st = stage.current, T = st?.topo(), s = st?.snap(x, y, snapWant());
    if (!st || !T) return;
    if (!s) { if (!addTo && !alt) clearPath(); return; }
    if (s.kind === 'vertex') combinePath([p3(s.pos)], [], addTo, alt);
    else combinePath([], [[p3(vpos(T, T.edges[s.e].a)), p3(vpos(T, T.edges[s.e].b))]], addTo, alt);
  };
  /** the line tool's segment from `a` to `b` (SketchUp's line tool): its ends made vertices where they are on edges
   *  (the triangles there split), then joined (carTopo.ts connect) */
  const lineTo = (a: Snap, b: Snap): 'face' | 'line' | 'none' => {
    const st = stage.current;
    let T = st?.topo() ?? null;
    if (!st || !T || a.pos.distanceToSquared(b.pos) < 1e-10) return 'none';
    const extra: GeoOp[] = [];
    for (const s of [a, b]) {
      if (s.kind !== 'edge' || T.find(s.pos.x, s.pos.y, s.pos.z) >= 0) continue;
      // (its edge as the model is now: found by its ends, or the pieces an earlier end split it into)
      const T0 = s.of, E = T0.edges[s.e];
      const ends = E ? [vpos(T0, E.a), vpos(T0, E.b)] : [];
      const hit = edgeThrough(T, s.pos, ends.map((q) => T!.find(q.x, q.y, q.z)).filter((x) => x >= 0));
      if (!hit) continue;
      extra.push(...splitEdgeAt(T, hit.e, hit.s));
      T = st.simulate(extra);
      if (!T) return 'none';
    }
    const r = connect(T, T.find(a.pos.x, a.pos.y, a.pos.z), T.find(b.pos.x, b.pos.y, b.pos.z), st.eye());
    extra.push(...r.ops);
    if (!extra.length) return 'none';
    addOps(extra, `${title}: a line drawn${r.face ? ', a face made' : ''}`);
    return r.face ? 'face' : 'line';
  };
  const lineClick = (x: number, y: number) => {
    const s = stage.current?.snap(x, y, snapWant());
    if (!s) return;
    if (!chain) { setChain(s); return; }
    const r = lineTo(chain, s);
    // (a face made ends the line, as SketchUp's does; else it goes on from this point)
    setChain(r === 'face' ? null : s);
  };
  // ---- the shapes and Push/Pull (src/editor/carShapes.ts)
  const status = (x: string) => useEditor.getState().setStatus(x);
  /** operations `gs` with the triangles they make given the look triangle `from` has here (its part, material and wheel
   *  set), as one undo step */
  const addMade = (gs: readonly GeoOp[], from: number, label: string) => {
    if (!v || !gs.length) return;
    const all = [...ops, ...gs], to = idsAfter(all, nSrc), vals: Record<string, unknown> = { [geoKey(id)]: opsArray(all, nSrc) };
    const spread = (have: Uint8Array | null, key: string) => {
      const q = have && from < have.length ? have[from] : 255;
      if (!have || q === 255 || to <= nIds) return;
      const cur = new Uint8Array(Math.max(nSrc, to)).fill(255);
      cur.set(have.subarray(0, Math.min(have.length, cur.length)));
      cur.fill(q, nIds, to);
      vals[key] = partsRuns(cur, nSrc);
    };
    spread(parts, partsKey(id));
    spread(matOf, useKey(id));
    spread(wheelOf, wheelSecKey(id));
    spread(marks, panelMarksKey(id));
    setKeys(vals, label);
  };
  /** where the pointer at `q` is on a shape's plane: the vertex or edge it snaps to there (`sn`), else where its ray meets
   *  the plane (no pointer: a step along its axes) */
  const onDraft = (dr: Draft, q: { x: number; y: number } | null, sn: Snap | null): Vector3 | null => {
    const st = stage.current;
    if (!st) return null;
    if (sn && Math.abs(sn.pos.clone().sub(dr.P.o).dot(dr.P.n)) < 1e-3) return sn.pos.clone();
    return q ? rayPlane(dr.P, st.rayAt(q.x, q.y)) : dr.a.clone().add(dr.P.u).add(dr.P.w);
  };
  /** a shape's outline with its second point at `q`, and its measurement (`size`: its sides, or its radius, typed: m) */
  const outlineOf = (dr: Draft, q: { x: number; y: number } | null, sn: Snap | null, size?: readonly number[]) => {
    const b = onDraft(dr, q, sn);
    if (!b) return null;
    if (dr.tool === 'rect') {
      const r = rectangle(dr.P, dr.a, b, held, size?.length ? [size[0], size[1] ?? size[0]] : undefined);
      return { pts: r.pts, label: `${mmOf(r.w)} × ${mmOf(r.h)}`, big: Math.min(r.w, r.h) };
    }
    const r = polygon(dr.P, dr.a, b, dr.tool === 'circle' ? t.segs : t.sides, dr.tool === 'poly' && held, size?.[0]);
    return { pts: r.pts, label: `radius ${mmOf(r.r)} · ${r.pts.length} sides`, big: r.r };
  };
  /** a shape begun at `q`: on the face under it, on the side of it seen (from inside the cabin it faces in) */
  const startShape = (q: { x: number; y: number }): boolean => {
    const st = stage.current, T = st?.topo();
    if (!st || !T) return false;
    const s = st.surfaceAt(q.x, q.y, 12);
    if (!s) { status(`${title}: start the ${SHAPE_NAMES[t.tool]} on the car (it is drawn on the face under its first click)`); return false; }
    const sn = st.snap(q.x, q.y, snapWant()), a = sn?.pos.clone() ?? s.at, n = s.n.clone();
    if (n.dot(st.eye().sub(s.at)) < 0) n.negate();
    setDraft({ tool: t.tool, P: planeOf(a, n), a, from: s.id, region: flatRegion(T, s.k), of: T });
    setTyped('');
    return true;
  };
  /** the shape drawn ended at `q`: cut into the flat face it lies wholly inside, else standing on its own */
  const finishShape = (q: { x: number; y: number } | null, size?: readonly number[]) => {
    const st = stage.current, dr = draft, T = st?.topo();
    if (!st || !dr || !T) return;
    const o = outlineOf(dr, q, q ? st.snap(q.x, q.y, snapWant()) : null, size);
    // (nothing to make yet: the next click ends it)
    if (!o || o.big < 1e-3) return;
    setDraft(null);
    setTyped('');
    if (T !== dr.of) return;
    const name = SHAPE_NAMES[dr.tool], cut = imprint(T, dr.region, o.pts), own = cut ? null : standing(o.pts, dr.P.n, [dr.from, 1 / 3, 1 / 3]);
    if (!cut && !own) { status(`${title}: the ${name} crosses itself: not made`); return; }
    addMade(cut ?? [own!], dr.from, `${title}: a ${name} drawn${cut ? ' into its face' : ''} (${o.label})`);
    if (cut) { setSel([]); clearPath(); }
  };
  const selSet = useMemo(() => new Set(sel), [sel]);
  /** the face Push/Pull takes at `q`: the triangles selected, where the pointer is on one of them; else the flat face */
  const faceAt = (q: { x: number; y: number }): PushFace | null => {
    const st = stage.current, T = st?.topo();
    if (!st || !T) return null;
    const s = st.surfaceAt(q.x, q.y);
    if (!s) return null;
    const inSel = selSet.has(s.id), tris = inSel ? st.asDrawn(sel) : flatRegion(T, s.k);
    if (!tris.length) return null;
    const n = normalOf(T, tris), rim = rimOf(T, tris);
    if (n.lengthSq() < 0.5) n.copy(s.n);
    return { of: T, tris, n, at: s.at, rim: rim.map(({ a, b }) => [vpos(T, a), vpos(T, b)]), free: rim.every((r) => r.open), from: s.id, sel: inSel };
  };
  /** how far the face in hand is pushed with the pointer at `q` (m, to the millimetre): along its normal where the pointer's
   *  ray passes nearest; a face square to the view, by the pointer's rise in the picture */
  const pushBy = (pu: NonNullable<typeof push>, q: { x: number; y: number } | null): number => {
    const st = stage.current;
    if (!st || !q) return 0;
    const ray = st.rayAt(q.x, q.y), b = pu.n.dot(ray.direction), at = axisT(pu.at, pu.n, ray);
    const d = 1 - b * b > 0.004 && Number.isFinite(at) && Number.isFinite(pu.t0) ? at - pu.t0 : (pu.p0.y - q.y) * st.pixelSize(pu.at);
    return Math.round(d * 1000) / 1000;
  };
  const startPush = (q: { x: number; y: number }): boolean => {
    const st = stage.current, f = st ? faceAt(q) : null;
    if (!st || !f) { status(`${title}: Push/Pull: press on a face of the car`); return false; }
    setPush({ ...f, t0: axisT(f.at, f.n, st.rayAt(q.x, q.y)), p0: q });
    setTyped('');
    return true;
  };
  /** the face in hand pushed to `q`, or by `typedD` (m) */
  const finishPush = (q: { x: number; y: number } | null, typedD?: number) => {
    const st = stage.current, pu = push, T = st?.topo();
    if (!st || !pu || !T) return;
    const d = typedD ?? pushBy(pu, q);
    if (Math.abs(d) < 5e-4) return;
    setPush(null);
    setTyped('');
    pushKey.current = { of: null, id: -1 };
    if (T !== pu.of) return;
    addMade(pushPull(T, pu.tris, pu.n, d, pu.free || held), pu.from, `${title}: ${pu.sel ? plural(pu.tris.length) : 'a face'} ${d > 0 ? 'pulled out' : 'pushed in'} ${mmOf(Math.abs(d))}${pu.free || held ? ', its floor kept' : ''}`);
  };
  /** a press (`pressed`) or, after a drag, a release of a drawing tool at `q`, as a click: a line's next point, a shape's
   *  or a push's start or end; true where the press began one */
  const drawAt = (q: { x: number; y: number }, pressed: boolean): boolean => {
    if (t.tool === 'line') { lineClick(q.x, q.y); return true; }
    if (SHAPES.has(t.tool)) { if (!draft) return pressed && startShape(q); finishShape(q); return false; }
    if (t.tool === 'push') { if (!push) return pressed && startPush(q); finishPush(q); return false; }
    return false;
  };
  /** the measurement typed (SketchUp's: a rectangle's sides as 400,200, a radius, a push's distance, all mm; a circle's or a
   *  polygon's sides as 32s), made */
  const applyTyped = () => {
    const x = typed.trim();
    setTyped('');
    if (draft && draft.tool !== 'rect' && /^\d+s$/.test(x)) {
      const n = Math.min(draft.tool === 'circle' ? 96 : 32, Math.max(3, parseInt(x, 10)));
      setTk(draft.tool === 'circle' ? { segs: n } : { sides: n });
      return;
    }
    const nums = x.split(',').map((q) => parseFloat(q) / 1000).filter((q) => Number.isFinite(q));
    if (!nums.length) return;
    if (draft) finishShape(pointerAt.current, nums.map(Math.abs));
    else if (push) finishPush(pointerAt.current, nums[0]);
  };
  const plateList = (): [Plate, Plate] => plates ? [plates[0], plates[1]] : platesFromModel(stage.current!.mesh!);
  const setPlates = (p: [Plate, Plate], label: string) => setDataStep(CARS, platesKey(id), platesArray(p), label);
  const del = (ids: readonly number[] = sel) => { if (ids.length) { addOp({ op: OP.DELETE, ids: [...ids] }, `${title}: ${plural(ids.length)} deleted`); setSel([]); } };
  const split = (ids: readonly number[] = sel) => {
    if (!ids.length) return;
    // (the new triangles, three a triangle in the order of their ids, made after the ids there are now: selected with the
    // ones they came from, and in their pieces)
    const sorted = [...new Set(ids)].sort((a, b) => a - b), at = stage.current?.mesh?.nIds ?? nIds;
    const made = sorted.flatMap((_, i) => [at + i * 3, at + i * 3 + 1, at + i * 3 + 2]);
    const next = pieces.map((g) => ({ ...g, ids: [...g.ids] }));
    sorted.forEach((x, i) => { const k = pieceOf.get(x); if (k !== undefined) next[k].ids.push(at + i * 3, at + i * 3 + 1, at + i * 3 + 2); });
    setKeys({ [geoKey(id)]: opsArray([...ops, { op: OP.SPLIT, ids: sorted }], nSrc), ...(pieces.length ? { [piecesKey(id)]: piecesValue(next) } : {}) }, `${title}: ${plural(ids.length)} split`);
    setSel([...sorted, ...made]);
  };
  /** several keys of the Cars row's record as one undo step (undefined: taken away) */
  const setKeys = (vals: Record<string, unknown>, label: string) => {
    const st = useEditor.getState(), e = st.entities[CARS];
    if (!e) return;
    st.pushHistory(label);
    const data = { ...e.data };
    for (const [k, v] of Object.entries(vals)) { if (v === undefined) delete data[k]; else data[k] = v; }
    st.updateEntity(CARS, { data });
  };
  const piecesValue = (gs: readonly { name: string; ids: number[] }[]) => (gs.length ? JSON.stringify(gs.map((g) => ({ n: g.name, r: runsOf(g.ids) }))) : undefined);
  /** the selection grouped as a piece of its own (taken out of any it was in), or out of its pieces */
  const groupSel = (ids: readonly number[] = sel) => {
    if (!ids.length) return;
    const s = new Set(ids), rest = pieces.map((g) => ({ ...g, ids: g.ids.filter((x) => !s.has(x)) })).filter((g) => g.ids.length);
    const names = new Set(rest.map((g) => g.name));
    let k = rest.length + 1;
    while (names.has(`Piece ${k}`)) k++;
    setKeys({ [piecesKey(id)]: piecesValue([...rest, { name: `Piece ${k}`, ids: [...s] }]) }, `${title}: ${plural(ids.length)} grouped as piece ${k}`);
  };
  const ungroupSel = (ids: readonly number[] = sel) => {
    const s = new Set(ids);
    if (!ids.some((x) => pieceOf.has(x))) return;
    setKeys({ [piecesKey(id)]: piecesValue(pieces.map((g) => ({ ...g, ids: g.ids.filter((x) => !s.has(x)) })).filter((g) => g.ids.length)) }, `${title}: ${plural(ids.length)} out of their pieces`);
  };
  const renamePiece = (k: number, name: string) => {
    const n = name.trim();
    if (!n || n === pieces[k]?.name) return;
    setKeys({ [piecesKey(id)]: piecesValue(pieces.map((g, j) => (j === k ? { ...g, name: n } : g))) }, `${title}: piece renamed ${n}`);
  };
  const dropPiece = (k: number) => setKeys({ [piecesKey(id)]: piecesValue(pieces.filter((_, j) => j !== k)) }, `${title}: ${pieces[k]?.name ?? 'piece'} ungrouped`);
  // (the piece the selection is, if it is one exactly; and how many of the pieces it touches)
  const selPiece = useMemo(() => {
    const k = sel.length ? pieceOf.get(sel[0]) : undefined;
    if (k === undefined || pieces[k].ids.length !== sel.length) return -1;
    const s = new Set(sel);
    return pieces[k].ids.every((x) => s.has(x)) ? k : -1;
  }, [sel, pieces, pieceOf]);
  const selPieces = useMemo(() => new Set(sel.map((x) => pieceOf.get(x)).filter((k) => k !== undefined)).size, [sel, pieceOf]);
  const flip = (ids: readonly number[] = sel) => addOp({ op: OP.FLIP, ids: [...ids] }, `${title}: ${plural(ids.length)} flipped`);
  // (what the selection is now, as drawn: how many of each part, and how many of them were set here)
  // (counted after the stage has the edits: its effect is above)
  const [selNow, setSelNow] = useState<PartCount[]>([]);
  // (the kind of lamp the selection is, if it is all one: its reflectors' settings come up with it)
  const selLamp = selNow.length === 1 ? LAMP_PARTS.indexOf(selNow[0].part as 7) : -1;
  // ---- the look panel (./look/LookPanel.tsx) on the selection: its own material where it has one, else what its part
  // looks like; a change becomes the selection's own material (one alike shared, a slot used by others split, unused
  // ones dropped), and a colour on a painted surface makes it its own colour (part 0), the body colour paint (part 1); a
  // glass makes it a window (part 3, see-through), a solid material on a window makes it solid (part 0)
  const selPart = selNow.length === 1 ? selNow[0].part : -1;
  const PAINTED = new Set(['car-paint', 'metallic-paint', 'matte-paint']);
  /** the part each of the library's materials makes a surface (src/render/surfaceMaterial.ts MATERIALS): metals chrome,
   *  plastics and grilles plastic, rubber rubber; paints, leathers, fabrics, wood and the rest its own colour (part 0:
   *  the material's colour shows); glass is the glass's (part 3) */
  const PART_OF_MATERIAL: Record<string, number> = {
    chrome: 2, 'brushed-aluminium': 2, steel: 2, gunmetal: 2, brass: 2, bronze: 2, copper: 2, gold: 2, 'tread-plate': 2, hammered: 2,
    'gloss-plastic': 6, 'matte-plastic': 6, 'powder-coat': 6, 'carbon-fibre': 6, 'honeycomb-grille': 6, rubber: 5,
    'car-paint': 0, 'metallic-paint': 0, 'matte-paint': 0, standard: 0, leather: 0, 'quilted-leather': 0, suede: 0, fabric: 0, wood: 0, glow: 0,
  };
  /** a police vehicle's paint as a colour (null: not one): its body colour, always */
  const livery = v?.livery ? `#${v.livery.map((x) => x.toString(16).padStart(2, '0')).join('')}` : null;
  /** the parts that are a body colour: paint, a taxi's wings, police paint */
  const BODY = new Set([1, 24, 25]);
  const partLook = (part: number): MaterialSpec => {
    const L = (mid: string) => fromLibrary([...MATERIALS, ...GLASSES].find((x) => x.id === mid)!);
    const m = part === 1 || part === 24 || (part === 25 && livery) ? { ...L('car-paint'), colour: livery ?? look.paint } : part === 3 ? L('tinted-glass') : part === 2 ? L('chrome') : part === 5 ? L('rubber')
      : part === 6 ? L('matte-plastic') : part === 9 ? { ...L('chrome'), rough: 0.01 } : part === 11 ? L('fabric') : L('standard');
    return { ...m, preset: '', name: `${part >= 0 ? partName(part) : 'Several parts'}: as the model has it` };
  };
  const lookNow: MaterialSpec | null = sel.length ? (selMat > 0 && specs[selMat - 1] ? specs[selMat - 1] : partLook(selPart)) : null;
  const writeKeys = (vals: Record<string, unknown>, label: string | null) => {
    const st = useEditor.getState(), e = st.entities[CARS];
    if (!e) return;
    if (label) st.pushHistory(label);
    const data = { ...e.data };
    for (const [k, x] of Object.entries(vals)) { if (x === undefined) delete data[k]; else data[k] = x; }
    st.updateEntity(CARS, { data });
  };
  /** the selection given `next` (null: none, its part's look again), its part made `partTo` too where given (`partIds`:
   *  of those alone); from the record as it is now (a drag's steps come faster than the panel draws) */
  const applyLook = (next: MaterialSpec | null, label: string | null, partTo?: number, partIds: readonly number[] = sel) => {
    const e = useEditor.getState().entities[CARS];
    if (!e || !v || !sel.length) return;
    const list = specsFrom(e.data[matsKey(id)]);
    const cur = partsFrom(e.data[useKey(id)] as number[] | undefined, nSrc, nIds)?.slice() ?? new Uint8Array(Math.max(nSrc, nIds)).fill(255);
    const inSel = new Set(sel), first = cur[sel[0]] ?? 255;
    if (!next) { for (const x of sel) if (x < cur.length) cur[x] = 255; }
    else {
      let slot = 0;
      if (first !== 255 && sel.every((x) => cur[x] === first)) {
        slot = first;
        for (let t = 0; t < cur.length; t++) if (cur[t] === first && !inSel.has(t)) { slot = 0; break; }
      }
      if (slot) list[slot - 1] = next;
      else {
        const same = list.findIndex((x) => sameLook(x, next));
        if (same >= 0) slot = same + 1; else { list.push(next); slot = list.length; }
        for (const x of sel) if (x < cur.length) cur[x] = slot;
      }
    }
    // (the slots no surface has dropped, the rest numbered on from 1)
    const used = new Set(cur), map = new Map<number, number>(), kept: MaterialSpec[] = [];
    list.forEach((m, k) => { if (used.has(k + 1)) { kept.push(m); map.set(k + 1, kept.length); } });
    if (kept.length > 15) { useEditor.getState().setStatus('A car has 15 looks of its own at most: give this surface a look another one has'); return; }
    for (let t = 0; t < cur.length; t++) if (cur[t] !== 255) cur[t] = map.get(cur[t]) ?? 255;
    const runs = partsRuns(cur, nSrc);
    const vals: Record<string, unknown> = { [matsKey(id)]: specsValue(kept), [useKey(id)]: runs.length > 1 ? runs : undefined };
    if (partTo !== undefined) {
      const pc = parts ? parts.slice() : new Uint8Array(Math.max(nSrc, nIds)).fill(255);
      for (const x of partIds) if (x < pc.length) pc[x] = partTo;
      const pr = partsRuns(pc, nSrc);
      vals[partsKey(id)] = pr.length > 1 ? pr : undefined;
    }
    writeKeys(vals, label);
  };
  const onLook = (next: MaterialSpec, label: string | null) => {
    if (isGlass(next)) { applyLook(next, label, selPart === 3 ? undefined : 3); return; }
    // (a material of the library picked: the selection becomes the part it is, as Make it does (Kobina, 7 Nov 2026: "when I
    // change a parts material and color in the material panel, set it too"))
    const asPart = next.preset !== lookNow?.preset ? PART_OF_MATERIAL[next.preset] : undefined;
    if (asPart !== undefined) { applyLook(next, label, asPart); return; }
    if (selNow.some((x) => x.part === 3)) {
      const panes = new Set(stage.current?.ofPart(3) ?? []);
      applyLook(next, label, 0, sel.filter((x) => panes.has(x)));
      return;
    }
    // (a colour on paint, a taxi's wings or police paint makes those surfaces their own colour, so the colour shows; so
    // does a material that is not paint. Surface by surface, on any car: a selection of several parts too, where only its
    // painted surfaces change part (Kobina, 7 Nov 2026: "this should be a fix applicable to all vehicles"))
    const st = stage.current, body = new Set(st ? [...BODY].flatMap((k) => st.ofPart(k)) : []);
    const painted = sel.filter((x) => body.has(x));
    const own = painted.length > 0 && (next.colour !== lookNow?.colour || (next.preset !== lookNow?.preset && !PAINTED.has(next.preset)));
    applyLook(next, label, own ? 0 : undefined, own ? painted : sel);
  };
  useEffect(() => { setSelNow(edit && sel.length ? stage.current?.partsNow(sel) ?? [] : []); }, [sel, edits, busy, edit]);
  // (and its panels, and how many triangles each panel has, in the Panels view)
  const panelsView = edit && t.view === 'panels' && !!v && !v.built;
  const [selPanels, setSelPanels] = useState<PanelCount[]>([]);
  const [panelCounts, setPanelCounts] = useState<number[] | null>(null);
  useEffect(() => { setSelPanels(edit && sel.length && v && !v.built ? stage.current?.panelsNow(sel) ?? [] : []); }, [sel, edits, busy, edit, v]);
  useEffect(() => { setPanelCounts(panelsView ? stage.current?.panelCounts() ?? null : null); }, [edits, busy, panelsView, ready]);
  const selMarked = useMemo(() => (marks ? sel.reduce((a, x) => a + (x < marks.length && marks[x] !== 255 ? 1 : 0), 0) : 0), [sel, marks]);
  const selEdited = useMemo(() => (parts ? sel.reduce((a, x) => a + (x < parts.length && parts[x] !== 255 ? 1 : 0), 0) : 0), [sel, parts]);
  // ---- the model's own materials (src/editor/carSource.ts; Kobina, 25 Oct 2026): its source file's, each as the game
  // draws it (its part and colour as packed; those drawn alike one: every paint, every glass), the Look panel's first
  // section. Picked: its own triangles go back to as the model has them; others take its part, and its look (paint and
  // glass their part's alone: the car's own colour, a window)
  const [srcMats, setSrcMats] = useState<SourceMaterial[] | null>(null);
  useEffect(() => {
    setSrcMats(null);
    const file = car?.levels[0]?.file;
    if (!car || !file || !editable) return;
    let live = true;
    sourceMaterials(`${carsRoot()}${car.id}/${file}`).then((m) => { if (live) setSrcMats(m); }).catch(() => { /* (none to show) */ });
    return () => { live = false; };
  }, [car?.id, editable]);
  const looks = useMemo<ModelLook[]>(() => {
    const pk = srcMats && ready && !busy && lv === 0 ? stage.current?.packedTris() : null;
    return pk ? modelLooks(srcMats!, pk.part, pk.rgb) : [];
  }, [srcMats, ready, busy, lv, slot]);
  const SHARED = new Set([1, 24, 3]);
  // (a look's name: paint and glass by what they are; else the model's name for it, or where that says nothing or is
  // another's too, what the game made of it: its part and colour, numbered where two are alike)
  const lookNames = useMemo(() => {
    const out = new Map<string, string>(), seen = new Map<string, number>();
    const dup = new Map<string, number>();
    for (const L of looks) dup.set(L.name.toLowerCase(), (dup.get(L.name.toLowerCase()) ?? 0) + 1);
    for (const L of looks) {
      let n = L.part === 1 ? 'Car paint' : L.part === 24 ? 'Taxi paint' : L.part === 3 ? 'Glass'
        : nameless(L.name) || (dup.get(L.name.toLowerCase()) ?? 0) > 1 ? `${partName(L.part)}, ${colourWord(L.rgb)}` : L.name.charAt(0).toUpperCase() + L.name.slice(1);
      const k = (seen.get(n) ?? 0) + 1;
      seen.set(n, k);
      if (k > 1) n = `${n} ${k}`;
      out.set(L.key, n);
    }
    return out;
  }, [looks]);
  const lookName = (L: ModelLook) => lookNames.get(L.key) ?? L.name;
  const lookOf = (L: ModelLook): MaterialSpec => {
    const base = partLook(L.part);
    return { ...base, colour: SHARED.has(L.part) ? base.colour : `#${L.rgb.map((x) => x.toString(16).padStart(2, '0')).join('')}`, preset: `model:${L.key}`, name: `${lookName(L)} (the model's)` };
  };
  // (the look the selection is as the model has it, untouched: its triangles all one look's, no part or look set here)
  const selIn = useMemo(() => {
    if (!sel.length || selMat !== 0 || selEdited > 0) return null;
    for (const L of looks) { const t = inRuns(L.runs); if (sel.every((x) => x < nSrc && t(x))) return L.key; }
    return null;
  }, [sel, selMat, selEdited, looks, nSrc]);
  const pickModel = (L: ModelLook) => {
    if (!sel.length) return;
    const t = inRuns(L.runs), label = `${title}: ${plural(sel.length)} as the model's ${lookName(L).toLowerCase()}`;
    if (sel.every((x) => x < nSrc && t(x))) applyLook(null, label, 255);
    else if (SHARED.has(L.part)) applyLook(null, label, L.part);
    else applyLook(lookOf(L), label, L.part);
  };
  const ownLooks = looks.map((L) => ({
    key: L.key, name: lookName(L), spec: lookOf(L),
    on: selMat > 0 ? specs[selMat - 1]?.preset === `model:${L.key}` : selIn === L.key || (SHARED.has(L.part) && selPart === L.part && selMat === 0),
    hint: `${lookName(L)}: ${partName(L.part)}, ${L.tris.toLocaleString()} triangles; the model's ${L.names.length > 1 ? `materials ${L.names.slice(0, 5).join(', ')}${L.names.length > 5 ? ` and ${L.names.length - 5} more` : ''}` : `material ${L.names[0]}`}${L.part === 1 ? ' (each car\'s own colour in the traffic)' : ''}${L.textured ? '; textured: its texture stays on its own triangles' : ''}`,
    pick: () => pickModel(L),
  }));
  useEffect(() => {
    const st = stage.current;
    if (!st) return;
    st.onGizmo = (r: GizmoDone) => {
      if (r.kind === 'hinge') { saveHinge(r.name, { at: r.at }, `${title}: the ${panelLabel(r.name)}'s hinge moved`); return; }
      if (r.kind === 'ids' && wheelSel) {
        // (the wheels selected moved by the drag: the packer and the viewer move them and the centres they turn about)
        const d = [r.m[3], r.m[7], r.m[11]];
        if (Math.hypot(d[0], d[1], d[2]) < 1e-5) return;
        const mv = Array.from({ length: 12 }, (_, i) => movesRec?.[i] ?? 0);
        for (const w of wsel) for (let c = 0; c < 3; c++) mv[w * 3 + c] = +(mv[w * 3 + c] + d[c]).toFixed(4);
        setKeys({ [wheelMovesKey(id)]: mv.every((x) => x === 0) ? undefined : mv }, `${title}: ${wheelWords(wsel)} moved`);
        return;
      }
      if (r.kind === 'ids') {
        const same = r.m.every((x, k) => Math.abs(x - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0][k]) < 1e-6);
        if (!same) addOp({ op: OP.MOVE, ids: sel, m: r.m }, `${title}: ${plural(sel.length)} ${t.tool === 'rotate' ? 'turned' : t.tool === 'scale' ? 'stretched' : 'moved'}`);
      } else if (r.kind === 'verts') {
        const same = r.m.every((x, k) => Math.abs(x - [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0][k]) < 1e-6);
        if (same || !r.corners.length) return;
        // (the corners as the stage had them when the drag began: the model it has now is the one moved)
        addOps([{ op: OP.VMOVE, ids: [], corners: r.corners, m: r.m }], `${title}: ${pathWords(vsel.length, esel.length)} ${t.tool === 'rotate' ? 'turned' : t.tool === 'scale' ? 'stretched' : 'moved'}`);
        // (the selection goes with them)
        const m4 = new Matrix4().set(r.m[0], r.m[1], r.m[2], r.m[3], r.m[4], r.m[5], r.m[6], r.m[7], r.m[8], r.m[9], r.m[10], r.m[11], 0, 0, 0, 1);
        const mv = (q: P3): P3 => p3(new Vector3(...q).applyMatrix4(m4));
        setVsel(vsel.map(mv));
        setEsel(esel.map(([a, b]) => [mv(a), mv(b)]));
      } else {
        const p = plateList();
        p[r.k] = r.plate;
        setPlates(p, `${title}: ${r.k ? 'rear' : 'front'} plate ${t.tool === 'rotate' ? 'turned' : t.tool === 'scale' ? 'sized' : 'moved'}`);
      }
    };
  });

  // ---- the keys: the tools, delete, all, Esc (the selection first, then the window)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // (a question over the window has its own keys)
      if (asking || adding || removing) return;
      const tg = e.target as HTMLElement | null;
      if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT' || tg.isContentEditable)) return;
      // (the help's Esc, and nothing else, while it is open; the menu's own keys while it is open: Esc, the arrows, Enter)
      if (helpOpen.current) { if (e.key === 'Escape' || e.key === '?') { e.preventDefault(); setHelp(false); } e.stopPropagation(); return; }
      if (contextMenuSession()) return;
      // (the Shapes group's list open: its Esc closes it, src/editor/vendor/sculptor/ui/useDismissOnOutside.ts)
      if (flyout.current && e.key === 'Escape') return;
      if (e.key === '?') { e.preventDefault(); e.stopPropagation(); setHelp(true); return; }
      if (edit && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { e.preventDefault(); e.stopPropagation(); setPlateSel(null); setSel(stage.current?.allIds() ?? []); return; }
      if (edit && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'g') { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) ungroupSel(); else groupSel(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // (a shape or a push in hand: its measurement typed, Enter makes it; Backspace takes a figure off, not the selection)
      if (edit && (draft || push)) {
        const ch = e.key.toLowerCase();
        if (/^[0-9.,-]$/.test(ch) || (ch === 's' && draft && draft.tool !== 'rect' && /^\d+$/.test(typed))) { e.preventDefault(); e.stopPropagation(); setTyped(typed + ch); return; }
        if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); e.stopPropagation(); setTyped(typed.slice(0, -1)); return; }
        if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); applyTyped(); return; }
      }
      e.stopPropagation();
      const order = list?.map((x) => x.slot) ?? [], i = order.indexOf(slot);
      const k = e.key.toLowerCase();
      if (e.key === 'Escape') {
        e.preventDefault();
        // (a step back each time: the line in hand ends, the selection goes, the line or vertex tool gives way to
        // Select, then the window closes)
        if (edit && (draft || push)) endDraw();
        else if (edit && chain) setChain(null);
        else if (edit && (sel.length || plateSel !== null || vsel.length || esel.length)) { setSel([]); setPlateSel(null); clearPath(); }
        else if (edit && (tk.tool === 'vsel' || DRAWS.has(tk.tool))) setTk({ tool: 'select' });
        else tryClose();
      }
      else if (edit && t.tool === 'outline' && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); removePoint(); }
      else if (edit && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); if (vsel.length || esel.length) erasePath(); else del(); }
      else if (edit && k === 'v' && tk.tool === 'select') { e.preventDefault(); setTk({ pick: PICKS[(PICKS.indexOf(tk.pick) + 1) % PICKS.length] }); }
      else if (edit && /^[1-4]$/.test(k)) { e.preventDefault(); setTk({ tool: 'select', pick: PICKS[Number(k) - 1] }); }
      else if (edit && k === 'x') { e.preventDefault(); setTk({ through: !tk.through }); }
      else if (edit && k === 'r' && e.shiftKey) { e.preventDefault(); setTk({ tool: 'rect', shape: 'rect' }); }
      else if (k === 'f' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); stage.current?.home(); draw(); }
      else if (edit && TOOL_KEYS[k]) { e.preventDefault(); setTk(SHAPES.has(TOOL_KEYS[k]) ? { tool: TOOL_KEYS[k], shape: TOOL_KEYS[k] } : { tool: TOOL_KEYS[k] }); }
      else if (e.key === 'ArrowLeft' && order.length) { e.preventDefault(); openVehicles(order[(i + order.length - 1) % order.length]); }
      else if (e.key === 'ArrowRight' && order.length) { e.preventDefault(); openVehicles(order[(i + 1) % order.length]); }
    };
    addEventListener('keydown', key, true);
    return () => removeEventListener('keydown', key, true);
  }, [slot, list, edit, sel, plateSel, ops, pieces, vsel, esel, chain, asking, adding, removing, draft, push, typed, held, oPanel, oPoint, outlines]);

  // ---- the picture's drags: the camera's (orbit, pan; right-drag orbits, middle-drag pans in any tool), a selection's
  // click or box, a brush's stroke; the gizmo takes its own
  const drag = useRef<{ x: number; y: number; turn: number; tilt: number; how: 'orbit' | 'pan' | 'select' | 'draw'; moved: boolean; add: boolean; alt: boolean; menu: boolean; started: boolean } | null>(null);
  const stroke = useRef<{ ids: Set<number>; erase: boolean; at: number } | null>(null);
  const hoverAt = useRef<{ x: number; y: number } | null>(null), hoverRaf = useRef(0), pointerAt = useRef<{ x: number; y: number } | null>(null);
  // (in the picture's pixels, its size as drawn)
  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const combine = (ids: number[], add: boolean, alt: boolean) => {
    setPlateSel(null);
    if (alt) { const out = new Set(ids); setSel(sel.filter((x) => !out.has(x))); }
    else if (add) setSel([...new Set([...sel, ...ids])]);
    else setSel(ids);
  };
  const clickSelect = (x: number, y: number, add: boolean, alt: boolean) => {
    const st = stage.current;
    if (!st) return;
    const u = st.under(x, y, 0);
    clearPath();
    if (u.plates.length && !u.ids.length) { setSel([]); setPlateSel(u.plates[0]); return; }
    const t0 = u.ids[0];
    if (t.pick === 'wheel') {
      const w = t0 === undefined ? -1 : st.wheelAt(t0);
      if (w < 0) { if (!add && !alt) { setSel([]); setPlateSel(null); } return; }
      if (alt) { if (wheelSel) selectWheels(wsel.filter((x) => x !== w)); return; }
      selectWheels([w], add);
      return;
    }
    if (t0 === undefined) { if (!add && !alt) { setSel([]); setPlateSel(null); } return; }
    combine(pickOf(t0), add, alt);
  };
  /** wheels `ws` selected (`add`: with those selected, one already among them taken away), the Move tool on them */
  const selectWheels = (ws: readonly number[], add = false) => {
    const st = stage.current;
    if (!st) return;
    let next = [...ws];
    if (add && wheelSel) next = ws.length === 1 && wsel.includes(ws[0]) ? wsel.filter((w) => w !== ws[0]) : [...new Set([...wsel, ...ws])];
    next.sort();
    const ids = next.flatMap((w) => st.ofWheels(w >> 1, w & 1 ? 1 : -1));
    clearPath();
    setPlateSel(null);
    if (!ids.length) {
      wselIds.current = null;
      setWsel([]);
      setSel([]);
      if (ws.length) useEditor.getState().setStatus(`${title}: no wheel there (its wheels were not found: place their rings under Wheels, and pack)`);
      return;
    }
    wselIds.current = ids;
    setWsel(next);
    setSel(ids);
    if (tk.tool === 'select') setTk({ tool: 'move' });
  };
  /** what a click on triangle `t0` takes: it, its piece (a piece grouped here whole), or its part */
  const pickOf = (t0: number): number[] => {
    const st = stage.current!, g = pieceOf.get(t0);
    if (t.pick === 'wheel') { const w = st.wheelAt(t0); return w >= 0 ? st.ofWheels(w >> 1, w & 1 ? 1 : -1) : st.faceIds(t0); }
    return t.pick === 'triangle' ? st.faceIds(t0) : t.pick === 'part' ? st.ofPart(null, t0) : g !== undefined ? pieces[g].ids : st.piece(t0, t.tol, t.crease);
  };

  // ---- the picture's right-click: the editor's own menu (@sculptor/ui/ContextMenu), on the selection or what is under
  // the pointer (selected first, as a click would, when it is not)
  const openMenu = (cx: number, cy: number, px: number, py: number) => {
    const st = stage.current;
    if (!st || !v || !edit) return;
    // (vertices and edges: what is under the pointer selected first when it is not)
    if (t.tool === 'vsel' || ((vsel.length || esel.length) && !sel.length)) {
      let V = vsel, Es = esel;
      const T = st.topo(), s = T && t.tool === 'vsel' ? st.snap(px, py, snapWant()) : null;
      if (T && s) {
        const ends: [P3, P3] | null = s.kind === 'edge' ? [p3(vpos(T, T.edges[s.e].a)), p3(vpos(T, T.edges[s.e].b))] : null;
        const isSel = ends ? Es.some(([a, b]) => (same3(a, ends[0]) && same3(b, ends[1])) || (same3(a, ends[1]) && same3(b, ends[0]))) : V.some((q) => same3(q, p3(s.pos)));
        if (!isSel) { V = ends ? [] : [p3(s.pos)]; Es = ends ? [ends] : []; setVsel(V); setEsel(Es); setSel([]); setPlateSel(null); }
      }
      const none = 'Select vertices or edges first', any = V.length || Es.length ? undefined : none;
      const pathItems: MenuItem[] = [
        { kind: MENU_ITEM.ACTION, id: 'perase', label: 'Erase', icon: 'car.delete', shortcut: 'Del', destructive: true, disabled: any, run: () => erasePath(V, Es) } as MenuItem,
        ...(V.length === 2 && !Es.length ? [(() => { const s = siblingOf(V, Es); return { kind: MENU_ITEM.ACTION, id: 'psib', label: 'Select common sibling vertex', icon: 'car.vsel', disabled: s && 'why' in s ? s.why : undefined, run: () => selectSibling(V, Es) } as MenuItem; })()] : []),
        ...((V.length === 2 && !Es.length) || closeable(V, Es) ? [(() => { const c = closing(V, Es); return { kind: MENU_ITEM.ACTION, id: 'pclose', label: 'Close', icon: 'car.close', disabled: c && 'why' in c ? c.why : undefined, run: () => closePath(V, Es) } as MenuItem; })()] : []),
        { kind: MENU_ITEM.ACTION, id: 'pmerge', label: 'Merge at their middle', icon: 'car.merge', disabled: V.length + Es.length * 2 >= 2 ? undefined : 'Select two vertices, or an edge', run: () => mergePath(V, Es) } as MenuItem,
        { kind: MENU_ITEM.ACTION, id: 'pfaces', label: 'Select their faces', icon: 'groupSelection', disabled: any, run: () => facesOfPath(V, Es) } as MenuItem,
        { kind: MENU_ITEM.ACTION, id: 'pnone', label: 'Select none', shortcut: 'Esc', disabled: any, run: () => clearPath() } as MenuItem,
      ];
      const pick: MenuItem[] = (['both', 'verts', 'edges'] as const).map((k) => ({ kind: MENU_ITEM.RADIO, id: `pp${k}`, label: k === 'both' ? 'A click takes either' : k === 'verts' ? 'Vertices only' : 'Edges only', checked: t.path === k, run: () => setTk({ tool: 'vsel', path: k }) } as MenuItem));
      const tools: MenuItem[] = [
        { kind: MENU_ITEM.RADIO, id: 'pmove', label: 'Move', icon: 'move', shortcut: 'M', checked: t.tool === 'move', disabled: any, run: () => setTk({ tool: 'move' }) } as MenuItem,
        { kind: MENU_ITEM.RADIO, id: 'pline', label: 'Line', icon: 'car.line', shortcut: 'L', checked: t.tool === 'line', run: () => setTk({ tool: 'line' }) } as MenuItem,
      ];
      const at0 = { x: cx, y: cy };
      openMenuAt([{ id: 'path', label: V.length || Es.length ? pathWords(V.length, Es.length) : 'Nothing selected', items: pathItems }, { id: 'ptools', items: tools }, { id: 'ppick', label: 'Select', items: pick }],
        at0, { pointer: at0, ray: new Ray(), selection: [], tool: useEditor.getState().activeTool, hit: null });
      return;
    }
    let ids = sel, plate = plateSel;
    const u = st.under(px, py, 0);
    if (u.plates.length && !u.ids.length) { if (plate !== u.plates[0]) { plate = u.plates[0]; ids = []; setSel([]); setPlateSel(plate); } }
    else if (u.ids.length && !sel.includes(u.ids[0])) { ids = pickOf(u.ids[0]); plate = null; setPlateSel(null); setSel(ids); }
    const n = ids.length, none = 'Select some triangles first', now = n ? st.partsNow(ids) : [];
    const panelled = !!v && !v.built, nowP = n && panelled ? st.panelsNow(ids) : [];
    const inPieces = ids.some((x) => pieceOf.has(x));
    const pk = n ? pieceOf.get(ids[0]) : undefined, whole = pk !== undefined && pieces[pk].ids.length === n && pieces[pk].ids.every((x) => ids.includes(x));
    const act = (id: string, label: string, run: () => void, o: Partial<MenuItem> & { checked?: boolean; destructive?: boolean } = {}): MenuItem =>
      ({ kind: MENU_ITEM.ACTION, id, label, run, ...o } as MenuItem);
    const radio = (id: string, label: string, checked: boolean, run: () => void, o: Partial<MenuItem> = {}): MenuItem =>
      ({ kind: MENU_ITEM.RADIO, id, label, checked, run, ...o } as MenuItem);
    const sub = (id: string, label: string, items: MenuItem[], o: Partial<MenuItem> = {}): MenuItem => ({ kind: MENU_ITEM.SUBMENU, id, label, items, ...o } as MenuItem);
    const tool = (x: Tool) => () => setTk({ tool: x });
    const sections: MenuSection[] = [];
    if (plate !== null) {
      const name = plate ? 'rear' : 'front';
      sections.push({ id: 'plate', label: `The ${name} plate`, items: [
        radio('pmove', 'Move it', t.tool === 'move', tool('move'), { icon: 'move', shortcut: 'M' }),
        radio('pturn', 'Turn it', t.tool === 'rotate', tool('rotate'), { icon: 'rotate', shortcut: 'R' }),
        radio('psize', 'Size it', t.tool === 'scale', tool('scale'), { icon: 'scale', shortcut: 'S' }),
        act('poff', 'Take this plate off', () => { const p = plateList(); p[plate!] = { ...p[plate!], on: false }; setPlates(p, `${title}: ${name} plate off`); setPlateSel(null); }, { icon: 'eyeOff' }),
      ] });
    }
    sections.push({ id: 'group', label: n ? `${plural(n)}${whole ? ` · ${pieces[pk!].name}` : ''}` : plate === null ? 'Nothing selected' : undefined, items: plate !== null ? [] : [
      act('group', 'Group as a piece', () => groupSel(ids), { icon: 'groupSelection', shortcut: `${ADD_KEY}G`, disabled: n ? undefined : none }),
      act('ungroup', 'Ungroup', () => ungroupSel(ids), { icon: 'ungroup', shortcut: `⇧${ADD_KEY}G`, disabled: inPieces ? undefined : n ? 'Not in a piece' : none }),
      sub('part', 'Make it a part', PARTS.map((p) => radio(`p${p.id}`, p.name, now.length === 1 && now[0].part === p.id,
        () => setParts(ids, p.id, `${title}: ${plural(n)} to ${p.name.toLowerCase()}`))), { icon: 'car.parts', disabled: n ? undefined : none }),
      ...(panelled ? [sub('panel', 'Make it a panel', [
        ...PANEL_ROWS.map((r) => radio(`m${r.id}`, r.label, nowP.length === 1 && nowP[0].panel === r.id,
          () => setMarks(ids, r.id, `${title}: ${plural(n)} to the ${r.label.toLowerCase()}`))),
        act('mout', 'As outlined', () => setMarks(ids, null, `${title}: ${plural(n)} panels as outlined`)),
      ], { icon: 'car.panels', disabled: n ? undefined : none })] : []),
    ] });
    if (plate === null) sections.push({ id: 'edit', items: [
      radio('move', 'Move', t.tool === 'move', tool('move'), { icon: 'move', shortcut: 'M', disabled: n ? undefined : none }),
      radio('turn', 'Turn', t.tool === 'rotate', tool('rotate'), { icon: 'rotate', shortcut: 'R', disabled: n ? undefined : none }),
      radio('stretch', 'Stretch', t.tool === 'scale', tool('scale'), { icon: 'scale', shortcut: 'S', disabled: n ? undefined : none }),
      act('split', 'Split into four', () => split(ids), { icon: 'car.split', disabled: n ? undefined : none }),
      act('flip', 'Flip', () => flip(ids), { icon: 'car.flip', disabled: n ? undefined : none }),
      act('packed', 'Parts as packed', () => setParts(ids, null, `${title}: ${plural(n)} parts as packed`), { disabled: n ? undefined : none }),
      act('delete', n ? `Delete ${plural(n)}` : 'Delete', () => del(ids), { icon: 'car.delete', shortcut: 'Del', destructive: true, disabled: n ? undefined : none }),
    ] });
    sections.push({ id: 'select', label: 'Select', items: [
      sub('picks', 'A click takes', PICKS.map((p, k) => radio(`pick${p}`, `A ${p}`, t.pick === p, () => setTk({ tool: 'select', pick: p }), { shortcut: String(k + 1) })), { icon: 'select' }),
      act('all', 'All', () => { setPlateSel(null); setSel(st.allIds()); }, { shortcut: `${ADD_KEY}A` }),
      act('none', 'None', () => { setSel([]); setPlateSel(null); }, { shortcut: 'Esc', disabled: n || plate !== null ? undefined : 'Nothing is selected' }),
      act('invert', 'Invert', () => { const s = new Set(ids); setPlateSel(null); setSel(st.allIds().filter((x) => !s.has(x))); }),
      sub('wheels', 'Wheels', [
        act('wall', 'Every wheel', () => selectWheels([0, 1, 2, 3])),
        act('wfl', 'Front left', () => selectWheels([0])),
        act('wfr', 'Front right', () => selectWheels([1])),
        act('wrl', 'Rear left', () => selectWheels([2])),
        act('wrr', 'Rear right', () => selectWheels([3])),
      ], { icon: 'car.wheel' }),
      sub('every', 'Every one of a part', PARTS.map((p) => act(`e${p.id}`, p.name, () => { setPlateSel(null); setSel(st.ofPart(p.id)); }))),
      ...(panelled ? [sub('everyp', 'Every one of a panel', PANEL_ROWS.map((r) => act(`ep${r.id}`, r.label, () => { setPlateSel(null); setSel(st.ofPanel(r.id)); })))] : []),
      ...(pieces.length ? [sub('pieces', 'A piece', pieces.map((g, k) => act(`q${k}`, `${g.name} (${g.ids.length.toLocaleString()})`, () => { setPlateSel(null); setSel(g.ids); })), { icon: 'groupSelection' })] : []),
    ] });
    sections.push({ id: 'view', label: 'View', items: [
      radio('vfinish', 'As the game draws it', t.view === 'finish', () => setTk({ view: 'finish' }), { icon: 'car.finish' }),
      radio('vparts', 'Parts', t.view === 'parts', () => setTk({ view: 'parts' }), { icon: 'car.parts' }),
      radio('vpanels', 'Panels', t.view === 'panels', () => setTk({ view: 'panels' }), { icon: 'car.panels' }),
      { kind: MENU_ITEM.CHECKBOX, id: 'vmesh', label: 'Mesh', checked: t.wire, run: () => setTk({ wire: !tk.wire }), icon: 'car.mesh' } as MenuItem,
      { kind: MENU_ITEM.CHECKBOX, id: 'vthrough', label: 'See through', shortcut: 'X', checked: t.through, run: () => setTk({ through: !tk.through }), icon: 'car.through' } as MenuItem,
      { kind: MENU_ITEM.CHECKBOX, id: 'valone', label: 'Selection only', checked: t.alone, disabled: n ? undefined : 'Nothing is selected', run: () => setTk({ alone: !tk.alone }) } as MenuItem,
    ] });
    const at0 = { x: cx, y: cy };
    openMenuAt(sections, at0, { pointer: at0, ray: new Ray(), selection: [], tool: useEditor.getState().activeTool, hit: null });
  };
  const paint = (e: React.PointerEvent) => {
    const st = stage.current, s = stroke.current;
    if (!st || !s) return;
    const p = at(e);
    for (const x of st.under(p.x, p.y, t.brush).ids) s.ids.add(x);
    st.highlight([...s.ids]);
    draw();
  };
  const down = (e: React.PointerEvent) => {
    const st = stage.current;
    if (!st) return;
    if (edit && e.button === 0 && st.gizmoActive) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const p = at(e);
    if (edit && e.button === 0 && t.tool === 'outline') {
      // (a point taken in hand, or one put in where the edge was clicked; anywhere else the camera turns)
      const o = outlines?.[oPanel], h = o ? st.outlineHit(p.x, p.y, o.at) : null;
      const q = h && 'edge' in h ? st.outlineAt(p.x, p.y) : null;
      if (o && h && ('point' in h || q)) {
        const at2 = o.at.map((x) => [...x]), i = 'point' in h ? h.point : h.edge + 1;
        if (!('point' in h)) at2.splice(i, 0, q!);
        oDrag.current = { i, at: at2 };
        setOPoint(i);
        setODraft(at2);
        return;
      }
    }
    if (edit && e.button === 0 && t.tool === 'grip') {
      // (the wheel fitted to the round piece clicked; a handle where the click meets the surface)
      if (gripAt === 'wheel') {
        const w = st.rimAt(p.x, p.y);
        if (w) saveGrip('wheel', w, `${title}: the steering wheel placed`);
        else status(`${title}: not round enough for a wheel there: click its rim`);
      } else {
        const hit = st.surfaceAt(p.x, p.y, 6);
        if (hit) saveGrip(gripAt, [hit.at.x, hit.at.y, hit.at.z], `${title}: the ${gripLabel(gripAt)} placed`);
      }
      return;
    }
    if (edit && e.button === 0 && (t.tool === 'paint' || t.tool === 'erase')) {
      stroke.current = { ids: new Set(), erase: t.tool === 'erase', at: 0 };
      paint(e);
      return;
    }
    const how = e.button === 1 || (e.button === 0 && t.tool === 'pan') ? 'pan' : e.button === 2 || t.tool === 'orbit' || t.tool === 'outline' || !edit ? 'orbit' : DRAWS.has(t.tool) ? 'draw' : 'select';
    drag.current = { x: e.clientX, y: e.clientY, turn: st.turn, tilt: st.tilt, how, moved: false, add: adds(e), alt: e.altKey, menu: MAC && e.button === 0 && e.ctrlKey && !e.metaKey, started: false };
    // (the drawing tools take the press as a click and, after a drag, the release as another: press, drag and let go draws
    // a line or a shape, as clicking and moving does; the camera stays (Kobina, 24 Oct 2026))
    if (how === 'draw' && !drag.current.menu) drag.current.started = drawAt(p, true);
  };
  const move = (e: React.PointerEvent) => {
    if (oDrag.current) {
      const p = at(e), q = stage.current?.outlineAt(p.x, p.y), d = oDrag.current;
      if (q) { d.at[d.i] = q; setODraft([...d.at]); }
      return;
    }
    if (edit && (t.tool === 'paint' || t.tool === 'erase')) { const p = at(e); setCursor({ x: p.x, y: p.y }); }
    // (what the line tool, the shapes and the vertex selection would take here, and the face Push/Pull would, found a frame
    // at most)
    if (edit && (t.tool === 'vsel' || DRAWS.has(t.tool)) && (!drag.current?.moved || drag.current.how === 'draw')) {
      hoverAt.current = at(e);
      if (adds(e) !== held) setHeld(adds(e));
      if (!hoverRaf.current) hoverRaf.current = requestAnimationFrame(() => {
        hoverRaf.current = 0;
        const q = hoverAt.current, st = stage.current;
        if (!q || !st) return;
        pointerAt.current = q;
        setPointer(q);
        if (t.tool !== 'push') { setHover(st.snap(q.x, q.y, snapWant())); return; }
        if (push) return;
        // (the face looked for again only off the one found: a click's region can be thousands of triangles)
        const T = st.topo(), s = st.surfaceAt(q.x, q.y), k = pushKey.current;
        if (s && k.of === T && (k.id === s.id || (pushFace?.tris.includes(s.k) ?? false))) return;
        pushKey.current = { of: T, id: s?.id ?? -1 };
        setPushFace(s ? faceAt(q) : null);
      });
    }
    if (stroke.current) {
      // (a pick a frame at most)
      if (performance.now() - stroke.current.at < 16) return;
      stroke.current.at = performance.now();
      paint(e);
      return;
    }
    const st = stage.current, d = drag.current;
    if (!d || !st) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (d.how === 'draw') return;
    if (d.how === 'select') {
      // (the Select tool's box; the transform tools' plain drag turns the car, as the main editor's camera has it)
      if (t.tool === 'select' || t.tool === 'vsel') { const r = box.current!.getBoundingClientRect(); setMarquee([d.x - r.left, d.y - r.top, e.clientX - r.left, e.clientY - r.top]); return; }
      d.how = 'orbit';
    }
    if (d.how === 'pan') { st.panBy(e.movementX, e.movementY); draw(); return; }
    st.turn = d.turn + dx * 0.01;
    // (in Edit under the car and over it too, about the place looked at; View keeps it above the floor)
    st.tilt = Math.max(edit ? -TILT_MAX : -0.05, Math.min(edit ? TILT_MAX : 1.45, d.tilt + dy * 0.006));
    draw();
  };
  const up = (e: React.PointerEvent) => {
    const s = stroke.current, d = drag.current, st = stage.current;
    stroke.current = null;
    drag.current = null;
    if (oDrag.current) {
      const g = oDrag.current, o = outlines?.[oPanel];
      oDrag.current = null;
      if (o) saveOutline(oPanel, { ...o, at: g.at }, `${title}: the ${panelLabel(oPanel)}'s outline`);
      setODraft(null);
      return;
    }
    if (s && st) {
      st.highlight(sel);
      // (a panel chosen: the triangles marked as part of it, or back to as packed)
      if (t.part >= 100) setMarks([...s.ids], s.erase ? null : t.part - 100, `${title}: ${plural(s.ids.size)} ${s.erase ? 'as packed' : `to the ${panelLabel(t.part - 100)}`}`);
      else setParts([...s.ids], s.erase ? null : t.part, `${title}: ${plural(s.ids.size)} ${s.erase ? 'as packed' : `to ${partName(t.part).toLowerCase()}`}`);
      draw();
      return;
    }
    if (!d || !st || !edit) return;
    if (!d.moved && (e.button === 2 || d.menu)) { const p = at(e); openMenu(e.clientX, e.clientY, p.x, p.y); return; }
    if (d.how === 'draw') { if (d.moved && (t.tool === 'line' || d.started)) drawAt(at(e), false); return; }
    if (d.how === 'select' && marquee) {
      setMarquee(null);
      if (t.tool === 'vsel') {
        // (the vertices seen in the box; with Edges, the edges both of whose ends are)
        const T = st.topo(), vs = st.vertsIn(marquee);
        if (!T) return;
        if (t.path === 'edges') {
          const inBox = new Set(vs), es = new Set<number>();
          for (const x of vs) for (const e2 of T.vEdges[x]) { const E = T.edges[e2]; if (inBox.has(E.a) && inBox.has(E.b) && !(E.tris.length === 2 && T.face[E.tris[0]] === T.face[E.tris[1]] && !E.loose.length)) es.add(e2); }
          combinePath([], [...es].map((x) => [p3(vpos(T, T.edges[x].a)), p3(vpos(T, T.edges[x].b))]), d.add, d.alt);
        } else combinePath(vs.map((x) => p3(vpos(T, x))), [], d.add, d.alt);
        return;
      }
      combine(st.under(0, 0, 0, marquee).ids, d.add, d.alt);
      return;
    }
    if (!d.moved && e.button === 0 && t.tool !== 'orbit' && t.tool !== 'pan') {
      const p = at(e);
      if (t.tool === 'vsel') clickPath(p.x, p.y, d.add, d.alt);
      else clickSelect(p.x, p.y, d.add, d.alt);
    }
  };
  const wheel = (e: React.WheelEvent) => {
    if (!stage.current) return;
    stage.current.zoom = Math.max(edit ? 0.2 : 0.6, Math.min(edit ? 60 : 12, stage.current.zoom * Math.exp(-e.deltaY * 0.0015)));
    draw();
  };

  // ---- the panel
  const lic = car ? licenceOf(car) : null, by = car ? authorOf(car) : null;
  const credit = car && lic && by ? (
    <div className="veh-credit" key="credit">
      <span className={`car-lic ${lic.ok ? 'ok' : 'warn'}`} title={lic.full}>{lic.short}</span>
      {by.name && (by.url ? <a href={by.url} target="_blank" rel="noopener noreferrer">{by.name}</a> : <span>{by.name}</span>)}
      {car.credits.source && <a href={car.credits.source} target="_blank" rel="noopener noreferrer" title={car.credits.source}>Source ↗</a>}
    </div>
  ) : v?.built ? <span className="veh-credit" key="credit">Built here (tools/npc/cars.py)</span> : null;

  /** the wheels to select (to move them) */
  const wheelMinis = (key: string) => minis(key, [
    { label: <><Icon name="car.wheel" size={13} /> All</>, title: 'Every wheel (what turns with them), to move them', on: wheelSel && wsel.length === 4, onClick: () => selectWheels([0, 1, 2, 3]) },
    ...WHEEL_NAMES.map((n, w): Mini => ({ label: ['FL', 'FR', 'RL', 'RR'][w], title: `The ${n} wheel, to move it (${ADD_KEY}-click adds it to those selected)`, on: wheelSel && wsel.includes(w),
      onClick: (e) => selectWheels([w], adds(e)) })),
  ]);
  /** in the game or not (`<id>:o`), and taking it out of the catalogue */
  const gameItems = (): Items => {
    if (!v || v.built) return [];
    const out = offOf(v, ed);
    return [
      toggle('In the game', !out, (x) => (x ? resetKey(offKey(id), `${title}: in the game`) : setDataStep(CARS, offKey(id), 0, `${title}: out of the game`)), { key: 'ingame',
        hint: 'Off: the traffic stops choosing it at once, and Pack leaves its model out of what the game downloads. The viewer keeps it, to edit or bring back.' }),
      !out && v.off && note('Packed as out of the game: Pack to bring its model back.', { inline: true }),
      custom('remove', () => (
        <div className="veh-btns"><button type="button" className="car-btn veh-danger" disabled={packing || !!packBlocked()} title={packBlocked() || 'Take it out of the vehicles (its files kept in models/removed-cars, to restore)'}
          onClick={() => setRemoving(true)}><Icon name="car.delete" size={13} /> Remove this vehicle…</button></div>
      )),
    ];
  };

  // the Hands tool's settings, in the Panel section: which is being placed, the wheel's size, back to what was found
  function gripItems(): Items {
    const own = (() => { try { return gripsRec ? JSON.parse(gripsRec) as Record<string, number[]> : {}; } catch { return {}; } })();
    const mark = GRIP_MARKS.find((g) => g.key === gripAt) ?? GRIP_MARKS[0], w = grips?.wheel;
    const found = gripAt === 'wheel' ? !!w : (grips?.doors?.[Number(gripAt[0])]?.length ?? 0) === 6;
    return [
      select('Place', gripAt, GRIP_MARKS.map((g) => ({ value: g.key, label: g.label })), (x) => setGripAt(x), { key: 'gripat' }),
      note(`${mark.hint}. ${own[gripAt] ? 'Placed here.' : found ? 'As the packer found it.' : 'None yet: the game guesses it.'} Pack makes it the game's.`, { inline: true }),
      gripAt === 'wheel' && w?.length === 7 && slider('Radius (m)', w[6], [0.1, 0.32, 0.005], (x) => saveGrip('wheel', [...w.slice(0, 6), x], null),
        { key: 'gripr', history: `${title}: the steering wheel's size`, hint: 'Where the hands hold its rim' }),
      own[gripAt] && buttons(button('As found', () => saveGrip(gripAt, undefined, `${title}: the ${gripLabel(gripAt)} as the packer found it`))),
    ];
  }
  // the Panel Outline tool's settings, in the Panel section: the outline being drawn, how it opens, the sides, a lid's
  // width, the seal (the packer cuts along it: Save & pack)
  function outlineItems(): Items {
    const o = outlines?.[oPanel], name = panelLabel(oPanel);
    const put = (x: Partial<PanelOutline>, what: string) => o && saveOutline(oPanel, { ...o, ...x }, `${title}: the ${name}'s ${what}`);
    const door = oPanel === 'door' || oPanel === 'door2', lid = oPanel === 'bonnet' || oPanel === 'boot', hinge = o?.hinge ?? HINGES[oPanel][0][0];
    return [
      select('Panel', oPanel, PANEL_KINDS.map((k) => ({ value: k.name, label: `${k.label}${outlines?.[k.name] ? '' : ' (none)'}` })), (x) => { setOPanel(x); setOPoint(-1); }, { key: 'opanel' }),
      ...(o ? [
        select('Hinge', hinge, HINGES[oPanel].map(([value, label]) => ({ value, label })), (x) => put({ hinge: x }, 'hinge'), { key: 'ohinge' }),
        door && select('Sides', o.sides ?? 'LR', [{ value: 'LR', label: 'Both' }, { value: 'L', label: 'Left only' }, { value: 'R', label: 'Right only' }], (x) => put({ sides: x }, 'sides'), { key: 'osides' }),
        lid && slider('Half width (m)', o.w ?? +(((v?.wid ?? 1.8) / 2) * 0.8).toFixed(2), [0.1, 1.6, 0.01], (x) => put({ w: x }, 'width'), { key: 'ow', hint: 'How far either side of the middle it reaches' }),
        door && toggle('Seal to its lining', o.seal === undefined, (x) => { const { seal: _, ...rest } = o; void _; saveOutline(oPanel, x ? rest : { ...o, seal: 0.08 }, `${title}: the ${name}'s seal`); },
          { key: 'oseala', hint: 'Its cut edge closed from its skin in as far as its inner lining (8 cm where it has none)' }),
        (!door || o.seal !== undefined) && slider('Seal (cm)', Math.round((o.seal ?? 0) * 100), [0, 40, 1], (x) => put({ seal: x / 100 }, 'seal'), { key: 'oseal', hint: 'How deep its cut edge is closed, from its skin inwards (0: open)' }),
        hinge !== 'slide' && slider('Opens (°)', o.deg ?? usualDeg(oPanel, hinge), [0, 180, 1], (x) => put({ deg: x === usualDeg(oPanel, hinge) ? undefined : x }, 'angle'),
          { key: 'odeg', hint: 'How far it turns open (its hinge\'s usual until moved; 0: it stays shut)' }),
        buttons(oPoint >= 0 && o.at.length > 3 && button('Take the point away', removePoint, { title: 'The point in hand (Delete)' }),
          button('As packed', () => saveOutline(oPanel, undefined, `${title}: the ${name}'s outline as packed`)),
          button('Remove', () => saveOutline(oPanel, null, `${title}: the ${name}'s outline taken away`))),
      ] : [buttons(button('New outline', () => saveOutline(oPanel, newOutline(oPanel), `${title}: a ${name} outline`)))]),
    ].filter(Boolean) as Items;
  }
  // a panel's hinge, in the Panel section: the panel whose hinge is in hand (the gizmo is on it with no transform tool
  // chosen, the panel swinging about it as it is dragged), how it is hung, how far it opens, where it turns about
  function hingeItems(): Items {
    if (!v || v.built) return [];
    const has = PANEL_KINDS.filter((k) => !panelCounts || panelCounts[k.id] > 0);
    const name = hPanel, label = name ? panelLabel(name) : '', own = name ? hinges?.[name] : undefined;
    const hung = name ? hingeOf(name, outlines, hinges) : '', whole = name ? hingeWhole(name, hung) : false, r = hingeRow;
    const at = r ? [r[1], r[2], whole ? r[3] : Math.abs(r[3])] : null;
    const move = (c: number, x: number) => at && saveHinge(name, { at: at.map((y, i) => +(i === c ? x : y).toFixed(4)) }, null);
    const L = v.len ?? 4.4, W = v.wid ?? 1.8, H = v.hgt ?? 1.5;
    return [
      select('Hinge', name, [{ value: '', label: 'None in hand' }, ...has.map((k) => ({ value: k.name, label: `${k.label}${hinges?.[k.name] ? ' (set here)' : ''}` }))],
        (x) => { setHPanel(x); const i = PANEL_KINDS.findIndex((k) => k.name === x); if (i >= 0) setOpenMask((m) => m | (3 << (i * 2))); },
        { key: 'hpanel', hint: 'The panel whose hinge is in hand: drag the gizmo on it in the picture and the panel swings about where it is put' }),
      ...(name ? [
        HINGES[name].length > 1 && select('Hung', hung, HINGES[name].map(([value, lab]) => ({ value, label: lab })), (x) => saveHinge(name, { hinge: x, at: undefined }, `${title}: how the ${label} is hung`), { key: 'hhung' }),
        hung !== 'slide' && hung !== 'droop' && slider('Opens (°)', Math.round(Math.abs(r?.[4] ?? 0) * 180 / Math.PI) || usualDeg(name, hung), [0, 180, 1], (x) => saveHinge(name, { deg: x }, null),
          { key: 'hdeg', history: `${title}: how far the ${label} opens`, hint: 'How far it turns open' }),
        at && slider('Along (m)', +at[0].toFixed(3), [-(L / 2 + 0.5), L / 2 + 0.5, 0.005], (x) => move(0, x), { key: 'hx', history: `${title}: the ${label}'s hinge moved`, hint: 'Where it turns about, along the car (its nose is +)' }),
        at && slider('Up (m)', +at[1].toFixed(3), [-0.2, H + 0.4, 0.005], (x) => move(1, x), { key: 'hy', history: `${title}: the ${label}'s hinge moved`, hint: 'Where it turns about, above the ground' }),
        at && slider(whole ? 'Across (m)' : 'Out (m)', +at[2].toFixed(3), whole ? [-(W / 2 + 0.3), W / 2 + 0.3, 0.005] : [0, W / 2 + 0.3, 0.005], (x) => move(2, x),
          { key: 'hz', history: `${title}: the ${label}'s hinge moved`, hint: whole ? 'Where it turns about, across the car' : 'Where it turns about, out from the car\'s middle: the same on both sides' }),
        buttons(own && button('As found', () => saveHinge(name, undefined, `${title}: the ${label}'s hinge as found`), { title: 'Where the packer finds it from the panel\'s shape' })),
      ] : []),
    ].filter(Boolean) as Items;
  }
  const editItems = (): Items => {
    if (!v) return [];
    const st = stage.current;
    const base: WheelRec = v.wheelRec ?? { axles: [+(v.len * 0.3).toFixed(2), -(v.len * 0.29).toFixed(2)], r: 0.33, track: +(v.wid / 2 - 0.25).toFixed(2), steer: 1 };
    const wr = wheels ?? base;
    const setW = (p: Partial<WheelRec>) => {
      const n = { ...wr, ...p };
      setData(CARS, wheelsKey(id), [+n.axles[0].toFixed(3), +n.axles[1].toFixed(3), +n.r.toFixed(3), +n.track.toFixed(3), n.steer ? 1 : 0]);
    };
    const wNow = weightOf(v, ed), tNow = taxiOf(v, ed);
    const pl = plates ?? (st?.mesh ? platesFromModel(st.mesh) : null);
    const plateItems = (k: 0 | 1): Items => {
      if (!pl) return [];
      const p = pl[k], name = k ? 'Rear' : 'Front';
      const put = (q: Partial<Plate>, label: string | null) => {
        const next: [Plate, Plate] = [pl[0], pl[1]];
        next[k] = { ...p, ...q };
        if (label) setPlates(next, label); else setData(CARS, platesKey(id), platesArray(next));
      };
      return [
        toggle(`${name} plate`, p.on, (x) => put({ on: x }, `${title}: ${name.toLowerCase()} plate ${x ? 'on' : 'off'}`), { key: `on${k}` }),
        p.on && slider('Width (m)', p.w, [0.2, 0.7, 0.005], (x) => put({ w: x, h: x / 4 }, null), { key: `w${k}`, history: `${title}: ${name.toLowerCase()} plate's size`, hint: 'Its width; its height a quarter of it, as the atlas\'s plates are (4:1)' }),
        p.on && slider('Height (m)', p.h, [0.05, 0.3, 0.002], (x) => put({ h: x }, null), { key: `h${k}`, history: `${title}: ${name.toLowerCase()} plate's height`, hint: 'Its height on its own (the plate\'s picture stretches when it is not a quarter of the width)' }),
        p.on && minis(`plsel${k}`, [{ label: <><Icon name="move" size={13} /> Select it</>, on: plateSel === k, title: 'Move, turn or size it with the gizmo', onClick: () => { setSel([]); setPlateSel(k); setTk({ tool: tk.tool === 'select' ? 'move' : tk.tool }); } }]),
      ];
    };
    const pathSel = vsel.length + esel.length > 0;
    // (the panels: Designate, the selection put in one by its swatch as Make it's parts are, or Outline, the cut drawn
    // from the side (Panel Outline, K); Open, them opened as designated now)
    const outlining = t.tool === 'outline', gripping = t.tool === 'grip', panelFirst = panelsView || outlining || gripping;
    const panelSec = !v.built && (panelFirst || sel.length > 0) && section('Panel', [
      minis('pmode', [
        { label: <><Icon name="select" size={13} /> Designate</>, on: t.view === 'panels' && !outlining, title: 'Select triangles and put them in a panel, as parts are made: each panel in its colour',
          onClick: () => setTk({ view: 'panels', tool: tk.tool === 'outline' ? 'select' : tk.tool }) },
        { label: <><Icon name="car.outline" size={13} /> Outline</>, on: outlining, title: 'Where each panel is cut, drawn from the side (Panel Outline, K)', onClick: () => setTk({ view: 'panels', tool: 'outline' }) },
        { label: <><Icon name="car.grip" size={13} /> Hands</>, on: gripping, title: 'Where the hands go: the steering wheel and the doors\' handles, outside and in (Hands, G)', onClick: () => setTk({ view: 'panels', tool: 'grip' }) },
      ]),
      toggle('Open', openMask !== 0, (x) => setOpenMask(x ? OPEN_ALL : 0), { key: 'popen', hint: 'The doors, bonnet, boot and bumpers opened as they are designated now, saved or not, as the game opens them' }),
      custom('popeneach', () => (
        <div className="veh-parts" role="group" aria-label="Open one panel">
          {PANEL_KINDS.flatMap((k, i) => (panelCounts && !panelCounts[k.id] ? [] : k.id <= 2
            // (a door apart from its pair: its left, its right)
            ? [{ key: `${k.name}L`, bits: 1 << (i * 2), label: `${k.label.slice(0, -6)} left door`, colour: k.colour }, { key: `${k.name}R`, bits: 2 << (i * 2), label: `${k.label.slice(0, -6)} right door`, colour: k.colour }]
            : [{ key: k.name, bits: 3 << (i * 2), label: k.label, colour: k.colour }])).map((c) => {
            const on = (openMask & c.bits) !== 0;
            return (
              <button key={c.key} type="button" className={on ? 'now' : ''} aria-pressed={on} onClick={() => setOpenMask((m) => (m & c.bits ? m & ~c.bits : m | c.bits))}
                title={`${on ? 'Shut' : 'Open'} the ${c.label.toLowerCase()} alone`}>
                <span className="veh-sw" style={{ background: c.colour }} />{c.label}{on && <span className="veh-part-n">open</span>}
              </button>
            );
          })}
        </div>
      )),
      ...hingeItems(),
      ...(gripping ? gripItems() : outlining ? outlineItems() : sel.length > 0 ? [
        custom('panelpick', () => <PanelPicker now={selPanels} onPick={(p) => setMarks(sel, p, `${title}: ${plural(sel.length)} to the ${panelRow(p).label.toLowerCase()}`)} />),
        minis('panelsec', [{ label: 'As outlined', on: selPanel === 255, title: 'Back to what the outlines make them (the packer\'s cut)',
          onClick: () => setMarks(sel, null, `${title}: ${plural(sel.length)} panels as outlined`) }]),
      ] : []),
    ], { key: 'panelsec', open: true });
    return [
      pathSel && group(`Selection · ${pathWords(vsel.length, esel.length)}`, [
        minis('path', [
          { label: <><Icon name="car.delete" size={13} /> Erase</>, title: 'Erase them (Delete): a vertex takes every edge on it; an edge between flat faces joins them, else the faces go and leave their other edges as lines', onClick: () => erasePath() },
          vsel.length === 2 && !esel.length && { label: <><Icon name="car.vsel" size={13} /> Common vertex</>, title: 'Select the vertex joined to both by edges (Select common sibling vertex): then Close makes the triangle', onClick: () => selectSibling() },
          closeable(vsel, esel) && { label: <><Icon name="car.close" size={13} /> Close</>, title: 'Two edges that meet, or any three corners: the triangle closed, the edges it lacks and its face (over a face there too: Undo takes it away)', onClick: () => closePath() },
          vsel.length + esel.length * 2 >= 2 && { label: <><Icon name="car.merge" size={13} /> Merge</>, title: 'The vertices meet at their middle; the triangles between them go', onClick: () => mergePath() },
          { label: <><Icon name="groupSelection" size={13} /> Their faces</>, title: 'Select the faces on them instead', onClick: () => facesOfPath() },
          { label: 'None', title: 'Let them go (Esc)', onClick: () => clearPath() },
        ]),
        note('Move (M), Turn (R) or Stretch (S) them with the gizmo: the faces on them follow.', { inline: true }),
      ], { tone: 'plain', key: 'path' }),
      group(wheelSel ? `Wheels · ${wheelWords(wsel).replace(/^the /, '')}` : sel.length ? `Surface · ${plural(sel.length)}` : plateSel !== null ? `Surface · the ${plateSel ? 'rear' : 'front'} plate` : 'Surface', [
        wheelSel && note(`Move (M) ${wsel.length > 1 ? 'them' : 'it'} with the gizmo: what turns with ${wsel.length > 1 ? 'them goes' : 'it goes'} too, and turns about where it is put. Pack makes it the game's.`, { inline: true }),
        sel.length > 0 && custom('isnow', () => (
          <div className="veh-isnow-row">
            <span className="veh-isnow-label">It is</span>
            {selPiece >= 0 && <span className="veh-chip veh-chip-piece" title="A piece grouped here: the Piece pick takes it whole"><Icon name="groupSelection" size={12} />{pieces[selPiece].name}</span>}
            {panelsView ? <PanelsNow now={selPanels} max={6} /> : <PartsNow now={selNow} edited={selEdited} max={6} />}
            <span className="veh-isnow-from">{panelsView ? (selMarked === 0 ? 'as outlined' : selMarked === sel.length ? 'set here' : `${selMarked.toLocaleString()} set here`)
              : selEdited === 0 ? 'as packed' : selEdited === sel.length ? 'set here' : `${selEdited.toLocaleString()} set here`}
              {selPiece < 0 && selPieces > 0 ? ` · in ${selPieces === 1 ? 'a piece' : `${selPieces} pieces`}` : ''}</span>
          </div>
        )),
        plateSel !== null && custom('isnow', () => (
          <div className="veh-isnow-row"><span className="veh-isnow-label">It is</span>
            <span className="veh-isnow"><span className="veh-chip"><span className="veh-sw" style={{ background: PARTS.find((p) => p.id === 23)?.colour }} />Number plate</span></span>
            <span className="veh-isnow-from">the {plateSel ? 'rear' : 'front'} one, placed here</span></div>
        )),
        !sel.length && plateSel === null && note('Nothing selected: click the car, or choose below.', { inline: true }),
        panelFirst && panelSec,
        section('Select', [
          minis('selall', [
            { label: 'All', title: `Every triangle (${ADD_KEY}A)`, onClick: () => { setPlateSel(null); setSel(st?.allIds() ?? []); } },
            { label: 'None', title: 'Let the selection go (Esc)', off: !sel.length && plateSel === null, onClick: () => { setSel([]); setPlateSel(null); } },
            { label: 'Invert', title: 'What is not selected', onClick: () => { const s = new Set(sel); setPlateSel(null); setSel((st?.allIds() ?? []).filter((x) => !s.has(x))); } },
          ]),
          wheelMinis('selwheels'),
          custom('selpart', () => <div className="veh-every"><span className="veh-every-label">Part</span>{PARTS.map((p) => (
            <button key={p.id} type="button" title={`Every triangle that is ${p.name.toLowerCase()} (${ADD_KEY}-click adds)`}
              onClick={(ev) => { const ids = st?.ofPart(p.id) ?? []; setPlateSel(null); setSel(adds(ev) ? [...new Set([...sel, ...ids])] : ids); }}>
              <span className="veh-sw" style={{ background: p.colour }} />
            </button>
          ))}</div>),
          panelsView && custom('selpanel', () => <div className="veh-every"><span className="veh-every-label">Panel</span>{PANEL_ROWS.map((r) => (
            <button key={r.id} type="button" title={`Every triangle ${r.id ? `of the ${r.label.toLowerCase()}` : 'of the body, in no panel'}${panelCounts ? ` (${panelCounts[r.id].toLocaleString()})` : ''} (${ADD_KEY}-click adds)`}
              onClick={(ev) => { const ids = st?.ofPanel(r.id) ?? []; setPlateSel(null); setSel(adds(ev) ? [...new Set([...sel, ...ids])] : ids); }}>
              <span className="veh-sw" style={{ background: r.colour }} />
            </button>
          ))}</div>),
          t.pick === 'piece' && section('What a piece reaches', [
            slider('Colour tolerance', t.tol, [0, 1, 0.01], (x) => setTk({ tol: x }), { key: 'tol', hint: 'How far from the clicked triangle\'s colour a piece reaches (paint is white as packed): 1 all of what is joined to it' }),
            slider('Stop at edges over (°)', t.crease, [5, 180, 1], (x) => setTk({ crease: x }), { key: 'crease', hint: 'A piece stops where the surface bends more sharply than this (a window\'s edge in a body of one mesh); 180: it never stops' }),
          ], { key: 'reach', open: false }),
        ], { key: 'select' }),
        sel.length > 0 && section('Make it', [
          minis('group', [
            { label: <><Icon name="groupSelection" size={13} /> A piece</>, title: `Group these triangles as a piece of their own (${ADD_KEY}G): the Piece pick then takes them whole, wherever they are`, onClick: () => groupSel() },
            selPieces > 0 && { label: <><Icon name="ungroup" size={13} /> Ungroup</>, title: `Take these triangles out of their pieces (⇧${ADD_KEY}G)`, onClick: () => ungroupSel() },
          ]),
          custom('make', () => <PartPicker part={null} now={selNow} label="Make the selection" onPick={(p) => setParts(sel, p, `${title}: ${plural(sel.length)} to ${partName(p).toLowerCase()}`)} />),
        ], { key: 'make' }),
        selLamp >= 0 && section(`Reflectors · ${LAMP_NAMES[selLamp]}`, reflectorItems(selLamp), { key: 'reflect' }),
        sel.length > 0 && section('Wheel', [
          minis('wheelsec', ([[1, 'FL', 'front left'], [2, 'FR', 'front right'], [3, 'RL', 'rear left'], [4, 'RR', 'rear right'], [0, 'None', '']] as const).map(([w, name, full]) => ({
            label: name, on: selWheel === w, title: w ? `Turn (and steer, at the front) with the ${full} wheel: a hub, a disc or a cap the packer did not find as part of it` : 'As the packer found them',
            onClick: () => setWheel(sel, w, `${title}: ${plural(sel.length)} ${w ? `to the ${full} wheel` : 'as packed'}`),
          }))),
        ], { key: 'wheelsec', open: selWheel !== 0 }),
        !panelFirst && panelSec,
        sel.length > 0 && section('Edit it', [
          minis('verbs', [
            { label: <><Icon name="car.delete" size={13} /> Delete</>, title: 'Take these triangles away (Delete)', onClick: () => del() },
            { label: <><Icon name="car.split" size={13} /> Split</>, title: 'Each into four at its edges\' middles: finer pieces to make parts of', onClick: () => split() },
            { label: <><Icon name="car.flip" size={13} /> Flip</>, title: 'Turn them to face the other way (a face that shows its back)', onClick: () => flip() },
            { label: 'Parts as packed', title: 'Their parts back to what the packer found', onClick: () => setParts(sel, null, `${title}: ${plural(sel.length)} parts as packed`) },
            { label: 'Inside faces', title: 'Each copied facing the other way, as cabin trim: a door\'s inside where the model has none (seen through the glass)', onClick: () => insides(sel) },
          ]),
        ], { key: 'edit' }),
        pieces.length > 0 && section(`Pieces · ${pieces.length}`, [
          custom('pieces', () => (
            <div className="veh-pieces">
              {pieces.map((g, k) => (
                <div key={`${k}:${g.name}`} className={`veh-piece ${selPiece === k ? 'on' : ''}`}>
                  <input defaultValue={g.name} title="Its name (Enter keeps it)" aria-label="Piece name"
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); e.stopPropagation(); }}
                    onBlur={(e) => renamePiece(k, e.target.value)} />
                  <span className="veh-piece-n">{g.ids.length.toLocaleString()}</span>
                  <button type="button" className="car-btn" title={`Select it (${ADD_KEY}-click adds it)`} onClick={(ev) => { setPlateSel(null); setSel(adds(ev) ? [...new Set([...sel, ...g.ids])] : g.ids); }}>Select</button>
                  <button type="button" className="car-btn" title="Ungroup it (its triangles stay as they are)" aria-label="Ungroup" onClick={() => dropPiece(k)}><Icon name="x" size={12} /></button>
                </div>
              ))}
            </div>
          )),
        ], { key: 'pieces' }),
        (ops.length > 0 || edited > 0) && section('Changes', [
          note([ops.length && `${ops.length} triangle edit${ops.length === 1 ? '' : 's'}`, edited && `${plural(edited)} re-parted`].filter(Boolean).join(' · '), { inline: true }),
          minis('resets', [
            ops.length > 0 && { label: 'Triangles as they came', title: 'Every move, delete, split and flip undone', onClick: () => resetKey(geoKey(id), `${title}: triangles as they came`) },
            edited > 0 && { label: 'All parts as packed', onClick: () => resetKey(partsKey(id), `${title}: parts as packed`) },
          ]),
        ], { key: 'changes', open: false }),
      ], { tone: 'plain', key: 'selection' }),
      group('Wheels', [
        section('Move them', [
          note(wheelSel ? `${wheelWords(wsel)[0].toUpperCase()}${wheelWords(wsel).slice(1)} selected: Move (M) with the gizmo.` : 'Select one or more and move them with the gizmo (or the Wheel pick, 4, and a click on a wheel): what turns with each goes with it, and turns about where it is put.', { inline: true }),
          wheelMinis('wmsel'),
          movesRec && custom('wmnow', () => (
            <table className="veh-levels veh-moves">
              <thead><tr><th /><th title="Forward">x</th><th title="Up">y</th><th title="Out to the right">z</th></tr></thead>
              <tbody>{WHEEL_NAMES.map((n, w) => (
                <tr key={n} className={wheelSel && wsel.includes(w) ? 'on' : ''}><th>{n[0].toUpperCase() + n.slice(1)}</th>
                  {[0, 1, 2].map((c) => <td key={c}>{`${((movesRec[w * 3 + c] ?? 0) * 100).toFixed(1)} cm`}</td>)}</tr>
              ))}</tbody>
            </table>
          )),
          movesRec && buttons(button('Back where they were', () => resetKey(wheelMovesKey(id), `${title}: wheels back where they were`), { title: 'Every wheel\'s move undone' })),
        ], { key: 'wmove' }),
        section('Where they are found', [
          note(wEdit ? 'Placed here (the rings, in the parts view): what is inside a ring turns.' : v.wheelRec ? 'As the packer found them (the rings, in the parts view): what is inside a ring turns.' : 'None found: they stand still. Place the rings and pack.', { inline: true }),
          slider('Front axle (m)', wr.axles[0], [0, v.len / 2, 0.005], (x) => setW({ axles: [x, wr.axles[1]] }), { key: 'wf', history: `${title}: front axle`, hint: 'How far ahead of the middle the front wheels\' centre is' }),
          slider('Rear axle (m)', wr.axles[1], [-v.len / 2, 0, 0.005], (x) => setW({ axles: [wr.axles[0], x] }), { key: 'wb', history: `${title}: rear axle` }),
          slider('Radius (m)', wr.r, [0.2, 0.6, 0.002], (x) => setW({ r: x }), { key: 'wr', history: `${title}: wheel radius`, hint: 'The tyre\'s radius: the wheels stand on the ground, their centre this high' }),
          slider('Track (m)', wr.track, [0.3, v.wid / 2, 0.005], (x) => setW({ track: x }), { key: 'wt', history: `${title}: track`, hint: 'How far out from the middle the wheels are (each side)' }),
          toggle('Front wheels steer', !!wr.steer, (x) => { useEditor.getState().pushHistory(`${title}: steering`); setW({ steer: x ? 1 : 0 }); }, { key: 'ws' }),
          wEdit && buttons(button(v.wheelRec ? 'Wheels as found' : 'No wheels', () => resetKey(wheelsKey(id), `${title}: wheels as found`))),
        ], { key: 'wfound', open: false }),
      ], { tone: 'plain', key: 'wheels', open: false }),
      group('Number plates', [
        note(plates ? 'Placed here. Click one to move, turn or size it.' : 'As the model has them, stretched to fit.', { inline: true }),
        !plates && minis('plput', [{ label: <><Icon name="car.plate" size={13} /> Place the plates</>, title: 'Front and rear, where the model\'s own are or on the bumpers, 4:1', onClick: () => setPlates(plateList(), `${title}: plates placed`) }]),
        ...(plates ? [...plateItems(0), ...plateItems(1)] : []),
        plates && minis('plreset', [{ label: 'As the model has them', onClick: () => { setPlateSel(null); resetKey(platesKey(id), `${title}: plates as the model has them`); } }]),
      ], { tone: 'plain', key: 'plates', open: false }),
      group('Driver', [
        !st?.seatOf(slot) && note('No cabin found behind its glass: make its windows glass and pack.', { inline: true }),
        minis('drvshow', [
          { label: 'Hidden', on: !t.driver, onClick: () => setTk({ driver: null }) },
          { label: 'Man', on: t.driver === 'm', title: 'The man at the wheel (the street\'s Sketchfab man)', onClick: () => setTk({ driver: 'm' }) },
          { label: 'Woman', on: t.driver === 'f', title: 'The woman at the wheel', onClick: () => setTk({ driver: 'f' }) },
        ]),
        ...(() => {
          const s0 = st?.seatOf(slot);
          if (!s0) return [];
          const a0 = dEdit && dEdit.length >= 7 ? dEdit : [s0[0], s0[1], s0[2], 20, 0, 0, 55];
          const a = [...a0.slice(0, 7), ...DRIVER_CONTROLS.map((c, i) => (typeof a0[7 + i] === 'number' ? a0[7 + i] : c.def))];
          const at = (key: string) => 7 + DRIVER_CONTROLS.findIndex((c) => c.key === key);
          const put = (k: number, x: number) => { const n = [...a]; n[k] = +x.toFixed(4); setData(CARS, driverKey(id), n); };
          const h = (what: string) => `${title}: driver's ${what}`;
          return [
            section('Seat', [
              slider('Forward (m)', a[0], [s0[0] - 0.6, s0[0] + 0.6, 0.005], (x) => put(0, x), { key: 'dx', history: h('seat'), hint: 'The hips\' place along the car' }),
              slider('Height (m)', a[1], [s0[1] - 0.3, s0[1] + 0.3, 0.005], (x) => put(1, x), { key: 'dy', history: h('seat') }),
              slider('Across (m)', a[2], [s0[2] - 0.4, s0[2] + 0.4, 0.005], (x) => put(2, x), { key: 'dz', history: h('seat'), hint: 'Towards the left (below 0: Ghana drives on the right, its drivers sit on the left)' }),
              slider('Recline (°)', a[3], [0, 45, 0.5], (x) => put(3, x), { key: 'dr', history: h('recline'), hint: 'How far the back leans from upright (20 as packed); the head stays level' }),
            ], { key: 'seat' }),
            section('Arms', [
              slider('Wheel forward (m)', a[4], [-0.25, 0.35, 0.005], (x) => put(4, x), { key: 'dwf', history: h('reach'), hint: 'Where the hands hold the wheel, forward or back from where the packer has it: the arms reach for it' }),
              slider('Wheel up (m)', a[5], [-0.25, 0.25, 0.005], (x) => put(5, x), { key: 'dwu', history: h('reach') }),
              slider('Grip (°)', a[6], [10, 100, 0.5], (x) => put(6, x), { key: 'dg', history: h('grip'), hint: 'Where on the rim the hands are, from its top: 55 is ten and two, 90 quarter to three' }),
            ], { key: 'arms' }),
            // (the driver's subset of a person's pose controls: src/npc/pose.ts, driverPose.ts DRIVER_CONTROLS)
            ...poseItems({ keys: DRIVER_CONTROLS.map((c) => c.key), prefix: 'drv-', value: (k) => a[at(k)], put: (k, x) => put(at(k), x),
              def: (k) => DRIVER_CONTROLS[at(k) - 7].def, history: (w) => h(w) }),
            dEdit && minis('drvreset', [{ label: 'Driver as packed', onClick: () => resetKey(driverKey(id), `${title}: driver as packed`) }]),
          ];
        })(),
      ], { tone: 'plain', key: 'driver', open: false }),
      group('In the traffic', [
        ...gameItems(),
        slider('How common', wNow, [0, 5, 0.05], (x) => setData(CARS, weightKey(id), +x.toFixed(2)), { key: 'weight', history: `${title}: how common`,
          hint: 'How often it is chosen against the other cars of its role (0: never). The traffic takes it at once, for the vehicles that appear from then on.' }),
        list && note(inTraffic(v, list, ed), { inline: true }),
        num(ed, weightKey(id)) !== undefined && buttons(button('As packed', () => resetKey(weightKey(id), `${title}: how common as packed`))),
        toggle('Taxi', tNow > 0, (x) => setDataStep(CARS, taxiKey(id), x ? Math.max(0.5, wNow) : 0, `${title}: ${x ? 'a taxi sometimes' : 'never a taxi'}`), { key: 'taxi',
          hint: 'Whether it is sometimes a taxi (yellow wings and plates; a fifth of the traffic is taxis). By default sedans and hatchbacks are, by how common they are.' }),
        tNow > 0 && slider('Taxi weight', tNow, [0.05, 5, 0.05], (x) => setData(CARS, taxiKey(id), +x.toFixed(2)), { key: 'taxiw', history: `${title}: taxi weight`,
          hint: 'How often a taxi is this car against the other taxis\' cars. At once, for the taxis that appear from then on.' }),
        list && note(asTaxi(v, list, ed), { inline: true }),
        num(ed, taxiKey(id)) !== undefined && buttons(button('Taxi as by default', () => resetKey(taxiKey(id), `${title}: taxi as by default`))),
      ], { tone: 'plain', key: 'traffic', open: false }),
      paintGroup(),
      lampsGroup(),
      headlightsGroup(),
      cabinGroup(),
    ];
  };
  // the paint's finish for every one of this car in the traffic (src/npc/carEdits.ts `<id>:f`: -1 as by default)
  function paintGroup() {
    const fin = ed?.[finishKey(id)] as number[] | undefined;
    const at = (k: number, d: number) => (fin && typeof fin[k] === 'number' && fin[k] >= 0 ? fin[k] : d);
    const put = (k: number, x: number) => setData(CARS, finishKey(id), [0, 1, 2, 3].map((i) => (i === k ? +x.toFixed(3) : typeof fin?.[i] === 'number' ? fin[i] : -1)));
    return group('Paint finish', [
      note('How the paint takes the light, on every one of this car in the traffic, at once. The studio light shows it best.', { inline: true }),
      slider('Gloss', at(0, 0.85), [0, 1, 0.01], (x) => put(0, x), { key: 'pfg', history: `${title}: paint gloss`, hint: 'Dull (0) to a mirror (1): how sharp the clear coat\'s reflections are' }),
      slider('Clear coat', at(1, 1), [0, 1, 0.01], (x) => put(1, x), { key: 'pfc', history: `${title}: clear coat`, hint: 'How strong the glossy layer over the colour is' }),
      slider('Metallic share', at(2, 0.55), [0, 1, 0.01], (x) => put(2, x), { key: 'pfm', history: `${title}: metallic share`, hint: 'How many of its private cars have metallic paint, the rest solid (taxis and working vehicles never)' }),
      slider('Flakes', at(3, 1), [0, 1, 0.01], (x) => put(3, x), { key: 'pff', history: `${title}: flakes`, hint: 'The metallic paint\'s sparkle up close' }),
      fin && buttons(button('As by default', () => resetKey(finishKey(id), `${title}: paint finish as by default`))),
    ], { tone: 'plain', key: 'paintfin', open: false });
  }
  // the reflectors seen through a kind of lamp's lens when it is off (src/npc/reflectors.ts; carEdits.ts `<id>:r`, five
  // numbers a kind, -1 as by default), for every one of this car, at once
  function reflectorItems(kind: number): Items {
    const raw = ed?.[reflectorsKey(id)] as number[] | undefined, s = reflectorSettings(raw, kind), name = LAMP_NAMES[kind].toLowerCase();
    const was = (i: number) => (typeof raw?.[i] === 'number' ? raw[i] : -1);
    const put = (k: number, x: number, label?: string) => {
      const n = Array.from({ length: 20 }, (_, i) => (i === kind * 5 + k ? +x.toFixed(3) : was(i)));
      if (label) setDataStep(CARS, reflectorsKey(id), n, label); else setData(CARS, reflectorsKey(id), n);
    };
    const edited = [0, 1, 2, 3, 4].some((k) => was(kind * 5 + k) >= 0);
    const reset = () => {
      const n = Array.from({ length: 20 }, (_, i) => (Math.floor(i / 5) === kind ? -1 : was(i)));
      if (n.every((x) => x < 0)) resetKey(reflectorsKey(id), `${title}: ${name}' reflectors as by default`);
      else setDataStep(CARS, reflectorsKey(id), n, `${title}: ${name}' reflectors as by default`);
    };
    const on = s[0] > 0.5, two = s[1] > 1.5;
    return [
      toggle('Reflectors', on, (x) => put(0, x ? 1 : 0, `${title}: ${name}' reflectors ${x ? 'on' : 'off'}`), { key: `rf${kind}on`,
        hint: 'The chrome bowls seen through the lens when the lamp is off. Off: the lens alone' }),
      on && minis(`rf${kind}n`, ([[1, 'One'], [2, 'A large and a small']] as const).map(([n, label]) => ({
        label, on: (two ? 2 : 1) === n, title: n === 1 ? 'One bowl in the middle of the lamp' : 'A large bowl and a small one beside it, along the lamp',
        onClick: () => put(1, n, `${title}: ${name}, ${n === 1 ? 'one reflector' : 'two reflectors'}`),
      }))),
      on && slider('Large one (%)', Math.round(s[2] * 100), [10, 100, 1], (x) => put(2, x / 100), { key: `rf${kind}a`, history: `${title}: ${name}' large reflector`,
        hint: 'Its size, as a share of the lamp\'s height (or of its width where that is less)' }),
      on && two && slider('Small one (%)', Math.round(s[3] * 100), [10, 100, 1], (x) => put(3, x / 100), { key: `rf${kind}b`, history: `${title}: ${name}' small reflector`,
        hint: 'Its size, as a share of the large one\'s' }),
      on && two && toggle('Large one outermost', s[4] > 0.5, (x) => put(4, x ? 1 : 0, `${title}: ${name}' large reflector ${x ? 'outermost' : 'innermost'}`), { key: `rf${kind}o`,
        hint: 'Off: innermost. On a lamp taller than it is wide: on top, or at the bottom' }),
      edited && buttons(button('As by default', reset)),
    ].filter(Boolean) as Items;
  }
  function lampsGroup() {
    return group('Lamp reflectors', [
      note('What shows through each kind of lamp\'s lens when it is off, on every one of this car, at once. Selecting a lamp shows its kind\'s here too. The game takes the lamps\' places from the packer: Pack after editing them.', { inline: true }),
      ...LAMP_NAMES.map((n, k) => section(n, reflectorItems(k), { key: `rfs${k}`, open: false })),
    ], { tone: 'plain', key: 'lamps', open: false });
  }
  // how its head lamps light the street at night and the beam in the air (src/npc/headlights.ts; carEdits.ts `<id>:h`,
  // -999 as by default for its role), for every one of this car in the game, at once
  function headlightsGroup() {
    const raw = ed?.[headlightsKey(id)] as number[] | undefined, def = headlightDefault(slot);
    const at = (k: number) => (typeof raw?.[k] === 'number' && raw[k] > -900 ? raw[k] : def[HEADLIGHT_FIELDS[k]]);
    const put = (k: number, x: number) => setData(CARS, headlightsKey(id), HEADLIGHT_FIELDS.map((_, i) => (i === k ? +x.toFixed(3) : typeof raw?.[i] === 'number' ? raw[i] : -999)));
    const s = (k: number, label: string, r: [number, number, number], hint: string) =>
      slider(label, at(k), r, (x) => put(k, x), { key: `hl${k}`, history: `${title}: headlights' ${label.replace(/ \(.*\)$/, '').toLowerCase()}`, hint });
    return group('Headlights', [
      note('How its head lamps light the road at night, and the beam in the air: in the game behind this window, at night, on High and Ultra, at once (this studio has no night light).', { inline: true }),
      s(0, 'Reach (m)', [4, 120, 1], 'How far the light on the road reaches before it fades out'),
      s(1, 'Width (°)', [3, 60, 0.5], 'Half the cone\'s width across'),
      s(2, 'Height (°)', [1, 40, 0.5], 'How far below the aim the dim light reaches; above it the beam is cut off, as a low beam is'),
      s(3, 'Aim down (°)', [-10, 20, 0.1], 'How far below level the brightest line is'),
      s(4, 'Brightness', [0, 600, 1], 'How bright each pair of lamps is (a lobby\'s spill of light is 14)'),
      s(5, 'Warmth', [0, 1, 0.01], 'The light\'s colour: 0 a cool white LED, 1 a warm old halogen bulb'),
      s(6, 'Beam in the air', [0, 3, 0.01], 'How strongly the haze in front of the lamps shows the beam (1 the usual, 0 none)'),
      raw && buttons(button('As by default', () => resetKey(headlightsKey(id), `${title}: headlights as by default`))),
    ], { tone: 'plain', key: 'headlights', open: false });
  }
  // a cabin of the packer's for a model without its own (src/npc/carEdits.ts `<id>:c`; tools/npc/cabin.py build)
  function cabinGroup() {
    const c = (ed?.[cabinKey(id)] as number[] | undefined) ?? [0, 1, 1, 1, 1, 0, 0];
    const put = (k: number, x: number, label?: string) => {
      const n = [0, 1, 2, 3, 4, 5, 6].map((i) => (i === k ? +x.toFixed(3) : c[i] ?? (i < 5 ? 1 : 0)));
      if (label) setDataStep(CARS, cabinKey(id), n, label); else setData(CARS, cabinKey(id), n);
    };
    const on = !!c[0];
    return group('Cabin', [
      note(stage.current?.seatOf(slot) ? 'For a model with no inside of its own: a floor, door trims, a headliner, the dash and wheel, and seats, where its glass bounds a cabin (so the windows show a cabin, not the road). Pack makes it, and shows it here.'
        : 'Its glass bounds no cabin: make its windows glass (and pack) first.', { inline: true }),
      toggle('A cabin of the packer\'s', on, (x) => put(0, x ? 1 : 0, `${title}: ${x ? 'a cabin added' : 'no cabin of the packer\'s'}`), { key: 'cab' }),
      on && toggle('Floor and trims', !!c[1], (x) => put(1, x ? 1 : 0, `${title}: cabin trims ${x ? 'on' : 'off'}`), { key: 'cabt', hint: 'The floor, the door trims up to the windows, the headliner: what hides the road and the wheels through the glass' }),
      on && toggle('Front seats', !!c[2], (x) => put(2, x ? 1 : 0, `${title}: front seats ${x ? 'on' : 'off'}`), { key: 'cabf' }),
      on && toggle('Rear seats', !!c[3], (x) => put(3, x ? 1 : 0, `${title}: rear seats ${x ? 'on' : 'off'}`), { key: 'cabr', hint: 'A bench behind, where the cabin is long enough' }),
      on && toggle('Dash and wheel', !!c[4], (x) => put(4, x ? 1 : 0, `${title}: dash ${x ? 'on' : 'off'}`), { key: 'cabd' }),
      on && slider('Floor height (cm)', (c[5] ?? 0) * 100, [-25, 25, 0.5], (x) => put(5, x / 100), { key: 'cabdy', history: `${title}: cabin floor` }),
      on && slider('Rear seats (cm)', (c[6] ?? 0) * 100, [-50, 50, 1], (x) => put(6, x / 100), { key: 'cabdx', history: `${title}: rear seats`, hint: 'Forward or back from where the packer puts them' }),
    ], { tone: 'plain', key: 'cabin', open: false });
  }
  // the parts explorer: each door, window, lid and bumper half the car has (src/npc/layout.ts PANEL_AT's order: doors,
  // windows, lids, bumpers; each front left, front right, rear left, rear right), opened as the game opens them, and the
  // parts shown alone
  function partsGroup() {
    const has = stage.current?.panelsOf(slot) ?? null, o = explore.open;
    const put = (ks: number[], x: number) => setExplore((e) => ({ ...e, open: e.open.map((y, i) => (ks.includes(i) ? x : y)) }));
    const pct = (ks: number[], label: string, hint?: string) =>
      slider(label, Math.round(Math.min(1, o[ks[0]]) * 100), [0, 100, 1], (x) => put(ks, x / 100), { key: `px${ks.join('_')}`, hint });
    const side = ['left', 'right'];
    const door = (k: number) => (k < 2 ? `Front ${side[k]} door` : has?.[k]?.kind === 1 ? 'Sliding door' : `Rear ${side[k - 2]} door`);
    const twin = !!has?.[6] && !!has?.[7] && Math.abs(has[6].pivotZ - has[7].pivotZ) > 0.01;
    const shown = (c: string) => explore.only.includes(c);
    const only = (c: string) => setExplore((e) => ({ ...e, only: e.only.includes(c) ? e.only.filter((x) => x !== c) : [...e.only, c] }));
    const anyOpen = o.some((x) => x > 0);
    return group('Parts', [
      note(has ? 'Its doors, windows, bonnet, boot and bumpers as the game moves them, and any of its parts alone. The picture\'s only: the car is shut and whole again with another car. View shows it as packed; changes not packed yet show in Edit.'
        : 'This model has no panels cut (tools/npc/panels.json): its parts can still be shown alone.', { inline: true }),
      ...(has ? [
        // (every door, window and lid open; the bumpers left on)
        buttons(button('Open all', () => setExplore((e) => ({ ...e, open: e.open.map((_, i) => (i < 4 ? +!!has[i] : i < 8 ? +!!has[i - 4]?.window : i < 12 ? +!!has[i - 4] : 0)) }))),
          button('Shut all', () => setExplore((e) => ({ ...e, open: NO_EXPLORE.open })))),
        ...[0, 1, 2, 3].filter((k) => has[k]).map((k) => pct([k], `${door(k)} (%)`)),
        ...[0, 1, 2, 3].filter((k) => has[k]?.window).map((k) => pct([4 + k], `${door(k)}'s window (%)`, 'Wound down: 100')),
        (has[4] || has[5]) && pct([8, 9], 'Bonnet (%)'),
        ...(twin ? [6, 7].map((k) => pct([k + 4], `Rear ${side[k - 6]} door (%)`)) : has[6] || has[7] ? [pct([10, 11], has[6]?.kind === 0 && Math.abs(has[6].pivotZ) > 0.01 ? 'Back door (%)' : 'Boot (%)')] : []),
        ...[[8, 'Front'], [10, 'Rear']].flatMap(([k, end]) => (has[k as number] || has[(k as number) + 1] ? [
          pct([(k as number) + 4], `${end} bumper, left half (%)`, 'Dropped at its outer end, as one hit hard hangs'),
          pct([(k as number) + 5], `${end} bumper, right half (%)`),
          toggle(`${end} bumper off`, o[(k as number) + 4] >= 2, (x) => put([(k as number) + 4, (k as number) + 5], x ? 2 : 0), { key: `poff${k}` }),
        ] : [])),
      ] : []),
      section('Show only', [
        minis('ponly', [{ label: 'Everything', on: !explore.only.length, onClick: () => setExplore((e) => ({ ...e, only: [] })) },
          ...PART_CLASSES.map((c) => ({ label: c.label, on: shown(c.id), title: `Show ${c.label.toLowerCase()} (with any others chosen)`, onClick: () => only(c.id) }))]),
      ], { key: 'ponlys' }),
      anyOpen && note('Opened as in the game: the doors\' and lids\' insides in the body\'s colour.', { inline: true }),
    ].filter(Boolean) as Items, { tone: 'plain', key: 'parts' });
  }
  // the studio's light (the picture's alone): a toolbox at the picture's top left (Kobina, 12 Nov
  // 2026: "move the studio light settings in the edit panel into a toolbox at the top right corner of the canvas area
  // and make the max brightness 3x the current value": 2.5 then, 7.5 now; then "should be at the top left, my bad")
  const studioBox = (
    <div className="veh-glass fmod-look veh-light" role="toolbar" aria-label="Studio light">
      <Icon name="light" size={15} />
      <label title="What the car reflects and is lit by: the softboxes run clean highlights over the panels">
        <select value={look.env} onChange={(e) => setLook({ ...look, env: e.target.value as CarLook['env'] })} aria-label="Light">
          <option value="studio">Studio</option><option value="room">Lit room</option><option value="sky">Sky</option>
        </select>
      </label>
      <label title={`Brightness: ${look.envBright.toFixed(2)}`}><span>Bright</span>
        <input type="range" min={0.2} max={7.5} step={0.01} value={look.envBright} onChange={(e) => setLook({ ...look, envBright: Number(e.target.value) })} /></label>
      <label title={`The lights turned round the car: ${Math.round((look.envTurn * 180) / Math.PI)}°`}><span>Turn</span>
        <input type="range" min={-180} max={180} step={1} value={Math.round((look.envTurn * 180) / Math.PI)} onChange={(e) => setLook({ ...look, envTurn: (Number(e.target.value) * Math.PI) / 180 })} /></label>
    </div>
  );
  const items: Items = v && list ? [...(edit ? [...editItems()] : infoItems(v, list, ed, credit, lv, v.built ? [] : [group('In the game', gameItems(), { tone: 'plain', key: 'game' }), ...(lv === 0 ? [partsGroup()] : [])]))] : [];
  const taxiOk = v ? v.role === 'sedan' || v.role === 'hatch' || taxiOf(v, ed) > 0 : false;
  const brushing = edit && (t.tool === 'paint' || t.tool === 'erase');
  const drawTool = SHAPE_TOOLS.find((x) => x.id === t.tool);
  const stageCursor = edit ? (brushing ? 'crosshair' : t.tool === 'vsel' ? NODE_CURSOR : t.tool === 'line' ? pointerCursor('car.line') : t.tool === 'grip' ? filledPointerCursor('car.grip', GRIP_PATH) : drawTool ? pointerCursor(drawTool.icon) : toolCursor(t.tool)) : toolCursor('orbit');
  // (the shape as it would be made with the pointer where it is, the push as far as it would go, and the measurement)
  const liveHover = hover && hover.of === stage.current?.topo() ? hover : null;
  const shapeNow = edit && draft ? outlineOf(draft, pointer, liveHover) : null;
  const pushNow = edit && push ? pushBy(push, pointer) : 0;
  const measure = typed || (shapeNow ? shapeNow.label : push ? `${pushNow < 0 ? '−' : ''}${mmOf(Math.abs(pushNow))}` : '');
  const toolButton = (x: { id: string; label: string }, icon = x.id) => (
    <button key={x.id} type="button" className={`tool ${t.tool === x.id ? 'tool-active' : ''}`} title={x.label} aria-pressed={t.tool === x.id} onClick={() => setTk({ tool: x.id as Tool })}>
      <Icon name={icon} />
    </button>
  );

  // ---- the right column's two panels in Edit: the share of its height the upper one has, dragged (written to the
  // column's style as it moves, kept when it stops)
  const col = useRef<HTMLDivElement>(null);
  const [share, setShare] = useState<number>(() => { try { const x = Number(localStorage.getItem('accra.veh.split')); return x > 0.15 && x < 0.85 ? x : 0.55; } catch { return 0.55; } });
  const keep = (k: string, x: number) => { try { localStorage.setItem(k, String(x)); } catch { /* (private window) */ } };
  const splitAt = useRef<number | null>(null);
  const splitDown = (e: ReactPointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); splitAt.current = share; };
  const splitMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const c = col.current;
    if (splitAt.current === null || !c) return;
    const r = c.getBoundingClientRect();
    splitAt.current = Math.min(0.85, Math.max(0.15, (e.clientY - r.top) / r.height));
    c.style.setProperty('--veh-split', `${splitAt.current * 100}%`);
  };
  const splitUp = () => { const x = splitAt.current; splitAt.current = null; if (x !== null) { setShare(x); keep('accra.veh.split', x); } };

  // ---- the window: the picture fills it (EDGE round it, 50 at the top for the header); the lists, the bars and the tabs
  // float over it on frosted glass, the car framed in the room between the panels (VehicleStage.inset)
  const freeL = EDGE + (t.lib ? GAP + LIB_W + GAP : GAP), freeR = EDGE + (t.ctl ? GAP + CTL_W + GAP : GAP);
  const frame = {
    '--veh-lib': `${LIB_W}px`, '--veh-ctl': `${CTL_W}px`, '--veh-fl': `${freeL}px`, '--veh-fr': `${freeR}px`,
    '--veh-tr': `${t.ctl ? freeR : EDGE + GAP + RAIL + 8}px`,
    '--veh-tl': `${t.lib ? freeL : EDGE + GAP + RAIL + 8}px`,
  } as CSSProperties;
  const options = t.tool === 'select' ? (
    <div className="fmod-tools veh-picks" role="radiogroup" aria-label="What a click selects">
      {PICKS.map((p, k) => (
        <button key={p} type="button" role="radio" aria-checked={t.pick === p} aria-label={p} className={t.pick === p ? 'on' : ''} onClick={() => setTk({ pick: p })}
          title={`${p[0].toUpperCase() + p.slice(1)} (${k + 1}): ${p === 'triangle' ? 'a click selects the triangle under it' : p === 'piece' ? 'a click selects what is joined to it' : 'a click selects every triangle of its part'}. V again cycles them.`}>
          <PickIcon kind={p} /></button>
      ))}
    </div>
  ) : t.tool === 'vsel' ? (
    <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="What a click selects">
      {([['both', 'Both', 'A click takes the vertex or the edge nearest it; a box, the vertices in it'], ['verts', 'Vertices', 'Vertices only'], ['edges', 'Edges', 'Edges only (a box: those wholly in it)']] as const).map(([k, name, tip]) => (
        <button key={k} type="button" role="radio" aria-checked={t.path === k} className={t.path === k ? 'on' : ''} title={tip} onClick={() => setTk({ path: k })}>{name}</button>
      ))}
    </div>
  ) : drawTool ? (
    <>
      {(t.tool === 'circle' || t.tool === 'poly') && (
        <label title={t.tool === 'circle' ? 'How many sides the circle has (as SketchUp\'s, a circle is a polygon of many); type 32s while drawing' : 'How many sides the polygon has; type 8s while drawing'}><span>Sides</span>
          <input className="veh-num" type="number" min={3} max={t.tool === 'circle' ? 96 : 32} step={1} value={t.tool === 'circle' ? t.segs : t.sides}
            onChange={(e) => { const n = Math.round(Number(e.target.value)); if (n >= 3) setTk(t.tool === 'circle' ? { segs: Math.min(96, n) } : { sides: Math.min(32, n) }); }} /></label>
      )}
      <span className="veh-hint">{t.tool === 'rect' ? `${ADD_KEY}: a square` : t.tool === 'poly' ? `${ADD_KEY}: upright` : t.tool === 'push' ? `${ADD_KEY}: leave a face where it was` : 'Click its middle, then its edge'}</span>
      <span className={`veh-measure ${typed ? 'typed' : ''}`} title="The measurement: type one (mm) and press Enter">{measure || (t.tool === 'push' ? 'Distance' : t.tool === 'rect' ? 'Sides' : 'Radius')}</span>
    </>
  ) : brushing ? (
    <>
      {t.tool === 'paint' && (
        <label className="veh-paint" title={t.part >= 100 ? 'A panel: what opens, drops or comes off with it (the side is each triangle\'s own)' : PARTS.find((p) => p.id === t.part)?.hint}>
          <span className="veh-sw" style={{ background: t.part >= 100 ? PANEL_KINDS.find((k) => k.id === t.part - 100)?.colour ?? '#9ea3ab' : PARTS.find((p) => p.id === t.part)?.colour }} />
          <select value={t.part} onChange={(e) => { const x = Number(e.target.value); setTk({ part: x, view: x >= 100 ? 'panels' : 'parts' }); }} aria-label="The part or panel the brush paints">
            <optgroup label="Parts">{PARTS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
            <optgroup label="Panels">{PANEL_KINDS.map((k) => <option key={k.id} value={100 + k.id}>{k.label}</option>)}<option value={100}>Body (no panel)</option></optgroup>
          </select>
        </label>
      )}
      <label title="The brush's size, in pixels of the picture"><span>Size</span>
        <input type="range" min={3} max={80} step={1} value={t.brush} onChange={(e) => setTk({ brush: Number(e.target.value) })} /></label>
    </>
  ) : t.tool === 'outline' ? (
    <label title="The panel whose outline is drawn (the others fainter); its hinge, sides, width and seal in the panel on the right"><span>Panel</span>
      <select value={oPanel} onChange={(e) => { setOPanel(e.target.value); setOPoint(-1); }} aria-label="The panel whose outline is drawn">
        {PANEL_KINDS.map((k) => <option key={k.name} value={k.name}>{k.label}{outlines?.[k.name] ? '' : ' (none)'}</option>)}
      </select></label>
  ) : null;

  return (
    <div className="fmod veh-win clay" style={frame} role="dialog" aria-modal="true" aria-label="Vehicles">
      <header className="veh-head">
        <button type="button" className="veh-round veh-help-btn" title="Help (?)" aria-label="Help" onClick={() => setHelp(true)}><Icon name="car.help" size={18} /></button>
        <h2><Icon name="streetlife" size={17} /> Vehicles {title && <span className="fmod-name">{title}</span>}</h2>
        <button type="button" className="veh-round veh-close" title="Close (Esc)" aria-label="Close" onClick={tryClose}><Icon name="x" size={18} /></button>
      </header>
      <div className={`fmod-stage veh-stage ${edit ? 'veh-editing' : ''}`} ref={box} style={{ cursor: stageCursor }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onPointerLeave={() => { setCursor(null); setHover(null); setPointer(null); }} onWheel={wheel} onContextMenu={(e) => e.preventDefault()}>
        <canvas ref={canvas} />
        {(!ready || busy || err) && <div className="fmod-wait">{err ? `It could not be shown: ${err}` : busy || 'Loading the vehicles…'}</div>}
        {brushing && cursor && <div className="veh-brush" style={{ left: cursor.x - t.brush, top: cursor.y - t.brush, width: t.brush * 2, height: t.brush * 2 }} />}
        {marquee && <div className="veh-marquee" style={{ left: Math.min(marquee[0], marquee[2]), top: Math.min(marquee[1], marquee[3]), width: Math.abs(marquee[2] - marquee[0]), height: Math.abs(marquee[3] - marquee[1]) }} />}
        {edit && (t.tool === 'line' || t.tool === 'vsel' || (SHAPES.has(t.tool) && !draft)) && <SnapMarks st={stage.current} tool={t.tool === 'vsel' ? 'vsel' : 'line'} hover={hover} chain={t.tool === 'line' ? chain : null} pointer={pointer} />}
        {edit && drawTool && <DrawMarks st={stage.current} outline={shapeNow?.pts ?? null} first={draft?.a ?? null} face={push ?? pushFace} off={push ? push.n.clone().multiplyScalar(pushNow) : null} label={draft || push ? measure : ''} pointer={pointer} />}
      </div>

      {t.lib ? (
        <aside className="veh-float veh-lib" aria-label="The vehicles">
          <div className="veh-float-head"><span>Vehicles{list ? ` · ${list.length}` : ''}</span>
            <span className="veh-float-acts">
              <button type="button" className="veh-ghost" title={packBlocked() || 'Add a vehicle: a model file (glTF, FBX, OBJ, COLLADA, Blender, or a zip of one), converted and packed'} aria-label="Add a vehicle"
                disabled={!!packBlocked()} onClick={() => setAdding(true)}><Icon name="car.add" size={15} /></button>
              <button type="button" className="veh-ghost" title="Hide the list" aria-label="Hide the list" onClick={() => setTk({ lib: false })}><Icon name="panelLeftClose" size={15} /></button>
            </span></div>
          <div className="veh-float-body"><VehicleGroups selected={slot} onPick={openVehicles} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-l" title="Show the vehicles" aria-label="Show the vehicles" onClick={() => setTk({ lib: true })}><Icon name="panelLeftOpen" size={16} /></button>
      )}
      {t.ctl && edit ? (
        // (Edit: two panels, one over the other, the line between them dragged to share the height: what the selection
        // is and can be, and its look)
        <div className="veh-col" ref={col} style={{ '--veh-split': `${share * 100}%` } as CSSProperties}>
          <aside className="veh-float veh-col-top" aria-label="Edit">
            <div className="veh-float-head"><span>Edit</span>
              <button type="button" className="veh-ghost" title="Hide the panels" aria-label="Hide the panels" onClick={() => setTk({ ctl: false })}><Icon name="panelRightClose" size={15} /></button></div>
            <div className="veh-float-body"><Panel body items={items} /></div>
          </aside>
          <div className="veh-col-bar" role="separator" aria-orientation="horizontal" aria-label="Share the height between the panels" title="Drag to share the height between the panels"
            onPointerDown={splitDown} onPointerMove={splitMove} onPointerUp={splitUp} onPointerCancel={splitUp} onDoubleClick={() => { setShare(0.55); keep('accra.veh.split', 0.55); }} />
          <aside className="veh-float veh-col-look" aria-label="Look" onPointerEnter={() => stage.current?.markClear(true)} onPointerLeave={() => stage.current?.markClear(false)}>
            <div className="veh-float-head"><span>Look{sel.length ? ` · ${plural(sel.length)}` : ''}</span></div>
            <LookPanel spec={lookNow} history={`${title}: surface`} own={ownLooks.length ? { label: 'The model\'s', items: ownLooks } : null} hint="Select a surface (click the car) to give it a colour, a material and a texture."
              begin={(label) => useEditor.getState().pushHistory(label)} onChange={onLook}
              body={isGlass(lookNow) || !sel.length ? null : {
                on: selPart === 1 || selPart === 24 || (selPart === 25 && !!livery), colour: livery ?? look.paint, label: 'Body colour',
                title: 'Each car\'s own paint in the traffic (the picture shows the paint chosen at the bottom); its finish stays this surface\'s',
                pick: () => applyLook(selMat > 0 ? lookNow : null, `${title}: ${plural(sel.length)} in the body colour`, 1),
              }}
              onReset={selMat !== 0 ? () => applyLook(null, `${title}: ${plural(sel.length)} as the model has them`) : null} resetLabel="As the model has it: no look of its own" />
          </aside>
        </div>
      ) : t.ctl ? (
        <aside className="veh-float veh-ctl" aria-label="Details">
          <div className="veh-float-head"><span>Details</span>
            <button type="button" className="veh-ghost" title="Hide the panel" aria-label="Hide the panel" onClick={() => setTk({ ctl: false })}><Icon name="panelRightClose" size={15} /></button></div>
          <div className="veh-float-body"><Panel body items={items} /></div>
        </aside>
      ) : (
        <button type="button" className="veh-glass veh-rail veh-rail-r" title="Show the panel" aria-label="Show the panel" onClick={() => setTk({ ctl: true })}><Icon name="panelRightOpen" size={16} /></button>
      )}

      {/* (View and Edit, then what keeps the changes (Kobina, 24 Oct 2026: "a new tool group ... next to the View|Edit
          button group before the right side panel"): undo and redo as the main editor's, Save alone (quick), and Save
          and pack (what the game reads, about 12 s)) */}
      <div className="veh-top">
      <div className="veh-topbar">
        <div className="veh-glass veh-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!edit} className={!edit ? 'on' : ''} onClick={() => setTk({ mode: 'view' })}>View</button>
          <button type="button" role="tab" aria-selected={edit} className={edit ? 'on' : ''} disabled={!editable}
            title={editable ? 'Its parts, triangles, wheels, plates, driver, and how common it is' : 'The eight built here are made by tools/npc/cars.py: their parts are set there'}
            onClick={() => setTk({ mode: 'edit' })}>Edit</button>
        </div>
        <div className="veh-glass veh-keep" role="toolbar" aria-label="Changes">
          <UndoRedo />
          <span className="veh-keep-sep" />
          <button type="button" className={`tool wide ${dirty ? 'tool-active' : ''}`} disabled={!dirty} onClick={() => void saveAll()}
            title={dirty ? `Save the changes into the world data (${mod('S')}); the game has those the packer reads once packed` : 'Saved: nothing new to save'}><Icon name="save" /> {dirty ? 'Save' : 'Saved'}</button>
          <button type="button" className={`tool wide ${unpacked && !packing ? 'tool-active' : ''}`} disabled={packing || !!packBlocked()} onClick={() => void packCars()}
            title={packBlocked() || (unpacked ? 'Save, then pack the vehicles: the game then has the parts, triangles, looks, wheels and plates (about 12 s; reload the game after)' : 'Save, then pack the vehicles again (the game has every change already)')}>
            <Icon name="car.pack" /> {packing ? 'Packing…' : 'Save & pack'}</button>
        </div>
      </div>
      {ready && v && studioBox}
      {drawn && !busy && !edit && <div className="veh-drawn">{drawn.tris.toLocaleString()} triangles · {drawn.calls} draw{drawn.calls === 1 ? '' : 's'}</div>}
      </div>
      {(packing || packOk !== null) && <div className="veh-pack-pop"><PackStatus /></div>}

      {edit && ready && v && <ViewGizmo driver={gizmo} />}
      <div className="veh-bars">
        <div className="veh-bar-side veh-bar-l">{edit && options && <div className="veh-glass veh-options">{options}</div>}</div>
        {edit ? (
          <div className="veh-glass veh-toolbar" role="toolbar" aria-label="Tools">
            <div className="veh-tool-group">{TRANSFORM_TOOLS.map((x) => toolButton(x))}</div>
            <div className="veh-tool-group">{PATH_TOOLS.map((x) => toolButton(x, x.icon))}</div>
            <div className="veh-tool-group">
              <ToolGroup tools={SHAPE_TOOLS.filter((x) => SHAPES.has(x.id))} face={SHAPES.has(t.tool) ? t.tool : t.shape} on={SHAPES.has(t.tool)} title="Shapes"
                onPick={(x) => setTk({ tool: x, shape: x })} onOpen={(o) => { flyout.current = o; }} />
              {SHAPE_TOOLS.filter((x) => !SHAPES.has(x.id)).map((x) => toolButton(x, x.icon))}
            </div>
            <div className="veh-tool-group">{BRUSH_TOOLS.map((x) => toolButton(x, x.icon))}</div>
            <div className="veh-tool-group">{CAMERA_TOOLS.map((x) => toolButton(x))}</div>
          </div>
        ) : (
          <div className="veh-glass fmod-look">
            <div className="fmod-tools" role="radiogroup" aria-label="Level of detail">
              {LEVELS.map((name, k) => {
                const has = !!v?.levels[k] || k === 2;
                return (
                  <button key={k} type="button" role="radio" aria-checked={lv === k} className={lv === k ? 'on' : ''} disabled={!has}
                    title={`${name}: ${LEVEL_WHERE[k]}`} onClick={() => setLevel(k)}>{name.replace(/ \(.*\)/, '')}</button>
                );
              })}
            </div>
            <span className="veh-sep" />
            <label title="The paint: the picture's only (in the game each vehicle has its own)">
              <input type="color" value={look.paint} aria-label="Paint" onChange={(e) => setLook({ ...look, paint: e.target.value })} /></label>
            <label title="The paint's finish as the game picks it from the paint: metallic (about half the private cars), solid, or older (a duller coat). Trotros, lorries, buses and taxis are never metallic.">
              <select value={look.finish} onChange={(e) => setLook({ ...look, finish: e.target.value as CarLook['finish'] })} aria-label="Finish">
                <option value="metallic">Metallic</option><option value="solid">Solid</option><option value="older">Older</option>
              </select>
            </label>
            <span className="veh-sep" />
            <label title={taxiOk ? 'A taxi: its four wings yellow, its plates yellow' : 'Never a taxi (its Edit tab sets it)'}>
              <input type="checkbox" checked={look.taxi && taxiOk} disabled={!taxiOk} onChange={(e) => setLook({ ...look, taxi: e.target.checked })} /><span>Taxi</span></label>
            <label title="The brake lamps lit"><input type="checkbox" checked={look.brake} onChange={(e) => setLook({ ...look, brake: e.target.checked })} /><span>Brakes</span></label>
            <label title="The driver at the wheel, as posed (the Edit tab poses them)"><input type="checkbox" checked={!!t.driver} disabled={lv !== 0} onChange={(e) => setTk({ driver: e.target.checked ? 'm' : null })} /><span>Driver</span></label>
            <label title="Night: the lamps lit, the studio dark"><input type="checkbox" checked={look.night} onChange={(e) => setLook({ ...look, night: e.target.checked })} /><span>Night</span></label>
            <label title="High and Ultra's finish: the paint's clear coat and flakes, reflections, chrome, mirrors, see-through windows with the cabin behind (off: as Medium draws it)">
              <input type="checkbox" checked={look.gloss} onChange={(e) => setLook({ ...look, gloss: e.target.checked })} /><span>High finish</span></label>
            <label title={lv === 0 ? 'The windows as High and Ultra draw them near: see-through, the cabin behind (off: closed dark glass, as further out)' : 'The windows are see-through at the near level only'}>
              <input type="checkbox" checked={look.glass} disabled={lv !== 0 || !look.gloss} onChange={(e) => setLook({ ...look, glass: e.target.checked })} /><span>Glass</span></label>
            <span className="veh-sep" />
            <label title={v?.wheels ? 'The front wheels\' steering' : 'Its wheels were not found: they do not steer'}><span>Steer</span>
              <input type="range" min={-0.6} max={0.6} step={0.01} value={look.steer} disabled={!v?.wheels || lv === 2} onChange={(e) => setLook({ ...look, steer: Number(e.target.value) })} /></label>
          </div>
        )}
        <div className="veh-bar-side veh-bar-r">
          {edit && (
            <div className="veh-glass veh-view" role="toolbar" aria-label="View">
              <button type="button" className={`tool ${t.view === 'finish' ? 'tool-active' : ''}`} title="The car as the game draws it" onClick={() => setTk({ view: 'finish' })}><Icon name="car.finish" /></button>
              <button type="button" className={`tool ${t.view === 'parts' ? 'tool-active' : ''}`} title="The parts in false colours (the swatches), the wheels tinted" onClick={() => setTk({ view: 'parts' })}><Icon name="car.parts" /></button>
              {v && !v.built && <button type="button" className={`tool ${t.view === 'panels' ? 'tool-active' : ''}`} aria-pressed={t.view === 'panels'}
                title="Panels: the doors, the bonnet, the boot and the bumpers (what opens or comes off) each in its colour, the body grey; select triangles and put them in a panel, or draw its outline (again: the parts)"
                onClick={() => setTk({ view: t.view === 'panels' ? 'parts' : 'panels' })}><Icon name="car.panels" /></button>}
              {v && !v.built && (
                <button type="button" className={`tool ${prev.on && previewMade ? 'tool-active' : ''} ${prev.busy ? 'veh-busy' : ''}`} aria-pressed={prev.on && !!previewMade} disabled={prev.busy || !!packBlocked()}
                  title={packBlocked() || (prev.busy ? 'Packing this car alone…'
                    : prev.error ? `The preview failed: ${prev.error.split('\n').slice(-1)[0]} (click to try again)`
                      : previewMade && previewStale ? 'Pack preview: out of date, the edits changed since (click to pack it again)'
                        : previewMade && prev.on ? 'Pack preview: shown, click for the editor\'s copy'
                          : 'Pack preview: this car packed alone as the game will have it, from the edits as they are, saved or not (its doors\' trim, the seals between skin and lining, the cut), drawn in place of the editor\'s copy. Nothing in the game changes')}
                  onClick={previewClick}><Icon name="car.pack" /><span className="veh-tool-label">{prev.busy ? 'Packing…' : 'Pack preview'}</span>
                  {previewMade && previewStale && !prev.busy && <span className="veh-dot" />}</button>
              )}
              <button type="button" className={`tool ${t.wire ? 'tool-active' : ''}`} title="The mesh: its triangles' edges over it" onClick={() => setTk({ wire: !t.wire })}><Icon name="car.mesh" /></button>
              <button type="button" className={`tool ${t.through ? 'tool-active' : ''}`} aria-pressed={t.through} title="See through (X): the edges and vertices behind the faces facing you shown too; off, only those of the faces you see" onClick={() => setTk({ through: !t.through })}><Icon name="car.through" /></button>
              {drawn && <span className="veh-count">{drawn.tris.toLocaleString()} tris</span>}
            </div>
          )}
        </div>
      </div>

      {help && <VehiclesHelp onClose={() => setHelp(false)} />}
      {asking && <ClosePrompt unsaved={dirty > 0} unpacked={unpacked} onCancel={() => setAsking(false)} onClose={() => { setAsking(false); close(); }} />}
      {adding && <AddVehicle list={list ?? []} onCancel={() => setAdding(false)} onAdded={() => setAdding(false)} />}
      {removing && v && !v.built && <RemovePrompt title={title} id={v.name} onCancel={() => setRemoving(false)} onDone={() => setRemoving(false)} />}
    </div>
  );
}

/** the keys of a question over the window: Esc says no (and nothing else reaches the window) */
function useAskKeys(cancel: () => void): void {
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      cancel();
    };
    addEventListener('keydown', k, true);
    return () => removeEventListener('keydown', k, true);
  }, []);
}

// ---- before the window closes with changes the game does not have: save them, and pack them where the packer reads them
function ClosePrompt({ unsaved, unpacked, onCancel, onClose }: { unsaved: boolean; unpacked: boolean; onCancel: () => void; onClose: () => void }) {
  useAskKeys(onCancel);
  const blocked = packBlocked();
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label="Changes not kept">
        <h3>{unsaved ? 'Save the changes?' : 'Pack the changes?'}</h3>
        <p>{unsaved ? 'Some changes are not saved yet.' : 'The changes are saved, but the game does not have them until the vehicles are packed.'}
          {unpacked && !blocked ? ' Save and pack makes them the game\'s: about 12 s, in the background (reload the game after).' : ''}</p>
        <div className="veh-ask-btns">
          {unpacked && !blocked && <button type="button" className="veh-ask-main" autoFocus onClick={() => { void packCars(); onClose(); }}>Save and pack</button>}
          {unsaved && <button type="button" className={unpacked && !blocked ? '' : 'veh-ask-main'} autoFocus={!unpacked || !!blocked} onClick={() => { void saveAll().then(onClose); }}>{unpacked ? 'Save only' : 'Save'}</button>}
          <button type="button" onClick={onClose}>{unsaved ? 'Close without saving' : 'Close without packing'}</button>
          <button type="button" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ---- taking a car out of the vehicles (its files kept, to restore), then a pack
function RemovePrompt({ title, id, onCancel, onDone }: { title: string; id: string; onCancel: () => void; onDone: () => void }) {
  useAskKeys(onCancel);
  const busy = useCatalogue((s) => s.busy);
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label={`Remove ${title}`}>
        <h3>Remove the {title}?</h3>
        <p>It leaves the vehicles and the game. Its files move to models/removed-cars, and Removed (at the bottom of the list) restores it. The vehicles are then packed (about 12 s).</p>
        <div className="veh-ask-btns">
          <button type="button" className="veh-ask-main veh-danger" disabled={!!busy} onClick={() => { void removeCar(id).then(onDone); }}>{busy === id ? 'Removing…' : 'Remove'}</button>
          <button type="button" disabled={!!busy} onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ---- a new car: a model file converted as the catalogue's are (tools/models/convert.mjs, in Blender), published and packed
const LICENCES = ['CC-BY-4.0', 'CC-BY-SA-4.0', 'CC0-1.0', 'Sketchfab Standard', '3D Warehouse General Model License'];
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
function AddVehicle({ list, onCancel, onAdded }: { list: readonly VehicleInfo[]; onCancel: () => void; onAdded: (id: string) => void }) {
  const busy = useCatalogue((s) => s.busy), add = useCatalogue((s) => s.add), pk = usePack();
  useAskKeys(() => { if (!busy) onCancel(); });
  const [file, setFile] = useState<File | null>(null);
  const [c, setC] = useState<NewCar>({ title: '', make: '', role: 'sedan', weight: 1, author: '', licence: 'CC-BY-4.0', source: '', length: '', turn: '' });
  const [over, setOver] = useState(false);
  const put = (p: Partial<NewCar>) => setC({ ...c, ...p });
  const take = (f: File | undefined) => {
    if (!f) return;
    setFile(f);
    if (!c.title) {
      const t = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (x) => x.toUpperCase());
      setC({ ...c, title: t, make: c.make || t.split(' ')[0] });
    }
  };
  const same = c.title ? list.find((x) => x.name === slugOf(c.title)) : undefined;
  const ok = !!file && !!c.title.trim() && !busy;
  const lines = busy === 'add' ? [...(add?.tail ?? []), ...(pk.running ? pk.tail : [])].slice(-6) : add && add.ok === false ? [add.error] : [];
  const field = (label: string, el: ReactNode, hint?: string) => <label className="veh-field" title={hint}><span>{label}</span>{el}</label>;
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <div className="veh-ask veh-add" role="dialog" aria-modal="true" aria-label="Add a vehicle">
        <h3><Icon name="car.add" size={17} /> Add a vehicle</h3>
        <div className={`veh-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); }}>
          <span>{file ? `${file.name} · ${(file.size / 1048576).toFixed(1)} MB` : 'Drop a model here, or choose one'}</span>
          <label className="car-btn">Choose…<input type="file" hidden accept=".glb,.gltf,.fbx,.obj,.dae,.blend,.zip,.rar,.kmz" onChange={(e) => take(e.target.files?.[0])} /></label>
        </div>
        <div className="veh-fields">
          {field('Name', <input value={c.title} onChange={(e) => put({ title: e.target.value })} placeholder="Toyota Camry (2018)" />, 'What the vehicles list calls it')}
          {field('Make', <input value={c.make} onChange={(e) => put({ make: e.target.value })} placeholder="Toyota" />)}
          {field('Role', <select value={c.role} onChange={(e) => put({ role: e.target.value })}>{Object.keys(ROLE_TITLES).map((r) => <option key={r} value={r}>{ROLE_ONE[r][0].toUpperCase() + ROLE_ONE[r].slice(1)}</option>)}</select>,
            'What it is in the traffic: it takes the place of the built model of its role up close, and that model is its far level')}
          {field('How common', <input type="number" min={0} max={5} step={0.1} value={c.weight} onChange={(e) => put({ weight: Number(e.target.value) })} />, 'Against the other cars of its role (the Corolla is 3, the G-Class 0.3)')}
          {field('Author', <input value={c.author} onChange={(e) => put({ author: e.target.value })} placeholder="From the file where it says (Sketchfab's do)" />)}
          {field('Licence', <><input list="veh-licences" value={c.licence} onChange={(e) => put({ licence: e.target.value })} /><datalist id="veh-licences">{LICENCES.map((x) => <option key={x} value={x} />)}</datalist></>,
            'CC BY (not NC) can ship; others are marked in the list')}
          {field('Source', <input value={c.source} onChange={(e) => put({ source: e.target.value })} placeholder="https://sketchfab.com/3d-models/…" />)}
          {field('Length (m)', <input type="number" min={0} step={0.01} value={c.length} onChange={(e) => put({ length: e.target.value })} placeholder="as the file has it" />,
            'Its real length, where the file is at another scale (common lengths are known by name)')}
          {field('Turn', <select value={c.turn} onChange={(e) => put({ turn: e.target.value })}><option value="">As it comes</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select>,
            'Where the model faces another way than forward')}
        </div>
        {same && <p className="veh-warn">A vehicle called this is already in the list ({same.title}): adding replaces it.</p>}
        {lines.length > 0 && <pre className="veh-add-tail">{lines.join('\n')}</pre>}
        <div className="veh-ask-btns">
          <button type="button" className="veh-ask-main" disabled={!ok} onClick={() => { if (file) { openAfter = slugOf(c.title); void addCar(file, c).then((id) => { if (id) onAdded(id); }); } }}>
            {busy === 'add' ? (pk.running ? 'Packing…' : 'Converting…') : 'Add and pack'}</button>
          <button type="button" disabled={!!busy} onClick={onCancel}>Cancel</button>
        </div>
        <p className="veh-add-foot">Converted in Blender as the other cars were: its own triangles near, 4,000 and 1,500 further out; then packed. A minute or two.</p>
      </div>
    </div>
  );
}

// ---- the line tool's and the vertex selection's marks over the picture: what the pointer would take, SketchUp's way
// (Endpoint a green dot, Midpoint a cyan one, On Edge a red square, with its name), and the line from the last point
function SnapMarks({ st, tool, hover: found, chain, pointer }: { st: VehicleStage | null; tool: Tool; hover: Snap | null; chain: Snap | null; pointer: { x: number; y: number } | null }) {
  const T = st?.topo();
  if (!st || !T) return null;
  // (what was under the pointer before an edit is of the model as it was: its edge numbers are not this one's)
  const hover = found?.of === T ? found : null;
  const at = hover ? st.screenOf(hover.pos) : null, from = chain ? st.screenOf(chain.pos) : null;
  const to = at ?? pointer;
  const kind = hover ? (hover.kind === 'vertex' ? 'end' : hover.mid ? 'mid' : 'edge') : null;
  const name = kind === 'end' ? 'Endpoint' : kind === 'mid' ? 'Midpoint' : kind === 'edge' ? 'On Edge' : '';
  const edge = hover?.kind === 'edge' && tool === 'vsel' ? [st.screenOf(vpos(T, T.edges[hover.e].a)), st.screenOf(vpos(T, T.edges[hover.e].b))] : null;
  return (
    <svg className="veh-snap" aria-hidden="true">
      {from && to && <line className={`veh-band ${at ? '' : 'free'}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />}
      {from && <circle className="veh-snap-from" cx={from.x} cy={from.y} r={4} />}
      {edge && <line className="veh-snap-edge" x1={edge[0].x} y1={edge[0].y} x2={edge[1].x} y2={edge[1].y} />}
      {at && tool === 'vsel' && hover?.kind === 'vertex' && <circle className="veh-snap-vert" cx={at.x} cy={at.y} r={6} />}
      {at && tool === 'line' && kind === 'edge' && <rect className="veh-snap-on" x={at.x - 4.5} y={at.y - 4.5} width={9} height={9} />}
      {at && tool === 'line' && kind !== 'edge' && <circle className={kind === 'mid' ? 'veh-snap-mid' : 'veh-snap-end'} cx={at.x} cy={at.y} r={5.5} />}
      {at && tool === 'line' && <text className="veh-snap-tip" x={at.x + 12} y={at.y + 22}>{name}</text>}
    </svg>
  );
}

// ---- a button for several tools, as the main editor's toolbox has them (src/editor/vendor/sculptor/ui/ToolGroupButton.tsx;
// Kobina, 24 Oct 2026: "group the shape tools, like the tools groups in the main editor tool box that show when you long
// click"): a click takes the tool on its face (the last chosen), a long press, its corner or a right click lists them all,
// above it (the bar is at the picture's foot)
function ToolGroup({ tools, face, on, title, onPick, onOpen }: { tools: { id: Tool; icon: string; label: string }[]; face: Tool; on: boolean; title: string; onPick: (t: Tool) => void; onOpen: (open: boolean) => void }) {
  const [open, setOpenNow] = useState(false);
  const wrap = useRef<HTMLDivElement>(null), timer = useRef<number | null>(null), long = useRef(false);
  const setOpen = (o: boolean) => { setOpenNow(o); onOpen(o); };
  useDismissOnOutside(open, wrap, () => setOpen(false));
  const cur = tools.find((x) => x.id === face) ?? tools[0];
  const endPress = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return (
    <div className="tool-group-btn veh-group" ref={wrap}>
      <button type="button" className={`tool ${on ? 'tool-active' : ''}`} title={`${cur.label} · ${title} (hold for more)`} aria-pressed={on} aria-haspopup="menu" aria-expanded={open}
        onPointerDown={() => { long.current = false; endPress(); timer.current = window.setTimeout(() => { long.current = true; setOpen(true); }, 350); }}
        onPointerUp={endPress} onPointerLeave={endPress}
        onClick={() => { if (!long.current) onPick(cur.id); }}
        onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}>
        <Icon name={cur.icon} />
      </button>
      <span className="tgb-tri" title={`${title}: all of them`} onClick={(e) => { e.stopPropagation(); setOpen(!open); }} />
      {open && (
        <div className="tgb-flyout veh-glass" role="menu" aria-label={title}>
          {tools.map((x) => (
            <button key={x.id} type="button" role="menuitemradio" aria-checked={x.id === cur.id} className={`tgb-item ${x.id === cur.id ? 'tgb-item-on' : ''}`} title={x.label}
              onClick={() => { onPick(x.id); setOpen(false); }}>
              <Icon name={x.icon} /><span>{x.label.replace(/ \(.*$/, '')}</span><kbd className="veh-group-key">{/\((.+?)\)/.exec(x.label)?.[1]}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- the shapes' and Push/Pull's marks over the picture: the shape as it would be made and its first point; the face
// Push/Pull would take (its rim), and while it pushes, where the rim goes and posts between; the measurement by the pointer
function DrawMarks({ st, outline, first, face, off, label, pointer }: { st: VehicleStage | null; outline: Vector3[] | null; first: Vector3 | null; face: PushFace | null; off: Vector3 | null; label: string; pointer: { x: number; y: number } | null }) {
  if (!st) return null;
  const S = (p: Vector3) => st.screenOf(p);
  // (a rim of thousands of sides drawn in part: the picture's marks, not the model's)
  const rim = face && face.of === st.topo() ? face.rim.slice(0, 3000) : [];
  const path = (segs: [Vector3, Vector3][], by: Vector3 | null) => segs.map(([a, b]) => { const p = S(by ? a.clone().add(by) : a), q = S(by ? b.clone().add(by) : b); return `M${p.x.toFixed(1)},${p.y.toFixed(1)}L${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join('');
  const every = Math.max(1, Math.ceil(rim.length / 48));
  const posts = off ? rim.filter((_, i) => i % every === 0).map(([a]): [Vector3, Vector3] => [a, a.clone().add(off)]) : [];
  const pts = outline?.map(S), a0 = first ? S(first) : null;
  return (
    <svg className="veh-snap" aria-hidden="true">
      {rim.length > 0 && <path className={off ? 'veh-rim-was' : 'veh-rim'} d={path(rim, null)} />}
      {off && rim.length > 0 && <path className="veh-rim" d={path(rim, off)} />}
      {posts.length > 0 && <path className="veh-rim-post" d={path(posts, null)} />}
      {pts && <polygon className="veh-shape" points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} />}
      {a0 && <circle className="veh-snap-from" cx={a0.x} cy={a0.y} r={4} />}
      {label && pointer && <text className="veh-snap-tip" x={pointer.x + 14} y={pointer.y + 26}>{label}</text>}
    </svg>
  );
}

// ---- the help: what each part of the window does, its keys, how a change becomes the game's, on frosted glass over it
const mod = (k: string, shift = false) => (MAC ? `${shift ? '⇧' : ''}⌘${k}` : `Ctrl+${shift ? 'Shift+' : ''}${k}`);
const HELP: { title: string; icon: string; rows: [string[], ReactNode][] }[] = [
  { title: 'Look around', icon: 'orbit', rows: [
    [['Drag'], 'Turn the car (with Select, a drag is a box)'],
    [['Right-drag'], 'Turn the car, with any tool'],
    [['Middle-drag', 'H'], 'Move across'],
    [['Wheel'], 'Come closer or go back'],
    [['F'], 'The whole car in view again (in Edit the camera goes anywhere: under the car, over it, inside it)'],
    [['←', '→'], 'The previous or the next vehicle'],
    [['Esc'], 'Let the selection go, then close'],
  ] },
  { title: 'The window', icon: 'panelLeftOpen', rows: [
    [['Left'], <>Every vehicle the traffic draws, by role. <b>•</b> marks one edited here; <i>far only</i>, a built model drawn only far off; <i>not in game</i>, one left out. <b>+</b> adds a vehicle; Removed (at the bottom) restores one.</>],
    [['Right'], 'What the vehicle is (View), or its edits (Edit). Hide either panel with its button: the car stays framed between them.'],
    [['View', 'Edit'], 'Top right. A converted car can be edited; the eight built here are made by tools/npc/cars.py.'],
    [['Undo', 'Save', 'Save & pack'], 'Beside them: undo and redo (and their lists), Save (quick: into the world data), Save and pack (what the game reads, about 12 s). Closing asks when something is not saved or packed.'],
  ] },
  { title: 'View', icon: 'car.finish', rows: [
    [['Near', 'Middle', 'Far'], 'Each level of detail as the game packs it; where each is drawn is in its tip and in Details.'],
    [['Paint', 'Taxi', 'Night'], 'The picture\'s only, as are the finish, brakes, driver, glass and steering: in the game each vehicle has its own.'],
  ] },
  { title: 'Edit: the tools', icon: 'select', rows: [
    [['V'], 'Select'], [['M', 'R', 'S'], 'Move, turn, stretch the selection with the gizmo'],
    [['B', 'E'], 'Paint a part over the triangles, erase it back to the packer\'s'],
    [['O', 'H'], 'Orbit, pan'],
  ] },
  { title: 'Edit: selecting', icon: 'groupSelection', rows: [
    [['1', '2', '3', '4'], 'A click takes a triangle, a piece, a part or a wheel (V again cycles them)'],
    [[`${ADD_KEY}-click`], 'Add to the selection'], [['Alt-click'], 'Take away from it'],
    [[mod('A'), 'Esc'], 'All, none'],
    [['Right-click'], 'The menu: group, make a part, edit, select, view'],
  ] },
  { title: 'Edit: changing', icon: 'car.parts', rows: [
    [[mod('G'), mod('G', true)], 'Group as a piece, ungroup: the Piece pick then takes it whole'],
    [['Make it'], 'A part: what the game draws it as (paint, glass, chrome, lamps…)'],
    [['Delete'], 'Take the triangles away; Split quarters them, Flip turns them round'],
    [['Wheels', 'Plates', 'Driver'], 'Their groups on the right: the rings, the plates\' places, the seat and the arms'],
  ] },
  { title: 'Edit: vertices, edges, lines', icon: 'car.vsel', rows: [
    [['A'], 'Select vertices and edges: click near one, drag a box (Both / Vertices / Edges)'],
    [['X'], 'See through: the edges and vertices behind the faces you see shown too (off: only those of the faces facing you, as with the mesh shown)'],
    [['Delete'], 'Erase them: a vertex takes every edge on it; an edge between flat faces joins them (a vertex left inside goes, and two triangles), else the faces go and leave their other edges as lines'],
    [['Merge'], 'The selected vertices meet at their middle; the triangles between go'],
    [['Close'], 'Two edges selected that share a vertex, or any three corners (vertices, or an edge and a vertex), joined by edges or not: the triangle closed, the edges it lacks and its face, over a face there too (right-click, or the Edit panel; Undo takes it away)'],
    [['Common vertex'], 'Two vertices selected: Select common sibling vertex takes the vertex joined to both by edges too, for Close. None there: it says why, as when two edges end a hair apart at two vertices (Merge those first)'],
    [['M', 'R', 'S'], 'Move, turn, stretch the vertices: the faces on them follow'],
    [['L'], 'Line: click point after point on vertices and edges (Endpoint, Midpoint, On Edge), or press, drag and let go. From an edge or a vertex to another of the same face, the face splits; joining two ends of edges that meet closes the triangle; a loop that closes, flat, makes a face. Esc ends it'],
  ] },
  { title: 'Edit: shapes, Push/Pull', icon: 'car.rect', rows: [
    [['⇧R', 'C', 'N'], `Rectangle, Circle, Polygon: click (or press and drag) on a face, then again; drawn on that face's plane along the car's axes. Wholly inside a flat face it is cut into it; else it stands on its own, a plate. ${ADD_KEY}: a square, an upright polygon (a side level)`],
    [['P'], `Push/Pull: click a face (or the selection, the pointer on it) and move, then click, or drag: it moves out or in along its normal, walls from where its edge was. A face standing free keeps a floor where it was; ${ADD_KEY} keeps one for any`],
    [['400,200', 'Enter'], 'Type a measurement while drawing (mm): a rectangle\'s sides, a radius, a push\'s distance (−20 pushes in); 32s sets a circle\'s sides. Backspace takes a figure off, Esc stops'],
  ] },
  { title: 'Surfaces: looks, lamps, wheels', icon: 'car.parts', rows: [
    [['Surface'], 'What you select (a triangle, a piece, a part): the Edit panel says what it is and what it can be, the Look panel under it how it looks'],
    [['Color'], 'A colour from the palette, your own, or picked off the screen; Body colour keeps each car\'s own paint in the traffic'],
    [['Material'], 'Paints, metals, plastics, rubber, leather, fabric, wood, glow, and glasses for windows; Advanced settings for its finish'],
    [['Textures'], 'Brushed, leather, carbon fibre, weave, tread plate, holes, grain, honeycomb, ribs, hammered, knurled, wood, suede, quilting; their size, turn, relief and contrast'],
    [['The panels'], 'Drag the line between Edit and Look to share the height (a double click shares it as at first); the selection\'s tint lifts while the pointer is over Look. Pack makes looks the game\'s'],
    [['Lamps'], 'Head, tail, turn signal, fog lamp: a glassy lens over reflectors when off; turn signals blink on the side the car turns to, fog lamps light at night on some cars'],
    [['Wheel'], 'A hub, a disc or a cap the packer missed: given to its wheel, it turns (and steers) with it'],
    [['Wheels'], 'Select one or more (the Wheel pick, or Wheels: All, FL, FR, RL, RR) and Move them: what turns with each goes with it, and turns about where it is put'],
    [['Inside faces'], 'A panel\'s inside where the model has none, so the far door shows through the glass'],
    [['Panels'], 'The doors, bonnet, boot and bumpers (the door button by Parts): Designate, select triangles and choose their panel under Panel (Body takes them out, As outlined gives them back), each panel in its colour; or Outline, the cut drawn from the side (K). Open swings them open as they are designated now, saved or not. Pack makes them the game\'s'],
    [['Cabin'], 'Floor, trims, dash, wheel and seats for a car with no inside, where its glass bounds a cabin (after Pack)'],
    [['Paint finish'], 'Gloss, clear coat, how many are metallic, flakes: every one of the car in the traffic, at once'],
  ] },
  { title: 'Keeping it', icon: 'car.plate', rows: [
    [[mod('Z'), mod('Z', true)], 'Undo, redo'],
    [[mod('S')], 'Save: the edits go into the world\'s edits'],
    [['Save & pack'], 'Makes the parts, triangles, looks, wheels and plates the game\'s (about 12 s); reload the game after'],
    [['How common', 'Taxi'], 'The traffic takes these at once'],
    [['In the game'], 'Off: the traffic stops choosing it at once; Pack leaves its model out of the download'],
    [['Remove', 'Add'], 'Remove moves a car out of the vehicles (its files kept, to restore); + adds one from a model file. Both pack the cars'],
  ] },
];

function VehiclesHelp({ onClose }: { onClose: () => void }) {
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="veh-help" role="dialog" aria-modal="true" aria-label="Help">
        <header>
          <h3><Icon name="car.help" size={18} /> Vehicles: help</h3>
          <button type="button" className="veh-ghost" title="Close (Esc)" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </header>
        <div className="veh-help-grid">
          {HELP.map((g) => (
            <section key={g.title}>
              <h4><Icon name={g.icon} size={14} /> {g.title}</h4>
              <dl>{g.rows.map(([keys, what], k) => (
                <Fragment key={k}>
                  <dt>{keys.map((x) => <kbd key={x}>{x}</kbd>)}</dt>
                  <dd>{what}</dd>
                </Fragment>
              ))}</dl>
            </section>
          ))}
        </div>
        <p className="veh-help-foot">Press <kbd>?</kbd> for this help at any time; <kbd>Esc</kbd> closes it.</p>
      </div>
    </div>
  );
}
