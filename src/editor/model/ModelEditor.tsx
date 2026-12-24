// The model editor (Kobina, 18 Nov 2026: "using the same tools from the car editing modal and more tools as exists in
// other 3D authoring tools, relevant to us, let's build a model maker/editor ... so that I can hand edit a model, in game
// (with only the blocks where it appears showing) or in a modal without going to blender"). One editor in two places:
// a window (a studio: src/editor/model/studio.ts) and the game itself round the model (src/editor/model/world.ts), with
// the same toolbox, panels, undo and Save, in the car editor's look (src/editor/ui/carsLibrary.css). What a tool does is
// src/editor/model/session.ts; what is drawn and picked, stage.ts; the document, doc.ts; the file, glb.ts.
import { Component, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { Box3, Ray, Vector3, type Quaternion } from 'three';
import {
  AppWindow, ArrowUpFromLine, Box, Boxes, Crosshair, LocateFixed, ChartNoAxesColumnIncreasing, Circle, CircleHelp, Cone, Copy, Cylinder, Eraser, Eye, EyeOff, FlipHorizontal2, Focus, Globe, Grid3x3, Hexagon,
  AlignVerticalJustifyEnd, Check, ArrowBigDownDash, ArrowBigUpDash, ArrowDownToLine, ArrowRightFromLine, ArrowUpToLine, Brush as BrushIcon, FoldVertical, Grid2x2, Hand, Layers, Mountain, MoveUpRight, PaintRoller, RotateCw, Spline, Tent, House, MapPinned, Maximize2, Merge, Minimize2, Package, PaintBucket, Pencil, Route, Ruler, ScanEye, Scissors, Shapes, Slice, SlidersHorizontal, Sparkles, Square, SquareSquare,
  ArchiveRestore, PersonStanding, Trash2, Triangle, Waves, ZoomIn, PackagePlus, ScissorsLineDashed, ChevronDown, ChevronRight, CornerLeftDown, Folder, FolderOpen, Group as GroupIcon, Ungroup as UngroupIcon, Lock, LockOpen,
} from 'lucide-react';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { contextMenuSession, openMenuAt } from '@sculptor/ui/ContextMenu';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { LANDMARKS, type LandmarkEntry } from '../../hero/landmarks.gen';
import { viewRect } from '../../ui/viewport';
import { onFrame } from '../frame';
import { CAMERA_TOOLS, TRANSFORM_TOOLS, gizmoMode, toolCursor } from '../gizmo';
import { ARROW as NODE_ARROW, NODE_CURSOR } from '../handleHover';
import { useHoldGame } from '../hold';
import { host, maybeHost } from '../host';
import { pointerCursor } from '../pathCursor';
import { Panel } from '../ui/panel/Panel';
import { button, buttons, custom, group, note, row, section, select, slider, text, toggle, type Items } from '../ui/panel/items';
import { ViewGizmo, type GizmoKey, type ViewGizmoDriver } from '../ui/ViewGizmo';
import '../ui/carsLibrary.css';
import './model.css';
import { docOf, docTris, isDirty, meshOf, overlayOf, slotAt, trisOf, useModel, type Brush, type Doc, type ModelOpen, type Obj, type Pick, type Tool, type ToolSettings, type ViewMode, type ZoneId, type Zones } from './doc';
import { glbRsReady, readModel, writeOverlay } from './glb';
import { unzipped } from '../../data/unzip';
import { nearKitsPacked, type NearKitIndex } from '../../render/nearKitList';
import { withThatch } from './placing';
import { newModel, openModelFile, saveToAssets } from './assetModel';
import { holdAsset } from '../modules/placedAssets';
import { FINISHES, STARTERS, fromMaterial, labelOf, nameOf, specOf, toMaterial, type LookKind, type LookSpec } from './looks';
import { LookPanel, type OwnLook } from '../ui/look/LookPanel';
import { ScrubField } from '../ui/ScrubField';
import { PRIMITIVES, boxOf } from './ops';
import { groupOf, layerBelow, layerName, layersBelow, layersOfSel, objsOf, rowsOf, sitOf, type Row } from './layers';
import { SpotPlacer, enterSpot } from './world';
import { CAGES, PATHS, PICKS, SHAPES, SLICE_NAMES, Session, metres, setSliceAxis, sliceAxis, useLive, type Mods, type Pt } from './session';
import { TARGET_MIN, applyRemesh, defaultTarget, disposeRemesh, mountPreview, previewViewer, remeshNow, saveGlb, saveMaps, saveObj, syncPreview, targetMax, useRemesh } from './remesh';
import { paint } from '../vendor/remesh/exporters';
import { BRUSHES } from './sculpt';
import { ModelStage, NEW_KEY } from './stage';
import { Studio, studioPlacer } from './studio';
import { WorldPlacer, WorldView, enterWorld, leaveWorld, refreshGame } from './world';
import { closeHosted, hostNow, saveHosted, type AddedPiece, type ModelHost, type ModelSource, type Scenery } from './hosted';
import { create } from 'zustand';

registerIcon('model.vsel', (p: { size?: number | string; strokeWidth?: number | string; className?: string }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={p.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" className={p.className}>
    <path d={NODE_ARROW} transform="translate(1.5 0.5)" />
  </svg>
));
// (Skew's and Distort's: Photoshop's frame, slanted, and pulled out of true at a corner)
const quadIcon = (d: string) => (p: { size?: number | string; strokeWidth?: number | string; className?: string }) => (
  <svg width={p.size ?? 16} height={p.size ?? 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={p.strokeWidth ?? 2} strokeLinecap="round" strokeLinejoin="round" className={p.className}>
    <path d={d} />
  </svg>
);
registerIcon('model.skew', quadIcon('M8 5h13l-5 14H3z'));
registerIcon('model.distort', quadIcon('M4 6l15-3l2 17l-17-3z'));
// (Round edges: a block with one edge rounded)
registerIcon('model.bevel', quadIcon('M4 20V4h8a8 8 0 0 1 8 8v8z'));
for (const [k, v] of Object.entries({
  line: Pencil, rect: Square, circle: Circle, poly: Hexagon, push: ArrowUpFromLine, inset: SquareSquare, slice: Slice, paint: PaintBucket, erase: Eraser, measure: Ruler,
  box: Box, cylinder: Cylinder, cone: Cone, sphere: Globe, plane: Square, wedge: House, stairs: ChartNoAxesColumnIncreasing, mesh: Grid3x3, through: ScanEye, finish: Sparkles,
  objects: Boxes, human: PersonStanding, plain: Shapes, alone: Focus, scroll: LocateFixed, frame: Crosshair, help: CircleHelp, copy: Copy, mirror: FlipHorizontal2, split: Scissors, merge: Merge, close: Triangle, delete: Trash2, eye: Eye,
  eyeOff: EyeOff, sit: CornerLeftDown, lock: Lock, unlock: LockOpen, group: GroupIcon, ungroup: UngroupIcon, folder: Folder, folderOpen: FolderOpen, chevR: ChevronRight, chevD: ChevronDown, window: AppWindow, world: MapPinned, follow: Route, sculpt: BrushIcon, zoom: ZoomIn, edit: SlidersHorizontal, file: Package, home: House,
  'b-draw': BrushIcon, 'b-grab': Hand, 'b-smooth': Waves, 'b-flatten': FoldVertical, 'b-inflate': Maximize2, 'b-pinch': Minimize2, 'b-clay': Mountain, 'b-layer': Layers, 'b-crease': Tent,
  'b-fill': ArrowUpToLine, 'b-scrape': ArrowDownToLine, 'b-snake': Spline, 'b-nudge': ArrowRightFromLine, 'b-twist': RotateCw, align: AlignVerticalJustifyEnd, check: Check, 'b-raise': ArrowBigUpDash, 'b-lower': ArrowBigDownDash, arc: Tent, spline: Spline, remesh: Grid2x2, roller: PaintRoller, up: MoveUpRight,
  addModel: PackagePlus, cutIn: ScissorsLineDashed, toAssets: ArchiveRestore, origin: LocateFixed,
})) registerIcon(`model.${k}`, v);

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const ADD_KEY = MAC ? '⌘' : 'Ctrl';
const mod = (k: string, shift = false) => (MAC ? `${shift ? '⇧' : ''}⌘${k}` : `Ctrl+${shift ? 'Shift+' : ''}${k}`);
const adds = (e: { ctrlKey: boolean; metaKey: boolean }) => (MAC ? e.metaKey : e.ctrlKey || e.metaKey);
const modsOf = (e: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }): Mods => ({ add: adds(e), alt: e.altKey, shift: e.shiftKey });
const plural = (n: number, one = 'triangle') => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`;

const LEVELS: { id: ModelOpen['level']; name: string; hint: string }[] = [
  { id: 'full', name: 'Model', hint: 'The model as High and Ultra draw it' },
  { id: 'low', name: 'Far version', hint: 'Its low version: what Low and Medium draw' },
  { id: 'col', name: 'What cars hit', hint: 'Its collision shapes: what the game\'s cars and people run into (never drawn)' },
];

// ---- opening, saving

const stemOf = (file: string) => file.replace(/^.*\//, '').replace(/\.glb$/, '');
const fileOf = (l: LandmarkEntry, level: ModelOpen['level']): string | null => (level === 'full' ? l.file : level === 'low' ? l.low ?? null : l.col ?? null);
const dataFolder = () => host().dataRoot.replace(/\/$/, '').split('/').pop() ?? 'v1';

/** what an earlier session's hand edits hold: the dev server keeps them beside the Blender scripts */
interface Edits { objects?: string[]; deleted?: string[] }
/** a hand-built model's file as it is edited, and its hand edits. A model whose near parts ship apart (the beaches' bars:
 *  tools/hero/nearpack.mjs) is read whole from the dev server, which alone has it; the game's file may be zipped */
async function modelFile(stem: string, file: string): Promise<{ buf: ArrayBuffer; edits: Edits }> {
  const own = `/__model?kind=landmark&id=${stem}&root=${dataFolder()}`;
  let edits: Edits = {}, whole = false;
  try { const m = await fetch(own); if (m.ok) { edits = await m.json() as Edits; whole = m.headers.has('x-model-full'); } } catch { /* a built editor: no dev server */ }
  const res = await fetch(whole ? `${own}&full=1` : `${host().dataRoot}${file}`, { cache: 'no-store' });
  if (!res.ok) throw new Error((whole && (await res.json().catch(() => null) as { error?: string } | null)?.error) || `${file}: ${res.status}`);
  return { buf: await unzipped(await res.arrayBuffer()), edits };
}

/** a hand-built model opened in the editor: in the window, or where it stands in the game */
export function openModel(id: string, where: ModelOpen['where'] = 'window', level: ModelOpen['level'] = 'full'): void {
  const l = LANDMARKS.find((x) => x.id === id), file = l ? fileOf(l, level) : null;
  if (!l || !file) { useEditor.getState().setStatus(`${id}: no such model file`); return; }
  const open: ModelOpen = { kind: 'landmark', id, level, stem: stemOf(file), title: l.name.split(':')[0], where };
  useModel.setState({ open, loading: `Opening ${open.title}…`, doc: null, saved: null, past: [], future: [], active: null, sel: [], vsel: [], esel: [], osel: [], fade: {}, status: '' });
  void (async () => {
    try {
      const { buf, edits } = await modelFile(open.stem, file);
      await glbRsReady();
      const model = readModel(buf);
      if (useModel.getState().open !== open) return;
      const doc = docOf(model, new Set(edits.objects ?? []), edits.deleted ?? []);
      useModel.setState({ doc, saved: doc, loading: null, tris0: docTris(doc), active: doc.order.find((k) => !doc.objs[k].inst) ?? null, status: `${open.title}: ${doc.order.length} object${doc.order.length === 1 ? '' : 's'}, ${docTris(doc).toLocaleString()} triangles` });
    } catch (e) {
      if (useModel.getState().open === open) useModel.setState({ loading: `It could not be opened: ${(e as Error).message}` });
    }
  })();
}

/** the box of what a document holds, in its own frame */
function docBox(doc: Doc): Box3 {
  const b = new Box3(), p = new Vector3();
  for (const k of doc.order) { const m = meshOf(doc.objs[k]); for (let v = 0; v < m.pos.length; v += 3) b.expandByPoint(p.set(m.pos[v], m.pos[v + 1], m.pos[v + 2])); }
  return b;
}

/** an asset's model shown in the studio or in the game, the document as it is (a new model has no file to read again):
 *  in the game where it was, else at the ground in the middle of the view */
function switchAsset(where: ModelOpen['where']): void {
  const open = useModel.getState().open;
  if (!open || open.kind !== 'asset' || open.where === where) return;
  if (where === 'window') { useModel.setState({ open: { ...open, where } }); return; }
  const h = host(), p = h.pick(viewRect.x + viewRect.w / 2, viewRect.y + viewRect.h / 2);
  const spot = open.spot ?? (p ? { x: +p.x.toFixed(2), y: +(-p.z).toFixed(2), z: +p.y.toFixed(2), turn: 0, scale: [1, 1, 1] as [number, number, number], place: null, lift: 0 } : null);
  if (!spot) { useModel.getState().say('In the game: no ground in the middle of the view to stand it on'); return; }
  useModel.setState({ open: { ...open, where, spot } });
}

export function closeModel(): void {
  if (useModel.getState().open?.kind === 'host') closeHosted();
  useModel.setState({ open: null, loading: null, doc: null, saved: null, past: [], future: [], active: null, sel: [], vsel: [], esel: [], osel: [] });
}

let saving = false;
/** the hand edits written beside the Blender scripts and laid over the game's file (the dev server does both) */
export async function saveModel(): Promise<boolean> {
  const s = useModel.getState(), open = s.open, doc = s.doc;
  if (open?.kind === 'host') return saveHosted();
  // (a model of the asset library: written whole into it: src/editor/model/assetModel.ts)
  if (open?.kind === 'asset') return saveToAssets();
  if (!open || !doc || saving) return false;
  if (!import.meta.env.DEV) { s.say('Saving needs the dev server (it writes the model\'s file)'); return false; }
  saving = true;
  s.say(`Saving ${open.title}…`);
  try {
    await glbRsReady();
    const ov = overlayOf(doc), body = writeOverlay(withThatch(ov.objects));
    const res = await fetch(`/__model?kind=landmark&id=${open.stem}&root=${dataFolder()}`, { method: 'POST', body,
      headers: { 'content-type': 'model/gltf-binary', 'x-model-meta': encodeURIComponent(JSON.stringify({ objects: ov.names, deleted: ov.deleted })) } });
    const out = await res.json().catch(() => null) as { ok?: boolean; error?: string; bytes?: number; packed?: boolean } | null;
    if (!res.ok || !out?.ok) throw new Error(out?.error ?? `${res.status}`);
    // (its near parts were packed again, a file a bar: their list is read again, and those loaded let go for the new)
    if (out.packed) void fetch(`${host().dataRoot}landmarks/near/index.json`, { cache: 'no-store' }).then((r) => r.json() as Promise<NearKitIndex>).then(nearKitsPacked).catch(() => {});
    if (useModel.getState().doc === doc) useModel.setState({ saved: doc });
    else useModel.setState({ saved: doc });
    const l = LANDMARKS.find((x) => x.id === open.id);
    // (the game's own copy made again from the file: the full model on High and Ultra, the far version on the others)
    if (l && open.level !== 'col') refreshGame(l);
    useModel.getState().say(`${open.title} saved: ${ov.names.length} object${ov.names.length === 1 ? '' : 's'} by hand${ov.deleted.length ? `, ${ov.deleted.length} taken away` : ''}, the file${out.packed ? 's' : ''} ${((out.bytes ?? 0) / 1e6).toFixed(2)} MB`);
    return true;
  } catch (e) {
    useModel.getState().say(`Not saved: ${(e as Error).message}`);
    return false;
  } finally { saving = false; }
}

// (for scripted checks: the page's own copy of these, which a dynamic import does not always reach)
if (import.meta.env.DEV) (globalThis as { __modelEditor?: unknown }).__modelEditor = { openModel, closeModel, saveModel, useModel, useLive, newModel, openModelFile, saveToAssets };

// ---- the tools' tables

type T = { id: Tool; icon: string; label: string; hint: string };
const PATH_TOOLS: T[] = [
  { id: 'vsel', icon: 'model.vsel', label: 'Select Vertices and Edges (A)', hint: 'Click near a vertex or an edge, or drag a box; Move, Turn and Stretch then take them' },
  { id: 'line', icon: 'model.line', label: 'Line (L)', hint: 'Lines from any point to any point, as SketchUp\'s: vertices, edges, faces, other lines or the air (along a red, blue or green axis, or type a length). Lines that close a flat loop make a face' },
];
const SHAPE_TOOLS: T[] = [
  { id: 'rect', icon: 'model.rect', label: 'Rectangle (⇧R)', hint: `On a face: cut into it, or standing on it. ${ADD_KEY}: a square` },
  { id: 'circle', icon: 'model.circle', label: 'Ellipse (C)', hint: `From corner to corner of the box it fills. ${ADD_KEY}: a circle` },
  { id: 'poly', icon: 'model.poly', label: 'Polygon (N)', hint: `Its middle, then a corner. ${ADD_KEY}: upright` },
];
const CURVE_TOOLS: T[] = [
  { id: 'arc', icon: 'model.arc', label: 'Arc (⇧A)', hint: 'Its two ends, then how far it bows: with the line between its ends it is cut into the face (or made a face on open ground)' },
  { id: 'spline', icon: 'model.spline', label: 'Spline (⇧S)', hint: 'Point after point, a smooth closed curve through them: click the first point again (or Enter, or double click) to close it' },
];
const FACE_TOOLS: T[] = [
  { id: 'push', icon: 'model.push', label: 'Push/Pull (P)', hint: `A face moved out or in along its normal, walls from where its edge was. ${ADD_KEY}: leave a face where it was` },
  { id: 'inset', icon: 'model.inset', label: 'Offset (I)', hint: 'A face\'s edge drawn again inside it (a frame round a panel) or outside it (a border): move in or out, or type how far' },
  { id: 'follow', icon: 'model.follow', label: 'Follow Me (U)', hint: 'A face carried along a path: click the face, then the face whose edge it goes round (or select the path\'s edges first)' },
  { id: 'slice', icon: 'model.slice', label: 'Slice (K)', hint: 'An edge cut all the way round at the pointer: level, or upright (Tab turns it). The selection only, where there is one' },
];
/** Photoshop's Skew and Distort (Kobina, 30 Nov 2026: "photoshop has transform tools distort and skew. I want those
 *  tools as well"; "give the distort and skew 3D cuboid-like gizmos that look like clay gizmos"): a box round the
 *  selection drawn as the gizmos are, whose corners, edges' middles and faces drag (src/editor/model/cage.ts) */
const CAGE_TOOLS: T[] = [
  { id: 'distort', icon: 'model.distort', label: 'Distort (D)', hint: 'Drag a yellow corner of the box anywhere, an edge\'s middle (its two corners) or a face\'s square (its four) · Alt: the opposite one the other way · Shift: one way only · drag elsewhere turns the view' },
  { id: 'skew', icon: 'model.skew', label: 'Skew (D again)', hint: 'The box leans: a yellow corner goes along one of its edges, an edge\'s middle slides along itself, a face\'s square slides the face along itself · Alt: the opposite one the other way · Shift: one way only · drag elsewhere turns the view' },
];
/** the right-click menus' Transform, Photoshop's Edit > Transform: the gizmo's three and the frame's two, Distort and
 *  Skew, which are here and not on the toolbar (Kobina, 30 Nov 2026: "distort and skew should not be in the toolbar but
 *  in a child menu of the object/part/face triangle etc context menu"; "they should be descendants of transform menu
 *  item"; and the Objects list's) */
function transformMenu(on: Tool, pick: (t: Tool) => void): MenuItem {
  const tools = [...TRANSFORM_TOOLS.filter((x) => x.id !== 'select').map((x) => ({ id: x.id as Tool, label: x.label })), ...CAGE_TOOLS];
  return { kind: MENU_ITEM.SUBMENU, id: 'transform', label: 'Transform', icon: 'move',
    items: tools.map((x): MenuItem => ({ kind: MENU_ITEM.RADIO, id: `t-${x.id}`, label: x.label.replace(/ \(([^)]+)\)$/, '  ($1)'), checked: on === x.id, run: () => pick(x.id) })) };
}
const FIX_TOOLS: T[] = [
  { id: 'align', icon: 'model.align', label: 'Align (J)', hint: 'The selection brought to one level: its lowest, middle or highest, flat, or the level of a point you click' },
  { id: 'remesh', icon: 'model.remesh', label: 'Remesh (Y)', hint: 'The selection (objects, faces, or the whole model) made again with fewer triangles, or as even quads' },
];
const BRUSH_TOOLS: T[] = [
  { id: 'paint', icon: 'model.paint', label: 'Paint (B)', hint: 'A click gives a face the material in hand; a drag, every face it passes. Alt-click takes a face\'s material in hand' },
  { id: 'erase', icon: 'model.erase', label: 'Eraser (E)', hint: 'An edge, a vertex or a face erased: an edge between flat faces joins them. With Shift held it erases whatever it passes over (one undo step)' },
  { id: 'measure', icon: 'model.measure', label: 'Measure (T)', hint: 'Two clicks: how far apart, along the ground and up' },
];
const CAM_TOOLS: T[] = [...CAMERA_TOOLS.map((x) => ({ id: x.id as Tool, icon: x.id as string, label: x.label, hint: '' })), { id: 'zoom', icon: 'zoom', label: 'Zoom Camera (Z): drag up or down', hint: '' }];
const ALL_TOOLS: T[] = [...TRANSFORM_TOOLS.map((x) => ({ id: x.id as Tool, icon: x.id as string, label: x.label, hint: '' })), ...CAGE_TOOLS, ...PATH_TOOLS, ...SHAPE_TOOLS, ...CURVE_TOOLS, ...FACE_TOOLS, ...BRUSH_TOOLS, ...FIX_TOOLS,
  { id: 'add', icon: 'model.box', label: 'Add a shape (G)', hint: 'A box, a cylinder, a roof… as a new object, where you click' },
  { id: 'sculpt', icon: 'model.sculpt', label: 'Sculpt (Q)', hint: 'Brushes that shape the surface' },
  ...CAM_TOOLS];
const PICK_NAMES: Record<Pick, [string, string]> = {
  object: ['Object', 'A click takes the whole object'],
  face: ['Face', 'A click takes the flat face under it: the triangles in its plane, of its material, that join it'],
  triangle: ['Triangle', 'A click takes the one triangle'],
  joined: ['Joined', 'A click takes everything joined to it (a double click does too)'],
  material: ['Material', 'A click takes every face of the object with that material'],
};
const GRIDS: [number, string][] = [[0, 'Off'], [0.01, '1 cm'], [0.05, '5 cm'], [0.1, '10 cm'], [0.25, '25 cm'], [0.5, '50 cm'], [1, '1 m']];

/** a tool's mouse cursor (Kobina, 19 Nov 2026: "tool mouse cursors should be the tool icons except in special cases";
 *  then, of a first go that gave every tool a new arrow-and-glyph cursor: "when some already exist for most of the
 *  tools? ... why does every tool have a chevron pointer cursor?"). The cursors there already are, used as they are:
 *  the main editor's for Select, Move, Turn, Stretch, Orbit, Pan and Zoom (src/editor/vendor/sculptor/ui/cursors.ts),
 *  the car editor's for Select Vertices and Edges (the node pointer) and for Line, the shapes and Push/Pull (his
 *  pointer with the tool's glyph: they take an exact point). Every other tool: its own icon as the cursor, made by the
 *  main editor's own maker, with no pointer. Sculpt: a cross at the middle of the brush's ring */
function cursorOf(tool: Tool): string {
  if (tool === 'vsel') return NODE_CURSOR;
  if (tool === 'sculpt') return 'crosshair';
  if (tool === 'select' || tool === 'orbit' || tool === 'pan' || tool === 'zoom' || gizmoMode(tool)) return toolCursor(tool);
  // (the Line tool: its pencil alone, drawing from its point at the bottom left. Kobina, 19 Nov 2026)
  if (tool === 'line') return toolCursor('model.line').replace(/\) \d+ \d+,/, ') 3 21,');
  // (Distort and Skew: the pointer with their glyph. Kobina, 30 Nov 2026: "the mouse cursors should be the pointer chevron
  // with small tool icons style")
  if (tool === 'rect' || tool === 'circle' || tool === 'poly' || tool === 'push' || tool === 'distort' || tool === 'skew') return pointerCursor(ALL_TOOLS.find((x) => x.id === tool)?.icon ?? 'model.line');
  return toolCursor(tool === 'add' ? `model.${useModel.getState().tk.prim}` : ALL_TOOLS.find((x) => x.id === tool)?.icon ?? 'select');
}

// ---- the window, mounted with the editor's other windows (src/editor/boot.tsx)

export function ModelEditorHost() {
  const open = useModel((s) => s.open), editing = useEditor((s) => s.editing) || open?.kind === 'host';
  useEffect(() => { if (!editing && open) closeModel(); }, [editing, open]);
  if (!open || !editing) return null;
  return <Guard key={`${open.stem}:${open.where}`}><Editor open={open} /></Guard>;
}

/** an error in the window's drawing closes the window, not the whole editor */
class Guard extends Component<{ children: ReactNode }, { err: string | null }> {
  override state = { err: null as string | null };
  static getDerivedStateFromError(e: unknown) { return { err: e instanceof Error ? e.message : String(e) }; }
  override componentDidCatch(e: unknown) { console.error('model editor', e); }
  override render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="fmod veh-win clay mdl-win"><div className="fmod-wait">The model editor stopped: {this.state.err}
        <button type="button" className="car-btn" style={{ marginLeft: 12 }} onClick={closeModel}>Close</button></div></div>
    );
  }
}

/** the session of the model in hand, for the game's own pointer routing (src/editor/modules/models.tsx) */
export const worldSession: { now: Session | null } = { now: null };

function Editor({ open }: { open: ModelOpen }) {
  const world = open.where === 'world';
  const doc = useModel((s) => s.doc), loading = useModel((s) => s.loading), tk = useModel((s) => s.tk), setTk = useModel((s) => s.setTk);
  const dirty = useModel((s) => isDirty(s)), status = useModel((s) => s.status);
  const box = useRef<HTMLDivElement>(null);
  const [kit, setKit] = useState<{ stage: ModelStage; session: Session; studio: Studio | null } | null>(null);
  const [help, setHelp] = useState(false), [asking, setAsking] = useState<null | (() => void)>(null), [busy, setBusy] = useState(false), [adding, setAdding] = useState(false);
  const hosted: ModelHost | null = open.kind === 'host' ? hostNow() : null;
  const entry = useMemo(() => (open.kind !== 'landmark' ? null : LANDMARKS.find((l) => l.id === open.id) ?? null), [open.kind, open.id]);
  // (a model of the asset library in the game: where it stands; the stage made again only when that moves)
  const spot = open.kind === 'asset' && world ? open.spot ?? null : null;
  const spotKey = spot ? `${spot.x}|${spot.y}|${spot.z}|${spot.turn}|${spot.scale.join()}|${spot.lift}` : '';
  // (a placement of it in the game, held out of the game's drawing while its model is drawn in its place here)
  const placed = spot?.place ?? null;
  useEffect(() => { if (!placed) return; holdAsset(placed.slice(6), true); return () => holdAsset(placed.slice(6), false); }, [placed]);
  // (a host's tabs on the rails while its document is in hand; the landmark's Model tab is not one of them)
  useHostTabs(hosted);
  // (the game is held still under the window, as under every window; a model in its blocks is drawn by the game when
  // the picture changed: host().holdDraw)
  useHoldGame('model', !hosted || !!maybeHost());

  // ---- the stage: a studio of the window's own, or the game round the model
  useEffect(() => {
    let studio: Studio | null = null;
    const at = world && !entry ? useModel.getState().open?.spot ?? null : null;
    if (world && entry) { enterWorld(entry); host().holdDraw(600); }
    else if (world && at) { const d = useModel.getState().doc, b = d ? docBox(d) : null; enterSpot(at.x, at.y, b ? Math.max(20, b.getSize(new Vector3()).length() * 0.6 * Math.max(...at.scale)) : 30); host().holdDraw(600); }
    else if (box.current && !world) studio = new Studio(box.current); else return;
    const stage = new ModelStage(studio ?? new WorldView(), studio ? hosted?.placer ?? studioPlacer : entry ? new WorldPlacer(entry) : new SpotPlacer(at!));
    const session = new Session(stage);
    const unmount = studio ? hosted?.mount?.({ studio, stage, session }) : undefined;
    session.flyKeys = world;
    if (studio) { let n = 0; studio.onDraw = () => { useLive.setState({ tick: ++n }); }; const st = studio; session.onLook = (k) => st.look(k); }
    if (world) worldSession.now = session;
    setKit({ stage, session, studio });
    (globalThis as { __modelStage?: unknown }).__modelStage = { stage, session, studio };
    return () => {
      if (world) { worldSession.now = null; leaveWorld(); }
      unmount?.();
      session.dispose(); stage.dispose(); studio?.dispose();
      setKit(null);
    };
  }, [world, entry, hosted, spotKey]);

  // (in the game the marks follow the camera: drawn again each frame while a tool has something to show)
  useEffect(() => {
    if (!world) return;
    let n = 0;
    return onFrame(() => { const L = useLive.getState(); if (useModel.getState().tk.tool === 'rotate' || L.hover || L.chain || L.pen || L.outline || L.push || L.inset || L.ride || L.measure || L.face) useLive.setState({ tick: ++n }); });
  }, [world]);

  // the camera on the model when it opens (the window's), and the floor grid under it
  const framed = useRef(false);
  useEffect(() => {
    const st = kit?.studio;
    if (!st || !kit || !doc || framed.current) return;
    framed.current = true;
    st.settle();
    kit.stage.sync(doc, [], []);
    const b = hosted?.frame?.() ?? kit.stage.bounds();
    if (!b.isEmpty()) { st.setGrid(b.getSize(new Vector3()).length() / 2, hosted?.floor ?? 0); st.frame(b, true); }
    // (a new model, empty: a floor to draw on, the view on ten metres of it)
    else { st.setGrid(10, hosted?.floor ?? 0); st.frame(new Box3(new Vector3(-5, 0, -5), new Vector3(5, 2, 5)), true); }
  }, [kit, doc]);

  const frameSel = () => {
    if (!kit) return;
    const s = useModel.getState(), keys = s.osel.length ? s.osel : s.active && s.sel.length ? [s.active] : undefined;
    const b = kit.stage.bounds(keys);
    if (b.isEmpty()) return;
    if (kit.studio) kit.studio.frame(b);
    else { const c = b.getCenter(new Vector3()), r = b.getSize(new Vector3()).length() / 2; host().holdDraw(300); host().flyTo(c.x, -c.z, Math.max(8, r * 0.9), Math.max(15, r * 1.8)); }
  };
  useEffect(() => { if (kit) kit.session.onFrame = frameSel; });

  // ---- closing, switching: asked when something is not saved
  const leave = (then: () => void) => { if (isDirty(useModel.getState())) setAsking(() => then); else then(); };
  const tryClose = () => leave(closeModel);
  const save = async () => { if (busy) return; setBusy(true); await saveModel(); setBusy(false); };

  // ---- keys
  const helpOpen = useRef(false);
  helpOpen.current = help;
  const askOpen = useRef(false);
  askOpen.current = asking !== null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'TEXTAREA' || tgt.tagName === 'SELECT' || tgt.isContentEditable)) { if (e.key === 'Escape') tgt.blur(); return; }
      if (contextMenuSession()) return;
      const take = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      if (askOpen.current) { if (e.key === 'Escape') { take(); setAsking(null); } else if (!world) e.stopImmediatePropagation(); return; }
      if (helpOpen.current) { if (e.key === 'Escape' || e.key === '?') { take(); setHelp(false); } else e.stopImmediatePropagation(); return; }
      if (e.key === '?') { take(); setHelp(true); return; }
      // (the remesh preview open: the tools' keys wait with the toolbox; Esc closes it; undo, redo and Save stay)
      if (useRemesh.getState().preview && useModel.getState().tk.tool === 'remesh') {
        if (e.key === 'Escape') { take(); useRemesh.setState({ preview: false }); return; }
        const k = e.key.toLowerCase();
        if (!((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y' || k === 's'))) { if (!world) e.stopImmediatePropagation(); e.preventDefault(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { take(); void save(); return; }
      if (hosted?.key?.(e)) { take(); return; }
      if (kit?.session.key(e)) { take(); return; }
      if (e.key === '0' && kit?.studio) { take(); kit.studio.home(); return; }
      if (e.key === 'Escape') { take(); tryClose(); return; }
      // (the window covers the editor: none of its keys are for what is under it)
      if (!world) e.stopImmediatePropagation();
    };
    const onUp = (e: KeyboardEvent) => kit?.session.keyUp(e);
    addEventListener('keydown', onKey, true);
    addEventListener('keyup', onUp, true);
    return () => { removeEventListener('keydown', onKey, true); removeEventListener('keyup', onUp, true); };
  });

  // ---- the pointer in the window (in the game it comes through the editor's own routing: modules/models.tsx)
  const drag = useRef<{ cam: 'orbit' | 'pan' | 'zoom' | null; click: boolean; right: boolean; x: number; y: number; x0: number; y0: number; mods: Mods } | null>(null);
  const local = (e: { clientX: number; clientY: number }): Pt => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!kit?.studio || e.target !== kit.studio.canvas) return;
    // (the view takes hold of the pointer for its own drags only: the gizmo has taken hold of it on the canvas for its
    // drag, and a hold taken here would leave it without the release, so it never let go)
    const hold = () => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* a scripted press has no pointer to hold */ } };
    const q = local(e), mods = modsOf(e), d = { cam: null as 'orbit' | 'pan' | 'zoom' | null, click: false, right: e.button === 2, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mods };
    kit.studio.settle();
    // (a move from the Blender keys in hand: the right button puts it back, as in Blender)
    if (e.button === 2 && kit.session.blender.active) { kit.session.blender.cancel(); return; }
    // (the right button turns the view, but with Move and Turn, whose left drag turns it, it moves it across (Kobina,
    // 30 Nov 2026: "do it for the move and rotate tool only"); the middle moves it across)
    if (e.button === 2) { const t = useModel.getState().tk.tool; d.cam = t === 'move' || t === 'rotate' ? 'pan' : 'orbit'; }
    else if (e.button === 1) d.cam = 'pan';
    else {
      const r = kit.session.down(q, mods);
      if (r === 'gizmo') return;
      hold();
      if (r === 'camera') { d.cam = 'orbit'; d.click = true; }
      if (r === 'nav') { const t = useModel.getState().tk.tool; d.cam = t === 'pan' ? 'pan' : t === 'zoom' ? 'zoom' : 'orbit'; }
    }
    if (e.button !== 0) hold();
    drag.current = d;
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = kit?.studio, d = drag.current;
    if (!st || !kit) return;
    if (d?.cam) { if (d.cam === 'orbit') st.orbit(e.clientX - d.x, e.clientY - d.y); else if (d.cam === 'zoom') st.zoom(Math.exp((e.clientY - d.y) * 0.008)); else st.pan(e.clientX - d.x, e.clientY - d.y); d.x = e.clientX; d.y = e.clientY; return; }
    if (!d && e.target !== st.canvas) return;
    st.settle();
    kit.session.move(local(e), modsOf(e));
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || !kit?.studio) return;
    const still = Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5;
    kit.studio.settle();
    if (d.right) { if (still) openMenu(local(e), e.clientX, e.clientY); return; }
    if (d.cam) { if (d.click && still) kit.session.click(local(e), d.mods); return; }
    kit.session.up(local(e), modsOf(e));
  };
  const wheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const st = kit?.studio;
    if (!st || !kit) return;
    st.settle();
    if (kit.session.blender.wheel(e.deltaY) || kit.session.bevelWheel(e.deltaY)) return;
    const q = local(e), s = kit.stage.surfaceAt(q.x, q.y);
    st.zoom(Math.exp(e.deltaY * 0.0016), s ? s.at.clone().applyMatrix4(kit.stage.frameOf(s.key, s.at)) : null);
  };

  // ---- the right-click menu (the main editor's own)
  const openMenu = (q: Pt, cx: number, cy: number) => {
    if (!kit) return;
    const ss = kit.session, s0 = useModel.getState();
    // (on what is under the pointer where it is not of the selection: selected first, as a click would)
    const surf = kit.stage.surfaceAt(q.x, q.y, 3);
    if (surf && s0.tk.tool !== 'vsel' && !(s0.osel.includes(surf.key) || (surf.key === s0.active && s0.sel.includes(surf.id)))) ss.click(q, { add: false, alt: false, shift: false });
    const s = useModel.getState(), t = s.tk, o = s.active ? s.doc?.objs[s.active] : null;
    const act = (id: string, label: string, run: () => void, x: { icon?: string; disabled?: string; destructive?: boolean } = {}): MenuItem => ({ kind: MENU_ITEM.ACTION, id, label, run, ...x });
    const radio = (id: string, label: string, on: boolean, run: () => void): MenuItem => ({ kind: MENU_ITEM.RADIO, id, label, checked: on, run });
    const chk = (id: string, label: string, on: boolean, run: () => void): MenuItem => ({ kind: MENU_ITEM.CHECKBOX, id, label, checked: on, run });
    const sub = (id: string, label: string, items: MenuItem[], icon?: string): MenuItem => ({ kind: MENU_ITEM.SUBMENU, id, label, icon, items });
    const path = s.vsel.length || s.esel.length, tri = s.sel.length > 0, objs = s.osel.length > 0, any = tri || objs;
    const sections: MenuSection[] = [];
    const transform = transformMenu(t.tool, (x) => ss.setTool(x));
    const head = path ? `${s.vsel.length} vertices, ${s.esel.length} edges` : objs ? plural(s.osel.length, 'object') : tri ? `${plural(s.sel.length)}${o ? ` of ${o.name}` : ''}` : 'Nothing selected';
    if (path) {
      const c = ss.closing();
      sections.push({ id: 'path', label: head, items: [
        act('erase', 'Erase', () => ss.erasePath(), { icon: 'model.erase', destructive: true }),
        act('merge', 'Merge at their middle', () => ss.mergePath(), { icon: 'model.merge', disabled: s.vsel.length + s.esel.length * 2 < 2 ? 'Select two vertices or an edge' : undefined }),
        act('close', 'Close into a triangle', () => ss.closePath(), { icon: 'model.close', disabled: !c ? 'Select two edges that meet, or three corners' : 'why' in c ? c.why : undefined }),
        act('faces', 'Select their faces', () => ss.facesOfPath()),
        act('pdup', 'Duplicate as lines', () => ss.duplicate(), { icon: 'model.copy', disabled: s.esel.length ? undefined : 'Select edges' }),
        act('ride', 'Offset over the surface  (I)', () => ss.setTool('inset'), { icon: 'model.inset', disabled: s.esel.length ? undefined : 'Select edges' }),
        act('bevel', `Round, bevel or scallop  (${mod('B')})`, () => ss.startBevel(), { icon: 'model.bevel', disabled: s.esel.length ? undefined : 'Select edges' }),
        transform,
      ] });
    } else {
      const looks = o ? [...new Set(o.mats)].filter(Boolean) : [];
      sections.push({ id: 'sel', label: head, items: [
        act('dup', 'Duplicate', () => ss.duplicate(), { icon: 'model.copy', disabled: any ? undefined : 'Select something first' }),
        sub('mirror', 'Mirror', [
          act('mx', 'East to west', () => ss.mirror(0, false)), act('mz', 'North to south', () => ss.mirror(2, false)), act('my', 'Top to bottom', () => ss.mirror(1, false)),
          act('mxc', 'East to west, keeping the original', () => ss.mirror(0, true)), act('mzc', 'North to south, keeping the original', () => ss.mirror(2, true)),
        ], 'model.mirror'),
        ...(any ? [transform] : []),
        act('flip', 'Flip to face the other way', () => ss.flip(), { disabled: any ? undefined : 'Select something first' }),
        act('back', 'Give them a back (two-sided)', () => ss.twoSided(), { disabled: any ? undefined : 'Select something first' }),
        act('mergeflat', 'Merge into flat faces (fewer triangles)', () => ss.mergeFlat(), { icon: 'model.merge', disabled: any ? undefined : 'Select the triangles of a flat face first' }),
        act('split', 'Split each in four', () => ss.split(), { icon: 'model.split', disabled: any ? undefined : 'Select something first' }),
        ...(tri ? [act('sep', `Make it an object of its own  (${mod('G', true)})`, () => ss.separate(), { icon: 'model.objects' })] : []),
        ...(s.osel.length > 1 ? [act('join', 'Join into one object', () => ss.join(), { icon: 'model.merge' })] : []),
        act('cutin', 'Cut lines into', () => ss.cutLines(), { icon: 'model.cutIn', disabled: objs || o ? undefined : 'Select an object of lines and the object to cut' }),
        ...(objs ? [act('hide', 'Hide', () => ss.setHidden(s.osel, true), { icon: 'model.eyeOff' })] : []),
        act('del', 'Delete', () => ss.del(), { icon: 'model.delete', destructive: true, disabled: any ? undefined : 'Select something first' }),
      ] });
      if (any) sections.push({ id: 'look', items: [sub('mat', 'Material', [
        act('hand', `In hand: ${labelOf(t.look)}`, () => ss.applyLook(t.look)),
        ...looks.slice(0, 24).map((n, i) => act(`m${i}`, `${labelOf(n)}  ${specOf(n).colour}`, () => ss.applyLook(n))),
      ], 'model.paint')] });
    }
    sections.push({ id: 'select', items: [sub('select-m', 'Select', [
      ...PICKS.map((p, i) => radio(`p-${p}`, `A click takes: ${PICK_NAMES[p][0]}  (${i + 1})`, t.pick === p, () => setTk({ pick: p, tool: 'select' }))),
      act('all', `All  (${mod('A')})`, () => ss.selectAll()), act('none', 'None  (Esc)', () => ss.selectNone()), act('inv', `Invert  (${mod('I')})`, () => ss.invert()),
    ])] });
    // (the Objects list's tools, on what is selected, and what the host draws round the objects)
    const ot = s.doc ? objTools(s.doc, ss) : null, okeys = s.osel.length ? s.osel.filter((k) => s.doc?.objs[k]) : s.active && s.doc?.objs[s.active] ? [s.active] : [];
    const none = okeys.length ? undefined : 'Select an object first';
    if (ot) sections.push({ id: 'objs', items: [sub('objs-m', 'Objects', [
      act('o-scroll', 'Scroll to it in the list', () => ot.scrollTo(okeys[0]), { icon: 'model.scroll', disabled: none }),
      act('o-view', 'View  (F)', () => ot.view(okeys), { icon: 'model.frame', disabled: none }),
      act('o-iso', ot.isolatedOn(okeys) ? 'Show all again' : 'Isolate', () => ot.isolate(okeys), { icon: 'model.alone', disabled: none }),
      act('o-hide', okeys.length && okeys.every((k) => s.doc!.objs[k].hidden) ? 'Show' : 'Hide', () => ot.hideOrShow(okeys), { icon: 'model.eyeOff', disabled: none }),
      act('o-all', 'Show all', () => ot.showAll(), { icon: 'model.eye', disabled: ot.nHidden ? undefined : 'Every object is shown' }),
      ...(okeys.length ? [sub('o-fade', 'Opacity', fadeItems(okeys), 'model.through')] : []),
      act('o-add', 'Add a model…', () => openAddModel(ss), { icon: 'model.addModel' }),
      ...(hosted?.scenery ?? []).map((x) => chk(`o-sc-${x.id}`, x.label, x.shown(), () => x.show(!x.shown()))),
      ...(s.doc ? layerItems(s.doc, ss, okeys, ot.withRows) : []),
    ], 'model.objects')] });
    sections.push({ id: 'view', items: [sub('view-m', 'View', [
      radio('v-f', 'Materials', t.view === 'finish', () => setTk({ view: 'finish' })), radio('v-o', 'Objects in colours', t.view === 'objects', () => setTk({ view: 'objects' })),
      radio('v-p', 'Plain', t.view === 'plain', () => setTk({ view: 'plain' })),
      chk('wire', 'Mesh  (W)', t.wire, () => setTk({ wire: !t.wire })), chk('thr', 'See through  (X)', t.through, () => setTk({ through: !t.through })),
      chk('alone', 'Only the object worked in', t.alone, () => setTk({ alone: !t.alone })),
      act('frame', 'Frame the selection  (F)', frameSel),
    ])] });
    openMenuAt(sections, { x: cx, y: cy }, { pointer: { x: cx, y: cy }, ray: new Ray(), selection: [], tool: 'select', hit: null });
  };
  // (the game's view: the editor opens its own menu as the right button comes up; this one takes its place)
  useEffect(() => {
    if (!world) return;
    let at: { x: number; y: number } | null = null;
    const c = host().canvas;
    const pd = (e: PointerEvent) => { at = e.button === 2 ? { x: e.clientX, y: e.clientY } : null; };
    const pu = (e: PointerEvent) => {
      const a = at;
      at = null;
      if (!a || e.button !== 2 || e.target !== c || Math.hypot(e.clientX - a.x, e.clientY - a.y) >= 5) return;
      openMenu({ x: e.clientX - viewRect.x, y: e.clientY - viewRect.y }, e.clientX, e.clientY);
    };
    const mv = (e: PointerEvent) => { if (e.buttons === 0 && e.target === c) kit?.session.move({ x: e.clientX - viewRect.x, y: e.clientY - viewRect.y }, modsOf(e)); };
    const out = () => kit?.session.leave();
    c.addEventListener('pointerdown', pd);
    addEventListener('pointerup', pu);
    c.addEventListener('pointermove', mv);
    c.addEventListener('pointerleave', out);
    return () => { c.removeEventListener('pointerdown', pd); removeEventListener('pointerup', pu); c.removeEventListener('pointermove', mv); c.removeEventListener('pointerleave', out); };
  });

  // the cursor, and in the game the editor's own tool under ours (its camera tools are ours)
  const cursor = cursorOf(tk.tool);
  useEffect(() => {
    if (!world) return;
    const s = useEditor.getState();
    if (tk.tool === 'orbit' || tk.tool === 'pan') s.setCameraMode(tk.tool); else s.setTool('select');
  }, [world, tk.tool, tk.prim]);
  // (Kobina, 30 Nov 2026: "tools don't show their cursors when active, unless you use them". Each tool's cursor picture
  // loaded as the window opens: one shown before its picture has loaded shows the fallback until the pointer next moves
  // or presses. And the cursor kept on the view's canvas itself, with its importance: the game's camera clears the
  // canvas's cursor at each release, and its editor at each change of its state, so it is put back as the pointer comes
  // onto the canvas, moves over it or lets go)
  useEffect(() => {
    const keep = ALL_TOOLS.map((t) => /url\("([^"]+)"\)/.exec(cursorOf(t.id))?.[1]).filter((u): u is string => !!u).map((u) => { const im = new Image(); im.src = u; return im; });
    return () => { keep.length = 0; };
  }, []);
  const canvas = world ? host().canvas : kit?.studio?.canvas ?? null;
  useEffect(() => {
    const c = canvas;
    if (!c) return;
    const was = c.style.getPropertyValue('cursor'), wasP = c.style.getPropertyPriority('cursor');
    c.style.setProperty('cursor', cursor, 'important');
    const want = c.style.getPropertyValue('cursor');
    const put = () => { if (c.style.getPropertyValue('cursor') !== want || c.style.getPropertyPriority('cursor') !== 'important') c.style.setProperty('cursor', cursor, 'important'); };
    for (const t of ['pointerenter', 'pointermove', 'pointerup'] as const) c.addEventListener(t, put);
    addEventListener('pointerup', put);
    return () => {
      for (const t of ['pointerenter', 'pointermove', 'pointerup'] as const) c.removeEventListener(t, put);
      removeEventListener('pointerup', put);
      if (world) c.style.setProperty('cursor', was, wasP); else c.style.removeProperty('cursor');
    };
  }, [world, canvas, cursor]);
  // (in its blocks: the game's own view laid where the window's view is, and drawn when something in it moved; a slow
  // beat besides, for blocks still arriving)
  useEffect(() => {
    if (!world || !box.current) return;
    const el = box.current, body = document.body;
    body.classList.add('model-world');
    const fit = () => {
      const r = el.getBoundingClientRect();
      body.style.setProperty('--mdl-x', `${r.left}px`); body.style.setProperty('--mdl-y', `${r.top}px`);
      body.style.setProperty('--mdl-w', `${r.width}px`); body.style.setProperty('--mdl-h', `${r.height}px`);
      host().resize();
      host().holdDraw(4);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    addEventListener('resize', fit);
    const busy = (e: Event) => host().holdDraw(e.type === 'pointermove' && !(e as PointerEvent).buttons ? 2 : 45);
    const kinds = ['pointerdown', 'pointermove', 'pointerup', 'wheel', 'keydown', 'keyup'] as const;
    for (const k of kinds) addEventListener(k, busy, { capture: true, passive: true });
    const beat = window.setInterval(() => host().holdDraw(1), 250);
    return () => {
      ro.disconnect(); removeEventListener('resize', fit); window.clearInterval(beat);
      for (const k of kinds) removeEventListener(k, busy, { capture: true });
      body.classList.remove('model-world');
      for (const v of ['--mdl-x', '--mdl-y', '--mdl-w', '--mdl-h']) body.style.removeProperty(v);
      host().resize();
    };
  }, [world]);

  // ---- the view gizmo over the window's camera
  const gizmo = useMemo<ViewGizmoDriver | null>(() => {
    const st = kit?.studio;
    if (!st) return null;
    const titles: Record<GizmoKey, string> = { 'x+': 'From the east', 'x-': 'From the west', 'y+': 'From above', 'y-': 'From below', 'z+': 'From the south', 'z-': 'From the north', home: 'The whole model' };
    return {
      titles,
      axes: (out: Quaternion) => out.copy(st.camera.quaternion).invert(),
      frames: (cb) => { let id = 0, last = performance.now(); const f = (now: number) => { cb(Math.min(0.1, (now - last) / 1000)); last = now; id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); },
      drag: (dx, dy) => st.orbit(dx, dy),
      look: (key) => st.look(key),
    };
  }, [kit]);

  const ss = kit?.session ?? null;
  // (in the game A is the camera's: the vertices' tool has its button only)
  const named = (x: T) => (world && x.id === 'vsel' ? x.label.replace(/ \(A\)$/, '') : x.label);
  const toolButton = (x: T) => (
    <button key={x.id} type="button" className={`tool ${tk.tool === x.id ? 'tool-active' : ''}`} title={x.hint ? `${named(x)}: ${x.hint}` : named(x)} aria-label={named(x)} aria-pressed={tk.tool === x.id} onClick={() => ss?.setTool(x.id)}>
      <Icon name={x.icon} />
    </button>
  );
  // (an asset's model goes on as it is, in the studio or in the game: it may have no file yet)
  const switchTo = (where: ModelOpen['where'], level = open.level) => (open.kind === 'asset' ? switchAsset(where) : leave(() => openModel(open.id, where, level)));
  const zones = tk.zones, setZones = (z: Zones) => setTk({ zones: z });
  // (Remesh in hand: its tab shown, and what it would work on read into the remesher as the selection changes)
  const rmSel = useModel((s) => `${s.active}|${s.sel.length}|${s.sel[0]}|${s.osel.join()}`), rmPreview = useRemesh((r) => r.preview);
  useEffect(() => {
    if (tk.tool !== 'remesh') return;
    const z = soundZones(useModel.getState().tk.zones), zone = ZONE_IDS.find((k) => z.tabs[k].includes('remesh'));
    if (zone && z.on[zone] !== 'remesh') setTk({ zones: { ...z, on: { ...z.on, [zone]: 'remesh' } } });
  }, [tk.tool]);
  useEffect(() => { if (tk.tool === 'remesh' && ss && doc) ss.remeshLoad(); }, [tk.tool, ss, doc, rmSel]);
  useEffect(() => () => disposeRemesh(), []);
  const tabs: Record<string, ReactNode> = {
    objects: doc && ss ? <Objects doc={doc} ss={ss} scenery={hosted?.scenery ?? NO_SCENERY} /> : null,
    edit: <EditTab doc={doc} ss={ss} />,
    material: doc && ss ? <MaterialTab doc={doc} ss={ss} /> : null,
    remesh: <RemeshTab ss={ss} />,
    model: entry ? <ModelTab doc={doc} open={open} entry={entry} onLevel={(lv) => switchTo(open.where, lv)} onWhere={(w) => switchTo(w)} onAssets={() => setAdding(true)} />
      : open.kind === 'asset' ? <AssetTab open={open} onWhere={(w) => switchTo(w)} onSave={() => void save()} /> : null,
    ...Object.fromEntries(Object.entries(hosted?.tabs ?? {}).map(([k, t]) => [k, t.render()])),
  };
  const VIEWS: [ViewMode, string, string][] = [
    ['finish', 'textured', world ? 'Textured: its materials, as the game draws them' : 'Textured: its materials (colour, roughness, metal, glass; the finishes\' patterns show in its blocks)'],
    ['plain', 'white', 'Clay: the shape alone, plain'], ['normals', 'normals', 'Normals: coloured by which way its surfaces face'],
  ];
  const hint = tk.tool === 'select' ? `click selects · ${ADD_KEY}-click adds or takes out · drag a box · right-drag turns the view · wheel zooms` : tk.tool === 'move' || tk.tool === 'rotate' ? 'drag turns the view · right-drag moves it across · wheel zooms · F frames the selection' : ALL_TOOLS.find((x) => x.id === tk.tool)?.hint || 'drag turns the view · wheel zooms · F frames the selection';
  const nSel = useModel((s) => (s.osel.length ? s.osel.length : s.sel.length + s.vsel.length + s.esel.length)), nPast = useModel((s) => s.past.length);

  return (
    <div className={`fmod veh-win clay mdl-win mdl-v2 ${world ? 'mdl-world' : ''}`} role="dialog" aria-modal="true" aria-label="Model editor">
      <header className="mdl-top">
        <div className="mdl-top-l">
          <h2 className="mdl-title"><Icon name="model.objects" size={16} /> {open.title}
            <span className="mdl-file" title={hosted ? 'The file in hand' : 'The file in hand (Model, in the tabs, has its far version and what cars hit)'}>{hosted ? open.stem : `${open.stem}.glb`}</span></h2>
          <span className="mdl-sep" />
          <button type="button" className={`tool wide ${dirty ? 'tool-active' : ''}`} disabled={!dirty || busy} onClick={() => void save()}
            title={dirty ? (hosted?.saveHint ? `Save (${mod('S')}): ${hosted.saveHint}` : `Save (${mod('S')}): the model's file is written, and the game draws it`) : 'Saved: every change is kept'}><Icon name="save" /> {busy ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
          <History />
          {/* (a landmark or a host's document: a copy of it into the asset library; an asset's model is added by Save) */}
          {open.kind !== 'asset' && <button type="button" className="tool" title="Add to the assets: a copy of the model as it is now, whole, in the asset library (Imported), to place anywhere" aria-label="Add to the assets" disabled={!doc} onClick={() => setAdding(true)}><Icon name="model.toAssets" /></button>}
        </div>
        <div className="mdl-top-m">
          <div className="veh-options mdl-options"><Options ss={ss} /></div>
          <span className="mdl-sep" />
          <KeysBar />
          <span className="mdl-sep" />
          <div className="mdl-cam" role="toolbar" aria-label="Camera">
            {CAM_TOOLS.map(toolButton)}
            <button type="button" className="tool" title="Frame the selection, or the model (F)" aria-label="Frame the selection" onClick={frameSel}><Icon name="model.alone" /></button>
            {kit?.studio && <button type="button" className="tool" title="The whole model, as it opened (0)" aria-label="The whole model" onClick={() => kit.studio?.home()}><Icon name="model.home" /></button>}
          </div>
        </div>
        <div className="mdl-top-r">
          <button type="button" className="tool" title="Help (?)" aria-label="Help" onClick={() => setHelp(true)}><Icon name="model.help" /></button>
          <button type="button" className="tool mdl-close" title="Close (Esc)" aria-label="Close" onClick={tryClose}><Icon name="x" size={18} /></button>
        </div>
      </header>

      <div className="mdl-work">
        <Rail side="l" zones={zones} set={setZones} />
        <Column side="l" zones={zones} set={setZones} tabs={tabs} />
        <main className={`mdl-view ${world ? '' : 'veh-editing'}`} ref={box} style={world ? undefined : { cursor }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onPointerLeave={() => { if (!world) ss?.leave(); }} onWheel={wheel} onDoubleClick={(e) => { if (e.target === kit?.studio?.canvas) { kit.studio.settle(); ss?.double(local(e)); } }} onContextMenu={(e) => e.preventDefault()}>
          {loading && <div className="fmod-wait">{loading}</div>}
          {kit && <Marks stage={kit.stage} />}
          {/* (the view gizmo, the game's own in the game; an Alt-click on a ball locks moves to its axis) */}
          {(gizmo || world) && <ViewGizmo driver={gizmo ?? undefined} locked={tk.lock} onLock={(a) => ss?.toggleLock(a)} />}
          {kit && <RotOrigin stage={kit.stage} />}
          {rmPreview && tk.tool === 'remesh' && <RemeshPreview />}
          <div className={`veh-glass veh-toolbar mdl-toolbox ${rmPreview && tk.tool === 'remesh' ? 'mdl-off' : ''}`} role="toolbar" aria-label="Tools" aria-disabled={rmPreview && tk.tool === 'remesh'}
            title={rmPreview && tk.tool === 'remesh' ? 'The tools wait while the remesh preview is open: close it (its ×, the Preview switch, or Esc) to use them' : undefined} onPointerDown={(e) => e.stopPropagation()}>
            <div className="veh-tool-group">{TRANSFORM_TOOLS.map((x) => toolButton({ id: x.id as Tool, icon: x.id, label: x.label, hint: '' }))}</div>
            <div className="veh-tool-group">{PATH_TOOLS.map(toolButton)}</div>
            <div className="veh-tool-group">
              <ToolGroup tools={[...SHAPE_TOOLS, ...CURVE_TOOLS]} face={SHAPES.has(tk.tool) ? tk.tool : tk.shape} on={SHAPES.has(tk.tool)} title="Shapes" onPick={(x) => ss?.setTool(x as Tool)} />
              {FACE_TOOLS.map(toolButton)}
            </div>
            <div className="veh-tool-group">
              <ToolGroup tools={PRIMITIVES.map((p) => ({ id: p.id, icon: p.icon, label: p.name, hint: p.hint }))} face={tk.prim} on={tk.tool === 'add'} title="Add a shape (G)" onPick={(x) => { setTk({ prim: x as typeof tk.prim }); ss?.setTool('add'); }} />
              {BRUSH_TOOLS.map(toolButton)}
            </div>
            <div className="veh-tool-group">{FIX_TOOLS.map(toolButton)}</div>
            <div className="veh-tool-group">
              <ToolGroup tools={BRUSHES.map((b) => ({ id: b.id, icon: b.icon, label: `${b.name} (⇧${b.key.toUpperCase()})`, hint: b.hint }))} face={tk.brush} on={tk.tool === 'sculpt'} title="Sculpt (Q)" onPick={(x) => { setTk({ brush: x as Brush }); ss?.setTool('sculpt'); }} />
            </div>
          </div>
        </main>
        <Column side="r" zones={zones} set={setZones} tabs={tabs} />
        <Rail side="r" zones={zones} set={setZones} />
      </div>

      <footer className="statusbar mdl-foot">
        {!hosted && <span className="view-modes mdl-where" role="radiogroup" aria-label="Where the model is shown">
          <button type="button" role="radio" aria-checked={!world} className={`status-tool-btn status-tool-wide ${!world ? 'on' : ''}`} title="The model alone, in a studio" onClick={() => world && switchTo('window')}><Icon name="model.window" size={13} /><span className="status-tool-label">Studio</span></button>
          <button type="button" role="radio" aria-checked={world} className={`status-tool-btn status-tool-wide ${world ? 'on' : ''}`} title="Where it stands: its blocks of the city round it, drawn by the game's own materials and light" onClick={() => !world && switchTo('world')}><Icon name="model.world" size={13} /><span className="status-tool-label">In the game</span></button>
        </span>}
        <span className="status-stats">
          {doc && <Count doc={doc} />}
          {doc && <span title="Objects"><Icon name="model.objects" size={13} /> <b>{doc.order.length}</b></span>}
          <span title="Selected"><Icon name="select" size={13} /> <b>{nSel.toLocaleString()}</b></span>
          <span title="History: the steps undo can take back"><Icon name="delta" size={12} /> <b>{nPast}</b></span>
          {dirty && <span title={`Changes not saved yet (${mod('S')} saves)`}><Icon name="unsaved" size={13} /> <b style={{ color: 'var(--warn)' }}>not saved</b></span>}
        </span>
        {status && <span className="status-msg" title={status}>{status}</span>}
        <span className="push-right" title={hint}>{hint}</span>
        {world && <span className="mdl-worldfade" title="The game round the model: faded toward a backdrop, the model drawn over it, so what the city's surfaces hide (under the ground, inside walls) shows. 100%: the game as it is">
          <ScrubField variant="bar" history={false} label="Game" value={Math.round(tk.worldFade * 100)} min={0} max={100} step={5} precision={0} suffix="%"
            hint="How much of the game shows round the model (drag, or type)" onChange={(n) => setTk({ worldFade: Math.min(1, Math.max(0, n / 100)) })} /></span>}
        <span className="gamectl" role="toolbar" aria-label="How the polygons are shown">
          <button type="button" className={`status-tool-btn ${tk.wire ? 'on' : ''}`} aria-pressed={tk.wire} title={`Mesh${world ? '' : ' (W)'}: every triangle's edges on the object worked in (off: its faces' edges, while an edge tool is in hand)`} onClick={() => setTk({ wire: !tk.wire })}><Icon name="model.mesh" size={14} /></button>
          <button type="button" className={`status-tool-btn ${tk.through ? 'on' : ''}`} aria-pressed={tk.through} title={`See through${world ? '' : ' (X)'}: edges and vertices behind the faces facing you shown too`} onClick={() => setTk({ through: !tk.through })}><Icon name="model.through" size={14} /></button>
          <button type="button" className={`status-tool-btn ${tk.alone ? 'on' : ''}`} aria-pressed={tk.alone} title="Only the object worked in is drawn" onClick={() => setTk({ alone: !tk.alone })}><Icon name="model.alone" size={14} /></button>
          <button type="button" className={`status-tool-btn ${tk.view === 'objects' ? 'on' : ''}`} aria-pressed={tk.view === 'objects'} title="Each object in a colour of its own" onClick={() => setTk({ view: tk.view === 'objects' ? 'finish' : 'objects' })}><Icon name="model.objects" size={14} /></button>
          <span className="view-modes" role="radiogroup" aria-label="View mode">
            {VIEWS.map(([v, ball, title]) => (
              <button key={v} type="button" role="radio" aria-checked={tk.view === v} aria-label={title} title={title} className={`view-mode ${tk.view === v ? 'on' : ''}`} onClick={() => setTk({ view: v })}><i className={`view-ball ${ball}`} aria-hidden="true" /></button>
            ))}
          </span>
        </span>
      </footer>

      {help && <Help world={world} onClose={() => setHelp(false)} />}
      <AddModel hosted={hosted} />
      {adding && <AddToAssets title={open.title} onClose={() => setAdding(false)} />}
      {asking && (
        <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setAsking(null); }}>
          <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label="Changes not saved">
            <h3>Save the changes?</h3>
            <p>{open.title} has changes that are not saved{hosted ? '' : ': the game does not have them yet'}.</p>
            <div className="veh-ask-btns">
              <button type="button" className="veh-ask-main" autoFocus onClick={() => { const then = asking; setAsking(null); void saveModel().then((ok) => { if (ok) then(); }); }}>Save</button>
              <button type="button" onClick={() => { const then = asking; setAsking(null); then(); }}>Leave without saving</button>
              <button type="button" onClick={() => setAsking(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- undo and redo, with their lists (as the main editor's: src/editor/ui/HistoryMenu.tsx, over this editor's own steps)
function History() {
  const past = useModel((s) => s.past), future = useModel((s) => s.future);
  const [openList, setOpen] = useState<'undo' | 'redo' | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  useDismissOnOutside(openList !== null, ref, () => setOpen(null));
  const pair = (which: 'undo' | 'redo') => {
    const list = which === 'undo' ? [...past].reverse() : future, next = list[0], verb = which === 'undo' ? 'Undo' : 'Redo';
    const go = (n: number) => { for (let i = 0; i < n; i++) (which === 'undo' ? useModel.getState().undo : useModel.getState().redo)(); };
    return (
      <span className="hist-pair">
        <button type="button" className={`tool${list.length ? '' : ' tool-off'}`} aria-disabled={!list.length} title={next ? `${verb}: ${next.label} (${which === 'undo' ? mod('Z') : mod('Z', true)})` : `Nothing to ${which}`} onClick={() => go(1)}><Icon name={which} /></button>
        <button type="button" className={`tool hist-chev${openList === which ? ' on' : ''}`} aria-label={`${verb} history`} disabled={!list.length} onClick={() => setOpen(openList === which ? null : which)}><Icon name="chevronDown" size={12} strokeWidth={2.5} /></button>
        {openList === which && (
          <div className="hist-list veh-glass mdl-hist" role="menu">
            {list.slice(0, 40).map((x, i) => <button key={i} type="button" role="menuitem" className="hist-row" onClick={() => { go(i + 1); setOpen(null); }}>{x.label}</button>)}
          </div>
        )}
      </span>
    );
  };
  return <div ref={ref} className="hist">{pair('undo')}{pair('redo')}</div>;
}

function Count({ doc }: { doc: Doc }) {
  const was = useModel((s) => s.tris0), n = useMemo(() => docTris(doc), [doc]), d = n - was;
  return <span title="Triangles: every one is drawn in the view and again in the shadow passes, so fewer is faster (after it: more or fewer than when the model opened)"><Icon name="model.mesh" size={13} /> <b>{n.toLocaleString()}</b>{d ? <b className={d > 0 ? 'mdl-up' : 'mdl-down'}>{d > 0 ? '+' : '−'}{Math.abs(d).toLocaleString()}</b> : null}</span>;
}

// ---- a button for several tools (the car editor's: a click takes the one on its face, a long press lists them)
function ToolGroup({ tools, face, on, title, onPick }: { tools: { id: string; icon: string; label: string; hint: string }[]; face: string; on: boolean; title: string; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null), timer = useRef<number | null>(null), long = useRef(false);
  useDismissOnOutside(open, wrap, () => setOpen(false));
  const cur = tools.find((x) => x.id === face) ?? tools[0];
  const endPress = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  return (
    <div className="tool-group-btn veh-group" ref={wrap}>
      <button type="button" className={`tool ${on ? 'tool-active' : ''}`} title={`${cur.label}: ${cur.hint} · ${title} (hold for more)`} aria-label={cur.label} aria-pressed={on} aria-haspopup="menu" aria-expanded={open}
        onPointerDown={() => { long.current = false; endPress(); timer.current = window.setTimeout(() => { long.current = true; setOpen(true); }, 350); }}
        onPointerUp={endPress} onPointerLeave={endPress} onClick={() => { if (!long.current) onPick(cur.id); }} onContextMenu={(e) => { e.preventDefault(); setOpen(true); }}>
        <Icon name={cur.icon} />
      </button>
      <span className="tgb-tri" title={`${title}: all of them`} onClick={(e) => { e.stopPropagation(); setOpen(!open); }} />
      {open && (
        <div className="tgb-flyout veh-glass" role="menu" aria-label={title}>
          {tools.map((x) => (
            <button key={x.id} type="button" role="menuitemradio" aria-checked={x.id === cur.id} className={`tgb-item ${x.id === cur.id ? 'tgb-item-on' : ''}`} title={x.hint} onClick={() => { onPick(x.id); setOpen(false); }}>
              <Icon name={x.icon} /><span>{x.label.replace(/ \(.*$/, '')}</span><kbd className="veh-group-key">{/\((.+?)\)/.exec(x.label)?.[1]}</kbd>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ---- the options of the tool in hand
// ---- the keys: the editor's own, or Blender's (G, R, S with X, Y, Z; proportional editing with O; E, F, M...)
const FALLS: [ToolSettings['propFall'], string][] = [['smooth', 'Smooth'], ['sphere', 'Sphere'], ['root', 'Root'], ['linear', 'Linear'], ['sharp', 'Sharp'], ['constant', 'Constant']];
function KeysBar() {
  const t = useModel((s) => s.tk), setTk = useModel((s) => s.setTk);
  // (the reach and the falloff styled as the Options' fields are)
  return (
    <div className="veh-options mdl-options" role="group" aria-label="Keys">
      <div className="fmod-tools veh-path-pick">
        {(['clay', 'blender'] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={t.keys === k} className={t.keys === k ? 'on' : ''}
          title={k === 'clay' ? `Keys: the editor's own (M, R, S tools, L line...), with Blender's tools on keys of their own: M, R, S again move, turn, stretch with the pointer; Alt+E extrude; Alt+F fill; Alt+M merge; Alt+S fatten; ⇧O proportional; ${mod('L')} linked; ${mod('M')} mirror; Alt+H hide (all in the Help, ?)` : 'Keys: Blender\'s edit mode. G R S move, turn, stretch (then X Y Z to lock, twice for its own axes, Shift for a plane, figures typed); O proportional; E extrude; F fill; M merge; Alt+M by distance; L, Ctrl+L linked; Alt+S fatten; Ctrl+M mirror; H hide'}
          onClick={() => setTk({ keys: k })}>{k === 'clay' ? 'Clay' : 'Blender'}</button>)}
        <button type="button" className={t.prop ? 'on' : ''} aria-pressed={t.prop} title={`Proportional editing (${t.keys === 'blender' ? 'O' : '⇧O'}): in a move with the keys (${t.keys === 'blender' ? 'G, R, S' : 'M, R, S again'}), what is round the selection follows, fading over its reach (the wheel while moving)`} onClick={() => setTk({ prop: !t.prop })}>Proportional</button>
      </div>
      {t.prop && <label title="How far proportional editing reaches, in mm (the wheel, or Page Up and Down, while moving)"><span>Reach</span>
        <input type="number" min={1} max={2000} step={1} value={Math.round(t.propR * 1000)} onChange={(e) => { const v = Number(e.target.value); if (v > 0) setTk({ propR: v / 1000 }); }} style={{ width: 52 }} aria-label="Reach (mm)" /></label>}
      {t.prop && <label title="Falloff: how a move fades over the reach">
        <select value={t.propFall} onChange={(e) => setTk({ propFall: e.target.value as ToolSettings['propFall'] })} aria-label="Falloff">{FALLS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>}
    </div>
  );
}

function Options({ ss }: { ss: Session | null }) {
  const t = useModel((s) => s.tk), setTk = useModel((s) => s.setTk), L = useLive();
  // (what Remesh would take changes with the selection, and the Offset tool with edges selected)
  useModel((s) => s.sel.length + s.osel.length * 1e7 + (s.esel.length ? 0.5 : 0));
  // (and whether a shape just drawn can still be shaped, with the document)
  useModel((s) => s.doc);
  void L.tick;
  const grid = (
    <label title="Moves, drawn shapes, pushes and slices stop on a grid of this size"><span>Grid</span>
      <select value={String(t.grid)} onChange={(e) => setTk({ grid: Number(e.target.value) })} aria-label="Grid">{GRIDS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
  );
  const measure = (what: string) => <span className={`veh-measure ${L.typed ? 'typed' : ''}`} title="The measurement: type one (metres; or 250mm, 30cm) and press Enter">{L.typed || L.label || what}</span>;
  // (what a click takes, Select's (1 to 5), and what a click on vertices and edges takes, A's (1 to 3; with Move, Turn
  // and Stretch, whose click is Select's and whose Alt-click A's, Alt and 1 to 3))
  const picks = (more: string) => (
    <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="What a click selects">
      {PICKS.map((p, k) => <button key={p} type="button" role="radio" aria-checked={t.pick === p} className={t.pick === p ? 'on' : ''} title={`${PICK_NAMES[p][1]} (${k + 1}).${more}`} onClick={() => setTk({ pick: p })}>{PICK_NAMES[p][0]}</button>)}
    </div>
  );
  const PATH_TIPS: Record<ToolSettings['path'], [string, string]> = { both: ['Both', 'A click takes the vertex or the edge nearest it; a box, the vertices in it'], verts: ['Vertices', 'Vertices only'], edges: ['Edges', 'Edges only (a box: those wholly in it)'] };
  const paths = (alt: boolean) => (
    <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label={alt ? 'What an Alt-click selects' : 'What a click selects'}>
      {alt && <span className="veh-hint" title={`Hold Alt: the vertices and edges shown; a click takes one, a drag a box of them, Shift or ${ADD_KEY} adds. Let go of Alt and the gizmo moves them`}>Alt</span>}
      {PATHS.map((k, i) => <button key={k} type="button" role="radio" aria-checked={t.path === k} className={t.path === k ? 'on' : ''} title={`${PATH_TIPS[k][1]} (${alt ? 'Alt+' : ''}${i + 1})${alt ? '' : '. A again cycles them.'}`} onClick={() => setTk({ path: k })}>{PATH_TIPS[k][0]}</button>)}
    </div>
  );
  // (the axis lock: Alt+X, Y, Z, or an Alt-click on the view gizmo's ball; Kobina, 15 Dec 2026)
  const lockPick = (
    <div className="fmod-tools veh-path-pick mdl-lock-pick" role="radiogroup" aria-label="Axis lock">
      <span className="veh-hint" title="Lock to one axis: the gizmo shows that axis alone, and the keys' moves, the Line tool and the rotation origin keep to it. Alt+X, Alt+Y, Alt+Z, or Alt-click a ball of the view gizmo, turn it on and off">Lock</span>
      {(['X', 'Y', 'Z'] as const).map((n, a) => <button key={n} type="button" role="radio" aria-checked={t.lock === a} className={`ax${a} ${t.lock === a ? 'on' : ''}`}
        title={`${t.lock === a ? 'Locked to' : 'Lock to'} ${n} (${['east-west', 'up and down', 'north-south'][a]}) · Alt+${n}`} onClick={() => ss?.toggleLock(a as 0 | 1 | 2)}>{n}</button>)}
    </div>
  );
  if (t.tool === 'select') return picks(' V again cycles them.');
  if (CAGES.has(t.tool)) return (<>
    {picks('')}
    <span className="veh-hint" title={t.tool === 'skew' ? 'A yellow corner dragged goes along the one of its edges the drag goes most, an edge\'s middle slides the edge along itself, a face\'s square slides the face along itself, the box and the selection leaning; Alt: the opposite one the other way, about the middle; Shift: one way only. Esc puts it back' : 'A yellow corner dragged anywhere (across the view) pulls the box out of true, an edge\'s middle moves its two corners, a face\'s square its four; Alt: the opposite corner, edge or face the other way, about the middle; Shift: one way only. Esc puts it back'}>
      {t.tool === 'skew' ? 'Drag a corner, an edge or a face along the box · Alt: about the middle · Shift: one way' : 'Drag a corner, an edge or a face · Alt: about the middle · Shift: one way'}</span>
  </>);
  if (t.tool === 'scale') return (<>
    {lockPick}
    <label title="Off: what joins the faces moved stretches after them (a wall pulled out takes its neighbours' edges with it). On: they come away from what they were joined to"><input type="checkbox" checked={t.apart} onChange={(e) => setTk({ apart: e.target.checked })} /><span>Lift off</span></label>
    {grid}
    {picks('')}
    <span className="veh-hint" title="A handle dragged stretches the selection from the side opposite it, which stays where it is; with Alt held, from the middle, both sides at once. The cube in the middle: every way, from the middle">Alt: from the middle</span>
  </>);
  if (gizmoMode(t.tool)) return (<>
    {lockPick}
    {t.tool === 'rotate' && <RotOriginReset ss={ss} />}
    <label title="Off: what joins the faces moved stretches after them (a wall pulled out takes its neighbours' edges with it). On: they come away from what they were joined to"><input type="checkbox" checked={t.apart} onChange={(e) => setTk({ apart: e.target.checked })} /><span>Lift off</span></label>
    {grid}
    {/* (Alt held: A's ways, what it takes now; else Select's, and A's in hand named) */}
    {L.points ? paths(true) : <>{picks(' Alt and 1 to 3: what an Alt-click takes.')}
      <span className="veh-hint" title={`Hold Alt: the vertices and edges shown; a click takes one, a drag a box of them, Shift or ${ADD_KEY} adds; Alt+1, 2, 3: both, vertices, edges. Let go of Alt and the gizmo moves them`}>Alt: {PATH_TIPS[t.path][0]}</span></>}
  </>);
  if (t.tool === 'vsel') return paths(false);
  if (SHAPES.has(t.tool)) return (<>
    {t.tool !== 'rect' && (
      <ScrubField variant="bar" history={false} label="Sides" value={t.tool === 'poly' ? t.sides : t.segs} min={3} max={t.tool === 'poly' ? 32 : 96} step={1} precision={0}
        hint={t.tool === 'poly' ? 'How many sides the polygon has; type 8s while drawing' : 'How many sides a whole round has; type 32s while drawing'} onChange={(n) => setTk(t.tool === 'poly' ? { sides: Math.round(n) } : { segs: Math.round(n) })} />
    )}
    {(t.tool === 'rect' || t.tool === 'poly') && <>
      <label title="The shape's corners: as drawn; rounded (an arc meeting both sides); scooped (a quarter cut out about the corner); cut (a straight cut across it)"><span>Corners</span>
        <select value={t.corner} onChange={(e) => setTk({ corner: e.target.value as typeof t.corner })} aria-label="Corners">
          <option value="sharp">Sharp</option><option value="round">Rounded</option><option value="scallop">Scooped</option><option value="chamfer">Cut</option>
        </select></label>
      {t.corner !== 'sharp' && <ScrubField variant="bar" history={false} label="By" suffix=" m" value={t.cornerR} min={0.01} max={20} step={0.01} precision={2} hint="How far each corner is shaped back along its sides (half the shorter side at most)" onChange={(v) => setTk({ cornerR: v })} />}
      {ss?.shapeLive && <span className="veh-hint" title="Until you do something else, Corners and By change the shape you just drew (the same undo step)">shapes the one just drawn</span>}
    </>}
    {measure(t.tool === 'poly' ? 'Radius' : t.tool === 'arc' ? 'Its ends, then its bow' : t.tool === 'spline' ? 'Point after point' : 'Sides')}{grid}
  </>);
  if (t.tool === 'push') return <>{measure('Distance')}{grid}</>;
  if (t.tool === 'inset') {
    // (edges selected: offset over the surface, and what the copies are dropped as)
    const drops = [{ id: 'cut', label: 'Cut into it', hint: 'The copies cut into the surface: its triangles made again along them, the new edges selected' }, { id: 'lines', label: 'Lines', hint: 'The copies an object of lines of their own (Cut lines into cuts them in later)' }, ...(hostNow()?.lineDrops ?? [])];
    const ride = useModel.getState().esel.length > 0;
    return <>
      <span className="veh-hint">{ride ? 'The edges selected: press, then move across them over the surface (Alt: slide them)' : 'In from the edge, or out past it · select edges first to offset them over the surface'}</span>
      {measure('How far')}
      <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="What edges offset over the surface drop as">
        <span className="veh-hint">Drop as</span>
        {drops.map((d) => <button key={d.id} type="button" role="radio" aria-checked={t.rideDrop === d.id} className={t.rideDrop === d.id ? 'on' : ''} title={d.hint ?? d.label} onClick={() => setTk({ rideDrop: d.id })}>{d.label}</button>)}
      </div>
      {grid}
    </>;
  }
  if (t.tool === 'follow') return <span className="veh-hint">Click the face to carry, then the face whose edge it goes round (edges selected first are its path)</span>;
  if (t.tool === 'zoom') return <span className="veh-hint">Drag up to come closer, down to go back</span>;
  if (t.tool === 'align') return (<>
    <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="The way they are levelled">
      {([[1, 'Height'], [0, 'East–west'], [2, 'North–south']] as const).map(([a, name]) => <button key={a} type="button" role="radio" aria-checked={t.alignAxis === a} className={t.alignAxis === a ? 'on' : ''} onClick={() => setTk({ alignAxis: a })}>{name}</button>)}
    </div>
    <button type="button" className="car-btn" title="Every vertex of the selection to the lowest of them (the least, along the way chosen)" onClick={() => ss?.align('min')}>Lowest</button>
    <button type="button" className="car-btn" title="To the middle between the lowest and the highest" onClick={() => ss?.align('mid')}>Middle</button>
    <button type="button" className="car-btn" title="To the highest of them" onClick={() => ss?.align('max')}>Highest</button>
    <button type="button" className="car-btn" title="Onto the flat through their middle, facing the way they face (whatever way that is)" onClick={() => ss?.align('flat')}>Flat</button>
    <span className="veh-hint">or click a point: its level</span>
  </>);
  if (t.tool === 'remesh') return <RemeshBar ss={ss} />;
  if (t.tool === 'sculpt') return (<>
    <label title={BRUSHES.find((b) => b.id === t.brush)?.hint}><span>Brush</span>
      <select value={t.brush} onChange={(e) => setTk({ brush: e.target.value as Brush })} aria-label="Brush">{BRUSHES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <ScrubField variant="bar" history={false} label="Size" suffix=" m" value={t.radius} min={0.02} max={50} step={0.01} precision={2} hint="How far the brush reaches ([ and ] make it smaller and larger)" onChange={(v) => setTk({ radius: v })} />
    <ScrubField variant="bar" history={false} label="Strength" value={t.strength} min={0.05} max={5} step={0.05} precision={2} hint="How much each pass of the brush does (1: about half the brush's reach a pass at its middle)" onChange={(v) => setTk({ strength: v })} />
    <button type="button" className="car-btn" title="Each triangle of the selection (or of the object worked in) split in four: a brush moves vertices, and a flat wall has few" onClick={() => ss?.moreDetail()}>More detail</button>
    <span className="veh-hint">Alt: the other way · Shift: smooth</span>
  </>);
  if (t.tool === 'measure') return <>{measure('Click two points')}</>;
  if (t.tool === 'slice') return (<>
    <div className="fmod-tools veh-path-pick" role="radiogroup" aria-label="The way the cut lies">
      {([[1, 'Level'], [0, 'Facing east'], [2, 'Facing north']] as const).map(([a, name]) => <button key={a} type="button" role="radio" aria-checked={sliceAxis === a} className={sliceAxis === a ? 'on' : ''} title={`${SLICE_NAMES[a]} (Tab turns it)`} onClick={() => setSliceAxis(a)}>{name}</button>)}
    </div>
    {measure('Where')}{grid}
  </>);
  if (t.tool === 'paint') return (<>
    <span className="veh-paint"><Chip name={t.look} /><span>{labelOf(t.look)}</span></span>
    <span className="veh-hint">Alt-click picks one up</span>
  </>);
  if (t.tool === 'add') return (<>
    <span className="veh-hint">{PRIMITIVES.find((p) => p.id === t.prim)?.name}: click where it stands, then stretch it</span>
    {t.prim !== 'box' && t.prim !== 'plane' && t.prim !== 'wedge' && t.prim !== 'stairs' && (
      <ScrubField variant="bar" history={false} label="Sides" value={t.segs} min={3} max={96} step={1} precision={0} hint="How many sides round" onChange={(n) => setTk({ segs: Math.round(n) })} />
    )}
    {grid}
  </>);
  if (t.tool === 'line') return <>{lockPick}<span className="veh-hint">Click point after point, anywhere: lines that close a loop make a face. Type a length and Enter; Esc or a double click ends it</span></>;
  if (t.tool === 'erase') return <span className="veh-hint">Click an edge, a vertex or a face · hold Shift and move: everything in its path</span>;
  return <span className="veh-hint">{t.tool === 'pan' ? 'Drag to move across' : 'Drag to turn the view'}</span>;
}

// ---- the marks over the picture: snaps, the line in hand, a shape's outline, the face a tool takes, the box of a drag
// ---- the rotation origin (Kobina, 15 Dec 2026: "set the rotation origin by moving (free form or axis locked with
// cmd/ctrl held) a new rotation origin indicator in the rotation gizmo. if the rotation origin is moved, the rotation
// handles should move as well to match it. double clicking the rotation origin indicator should reset"): a handle at
// the middle of Turn's gizmo. Dragged, it moves across the view (on the plane through it facing the eye); with Ctrl or
// ⌘ held, along the axis the drag goes most along; with the axis lock on, along that axis. The rings go with it, and
// Turn turns about it until it is double-clicked (back to the selection's middle) or something else is selected
function RotOrigin({ stage }: { stage: ModelStage }) {
  const L = useLive(), tool = useModel((s) => s.tk.tool);
  useModel((s) => s.doc); useModel((s) => s.osel); useModel((s) => s.sel); useModel((s) => s.vsel);
  void L.tick;
  const drag = useRef<{ x0: number; y0: number; from: Vector3; id: number } | null>(null);
  if (tool !== 'rotate') return null;
  const o = stage.rotOrigin();
  if (!o) return null;
  const q = stage.screenOfWorld(o.at);
  if (q.w <= 0) return null;
  const local = (e: { clientX: number; clientY: number; currentTarget: Element }) => { const r = e.currentTarget.parentElement!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation(); e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x0: e.clientX, y0: e.clientY, from: o.at.clone(), id: e.pointerId };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    const t = useModel.getState().tk, p = local(e), ray = stage.ray(p.x, p.y);
    let axis: 0 | 1 | 2 | null = t.lock;
    // (Ctrl or ⌘: along the axis whose line in the picture the drag follows most)
    if (axis === null && (e.ctrlKey || e.metaKey)) {
      const a = stage.screenOfWorld(d.from), dx = e.clientX - d.x0, dy = e.clientY - d.y0, len = Math.hypot(dx, dy);
      if (len < 3) return;
      let best = -1;
      for (const k of [0, 1, 2] as const) {
        const b = stage.screenOfWorld(d.from.clone().setComponent(k, d.from.getComponent(k) + stage.pixelSizeAt(d.from) * 60));
        const ux = b.x - a.x, uy = b.y - a.y, ul = Math.hypot(ux, uy);
        if (ul < 1) continue;
        const c = Math.abs((ux * dx + uy * dy) / (ul * len));
        if (c > best) { best = c; axis = k; }
      }
    }
    const g = t.grid;
    let at: Vector3 | null = null;
    if (axis !== null) {
      // (the point of the axis through where it started nearest the pointer's ray)
      const dir = new Vector3().setComponent(axis, 1), w = d.from.clone().sub(ray.origin), b = dir.dot(ray.direction), den = 1 - b * b;
      if (den < 1e-9) return;
      let k = (b * ray.direction.dot(w) - dir.dot(w)) / den;
      if (g > 0) k = Math.round(k / g) * g;
      at = d.from.clone().addScaledVector(dir, k);
    } else {
      const n = stage.v.camera.getWorldDirection(new Vector3()), den = n.dot(ray.direction);
      if (Math.abs(den) < 1e-6) return;
      const k = n.dot(d.from.clone().sub(ray.origin)) / den;
      if (k <= 0) return;
      at = ray.at(k, new Vector3());
      if (g > 0) at.set(Math.round(at.x / g) * g, Math.round(at.y / g) * g, Math.round(at.z / g) * g);
    }
    stage.setRotOrigin(at);
    useModel.getState().say(`Rotation origin ${axis !== null ? `along ${'XYZ'[axis]} ` : ''}moved ${metres(at.distanceTo(d.from))} · Turn's rings go with it · a double click puts it back at the selection's middle`);
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => { if (!drag.current) return; e.stopPropagation(); drag.current = null; };
  return (
    <div className={`mdl-origin ${o.moved ? 'moved' : ''}`} style={{ left: q.x, top: q.y }} role="button" aria-label="Rotation origin"
      title={`Rotation origin${o.moved ? ' (moved)' : ''}: drag to move it, Turn's rings with it · ${ADD_KEY} held: along the axis the drag follows · with the axis lock on, along that axis · double-click: back to the selection's middle`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onDoubleClick={(e) => { e.stopPropagation(); stage.setRotOrigin(null); useModel.getState().say('Rotation origin back at the selection\'s middle'); }} />
  );
}

/** the options bar's reset of a moved rotation origin */
function RotOriginReset({ ss }: { ss: Session | null }) {
  const L = useLive();
  void L.tick;
  const o = ss?.stage.rotOrigin();
  if (!o?.moved) return <span className="veh-hint" title="Drag the handle in the middle of the rings to turn about another point; Ctrl or ⌘ held keeps it to an axis">Origin: middle</span>;
  return <button type="button" className="car-btn mdl-origin-reset" title="The rotation origin back at the selection's middle (or double-click its handle)" onClick={() => { ss?.stage.setRotOrigin(null); useLive.setState({ tick: useLive.getState().tick + 1 }); }}>Origin: reset</button>;
}

function Marks({ stage }: { stage: ModelStage }) {
  const L = useLive(), tool = useModel((s) => s.tk.tool), doc = useModel((s) => s.doc);
  void L.tick;
  if (!doc) return null;
  const S = (key: string, p: Vector3) => stage.screenOf(key, p);
  const ok = (key: string) => key === NEW_KEY || !!doc.objs[key];
  const hover = L.hover && ok(L.hover.key) ? L.hover : null, chain = L.chain && ok(L.chain.key) ? L.chain : null;
  const at = hover ? S(hover.key, hover.pos) : null, from = chain ? S(chain.key, chain.pos) : null, to = at ?? L.pointer;
  const kind = hover ? (hover.kind === 'vertex' ? 'end' : hover.mid ? 'mid' : 'edge') : null;
  // (the Line tool's line in hand: from its start to the point the pointer takes)
  const pen = tool === 'line' && L.pen && ok(L.pen.b.key) ? L.pen : null;
  const pa = pen?.a && ok(pen.a.key) ? S(pen.a.key, pen.a.pos) : null, pb0 = pen ? S(pen.b.key, pen.b.pos) : null, pb = pb0 && pb0.w > 0 ? pb0 : null;
  const name = kind === 'end' ? 'Endpoint' : kind === 'mid' ? 'Midpoint' : kind === 'edge' ? 'On Edge' : '';
  const select = tool === 'vsel' || tool === 'erase' || L.points;
  const T = hover?.of, hedge = hover?.kind === 'edge' && select && T ? [S(hover.key, new Vector3(T.vp[T.edges[hover.e].a * 3], T.vp[T.edges[hover.e].a * 3 + 1], T.vp[T.edges[hover.e].a * 3 + 2])), S(hover.key, new Vector3(T.vp[T.edges[hover.e].b * 3], T.vp[T.edges[hover.e].b * 3 + 1], T.vp[T.edges[hover.e].b * 3 + 2]))] : null;
  const path = (key: string, segs: [Vector3, Vector3][], by: Vector3 | null) => segs.slice(0, 3000).map(([a, b]) => { const p = S(key, by ? a.clone().add(by) : a), q = S(key, by ? b.clone().add(by) : b); return p.w > 0 && q.w > 0 ? `M${p.x.toFixed(1)},${p.y.toFixed(1)}L${q.x.toFixed(1)},${q.y.toFixed(1)}` : ''; }).join('');
  const face = L.push ?? L.face, off = L.push ? L.pushOff : null;
  const every = face ? Math.max(1, Math.ceil(face.rim.length / 48)) : 1;
  const posts = face && off ? face.rim.filter((_, i) => i % every === 0).map(([a]): [Vector3, Vector3] => [a, a.clone().add(off)]) : [];
  const poly = (key: string, pts: Vector3[]) => pts.map((p) => { const q = S(key, p); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  const ms = L.measure, ma = ms ? S(ms.key, ms.a) : null, mb = ms?.b ? S(ms.key, ms.b) : null;
  const m = L.marquee;
  // (a brush's reach, as a ring lying on the surface under it)
  let ring = '';
  if (L.brush && ok(L.brush.key)) {
    const { at: c, n, r, key } = L.brush, u = new Vector3(1, 0, 0);
    if (Math.abs(n.x) > 0.9) u.set(0, 1, 0);
    u.cross(n).normalize();
    const w = n.clone().cross(u).normalize();
    ring = Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * Math.PI * 2, q = S(key, c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w, Math.sin(a) * r)); return `${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join(' ');
  }
  return (
    <>
      {m && <div className="veh-marquee" style={{ left: Math.min(m[0], m[2]), top: Math.min(m[1], m[3]), width: Math.abs(m[2] - m[0]), height: Math.abs(m[3] - m[1]) }} />}
      <svg className="veh-snap" aria-hidden="true">
        {face && ok(face.key) && face.rim.length > 0 && <path className={off ? 'veh-rim-was' : 'veh-rim'} d={path(face.key, face.rim, null)} />}
        {face && off && ok(face.key) && <path className="veh-rim" d={path(face.key, face.rim, off)} />}
        {face && posts.length > 0 && <path className="veh-rim-post" d={path(face.key, posts, null)} />}
        {L.outline && ok(L.outline.key) && <polygon className="veh-shape" points={poly(L.outline.key, L.outline.pts)} />}
        {L.inset && ok(L.inset.key) && <polygon className="veh-shape" points={poly(L.inset.key, L.inset.pts)} />}
        {L.ride && ok(L.ride.key) && <path className="veh-rim mdl-ride" d={path(L.ride.key, L.ride.segs, null)} />}
        {ring && <polygon className="mdl-brush" points={ring} />}
        {pa && pb && <line className={`veh-band mdl-pen ${pen!.axis >= 0 ? `ax${pen!.axis}` : at || pen!.kind === 'face' ? '' : 'free'}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />}
        {pa && <circle className="veh-snap-from" cx={pa.x} cy={pa.y} r={4} />}
        {pb && !at && <rect className={`mdl-pen-at ${pen!.kind} ${pen!.axis >= 0 ? `ax${pen!.axis}` : ''}`} x={pb.x - 3.5} y={pb.y - 3.5} width={7} height={7} transform={pen!.kind === 'face' ? `rotate(45 ${pb.x} ${pb.y})` : undefined} />}
        {pb && pen!.tip && <text className="veh-snap-tip" x={pb.x + 12} y={pb.y + (at ? 40 : 22)}>{pen!.tip}</text>}
        {hedge && <line className="veh-snap-edge" x1={hedge[0].x} y1={hedge[0].y} x2={hedge[1].x} y2={hedge[1].y} />}
        {at && select && hover?.kind === 'vertex' && <circle className="veh-snap-vert" cx={at.x} cy={at.y} r={6} />}
        {at && !select && kind === 'edge' && <rect className="veh-snap-on" x={at.x - 4.5} y={at.y - 4.5} width={9} height={9} />}
        {at && !select && kind !== 'edge' && <circle className={kind === 'mid' ? 'veh-snap-mid' : 'veh-snap-end'} cx={at.x} cy={at.y} r={5.5} />}
        {at && !select && <text className="veh-snap-tip" x={at.x + 12} y={at.y + 22}>{name}</text>}
        {ma && <circle className="veh-snap-from" cx={ma.x} cy={ma.y} r={4} />}
        {mb && <circle className="veh-snap-from" cx={mb.x} cy={mb.y} r={4} />}
        {(L.typed || L.label) && L.pointer && tool !== 'line' && <text className="veh-snap-tip" x={L.pointer.x + 14} y={L.pointer.y + 26}>{L.typed || L.label}</text>}
        {L.modal && L.pointer && <line x1={L.modal.pivot.x} y1={L.modal.pivot.y} x2={L.pointer.x} y2={L.pointer.y} style={{ stroke: '#fff', strokeWidth: 1, strokeDasharray: '4 4', opacity: 0.85 }} />}
        {L.modal && <circle cx={L.modal.pivot.x} cy={L.modal.pivot.y} r={3} style={{ fill: '#fff', opacity: 0.9 }} />}
        {L.modal && L.modal.reach > 2 && <circle cx={L.modal.pivot.x} cy={L.modal.pivot.y} r={L.modal.reach} style={{ fill: 'none', stroke: '#fff', strokeWidth: 1, opacity: 0.7 }} />}
        {L.modal && L.pointer && <text className="veh-snap-tip" x={L.pointer.x + 14} y={L.pointer.y + 26}>{L.modal.text.split(' · Enter')[0]}</text>}
      </svg>
    </>
  );
}

// ---- the objects' list
/** one button of the Objects list's toolbox (the main editor's Entities': src/editor/vendor/sculptor/ui/Hierarchy.tsx),
 *  its name and what it does, or why it cannot, in its title */
// ---- Add a model (Kobina, 3 Dec 2026: "add another model to the model currently being edited"): a .glb file, a
// landmark, or the host's own (the part editor: other garments' pieces); its objects come in where they stand in their
// own model, a group of their own, selected, with Move in hand
const useAddModel = create<{ ss: Session | null }>(() => ({ ss: null }));
const openAddModel = (ss: Session) => useAddModel.setState({ ss });
function piecesOfGlb(name: string, buf: ArrayBuffer): { name: string; pieces: AddedPiece[] } {
  const m = readModel(buf);
  return { name, pieces: m.objects.filter((o) => !o.inst).map((o) => ({ name: o.name, base: o.mesh, mats: o.mats })) };
}
function AddModel({ hosted }: { hosted: ModelHost | null }) {
  const ss = useAddModel((s) => s.ss), close = () => useAddModel.setState({ ss: null });
  const [list, setList] = useState<ModelSource[] | null>(null), [q, setQ] = useState(''), [busy, setBusy] = useState(''), [over, setOver] = useState(false);
  useEffect(() => {
    if (!ss) return;
    setList(null); setQ(''); setBusy('');
    if (hosted?.models) void hosted.models.list().then(setList).catch((e: Error) => { setList([]); setBusy(e.message); });
    else setList(LANDMARKS.map((l) => ({ id: l.id, label: l.name.split(':')[0], detail: l.file })));
  }, [ss, hosted]);
  if (!ss) return null;
  const add = async (what: string, get: () => Promise<{ name: string; pieces: AddedPiece[] }>) => {
    setBusy(`Adding ${what}…`);
    try { const r = await get(); if (ss.addModel(r.name, r.pieces)) close(); else setBusy(`${what}: nothing in it to add`); } catch (e) { setBusy(`${what}: ${(e as Error).message}`); }
  };
  const pick = (x: ModelSource) => void add(x.label, async () => {
    if (hosted?.models) return hosted.models.load(x.id);
    const l = LANDMARKS.find((y) => y.id === x.id);
    if (!l) throw new Error('no such model');
    const { buf } = await modelFile(stemOf(l.file), l.file);
    await glbRsReady();
    return piecesOfGlb(x.label, buf);
  });
  const file = (f: File | undefined) => { if (f) void add(f.name, async () => { const buf = await f.arrayBuffer(); await glbRsReady(); return piecesOfGlb(f.name.replace(/\.glb$/i, ''), buf); }); };
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (list ?? []).filter((x) => words.every((w) => `${x.label} ${x.detail ?? ''}`.toLowerCase().includes(w))).slice(0, 300);
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <div className="veh-ask veh-add mdl-addm" role="dialog" aria-modal="true" aria-label="Add a model">
        <h3><Icon name="model.addModel" size={16} /> Add a model</h3>
        <p>Its objects come in where they stand in their own model, grouped, selected, with Move in hand.</p>
        <label className={`veh-drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); file(e.dataTransfer.files[0]); }}>
          <Icon name="model.file" size={16} /><span>A .glb file: drop it here, or click to choose one</span>
          <input type="file" accept=".glb,model/gltf-binary" hidden onChange={(e) => file(e.target.files?.[0])} />
        </label>
        <input className="mdl-addm-q" type="search" autoFocus placeholder={hosted?.models ? 'Search the pieces' : 'Search the models'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
        <div className="mdl-addm-list" role="listbox" aria-label="Models">
          {list === null ? <span className="veh-hint">Loading…</span> : !shown.length ? <span className="veh-hint">Nothing matches</span>
            : shown.map((x) => <button key={x.id} type="button" role="option" aria-selected={false} onClick={() => pick(x)}><b>{x.label}</b>{x.detail && <span>{x.detail}</span>}</button>)}
        </div>
        {busy && <p className="mdl-addm-busy">{busy}</p>}
        <div className="veh-ask-btns"><button type="button" onClick={close}>Close</button></div>
      </div>
    </div>
  );
}

function ObjTool({ icon, label, detail, disabled, danger, on, onClick }: { icon: string; label: string; detail: string; disabled?: string | false; danger?: boolean; on?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`hier-action mdl-objs-tool ${danger ? 'hier-action-danger' : ''} ${on ? 'on' : ''}`} title={`${label}: ${disabled || detail}`} aria-label={label} aria-pressed={on}
      disabled={!!disabled} onClick={onClick}><Icon name={icon} size={14} /></button>
  );
}

// ---- the objects' list (Kobina, 30 Nov 2026: "just like in main clay editor entities list the list container should
// have a tool box and list items context menu and tools for: 1. scroll to selected object. 2. isolate (which hides all
// except the one) 3. delete and other relevant tooling"): the toolbox over the rows, a menu on each row
const NO_SCENERY: Scenery[] = [];
/** what a host draws round the objects, kept up with as it is shown or hidden from elsewhere */
function useScenery(list: readonly Scenery[]): void {
  const [, tick] = useState(0);
  useEffect(() => { const offs = list.map((x) => x.subscribe(() => tick((n) => n + 1))); return () => offs.forEach((f) => f()); }, [list]);
}

/** the Objects list's tools on `doc`, for its toolbox and menus and the picture's right-click menu's Objects (Kobina,
 *  30 Nov 2026: "the isolate and scroll tools in the objects list view should be add to as a submenu in the viewport
 *  context menu") */
function objTools(doc: Doc, ss: Session) {
  const say = (x: string) => useModel.getState().say(x);
  const isolatedOn = (keys: readonly string[]) => keys.length > 0 && keys.length < doc.order.length && doc.order.every((k) => doc.objs[k].hidden !== keys.includes(k));
  const nameOf = (keys: readonly string[]) => (keys.length === 1 ? doc.objs[keys[0]]?.name ?? 'Object' : `${keys.length} objects`);
  /** the list scrolled so the row of `key` is in its middle (the list's own box, not the window's: scrollIntoView
   *  would move every box round it too) */
  const scrollTo = (key: string | undefined) => {
    if (!key) { say('Scroll to selected: select an object first'); return; }
    const row = document.querySelector<HTMLElement>(`.mdl-objs-box [data-key="${CSS.escape(key)}"]`);
    if (!row) { say('Scroll to selected: the Objects tab is shut (a click on its tab at the window\'s edge shows it)'); return; }
    let box: HTMLElement | null = row.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box) return;
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - (box.clientHeight - row.offsetHeight) / 2);
  };
  /** `keys` alone shown, every other object hidden; again (they are alone already): every object shown */
  const isolate = (keys: readonly string[]) => {
    if (!keys.length) return;
    if (isolatedOn(keys)) { ss.setHidden(doc.order, false); say(`Every object shown (${doc.order.length})`); return; }
    ss.setHidden(keys, false);
    ss.setHidden(doc.order.filter((k) => !keys.includes(k)), true);
    say(`${nameOf(keys)} alone: the other ${doc.order.length - keys.length} hidden (Isolate again, or Show all, brings them back)`);
  };
  const showAll = () => { ss.setHidden(doc.order, false); say(`Every object shown (${doc.order.length})`); };
  const hideOrShow = (keys: readonly string[]) => { const hide = keys.some((k) => !doc.objs[k].hidden); ss.setHidden(keys, hide); say(`${nameOf(keys)} ${hide ? 'hidden' : 'shown'}`); };
  /** the rows `keys` as the selection (whole objects), then `run` */
  const withRows = (keys: readonly string[], run: () => void) => { const a = useModel.getState().active; useModel.getState().select({ osel: [...keys], active: a && keys.includes(a) ? a : keys[0], sel: [], vsel: [], esel: [] }); run(); };
  const view = (keys: readonly string[]) => { if (keys.some((k) => doc.objs[k].hidden)) ss.setHidden(keys, false); withRows(keys, () => ss.onFrame?.()); };
  const nHidden = doc.order.filter((k) => doc.objs[k].hidden).length;
  return { say, isolatedOn, nameOf, scrollTo, isolate, showAll, hideOrShow, withRows, view, nHidden };
}

/** the layer items of a menu (src/editor/model/layers.ts) on the objects `keys`: Group, Ungroup, Sit on the layer
 *  below, Sit on (any below), Let go */
function layerItems(doc: Doc, ss: Session, keys: readonly string[], withRows: (keys: readonly string[], run: () => void) => void): MenuItem[] {
  const act = (id: string, label: string, run: () => void, x: { icon?: string; disabled?: string; shortcut?: string } = {}): MenuItem => ({ kind: MENU_ITEM.ACTION, id, label, run, ...x });
  const layers = layersOfSel(doc, keys), below = layers.length ? layerBelow(doc, layers) : null, all = layers.length ? layersBelow(doc, layers) : [];
  const sits = layers.filter((l) => sitOf(doc, l)), grouped = keys.some((k) => groupOf(doc, k));
  const locked = keys.length > 0 && keys.every((k) => doc.objs[k]?.locked), nLocked = doc.order.filter((k) => doc.objs[k].locked).length;
  const none = 'Select a layer first (a row, or one in the picture)';
  return [
    act('l-group', 'Group', () => withRows(keys, () => ss.group()), { icon: 'model.group', shortcut: mod('G'), disabled: keys.length ? undefined : none }),
    ...(grouped ? [act('l-ungroup', 'Ungroup', () => withRows(keys, () => ss.ungroup()), { icon: 'model.ungroup', shortcut: mod('U') })] : []),
    act('l-sit', below ? `Sit on the layer below: ${layerName(doc, below)}` : 'Sit on the layer below', () => ss.sitOn(below, layers), { icon: 'model.sit', shortcut: `${MAC ? '⌘⌥' : 'Ctrl+Alt+'}G`, disabled: !layers.length ? none : below ? undefined : 'Nothing under it to sit on (drag a layer under it in the list)' }),
    { kind: MENU_ITEM.SUBMENU, id: 'l-sit-on', label: 'Sit on', icon: 'model.sit', disabled: all.length ? undefined : 'No layer under it to sit on',
      items: all.map((l) => ({ kind: MENU_ITEM.RADIO, id: `l-on-${l}`, label: layerName(doc, l), checked: layers.length > 0 && layers.every((x) => sitOf(doc, x) === l), run: () => ss.sitOn(l, layers) })) } as MenuItem,
    ...(sits.length ? [act('l-free', sits.length === 1 && sitOf(doc, sits[0]) ? `Let go of ${layerName(doc, sitOf(doc, sits[0])!)}` : 'Let go (detach)', () => ss.sitOn(null, sits), { icon: 'model.sit' })] : []),
    act('l-lock', locked ? 'Unlock' : 'Lock (not taken in the picture)', () => ss.lock(!locked, keys), { icon: locked ? 'model.unlock' : 'model.lock', shortcut: mod('L', true), disabled: keys.length ? undefined : none }),
    ...(nLocked ? [act('l-unlock-all', `Unlock all (${nLocked})`, () => ss.unlockAll(), { icon: 'model.unlock', shortcut: `${MAC ? '⌥⇧⌘' : 'Ctrl+Alt+Shift+'}L` })] : []),
  ];
}

/** opacity's steps in the menus */
const FADES = [1, 0.75, 0.5, 0.25, 0.1];
const fadeItems = (keys: readonly string[]): MenuItem[] => {
  const f = useModel.getState().fade, now = keys.length ? Math.min(...keys.map((k) => f[k] ?? 1)) : 1;
  return FADES.map((a): MenuItem => ({ kind: MENU_ITEM.RADIO, id: `fade-${a}`, label: a === 1 ? 'Solid' : `${Math.round(a * 100)}%`, checked: Math.abs(now - a) < 0.03, run: () => useModel.getState().setFade(keys, a) }));
};

function Objects({ doc, ss, scenery }: { doc: Doc; ss: Session; scenery: readonly Scenery[] }) {
  const osel = useModel((s) => s.osel), active = useModel((s) => s.active), fade = useModel((s) => s.fade), setFade = useModel((s) => s.setFade);
  const [naming, setNaming] = useState<string | null>(null), anchor = useRef<string | null>(null), list = useRef<HTMLDivElement>(null);
  const drag = useRef<string[] | null>(null), [drop, setDrop] = useState<{ key: string; where: 'before' | 'after' | 'into' } | null>(null);
  useScenery(scenery);
  const { isolatedOn, nameOf, scrollTo, isolate, showAll, hideOrShow, withRows, view, nHidden } = objTools(doc, ss);
  const rowList = rowsOf(doc);
  /** the objects a row stands for: a group's members, or the object */
  const objsAt = (r: Row) => (r.group ? objsOf(doc, r.key) : [r.key]);
  const click = (r: Row, e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    const s = useModel.getState(), mine = objsAt(r);
    let next: string[];
    // (Ctrl or ⌘ adds a row or takes it out; Shift, the run of rows from the one clicked before. A group's row takes
    // every object of it; a member's row, that one alone)
    if (e.shiftKey && anchor.current && rowList.some((x) => x.key === anchor.current)) {
      const a = rowList.findIndex((x) => x.key === anchor.current), b = rowList.findIndex((x) => x.key === r.key);
      next = [...new Set(rowList.slice(Math.min(a, b), Math.max(a, b) + 1).flatMap(objsAt))];
    } else if (adds(e)) { next = mine.every((k) => s.osel.includes(k)) ? s.osel.filter((x) => !mine.includes(x)) : [...s.osel, ...mine.filter((k) => !s.osel.includes(k))]; anchor.current = r.key; }
    else { next = mine; anchor.current = r.key; }
    s.select({ osel: next, active: mine[0] ?? s.active, sel: [], vsel: [], esel: [] });
    if (s.tk.pick !== 'object' && s.tk.tool === 'select') s.setTk({ pick: 'object' });
  };
  // (what the toolbox works on: the rows selected; where none are, the object worked in for what changes nothing)
  const rows = osel.filter((k) => doc.objs[k]), shown = rows.length ? rows : active && doc.objs[active] ? [active] : [];
  const selLayers = layersOfSel(doc, rows), below = selLayers.length ? layerBelow(doc, selLayers) : null, sitting = selLayers.length > 0 && selLayers.every((l) => sitOf(doc, l));

  // (a row's own menu: the row selected first, as the main editor's Entities do, unless it is of the selection)
  const menu = (r: Row, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const s = useModel.getState(), mine = objsAt(r);
    if (!mine.every((k) => s.osel.includes(k))) { s.select({ osel: mine, active: mine[0] ?? null, sel: [], vsel: [], esel: [] }); anchor.current = r.key; }
    const keys = useModel.getState().osel.filter((x) => doc.objs[x]), one = keys.length === 1 || (r.group && mine.length === keys.length);
    const act = (id: string, label: string, run: () => void, x: { icon?: string; disabled?: string; destructive?: boolean; shortcut?: string } = {}): MenuItem => ({ kind: MENU_ITEM.ACTION, id, label, run, ...x });
    const hidden = keys.every((x) => doc.objs[x].hidden), alone = isolatedOn(keys);
    const sections: MenuSection[] = [
      { id: 'obj', label: r.group && mine.length === keys.length ? layerName(doc, r.key) : keys.length === 1 ? doc.objs[keys[0]].name : nameOf(keys), items: [
        act('view', 'View', () => view(keys), { icon: 'model.frame', shortcut: 'F' }),
        act('isolate', alone ? 'Show all again' : 'Isolate', () => isolate(keys), { icon: 'model.alone' }),
        act('hide', hidden ? 'Show' : 'Hide', () => hideOrShow(keys), { icon: hidden ? 'model.eye' : 'model.eyeOff' }),
        act('all', 'Show all', showAll, { icon: 'model.eye', disabled: nHidden ? undefined : 'Every object is shown' }),
        { kind: MENU_ITEM.SUBMENU, id: 'fade', label: 'Opacity', icon: 'model.through', items: fadeItems(keys) },
      ] },
      { id: 'layers', label: 'Layers', items: layerItems(doc, ss, keys, withRows) },
      { id: 'edit', items: [
        act('rename', 'Rename', () => setNaming(r.key), { disabled: one ? undefined : 'One at a time' }),
        act('dup', 'Duplicate', () => withRows(keys, () => ss.duplicate()), { icon: 'model.copy', shortcut: mod('D') }),
        transformMenu(useModel.getState().tk.tool, (x) => ss.setTool(x)),
        act('join', 'Join into one object', () => withRows(keys, () => ss.join()), { icon: 'model.merge', shortcut: mod('J'), disabled: keys.length > 1 ? undefined : 'Select two objects or more (Ctrl or Shift on the rows)' }),
        act('del', 'Delete', () => withRows(keys, () => ss.del()), { icon: 'model.delete', shortcut: 'Del', destructive: true }),
      ] },
    ];
    openMenuAt(sections, { x: e.clientX, y: e.clientY }, { pointer: { x: e.clientX, y: e.clientY }, ray: new Ray(), selection: [], tool: 'select', hit: null });
  };

  // (a row dragged up or down the list: the selected layers where it is one of them, else its own; dropped before or
  // after a row, or on a group's lower half, into it)
  const dragStart = (r: Row, e: React.DragEvent) => {
    const mine = objsAt(r), sel = useModel.getState().osel;
    drag.current = mine.every((k) => sel.includes(k)) ? layersOfSel(doc, sel) : [r.key];
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', r.key);
  };
  const whereOn = (r: Row, e: React.DragEvent): 'before' | 'after' | 'into' => {
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect(), low = e.clientY > b.top + b.height / 2;
    return !low ? 'before' : r.group && !doc.groups?.[r.key]?.shut ? 'into' : 'after';
  };
  const dragOver = (r: Row, e: React.DragEvent) => {
    const d = drag.current;
    if (!d || d.includes(r.key) || d.some((l) => objsOf(doc, l).includes(r.key))) { setDrop(null); return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const where = whereOn(r, e);
    if (drop?.key !== r.key || drop.where !== where) setDrop({ key: r.key, where });
  };
  const dropOn = (r: Row, e: React.DragEvent) => {
    e.preventDefault();
    const d = drag.current;
    drag.current = null;
    setDrop(null);
    if (d) ss.moveLayers(d, r.key, whereOn(r, e));
  };
  const dragEnd = () => { drag.current = null; setDrop(null); };

  const none = 'select an object first (a row, or one in the picture)';
  return (
    <div className="mdl-objs-box">
      <div className="hier-actions mdl-objs-tools" role="toolbar" aria-label="Objects">
        <div className="hier-action-group">
          <ObjTool icon="model.scroll" label="Scroll to selected" detail={shown.length > 1 ? 'the first of the selected objects shown in the list' : 'the selected object shown in the list'} disabled={!shown.length && none} onClick={() => scrollTo(shown[0])} />
          <ObjTool icon="model.frame" label="View" detail={`the camera framed on ${shown.length > 1 ? 'them' : 'it'} (F)`} disabled={!shown.length && none} onClick={() => view(shown)} />
          <ObjTool icon="model.alone" label={isolatedOn(shown) ? 'Isolate: on' : 'Isolate'} on={isolatedOn(shown)} detail={isolatedOn(shown) ? 'every other object is hidden; again, all shown' : `${shown.length > 1 ? 'these' : 'this one'} alone: every other object hidden (again, all shown)`} disabled={!shown.length && none} onClick={() => isolate(shown)} />
          <ObjTool icon={shown.length && shown.every((k) => doc.objs[k].hidden) ? 'model.eye' : 'model.eyeOff'} label={shown.length && shown.every((k) => doc.objs[k].hidden) ? 'Show' : 'Hide'} detail="in this editor's picture only" disabled={!shown.length && none} onClick={() => hideOrShow(shown)} />
          <ObjTool icon="model.eye" label="Show all" detail={`the ${nHidden} hidden shown again`} disabled={!nHidden && 'every object is shown'} onClick={showAll} />
        </div>
        <div className="hier-action-group hier-action-group-end">
          <ObjTool icon="model.group" label="Group" detail={`${nameOf(rows)} made one group: a layer of the list, taken and moved as one (a member's row takes that one alone) (${mod('G')}; ${mod('U')} ungroups)`} disabled={!rows.length && 'select the objects first (rows)'} onClick={() => withRows(rows, () => ss.group())} />
          <ObjTool icon="model.sit" label={sitting ? 'Let go' : 'Sit on the layer below'} on={sitting}
            detail={sitting ? 'it sits on a layer under it, kept to its surface; a click lets it go' : `kept to the surface of ${below ? layerName(doc, below) : 'the layer under it'}, however either is moved or reshaped (${MAC ? '⌘⌥' : 'Ctrl+Alt+'}G)`}
            disabled={!selLayers.length ? 'select a layer first (a row)' : !sitting && !below && 'nothing under it to sit on (drag a layer under it)'} onClick={() => (sitting ? ss.sitOn(null, selLayers) : ss.sitOn(below, selLayers))} />
          <ObjTool icon="model.addModel" label="Add a model" detail="another model's objects added to this one: a .glb file, a landmark, or what the window offers (its pieces)" onClick={() => openAddModel(ss)} />
          <ObjTool icon="model.copy" label="Duplicate" detail={`a copy of ${nameOf(rows)}, then moved off (${mod('D')})`} disabled={!rows.length && 'select an object first (a row)'} onClick={() => withRows(rows, () => ss.duplicate())} />
          <ObjTool icon="model.merge" label="Join" detail={`${nameOf(rows)} made one object (${mod('J')})`} disabled={rows.length < 2 && 'select two objects or more (Ctrl or Shift on the rows)'} onClick={() => withRows(rows, () => ss.join())} />
          <ObjTool icon="model.delete" label="Delete" danger detail={`${nameOf(rows)} taken out of the model (Del; undo brings ${rows.length > 1 ? 'them' : 'it'} back)`} disabled={!rows.length && 'select an object first (a row)'} onClick={() => withRows(rows, () => ss.del())} />
        </div>
      </div>
      {/* (the selected objects, or the one worked in, drawn see-through: what is behind or under them shows, nothing hidden) */}
      <div className="mdl-objs-fade">
        <ScrubField variant="bar" history={false} label="Opacity" disabled={!shown.length} value={Math.round((shown.length ? Math.min(...shown.map((k) => fade[k] ?? 1)) : 1) * 100)} min={5} max={100} step={5} precision={0} suffix="%"
          hint={shown.length ? `${nameOf(shown)} drawn see-through, to see what is behind or under ${shown.length > 1 ? 'them' : 'it'} while working (in this editor only; not saved)` : 'Select an object first (a row, or one in the picture)'}
          onChange={(n) => setFade(shown, n / 100)} />
        {Object.keys(fade).length > 0 && <button type="button" className="veh-ghost" title="Every object solid again (all at 100%)" onClick={() => setFade(Object.keys(fade), 1)}>Solid</button>}
      </div>
      <div ref={list} className="mdl-objs" role="listbox" aria-multiselectable="true" aria-label="Objects">
        {/* (what the host draws round the objects, the garment's human: shown or hidden here, never selected) */}
        {scenery.map((x) => {
          const on = x.shown();
          return (
            <div key={`scenery:${x.id}`} role="option" aria-selected={false} aria-disabled className={`mdl-obj mdl-scenery ${on ? '' : 'off'}`} title={`${x.label}: ${x.detail}`}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openMenuAt([{ id: 'scenery', label: x.label, items: [{ kind: MENU_ITEM.ACTION, id: 'show', label: on ? 'Hide' : 'Show', icon: on ? 'model.eyeOff' : 'model.eye', run: () => x.show(!on) }] }], { x: e.clientX, y: e.clientY }, { pointer: { x: e.clientX, y: e.clientY }, ray: new Ray(), selection: [], tool: 'select', hit: null }); }}>
              <span className="mdl-lead"><span className="mdl-sit" /><Icon name="model.human" size={13} className="mdl-scenery-icon" /></span>
              <span className="mdl-obj-name">{x.label}</span>
              <span />
              <span />
              <span />
              <button type="button" className="veh-ghost mdl-eye" aria-label={on ? `Hide the ${x.label.toLowerCase()}` : `Show the ${x.label.toLowerCase()}`} title={on ? 'Hide' : 'Show'} onClick={() => x.show(!on)}><Icon name={on ? 'model.eye' : 'model.eyeOff'} size={14} /></button>
            </div>
          );
        })}
        {rowList.map((r) => {
          const g = r.group ? doc.groups![r.key] : null;
          if (r.of && doc.groups?.[r.of]?.shut) return null;
          const mine = objsAt(r), o = g ? null : doc.objs[r.key];
          const on = mine.length > 0 && mine.every((k) => osel.includes(k));
          const hidden = mine.length > 0 && mine.every((k) => doc.objs[k].hidden), tris = mine.reduce((n, k) => n + trisOf(doc.objs[k]), 0);
          const locked = mine.length > 0 && mine.every((k) => doc.objs[k].locked);
          // (sat on a layer: the arrow down at its left, Photoshop's clipping mask's; a member sat as its group is, the
          // group's row shows it)
          const sit = g ? g.sit ?? null : o?.sit && !(r.of && doc.groups?.[r.of]?.sit === o.sit) ? o.sit : null;
          const title = g ? `${g.name}: a group of ${mine.length} (a click on the row, or on one of them in the picture, takes them all; a member's row, that one alone)`
            : `${o!.name}${o!.inst ? `: one shape drawn ${o!.inst.count.toLocaleString()} times (shown; its shape is not edited here yet)` : ''}${o!.fresh ? ' · made here' : o!.touched ? ' · edited by hand: the Blender script no longer changes it' : ''}`;
          const dropCls = drop?.key === r.key ? ` drop-${drop.where}` : '';
          return (
            <div key={r.key} data-key={r.key} role="option" aria-selected={on} draggable={naming !== r.key}
              className={`mdl-obj ${g ? 'mdl-group' : ''} ${r.depth ? 'mdl-member' : ''} ${on ? 'on' : ''} ${!g && r.key === active ? 'active' : ''} ${hidden ? 'off' : ''}${dropCls}`}
              onClick={(e) => click(r, e)} onDoubleClick={() => setNaming(r.key)} onContextMenu={(e) => menu(r, e)}
              onDragStart={(e) => dragStart(r, e)} onDragOver={(e) => dragOver(r, e)} onDragLeave={() => drop?.key === r.key && setDrop(null)} onDrop={(e) => dropOn(r, e)} onDragEnd={dragEnd}
              title={`${title}${sit ? ` · sits on ${layerName(doc, sit)}: kept to its surface` : ''}`}>
              <span className="mdl-lead">
                <span className="mdl-sit" title={sit ? `Sits on ${layerName(doc, sit)}: kept to its surface, however either is moved or reshaped (${MAC ? '⌘⌥' : 'Ctrl+Alt+'}G lets it go)` : undefined}>
                  {sit && <Icon name="model.sit" size={13} />}
                </span>
                {g && (
                  <button type="button" className="veh-ghost mdl-chev" aria-label={g.shut ? 'Open the group' : 'Fold the group'} title={g.shut ? 'Open' : 'Fold'} onClick={(e) => { e.stopPropagation(); ss.shutGroup(r.key, !g.shut); }}>
                    <Icon name={g.shut ? 'model.chevR' : 'model.chevD'} size={13} />
                  </button>
                )}
                {g && <Icon name={g.shut ? 'model.folder' : 'model.folderOpen'} size={13} className="mdl-folder" />}
              </span>
              {naming === r.key ? (
                <input className="mdl-name" autoFocus defaultValue={g ? g.name : o!.name} onClick={(e) => e.stopPropagation()} onBlur={(e) => { if (g) ss.renameGroup(r.key, e.target.value); else ss.rename(r.key, e.target.value); setNaming(null); }}
                  onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setNaming(null); }} />
              ) : <span className="mdl-obj-name">{g ? g.name : o!.name}{!g && (fade[r.key] ?? 1) < 1 && <span className="mdl-fade" title="Drawn see-through (Opacity, above)">{Math.round(fade[r.key] * 100)}%</span>}</span>}
              {o && (o.touched || o.fresh) ? <span className="mdl-dot" title={o.fresh ? 'Made here' : 'Edited by hand'}>{o.fresh ? '+' : '•'}</span> : <span />}
              <span className="mdl-obj-n">{g ? `${mine.length} · ${tris.toLocaleString()}` : o!.inst ? `${tris.toLocaleString()} × ${o!.inst.count.toLocaleString()}` : tris.toLocaleString()}</span>
              {/* (locked: not taken in the picture; shown while locked, else as the pointer is over the row) */}
              <button type="button" className={`veh-ghost mdl-lock ${locked ? 'on' : ''}`} aria-label={locked ? 'Unlock' : 'Lock'} aria-pressed={locked}
                title={locked ? `Locked: a click in the picture passes through ${g ? 'them' : 'it'}; click to unlock (${mod('L', true)})` : `Lock: not taken in the picture (${mod('L', true)})`}
                onClick={(e) => { e.stopPropagation(); ss.lock(!locked, mine); }}><Icon name={locked ? 'model.lock' : 'model.unlock'} size={13} /></button>
              {/* (the eye at the far right: Kobina, 30 Nov 2026, "move eyeball in layer list item to far right") */}
              <button type="button" className="veh-ghost mdl-eye" aria-label={hidden ? 'Show' : 'Hide'} title={hidden ? 'Show' : 'Hide (in this editor only)'} onClick={(e) => { e.stopPropagation(); ss.setHidden(mine, !hidden); }}><Icon name={hidden ? 'model.eyeOff' : 'model.eye'} size={14} /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---- a material's chip: its colour, glass with a sheen
function Chip({ name, size = 14 }: { name: string; size?: number }) {
  const s = specOf(name);
  const bg = s.kind === 'glass' ? `linear-gradient(135deg, ${s.colour}, #dfeaf5 48%, ${s.colour} 52%)` : s.kind === 'clear' ? `linear-gradient(135deg, ${s.colour}66, #ffffff99, ${s.colour}44)`
    : s.kind === 'mural' ? 'conic-gradient(#d44, #dc4, #4a4, #48c, #d44)' : s.colour;
  return <span className="veh-sw mdl-chip" style={{ width: size, height: size, background: bg }} />;
}

function Num({ label, value, min, max, step, unit, hint, onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; hint?: string; onChange: (v: number) => void }) {
  return (
    <label className="mdl-num" title={hint}><span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <b>{Math.round(value * 100)}{unit ?? '%'}</b></label>
  );
}

// ---- the tab groups (the main editor's: src/editor/vendor/sculptor/ui/DockRail.tsx and DockGroup.tsx, with this
// window's own tabs): a rail of tabs at each edge, a top and a bottom cluster; each cluster's tab showing is a group in
// that side's column, the two sharing the column's height. A tab dragged to another cluster moves there.
const TABS: Record<string, { title: string; icon: string }> = {
  objects: { title: 'Objects', icon: 'model.objects' }, edit: { title: 'Edit', icon: 'model.edit' }, material: { title: 'Material', icon: 'model.paint' }, remesh: { title: 'Remesh', icon: 'model.remesh' }, model: { title: 'Model', icon: 'model.file' },
};
/** a host's tabs on the rails while its document is in hand (each where it asks to be the first time, the first shown),
 *  and the landmark's own that say nothing of its document (Model: the landmark's files; Material: a building's
 *  finishes) taken off; put back as they were when it is let go */
function useHostTabs(h: ModelHost | null): void {
  useLayoutEffect(() => {
    if (!h?.tabs) return;
    const was = { ...TABS };
    delete TABS.model; delete TABS.material;
    for (const [k, t] of Object.entries(h.tabs)) TABS[k] = { title: t.title, icon: t.icon };
    const s = useModel.getState(), z = soundZones(s.tk.zones), tabs = { ...z.tabs }, on = { ...z.on };
    for (const [k, zone] of Object.entries(h.zones ?? {})) {
      if (!TABS[k]) continue;
      for (const id of ZONE_IDS) tabs[id] = tabs[id].filter((t) => t !== k);
      tabs[zone] = [...tabs[zone], k];
      if (!on[zone] || !h.tabs[on[zone]!]) on[zone] = k;
    }
    s.setTk({ zones: soundZones({ ...z, tabs, on }) });
    return () => {
      for (const k of Object.keys(TABS)) delete TABS[k];
      Object.assign(TABS, was);
      const s2 = useModel.getState();
      s2.setTk({ zones: soundZones(s2.tk.zones) });
    };
  }, [h]);
}
const TAB_MIME = 'application/x-accra-model-tab';
const zoneOf = (side: 'l' | 'r', end: 't' | 'b') => `${side}${end}` as ZoneId;
const ZONE_IDS: ZoneId[] = ['lt', 'lb', 'rt', 'rb'];
/** the layout with every tab there is in one cluster, and each cluster showing a tab it has (or none) */
function soundZones(z: Zones): Zones {
  const tabs = { lt: [...(z.tabs?.lt ?? [])], lb: [...(z.tabs?.lb ?? [])], rt: [...(z.tabs?.rt ?? [])], rb: [...(z.tabs?.rb ?? [])] }, seen = new Set<string>();
  for (const k of ZONE_IDS) tabs[k] = tabs[k].filter((t) => TABS[t] && !seen.has(t) && !!seen.add(t));
  for (const t of Object.keys(TABS)) if (!seen.has(t)) tabs[t === 'objects' ? 'lt' : t === 'material' ? 'rb' : 'rt'].push(t);
  const on = { ...z.on };
  for (const k of ZONE_IDS) if (on[k] && !tabs[k].includes(on[k]!)) on[k] = null;
  return { tabs, on, wl: Math.min(520, Math.max(200, z.wl || 270)), wr: Math.min(560, Math.max(240, z.wr || 330)), sl: Math.min(0.85, Math.max(0.15, z.sl || 0.6)), sr: Math.min(0.85, Math.max(0.15, z.sr || 0.5)) };
}
function moveTab(z0: Zones, id: string, to: ZoneId, index: number): Zones {
  const z = soundZones(z0), from = ZONE_IDS.find((k) => z.tabs[k].includes(id));
  if (!from) return z;
  const at = z.tabs[from].indexOf(id);
  z.tabs[from].splice(at, 1);
  if (z.on[from] === id) z.on[from] = z.tabs[from][0] ?? null;
  z.tabs[to].splice(Math.min(from === to && at < index ? index - 1 : index, z.tabs[to].length), 0, id);
  z.on[to] = id;
  return z;
}

function Rail({ side, zones, set }: { side: 'l' | 'r'; zones: Zones; set: (z: Zones) => void }) {
  const z = soundZones(zones);
  const [drop, setDrop] = useState<{ zone: ZoneId; at: number } | null>(null);
  const cluster = (end: 't' | 'b') => {
    const zone = zoneOf(side, end), list = z.tabs[zone];
    const accept = (e: React.DragEvent, at: number) => { if (!e.dataTransfer.types.includes(TAB_MIME)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'move'; setDrop({ zone, at }); };
    const dropAt = (e: React.DragEvent, at: number) => { const id = e.dataTransfer.getData(TAB_MIME); setDrop(null); if (!id) return; e.preventDefault(); e.stopPropagation(); set(moveTab(z, id, zone, at)); };
    return (
      <div className={`dock-rail-cluster dock-rail-cluster-${end === 't' ? 'top' : 'bottom'}`} data-drop-active={drop?.zone === zone ? 'true' : undefined}
        onDragOver={(e) => accept(e, list.length)} onDragLeave={() => setDrop(null)} onDrop={(e) => dropAt(e, list.length)}>
        {list.map((id, i) => (
          <button key={id} type="button" className={`dock-rail-tab ${z.on[zone] === id ? 'dock-rail-tab-active' : ''}`} data-drop-before={drop?.zone === zone && drop.at === i ? 'true' : undefined}
            title={`${TABS[id].title} (drag to another group)`} aria-label={TABS[id].title} aria-pressed={z.on[zone] === id} draggable
            onDragStart={(e) => { e.dataTransfer.setData(TAB_MIME, id); e.dataTransfer.setData('text/plain', TABS[id].title); e.dataTransfer.effectAllowed = 'move'; }}
            onDragOver={(e) => accept(e, i)} onDrop={(e) => dropAt(e, i)}
            onClick={() => set({ ...z, on: { ...z.on, [zone]: z.on[zone] === id ? null : id } })}>
            <Icon name={TABS[id].icon} size={17} />
          </button>
        ))}
      </div>
    );
  };
  return <nav className={`dock-rail mdl-rail mdl-rail-${side}`} aria-label={`${side === 'l' ? 'Left' : 'Right'} tabs`}>{cluster('t')}{cluster('b')}</nav>;
}

function Column({ side, zones, set, tabs }: { side: 'l' | 'r'; zones: Zones; set: (z: Zones) => void; tabs: Record<string, ReactNode> }) {
  const z = soundZones(zones), top = z.on[zoneOf(side, 't')], bottom = z.on[zoneOf(side, 'b')];
  const col = useRef<HTMLElement>(null), dragW = useRef<{ x: number; w: number; now: number } | null>(null), dragS = useRef<number | null>(null);
  if (!top && !bottom) return null;
  const w = side === 'l' ? z.wl : z.wr, share = side === 'l' ? z.sl : z.sr;
  const group = (zone: ZoneId, id: string, end: 'top' | 'bottom') => (
    <section className={`dock-group dock-group-${end}`} aria-label={TABS[id].title} style={top && bottom ? { flex: `${end === 'top' ? share : 1 - share} 1 0` } : undefined}>
      <header className="dock-group-header">
        <Icon name={TABS[id].icon} size={14} /><span className="dock-group-title">{TABS[id].title}</span>
        <div className="dock-group-actions">
          <button type="button" className="dock-group-action" title={`Minimise ${TABS[id].title}`} aria-label={`Minimise ${TABS[id].title}`} onClick={() => set({ ...z, on: { ...z.on, [zone]: null } })}>
            <Icon name={end === 'bottom' ? 'chevronDown' : side === 'l' ? 'panelLeftClose' : 'panelRightClose'} size={15} /></button>
        </div>
      </header>
      <div className="dock-group-body su-thin">{tabs[id]}</div>
    </section>
  );
  const bar = (
    <div className="mdl-wbar" role="separator" aria-orientation="vertical" title="Drag to make the panels wider or narrower"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragW.current = { x: e.clientX, w, now: w }; }}
      onPointerMove={(e) => { const d = dragW.current, c = col.current; if (!d || !c) return; d.now = Math.min(side === 'l' ? 520 : 560, Math.max(side === 'l' ? 200 : 240, d.w + (side === 'l' ? 1 : -1) * (e.clientX - d.x))); c.style.width = `${d.now}px`; }}
      onPointerUp={() => { const d = dragW.current; dragW.current = null; if (d) set(side === 'l' ? { ...z, wl: d.now } : { ...z, wr: d.now }); }} />
  );
  return (
    <>
      {side === 'r' && bar}
      <aside className={`mdl-col mdl-col-${side}`} ref={col} style={{ width: w }}>
        {top && group(zoneOf(side, 't'), top, 'top')}
        {top && bottom && (
          <div className="mdl-colbar" role="separator" aria-orientation="horizontal" title="Drag to share the height between the two groups"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); dragS.current = share; }}
            onPointerMove={(e) => {
              const c = col.current;
              if (dragS.current === null || !c) return;
              const r = c.getBoundingClientRect(), x = dragS.current = Math.min(0.85, Math.max(0.15, (e.clientY - r.top) / r.height)), g = c.querySelectorAll<HTMLElement>(':scope > .dock-group');
              if (g.length === 2) { g[0].style.flex = `${x} 1 0`; g[1].style.flex = `${1 - x} 1 0`; }
            }}
            onPointerUp={() => { const x = dragS.current; dragS.current = null; if (x !== null) set(side === 'l' ? { ...z, sl: x } : { ...z, sr: x }); }} />
        )}
        {bottom && group(zoneOf(side, 'b'), bottom, 'bottom')}
      </aside>
      {side === 'l' && bar}
    </>
  );
}

/** the selection's size and its materials */
function useSelInfo(doc: Doc | null) {
  const sel = useModel((s) => s.sel), osel = useModel((s) => s.osel), active = useModel((s) => s.active);
  const o = doc && active ? doc.objs[active] ?? null : null;
  // the selection's size and its materials
  const info = useMemo(() => {
    if (!doc) return null;
    const list: [Obj, number[] | undefined][] = osel.length ? osel.map((k) => doc.objs[k]).filter(Boolean).map((x) => [x, undefined]) : o && sel.length ? [[o, sel]] : [];
    if (!list.length) return null;
    const b = boxOf(list[0][0], list[0][1]);
    for (const [x, ids] of list.slice(1)) b.union(boxOf(x, ids));
    const size = b.isEmpty() ? null : b.getSize(new Vector3());
    const mats = new Map<string, number>();
    let n = 0;
    for (const [x, ids] of list) {
      const m = meshOf(x), want = ids ? new Set(ids) : null;
      for (let k = 0; k < m.id.length; k++) { if (m.id[k] < 0 || (want && !want.has(m.id[k]))) continue; const nm = x.mats[slotAt(m, k)] ?? ''; mats.set(nm, (mats.get(nm) ?? 0) + 1); n++; }
    }
    return { size, mats: [...mats].sort((a, b2) => b2[1] - a[1]), n };
  }, [doc, o, sel, osel]);

  return { info, o, sel, osel };
}

// ---- Edit: what is selected and what it can become, and the object worked in
function EditTab({ doc, ss }: { doc: Doc | null; ss: Session | null }) {
  const { info, o, sel, osel } = useSelInfo(doc);
  const vsel = useModel((s) => s.vsel), esel = useModel((s) => s.esel), setTk = useModel((s) => s.setTk), bev = useModel((s) => s.tk.bevel);
  // (the keys of Blender's tools, by the keys in use: Blender's own, or the editor's)
  const bl = useModel((s) => s.tk.keys) === 'blender', K = bl ? { fill: 'F', extrude: 'E', byDist: 'Alt+M' } : { fill: 'Alt+F', extrude: 'Alt+E', byDist: 'Alt+⇧M' };
  const minis = (...b: ([string, string, () => void, string?] | false)[]) => custom(`btns-${b.map((x) => (x ? x[0] : '')).join()}`, () => (
    <div className="veh-btns">{b.filter((x): x is [string, string, () => void, string?] => !!x).map(([label, tip, run, icon]) => <button key={label} type="button" className="car-btn" title={tip} onClick={run}>{icon && <Icon name={icon} size={13} />}{label}</button>)}</div>
  ));
  const stands = (x: Obj): string => {
    if (x.inst) return `One shape drawn ${x.inst.count.toLocaleString()} times`;
    const names = [x.name, ...x.path];
    if (names.some((n) => n.startsWith('drape'))) return 'Draped: it follows the ground, vertex by vertex';
    const g = names.map((n) => /^ground-([A-Za-z0-9]+)/.exec(n)?.[1]).find(Boolean);
    return g ? `On the ground under its group "${g}"` : 'At the model\'s own ground level';
  };
  const tk = useModel((s) => s.tk);
  const brush = BRUSHES.find((b) => b.id === tk.brush);
  // (the tool in hand, where it has more to set than the bar at the top has room for)
  const tool: Items = !ss ? [] : tk.tool === 'sculpt' ? [group('Sculpt', [
    gbody('tool-sculpt-b', [
      select('Brush', tk.brush, BRUSHES.map((b) => ({ value: b.id, label: b.name })), (v) => setTk({ brush: v as Brush }), { hint: brush?.hint }),
      slider('Size (m)', tk.radius, [0.02, 20, 0.01], (v) => setTk({ radius: v }), { hint: 'How far the brush reaches ([ and ] make it smaller and larger)' }),
      slider('Strength', tk.strength, [0.05, 5, 0.05], (v) => setTk({ strength: v }), { hint: 'How much each pass of the brush does' }),
      select('Falloff', tk.falloff, [{ value: 'soft', label: 'Soft' }, { value: 'sharp', label: 'Sharp' }, { value: 'flat', label: 'None: the same all over' }], (v) => setTk({ falloff: v as typeof tk.falloff }), { hint: 'How the brush fades from its middle to its edge' }),
      select('Mirror', tk.sym, [{ value: 'off', label: 'Off' }, { value: 'x', label: 'East to west' }, { value: 'z', label: 'North to south' }], (v) => setTk({ sym: v as typeof tk.sym }), { hint: 'The brush works on the other side of the object\'s middle too' }),
      buttons(button('More detail', () => ss.moreDetail(), { title: 'Each triangle of the selection (or of the object worked in) split in four: a brush moves vertices, and a flat wall has few' })),
      note('Alt: the brush the other way. Shift: smooth. With faces selected, the brush moves only those.', { inline: true }),
    ]),
  ], { tone: 'plain', key: 'tool-sculpt' })] : tk.tool === 'align' ? [group('Align', [
    gbody('tool-align-b', [
      select('Along', String(tk.alignAxis), [{ value: '1', label: 'Height' }, { value: '0', label: 'East to west' }, { value: '2', label: 'North to south' }], (v) => setTk({ alignAxis: Number(v) as 0 | 1 | 2 })),
      buttons(button('Lowest', () => ss.align('min'), { title: 'Every vertex of the selection to the lowest of them' }), button('Middle', () => ss.align('mid')), button('Highest', () => ss.align('max'))),
      buttons(button('Flat', () => ss.align('flat'), { title: 'Onto the flat through their middle, facing the way they face' })),
      note('Or click a point on the model: the selection takes its level. What joins the selection stretches after it.', { inline: true }),
    ]),
  ], { tone: 'plain', key: 'tool-align' })] : [];
  const items: Items = !doc || !ss ? [] : [
    ...tool,
    group(osel.length ? plural(osel.length, 'object') : vsel.length || esel.length ? 'Vertices and edges' : sel.length ? 'Selection' : 'Nothing selected', [
      !info && !vsel.length && !esel.length && note('Click the model to select: a face, a triangle, what is joined, a material, or a whole object (the picks by the tools; 1 to 5).', { inline: true }),
      info && section('What it is', [
        row('Triangles', info.n.toLocaleString()),
        info.size && row('Size', `${metres(info.size.x)} × ${metres(info.size.z)} × ${metres(info.size.y)} high`),
        custom('mats', () => (
          <div className="veh-isnow-row mdl-isnow">{info.mats.slice(0, 6).map(([n, c]) => (
            <button key={n} type="button" className="veh-chip" title={`${n || 'no material'}: ${plural(c)}. Click: take it in hand`} onClick={() => n && setTk({ look: n })}><Chip name={n} size={11} />{labelOf(n)}{info.mats.length > 1 && <b>{Math.round((c / info.n) * 100)}%</b>}</button>
          ))}{info.mats.length > 6 && <span className="veh-chip-more">+{info.mats.length - 6}</span>}</div>
        )),
      ]),
      info && section('Change it', [
        minis(['Duplicate', `A copy where it is, to move off (${mod('D')})`, () => ss.duplicate(), 'model.copy'], ['Flip', 'Turned to face the other way', () => ss.flip()],
          ['Two-sided', 'Each face given a back: seen from behind too', () => ss.twoSided()], ['Split', 'Each triangle into four', () => ss.split(), 'model.split'],
          ['Merge flat', 'The triangles selected merged where they form flat faces: each face made again with as few triangles as it takes (a flat wall: two)', () => ss.mergeFlat(), 'model.merge']),
        minis(['Mirror E–W', 'Mirrored east to west about its middle', () => ss.mirror(0, false), 'model.mirror'], ['N–S', 'Mirrored north to south', () => ss.mirror(2, false)],
          ['E–W copy', 'A mirrored copy beside it, to the east', () => ss.mirror(0, true)], ['N–S copy', 'A mirrored copy beside it', () => ss.mirror(2, true)]),
        minis(sel.length > 0 && !osel.length && ['Make an object', `The selection becomes an object of its own (${mod('G', true)})`, () => ss.separate(), 'model.objects'],
          osel.length > 1 && ['Join', `The objects made one (${mod('J')})`, () => ss.join(), 'model.merge'],
          ['Delete', 'Taken away (Delete)', () => ss.del(), 'model.delete']),
        minis(['Cut lines into', 'Objects of lines selected with the object to cut (Shift-click both): the lines cut into its surface, the lines objects taken away. Or one object\'s own lines drawn on it', () => ss.cutLines(), 'model.cutIn'],
          ['Add a model', 'Another model\'s objects added to this one (a file, a landmark, or what the window offers)', () => openAddModel(ss), 'model.addModel']),
      ]),
      (vsel.length > 0 || esel.length > 0) && section('Vertices and edges', [
        row('Selected', `${vsel.length} vertices, ${esel.length} edges`),
        minis(['Erase', 'A vertex takes every edge on it; an edge between flat faces joins them, else the faces go', () => ss.erasePath(), 'model.erase'],
          ['Merge', 'They meet at their middle', () => ss.mergePath(), 'model.merge'], ['Close', 'Two edges that meet, or three corners, closed into a triangle', () => ss.closePath(), 'model.close'],
          ['Their faces', 'The faces on them selected', () => ss.facesOfPath()]),
        minis(esel.length > 0 && ['Duplicate', `The edges copied as an object of lines, to move off or cut into an object (${mod('D')})`, () => ss.duplicate(), 'model.copy'],
          esel.length > 0 && ['Offset over surface', 'The Offset tool (I): press, then move: copies of the edges go across the surface; a click drops them (cut into it, as lines, or as its options say)', () => ss.setTool('inset'), 'model.inset'],
          ['Cut lines in', 'An object\'s own lines cut into it; or objects of lines selected with the object to cut', () => ss.cutLines(), 'model.cutIn']),
      ]),
      // (Kobina, 3 Dec 2026: "round/bevel/filet/scallop an edge or selected edges to change the shape there. controllable
      // by amount")
      (esel.length > 0 || ss.bevelLive) && section('Round edges', [
        select('Shape', bev.kind, [{ value: 'round', label: 'Round (a fillet)' }, { value: 'chamfer', label: 'Bevel (flat)' }, { value: 'scallop', label: 'Scallop (scooped)' }],
          (v) => setTk({ bevel: { ...bev, kind: v as typeof bev.kind } }), { hint: 'Round: an arc meeting both faces smoothly (on an edge going in, it fills the corner). Bevel: flat across. Scallop: scooped out about the edge. An open edge (a cloth\'s outline): its corners shaped so' }),
        slider('By', bev.w, [0.002, 2, 0.001], (v) => setTk({ bevel: { ...bev, w: v } }), { suffix: ' m', precision: 3, hint: 'How far back from the edge each face is cut, over the surface (an outline\'s corner: along each side)' }),
        bev.kind !== 'chamfer' && slider('Segments', bev.segs, [2, 32, 1], (n) => setTk({ bevel: { ...bev, segs: Math.round(n) } }), { hint: 'The steps across the round (the wheel, while rounding with the pointer)' }),
        minis(esel.length > 0 && ['Round them', 'The edges selected shaped as set here', () => ss.roundEdges(), 'model.bevel'],
          esel.length > 0 && [`With the pointer (${mod('B')})`, 'Move off the edges for more, the wheel for segments, or type how far; a click or Enter keeps it, Esc puts it back', () => ss.startBevel()]),
        ss.bevelLive && note('Shape, By and Segments change the edges just rounded (the same undo step).', { inline: true }),
      ]),
      (vsel.length > 0 || esel.length > 0 || sel.length > 0) && !osel.length && section('Clean up', [
        minis(['Straighten', 'The run of vertices onto the straight line between its two ends, spaced as they were', () => ss.blender.straighten()],
          ['Make round', 'Onto the circle that fits them best (a hole, a button, a pocket\'s curve)', () => ss.blender.round()],
          ['Even out', 'Spaced evenly along the line through them, its shape kept', () => ss.blender.even()]),
        minis(['Relax', 'The line through them smoothed: kinks and waves taken out, the ends kept', () => ss.blender.relax()],
          ['Flatten', 'Onto the flat that fits them best', () => ss.blender.flatten()],
          [`Fill (${K.fill})`, 'Two edges: the face between them. Three corners: a triangle. A ring of edges or vertices: the face across it', () => ss.blender.fill()]),
        minis([`Extrude (${K.extrude})`, 'The open edges selected drawn out into a strip, then moved', () => { ss.blender.extrude(); }],
          ['Merge by distance', `Vertices within 1 mm of each other met (${K.byDist})`, () => ss.blender.mergeByDistance(0.001)],
          ['Grow', `The selection a ring larger (${mod('=')})`, () => ss.blender.grow(1)], ['Shrink', `A ring smaller (${mod('-')})`, () => ss.blender.grow(-1)]),
      ]),
    ], { tone: 'selection', key: 'sel' }),
    o && group(o.name, [
      gbody('obj-b', [
        row('Triangles', `${trisOf(o).toLocaleString()}${o.inst ? ` × ${o.inst.count.toLocaleString()}` : ''}`),
        row('Stands', stands(o)),
        row('Made by', o.fresh ? 'You, here' : o.touched ? 'The script, then edited by hand' : 'The Blender script'),
        toggle('Hidden here', o.hidden, (v) => ss.setHidden([o.key], v), { hint: 'Out of this editor\'s picture only: the game still draws it' }),
        buttons(button('Rename', () => { const n = window.prompt('Its name (the game reads how it stands from it: drape…, ground-<group>-…)', o.name); if (n) ss.rename(o.key, n); })),
      ]),
    ], { tone: 'plain', key: 'obj', open: false }),
  ];
  return <Panel body items={items} />;
}

/** a group's own fields with no section round them (Kobina, 19 Nov 2026: a group that holds one section does not want
 *  that section's fold as well: the group folds) */
const gbody = (key: string, items: Items): Items[number] => custom(key, () => <div className="mdl-gbody"><Panel items={items} /></div>);

// ---- Remesh: Kobina's remesher's own panel as a tab (its page's Model, Reduce, Bake, Result and Save, with Apply), its
// toolbar in the options bar, and its view of the original beside the result in a window over the view
const fmtN = (n: number): string => Math.round(n).toLocaleString('en-US');
const secs = (ms: number): string => (ms < 995 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(ms < 9950 ? 1 : 0)} s`);
const setRm = (p: Partial<ReturnType<typeof useRemesh.getState>['options']>) => useRemesh.setState((r) => ({ options: { ...r.options, ...p } }));

/** the preview's look set (his page's toolbar), and the viewer brought up to it */
const rmLook = (p: { view?: 'split' | 'original' | 'result'; shading?: 'textured' | 'clay' | 'normals'; wire?: boolean; bakedNormals?: boolean }) => { useRemesh.setState(p); syncPreview(); };
/** a segmented control whose lit ground slides to the choice made (Kobina, 19 Nov 2026: "animate the segmented control") */
function SlideSeg<V extends string>({ label, value, items, pick }: { label: string; value: V | null; items: readonly { v: V; name: string; tip?: string; off?: boolean }[]; pick: (v: V) => void }) {
  const box = useRef<HTMLDivElement>(null), [thumb, setThumb] = useState<{ l: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('button[aria-checked="true"]');
    setThumb(el ? { l: el.offsetLeft, w: el.offsetWidth } : null);
  }, [value, items.length]);
  return (
    <div className="fmod-tools veh-path-pick mdl-seg" role="radiogroup" aria-label={label} ref={box}>
      {thumb && <i className="mdl-seg-thumb" aria-hidden="true" style={{ transform: `translateX(${thumb.l}px)`, width: thumb.w }} />}
      {items.map((x) => <button key={x.v} type="button" role="radio" aria-checked={value === x.v} className={value === x.v ? 'on' : ''} disabled={x.off} title={x.tip} onClick={() => pick(x.v)}>{x.name}</button>)}
    </div>
  );
}

function RemeshBar({ ss }: { ss: Session | null }) {
  const r = useRemesh(), stale = !!r.shown && JSON.stringify(r.shown) !== JSON.stringify(r.options);
  return (<>
    <button type="button" className={`car-btn ${stale ? 'mdl-stale' : ''}`} disabled={!ss || r.busy === 'Reading…'} title={`Remesh ${r.name} with the settings in the Remesh tab${stale ? ' (they have changed since the result on show)' : ''}`} onClick={() => ss && remeshNow(() => ss.remeshLoad())}>{r.busy && r.mesh ? 'Remesh again' : 'Remesh'}</button>
    <button type="button" className="car-btn mdl-ok" disabled={!r.mesh} title="The result put into the model (one undo step): each new face goes to the object, and takes the material, of the old face nearest it" onClick={() => ss?.remeshApply()}><Icon name="model.check" size={13} />Apply to the model</button>
    <label className="switch-row mdl-sw" title="The original beside the result, in a window over the view"><span>Preview</span>
      <button type="button" role="switch" aria-checked={r.preview} className={`sw${r.preview ? ' on' : ''}`} onClick={() => useRemesh.setState({ preview: !r.preview })}><i /></button></label>
    <span className="veh-hint">{r.error || r.busy || r.name}</span>
  </>);
}

function RemeshPreview() {
  const r = useRemesh(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) mountPreview(box.current); }, []);
  const both = !!r.mesh && r.view === 'split', st = r.mesh?.stats;
  const [split, setSplit] = useState(() => previewViewer()?.split ?? 0.5);
  const drag = (e: React.PointerEvent) => {
    const v = previewViewer(), el = box.current;
    if (!v || !el || !(e.buttons & 1)) return;
    const rect = el.getBoundingClientRect();
    v.split = Math.min(0.97, Math.max(0.03, (e.clientX - rect.left) / rect.width));
    v.invalidate();
    setSplit(v.split);
  };
  const flag = (on: boolean, icon: string, label: string, tip: string, set: (v: boolean) => void) => (
    <button type="button" className={`mdl-rm-flag ${on ? 'on' : ''}`} aria-pressed={on} title={tip} onClick={() => set(!on)}><Icon name={icon} size={14} />{label}</button>
  );
  return (
    <div className="mdl-rm" role="dialog" aria-label="Remesh preview" onPointerDown={(e) => e.stopPropagation()} onWheel={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      <div className="mdl-rm-view" ref={box}>
        {both && <div className="mdl-rm-divider" style={{ left: `${split * 100}%` }} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={drag}><i /></div>}
        {(!r.mesh || r.view !== 'result') && <div className="mdl-rm-tag a"><span>Original</span> <b>{fmtN(r.triangles)} tris</b></div>}
        {st && r.view !== 'original' && <div className="mdl-rm-tag b"><span>Remeshed</span> <b>{st.quads >= st.tris ? `${fmtN(st.quads)} quads` : `${fmtN(st.tris)} tris`}</b></div>}
        {!r.mesh && !r.busy && <div className="mdl-rm-wait">{r.shown ? 'The result was put into the model: this is the model as it is now. Remesh again to compare' : 'Remesh (in the bar at the top) to see the result beside the original'}</div>}
      </div>
      <header>
        <div className="mdl-rm-head-l"><Icon name="model.remesh" size={14} /><b>Remesh preview</b><span>{r.name}</span>
          {r.busy && <span className="mdl-rm-busy"><i style={r.share === null ? undefined : { width: `${Math.round(r.share * 60)}px` }} className={r.share === null ? 'run' : ''} />{r.busy}</span>}
          {r.error && <span className="mdl-rm-err" title={r.error}>{r.error}</span>}</div>
        <div className="mdl-rm-head-m">
          {flag(r.wire, 'model.mesh', 'Wireframe', 'The faces\' edges drawn over both', (v) => rmLook({ wire: v }))}
          {flag(r.bakedNormals, 'model.finish', 'Baked normals', 'The result drawn with the normal map baked for it', (v) => rmLook({ bakedNormals: v }))}
        </div>
        <div className="mdl-rm-head-r"><button type="button" className="veh-ghost" title="Close the preview" aria-label="Close the preview" onClick={() => useRemesh.setState({ preview: false })}><Icon name="x" size={15} /></button></div>
      </header>
      <div className="mdl-rm-foot">
        {/* (with no result on show there is only the original to see: Compare and Remeshed wait for one, and say so) */}
        <SlideSeg label="What is shown" value={r.mesh ? r.view : 'original'} pick={(v) => rmLook({ view: v })} items={([['split', 'Compare', 'The original left of the divider, the result right'], ['original', 'Original', 'The original alone'], ['result', 'Remeshed', 'The result alone']] as const).map(([v, name, tip]) => {
          const off = !r.mesh && v !== 'original';
          return { v, name, off, tip: off ? `${tip}: Remesh first (there is no result on show${r.shown ? ': the last one was put into the model' : ''})` : tip };
        })} />
        <span className="view-modes mdl-rm-shade" role="radiogroup" aria-label="Shading">
          {([['textured', 'textured', 'Textured: the model\'s colours, the result with its baked textures'], ['clay', 'white', 'Clay: the shape alone'], ['normals', 'normals', 'Normals: coloured by which way the surfaces face']] as const).map(([v, ball, tip]) => (
            <button key={v} type="button" role="radio" aria-checked={r.shading === v} aria-label={tip} title={tip} className={`view-mode ${r.shading === v ? 'on' : ''}`} onClick={() => rmLook({ shading: v })}><i className={`view-ball ${ball}`} aria-hidden="true" /></button>
          ))}
        </span>
      </div>
    </div>
  );
}

function MapThumb({ data, size, label }: { data: Uint8Array; size: number; label: string }) {
  const c = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!c.current) return;
    const thumb = Math.min(size, 256), k = size / thumb, small = new Uint8Array(thumb * thumb * 4);
    for (let y = 0; y < thumb; y++) for (let x = 0; x < thumb; x++) { const a = (Math.floor(y * k) * size + Math.floor(x * k)) * 4, d = (y * thumb + x) * 4; small[d] = data[a]; small[d + 1] = data[a + 1]; small[d + 2] = data[a + 2]; small[d + 3] = 255; }
    paint(c.current, small, thumb);
  }, [data, size]);
  return <figure className="mdl-rm-map"><canvas ref={c} /><figcaption>{label}</figcaption></figure>;
}

function RemeshTab({ ss }: { ss: Session | null }) {
  const r = useRemesh(), o = r.options, st = r.stats, m = r.mesh, tool = useModel((s) => s.tk.tool);
  const tris = o.mode === 'quads' ? o.target * 2 : o.target, max = targetMax();
  const count = (n: number) => setRm({ target: Math.round(Math.min(max, Math.max(TARGET_MIN, n))) });
  const items: Items = [
    tool !== 'remesh' && note('Remesh works on the objects selected, else the faces selected, else the whole model: press Remesh below (or take the Remesh tool, Y, to see the counts first).', { inline: true }),
    group('Reduce', [gbody('rm-reduce-b', [
      custom('rm-kind', () => (
        <div className="mdl-rm-kind"><span>Kind</span>
          <SlideSeg label="Kind of faces" value={o.mode} pick={(v) => setRm({ mode: v, crease: v === 'tris' ? 40 : 180, target: st ? defaultTarget(st.triangles) * (v === 'tris' ? 2 : 1) : o.target })}
            items={[{ v: 'quads', name: 'Quads', tip: 'Field-aligned quads (Instant Meshes): for organic shapes' }, { v: 'tris', name: 'Triangles', tip: 'Edge collapse: keeps hard edges, for walls, panels and machines' }] as const} />
        </div>
      )),
      custom('rm-count', () => (
        <div className="mdl-rm-count">
          {/* (one scrub field for his page's number and slider: its step grows with the count, as his slider's did) */}
          <ScrubField label="Count" value={o.target} min={TARGET_MIN} max={max} step={10 ** Math.max(1, Math.floor(Math.log10(Math.max(TARGET_MIN, o.target))) - 1)} precision={0} history={false}
            hint="The faces wanted: quads, or triangles. Drag the field, or click it to type" onChange={count} />
          {st && <div className="mdl-rm-share"><span>{(100 * tris / Math.max(1, st.triangles)).toFixed(tris / st.triangles < 0.1 ? 1 : 0)}% of the original</span><b>{o.mode === 'quads' ? `about ${fmtN(tris)} triangles` : ''}</b></div>}
        </div>
      )),
      o.mode === 'quads' && slider('Relax', o.smooth, [0, 8, 1], (v) => setRm({ smooth: v }), { hint: 'Rounds of evening the quads out along the surface' }),
      slider('Hard edges (°)', o.crease, [20, 180, 5], (v) => setRm({ crease: v }), { hint: 'Edges sharper than this stay sharp in the shading (and, for triangles, in the shape). 180: off' }),
      custom('rm-run', () => (
        <div className="mdl-rm-run">
          {/* (pressed with another tool in hand: the Remesh tool taken, the selection read in, then run) */}
          <button type="button" className="car-btn mdl-rm-primary" disabled={!ss || r.busy === 'Reading…'} title={tool === 'remesh' ? `Remesh ${r.name || 'the selection'}` : 'Remesh the selection: the objects selected, else the faces selected, else the whole model (the Remesh tool is taken for its preview)'}
            onClick={() => { if (!ss) return; if (tool !== 'remesh') ss.setTool('remesh'); remeshNow(() => ss.remeshLoad()); }}>{r.busy && m ? 'Remesh again' : 'Remesh'}</button>
          {(r.busy || r.error) && <p className={r.error ? 'mdl-rm-err' : 'mdl-rm-note'}>{r.error || r.busy}</p>}
        </div>
      )),
    ])], { tone: 'plain', key: 'rm-reduce' }),
    group('Bake', [gbody('rm-bake-b', [
      select('Texture size', String(o.size), [{ value: '512', label: '512' }, { value: '1024', label: '1K' }, { value: '2048', label: '2K' }, { value: '4096', label: '4K' }], (v) => setRm({ size: Number(v) })),
      slider('Chart angle (°)', o.uvAngle, [30, 75, 5], (v) => setRm({ uvAngle: v }), { hint: 'How far a face may lean from its UV chart\'s direction: lower gives more, flatter charts' }),
      toggle('Four samples a texel', o.samples === 4, (v) => setRm({ samples: v ? 4 : 1 }), { hint: 'Smoother, four times the time' }),
      note('The baked textures show in the preview and can be saved. The game draws a hand-built model by its materials, so Apply gives each new face the material of the old face nearest it.', { inline: true }),
    ])], { tone: 'plain', key: 'rm-bake', open: false }),
    group('Result', [gbody('rm-result-b', !m || !st ? [note('Nothing remeshed yet.', { inline: true })] : [
      row('Faces', m.stats.tris && m.stats.quads ? `${fmtN(m.stats.quads)} quads + ${fmtN(m.stats.tris)} triangles` : m.stats.quads ? `${fmtN(m.stats.quads)} quads` : `${fmtN(m.stats.tris)} triangles`),
      row('Triangles drawn', `${fmtN(m.stats.quads * 2 + m.stats.tris)} (${(100 * (m.stats.quads * 2 + m.stats.tris) / Math.max(1, st.triangles)).toFixed(1)}% of the original)`),
      row('Vertices', `${fmtN(m.stats.vertices)} (${fmtN(m.unwrap.vertices)} with UV seams)`),
      row('Distance from original', `${(m.stats.deviation * 100).toFixed(2)}% mean, ${(m.stats.deviationMax * 100).toFixed(1)}% most`),
      row('Open edges', m.stats.openEdges === 0 ? 'none: watertight' : `${fmtN(m.stats.openEdges)} (the original has ${st.openEdges ? fmtN(st.openEdges) : 'none'})`),
      row('UV charts', fmtN(m.unwrap.charts)),
      row('Time', [m.msRemesh ? `remesh ${secs(m.msRemesh)}` : '', r.maps ? `bake ${secs(r.maps.ms)}` : ''].filter(Boolean).join(', ') || '-'),
      r.maps && custom('rm-maps', () => (
        <div className="mdl-rm-maps"><MapThumb data={r.maps!.color} size={r.maps!.size} label="Base colour" /><MapThumb data={r.maps!.normal} size={r.maps!.size} label="Normal" /><MapThumb data={r.maps!.orm} size={r.maps!.size} label="AO · rough · metal" /></div>
      )),
    ])], { tone: 'plain', key: 'rm-result', open: false }),
    group('Save', [gbody('rm-save-b', [
      custom('rm-saves', () => (
        <div className="veh-btns">
          <button type="button" className="car-btn" disabled={!m || !r.maps} title="Triangles, tangents and the baked textures in one file" onClick={() => void saveGlb()}>GLB</button>
          <button type="button" className="car-btn" disabled={!m} title="The quads kept as quads, with UVs and normals" onClick={saveObj}>OBJ (quads)</button>
          <button type="button" className="car-btn" disabled={!r.maps} title="Each baked texture as a PNG" onClick={saveMaps}>Textures</button>
        </div>
      )),
    ])], { tone: 'plain', key: 'rm-save' }),
    group('Model', [gbody('rm-model-b', [
      row('Name', r.name || 'Nothing read in yet'),
      row('Triangles', st ? fmtN(st.triangles) : r.triangles ? fmtN(r.triangles) : '-'),
      row('Vertices', st ? `${fmtN(st.vertices)} (${fmtN(st.welded)} welded)` : '-'),
      row('Open edges', st ? fmtN(st.openEdges) : '-'),
      st && st.openEdges > 6 * Math.sqrt(st.triangles) && note('Many open edges (separate panels): triangles were chosen, which keep hard edges.', { inline: true }),
    ])], { tone: 'plain', key: 'rm-model' }),
  ];
  return <Panel body items={items} />;
}

// ---- Model: the file in hand, where it is shown, what it holds
function ModelTab({ doc, open, entry, onLevel, onWhere, onAssets }: { doc: Doc | null; open: ModelOpen; entry: LandmarkEntry; onLevel: (l: ModelOpen['level']) => void; onWhere: (w: ModelOpen['where']) => void; onAssets: () => void }) {
  const tk = useModel((s) => s.tk), setTk = useModel((s) => s.setTk), tris0 = useModel((s) => s.tris0);
  const now = doc ? docTris(doc) : 0;
  const items: Items = !doc ? [] : [
    group('Model', [
      gbody('model-b', [
        select('Shown', open.where, [{ value: 'window', label: 'Alone, in a studio' }, { value: 'world', label: 'In its blocks of the city' }], (v) => onWhere(v as ModelOpen['where']),
          { hint: 'In its blocks: where it stands, drawn by the game\'s own materials and light, with only its blocks of the city round it' }),
        // (a model's far version is often what cars hit too: listed once)
        select('File', open.level, LEVELS.filter((l) => l.id === 'full' || (l.id === 'low' ? !!entry.low : !!entry.col && entry.col !== entry.low && entry.col !== entry.file))
          .map((l) => ({ value: l.id, label: l.id === 'low' && entry.col === entry.low ? 'Far version, and what cars hit' : l.id === 'full' && entry.col === entry.file ? 'Model, and what cars hit' : l.name })), (v) => onLevel(v as ModelOpen['level']),
          { hint: 'Which of the model\'s files is in hand: each is edited and saved on its own' }),
        row('Objects', String(doc.order.length)),
        row('Triangles', `${now.toLocaleString()}${now !== tris0 ? ` (${now > tris0 ? '+' : '−'}${Math.abs(now - tris0).toLocaleString()} since it opened)` : ''}`),
        row('By hand', `${doc.order.filter((k) => doc.objs[k].touched).length} object${doc.order.filter((k) => doc.objs[k].touched).length === 1 ? '' : 's'}${doc.deleted.length ? `, ${doc.deleted.length} taken away` : ''}`),
        select('Grid', String(tk.grid), GRIDS.map(([v, n]) => ({ value: String(v), label: n })), (v) => setTk({ grid: Number(v) }), { hint: 'Moves, drawn shapes, pushes and slices stop on a grid of this size' }),
        button('Add to the assets…', onAssets, { title: 'A copy of the model as it is now, whole, in the asset library (Imported), to place anywhere' }),
      ]),
    ], { tone: 'plain', key: 'model' }),
  ];
  return <Panel body items={items} />;
}

/** the Model tab of a model of the asset library: its name in the library, where it is shown, Save */
function AssetTab({ open, onWhere, onSave }: { open: ModelOpen; onWhere: (w: ModelOpen['where']) => void; onSave: () => void }) {
  const doc = useModel((s) => s.doc), tk = useModel((s) => s.tk), setTk = useModel((s) => s.setTk), dirty = useModel((s) => isDirty(s));
  const rename = (v: string) => { const o = useModel.getState().open; if (o && v.trim()) useModel.setState({ open: { ...o, title: v.trim() }, saved: null }); };
  const n = doc ? docTris(doc) : 0;
  const items: Items = !doc ? [] : [
    group('Model', [
      gbody('asset-b', [
        text('Name', open.title, rename),
        select('Shown', open.where, [{ value: 'window', label: 'Alone, in a studio' }, { value: 'world', label: 'In the game' }], (v) => onWhere(v as ModelOpen['where']),
          { hint: open.spot?.place ? 'In the game: where its placement stands (held out of the game while it is in hand)' : 'In the game: at the ground in the middle of the view as it went there, with its blocks round it' }),
        row('In the assets', open.asset ? `Yes (${open.asset})` : 'Not yet: Save adds it'),
        ...(open.spot && open.where === 'world' ? [row('Stands at', `${open.spot.x.toFixed(1)} E, ${open.spot.y.toFixed(1)} N, ${open.spot.z.toFixed(1)} m${open.spot.place ? ' (a placement)' : ''}`)] : []),
        row('Objects', String(doc.order.length)),
        row('Triangles', n.toLocaleString()),
        select('Grid', String(tk.grid), GRIDS.map(([v, l]) => ({ value: String(v), label: l })), (v) => setTk({ grid: Number(v) }), { hint: 'Moves, drawn shapes, pushes and slices stop on a grid of this size' }),
        button(open.asset ? (dirty ? 'Save to the assets' : 'Saved in the assets') : 'Add to the assets', onSave, { title: open.asset ? 'Its file in the library written again' : `Written into the asset library (Imported)${open.where === 'world' && !open.spot?.place ? ', and placed in the game where it stands' : ''}` }),
      ]),
    ], { tone: 'plain', key: 'asset' }),
  ];
  return <Panel body items={items} />;
}

/** a copy of the model in hand added to the asset library, under a name */
function AddToAssets({ title, onClose }: { title: string; onClose: () => void }) {
  const [name, setName] = useState(title), [busy, setBusy] = useState('');
  const go = async () => { setBusy('Adding…'); if (await saveToAssets(name)) onClose(); else setBusy(useModel.getState().status); };
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') onClose(); if (e.key === 'Enter') void go(); }}>
      <div className="veh-ask" role="dialog" aria-modal="true" aria-label="Add to the assets">
        <h3><Icon name="model.toAssets" size={16} /> Add to the assets</h3>
        <p>A copy of the model as it is now, every object, goes into the asset library (Imported), to place anywhere. The model in hand is not changed{useModel.getState().open?.kind === 'landmark' ? ' (its own Save still writes the landmark)' : ''}.</p>
        <input className="mdl-addm-q" autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="Its name in the library" placeholder="Its name in the library" />
        {busy && <p className="mdl-addm-busy">{busy}</p>}
        <div className="veh-ask-btns">
          <button type="button" className="veh-ask-main" disabled={!name.trim() || busy === 'Adding…'} onClick={() => void go()}>Add</button>
          <button type="button" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

function MaterialTab({ doc, ss }: { doc: Doc; ss: Session }) {
  const { info, o } = useSelInfo(doc);
  return <Looks doc={doc} ss={ss} o={o} selLook={info && info.mats.length === 1 ? info.mats[0][0] : null} has={!!info} />;
}

// ---- materials: the one in hand (the selection's, where it has one), changed; the object's, the model's, new ones
function Looks({ doc, ss, o, selLook, has }: { doc: Doc; ss: Session; o: Obj | null; selLook: string | null; has: boolean }) {
  const hand = useModel((s) => s.tk.look), setTk = useModel((s) => s.setTk);
  const [whole, setWhole] = useState(false);
  const name = selLook || hand, spec = specOf(name);
  const gesture = useRef<{ t: number; from: Doc; was: string } | null>(null);
  /** the material in the panel made `next`: on the selection, or (whole) wherever the model has it; a run of changes
   *  within a second or so is one undo step */
  const change = (next: LookSpec) => {
    const to = nameOf(next), s = useModel.getState(), now = performance.now();
    if (to === name || !s.doc) return;
    if (!has && !whole) { setTk({ look: to }); return; }
    const g = gesture.current && now - gesture.current.t < 1200 && s.past[s.past.length - 1]?.doc === gesture.current.from ? gesture.current : null;
    const from = g?.from ?? s.doc, was = g?.was ?? name;
    // (made again from the document as the run of changes found it, so the steps between leave nothing behind)
    if (g) useModel.setState({ doc: from, past: s.past.slice(0, -1) });
    if (whole) ss.changeLook(was, to, true, `${labelOf(was)} changed wherever the model has it`); else ss.applyLook(to);
    gesture.current = { t: now, from, was };
    setTk({ look: to });
  };
  const set = (p: Partial<LookSpec>) => change({ ...spec, ...p });
  const inObj = o ? [...new Set(o.mats)].filter(Boolean) : [];
  const inModel = useMemo(() => { const all = new Set<string>(); for (const k of doc.order) for (const n of doc.objs[k].mats) if (n) all.add(n); return [...all].sort(); }, [doc]);
  // (the vehicles window's look panel, src/editor/ui/look/LookPanel.tsx: Kobina, 19 Nov 2026, "the materials pane should
  // be like the vehicles material pane (extended with what we have here that isn't there)". What is here and not there:
  // the object's and the model's own materials and the starters as its first sections, a hand-built model's finishes in
  // place of the textures, and the rows under it: kind, wear, a glass's rooms, a mural's tile, the change made everywhere)
  const tile = (n: string, key: string, label?: string): OwnLook => ({ key, name: label ?? labelOf(n), spec: toMaterial(n), on: n === name, hint: `${n}\nClick: ${has ? 'the selection takes it' : 'take it in hand (Paint lays it)'}`, pick: () => { gesture.current = null; ss.applyLook(n); } });
  const finishes: OwnLook[] = FINISHES.map((f) => {
    const n = nameOf({ ...spec, kind: 'solid', finish: f.id, rough: null, metal: null });
    return { key: f.id, name: f.name, spec: toMaterial(n), on: spec.kind === 'solid' && spec.finish === f.id, hint: f.hint, pick: () => set({ kind: 'solid', finish: f.id, rough: null, metal: null }) };
  });
  const extra = (
    <div className="mdl-look-extra">
      <label className="mdl-look-row"><span>Kind</span>
        <select value={spec.kind} onChange={(e) => set({ kind: e.target.value as LookKind })}>
          <option value="solid">Solid</option><option value="glass">Mirror glass</option><option value="clear">Clear glass</option><option value="mural">Mural</option>
        </select></label>
      {spec.kind === 'solid' && <ScrubField label="Wear" suffix="%" value={Math.round((spec.wear ?? 0.3) * 100)} min={0} max={100} step={1} precision={0} history={false} hint="How weathered: streaks, stains and patches" onChange={(v) => set({ wear: v / 100 })} />}
      {spec.kind === 'glass' && <>
        <ScrubField label="Mirror" suffix="%" value={Math.round(spec.refl * 100)} min={0} max={100} step={1} precision={0} history={false} hint="How much it reflects" onChange={(v) => set({ refl: v / 100 })} />
        <label className="mdl-look-row" title="Lit rooms show behind it at night"><span>Rooms</span><input type="checkbox" checked={spec.rooms} onChange={(e) => set({ rooms: e.target.checked })} /></label>
      </>}
      {spec.kind === 'clear' && <ScrubField label="Solid" suffix="%" value={Math.round(spec.opacity * 100)} min={2} max={90} step={1} precision={0} history={false} hint="How solid it is seen face on" onChange={(v) => set({ opacity: v / 100 })} />}
      {spec.kind === 'mural' && <ScrubField label="Tile" value={spec.tile + 1} min={1} max={16} step={1} precision={0} history={false} hint="Its tile in the murals' atlas" onChange={(v) => set({ tile: Math.round(v) - 1 })} />}
      <label className="mdl-look-row mdl-look-all" title="On: a change here changes this material wherever the model has it. Off: only the selection takes the change (as a material of its own)">
        <input type="checkbox" checked={whole} onChange={(e) => { setWhole(e.target.checked); gesture.current = null; }} /><span>Change it everywhere the model has it</span></label>
      <code className="mdl-look-name" title="The material's name in the file: the game reads its look from it">{name}</code>
    </div>
  );
  return (
    <LookPanel spec={toMaterial(name)} history={o?.name ?? 'Material'} simple noMetal={spec.kind === 'solid' && spec.finish === 'thatch'} begin={() => { /* a run of changes is one step: `change` */ }}
      onChange={(next) => change(fromMaterial(next, spec))}
      own={{ label: o ? `In ${o.name}` : 'In the object', items: inObj.map((n) => tile(n, `o:${n}`)) }}
      more={[{ key: 'model', label: 'In the model', items: inModel.filter((n) => !inObj.includes(n)).map((n) => tile(n, `m:${n}`)) }, { key: 'new', label: 'New', items: STARTERS.map((x) => tile(x.look, `n:${x.look}${x.name}`, x.name)) }]}
      finishes={{ label: 'Finish', items: finishes }} extra={extra} />
  );
}

// ---- the help
function Help({ world, onClose }: { world: boolean; onClose: () => void }) {
  const HELP: { title: string; icon: string; rows: [string[], ReactNode][] }[] = [
    { title: 'Look around', icon: 'orbit', rows: world ? [
      [['Drag'], 'With Move, Turn, Stretch, Distort or Skew: turn the view. With Select: a box'], [['Right-drag', 'Wheel'], 'The editor\'s own: move across, come closer'],
      [['O', 'H', 'Z'], 'Orbit, pan and zoom with the left button'], [['F'], 'Fly to the selection'], [['Esc'], 'Let go, then leave'],
    ] : [
      [['Drag'], 'With Move, Turn, Stretch, Distort or Skew: turn the view. With Select: a box'], [['Right-drag', 'O'], 'Turn the view (with Move or Turn in hand: move across)'], [['Middle-drag', 'H'], 'Move across'], [['Z'], 'Zoom: drag up or down'],
      [['Wheel'], 'Come closer, towards what is under the pointer'], [['F'], 'The selection (or the model) in view'], [['Esc'], 'Let go, then close'],
    ] },
    { title: 'Where', icon: 'model.world', rows: [
      [['Studio'], 'Bottom left: the model alone, on a floor grid of 1 m and 10 m squares'],
      [['In the game'], 'Where it stands, with only its blocks of the city round it, drawn by the game\'s own materials and light. The game draws only when the view or the model changes'],
      [['File'], 'The Model tab: the model, its far version (Low and Medium), and what cars hit. Each is edited and saved on its own'],
      [['Tabs'], 'Objects, Edit, Material, Model: a click on a tab at the window\'s edge shows or shuts it; drag a tab to another group (top or bottom, either side)'],
    ] },
    { title: 'Selecting', icon: 'select', rows: [
      [['V'], 'Select. Again: the next pick'], [['1', '2', '3', '4', '5'], 'With Select in hand: a click takes an object, a face, a triangle, everything joined, a material. With A in hand (1 2 3): vertices and edges, vertices, edges'],
      [['Alt'], 'Held with Move or Turn: the vertices and edges shown, a click takes one, a drag a box of them (as A does: its Both, Vertices or Edges), Shift or Ctrl adds; let go, the gizmo moves them'],
      [['1–5', 'Alt+1–3'], 'With Move or Turn: what a click takes (Select\'s object, face, triangle, joined, material); what an Alt-click takes (A\'s both, vertices, edges). With Stretch, Distort or Skew: 1 to 5 as Select\'s'],
      [[`${ADD_KEY}-click`], 'Add to the selection, or take out of it'], [['Alt-click'], 'Take away'], [['Double click'], 'Everything joined'],
      [[mod('A'), mod('I'), 'Esc'], 'All, invert, none'], [['Right-click'], 'The menu'], [['Objects'], `The list on the left: ${ADD_KEY} adds a row, Shift a run of rows; the eye hides one here; a double click renames`],
    ] },
    { title: 'Moving', icon: 'move', rows: [
      [['M', 'R', 'S'], 'Move, turn, stretch with the gizmo: faces take their corners with them, so what joins them stretches'],
      [['S', 'Alt'], 'Stretch: a handle stretches from the side opposite it, which stays; with Alt held, from the middle, both sides at once (the cube in the middle: every way)'],
      [['D', 'again'], 'Distort, then Skew (Photoshop\'s; also in the right-click menu, under Transform): a box round the selection, drawn as the gizmos are. Distort: a yellow corner dragged anywhere, an edge\'s middle (its two corners) or a face\'s square (its four). Skew: a corner goes along one of its edges, an edge\'s middle or a face\'s square slides it along itself. Alt: the opposite one the other way; Shift: one way only; Esc puts it back'],
      [['Lift off'], 'In the options: the faces come away from what they were joined to instead'], [['Grid'], 'Moves and drawings stop on it (1 cm to 1 m); turns, every 15°'],
      [[mod('D')], 'Duplicate: a copy where it is, then moved off'], [['Mirror'], 'East to west, north to south, with or without the original'],
    ] },
    { title: 'Vertices, edges, lines', icon: 'model.vsel', rows: [
      [['A'], 'Select vertices and edges: click near one, drag a box. Again: vertices and edges, vertices, edges (or 1 2 3)'], [['L'], 'Line: from point to point over vertices and edges. Across a face it splits it; closing a loop makes a face'],
      [['Delete'], 'Erase: a vertex takes its edges; an edge between flat faces joins them'], [['Merge', 'Close'], 'Vertices met at their middle; two edges or three corners closed into a triangle'],
      [['W', 'X'], 'Mesh: every triangle\'s edges. See through: those behind too'],
    ] },
    { title: 'Faces', icon: 'model.push', rows: [
      [['⇧R', 'C', 'N'], 'Rectangle, ellipse (corner to corner), polygon: on a face, cut into it where it fits, else standing on it; on open ground, a new object'],
      [['Corners'], 'In the options, for the rectangle and the polygon (three sides: a triangle): sharp, rounded, scooped or cut, and by how far'],
      [['⇧A', '⇧S'], 'Arc: its two ends, then its bow. Spline: point after point, closed by a click on the first (or Enter, or a double click)'],
      [['L'], 'Line on open ground: point after point; back at the first (or Enter) it becomes a face, a new object'],
      [['P'], `Push/Pull: a face out or in, walls from its edge. ${ADD_KEY} leaves a face where it was`],
      [['I'], 'Offset: the face\'s edge drawn again inside it (a window\'s frame; then Push/Pull the panel), or outside it (a border round a slab)'],
      [['U'], 'Follow Me: click a face, then the face whose edge it goes round (a cornice round a roof); or select a path\'s edges first, then click the face'],
      [['K', 'Tab'], 'Slice: an edge cut round the object (or the selection) at the pointer: level, or upright'],
      [['2.4', 'Enter'], 'Type a measurement while drawing: metres (or 250mm, 30cm); 0.4,1.2 a rectangle; 32s a circle\'s sides'],
    ] },
    { title: 'Fixing', icon: 'model.align', rows: [
      [['J'], 'Align: the faces, vertices or objects selected brought to one level (lowest, middle, highest) in height or across, made flat, or to the level of a point you click'],
      [['Y'], 'Remesh: the objects selected, the faces selected, or the whole model made again with fewer triangles (hard edges kept) or as even quads (round shapes). New faces take the nearest old face\'s material'],
    ] },
    { title: 'Making', icon: 'model.box', rows: [
      [['G'], 'Add a shape (hold its button for the list): box, cylinder, cone, ball, plane, roof, steps. A new object where you click, then stretched'],
      [[mod('G', true), mod('J')], 'The selection made an object of its own; objects joined into one'],
      [[mod('G'), mod('U')], 'Group the objects selected (a layer of the Objects list); ungroup'],
      [[`${MAC ? '⌘⌥' : 'Ctrl+Alt+'}G`], 'Sit on the layer below: kept to its surface, however either is moved or reshaped; again, let go'],
      [[mod('L', true), `${MAC ? '⌥⇧⌘' : 'Ctrl+Alt+Shift+'}L`], 'Lock the objects selected (a click in the picture passes through them; their rows still take them), or unlock; unlock all'],
      [['B', 'Alt-click'], 'Paint: the material in hand on a face; Alt takes one up'], [['E'], 'Eraser'], [['T'], 'Measure between two points'],
    ] },
    { title: 'Sculpting', icon: 'model.sculpt', rows: [
      [['Q'], 'Sculpt (hold its button for the brushes): Draw, Clay, Layer, Inflate, Crease, Pinch, Smooth, Flatten, Fill, Scrape, Grab, Snake hook, Nudge, Twist'],
      [['Edit tab'], 'With Sculpt in hand: the brush, its size, strength and falloff, and Mirror (the brush on the other side of the object too)'],
      [['Alt', 'Shift'], 'Alt: the brush the other way (in, not out). Shift: smooth, with any brush'],
      [['⇧ + letter'], 'Each brush has a key with Shift (shown in the brushes\' list); Q again takes the next brush; G again the next shape to add'], [['[', ']'], 'The brush smaller, larger'],
      [['More detail'], 'In the options: the triangles split in four. A brush moves vertices; a flat wall has few until it is split'],
      [['Selection'], 'With faces selected the brush moves only those'],
    ] },
    { title: 'Blender\'s tools on the editor\'s keys (Clay, the Keys switch at the top)', icon: 'move', rows: [
      [['M', 'R', 'S', 'again'], 'With Move, Turn or Stretch in hand: the selection moved, turned, stretched with the pointer, no handle (Blender\'s G R S): X Y Z, figures typed, Enter or a click keeps it, Esc puts it back'],
      [['⇧O', 'Wheel'], 'Proportional editing: what is round the selection follows a move with the keys, fading over its reach'],
      [['Alt+S'], 'Shrink/Fatten'], [['Alt+E'], 'Extrude: the open edges selected drawn out into a strip, then moved'],
      [['Alt+F'], 'Fill: two edges into a face, three corners into a triangle, a ring into the face across it'],
      [['Alt+M', 'Alt+⇧M'], 'Merge at their middle; merge those within 1 mm'], [[mod('L'), 'Alt+L'], 'Everything joined to the selection; to what is under the pointer'],
      [[mod('B'), 'Wheel'], 'Round, bevel or scallop the edges selected with the pointer (Blender\'s bevel): move off them for more, the wheel for segments, type how far; the Edit tab\'s Round edges sets the shape'],
      [[mod('='), mod('-')], 'The selection grown, shrunk by a ring'], [['Alt+A'], 'None'], [[mod('M')], 'Mirror: then X, Y or Z'],
      [['Alt+H', 'Alt+⇧H'], 'Hide the objects selected (none selected: show all); hide the others'],
      [['Tab'], 'With Select in hand: objects or faces (with Slice: its way)'], [['Num 1 3 7', 'Num 0', 'Num .'], 'From the front, the side, above (Ctrl: the other side); home; the selection framed'],
    ] },
    { title: 'Blender keys (the Keys switch at the top)', icon: 'move', rows: [
      [['G', 'R', 'S'], 'Move, turn, stretch the selection with the pointer, no handle: a click or Enter keeps it, Esc or a right click puts it back'],
      [['X', 'Y', 'Z'], 'Locked to that axis; twice: the selection\'s own (Z its normal); three times: free. Shift with one: the plane of the other two'],
      [['2.5', 'cm', 'mm', '-'], 'Type the amount: metres (or 25mm, 2cm), degrees for a turn, times for a stretch; - turns it round. Ctrl: in steps'],
      [['O', 'Wheel'], 'Proportional editing: what is round the selection follows, fading over its reach (the wheel while moving; the Falloff beside the switch)'],
      [['Alt+S'], 'Shrink/Fatten: the selection along its normals'], [['E'], 'Extrude: the open edges selected drawn out into a strip, then moved'],
      [['F'], 'Fill: two edges into a face between them, three corners into a triangle, a ring of edges or vertices into the face across it'],
      [['M', 'Alt+M'], 'Merge at their middle; merge those within 1 mm'], [['L', mod('L')], 'Everything joined to what is under the pointer; to the selection'],
      [[mod('B'), 'Wheel'], 'Bevel: round, bevel or scallop the edges selected with the pointer; the wheel for segments, type how far'],
      [[mod('='), mod('-')], 'The selection grown, shrunk by a ring'], [['A', 'Alt+A', mod('I')], 'All, none, the others'],
      [['H', 'Alt+H', '⇧H'], 'Hide the objects selected; show all; hide the others'], [['⇧D'], 'Duplicate, then move'], [[mod('M')], 'Mirror: then X, Y or Z'],
      [['1', '2', '3', 'Tab'], 'Vertices, edges, faces; objects or faces'], [['Num 1 3 7', 'Num 0', 'Num .'], 'From the front, the side, above (Ctrl: the other side); home; the selection framed'],
      [['Clean up'], 'In the Edit tab: Straighten, Make round, Even out, Relax, Flatten the vertices selected (a crooked edge, a wavy seam)'],
    ] },
    { title: 'Materials', icon: 'model.paint', rows: [
      [['Material'], 'Its tab: the selection\'s, or the one in hand. Its kind, finish, colour, how rough, metallic and worn'],
      [['Swatches'], 'The object\'s, the model\'s, and new ones: a click gives it to the selection'],
      [['Everywhere'], 'Ticked: a change alters the material wherever the model has it'],
    ] },
    { title: 'Keeping it', icon: 'save', rows: [
      [[mod('Z'), mod('Z', true)], 'Undo, redo (and their lists)'], [[mod('S')], 'Save: the model\'s file is written and the game draws it at once'],
      [['By hand'], 'An object you change is yours from then on: the Blender script still makes the others, and your objects are laid over it each time it runs'],
      [['Triangles'], 'In the status bar: the count, and how many more or fewer than when it opened. Every one is drawn in the view and in the shadows'],
    ] },
  ];
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="veh-help" role="dialog" aria-modal="true" aria-label="Help">
        <header>
          <h3><Icon name="model.help" size={18} /> Model editor: help</h3>
          <button type="button" className="veh-ghost" title="Close (Esc)" aria-label="Close" onClick={onClose}><Icon name="x" size={16} /></button>
        </header>
        <div className="veh-help-grid">
          {HELP.map((g) => (
            <section key={g.title}>
              <h4><Icon name={g.icon} size={14} /> {g.title}</h4>
              <dl>{g.rows.map(([keys, what], k) => <Fragment key={k}><dt>{keys.map((x) => <kbd key={x}>{x}</kbd>)}</dt><dd>{what}</dd></Fragment>)}</dl>
            </section>
          ))}
        </div>
        <p className="veh-help-foot">Press <kbd>?</kbd> for this help at any time; <kbd>Esc</kbd> closes it.</p>
      </div>
    </div>
  );
}
