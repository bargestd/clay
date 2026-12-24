// The Adam window (docs/adam/ui-spec.md), in the frame of Clay's model editor (src/editor/model/ModelEditor.tsx,
// model.css: `mdl-v2`):
// - a bar at the top: the character and its row id; Save, undo, redo; the tool's options; the camera's tools, the
//   framings and the lens; help and close;
// - the main editor's tab groups either side of the view (Characters and Presets on the left, Body and Character on
//   the right), a top and a bottom group sharing each column's height; a tab dragged to another group moves there;
// - the view, with the age slider floating at its top (AgeSlider.tsx), the view gizmo at its top right (under the
//   slider where they would meet) and the toolbox floating at its foot (Presets, Body's tools, Head's
//   tools, and the later modes, off, naming the phase that brings each);
// - a status bar: the lighting (studio, or the game's sun at an hour), the numbers, the tool's hint, the age slider
//   on or off, and how the body is shown (the mesh, skin or clay).
// The state and the worker are model.ts's; this file draws them.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Ray, type Quaternion } from 'three';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { contextMenuSession, openMenuAt } from '@sculptor/ui/ContextMenu';
import { MENU_ITEM, type MenuItem, type MenuSection } from '@sculptor/core/contextMenu';
import { Panel, PanelOrderScope } from '../ui/panel/Panel';
import { panelGroupsKey, setPanelGroupsOpen } from '@sculptor/ui/controls';
import { UndoRedo } from '../ui/HistoryMenu';
import { ViewGizmo, type GizmoKey, type ViewGizmoDriver } from '../ui/ViewGizmo';
import { CompactTabbedView, type CompactTab } from '../ui/CompactTabbedView';
import { CAMERA_TOOLS, toolCursor } from '../gizmo';
import { button, buttons, custom, group, note, section, type Items } from '../ui/panel/items';
import { DNA_RANGES } from '../../human/dna.gen';
import { MEASURES, type MeasureName } from '../../human/protocol';
import { ParamField, paramField, type ParamPreset } from '../ui/panel/paramField';
import {
  HUMANS, MACROS, MEASURE_TITLES, MODES, PINS_MAX, charactersOf, getParam, heightCm, heightOfCm, isPinned, rangeOf, useHuman,
  type BodyTool, type Control, type HumanEditor, type Mode, type ParamPath,
} from './model';
import { FRAMINGS, LENSES, type Framing, type Lens, type Look } from './stage';
import { LADDER } from '../../human/ladder';
import { LEVELS_TOOL_DEF, LEVEL_NAMES, LevelsOptions, LevelsPanel, SHOWN_LEVELS, levelsHint, showLevel, useLevels } from './LevelsPanel';

import { HEAD_TOOLS, setDots, useHead, type HeadTool } from './head';
import { BlendSlots, HEAD_TOOL_DEFS, HeadOptions, HeadPanel, headHint } from './HeadPanel';
import { EXPR_TOOL_DEF, ExprOptions, ExprPanel, ExprTransport, exprHint, playClip } from './ExprPanel';
import { ExprDriver, useExpr } from './expr';
import { SKIN_TOOL_DEF, SkinOptions, SkinPanel, skinHint } from './SkinPanel';
import { EYES_TOOL_DEF, EyesOptions, EyesPanel, eyesHint } from './EyesPanel';
import { HAIR_TOOL_DEF, HairOptions, HairPanel, HairPresets, hairHint, useHairLookSync } from './HairPanel';
import { WindControl } from './WindControl';
import { WetControl, useWetSync } from './WetControl';
import { DirtControl, useDirtSync } from './DirtControl';
import { BODY_HAIR_TOOL_DEF, BodyHairOptions, BodyHairPanel, bodyHairHint } from './BodyHairPanel';
import { ClothingPresets, WARDROBE_TOOL_DEF, WardrobeOptions, WardrobePanel, wardrobeHint } from './wardrobe/WardrobePanel';
import { WardrobeDriver } from './wardrobe/driver';
import { GarmentPanel } from './wardrobe/GarmentPanel';
import { useGarmentTab } from './wardrobe/garmentTab';
import { disposeImporter } from './wardrobe/ImporterPanel';
import { ANIM_TOOL_DEF, AnimPanel, POSE_TOOL_DEF, PoseOptions, PosePanel, RIG_TOOL_DEF, RigPanel, animHint, poseHint, rigHint } from './PosePanel';
import { PoseEditor, STARTS, poseKey, savedPoses, savedState, startState, usePose, type PoseState } from './pose';
import { AnimBar } from './AnimBar';
import { AgeSlider, ageSliderKey } from './AgeSlider';
import { AgeNotice } from './wardrobe/AgeNotice';
import { NewCharacterDialog } from './NewCharacter';
import { RefImagesView } from './RefImagesPanel';
import '../ui/carsLibrary.css';
import '../model/model.css';
import './human.css';
import './icons';

const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const mod = (k: string, shift = false) => (MAC ? `⌘${shift ? '⇧' : ''}${k}` : `Ctrl+${shift ? 'Shift+' : ''}${k}`);
const FRAMING_TITLES: Record<Framing, string> = { face: 'Face', body: 'Body', far: 'Far', hands: 'Hands', feet: 'Feet' };
const GIZMO_TITLES: Record<GizmoKey, string> = {
  'z+': 'From the front', 'z-': 'From the back', 'x+': 'From their left', 'x-': 'From their right', 'y+': 'From above', 'y-': 'From below', home: 'The body from the front',
};

// ---- the toolbox: Presets and Body's tools, then the later modes (off until their phase)
type ToolId = 'presets' | BodyTool | HeadTool | 'expr' | 'skin' | 'eyes' | 'hair' | 'bodyHair' | 'wardrobe' | 'rig' | 'pose' | 'anim' | 'levels';
/** the modes whose tool is their own (the mode is the tool) */
const MODE_TOOLS = ['presets', 'expr', 'skin', 'eyes', 'hair', 'bodyHair', 'wardrobe', 'rig', 'pose', 'anim', 'levels'] as const;
const isModeTool = (t: string): t is (typeof MODE_TOOLS)[number] => (MODE_TOOLS as readonly string[]).includes(t);
const isHead = (t: ToolId): t is HeadTool => (HEAD_TOOLS as readonly string[]).includes(t);
interface ToolDef { id: string; icon: string; label: string; key?: string; hint: string; off?: string }
const LATER_ICONS: Partial<Record<Mode, string>> = {
  head: 'chm.head', expr: 'chm.expr', skin: 'chm.skin', eyes: 'chm.eyes', hair: 'chm.hair', bodyHair: 'chm.bodyHair', wardrobe: 'chm.wardrobe',
  rig: 'chm.rig', pose: 'chm.pose', anim: 'chm.anim', levels: 'chm.levels', export: 'chm.export',
};
const later = (ids: Mode[]): ToolDef[] => ids.map((id) => {
  const m = MODES.find((x) => x.id === id)!;
  return { id, icon: LATER_ICONS[id] ?? 'chm.human', label: m.title, hint: `comes with ${m.phase}`, off: m.phase };
});
const TOOLBOX: ToolDef[][] = [
  [{ id: 'presets', icon: 'chm.presets', label: 'Presets', hint: 'start the face from one of the pack\'s faces; the body stays' }],
  [
    { id: 'blend', icon: 'chm.blend', label: 'Blend', hint: 'blend bodies from presets: waits for the body presets (with the face library, Phase 4b and 5)', off: 'the body presets' },
    { id: 'parameters', icon: 'chm.parameters', label: 'Parameters', key: 'P', hint: 'age, sex, height, weight, muscle and body fat; the proportions and the regional shape' },
    { id: 'measurements', icon: 'chm.measurements', label: 'Measurements', key: 'M', hint: 'measurements in cm or inches, pinned and solved to' },
  ],
  [...HEAD_TOOL_DEFS, EXPR_TOOL_DEF], [SKIN_TOOL_DEF, EYES_TOOL_DEF, HAIR_TOOL_DEF, BODY_HAIR_TOOL_DEF], [WARDROBE_TOOL_DEF], [RIG_TOOL_DEF, POSE_TOOL_DEF, ANIM_TOOL_DEF], [LEVELS_TOOL_DEF, ...later(['export'])],
];
const ON_TOOLS: ToolId[] = ['presets', 'parameters', 'measurements', ...HEAD_TOOLS, 'expr', 'skin', 'eyes', 'hair', 'bodyHair', 'wardrobe', 'rig', 'pose', 'anim', 'levels'];

// ---- the view's own settings, apart from the DNA: the parameters' filter, the units
type PresetTab = 'people' | 'hair' | 'clothing';
const useView = create<{ q: string; changed: boolean; units: 'cm' | 'in'; tags: string; presetTab: PresetTab }>(() => ({ q: '', changed: false, units: 'cm', tags: '', presetTab: 'people' }));

// ---- the parameters' names and sections
const WORDS: Record<string, string> = {
  upperarm: 'upper arm', lowerarm: 'forearm', upperleg: 'thigh', lowerleg: 'calf', upperlegs: 'thighs', lowerlegs: 'calves',
  horiz: 'width', vert: 'height', trans: 'shift', circ: 'girth', dist: 'distance', frontchest: 'front chest', napetowaist: 'nape to waist',
  waisttohip: 'waist to hip', underbust: 'underbust', vshape: 'V shape', dorsi: 'lats', fem: '♀', man: '♂', invert: 'inverted',
};
/** the controls whose own name says too little */
const CONTROL_TITLES: Record<string, string> = {
  'breast/size': 'Cup size', 'breast/firmness': 'Firmness', 'breast/breast-volume-vert': 'Fullness (low)', 'buttocks/buttocks-volume': 'Buttocks volume',
};
/** what a control does, beyond its name (the extended ones run past MakeHuman's own range) */
const CONTROL_HINTS: Record<string, string> = {
  'breast/size': 'The cup: -1 flat … 1 MakeHuman\'s largest, and on to 1.6 for a much fuller bust',
  'breast/firmness': 'How the bust holds: 1 firm and high … -1 soft, and on to -1.5 for a long, low bust',
  'breast/breast-volume-vert': 'The bust\'s volume low on the chest: on to 2 for a longer, heavier bust',
  'buttocks/buttocks-volume': 'The seat\'s volume: on to 2 for a much fuller seat',
};
/** the bake's breast macros, shown with the Chest's controls (the pack's manifest has no entry for them) */
const MACRO_CONTROLS: readonly Control[] = [
  { name: 'breast/size', group: 'regional', range: [-1, 1.6] },
  { name: 'breast/firmness', group: 'regional', range: [-1.5, 1] },
];
export function controlTitle(name: string): string {
  if (CONTROL_TITLES[name]) return CONTROL_TITLES[name];
  const tail = name.split('/').pop() ?? name;
  const words = tail.replace(/^(measure|bodyshapes-elvs)-/, '').split('-').map((w) => WORDS[w] ?? w);
  const t = words.join(' ').replace(/\s+/g, ' ').trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

interface Sect { id: string; title: string; test(name: string): boolean }
const PROPORTIONS: readonly Sect[] = [
  { id: 'arms', title: 'Arms and hands', test: (n) => /^armslegs\/(upperarm|lowerarm|hand)/.test(n) },
  { id: 'legs', title: 'Legs', test: (n) => /^armslegs\/(upperleg|lowerleg|leg-|upperlegs|lowerlegs)/.test(n) },
  { id: 'feet', title: 'Feet', test: (n) => n.startsWith('armslegs/foot') },
  { id: 'torso', title: 'Torso', test: (n) => n.startsWith('torso/') },
  { id: 'hip', title: 'Hips', test: (n) => n.startsWith('hip/') },
  { id: 'neck', title: 'Neck', test: (n) => n.startsWith('neck/') },
  { id: 'measure', title: 'Lengths and girths', test: (n) => n.startsWith('measure/') },
];
const REGIONAL: readonly Sect[] = [
  { id: 'shapes', title: 'Body shapes', test: (n) => n.startsWith('bodyshapes/') },
  { id: 'breast', title: 'Chest', test: (n) => n.startsWith('breast/') },
  { id: 'stomach', title: 'Stomach', test: (n) => n.startsWith('stomach/') },
  { id: 'seat', title: 'Buttocks and pelvis', test: (n) => /^(buttocks|pelvis)\//.test(n) },
];
const MACRO_TITLES: Record<(typeof MACROS)[number], [string, string]> = {
  age: ['Age', 'Years. The face and body age together; who they are stays. Under 18 a plain base layer (a vest and shorts) is always worn, in the editor and in the game'],
  sex: ['Sex', '0 female … 1 male, a continuous blend: F and M step toward either end, or drag the value'],
  height: ['Height', 'The stature for the age and sex; the cm is the bake\'s'],
  weight: ['Weight', 'Mass for the height'],
  muscle: ['Muscle', 'Muscle tone'],
  bodyFat: ['Body fat', 'Fat, apart from weight where it can be'],
  definition: ['Definition', 'How far the muscles show through the skin: 0 smooth … 1 ripped, with a lean waist and veins on the arms. With Muscle at 1, a bodybuilder; none on a child'],
};
/** a parameter's name, for the pins' list */
function paramTitle(path: string): string {
  const [head, ctl] = path.split(':');
  if (ctl) return controlTitle(ctl);
  const k = head.replace(/^body\./, '') as (typeof MACROS)[number];
  return MACRO_TITLES[k]?.[0] ?? (head === 'body' ? 'The whole body' : head === 'body.proportions' ? 'Every proportion' : head === 'body.regionalShape' ? 'The regional shape' : head);
}

// ---- the tab groups (the model editor's, with this window's tabs)
type ZoneId = 'lt' | 'lb' | 'rt' | 'rb';
interface Zones { tabs: Record<ZoneId, string[]>; on: Record<ZoneId, string | null>; wl: number; wr: number; sl: number; sr: number }
const TABS: Record<string, { title: string; icon: string }> = {
  characters: { title: 'Characters', icon: 'chm.people' }, presets: { title: 'Presets', icon: 'chm.presets' },
  body: { title: 'Body', icon: 'chm.body' }, head: { title: 'Head', icon: 'chm.head' }, expr: { title: 'Expression', icon: 'chm.expr' }, skin: { title: 'Skin', icon: 'chm.skin' }, eyes: { title: 'Eyes', icon: 'chm.eyes' }, hair: { title: 'Hair', icon: 'chm.hair' }, bodyHair: { title: 'Body hair', icon: 'chm.bodyHair' }, wardrobe: { title: 'Wardrobe', icon: 'chm.wardrobe' }, garment: { title: 'Garment', icon: 'chm.garment' },
  rig: { title: 'Rig', icon: 'chm.rig' }, pose: { title: 'Pose', icon: 'chm.pose' }, anim: { title: 'Anim', icon: 'chm.anim' }, levels: { title: 'Levels', icon: 'chm.levels' },
  character: { title: 'Character', icon: 'chm.card' },
};
const HOME_ZONE: Record<string, ZoneId> = { characters: 'lt', presets: 'lb', wardrobe: 'lb', garment: 'rt', body: 'rt', head: 'rt', expr: 'rt', skin: 'rt', eyes: 'rt', hair: 'rt', bodyHair: 'rt', rig: 'rt', pose: 'rt', anim: 'rt', levels: 'rt', character: 'rb' };
const TAB_MIME = 'application/x-Adam-tab';
const ZONE_IDS: ZoneId[] = ['lt', 'lb', 'rt', 'rb'];
const ZONES_KEY = 'Adam.zones';
/** the age slider on show (the status bar's toggle), kept for the next opening */
const AGE_BAR_KEY = 'Adam.ageSlider';
function ageBarShown(): boolean { try { return localStorage.getItem(AGE_BAR_KEY) !== 'off'; } catch { return true; } }
function keepAgeBar(on: boolean): void { try { localStorage.setItem(AGE_BAR_KEY, on ? 'on' : 'off'); } catch { /* (a convenience) */ } }
const zoneOf = (side: 'l' | 'r', end: 't' | 'b') => `${side}${end}` as ZoneId;
const ZONES0: Zones = { tabs: { lt: ['characters'], lb: ['presets', 'wardrobe'], rt: ['body', 'head', 'expr', 'skin', 'eyes', 'hair', 'bodyHair', 'rig', 'pose', 'anim', 'levels'], rb: ['character'] }, on: { lt: 'characters', lb: 'presets', rt: 'body', rb: 'character' }, wl: 270, wr: 340, sl: 0.5, sr: 0.64 };
/** the layout with every tab in one cluster, and each cluster showing a tab it has (or none) */
function soundZones(z: Partial<Zones>): Zones {
  const tabs = { lt: [...(z.tabs?.lt ?? [])], lb: [...(z.tabs?.lb ?? [])], rt: [...(z.tabs?.rt ?? [])], rb: [...(z.tabs?.rb ?? [])] }, seen = new Set<string>();
  for (const k of ZONE_IDS) tabs[k] = tabs[k].filter((t) => TABS[t] && !seen.has(t) && !!seen.add(t));
  for (const t of Object.keys(TABS)) if (!seen.has(t)) tabs[HOME_ZONE[t]].push(t);
  const on = { lt: null, lb: null, rt: null, rb: null, ...z.on } as Zones['on'];
  for (const k of ZONE_IDS) if (on[k] && !tabs[k].includes(on[k]!)) on[k] = null;
  return { tabs, on, wl: Math.min(520, Math.max(200, z.wl || 270)), wr: Math.min(560, Math.max(240, z.wr || 340)), sl: Math.min(0.85, Math.max(0.15, z.sl || 0.5)), sr: Math.min(0.85, Math.max(0.15, z.sr || 0.64)) };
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
function loadZones(): Zones {
  try { const t = localStorage.getItem(ZONES_KEY); if (t) return soundZones(JSON.parse(t) as Partial<Zones>); } catch { /* (private window, blocked storage: the default) */ }
  return soundZones(ZONES0);
}
function keepZones(z: Zones): void { try { localStorage.setItem(ZONES_KEY, JSON.stringify(z)); } catch { /* (the layout is a convenience) */ } }
/** the tab showing in its group (made to show if it was not) */
function reveal(z0: Zones, id: string): Zones {
  const z = soundZones(z0), zone = ZONE_IDS.find((k) => z.tabs[k].includes(id));
  return zone && z.on[zone] !== id ? { ...z, on: { ...z.on, [zone]: id } } : z;
}
const shown = (z: Zones, id: string) => ZONE_IDS.some((k) => z.on[k] === id);
/** the dock tab in use, for the panel groups' keys: the one under the pointer, else the one with the focus, else the
 *  one last clicked or focused in (`last`), else the only one showing */
function dockInUse(last: Element | null): Element | null {
  const win = document.querySelector('.chm-win');
  if (!win) return null;
  const at = win.querySelector('.mdl-col .dock-group:hover') ?? document.activeElement?.closest('.chm-win .mdl-col .dock-group');
  if (at) return at;
  if (last?.isConnected && win.contains(last)) return last;
  const all = win.querySelectorAll('.mdl-col .dock-group');
  return all.length === 1 ? all[0] : null;
}
/** the tabs that are a mode's own: one brought to show picks its mode, so the toolbox lights what the dock shows (Rig,
 *  Pose and Anim, and the other modes' tabs likewise; Presets is a list to browse beside any mode, and stays out) */
const TAB_MODES: Partial<Record<string, Mode>> = { body: 'body', head: 'head', expr: 'expr', skin: 'skin', eyes: 'eyes', hair: 'hair', bodyHair: 'bodyHair', wardrobe: 'wardrobe', rig: 'rig', pose: 'pose', anim: 'anim', levels: 'levels' };
/** the mode whose tab `z` shows that `was` did not (the last in the groups' order), or null */
function modeShownNow(was: Zones, z: Zones): Mode | null {
  let out: Mode | null = null;
  for (const k of ZONE_IDS) { const t = z.on[k], m = t ? TAB_MODES[t] : undefined; if (t && m && was.on[k] !== t) out = m; }
  return out;
}

export interface HumanWindowProps {
  editor: HumanEditor;
  onClose(): void;
  /** Save: Clay's saveAll in the editor, the sandbox page's own write alone */
  save(): Promise<void>;
  /** the characters as Save last wrote them (Save As puts the one it came from back to its saved text) */
  saved(): Readonly<Record<string, string>>;
  /** where Save writes, for its tooltip */
  saveTo: string;
}

/** the Pose tool's poses (Kobina, 26 Nov 2026: "add a chevron to the pose view tool in the toolbox that shows a drop up
 *  for the common poses and reset pose"): At rest, T and A, the poses kept by name, and Reset pose (the A pose), the
 *  pose in hand checked. Picked in any mode, the pose stays on the body there and in every other (pose.ts) */
function PosesButton({ pe, ready }: { pe: PoseEditor; ready: boolean }) {
  return (
    <button type="button" className="tool chm-tool-more" aria-label="Poses" aria-haspopup="menu" disabled={!ready}
      title="Poses: the body put in one from any mode (at rest, T, A or one you saved), or Reset pose (the A pose)"
      onClick={(e) => {
        const r = (e.currentTarget.parentElement ?? e.currentTarget).getBoundingClientRect();
        const now = poseKey(usePose.getState());
        const radio = (id: string, label: string, to: PoseState | null, run: () => void): MenuItem =>
          ({ kind: MENU_ITEM.RADIO, id, label, checked: !!to && poseKey(to) === now, run });
        const saved = Object.keys(savedPoses());
        // (at the toolbox's top: Clay's menu opens upward where there is no room below; the saved poses' heading only
        // over some)
        menuAt([
          { id: 'starts', items: STARTS.map((x) => radio(`start-${x.kind}`, x.label, startState(x.kind), () => pe.start(x.kind))) },
          ...(saved.length ? [{ id: 'saved', label: 'Saved', items: saved.map((n) => radio(`saved-${n}`, n, savedState(n), () => pe.load(n))) }] : []),
          { id: 'reset', items: [{ kind: MENU_ITEM.ACTION, id: 'reset', label: 'Reset pose', icon: 'chm.reset', run: () => pe.reset() }] },
        ], r.left, r.top - 4);
      }}>
      <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 5.5 4 2.5 7 5.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
  );
}

/** Save As's name prompt: open from the Save button's menu, the characters' context menu or Ctrl/⌘ Shift S */
const useSaveAs = create<{ open: boolean }>(() => ({ open: false }));
const openSaveAs = () => { if (useHuman.getState().current && useHuman.getState().dna) useSaveAs.setState({ open: true }); };

/** a menu of Clay's (the context menu's look and keys) at a point, outside the world view */
function menuAt(sections: MenuSection[], x: number, y: number): void {
  const at = { x, y };
  openMenuAt(sections, at, { pointer: at, ray: new Ray(), selection: [], tool: useEditor.getState().activeTool, hit: null });
}

export function HumanWindow({ editor, onClose, save, saved, saveTo }: HumanWindowProps) {
  // (what the frame shows only: a drag changes the DNA many times a second, and only the panel and the picture follow it)
  const ui = useHuman(useShallow((s) => ({ phase: s.phase, error: s.error, mode: s.mode, tool: s.tool, headTool: s.headTool, current: s.current, draft: s.draft,
    name: s.dna?.name ?? '', thumbsN: Object.keys(s.thumbs).length })));
  const dirty = useEditor((s) => s.dirty > 0);
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [zones, setZonesState] = useState<Zones>(loadZones);
  const setZones = (z: Zones) => {
    setZonesState(z);
    keepZones(z);
    // (a mode's tab brought to show, clicked or dragged there, picks its mode: the toolbox shows it as the tool in hand)
    const m = modeShownNow(zones, z);
    if (m && m !== useHuman.getState().mode) useHuman.setState({ mode: m });
  };
  const [look, setLook] = useState<Look>('skin');
  const [wire, setWire] = useState(false);
  const [ageBar, setAgeBar] = useState(ageBarShown);
  const [lighting, setLighting] = useState<'studio' | 'game'>('studio');
  const [hour, setHour] = useState(14);
  const [framing, setFraming] = useState<Framing>('body');
  const [lens, setLens] = useState<Lens>(50);
  // (the ladder's level on show, as the game draws it: the body, its hair, its clothes and its shoes; the Levels panel's)
  const level = useLevels((s) => s.level);
  const [cam, setCam] = useState<'orbit' | 'pan'>('orbit');
  const [help, setHelp] = useState(false);
  const [asking, setAsking] = useState(false);
  const savingAs = useSaveAs((s) => s.open);
  const atOpen = useRef(JSON.stringify(charactersOf(useEditor.getState().entities[HUMANS])));
  const toolNow: ToolId = ui.mode === 'head' ? ui.headTool : isModeTool(ui.mode) ? ui.mode : ui.tool;
  // (Rig, Pose and Anim's work: pose.ts)
  const poser = useMemo(() => new PoseEditor(editor), [editor]);
  useEffect(() => () => poser.dispose(), [poser]);
  // (the Wardrobe's work: wardrobe/driver.ts; its importer's worker goes with the window)
  const wardrobe = useMemo(() => new WardrobeDriver(editor), [editor]);
  useEffect(() => () => { wardrobe.dispose(); disposeImporter(); }, [wardrobe]);

  // ---- the view: its stage, its frame loop, its wheel
  useEffect(() => {
    const c = canvas.current, b = box.current;
    if (!c || !b) return;
    const stage = editor.attach(c);
    wardrobe.attached();
    const expr = new ExprDriver(editor);
    let id = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      poser.tick(now);
      expr.tick(now);
      wardrobe.tick(dt);
      stage.draw(b.clientWidth, b.clientHeight, dt);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    const wheel = (e: WheelEvent) => { e.preventDefault(); stage.wheel(e); };
    b.addEventListener('wheel', wheel, { passive: false });
    return () => { cancelAnimationFrame(id); b.removeEventListener('wheel', wheel); editor.detach(); };
  }, [editor, poser, wardrobe]);

  useEffect(() => { if (editor.stage) editor.stage.look = look; }, [editor, look, ui.phase]);
  useEffect(() => { if (editor.stage) editor.stage.wireOn = wire; }, [editor, wire, ui.phase]);
  useEffect(() => { if (editor.stage) { editor.stage.lighting = lighting; editor.stage.hour = hour; } }, [editor, lighting, hour, ui.phase]);
  useEffect(() => { if (editor.stage) editor.stage.lens = lens; }, [editor, lens, ui.phase]);
  useEffect(() => { if (ui.phase === 'ready') { editor.setLevel(LADDER[level].body); wardrobe.shoes.setLevel(LADDER[level].shoe); } }, [editor, wardrobe, level, ui.phase]);
  // (the hair's look, the wind's switch and speed among it, on the stage's hair whichever panel shows)
  useHairLookSync(editor, ui.phase === 'ready');
  useWetSync(editor, ui.phase === 'ready');
  useDirtSync(editor, ui.phase === 'ready');
  useEffect(() => { if (editor.stage) editor.stage.leftPans = cam === 'pan'; }, [editor, cam, ui.phase]);
  // (the view is the room between the columns: only the toolbox, at its foot, is kept clear of the body)
  useEffect(() => { editor.stage?.setInset({ l: 0, r: 0, t: 0, b: 64 }); }, [editor, ui.phase]);
  const frameTo = (f: Framing) => { setFraming(f); editor.stage?.frame(f); };
  // (a panel's points on the head, the hairline's: the age slider goes away meanwhile, as in the Face framing)
  const [pointsOn, setPointsOn] = useState(false);
  useEffect(() => {
    const st = editor.stage;
    if (!st) return;
    setPointsOn(!!st.panelTool);
    st.onPanelTool = setPointsOn;
    return () => { if (st.onPanelTool === setPointsOn) st.onPanelTool = null; };
  }, [editor, ui.phase]);

  // ---- the view gizmo over the stage's camera
  const gizmo = useMemo<ViewGizmoDriver | null>(() => {
    const st = editor.stage;
    if (!st || ui.phase !== 'ready') return null;
    return {
      titles: GIZMO_TITLES,
      axes: (out: Quaternion) => out.copy(st.camera.quaternion).invert(),
      frames: (cb) => { let id = 0, last = performance.now(); const f = (now: number) => { cb(Math.min(0.1, (now - last) / 1000)); last = now; id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); },
      drag: (dx, dy) => st.orbitBy(dx, dy),
      look: (key) => { if (key === 'home') setFraming('body'); st.lookFrom(key); },
    };
  }, [editor, ui.phase]);

  // ---- the tool in hand: picking it shows its tab
  const pickTool = (t: ToolId) => {
    if (isModeTool(t)) useHuman.setState({ mode: t });
    else if (isHead(t)) useHuman.setState({ mode: 'head', headTool: t });
    else useHuman.setState({ mode: 'body', tool: t });
    setZones(reveal(zones, isModeTool(t) ? t : isHead(t) ? 'head' : 'body'));
  };
  // Head mode: its tool takes the picture's pointer; coming into it frames the face
  const headNow = ui.mode === 'head' ? ui.headTool : null;
  useEffect(() => { editor.headMode(headNow); }, [editor, headNow, ui.phase]);
  // (Head and Expression are the face's: coming into either from elsewhere frames it; Expression has the shapes carried)
  const faceWork = !!headNow || ui.mode === 'expr';
  const wasFace = useRef(false);
  useEffect(() => {
    if (faceWork && !wasFace.current && ui.phase === 'ready') frameTo('face');
    if (ui.mode === 'expr' && ui.phase === 'ready') editor.ensureCarry();
    wasFace.current = faceWork;
  }, [faceWork, ui.mode, ui.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (headNow) setZones(reveal(zones, 'head')); }, [headNow]); // eslint-disable-line react-hooks/exhaustive-deps
  // (the Garment tab shown when a garment is taken in hand or asked for: wardrobe/garmentTab.ts, ADR-0039)
  const garmentAsked = useGarmentTab((s) => s.reveal);
  useEffect(() => { if (garmentAsked) setZones(reveal(zones, 'garment')); }, [garmentAsked]); // eslint-disable-line react-hooks/exhaustive-deps
  // (opening on a dock kept from last time: its mode tab on show, not the mode's own, picks that mode, as a click would)
  const docked = useRef(false);
  useEffect(() => {
    if (ui.phase !== 'ready' || docked.current) return;
    docked.current = true;
    if (!TAB_MODES[ui.mode] || shown(zones, ui.mode)) return;
    const tab = ZONE_IDS.map((k) => zones.on[k]).find((t) => t && TAB_MODES[t]);
    if (tab) useHuman.setState({ mode: TAB_MODES[tab]! });
  }, [ui.phase]); // eslint-disable-line react-hooks/exhaustive-deps
  // Rig, Pose and Anim: the body posed while one is open (after Head's effect: the picture's pointer is theirs)
  useEffect(() => { if (ui.phase === 'ready') void poser.use(ui.mode); }, [poser, ui.mode, ui.phase]);
  // (Eyes: coming in frames the eyes close)
  useEffect(() => { if (ui.mode === 'eyes' && ui.phase === 'ready') { setFraming('face'); editor.stage?.frameEyes(); } }, [ui.mode, ui.phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- the presets' pictures, while their tab shows (again for another character)
  const presetsShown = shown(zones, 'presets') || headNow === 'head-blend';
  useEffect(() => { if (presetsShown && ui.phase === 'ready' && !ui.thumbsN) void editor.thumbs(); }, [editor, presetsShown, ui.phase, ui.current, ui.thumbsN]);

  // ---- the window's keys, taken before the editor's: Ctrl/⌘ Z, Y, S go through
  // (the dock tab last clicked or focused in: the panel groups' keys act on it when the pointer is over none)
  const lastDock = useRef<Element | null>(null);
  const noteDock = (e: { target: EventTarget }) => { const g = (e.target as Element).closest?.('.dock-group'); if (g) lastDock.current = g; };
  const shut = () => {
    const now = JSON.stringify(charactersOf(useEditor.getState().entities[HUMANS]));
    if (useEditor.getState().dirty > 0 && now !== atOpen.current) setAsking(true); else onClose();
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (document.querySelector('.chm-new')) return; // the New and Save As dialogs keep their own keys (NewCharacter.tsx)
      if (contextMenuSession()) return; // an open menu's keys are its own (Escape shuts the menu, not the window)
      // (an open drop-up's Escape shuts it, not the window: the speed's, the wind's, the wet's (useDismissOnOutside, on
      // the document, after this capture))
      if (e.key === 'Escape' && document.querySelector('.status-dropup')) return;
      // Save As: Ctrl/⌘ Shift S, taken here before the editor's own Ctrl/⌘ S (which would save instead)
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 's' && !asking && !help) {
        e.preventDefault();
        e.stopPropagation();
        if (ui.phase === 'ready') openSaveAs();
        return;
      }
      if (asking || help) { if (e.key === 'Escape' || (help && e.key === '?')) { setAsking(false); setHelp(false); e.preventDefault(); e.stopPropagation(); } return; }
      // every panel group in the dock tab in use opened (Ctrl/⌘ Shift +) or shut (Ctrl/⌘ Shift −), in what it shows
      // (its tab view's pane, not the ones it keeps hidden; Kobina, 26 Nov 2026), from a find box too: the browser's
      // zoom is not taken where no tab is in use
      const bands = panelGroupsKey(e);
      if (bands !== null) {
        const g = dockInUse(lastDock.current);
        if (g) { e.preventDefault(); e.stopPropagation(); setPanelGroupsOpen(g, bands); }
        return;
      }
      if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
      if (ageSliderKey(e)) return; // the age slider's own keys while it is focused (AgeSlider.tsx)
      // (a focused slider's own keys: its steps and ends, and a value typed into it (the scrub fields, the timeline).
      // The shortcuts took them: Home sent the camera home, a digit framed the body, and no ring edit was made; K3)
      if ((e.target as HTMLElement)?.closest?.('[role=slider]') && /^(Arrow|Page|Home$|End$|Enter$| $|[0-9.-]$)/.test(e.key)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      const ids = editor.listIds();
      if (k === 'Escape') shut();
      else if (k === '?') setHelp(true);
      else if (k === 'Tab') {
        const i = ON_TOOLS.indexOf(toolNow);
        pickTool(ON_TOOLS[(i + (e.shiftKey ? -1 : 1) + ON_TOOLS.length) % ON_TOOLS.length]);
      } else if (k === 'p' || k === 'P') pickTool('parameters');
      else if (k === 'm' || k === 'M') pickTool('measurements');
      else if (k === 't' || k === 'T') pickTool('transform');
      else if (k === 's' || k === 'S') pickTool('sculpt');
      else if (k === 'e' || k === 'E') pickTool('expr');
      else if (k === 'k' || k === 'K') pickTool('skin');
      else if (k === 'y' || k === 'Y') pickTool('eyes');
      else if (k === 'g' || k === 'G') pickTool('hair');
      else if (k === 'b' || k === 'B') pickTool('bodyHair');
      else if (k === 'c' || k === 'C') pickTool('wardrobe');
      else if (k === 'r' || k === 'R') pickTool('rig');
      else if (k === 'j' || k === 'J') pickTool('pose');
      else if (k === 'a' || k === 'A') pickTool('anim');
      else if (k === 'v' || k === 'V') pickTool('levels');
      // (Shift and a digit: the level; the digit alone is the framing's)
      else if (e.shiftKey && /^Digit[0-4]$/.test(e.code)) showLevel(Number(e.code.slice(5)));
      else if (k === ' ' && ui.mode === 'anim') { const p = !usePose.getState().playing; usePose.setState({ playing: p }); if (!p) poser.settle(); }
      else if (k === 'i' || k === 'I') useExpr.setState({ idle: !useExpr.getState().idle });
      else if (k === ' ' && ui.mode === 'expr') playClip('cycle');
      else if ((k === 'x' || k === 'X') && headNow) useHead.setState({ symmetry: !useHead.getState().symmetry });
      else if ((k === 'd' || k === 'D') && (headNow === 'sculpt' || headNow === 'transform')) setDots(!useHead.getState().dots);
      else if (k >= '1' && k <= '5') frameTo(FRAMINGS[Number(k) - 1]);
      else if (k === 'f' || k === 'F') editor.stage?.frame();
      else if (k === 'Home' || k === '0') { setFraming('body'); editor.stage?.reset(); }
      else if (k === 'l' || k === 'L') { if (editor.stage) editor.stage.lightKey = true; }
      else if (k === 'o' || k === 'O') setCam('orbit');
      else if (k === 'h' || k === 'H') setCam('pan');
      else if (k === 'w' || k === 'W') setWire((x) => !x);
      else if ((k === 'ArrowLeft' || k === 'ArrowRight') && ids.length > 1) {
        const i = ids.indexOf(useHuman.getState().current ?? '');
        editor.pick(ids[(i + (k === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length], { ctrl: false, shift: false });
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    const up = (e: KeyboardEvent) => { if ((e.key === 'l' || e.key === 'L') && editor.stage) editor.stage.lightKey = false; };
    addEventListener('keydown', down, true);
    addEventListener('keyup', up, true);
    return () => { removeEventListener('keydown', down, true); removeEventListener('keyup', up, true); };
  });

  const tabs: Record<string, ReactNode> = {
    characters: <Characters editor={editor} saved={saved} />,
    presets: ui.phase === 'ready' ? <Presets editor={editor} /> : null,
    body: ui.phase === 'ready' ? <BodyPanel editor={editor} /> : null,
    head: ui.phase === 'ready' ? <HeadPanel editor={editor} /> : null,
    expr: ui.phase === 'ready' ? <ExprPanel editor={editor} /> : null,
    skin: ui.phase === 'ready' ? <SkinPanel editor={editor} /> : null,
    eyes: ui.phase === 'ready' ? <EyesPanel editor={editor} /> : null,
    hair: ui.phase === 'ready' ? <HairPanel editor={editor} /> : null,
    bodyHair: ui.phase === 'ready' ? <BodyHairPanel editor={editor} /> : null,
    wardrobe: ui.phase === 'ready' ? <WardrobePanel editor={editor} driver={wardrobe} /> : null,
    garment: ui.phase === 'ready' ? <GarmentPanel editor={editor} driver={wardrobe} pe={poser} /> : null,
    rig: ui.phase === 'ready' ? <RigPanel pe={poser} /> : null,
    pose: ui.phase === 'ready' ? <PosePanel pe={poser} /> : null,
    anim: ui.phase === 'ready' ? <AnimPanel pe={poser} /> : null,
    levels: ui.phase === 'ready' ? <LevelsPanel editor={editor} /> : null,
    character: ui.phase === 'ready' ? <CharacterPanel editor={editor} saveTo={saveTo} /> : null,
  };
  const toolButton = (x: ToolDef) => {
    const b = (
      <button key={x.id} type="button" className={`tool ${toolNow === x.id ? 'tool-active' : ''}`} disabled={!!x.off} aria-pressed={toolNow === x.id} aria-label={x.label}
        title={`${x.label}${x.key ? ` (${x.key})` : ''}: ${x.hint}`} onClick={() => !x.off && pickTool(x.id as ToolId)}>
        <Icon name={x.icon} />
      </button>
    );
    // (the Pose tool's poses, a chevron beside it: a pose put on from any mode, and kept there)
    return x.id === 'pose' ? <span key={x.id} className="chm-tool-split">{b}<PosesButton pe={poser} ready={ui.phase === 'ready'} /></span> : b;
  };
  const hint = hintFor(toolNow);

  return (
    <div className="fmod veh-win clay mdl-win mdl-v2 chm-win" role="dialog" aria-modal="true" aria-label="Adam" onPointerDownCapture={noteDock} onFocusCapture={noteDock}>
      <header className="mdl-top">
        <div className="mdl-top-l">
          <h2 className="mdl-title"><Icon name="chm.human" size={16} /> Adam</h2>
          <span className="mdl-sep" />
          <span className="chm-save-split">
            <button type="button" className="tool chm-save" disabled={!dirty} onClick={() => void save()} aria-label={dirty ? 'Save' : 'Saved'}
              title={dirty ? `Save the characters (${mod('S')}) into ${saveTo}` : 'Saved: nothing new to save'}><Icon name="save" />{dirty && <i className="chm-save-dot" aria-hidden="true" />}</button>
            <button type="button" className="tool chm-save-more" aria-label="Save options" aria-haspopup="menu" title={`Save, Save as… (${mod('S', true)})`}
              onClick={(e) => {
                const r = (e.currentTarget.previousElementSibling ?? e.currentTarget).getBoundingClientRect();
                menuAt([{ id: 'save', items: [
                  { kind: MENU_ITEM.ACTION, id: 'save', label: 'Save', icon: 'save', shortcut: mod('S'), disabled: dirty ? undefined : 'Nothing new to save', run: () => void save() },
                  { kind: MENU_ITEM.ACTION, id: 'save-as', label: 'Save as…', shortcut: mod('S', true), disabled: ui.phase === 'ready' && ui.current ? undefined : 'No character open', run: openSaveAs },
                ] }], r.left, r.bottom + 2);
              }}><svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><path d="M1 2.5 4 5.5 7 2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg></button>
          </span>
          <UndoRedo />
        </div>
        <div className="mdl-top-m">
          <div className="veh-options mdl-options">{ui.phase === 'ready' && <Options editor={editor} tool={toolNow} />}</div>
          <span className="mdl-sep" />
          <div className="mdl-cam" role="toolbar" aria-label="Camera">
            {CAMERA_TOOLS.map((t) => (
              <button key={t.id} type="button" className={`tool ${cam === t.id ? 'tool-active' : ''}`} title={`${t.label}: with the left button`} aria-label={t.label} aria-pressed={cam === t.id} onClick={() => setCam(t.id)}><Icon name={t.id} /></button>
            ))}
            <button type="button" className="tool" title="Frame the body again (F)" aria-label="Frame" onClick={() => editor.stage?.frame()}><Icon name="chm.frame" /></button>
            <button type="button" className="tool" title="The body from the front (Home)" aria-label="Home" onClick={() => { setFraming('body'); editor.stage?.reset(); }}><Icon name="chm.home" /></button>
            <span className="mdl-sep" />
            <div className="fmod-tools" role="radiogroup" aria-label="Framing">
              {FRAMINGS.map((f, i) => (
                <button key={f} type="button" role="radio" aria-checked={framing === f} className={framing === f ? 'on' : ''} title={`${FRAMING_TITLES[f]} (${i + 1})`} onClick={() => frameTo(f)}>{FRAMING_TITLES[f]}</button>
              ))}
            </div>
            <select className="chm-lens" value={lens} onChange={(e) => setLens(Number(e.target.value) as Lens)} aria-label="Lens" title="The lens: the framing stays">
              {LENSES.map((l) => <option key={l} value={l}>{l} mm</option>)}
            </select>
            <select className="chm-lens" value={level} onChange={(e) => showLevel(Number(e.target.value))} aria-label="Level" title="The level, as the game draws it: the body, its hair, its clothes and its shoes (Shift 0 to 4; the Levels tool, V, remeshes it)">
              {SHOWN_LEVELS.map((l) => <option key={l} value={l}>L{l} {LEVEL_NAMES[l]}</option>)}
            </select>
          </div>
        </div>
        <div className="mdl-top-r">
          <button type="button" className="tool" title="Help (?)" aria-label="Help" onClick={() => setHelp(true)}><Icon name="chm.help" /></button>
          <button type="button" className="tool mdl-close" title="Close (Esc)" aria-label="Close" onClick={shut}><Icon name="x" size={18} /></button>
        </div>
      </header>

      <div className="mdl-work">
        <Rail side="l" zones={zones} set={setZones} />
        <Column side="l" zones={zones} set={setZones} tabs={tabs} />
        {/* (the view, and under it Anim's transport and timeline: between the panes, on the status bar: AnimBar.tsx) */}
        <div className="chm-center">
          {/* (the face edited, the arrow: Kobina, 21 Nov 2026: "when editing the face, it must always be chevron pointer") */}
          <main className="mdl-view chm-view" ref={box} style={{ cursor: headNow ? 'default' : toolCursor(cam) }}
            onPointerDown={(e) => { if (e.target !== canvas.current) return; canvas.current.setPointerCapture?.(e.pointerId); editor.stage?.pointerDown(e.nativeEvent); }}
            onPointerMove={(e) => editor.stage?.pointerMove(e.nativeEvent)}
            onPointerUp={() => editor.stage?.pointerUp()} onPointerCancel={() => editor.stage?.pointerUp()}
            onPointerLeave={() => editor.stage?.tool?.hover?.(null)}
            onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={canvas} />
            {ui.phase !== 'ready' && <div className="fmod-wait">{ui.phase === 'error' ? `Adam could not start: ${ui.error}` : 'Loading Adam…'}</div>}
            {ui.phase === 'ready' && <AgeSlider editor={editor} hidden={!ageBar || framing === 'face' || pointsOn} />}
            {ui.phase === 'ready' && <AgeNotice />}
            {gizmo && <ViewGizmo driver={gizmo} />}
            {headNow === 'head-blend' && ui.phase === 'ready' && <BlendSlots />}
            {ui.phase === 'ready' && <RefImagesView editor={editor} />}
            <div className="veh-glass veh-toolbar mdl-toolbox" role="toolbar" aria-label="Tools" onPointerDown={(e) => e.stopPropagation()}>
              {TOOLBOX.map((g, i) => <div key={i} className="veh-tool-group">{g.map(toolButton)}</div>)}
            </div>
          </main>
          {ui.phase === 'ready' && ui.mode === 'anim' && <AnimBar pe={poser} />}
        </div>
        <Column side="r" zones={zones} set={setZones} tabs={tabs} />
        <Rail side="r" zones={zones} set={setZones} />
      </div>

      <footer className="statusbar mdl-foot">
        <span className="view-modes mdl-where" role="radiogroup" aria-label="Lighting">
          <button type="button" role="radio" aria-checked={lighting === 'studio'} className={`status-tool-btn status-tool-wide ${lighting === 'studio' ? 'on' : ''}`} title="Studio: key, fill and rim (L + drag turns the key)" onClick={() => setLighting('studio')}><Icon name="chm.studio" size={13} /><span className="status-tool-label">Studio</span></button>
          <button type="button" role="radio" aria-checked={lighting === 'game'} className={`status-tool-btn status-tool-wide ${lighting === 'game' ? 'on' : ''}`} title="The game's sun and sky over Accra at the hour (L + drag turns the sun)" onClick={() => setLighting('game')}><Icon name="chm.game" size={13} /><span className="status-tool-label">In the game</span></button>
          {lighting === 'game' && (
            <label className="chm-hour" title="The hour: Accra's sun rises at 6 and sets at 18">
              <input type="range" min={5} max={19} step={0.25} value={hour} onChange={(e) => setHour(Number(e.target.value))} aria-label="Hour" />
              <span>{String(Math.floor(hour)).padStart(2, '0')}:{String(Math.round((hour % 1) * 60)).padStart(2, '0')}</span>
            </label>
          )}
        </span>
        <Stats editor={editor} />
        <StatusMsg />
        {ui.phase === 'ready' && <ExprTransport />}
        {ui.phase === 'ready' && <WindControl />}
        {ui.phase === 'ready' && <WetControl />}
        {ui.phase === 'ready' && <DirtControl />}
        <span className="push-right" title={hint}>{hint}</span>
        <span className="gamectl" role="toolbar" aria-label="How the body is shown">
          <button type="button" className={`status-tool-btn ${ageBar ? 'on' : ''}`} aria-pressed={ageBar}
            title={ageBar ? 'Age slider: on, over the view (it steps away in the Face framing and while points are on the head)' : 'Age slider: off (click to show it over the view)'}
            onClick={() => { setAgeBar(!ageBar); keepAgeBar(!ageBar); }}><Icon name="chm.age" size={14} /></button>
          <button type="button" className={`status-tool-btn ${wire ? 'on' : ''}`} aria-pressed={wire} title="Mesh (W): every triangle's edges over the body" onClick={() => setWire(!wire)}><Icon name="chm.mesh" size={14} /></button>
          <span className="view-modes" role="radiogroup" aria-label="Look">
            {([['skin', 'textured', 'Skin: the body in its skin (Skin mode, K), lit'], ['clay', 'white', 'Clay: the shape alone, plain'], ['normal', 'normals', 'Normals: the surface\'s direction as colour, to read its shape and smoothness']] as const).map(([v, ball, title]) => (
              <button key={v} type="button" role="radio" aria-checked={look === v} aria-label={title} title={title} className={`view-mode ${look === v ? 'on' : ''}`} onClick={() => setLook(v)}><i className={`view-ball ${ball}`} aria-hidden="true" /></button>
            ))}
          </span>
        </span>
      </footer>

      {help && <Help onClose={() => setHelp(false)} />}
      {savingAs && <SaveAsDialog editor={editor} save={save} saved={saved} onClose={() => useSaveAs.setState({ open: false })} />}
      {asking && (
        <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) setAsking(false); }}>
          <div className="veh-ask" role="alertdialog" aria-modal="true" aria-label="Changes not saved">
            <h3>Save the characters?</h3>
            <p>The characters have changed since the window opened, and the changes are not saved: the game starts with them as last saved.</p>
            <div className="veh-ask-btns">
              <button type="button" className="veh-ask-main" autoFocus onClick={() => { void save().then(onClose); }}>Save</button>
              <button type="button" onClick={onClose}>Close without saving</button>
              <button type="button" onClick={() => setAsking(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function hintFor(tool: ToolId): string {
  if (isHead(tool)) return headHint(tool);
  if (tool === 'expr') return exprHint();
  if (tool === 'skin') return skinHint();
  if (tool === 'eyes') return eyesHint();
  if (tool === 'hair') return hairHint();
  if (tool === 'bodyHair') return bodyHairHint();
  if (tool === 'wardrobe') return wardrobeHint();
  if (tool === 'rig') return rigHint();
  if (tool === 'pose') return poseHint();
  if (tool === 'anim') return animHint();
  if (tool === 'levels') return levelsHint();
  if (tool === 'presets') return 'Click a face to start from it · the body stays';
  if (tool === 'measurements') return 'Type or drag a measurement: it is pinned, and the body solves to every pin';
  return 'Drag a value: the body follows as you drag · ⇧ ×10, Alt ×0.1 · 🔒 keeps it through randomise';
}

// ---- the status bar's numbers (each its own subscription: the window doesn't redraw for them)
function Stats({ editor }: { editor: HumanEditor }) {
  const [st, setSt] = useState({ tris: 0, body: 0, calls: 0, latency: 0 });
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = editor.stage;
      if (!s) return;
      const l = s.latencyMs.slice(-30), latency = l.length ? l.reduce((a, x) => a + x, 0) / l.length : 0;
      const f = s.frameDrawn;
      setSt((o) => (o.tris === f.triangles && o.calls === f.calls && o.body === s.triangles && Math.abs(o.latency - latency) < 0.05 ? o
        : { tris: f.triangles, body: s.triangles, calls: f.calls, latency }));
    }, 500);
    return () => window.clearInterval(id);
  }, [editor]);
  const { bakeMs, liveMs } = useHuman(useShallow((s) => ({ bakeMs: Math.round(s.bakeMs * 10) / 10, liveMs: Math.round(s.liveMs * 10) / 10 })));
  const n = useEditor((s) => Object.keys(charactersOf(s.entities[HUMANS])).length);
  const past = useEditor((s) => s.past.length), dirty = useEditor((s) => s.dirty > 0);
  return (
    <span className="status-stats">
      <span title={`Triangles the last frame drew: the body, the outfit, the hair and the shadow pass, in ${st.calls} draw calls. The body and its parts: ${st.body.toLocaleString()} at the level on show`}><Icon name="chm.mesh" size={13} /> <b>{st.tris.toLocaleString()}</b></span>
      <span title="Characters"><Icon name="chm.people" size={13} /> <b>{n}</b></span>
      {bakeMs > 0 && <span title="The last bake in the worker"><Icon name="chm.bake" size={13} /> <b>{bakeMs}</b> ms</span>}
      {liveMs > 0 && <span title="The last live set: the parameter's slopes, baked in the worker"><Icon name="chm.live" size={13} /> <b>{liveMs}</b> ms</span>}
      {st.latency > 0 && <span title="Drag to pixel: from the pointer's move to the frame drawn, the last 30 moves"><Icon name="chm.drag" size={13} /> <b>{st.latency.toFixed(1)}</b> ms</span>}
      <span title="History: the steps undo can take back"><Icon name="delta" size={12} /> <b>{past}</b></span>
      {dirty && <span title={`Changes not saved yet (${mod('S')} saves)`}><Icon name="unsaved" size={13} /> <b style={{ color: 'var(--warn)' }}>not saved</b></span>}
    </span>
  );
}

function StatusMsg() {
  const status = useHuman((s) => s.status);
  return status ? <span className="status-msg" title={status}>{status}</span> : null;
}

// ---- the tool's options, in the top bar
function Options({ editor, tool }: { editor: HumanEditor; tool: ToolId }) {
  const v = useView();
  const pins = useHuman((s) => s.dna?.pins.length ?? 0);
  const mpins = useHuman((s) => Object.keys(s.dna?.body.measurementsLocked ?? {}).length);
  if (isHead(tool)) return <HeadOptions tool={tool} />;
  if (tool === 'expr') return <ExprOptions editor={editor} />;
  if (tool === 'skin') return <SkinOptions editor={editor} />;
  if (tool === 'eyes') return <EyesOptions editor={editor} />;
  if (tool === 'hair') return <HairOptions editor={editor} />;
  if (tool === 'bodyHair') return <BodyHairOptions editor={editor} />;
  if (tool === 'wardrobe') return <WardrobeOptions />;
  if (tool === 'levels') return <LevelsOptions />;
  if (tool === 'rig' || tool === 'pose' || tool === 'anim') return <PoseOptions mode={tool} />;
  if (tool === 'presets') return (<>
    <label className="chm-find" title="The presets whose id or tags have this"><Icon name="search" size={13} />
      <input type="search" placeholder="Find a preset" value={v.tags} onChange={(e) => useView.setState({ tags: e.target.value })} aria-label="Find a preset" /></label>
    <span className="veh-hint" title="Random face controls, until the face library (Phase 4b)">16 placeholders</span>
  </>);
  if (tool === 'measurements') return (<>
    <span className="chm-opt" title="The units the measurements are shown and typed in"><span>Units</span>
      <span className="fmod-tools" role="radiogroup" aria-label="Units">
        {(['cm', 'in'] as const).map((u) => <button key={u} type="button" role="radio" aria-checked={v.units === u} className={v.units === u ? 'on' : ''} onClick={() => useView.setState({ units: u })}>{u}</button>)}
      </span></span>
    <button type="button" className="car-btn" disabled={!mpins} onClick={() => void editor.solve()} title={mpins ? `Fit the body to the ${mpins} pinned measurement${mpins === 1 ? '' : 's'}` : 'Pin a measurement first'}>Solve to measurements</button>
    <span className="veh-hint">{mpins ? `${mpins} pinned` : 'none pinned'}</span>
  </>);
  return (<>
    <label className="chm-find" title="The parameters whose names have this"><Icon name="search" size={13} />
      <input type="search" placeholder="Find a parameter" value={v.q} onChange={(e) => useView.setState({ q: e.target.value })} aria-label="Find a parameter" /></label>
    <label className="switch-row mdl-sw" title="Only the values moved from their defaults"><span>Changed only</span>
      <button type="button" role="switch" aria-checked={v.changed} className={`sw${v.changed ? ' on' : ''}`} onClick={() => useView.setState({ changed: !v.changed })}><i /></button></label>
    <span className="veh-hint" title={`Pinned values are kept through randomise; a DNA keeps ${PINS_MAX}`}>🔒 {pins}/{PINS_MAX}</span>
  </>);
}

// ---- the tab groups: a rail of tabs at each edge, a top and a bottom cluster; each cluster's tab showing is a group
// in that side's column, the two sharing its height (the model editor's, ModelEditor.tsx)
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
      {/* (each dock tab a scope of its own for its panes' panel groups' order, the user's: Clay's Panel.tsx) */}
      <div className="dock-group-body su-thin"><PanelOrderScope name={`adam/${id}`}>{tabs[id]}</PanelOrderScope></div>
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

// ---- Save As: the new character's name, then the character as it is now kept under it and saved, the one it came from
//      back to as it was saved (model.ts saveAs)
function SaveAsDialog({ editor, save, saved, onClose }: { editor: HumanEditor; save(): Promise<void>; saved(): Readonly<Record<string, string>>; onClose(): void }) {
  const { current, dnaName } = useHuman(useShallow((s) => ({ current: s.current, dnaName: s.dna?.name ?? '' })));
  const before = current ? saved()[current] : undefined;
  const savedName = before ? ((JSON.parse(before) as { name?: string }).name ?? current ?? '') : '';
  const [name, setName] = useState(() => `${dnaName || current || 'Character'} (copy)`.slice(0, 64));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.querySelector<HTMLInputElement>('input')?.select(); }, []);
  const go = () => {
    if (busy || !name.trim()) return;
    setBusy(true);
    void editor.saveAs(name, saved()).then((id) => (id ? save() : undefined)).then(onClose, (err: unknown) => { setBusy(false); setError(err instanceof Error ? err.message : String(err)); });
  };
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDownCapture={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
        else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) { e.preventDefault(); e.stopPropagation(); go(); }
      }}>
      <div className="veh-ask chm-new chm-saveas" role="dialog" aria-modal="true" aria-label="Save as" ref={box}>
        <h3><Icon name="save" size={16} /> Save as</h3>
        <p>{before
          ? <>The character as it is now becomes a new character under this name, and <b>{savedName}</b> goes back to as it was last saved. Then the characters are saved.</>
          : <>This character has not been saved yet: it is kept under this name, then the characters are saved.</>}</p>
        <label className="chm-new-row"><span>Name</span>
          <input type="text" value={name} maxLength={64} onChange={(e) => setName(e.target.value)} aria-label="Name" /></label>
        {error && <p className="chm-new-note chm-warn">{error}</p>}
        <div className="veh-ask-btns">
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="button" className="veh-ask-main" disabled={busy || !name.trim()} onClick={go}>Save</button>
        </div>
      </div>
    </div>
  );
}

// ---- Characters: the list, as the model editor's objects
function Characters({ editor, saved }: { editor: HumanEditor; saved(): Readonly<Record<string, string>> }) {
  const { current, picked, draft, draftName, draftAge, draftSex } = useHuman(useShallow((s) => ({ current: s.current, picked: s.picked, draft: s.draft,
    draftName: s.draft ? s.dna?.name : undefined, draftAge: s.draft ? Math.round(s.dna?.body.age ?? 30) : 0, draftSex: s.draft ? s.dna?.body.sex : undefined })));
  const row = useEditor((s) => s.entities[HUMANS]);
  const ids = useMemo(() => editor.listIds(), [editor, row, current, draft]);
  const [q, setQ] = useState('');
  const [naming, setNaming] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const all = charactersOf(row);
  const list = ids.map((id) => {
    const text = all[id];
    const d = text ? (JSON.parse(text) as { name?: string; body: { age: number; sex: number } }) : { name: draftName, body: { age: draftAge, sex: draftSex ?? 0.5 } };
    return { id, name: d?.name || id, age: d?.body.age ?? 30, sex: d?.body.sex ?? 0.5, draft: !text && draft };
  }).filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()));
  const rename = (id: string, to: string) => {
    setNaming(null);
    const d = useHuman.getState().dna;
    if (d && useHuman.getState().current === id && to.trim() !== (d.name ?? '')) void editor.commit('Rename', { ...d, name: to.trim() || undefined });
  };
  // (a row's own: opened first when it is not the one open, as a click opens it)
  const opened = async (id: string) => { if (useHuman.getState().current !== id) { useHuman.setState({ picked: [id] }); await editor.select(id); } };
  /** a row's context menu (Kobina, 24 Nov 2026): what the buttons under the list do, and Save as and rename, for that
   *  character */
  const menu = (e: { clientX: number; clientY: number; preventDefault(): void }, c: (typeof list)[number]) => {
    e.preventDefault();
    const isOpen = c.id === current, kept = !!all[c.id], wasSaved = saved()[c.id] !== undefined;
    const items: MenuItem[] = [
      { kind: MENU_ITEM.ACTION, id: 'open', label: 'Open', icon: 'chm.human', disabled: isOpen ? 'This character is open' : undefined, run: () => void opened(c.id) },
      { kind: MENU_ITEM.ACTION, id: 'rename', label: 'Rename', run: () => void opened(c.id).then(() => setNaming(c.id)) },
      { kind: MENU_ITEM.ACTION, id: 'duplicate', label: 'Duplicate', icon: 'duplicate', disabled: kept || c.draft ? undefined : 'Nothing to copy yet', run: () => void editor.duplicate(c.id) },
      { kind: MENU_ITEM.ACTION, id: 'save-as', label: 'Save as…', icon: 'save', shortcut: isOpen ? mod('S', true) : undefined, run: () => void opened(c.id).then(openSaveAs) },
      { kind: MENU_ITEM.ACTION, id: 'revert', label: 'Back to as last saved', disabled: !wasSaved ? 'Never saved: nothing to go back to' : all[c.id] === saved()[c.id] ? 'No change since it was saved' : undefined,
        run: () => void editor.revert(c.id, saved()[c.id]) },
    ];
    menuAt([
      { id: 'character', label: c.name, items },
      { id: 'list', items: [
        { kind: MENU_ITEM.ACTION, id: 'new', label: 'New character…', icon: 'plus', run: () => setAsking(true) },
        { kind: MENU_ITEM.ACTION, id: 'remove', label: `Remove ${c.name}`, icon: 'delete', destructive: true, disabled: kept ? undefined : 'Not kept yet: a new character is kept on its first change', run: () => void editor.remove(c.id) },
      ] },
    ], e.clientX, e.clientY);
  };
  return (
    <div className="chm-chars">
      <label className="chm-find"><Icon name="search" size={13} />
        <input type="search" placeholder="Find a character" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a character" /></label>
      <div className="mdl-objs" role="listbox" aria-multiselectable="true" aria-label="Characters">
        {list.map((c) => (
          <div key={c.id} role="option" aria-selected={picked.includes(c.id)}
            className={`mdl-obj chm-obj ${picked.includes(c.id) ? 'on' : ''} ${c.id === current ? 'active' : ''}`}
            title={`${c.name}${c.draft ? ': new, kept on its first change' : ''} (${MAC ? '⌘' : 'Ctrl'}-click adds or takes out, Shift-click a run; ← → the next; a double click renames; right-click for more)`}
            onClick={(e) => editor.pick(c.id, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey })} onDoubleClick={() => setNaming(c.id)}
            onContextMenu={(e) => menu(e, c)}>
            <span className="chm-obj-icon"><Icon name="chm.human" size={14} /></span>
            {naming === c.id ? (
              <input className="mdl-name" autoFocus defaultValue={c.name} maxLength={64} onClick={(e) => e.stopPropagation()} onBlur={(e) => rename(c.id, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setNaming(null); }} />
            ) : <span className="mdl-obj-name">{c.name}</span>}
            {c.draft ? <span className="mdl-dot" title="New: kept on its first change">+</span> : <span />}
            <span className="mdl-obj-n">{Math.round(c.age)} y · {c.sex < 0.34 ? '♀' : c.sex > 0.66 ? '♂' : '⚥'}</span>
          </div>
        ))}
        {!list.length && <p className="veh-note chm-none">No character matches.</p>}
      </div>
      <div className="chm-btns">
        <button type="button" className="car-btn" onClick={() => setAsking(true)} title="A new character: its name, sex, age and skin asked first"><Icon name="plus" size={13} /> New</button>
        <button type="button" className="car-btn" disabled={!current} onClick={() => current && void editor.duplicate(current)} title="A copy of this character (undo takes it back)"><Icon name="chm.duplicate" size={13} /> Duplicate</button>
        <button type="button" className="car-btn" disabled={!current || !all[current]} onClick={() => current && void editor.remove(current)} title="Remove this character (undo brings it back)"><Icon name="x" size={13} /> Remove</button>
      </div>
      {asking && <NewCharacterDialog editor={editor} onClose={() => setAsking(false)} />}
    </div>
  );
}

// ---- Body: the tool's properties, following the DNA as it is dragged
function BodyPanel({ editor }: { editor: HumanEditor }) {
  const s = useHuman(useShallow((x) => ({ tool: x.tool, dna: x.dna, report: x.report, baked: x.baked, measures: x.measures, solve: x.solve, manifest: x.manifest })));
  useView(useShallow((v) => ({ q: v.q, changed: v.changed, units: v.units })));
  if (s.tool === 'blend') return <Panel body items={[note('Blend waits for the body presets, which come with the face library.', { inline: true })]} />;
  return <Panel body items={s.tool === 'measurements' ? measureItems(editor) : paramItems(editor)} />;
}

// ---- Body › Parameters
/** Age's presets: the stages of a life, at the ages the golden faces use (examples/seal_check.rs GOLDEN) */
const AGE_PRESETS: ParamPreset[] = [
  { label: 'Newborn', value: 0 }, { label: 'Baby', value: 1 }, { label: 'Toddler', value: 3 }, { label: 'Child', value: 6 },
  { label: 'Preteen', value: 10 }, { label: 'Teen', value: 14 }, { label: 'Young adult', value: 22 }, { label: 'Adult', value: 30 },
  { label: 'Middle-aged', value: 45 }, { label: 'Older adult', value: 55 }, { label: 'Senior', value: 65 }, { label: 'Elderly', value: 80 },
];
function paramItems(editor: HumanEditor): Items {
  const { dna, report, baked, manifest } = useHuman.getState();
  if (!dna || !manifest) return [];
  const { q: q0, changed } = useView.getState(), q = q0.trim().toLowerCase(), finding = !!q || changed;
  const pinsFull = dna.pins.length >= PINS_MAX;
  const want = (path: ParamPath, label: string) => (!q || label.toLowerCase().includes(q) || path.toLowerCase().includes(q))
    && (!changed || Math.abs(getParam(dna, path) - rangeOf(path)[2]) > 1e-6);
  const field = (path: ParamPath, label: string, hint?: string, extra: Partial<Parameters<typeof ParamField>[0]> = {}) => {
    const [min, max, def] = rangeOf(path);
    const pinned = isPinned(dna, path);
    const groupPinned = pinned && !dna.pins.includes(path);
    return paramField(path, {
      label, min, max, def, value: getParam(dna, path), step: max - min > 5 ? 1 : 0.01, precision: max - min > 5 ? 0 : 2, hint,
      onPrime: () => editor.prime(path), onLive: (v) => editor.live(path, v), onCommit: (v) => void editor.set(path, v, label),
      pinned, onPin: groupPinned || (!pinned && pinsFull) ? undefined : (on) => void editor.pin(path, on), ...extra,
    });
  };
  // height in cm, from the last bake's stature
  const hB = baked?.body.height ?? dna.body.height;
  const lo = heightCm(report, hB, 0), hi = heightCm(report, hB, 1);
  const heightItem = () => paramField('body.height', {
    label: 'Height', min: Math.floor(lo), max: Math.ceil(hi), step: 0.5, precision: 1, suffix: ' cm', hint: MACRO_TITLES.height[1],
    value: heightCm(report, hB, dna.body.height), def: heightCm(report, hB, 0.5),
    onPrime: () => editor.prime('body.height'), onLive: (cm) => editor.live('body.height', heightOfCm(report, hB, cm)),
    onCommit: (cm) => void editor.set('body.height', heightOfCm(report, hB, cm), 'Height'),
    canReset: Math.abs(dna.body.height - 0.5) > 1e-4, resetTitle: 'Reset to the average for the age and sex', onReset: () => void editor.set('body.height', 0.5, 'Height'),
    pinned: isPinned(dna, 'body.height'), onPin: (on) => void editor.pin('body.height', on),
  });
  const macros = MACROS.filter((k) => want(`body.${k}`, MACRO_TITLES[k][0])).map((k) => k === 'height' ? heightItem()
    : field(`body.${k}`, MACRO_TITLES[k][0], MACRO_TITLES[k][1],
      k === 'age' ? { suffix: ' y', step: 1, precision: 0, inset: true, presets: AGE_PRESETS, presetsTitle: 'Age presets' }
        : k === 'sex' ? { step: 0.05, precision: 2, stepper: { labels: ['F', 'M'], titles: ['Toward female (⇧ ×10; hold to repeat)', 'Toward male (⇧ ×10; hold to repeat)'] } } : {}));
  const controls = (g: Control['group']) => [...(g === 'regional' ? MACRO_CONTROLS : []), ...manifest.controls.filter((c) => c.group === g)];
  const sectionsOf = (g: 'proportions' | 'regional', sects: readonly Sect[]) => {
    const head = g === 'proportions' ? 'body.proportions' : 'body.regionalShape';
    const values = g === 'proportions' ? dna.body.proportions : dna.body.regionalShape;
    return sects.map((s) => {
      const all = controls(g).filter((c) => s.test(c.name));
      const cs = all.filter((c) => want(`${head}:${c.name}`, controlTitle(c.name)));
      if (finding && !cs.length) return false;
      const moved = all.filter((c) => (values[c.name] ?? 0) !== 0).length;
      return section(`${s.title}${moved ? ` · ${moved}` : ''}`, cs.map((c) => field(`${head}:${c.name}`, controlTitle(c.name), CONTROL_HINTS[c.name] ?? (c.sides ? 'Both sides alike' : undefined))),
        finding ? { open: true, key: `${g}-${s.id}-found` } : { open: false, key: `${g}-${s.id}` });
    }).filter(Boolean) as Items;
  };
  const props = sectionsOf('proportions', PROPORTIONS), regional = sectionsOf('regional', REGIONAL);
  const unusual = report && report.face.d > report.face.unusual;
  return [
    macros.length > 0 && group('Macros', macros, { key: 'macros' }),
    props.length > 0 && group('Proportions', props, { key: 'proportions' }),
    regional.length > 0 && group('Regional shape', regional, { key: 'regional' }),
    finding && !macros.length && !props.length && !regional.length && note(changed && !q ? 'Every value is at its default.' : 'No parameter matches.', { inline: true }),
    pinsFull && note(`${PINS_MAX} pins: the most a DNA keeps. Unpin one to pin another.`, { tone: 'warn', inline: true }),
    unusual && note(`The face is outside the typical range (D ${report.face.d.toFixed(1)}).`, { tone: 'warn', inline: true }),
  ];
}

// ---- Body › Measurements
function measureItems(editor: HumanEditor): Items {
  const { dna, measures, solve, report } = useHuman.getState();
  if (!dna || !measures) return [];
  const locked = dna.body.measurementsLocked ?? {};
  const unusual = report && report.face.d > report.face.unusual;
  return [
    group('Measurements', MEASURES.map((m) => custom(`m-${m}`, () => <MeasureRow editor={editor} name={m} measured={measures[m]} pinned={locked[m]} />)), { key: 'measures' }),
    solve && note(`Solve ${solve.converged ? '✓' : 'stopped'}: ${solve.pins} pinned, worst ${solve.worstPct.toFixed(1)}% off, ${solve.iterations} steps${solve.changed.length ? `, ${solve.changed.length} values set` : ''}.`, { tone: solve.converged && solve.worstPct < 1 ? 'info' : 'warn', inline: true }),
    unusual && note(`The face is outside the typical range (D ${report.face.d.toFixed(1)}).`, { tone: 'warn', inline: true }),
    note('A measurement typed or dragged is pinned there, and the body solves to every pin. 🔒 pins it where it is; ↺ lets the pin go.', { tone: 'tip' }),
  ];
}

function MeasureRow({ editor, name, measured, pinned }: { editor: HumanEditor; name: MeasureName; measured: number; pinned: number | undefined }) {
  const units = useView((v) => v.units);
  const [drag, setDrag] = useState<number | null>(null);
  const k = units === 'in' ? 1 / 2.54 : 1;
  const [min, max] = DNA_RANGES[`body.measurementsLocked.${name}`];
  const value = drag ?? (pinned ?? measured) * k;
  const off: ReactNode = pinned !== undefined && Math.abs(pinned - measured) > 0.5
    ? <span className="chm-after" title="What the body measures now">now {(measured * k).toFixed(1)}</span> : null;
  return (
    <ParamField label={MEASURE_TITLES[name]} value={value} min={min * k} max={max * k} step={0.1} precision={1} suffix={` ${units}`} def={measured * k}
      onLive={setDrag} onCommit={(v) => { setDrag(null); void editor.setMeasure(name, v / k); }}
      pinned={pinned !== undefined} onPin={(on) => void editor.pinMeasure(name, on)}
      canReset={pinned !== undefined} onReset={() => void editor.pinMeasure(name, false)} resetTitle="Let the pin go" after={off} />
  );
}

// ---- Character: the name, what the bake says, the pins, and the character's own actions
function CharacterPanel({ editor, saveTo }: { editor: HumanEditor; saveTo: string }) {
  const s = useHuman(useShallow((x) => ({ dna: x.dna, report: x.report, current: x.current, draft: x.draft })));
  const { dna, report, current, draft } = s;
  if (!dna || !current) return null;
  const locked = Object.entries(dna.body.measurementsLocked ?? {});
  const nPins = dna.pins.length + locked.length;
  return <Panel body items={[
    group('Character', [
      custom('name', () => <NameField editor={editor} />),
      custom('facts', () => (
        <dl className="chm-facts">
          <dt>Row</dt><dd><code>humans/{current}</code></dd>
          <dt>Kept</dt><dd>{draft ? 'Not yet: a new character is kept on its first change' : `In ${saveTo}, on Save`}</dd>
          {report && <><dt>Stature</dt><dd>{(report.statureM * 100).toFixed(1)} cm <span>(asked {(report.askedStatureM * 100).toFixed(1)}, ×{report.scale.toFixed(3)})</span></dd></>}
          {report && <><dt>Face</dt><dd className={report.face.d > report.face.unusual ? 'chm-warn' : ''}>D {report.face.d.toFixed(2)} <span>(typical to {report.face.unusual.toFixed(1)})</span></dd></>}
        </dl>
      )),
    ], { key: 'character' }),
    group(`Pins · ${nPins}`, [custom('pins', () => (
      nPins ? (
        <ul className="chm-pins">
          {dna.pins.map((p) => (
            <li key={p}><span>🔒 {paramTitle(p)}</span><button type="button" className="veh-ghost" title="Unpin" aria-label={`Unpin ${paramTitle(p)}`} onClick={() => void editor.pin(p, false)}><Icon name="x" size={12} /></button></li>
          ))}
          {locked.map(([m, cm]) => (
            <li key={m}><span>📏 {MEASURE_TITLES[m as MeasureName] ?? m} <em>{cm.toFixed(1)} cm</em></span><button type="button" className="veh-ghost" title="Let the pin go" aria-label={`Let ${m} go`} onClick={() => void editor.pinMeasure(m as MeasureName, false)}><Icon name="x" size={12} /></button></li>
          ))}
        </ul>
      ) : <p className="hint">Nothing pinned. 🔒 by a value keeps it through randomise; a measurement typed is pinned and solved to.</p>
    ))], { key: 'pins' }),
    report && (report.issues.length > 0 || report.unknown.length > 0) && group('The validator', [
      ...report.issues.map((x, i) => note(`${x.path}: ${x.what}`, { tone: 'warn', inline: true, key: `issue-${i}` })),
      report.unknown.length > 0 && note(`Not in this pack (kept, moving nothing): ${report.unknown.join(', ')}`, { tone: 'warn', inline: true }),
    ], { key: 'validator' }),
    buttons(
      button('Duplicate', () => void editor.duplicate(current), { title: 'A copy of this character (undo takes it back)' }),
      button('Reset the body', () => void editor.resetBody(), { title: 'The macros, proportions, regional shape and measurement pins back to the defaults; the face and name stay (one undo step)' }),
    ),
  ]} />;
}

function NameField({ editor }: { editor: HumanEditor }) {
  const dna = useHuman((s) => s.dna);
  const [v, setV] = useState(dna?.name ?? '');
  useEffect(() => setV(dna?.name ?? ''), [dna?.name]);
  const keep = () => { const d = useHuman.getState().dna; if (d && v.trim() !== (d.name ?? '')) void editor.commit('Rename', { ...d, name: v.trim() || undefined }); };
  return (
    <label className="chm-name">Name
      <input type="text" value={v} maxLength={64} onChange={(e) => setV(e.target.value)} onBlur={keep} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }}
        title="A designer's label for the character (never shown as a person's identity)" />
    </label>
  );
}

// ---- Presets: a tab per kind, in Clay's CompactTabbedView (Kobina, 20 Nov 2026): people, hair (Clay's hair system's
// styles, a child's, his beards: HairPanel.tsx), clothing (the Wardrobe's outfits: wardrobe/WardrobePanel.tsx)
function Presets({ editor }: { editor: HumanEditor }) {
  const tab = useView((v) => v.presetTab);
  const tabs: CompactTab[] = [
    { id: 'people', label: 'People', icon: <Icon name="chm.people" size={12} />, title: 'People: start the face from one of the pack\'s faces', content: <People editor={editor} /> },
    { id: 'hair', label: 'Hair', icon: <Icon name="chm.hair" size={12} />, title: 'Hair: Clay\'s hair system\'s styles, a baby\'s and a toddler\'s, his beards', content: <HairPresets editor={editor} /> },
    { id: 'clothing', label: 'Clothing', icon: <Icon name="chm.wardrobe" size={12} />, title: 'Clothing presets: the Wardrobe\'s, on the body contract', content: <ClothingPresets editor={editor} /> },
  ];
  return <CompactTabbedView tabs={tabs} activeId={tab} onActiveChange={(id) => useView.setState({ presetTab: id as PresetTab })} ariaLabel="Preset kinds" className="chm-preset-tabs" />;
}

function People({ editor }: { editor: HumanEditor }) {
  const { manifest, thumbs, dna } = useHuman(useShallow((s) => ({ manifest: s.manifest, thumbs: s.thumbs, dna: s.dna })));
  const tags = useView((v) => v.tags.trim().toLowerCase());
  const on = dna?.face.presetBlend[0]?.presetId;
  const list = (manifest?.presets ?? []).map((p, i) => ({ ...p, i })).filter((p) => !tags || p.id.includes(tags) || p.tags.some((t) => t.includes(tags)));
  return (
    <div className="chm-presets">
      <div className="chm-preset-grid">
        {list.map((p) => (
          <button key={p.id} type="button" className={`chm-preset${on === p.id ? ' on' : ''}`} aria-pressed={on === p.id} title={`Start from ${p.id} (${p.tags.join(', ')}): the face, on this body`}
            onClick={() => void editor.startFromPreset(p.id)}>
            {thumbs[p.id] ? <img src={thumbs[p.id]} alt="" /> : <span className="chm-preset-wait" />}
            <span>Preset {String(p.i + 1).padStart(3, '0')}</span>
          </button>
        ))}
      </div>
      {!list.length && <p className="veh-note chm-none">No preset matches.</p>}
      <p className="hint">Placeholders made from random face controls, to build the window with. The face library (licensed scans, Phase 4b) replaces them.</p>
    </div>
  );
}

function Later({ what, when }: { what: string; when: string }) {
  return (
    <div className="chm-later">
      <p className="chm-later-title">{what}: to do</p>
      <p className="hint">They come {when}.</p>
    </div>
  );
}

// ---- the help
function Help({ onClose }: { onClose: () => void }) {
  const ADD = MAC ? '⌘' : 'Ctrl';
  const HELP: { title: string; icon: string; rows: [string[], ReactNode][] }[] = [
    { title: 'Look around', icon: 'orbit', rows: [
      [['Drag'], 'Orbit: round the body. With Pan in hand: across'], [['Right-drag', 'Middle-drag'], 'Across, with any tool'], [['O', 'H'], 'Orbit or pan with the left button'],
      [['Wheel'], 'Closer, towards what is under the pointer'], [['1', '2', '3', '4', '5'], 'Face, body, far, hands, feet'], [['F', 'Home'], 'Frame again; the body from the front'],
      [['Gizmo'], 'Top right of the view: a click on an axis looks along it; drag it to turn the view'],
    ] },
    { title: 'Characters', icon: 'chm.people', rows: [
      [['Click'], 'The character in hand'], [[`${ADD}-click`, 'Shift-click'], 'Add or take out; a run of rows'], [['←', '→'], 'The previous, the next'],
      [['Double click'], 'Rename'], [['New', 'Duplicate', 'Remove'], 'Under the list. A new character is kept on its first change; undo takes back a remove'],
    ] },
    { title: 'Body', icon: 'chm.body', rows: [
      [['P', 'M', 'Tab'], 'Parameters, measurements; the next tool'], [['Drag a value'], 'The body follows as you drag; the release is one undo step'],
      [['⇧', 'Alt'], 'While dragging: ten times, a tenth'], [['↺'], 'Back to the default'], [['🔒'], `Pinned: kept through randomise (a DNA keeps ${PINS_MAX})`],
      [['Find'], 'In the top bar: the parameters whose names have it; Changed only, the ones moved'],
      [['Measurement'], 'Typed or dragged, it is pinned, and the body solves to every pin'],
    ] },
    { title: 'Head', icon: 'chm.head', rows: [
      [['Face blend'], 'Put presets in the three slots; press a region of the face and drag toward a slot'],
      [['T', 'Drag a dot'], 'Transform: the feature moves; ⇧ + drag scales it, Alt + drag turns it'],
      [['S', 'Drag a dot'], 'Sculpt: the landmark goes where it is dropped, as near as a real face can'],
      [['X'], 'Symmetry: each move mirrored to the other side'], [['D'], 'The landmark dots shown or hidden (Sculpt, Transform)'], [['Teeth & Eyelashes'], 'The lash set; the teeth\'s shade, seen through the head cut down the middle'],
    ] },
    { title: 'Expression', icon: 'chm.expr', rows: [
      [['E'], 'Expression: the presets at an intensity, the 52 ARKit shapes by region, the visemes'],
      [['I'], 'Idle life: blinks, small eye movements and breathing, in any mode'], [['Space'], 'In Expression: play or stop the presets\' cycle'],
      [['Cycle', 'Talk'], 'Bottom of the window: the presets in turn; visemes in a seeded run'],
      [['Neutral'], 'Top bar: the face at rest'], [['Children'], 'Expressions held back by age; blinks and looks free'],
    ] },
    { title: 'Skin', icon: 'chm.skin', rows: [
      [['K'], 'Skin: tone, detail and age, marks, makeup'],
      [['Drag the picker'], 'Tone: melanin across, hemoglobin up, at the pheomelanin ratio; arrows step it'],
      [['Picture…', 'From screen'], 'Sample a colour: the nearest tone in the skin model'],
      [['Seed'], 'Moles and blemishes: the dice gives other ones at the same density'],
    ] },
    { title: 'Eyes', icon: 'chm.eyes', rows: [
      [['Y'], 'Eyes: the iris\'s colour and pattern, the pupil, the limbal ring, the sclera; coming in frames the eyes'],
      [['Look at the eyes'], 'Eyes panel: the eyes framed close again'],
    ] },
    { title: 'Hair', icon: 'chm.hair', rows: [
      [['G'], 'Hair: Clay\'s hair system on the head: the style, its shape and cut, the colour, the brows, the lashes, the beard'],
      [['By the age'], 'A newborn\'s down, a toddler\'s curls or wisps; none from four until a style is picked'],
      [['From the skin and age'], 'Colour: the hair\'s from the skin\'s melanin and the age, until one is picked'],
    ] },
    { title: 'Body hair', icon: 'chm.bodyHair', rows: [
      [['B'], 'Body hair: the chest, the abdomen, the back, the shoulders, the arms, the forearms, the legs, the hands and the feet'],
      [['By the age', 'Smooth', 'Light', 'Hairy'], 'Every region at once: the age\'s and the sex\'s, none, lighter or fuller'],
      [['Density', 'Length', 'Direction'], 'A region\'s own: set, it no longer follows the age; "By the age and sex" gives it back'],
    ] },
    { title: 'Levels', icon: 'chm.levels', rows: [
      [['V'], 'Levels: the person as the game draws them at each distance, and what each part costs in triangles'],
      [['Shift 0–4'], 'The level on show, in any tool: L0 nearest to L4 farthest'],
      [['Remesh the body'], 'Drag a part\'s budget: the body is cut again as you go. Save makes the game\'s levels from it'],
    ] },
    { title: 'Wardrobe', icon: 'chm.wardrobe', rows: [
      [['C'], 'Wardrobe: a garment a slot (base, inner, mid, outer, feet, head, face), fitted to this body at any age it is made for'],
      [['Tucked in'], 'A shirt into the trousers: the hem goes inside the waistband (each garment sets its own default)'],
      [['Rings'], 'An opening\'s ring, or the whole garment\'s: moved, turned, sized; kept with the character'],
      [['Pin', 'Unpin', '[', ']'], 'The Garment tab\'s Physics: a click pins the cloth there or frees it (one undo step); [ and ] the pin smaller or larger'],
      [['Strain', 'Rigid', 'Dots', 'Hidden'], 'The fit\'s overlays: the stretch, the rigid groups, the vertices inside the skin, the skin the outfit hides'],
      [['Import'], 'A GLB, glTF, OBJ or zip: read, aligned, its openings and rigid groups found (and painted), computed, tried on, packaged'],
      [['Under 18'], 'The base layer is always worn and cannot be taken off: every garment goes over it'],
    ] },
    { title: 'Rig', icon: 'chm.rig', rows: [
      [['R'], 'Rig: the skeleton over the body, the skinning, each joint\'s limits at the age; Sweep runs a joint end to end'],
      [['Click a joint'], 'In Rig, Pose and Anim: its bone in hand'],
    ] },
    { title: 'Pose', icon: 'chm.pose', rows: [
      [['J'], 'Pose: each bone\'s turns within the age\'s limits; fingers, twist, toes and palm, the face\'s joints, the look'],
      [['FK', 'IK'], 'A limb by its turns, or by its end\'s goal: switched, it stays where it is'],
      [['Drag a goal', 'Drag a pole'], 'The orange goal moves the hand or foot; the yellow pole turns the elbow or knee toward it'],
      [['On the ground'], 'A foot\'s sole laid flat on the ground under its goal'],
      [['Mirror', 'Copy side'], 'The pose the other way round; one side onto the other'],
      [['Save'], 'A named pose, kept with the character and for the game\'s rig'],
      [['Pose tool\'s chevron'], 'The toolbox\'s poses from any mode: at rest, T, A, your saved ones; Reset pose puts the A pose on. The pose stays on the body in every mode (Head shows the rest while a pose moves the head)'],
    ] },
    { title: 'Animations', icon: 'chm.anim', rows: [
      [['A', 'Space'], 'Animations: the street\'s clips on this body; play or pause'],
      [['By the legs', 'Feet locked'], 'The clip\'s moves scaled by this body\'s legs; a planted foot held where it landed'],
      [['Slide'], 'How far a planted foot moves on the ground, unscaled, by the legs, locked'],
    ] },
    { title: 'Presets', icon: 'chm.presets', rows: [
      [['Tabs'], 'People, Hair; Clothing with the Wardrobe. ← → move between them'],
      [['Hair'], 'Clay\'s hair system\'s styles by group, a baby\'s and a toddler\'s, his beards: a click is one undo step'],
      [['Click'], 'The face starts from that preset; the body stays'], [['Placeholders'], 'The 16 are random faces until the face library (Phase 4b)'],
    ] },
    { title: 'Showing it', icon: 'chm.studio', rows: [
      [['W'], 'Mesh: every triangle\'s edges'], [['Balls'], 'Bottom right: skin, clay or normals'], [['Studio', 'In the game'], 'Bottom left: studio lights, or the game\'s sun over Accra at an hour'],
      [['L + drag'], 'Turn the key light, or the sun'], [['Lens'], 'Top bar: 35 to 100 mm; the framing stays'],
      [['Tabs'], 'A click on a tab at the window\'s edge shows or shuts it; drag a tab to another group; drag the bars between'],
      [[mod('+', true), mod('−', true)], 'Every panel group in the tab under the pointer (else the one last used) opened, or shut'],
      [['Drag a grip', 'Alt+↑ ↓'], 'A panel group\'s grip, left of its title (bright while you hover its head): the groups in your order, kept on this machine. Alt+↑ or ↓ on a focused head moves it; a double click on a grip puts them back'],
    ] },
    { title: 'Keeping it', icon: 'save', rows: [
      [[mod('Z'), mod('Z', true)], 'Undo, redo (and their lists)'], [[mod('S')], 'Save: the characters into the world edits (settings.humans)'],
      [[mod('S', true)], 'Save as: the character as it is now under a new name, the one it came from back to as last saved; then Save'],
      [['Esc'], 'Close: it asks first if the characters changed and are not saved'],
    ] },
  ];
  return (
    <div className="veh-help-scrim" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="veh-help" role="dialog" aria-modal="true" aria-label="Help">
        <header>
          <h3><Icon name="chm.help" size={18} /> Adam: help</h3>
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
