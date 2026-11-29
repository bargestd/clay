import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LOC_LAYER } from '../hair/generate';
import type { GroomOp } from '../hair/groom';
import type { HairColor } from '../hair/style';
import type { GeneratedHair } from '../hair/HairGenerator';
import {
  DEFAULT_ORIGIN, DEFAULT_PART, DEFAULT_SECTIONS, DEFAULT_SHAPE, FADE_PRESETS, GUARDS, resolvedBraids, resolvedFade, resolvedPart, SECTION_PATTERNS, STRAND_TYPES, styleTexture,
  type BraidSettings, type FadeParams, type OriginParams, type PartParams, type SectionParams, type ShapeParams, type StyleSettings, type TextureParams,
} from '../hair/settings';
import { styleById } from '../hair/styles';
import {
  applyBeardPreset, applyBrowPreset, applyMoustachePreset, CHIN_SHAPES, isFaceEdit, BEARD_PRESETS, beardPresetOf, BROW_PRESETS, browPresetOf, cloneFaceConfig, DEFAULT_LASHES, MOUSTACHE_PRESETS, moustachePresetOf,
  setOutlineSymmetric,
  type BeardParams, type BrowParams, type ChinShape, type FaceConfig, type FacePart, type LashParams, type MoustacheParams,
} from '../head/face';
import {
  cloneHairline, cloneScalpConfig, DEFAULT_EARS, DEFAULT_SIDEBURNS, HAIRLINE_PRESETS, SIDEBURN_PRESETS, sideburnPreset, sideburnPresetOf,
  type EarPlacement, type HairlineShape, type ScalpConfig, type SideburnShape,
} from '../head/scalp';
import type { HairSystem } from '../render/HairSystem';
import { FaceEditor } from './faceEditor';
import { GroomEditor, type CardSelection, type GroomTool } from './groomEditor';
import type { Change, GroomFile, GroomStore } from './groomStore';
import { HeadEditor } from './headEditor';
import { eventRay } from './picking';

interface EditingContext {
  hair: HairSystem;
  store: GroomStore;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  controls: OrbitControls;
  scene: THREE.Scene;
  styleId(): string;
  /** Regenerate the current style (edits or settings changed). `preview` while a slider or a stroke is still moving. */
  regenerate(preview?: boolean): void;
  /** The store's scalp configuration changed; `final` once a drag or slider is released. */
  scalpChanged(final: boolean): void;
  /** The store's facial hair changed. */
  faceChanged(final: boolean): void;
  /** Some style's edits or settings changed (for the "edited" badges). */
  stylesChanged(): void;
  /** The store's skin tone changed (an undo, a redo or an import). */
  skinChanged(): void;
  /** The colour of the hair on the head, for a part that starts a colour of its own from it. */
  hairColor(): HairColor;
  /** Save a part as it is now (beard, moustache, brows or sideburns) as a style of the user's own, under a name. */
  saveStyle(tab: string, name: string): void;
  /** Show a tab of the library. */
  showLibrary(tab: string): void;
  /** A tool or an outline editor was picked: bring the head upright (hair is groomed as it was grown). */
  upright: () => void;
  /** Point the camera at a part of the hair shown alone (or back at the whole head). */
  frame(part: Part): void;
}

type Tab = 'look' | 'head' | 'hair' | 'sideburns' | 'beard' | 'moustache' | 'brows';
/** What is shown: everything, or one kind of hair alone. */
export type Part = 'all' | 'hair' | 'sideburns' | 'beard' | 'moustache' | 'brows';
const VIEW_PARTS: Part[] = ['all', 'hair', 'sideburns', 'beard', 'moustache', 'brows'];
/** A kind of hair that can be shown or hidden on its own. */
export type Kind = Exclude<Part, 'all'>;
const KINDS: Kind[] = ['hair', 'sideburns', 'beard', 'moustache', 'brows'];

/** The toolbox: tools in groups, each with a key and a one-line hint. */
const TOOL_GROUPS: Array<{ name: string; tools: Array<{ id: GroomTool; label: string; key: string; hint: string }> }> = [
  { name: 'View', tools: [{ id: 'orbit', label: 'Orbit', key: 'O', hint: 'Drag to orbit the camera. Pick a tool to work on the hair.' }] },
  {
    name: 'Shape',
    tools: [
      { id: 'comb', label: 'Comb', key: 'C', hint: 'Drag across the hair to comb it that way. Roots stay planted. Works on the beard, the moustache and the brows too.' },
      { id: 'lift', label: 'Lift', key: 'L', hint: 'Brush to lift the hair off the head or the face. Shift flattens it.' },
      { id: 'smooth', label: 'Smooth', key: 'S', hint: 'Brush to relax kinks and waviness.' },
      { id: 'clump', label: 'Clump', key: 'K', hint: 'Brush to gather strands into a lock. Shift spreads them.' },
    ],
  },
  {
    name: 'Cut',
    tools: [
      { id: 'length', label: 'Length', key: 'T', hint: 'Brush to lengthen. Shift trims. Works on the beard, the moustache and the brows too.' },
      { id: 'erase', label: 'Erase', key: 'E', hint: 'Brush to remove cards, or to shave a patch of beard. Shift brings them back.' },
      { id: 'razor', label: 'Razor', key: 'R', hint: 'Draw on the head or the face to shave a line into the hair, the beard or a brow. Shift keeps it straight.' },
    ],
  },
  {
    name: 'Cards',
    tools: [
      { id: 'width', label: 'Width', key: 'W', hint: 'Brush to widen cards. Shift narrows them.' },
      { id: 'select', label: 'Select', key: 'V', hint: 'Click a card to select it, then drag its points to reshape it. Delete removes it.' },
    ],
  },
];
const TOOLS = TOOL_GROUPS.flatMap((g) => g.tools);
/** The tools that also work on the hair of the face. */
const FACE_BRUSHES: GroomTool[] = ['comb', 'lift', 'length', 'erase', 'razor'];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

interface SliderHandle {
  set(v: number): void;
  enable(on: boolean): void;
}

/** A labelled range slider with a value readout, appended to a container. */
function slider(parent: HTMLElement, o: {
  label: string; min: number; max: number; step: number; value: number; title?: string;
  format: (v: number) => string; onInput: (v: number) => void; onChange?: (v: number) => void;
}): SliderHandle {
  const row = document.createElement('label');
  row.className = 'row';
  row.textContent = o.label;
  if (o.title) row.title = o.title;
  const ctl = document.createElement('span');
  ctl.className = 'ctl';
  const input = document.createElement('input');
  Object.assign(input, { type: 'range', min: String(o.min), max: String(o.max), step: String(o.step), value: String(o.value) });
  const out = document.createElement('output');
  out.textContent = o.format(o.value);
  input.addEventListener('input', () => {
    out.textContent = o.format(+input.value);
    o.onInput(+input.value);
  });
  input.addEventListener('change', () => o.onChange?.(+input.value));
  ctl.append(input, out);
  row.append(ctl);
  parent.append(row);
  return {
    set(v: number) {
      input.value = String(v);
      out.textContent = o.format(v);
    },
    enable(on: boolean) {
      input.disabled = !on;
      row.classList.toggle('disabled', !on);
    },
  };
}

/** One slider of a group that edits fields of an object: [field, label, min, max, step, scale to display units, format, tooltip]. */
type Def<T> = [keyof T & string, string, number, number, number, number, (v: number) => string, string?];

const mm = (v: number) => `${v.toFixed(1)} mm`;
const mm0 = (v: number) => `${v.toFixed(0)} mm`;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const deg = (v: number) => `${v.toFixed(0)}°`;
const DEG = 180 / Math.PI;
/** A hair length with its nearest clipper guard. */
const guard = (v: number) => {
  const g = GUARDS.reduce((best, cur) => (Math.abs(cur[1] * 1000 - v) < Math.abs(best[1] * 1000 - v) ? cur : best));
  return Math.abs(g[1] * 1000 - v) < 0.8 ? `${v.toFixed(1)} ${g[0]}` : `${v.toFixed(1)} mm`;
};

/** Build a group of sliders over an object's fields. `get` reads the current object; `put` stores a change. */
function sliderGroup<T extends object>(parent: HTMLElement, defs: Array<Def<T>>, get: () => T, put: (key: keyof T & string, value: number, final: boolean) => void) {
  const handles = new Map<string, SliderHandle>();
  for (const [key, label, min, max, step, scale, format, title] of defs) {
    handles.set(key, slider(parent, {
      label, min, max, step, title, value: (get()[key] as number) * scale, format,
      onInput: (v) => put(key, v / scale, false), onChange: (v) => put(key, v / scale, true),
    }));
  }
  return {
    sync() {
      const o = get();
      for (const [key, , , , , scale] of defs) handles.get(key)!.set((o[key] as number) * scale);
    },
    enable(on: boolean) {
      for (const h of handles.values()) h.enable(on);
    },
    /** Enable only the named sliders (null: all of them). */
    enableOnly(keys: string[] | null) {
      for (const [k, h] of handles) h.enable(!keys || keys.includes(k));
    },
  };
}

/** A labelled checkbox, appended to a container. */
function checkbox(parent: HTMLElement, o: { id?: string; label: string; title?: string; className?: string; onChange: (on: boolean) => void }): HTMLInputElement {
  const row = document.createElement('label');
  row.className = `row check${o.className ? ` ${o.className}` : ''}`;
  if (o.title) row.title = o.title;
  const input = document.createElement('input');
  input.type = 'checkbox';
  if (o.id) input.id = o.id;
  input.addEventListener('change', () => o.onChange(input.checked));
  row.append(input, ` ${o.label}`);
  parent.append(row);
  return input;
}

/** An element with a class, text and children, appended to a parent. */
function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, o: { className?: string; text?: string; html?: string; id?: string } = {}): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (o.className) e.className = o.className;
  if (o.id) e.id = o.id;
  if (o.text) e.textContent = o.text;
  if (o.html) e.innerHTML = o.html;
  parent.append(e);
  return e;
}

/**
 * A part's own colour: a toggle (off, it takes the colour of the hair on the head) and the
 * pigment sliders. `start` is the colour it begins from when turned on.
 */
function colorGroup(parent: HTMLElement, id: string, get: () => HairColor | undefined, put: (c: HairColor | undefined, final: boolean) => void, start: () => HairColor) {
  const box = group(parent, 'Colour', false);
  const own = checkbox(box, {
    id: `${id}OwnColor`, label: 'A colour of its own', title: 'Off: it takes the colour of the hair on the head',
    onChange: (on) => put(on ? { ...start() } : undefined, true),
  });
  const sliders = sliderGroup<HairColor>(box, [
    ['melanin', 'Melanin', 0, 1, 0.01, 1, pct, 'Blonde or white … black'],
    ['redness', 'Redness', 0, 1, 0.01, 1, pct, 'Share of red pigment (auburn, ginger)'],
    ['grey', 'Grey', 0, 1, 0.01, 1, pct, 'Share of unpigmented hairs'],
  ], () => get() ?? start(), (key, v, final) => put({ ...(get() ?? start()), [key]: v }, final));
  return {
    sync() {
      const c = get();
      own.checked = !!c;
      sliders.sync();
      sliders.enable(!!c);
    },
  };
}

/** A name and a button: save what the pane shapes as a style of one's own (it joins the library, under "Yours"). */
function saveStyleRow(parent: HTMLElement, id: string, what: string, save: (name: string) => void) {
  const row = el(parent, 'div', { className: 'save-style' });
  const name = el(row, 'input', { id: `${id}StyleName` });
  name.type = 'text';
  name.placeholder = 'Name';
  name.maxLength = 28;
  name.title = `A name for this ${what} as a style of your own`;
  const button = el(row, 'button', { className: 'ghost', id: `${id}StyleSave`, text: 'Save as a style' });
  button.title = `Keep this ${what} as it is now as a style of your own: it joins the library, under "Yours"`;
  const go = () => {
    save(name.value.trim() || `My ${what}`);
    name.value = '';
  };
  button.addEventListener('click', go);
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') go();
  });
}

/** A collapsible group of a settings pane. */
function group(parent: HTMLElement, title: string, open = true): HTMLDetailsElement {
  const d = el(parent, 'details', { className: 'group' });
  d.open = open;
  el(d, 'summary', { text: title });
  return d;
}

/**
 * Wires the editors to the page: the view bar (everything, or one kind of hair alone),
 * the Head tab (hairline, sideburns, ears), a tab each for the hair on the head (fade,
 * texture, shape, part, razor lines), the beard, the moustache and the eyebrows, the
 * toolbox along the bottom of the canvas and the edits box at its top right. Pointer
 * presses go to the active editor first; if it doesn't take them (nothing under the
 * pointer), the camera orbits.
 */
export function setupEditing(ctx: EditingContext) {
  const { hair, store, camera, canvas } = ctx;
  const head = new HeadEditor(() => cloneScalpConfig(store.scalp));
  const faceEd = new FaceEditor(() => cloneFaceConfig(store.face));
  const groom = new GroomEditor(camera, () => (hair.hairVisible && hair.shown.hair ? [hair.hairOpaque] : []));
  ctx.scene.add(head.group, faceEd.group, groom.group);
  let tab: Tab = 'look';
  /** The kinds of hair that are shown (any combination), and what that amounts to: 'all', or the one kind shown alone ('all' for any other combination). */
  const shown: Record<Kind, boolean> = { hair: true, sideburns: true, beard: true, moustache: true, brows: true };
  let part: Part = 'all';

  // ----- head: hairline, sideburns, ears

  const setScalp = (cfg: ScalpConfig, final: boolean) => {
    store.setScalp(cfg);
    ctx.scalpChanged(final);
    if (final) {
      store.commit();
      syncHeadUi();
    }
  };
  head.onChange = (cfg, final) => setScalp(cfg, final);
  const editScalp = (f: (cfg: ScalpConfig) => void, final: boolean) => {
    const cfg = cloneScalpConfig(store.scalp);
    f(cfg);
    setScalp(cfg, final);
    if (final || head.mode !== 'none') head.rebuild();
  };

  const presetSel = $<HTMLSelectElement>('hlPreset');
  const groups = new Map<string, HTMLOptGroupElement>();
  for (const [id, p] of Object.entries(HAIRLINE_PRESETS)) {
    let g = groups.get(p.group);
    if (!g) {
      g = document.createElement('optgroup');
      g.label = p.group;
      groups.set(p.group, g);
      presetSel.append(g);
    }
    g.append(new Option(p.name, id));
  }
  presetSel.add(new Option('Custom', 'custom'));
  presetSel.addEventListener('change', () => {
    const p = HAIRLINE_PRESETS[presetSel.value];
    if (p) editScalp((cfg) => (cfg.hairline = cloneHairline(p.shape)), true);
  });

  const hlSliders = sliderGroup<HairlineShape>($('hlSliders'), [
    ['forehead', 'Forehead height', -20, 20, 0.5, 1000, mm, 'Low, middle or high hairline'],
    ['temples', 'Temple recession', -12, 30, 0.5, 1000, mm],
    ['peak', "Widow's peak", 0, 20, 0.5, 1000, mm],
    ['nape', 'Nape height', -25, 25, 0.5, 1000, mm],
    ['softness', 'Edge softness', 1, 25, 0.5, 1000, mm, 'Crisp lineup … soft natural edge'],
    ['irregular', 'Irregularity', 0, 4, 0.1, 1000, mm, 'How far a natural edge wanders; 0 for a razor-straight line'],
  ], () => ({ irregular: 0, ...store.scalp.hairline }), (key, v, final) => editScalp((cfg) => ((cfg.hairline[key] as number) = v), final));
  $<HTMLButtonElement>('hlReset').addEventListener('click', () => editScalp((cfg) => (cfg.hairline = cloneHairline(HAIRLINE_PRESETS.natural.shape)), true));
  const hlSym = $<HTMLInputElement>('hlSym');
  hlSym.addEventListener('change', () => editScalp((cfg) => {
    // Symmetric: one set of points, mirrored. Otherwise each side gets its own copy to edit.
    if (hlSym.checked) delete cfg.hairline.left;
    else cfg.hairline.left = cloneHairline(cfg.hairline).knots;
  }, true));

  // ----- sideburns: a pane of their own

  const sbPane = $<HTMLElement>('sideburnsPane');
  const putSb = (key: keyof SideburnShape & string, v: number, final: boolean) => editScalp((cfg) => ((cfg.sideburns as unknown as Record<string, number>)[key] = v), final);
  el(sbPane, 'p', { className: 'hint', text: 'The sideburns, with settings of their own.' });
  const sbSel = el(el(sbPane, 'label', { className: 'row', text: 'Style ' }), 'select', { id: 'sideburnPreset' });
  for (const [id, p] of Object.entries(SIDEBURN_PRESETS)) sbSel.add(new Option(p.name, id));
  sbSel.add(new Option('Custom', 'custom'));
  sbSel.addEventListener('change', () => {
    if (SIDEBURN_PRESETS[sbSel.value]) editScalp((cfg) => (cfg.sideburns = sideburnPreset(sbSel.value, cfg.sideburns)), true);
  });
  saveStyleRow(sbPane, 'sideburn', 'pair of sideburns', (name) => ctx.saveStyle('sideburns', name));
  const sbHairBox = group(sbPane, 'Hair');
  const sbHair = sliderGroup<SideburnShape>(sbHairBox, [
    ['hairLength', 'Strand length', 0, 30, 0.2, 1000, (v) => (v > 0 ? mm(v) : 'as cut'), 'Length of the sideburn\'s own hair; at 0 it is as long as the hairstyle cuts it'],
  ], () => store.scalp.sideburns, putSb);
  const sbCoil = checkbox(sbHairBox, {
    id: 'sideburnCoil', label: 'Coiled (nappy)', title: 'Tightly coiled hair instead of straight strands',
    onChange: (on) => editScalp((cfg) => (cfg.sideburns.coil = on), true),
  });
  const sbCurl = sliderGroup<SideburnShape>(sbHairBox, [
    ['curliness', 'Curl', 0, 1, 0.02, 1, (v) => `${v < 0.18 ? 'straight' : v < 0.5 ? 'wavy' : v < 0.8 ? 'curly' : 'coily'} ${Math.round(v * 100)}`, 'Straight → wavy → curly → coily'],
    ['coilSize', 'Curl size', 1.5, 12, 0.1, 1000, mm, 'Width of a curl: tight kinks ≈ 2 mm, coils ≈ 3–4, loose curls ≈ 8'],
  ], () => store.scalp.sideburns, putSb);
  const sbAfter = sliderGroup<SideburnShape>(sbHairBox, [
    ['frizz', 'Frizz', 0, 1, 0.02, 1, pct, 'Sleek and of one mind … kinked and unruly'],
    ['relax', 'Relaxed', 0, 2, 0.02, 1, pct, 'Straightening by relaxer or heat: up to 100% the curls open, the hair hangs longer, lies flatter and takes a gloss; past it the hair is pressed sleeker and flatter still'],
    ['fullness', 'Density', 0.1, 1, 0.05, 1, pct, 'How many hairs grow: sparse … thick'],
  ], () => store.scalp.sideburns, putSb);
  const sbColour = colorGroup(sbPane, 'sideburn', () => store.scalp.sideburns.color, (c, final) => editScalp((cfg) => {
    if (c) cfg.sideburns.color = c;
    else delete cfg.sideburns.color;
  }, final), () => ctx.hairColor());
  const sbShapeBox = group(sbPane, 'Shape');
  const sbEdit = el(sbShapeBox, 'button', { className: 'toggle wide-btn', id: 'sbEdit', text: 'Edit points on the head' });
  sbEdit.setAttribute('aria-pressed', 'false');
  sbEdit.addEventListener('click', () => setHeadMode(head.mode === 'sideburns' ? 'none' : 'sideburns'));
  el(sbShapeBox, 'p', { className: 'hint', text: 'Drag the three blue points: the sideburn\'s front edge at the temple, the front corner of its foot, and the foot\'s end at the ear.' });
  const sbSliders = sliderGroup<SideburnShape>(sbShapeBox, [
    ['length', 'Length', 0, 110, 1, 1000, mm0, 'How far below the top of the ear they reach'],
    ['width', 'Width', 4, 45, 0.5, 1000, mm],
    ['taper', 'Taper', -1, 1, 0.05, 1, pct, 'Narrowing towards the bottom (below 0: widening)'],
    ['angle', 'Bottom angle', -50, 50, 1, DEG, deg, 'Flat, or slanted to a point'],
    ['fade', 'Fade out', 0, 40, 0.5, 1000, mm, 'Height over which they fade to skin at the bottom'],
  ], () => store.scalp.sideburns, putSb);
  el(sbShapeBox, 'button', { className: 'ghost', id: 'sbReset', text: 'Reset sideburns' }).addEventListener('click', () => editScalp((cfg) => (cfg.sideburns = { ...DEFAULT_SIDEBURNS }), true));
  const sbShow = el(sbPane, 'section');
  const sbShowBox = checkbox(sbShow, { label: 'Show hair while editing', onChange: () => {} });
  sbShowBox.classList.add('show-hair');

  const earSliders = sliderGroup<EarPlacement>($('earSliders'), [
    ['height', 'Zone height', 15, 50, 0.5, 1000, mm],
    ['depth', 'Zone width', 10, 40, 0.5, 1000, mm],
    ['tilt', 'Tilt', -35, 35, 1, DEG, deg],
    ['y', 'Height on head', -60, 10, 0.5, 1000, mm],
    ['z', 'Front ↔ back', -60, 20, 0.5, 1000, mm],
  ], () => store.scalp.ears, (key, v, final) => editScalp((cfg) => (cfg.ears[key] = v), final));
  $<HTMLButtonElement>('earReset').addEventListener('click', () => editScalp((cfg) => (cfg.ears = { ...DEFAULT_EARS }), true));

  function syncHeadUi() {
    const hl = store.scalp.hairline;
    const same = (a: HairlineShape, b: HairlineShape) => JSON.stringify({ ...a, irregular: a.irregular ?? 0 }) === JSON.stringify({ ...b, irregular: b.irregular ?? 0 });
    const preset = Object.entries(HAIRLINE_PRESETS).find(([, p]) => same(p.shape, hl));
    presetSel.value = preset ? preset[0] : 'custom';
    hlSym.checked = !hl.left;
    hlSliders.sync();
    const sb = store.scalp.sideburns;
    sbSel.value = sideburnPresetOf(sb) ?? 'custom';
    sbHair.sync();
    sbCoil.checked = sb.coil;
    sbCurl.sync();
    sbCurl.enable(sb.coil);
    sbAfter.sync();
    sbColour.sync();
    sbSliders.sync();
    earSliders.sync();
  }

  const hlEdit = $<HTMLButtonElement>('hlEdit'), earEdit = $<HTMLButtonElement>('earEdit');
  function setHeadMode(mode: 'none' | 'hairline' | 'ears' | 'sideburns') {
    if (mode !== 'none') ctx.upright();
    head.setMode(mode);
    hlEdit.setAttribute('aria-pressed', String(mode === 'hairline'));
    earEdit.setAttribute('aria-pressed', String(mode === 'ears'));
    sbEdit.setAttribute('aria-pressed', String(mode === 'sideburns'));
    // Points on the head and the grooming tools both want the pointer: one at a time.
    if (mode !== 'none' && groom.tool !== 'orbit') setTool('orbit');
    if (mode !== 'none') setFaceMode('none');
    refreshView();
  }
  hlEdit.addEventListener('click', () => setHeadMode(head.mode === 'hairline' ? 'none' : 'hairline'));
  earEdit.addEventListener('click', () => setHeadMode(head.mode === 'ears' ? 'none' : 'ears'));

  // "Show hair while editing": one choice, offered in every pane that edits points.
  let showHair = false;
  const syncShowHair = () => document.querySelectorAll<HTMLInputElement>('input.show-hair').forEach((c) => (c.checked = showHair));
  const wireShowHair = (c: HTMLInputElement) => c.addEventListener('change', () => {
    showHair = c.checked;
    syncShowHair();
    refreshView();
  });
  wireShowHair($<HTMLInputElement>('headShowHair'));
  wireShowHair(sbShowBox);

  /** Points of the hairline or the ears are being edited (Head tab), or the sideburn's (its own tab). */
  const headEditing = () => (head.mode === 'sideburns' ? tab === 'sideburns' : head.mode !== 'none' && tab === 'head');

  /** The outline overlay shows while points are edited; the hair hides so the outline can be seen. */
  function refreshView() {
    const editing = headEditing() || (faceEd.mode !== 'none' && tab === faceEd.mode);
    hair.overlay = editing ? 1 : 0;
    hair.hairVisible = !editing || showHair;
  }

  // ----- beard, moustache and eyebrows: a pane each

  const editFace = (f: (face: FaceConfig) => void, final: boolean) => {
    const face = cloneFaceConfig(store.face);
    f(face);
    store.setFace(face);
    ctx.faceChanged(final);
    if (faceEd.mode !== 'none') faceEd.rebuild();
    if (final) {
      store.commit();
      syncFaceUi();
    }
  };
  faceEd.onChange = (face, final) => {
    store.setFace(face);
    ctx.faceChanged(final);
    if (final) {
      store.commit();
      syncFaceUi();
    }
  };
  const faceEdit: Partial<Record<FacePart, HTMLButtonElement>> = {};
  function setFaceMode(mode: 'none' | FacePart) {
    if (mode !== 'none') ctx.upright();
    faceEd.setMode(mode);
    for (const p of ['beard', 'moustache', 'brows'] as const) faceEdit[p]?.setAttribute('aria-pressed', String(mode === p));
    if (mode !== 'none' && groom.tool !== 'orbit') setTool('orbit');
    if (mode !== 'none' && head.mode !== 'none') setHeadMode('none');
    refreshView();
  }

  /**
   * The pane of a beard, a moustache or the eyebrows: its style, its hair (length, curl,
   * relaxing, density) and its shape (points on the face, and sliders).
   */
  function facePane<T extends BeardParams | MoustacheParams | BrowParams>(o: {
    part: FacePart; title: string; intro: string; presets: Record<string, { name: string }>; apply: (face: FaceConfig, id: string) => void; current: () => string | null;
    hair: Array<Def<T>>; hairAfterCoil: Array<Def<T>>; shape: Array<Def<T>>; lines: string; extra?: (shape: HTMLElement) => void;
    /** More groups of its own, after the shape. */
    more?: (pane: HTMLElement) => { sync(): void };
  }) {
    const pane = $<HTMLElement>(`${o.part}Pane`);
    const get = () => store.face[o.part] as unknown as T;
    const put = (key: keyof T & string, v: number, final: boolean) => editFace((face) => ((face[o.part] as unknown as Record<string, number>)[key] = v), final);
    el(pane, 'p', { className: 'hint', text: o.intro });
    const styleRow = el(pane, 'label', { className: 'row', text: 'Style ' });
    const sel = el(styleRow, 'select', { id: `${o.part}Preset` });
    for (const [id, p] of Object.entries(o.presets)) sel.add(new Option(p.name, id));
    sel.add(new Option('Custom', 'custom'));
    sel.addEventListener('change', () => {
      if (o.presets[sel.value]) editFace((face) => o.apply(face, sel.value), true);
    });
    saveStyleRow(pane, o.part, o.part === 'brows' ? 'pair of brows' : o.part, (name) => ctx.saveStyle(o.part, name));

    const hairBox = group(pane, 'Hair');
    const hairSliders = sliderGroup<T>(hairBox, o.hair, get, put);
    const coil = checkbox(hairBox, {
      id: `${o.part}Coil`, label: 'Coiled (nappy)', title: 'Tightly coiled hair instead of straight strands',
      onChange: (on) => editFace((face) => (face[o.part].coil = on), true),
    });
    // Curl: how much the hair curls and how wide a curl is, once it is set to coil.
    const curlSliders = sliderGroup<T>(hairBox, [
      ['curliness', 'Curl', 0, 1, 0.02, 1, (v: number) => `${v < 0.18 ? 'straight' : v < 0.5 ? 'wavy' : v < 0.8 ? 'curly' : 'coily'} ${Math.round(v * 100)}`, 'Straight → wavy → curly → coily'],
      ['coilSize', 'Curl size', 1.5, 12, 0.1, 1000, mm, 'Width of a curl: tight kinks ≈ 2 mm, coils ≈ 3–4, loose curls ≈ 8'],
    ] as unknown as Array<Def<T>>, get, put);
    const afterSliders = sliderGroup<T>(hairBox, o.hairAfterCoil, get, put);
    const colour = colorGroup(pane, o.part, () => store.face[o.part].color, (c, final) => editFace((face) => {
      if (c) face[o.part].color = c;
      else delete face[o.part].color;
    }, final), () => ctx.hairColor());

    const shapeBox = group(pane, 'Shape');
    const edit = el(shapeBox, 'button', { className: 'toggle wide-btn', id: `${o.part}Edit`, text: 'Edit outline on the face' });
    edit.setAttribute('aria-pressed', 'false');
    edit.addEventListener('click', () => setFaceMode(faceEd.mode === o.part ? 'none' : o.part));
    faceEdit[o.part] = edit;
    el(shapeBox, 'p', { className: 'hint', html: `Drag a point to move the line there. <kbd>Shift</kbd>-click the face to add a point, <kbd>Alt</kbd>-click a point to remove it, double-click it for a sharp corner. ${o.lines}` });
    const sym = checkbox(shapeBox, {
      id: `${o.part}Sym`, label: 'Symmetric (both sides move together)',
      onChange: (on) => editFace((face) => setOutlineSymmetric(face, o.part, on), true),
    });
    const shapeSliders = sliderGroup<T>(shapeBox, o.shape, get, put);
    o.extra?.(shapeBox);
    const reset = el(shapeBox, 'button', { className: 'ghost', id: `${o.part}OutlineReset`, text: 'Reset outline points' });
    reset.addEventListener('click', () => editFace((face) => delete face[o.part].outline, true));
    const more = o.more?.(pane);
    const brushed = el(pane, 'button', { className: 'ghost', text: 'Remove brush & razor edits on the face' });
    brushed.title = 'Comb, lift, length, erase and razor also work on the beard, the moustache and the brows; this removes what they did';
    brushed.addEventListener('click', () => editFace((face) => delete face.groom, true));
    const show = el(pane, 'section');
    wireShowHair(checkbox(show, { label: 'Show hair while editing', className: 'show-hair-row', onChange: () => {} }));
    show.querySelector('input')!.classList.add('show-hair');
    el(show, 'p', { className: 'hint', text: 'Amber: where hair grows. Bright line: the outline.' });
    return {
      sync() {
        const p = store.face[o.part];
        sel.value = o.current() ?? 'custom';
        hairSliders.sync();
        afterSliders.sync();
        shapeSliders.sync();
        coil.checked = p.coil;
        curlSliders.sync();
        curlSliders.enable(p.coil);
        sym.checked = !p.outline?.other;
        reset.disabled = !p.outline;
        colour.sync();
        more?.sync();
        brushed.disabled = !store.face.groom?.length;
      },
    };
  }

  const beardJoin = { box: null as HTMLInputElement | null, chin: null as HTMLSelectElement | null };
  const beardPane = facePane<BeardParams>({
    part: 'beard', title: 'Beard', intro: 'The beard, with settings of its own.',
    presets: BEARD_PRESETS, apply: applyBeardPreset, current: () => beardPresetOf(store.face.beard),
    hair: [
      ['length', 'Strand length', 0, 60, 0.2, 1000, mm, 'Length of the hair at the chin; 0 = clean shaven'],
      ['sides', 'Length at the sides', 0, 1, 0.05, 1, pct, 'Below 100% the beard fades up into the sideburns'],
    ],
    hairAfterCoil: [
      ['frizz', 'Frizz', 0, 1, 0.02, 1, pct, 'Sleek and of one mind … kinked and unruly'],
      ['relax', 'Relaxed', 0, 2, 0.02, 1, pct, 'Straightening by relaxer or heat: up to 100% the curls open, the hair hangs longer, lies flatter and takes a gloss; past it the hair is pressed sleeker and flatter still'],
      ['density', 'Density', 0.1, 1, 0.05, 1, pct, 'How many hairs grow: sparse … thick'],
      ['fullness', 'Fullness', 0, 1, 0.05, 1, pct, 'How much body it has: lying close to the face … standing out, bushy'],
      ['clump', 'Clumping', 0, 1, 0.05, 1, pct, 'How strongly the hairs gather into locks'],
      ['patchy', 'Patchiness', 0, 1, 0.05, 1, pct, 'Thin and bare patches, the cheeks first, as in a beard that has not filled in'],
    ],
    shape: [
      ['cheekLine', 'Cheek line', 0, 1, 0.02, 1, pct, 'Low along the jaw … high and natural'],
      ['neckLine', 'Neckline', 0, 1, 0.02, 1, pct, 'At the jaw … low on the neck'],
      ['cheeks', 'Cheeks & jaw', 0, 1, 0.05, 1, pct, 'How much hair the cheeks and the jaw carry'],
      ['chin', 'Chin', 0, 1, 0.05, 1, pct, 'How much hair the chin carries'],
      ['chinWidth', 'Chin width', 6, 45, 0.5, 1000, mm],
      ['reach', 'Along the jaw', 0, 1, 0.02, 1, pct, 'How far back along the jaw it runs: 100% reaches the ear'],
      ['soulPatch', 'Soul patch', 0, 1, 0.05, 1, pct, 'The patch under the lower lip'],
      ['softness', 'Edge softness', 0.8, 10, 0.2, 1000, mm, 'Lined up … natural'],
    ],
    lines: 'Amber points: the cheek line. Blue points: the neckline.',
    extra: (box) => {
      beardJoin.box = checkbox(box, { id: 'beardJoin', label: 'Joins the sideburns', onChange: (on) => editFace((face) => (face.beard.join = on), true) });
      const row = el(box, 'label', { className: 'row', text: 'Chin shape ' });
      row.title = 'What a long beard is drawn to below the chin: nothing, a point, a fork, or a flat bottom';
      const sel = el(row, 'select', { id: 'beardChin' });
      for (const [id, name] of CHIN_SHAPES) sel.add(new Option(name, id));
      sel.addEventListener('change', () => editFace((face) => (face.beard.chinShape = sel.value as ChinShape), true));
      beardJoin.chin = sel;
    },
    more: (pane) => {
      const box = group(pane, 'Fade');
      el(box, 'p', { className: 'hint', text: 'A fade grows the beard in from the cheek line; a neck taper from the neckline.' });
      return sliderGroup<BeardParams>(box, [
        ['fade', 'Fade height', 0, 50, 0.5, 1000, mm, 'Height below the cheek line over which the hair grows to its full length; 0 = no fade'],
        ['fadeTo', 'Fades from', 0, 6, 0.1, 1000, guard, 'Length at the top of the fade; 0 = skin'],
        ['neckFade', 'Neck taper', 0, 30, 0.5, 1000, mm, 'Height above the neckline over which the hair grows to its full length; 0 = a hard line'],
      ], () => store.face.beard, (key, v, final) => editFace((face) => ((face.beard[key] as number) = v), final));
    },
  });
  const moustachePane = facePane<MoustacheParams>({
    part: 'moustache', title: 'Moustache', intro: 'The moustache, with settings of its own.',
    presets: MOUSTACHE_PRESETS, apply: applyMoustachePreset, current: () => moustachePresetOf(store.face.moustache),
    hair: [['length', 'Strand length', 0, 30, 0.2, 1000, mm, 'Length of the hair; 0 = none']],
    hairAfterCoil: [
      ['frizz', 'Frizz', 0, 1, 0.02, 1, pct, 'Sleek and of one mind … kinked and unruly'],
      ['relax', 'Relaxed', 0, 2, 0.02, 1, pct, 'Straightening by relaxer or heat: up to 100% the curls open, the hair hangs longer, lies flatter and takes a gloss; past it the hair is pressed sleeker and flatter still'],
      ['density', 'Density', 0.1, 1, 0.05, 1, pct, 'How many hairs grow: sparse … thick'],
      ['fullness', 'Fullness', 0, 1, 0.05, 1, pct, 'How much body it has: lying close to the lip … standing out, bushy'],
      ['clump', 'Clumping', 0, 1, 0.05, 1, pct, 'How strongly the hairs gather into locks'],
    ],
    shape: [
      ['thickness', 'Thickness', 0.15, 1, 0.05, 1, pct, 'How much of the upper lip it covers'],
      ['width', 'Width', -18, 16, 0.5, 1000, mm, 'Past the corners of the mouth (below 0: narrower than the mouth)'],
      ['droop', 'Droop', 0, 40, 1, 1000, mm0, 'Ends running down beside the mouth (horseshoe)'],
      ['curl', 'Ends turned up', 0, 24, 0.5, 1000, mm, 'How far the ends turn up (handlebar)'],
      ['lift', 'Above the lip', 0, 6, 0.2, 1000, mm, 'A strip of bare skin between the moustache and the lip'],
      ['down', 'Combed down', 0, 1, 0.05, 1, pct, 'The hair hangs straight down over the lip (a walrus) instead of running out to the sides'],
      ['gap', 'Gap under nose', 0, 8, 0.5, 1000, mm],
    ],
    lines: 'Amber points: the upper edge. Blue points: the lower edge.',
  });

  const browsPane = facePane<BrowParams>({
    part: 'brows', title: 'Brows', intro: 'The eyebrows, with settings of their own.',
    presets: BROW_PRESETS, apply: applyBrowPreset, current: () => browPresetOf(store.face.brows),
    hair: [['hairLength', 'Strand length', 0, 14, 0.2, 1000, mm, 'Length of a brow hair; 0 leaves the brows painted on the skin only']],
    hairAfterCoil: [
      ['frizz', 'Frizz', 0, 1, 0.02, 1, pct, 'Sleek and of one mind … kinked and unruly'],
      ['relax', 'Relaxed', 0, 2, 0.02, 1, pct, 'Straightened and brushed up and out, lying flat, as laminated brows are'],
      ['density', 'Density', 0, 1, 0.05, 1, pct, 'How many hairs grow: sparse … thick; 0 = no eyebrows'],
    ],
    shape: [
      ['thickness', 'Thickness', 2, 9, 0.2, 1000, mm],
      ['arch', 'Arch', 0, 12, 0.2, 1000, mm],
      ['length', 'Length', 30, 60, 0.5, 1000, mm],
      ['tilt', 'Tilt', -15, 15, 1, DEG, deg],
      ['spacing', 'Spacing', 8, 44, 0.5, 1000, mm, 'Gap between the brows'],
      ['tail', 'Tail drop', 0, 9, 0.2, 1000, mm],
      ['slits', 'Slits', 0, 3, 1, 1, (v) => v.toFixed(0), 'Shaved slits near the tail'],
    ],
    lines: 'Amber points: the upper edge. Blue points: the lower edge.',
    more: (pane) => {
      const box = group(pane, 'Eyelashes');
      const sliders = sliderGroup<LashParams>(box, [
        ['length', 'Upper lashes', 0, 14, 0.2, 1000, mm, 'Length of the upper lashes; 0 = none'],
        ['lower', 'Lower lashes', 0, 9, 0.2, 1000, mm, 'Length of the lower lashes; 0 = none'],
        ['curl', 'Curl', 0, 1, 0.02, 1, pct, 'How far the lashes curl: straight out … swept up'],
        ['density', 'Density', 0, 1, 0.05, 1, pct, 'How many lashes grow'],
      ], () => store.face.lashes, (key, v, final) => editFace((face) => (face.lashes[key] = v), final));
      const reset = el(box, 'button', { className: 'ghost', text: 'Reset eyelashes' });
      reset.addEventListener('click', () => editFace((face) => (face.lashes = { ...DEFAULT_LASHES }), true));
      return sliders;
    },
  });

  function syncFaceUi() {
    const f = store.face;
    beardPane.sync();
    moustachePane.sync();
    if (beardJoin.box) beardJoin.box.checked = f.beard.join;
    if (beardJoin.chin) beardJoin.chin.value = f.beard.chinShape;
    browsPane.sync();
    syncShowHair();
  }

  // ----- style settings: fade, texture, shape, part

  const baseStyle = () => styleById(ctx.styleId());
  const settings = (): StyleSettings => store.settingsFor(ctx.styleId());
  const editSettings = (f: (s: StyleSettings) => void, final: boolean) => {
    const s = JSON.parse(JSON.stringify(settings())) as StyleSettings;
    f(s);
    store.setSettings(ctx.styleId(), s);
    ctx.regenerate(!final);
    if (final) {
      store.commit();
      syncStyleUi();
      ctx.stylesChanged();
    }
  };

  const fadeSel = $<HTMLSelectElement>('fadePreset');
  fadeSel.add(new Option("The style's own", 'default'));
  for (const [id, p] of Object.entries(FADE_PRESETS)) fadeSel.add(new Option(p.name, id));
  fadeSel.add(new Option('Custom', 'custom'));
  fadeSel.addEventListener('change', () => {
    const v = fadeSel.value;
    if (v === 'default') editSettings((s) => delete s.fade, true);
    else if (FADE_PRESETS[v]) editSettings((s) => (s.fade = FADE_PRESETS[v].fade ? { ...FADE_PRESETS[v].fade } : null), true);
  });
  const currentFade = (): FadeParams => (baseStyle() ? resolvedFade(baseStyle()!, settings()) : null) ?? FADE_PRESETS.mid.fade!;
  const fadeSliders = sliderGroup<FadeParams>($('fadeSliders'), [
    ['height', 'Height', -10, 80, 1, 1000, mm0, 'Top of the blend above the ear: low ≈ 20, mid ≈ 40, high ≈ 60 mm'],
    ['blend', 'Blend', 3, 90, 1, 1000, mm0, 'Height the gradient is stretched over'],
    ['drop', 'Drop', 0, 1, 0.05, 1, pct, 'How far the line dips behind the ear towards the nape'],
    ['burst', 'Burst', 0, 1, 0.05, 1, pct, 'Fade in an arc around the ear instead of by height'],
    ['bottom', 'Bottom length', 0, 6, 0.1, 1000, guard, 'Length at the bottom of the fade; 0 = skin'],
    ['top', 'Top length', 1, 25, 0.5, 1000, guard, 'Length where the clippers hand over to the top'],
    ['connect', 'Connect', 0, 50, 1, 1000, mm0, 'Height over which the hair reaches its full length; 0 = disconnected'],
    ['curve', 'Gradient', 0.4, 2.5, 0.05, 1, (v) => v.toFixed(2), 'Below 1 lengthens early; above 1 stays short for longer'],
  ], currentFade, (key, v, final) => editSettings((s) => (s.fade = { ...currentFade(), [key]: v }), final));

  const currentTexture = (): TextureParams => ({ ...(baseStyle() ? styleTexture(baseStyle()!) : { curl: 0, curlSize: 0.03, frizz: 0.3, clump: 0.5, relax: 0 }), ...settings().texture });
  const textureSliders = sliderGroup<TextureParams>($('textureSliders'), [
    ['curl', 'Curl', 0, 1, 0.01, 1, (v) => `${v < 0.18 ? 'straight' : v < 0.52 ? 'wavy' : v < 0.8 ? 'curly' : 'coily'} ${Math.round(v * 100)}`, 'Straight → wavy → curly → coily'],
    ['curlSize', 'Curl size', 3, 50, 0.5, 1000, mm, 'Diameter of a curl: tight coils ≈ 5 mm, ringlets ≈ 12, loose waves ≈ 30'],
    ['frizz', 'Frizz', 0, 1, 0.02, 1, pct, 'Sleek … unruly'],
    ['clump', 'Clumping', 0, 1, 0.02, 1, pct, 'How strongly strands gather into separate locks'],
    ['relax', 'Relaxed', 0, 2, 0.02, 1, pct, 'Straightening by relaxer or heat: up to 100% the curls open, hang longer and lie flatter; past it the hair is pressed sleeker, flatter and glossier still'],
  ], currentTexture, (key, v, final) => editSettings((s) => (s.texture = { ...s.texture, [key]: v }), final));

  // Strand type: a set of textures to apply in one go; and how soft the hair's shading is.
  const strandSel = $<HTMLSelectElement>('strandType');
  for (const [id, t] of Object.entries(STRAND_TYPES)) strandSel.add(new Option(t.name, id));
  strandSel.add(new Option('Custom', 'custom'));
  strandSel.addEventListener('change', () => {
    const t = STRAND_TYPES[strandSel.value];
    if (t) editSettings((s) => {
      s.texture = { ...t.texture };
      s.softness = t.softness;
    }, true);
  });
  const currentSoftness = () => settings().softness ?? baseStyle()?.softness ?? 0.15 + 0.65 * Math.min(1, currentTexture().curl / 0.9);
  const softSlider = slider($('textureSliders'), {
    label: 'Softness', min: 0, max: 1, step: 0.02, value: 0.3, format: pct, title: 'Glossy with defined highlights … matte and soft, as coily hair is',
    onInput: (v) => editSettings((s) => (s.softness = v), false), onChange: (v) => editSettings((s) => (s.softness = v), true),
  });

  // Sections (the parting ropes grow from) and the start point.
  const currentSections = (): SectionParams => ({ ...DEFAULT_SECTIONS, ...baseStyle()?.sections, ...settings().sections });
  const secSel = $<HTMLSelectElement>('secPattern');
  for (const [id, label] of SECTION_PATTERNS) secSel.add(new Option(label, id));
  secSel.addEventListener('change', () => editSettings((s) => (s.sections = { ...currentSections(), pattern: secSel.value as SectionParams['pattern'] }), true));
  const secSliders = sliderGroup<SectionParams>($('secSliders'), [
    ['size', 'Section size', 9, 45, 0.5, 1000, mm, 'Small sections: many slim ropes. Large: a few thick ones'],
    ['line', 'Part line', 0, 4, 0.1, 1000, mm, 'Width of the bare lines between sections'],
  ], currentSections, (key, v, final) => editSettings((s) => (s.sections = { ...currentSections(), [key]: v }), final));
  // Cornrows and braids woven on the scalp.
  const NO_BRAIDS: BraidSettings = { count: 12, spacing: 0.0168, size: 0.0132, tail: 0.03, frequency: 50, thickness: 0.62, baseLength: 1, baseWave: 0 };
  const currentBraids = (): BraidSettings => (baseStyle() ? resolvedBraids(baseStyle()!, settings()) : null) ?? NO_BRAIDS;
  const braidDefs: Array<Def<BraidSettings>> = [
    ['count', 'Rows', 2, 24, 1, 1, (v) => v.toFixed(0), 'Number of braids, counted out from the middle of the head'],
    ['spacing', 'Spacing', 9, 40, 0.2, 1000, mm, 'Distance from one braid to the next'],
    ['size', 'Braid size', 4, 34, 0.2, 1000, mm, 'Width of a braid'],
    ['thickness', 'Height', 0.3, 1, 0.02, 1, pct, 'How far a braid stands off the scalp, as a share of its width'],
    ['frequency', 'Weave', 18, 90, 1, 1, (v) => `${(v / 10).toFixed(1)} per 10 cm`, 'Links along the braid: more is a tighter, finer weave'],
    ['tail', 'Tail', 0, 250, 2, 1000, mm0, 'Length of the free end below the last of the scalp'],
    ['baseLength', 'Base hair length', 0.15, 1, 0.01, 1, (v: number) => `×${v.toFixed(2)}`, 'How far out from each braid the hair at its base grows: ×1 reaches the part between braids'],
    ['baseWave', 'Base hair waviness', 0, 1, 0.05, 1, pct, 'How wavy the hair at the base of each braid is'],
  ];
  const braidSliders = sliderGroup<BraidSettings>($('braidSliders'), braidDefs, currentBraids, (key, v, final) => editSettings((s) => (s.braids = { ...s.braids, [key]: v }), final));

  const currentOrigin = (): OriginParams => ({ ...DEFAULT_ORIGIN, ...baseStyle()?.origin, ...settings().origin });
  const originSliders = sliderGroup<OriginParams>($('originSliders'), [
    ['x', 'Left ↔ right', -60, 60, 1, 1000, mm0, "Towards the character's right or left"],
    ['z', 'Back ↔ front', -70, 90, 1, 1000, mm0, 'Towards the nape or the forehead'],
  ], currentOrigin, (key, v, final) => editSettings((s) => (s.origin = { ...currentOrigin(), [key]: v }), final));

  const currentShape = (): ShapeParams => ({ ...DEFAULT_SHAPE, ...baseStyle()?.shape, ...settings().shape });
  const x100 = (v: number) => `×${v.toFixed(2)}`;
  const shapeSliders = sliderGroup<ShapeParams>($('shapeSliders'), [
    ['length', 'Length', 0.4, 2, 0.02, 1, x100],
    ['volume', 'Volume', 0.2, 2.5, 0.02, 1, x100],
    ['density', 'Fullness', 0.4, 2, 0.02, 1, x100, 'How much hair: more cards, more locs, braids or twists, a denser coat'],
    ['hold', 'Hold', 0.25, 3, 0.05, 1, x100, 'How firmly the hair keeps its shape against gravity when the head turns (Look → Pose): low is limp and hangs, high is stiff, as with gel'],
  ], currentShape, (key, v, final) => editSettings((s) => (s.shape = { ...s.shape, [key]: v }), final));

  const currentPart = (): PartParams => ({ zigzag: 0, ...((baseStyle() ? resolvedPart(baseStyle()!, settings()) : null) ?? DEFAULT_PART) });
  const partButtons = $<HTMLDivElement>('partButtons');
  const PARTS: Array<[string, string, number | null]> = [['none', 'None', null], ['right', 'Right', -0.036], ['middle', 'Middle', 0], ['left', 'Left', 0.036]];
  for (const [id, label, x] of PARTS) {
    const b = document.createElement('button');
    b.dataset.part = id;
    b.textContent = label;
    b.title = x === null ? 'No part' : `Part on the ${label.toLowerCase()}${x ? " (the character's)" : ''}`;
    b.addEventListener('click', () => editSettings((s) => {
      if (x === null) s.part = baseStyle()?.part ? null : undefined;
      else s.part = { ...currentPart(), x, length: currentPart().length > 0.004 ? currentPart().length : 0.1 };
      if (s.part === undefined) delete s.part;
    }, true));
    partButtons.append(b);
  }
  const partSliders = sliderGroup<PartParams>($('partSliders'), [
    ['x', 'Position', -65, 65, 1, 1000, mm0, 'Where the part meets the hairline (+ = the character\'s left)'],
    ['angle', 'Angle', -45, 45, 1, DEG, deg, 'Straight back, or swinging outwards'],
    ['length', 'Length', 0, 180, 2, 1000, mm0, 'How far back it runs'],
    ['width', 'Hard part', 0, 5, 0.1, 1000, mm, 'Width of a shaved line; 0 = combed only'],
    ['zigzag', 'Zig-zag', 0, 12, 0.5, 1000, mm, 'How far the line swings from side to side; 0 = straight'],
    ['comb', 'Comb away', 0, 1, 0.05, 1, pct, 'How strongly hair is combed away from the part'],
  ], currentPart, (key, v, final) => editSettings((s) => (s.part = { ...currentPart(), [key]: v }), final));

  slider($('razorSliders'), {
    label: 'Line width', min: 0.5, max: 6, step: 0.1, value: groom.razorWidth * 1000, format: mm, onInput: (v) => (groom.razorWidth = v / 1000),
  });
  $<HTMLButtonElement>('styleReset').addEventListener('click', () => {
    store.setSettings(ctx.styleId(), {});
    store.commit();
    ctx.regenerate();
    syncStyleUi();
    ctx.stylesChanged();
  });

  function syncStyleUi() {
    const style = baseStyle();
    if (!style) return;
    const s = settings();
    $<HTMLElement>('styleName').textContent = style.name;
    const fade = resolvedFade(style, s);
    const match = Object.entries(FADE_PRESETS).find(([, p]) => JSON.stringify(p.fade) === JSON.stringify(fade));
    fadeSel.value = s.fade === undefined ? 'default' : match ? match[0] : 'custom';
    (fadeSel.options[0] as HTMLOptionElement).textContent = `The style's own (${style.fade ? 'fade' : 'none'})`;
    fadeSliders.sync();
    fadeSliders.enable(!!fade);
    textureSliders.sync();
    const tex = currentTexture();
    const type = Object.entries(STRAND_TYPES).find(([, t]) => Object.entries(t.texture).every(([k, v]) => Math.abs((tex as unknown as Record<string, number>)[k] - v) < 1e-6));
    strandSel.value = type ? type[0] : 'custom';
    softSlider.set(currentSoftness());
    secSel.value = currentSections().pattern;
    secSliders.sync();
    // Only ropes are parted into sections.
    $<HTMLElement>('secGroup').hidden = !style.locs;
    $<HTMLElement>('braidGroup').hidden = !style.braids;
    braidSliders.sync();
    // Rows and spacing only where the style lays its braids out by number.
    braidSliders.enableOnly(style.braids?.layout ? null : ['size', 'thickness', 'frequency', 'tail', 'baseLength', 'baseWave']);
    originSliders.sync();
    shapeSliders.sync();
    const part = resolvedPart(style, s);
    const on = !!part && part.length > 0.004;
    partSliders.sync();
    partSliders.enable(on);
    partButtons.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const x = PARTS.find((p) => p[0] === b.dataset.part)![2];
      b.classList.toggle('on', x === null ? !on : on && Math.abs(part!.x - x) < 0.006);
    });
    const lines = store.editsFor(ctx.styleId()).filter((op) => op.kind === 'razor').length;
    $<HTMLParagraphElement>('razorInfo').textContent = lines ? `${lines} razor line${lines === 1 ? '' : 's'} on this style.` : 'No razor lines on this style.';
  }

  // ----- toolbox

  groom.newId = () => store.id();
  groom.newStroke = () => store.stroke();
  // An edit goes to what it was made on: the hair of the face (comb, lift, length, erase and razor
  // work there too), or the hairstyle.
  let faceStroke = false;
  groom.emit = (ops: GroomOp[]) => {
    // A stroke over the face's hair works on that hair, but only on hair that is shown: with the
    // beard hidden (the hair shown alone, say), a stroke over the chin is not the beard's.
    const f = store.face, on = hair.shown;
    const shownFace = on.beard && on.moustache && on.brows ? f : {
      ...f, beard: on.beard ? f.beard : { ...f.beard, length: 0 }, moustache: on.moustache ? f.moustache : { ...f.moustache, length: 0 }, brows: on.brows ? f.brows : { ...f.brows, density: 0 },
    };
    const onFace = ops.filter((op) => isFaceEdit(shownFace, op)), onHair = ops.filter((op) => !onFace.includes(op));
    if (onFace.length) {
      const face = cloneFaceConfig(store.face);
      // Shift with the erase brush puts hair back: the patches it passes over are forgotten.
      const restore = onFace.filter((op) => op.kind === 'brush' && op.tool === 'erase' && op.s < 0) as Array<GroomOp & { c: number[]; r: number }>;
      let list = face.groom ?? [];
      if (restore.length) list = list.filter((old) => !(old.kind === 'brush' && old.tool === 'erase' && restore.some((r) => Math.hypot(old.c[0] - r.c[0], old.c[1] - r.c[1], old.c[2] - r.c[2]) < r.r)));
      face.groom = [...list, ...onFace.filter((op) => !restore.includes(op as never))];
      if (!face.groom.length) delete face.groom;
      store.setFace(face);
      // A razor line arrives whole; a brush stroke arrives dab by dab and is finished when the pointer lifts.
      const whole = onFace.every((op) => op.kind === 'razor');
      ctx.faceChanged(whole);
      if (whole) store.commit();
      else faceStroke = true;
    }
    if (onHair.length) {
      store.push(ctx.styleId(), ...onHair);
      ctx.regenerate();
    }
    syncGroomUi();
    ctx.stylesChanged();
  };
  /** The pointer lifted: a brush stroke on the face is finished (one step of the history). */
  const endFaceStroke = () => {
    if (!faceStroke) return;
    faceStroke = false;
    store.commit();
    ctx.faceChanged(true);
    syncFaceUi();
  };

  const toolBox = $<HTMLDivElement>('tools');
  for (const g of TOOL_GROUPS) {
    const group = document.createElement('div');
    group.className = 'tool-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', g.name);
    const name = document.createElement('span');
    name.textContent = g.name;
    const row = document.createElement('div');
    for (const t of g.tools) {
      const b = document.createElement('button');
      b.dataset.tool = t.id;
      b.innerHTML = `<span></span><kbd></kbd>`;
      b.querySelector('span')!.textContent = t.label;
      b.querySelector('kbd')!.textContent = t.key;
      b.title = `${t.label} (${t.key}): ${t.hint}`;
      b.addEventListener('click', () => setTool(t.id));
      row.append(b);
    }
    group.append(name, row);
    toolBox.append(group);
  }
  const brushBox = $<HTMLDivElement>('brushSliders');
  const mirrorRow = $<HTMLElement>('mirrorRow');
  function setTool(id: GroomTool) {
    // Hair is groomed as it was grown: with the head upright.
    if (id !== 'orbit') ctx.upright();
    if (id !== 'orbit' && head.mode !== 'none') setHeadMode('none');
    if (id !== 'orbit' && faceEd.mode !== 'none') setFaceMode('none');
    // Comb, lift, length, erase and razor work on the face's hair too; the others on the head's hair only: bring it back if it is hidden.
    if (id !== 'orbit' && !shown.hair && !FACE_BRUSHES.includes(id)) setPart('all');
    groom.setTool(id);
    toolBox.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('on', b.dataset.tool === id));
    $<HTMLParagraphElement>('toolHint').textContent = TOOLS.find((t) => t.id === id)!.hint + (id !== 'orbit' ? ' Alt-drag orbits.' : '');
    // Brushes show their size and strength; the razor and the mirror option apply to both sides.
    brushBox.hidden = !groom.isBrush;
    mirrorRow.hidden = !(groom.isBrush || id === 'razor');
  }

  const radiusSlider = slider(brushBox, { label: 'Radius', min: 3, max: 45, step: 0.5, value: groom.radius * 1000, format: mm, onInput: (v) => (groom.radius = v / 1000) });
  slider(brushBox, { label: 'Strength', min: 0.05, max: 1, step: 0.05, value: groom.strength, format: (v) => v.toFixed(2), onInput: (v) => (groom.strength = v) });
  slider(brushBox, { label: 'Reach', min: 0, max: 60, step: 1, value: groom.depth * 1000, format: mm0, title: 'How far the brush reaches into the hair', onInput: (v) => (groom.depth = v / 1000) });
  $<HTMLInputElement>('mirror').addEventListener('change', (e) => (groom.mirror = (e.target as HTMLInputElement).checked));

  // Selected card.
  const cardPanel = $<HTMLElement>('cardPanel');
  const cardBox = $<HTMLDivElement>('cardSliders');
  let cardStroke = 0;
  const cardOp = (change: Parameters<GroomEditor['editCard']>[0]) => {
    if (!cardStroke) cardStroke = store.stroke();
    groom.editCard(change, cardStroke);
  };
  const endCard = () => (cardStroke = 0);
  const cardWidth = slider(cardBox, { label: 'Width', min: 0.2, max: 3, step: 0.05, value: 1, format: (v) => `×${v.toFixed(2)}`, onInput: (v) => cardOp({ width: v }), onChange: endCard });
  const cardRoll = slider(cardBox, { label: 'Roll', min: -90, max: 90, step: 1, value: 0, format: (v) => `${v.toFixed(0)}°`, onInput: (v) => cardOp({ roll: (v * Math.PI) / 180 }), onChange: endCard });
  const cardLength = slider(cardBox, { label: 'Length', min: 0.2, max: 2.5, step: 0.05, value: 1, format: (v) => `×${v.toFixed(2)}`, onInput: (v) => cardOp({ length: v }), onChange: endCard });
  const deleteCard = () => {
    if (!groom.selected) return;
    groom.editCard({ hidden: true }, store.stroke());
  };
  $<HTMLButtonElement>('cardDelete').addEventListener('click', deleteCard);
  groom.onSelect = (sel: CardSelection | null) => {
    cardPanel.hidden = !sel;
    if (!sel) return;
    const style = baseStyle();
    const layer = sel.layer === LOC_LAYER ? 'loc' : style?.cards.layers[sel.layer]?.name ?? `layer ${sel.layer}`;
    $<HTMLParagraphElement>('cardInfo').textContent = `${layer} card, ${(sel.length * 100).toFixed(1)} cm long. Drag the blue points to reshape it.`;
    if (cardStroke) return; // don't fight a slider that is being dragged
    cardWidth.set(sel.width);
    cardRoll.set((sel.roll * 180) / Math.PI);
    cardLength.set(sel.length / (sel.baseLength || sel.length));
  };

  // ----- edits box: history and files

  /** Redraw what an undo or a redo changed. */
  const applyChange = (c: Change | null) => {
    if (!c) return;
    groom.select(null);
    if (c.scalp) {
      syncHeadUi();
      head.rebuild();
      // (The hair is regrown with the hairline.)
      ctx.scalpChanged(true);
    }
    if (c.face) {
      syncFaceUi();
      faceEd.rebuild();
      ctx.faceChanged(true);
    }
    if (c.skin) ctx.skinChanged();
    if (!c.scalp && c.styles.has(ctx.styleId())) ctx.regenerate();
    syncGroomUi();
    ctx.stylesChanged();
  };
  const undo = () => applyChange(store.undo());
  const redo = () => applyChange(store.redo());
  const after = () => {
    ctx.regenerate();
    syncGroomUi();
    ctx.stylesChanged();
  };
  $<HTMLButtonElement>('undo').addEventListener('click', undo);
  $<HTMLButtonElement>('redo').addEventListener('click', redo);
  $<HTMLButtonElement>('groomReset').addEventListener('click', () => {
    store.reset(ctx.styleId());
    groom.select(null);
    after();
  });
  $<HTMLButtonElement>('groomExport').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(store.toFile(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'groom.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  const file = $<HTMLInputElement>('groomFile');
  $<HTMLButtonElement>('groomImport').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    try {
      importFile(JSON.parse(await f.text()) as GroomFile);
    } catch (err) {
      $<HTMLParagraphElement>('groomInfo').textContent = `Could not import: ${(err as Error).message}`;
    }
  });
  function importFile(data: GroomFile) {
    store.load(data);
    store.commit();
    groom.select(null);
    syncHeadUi();
    syncFaceUi();
    head.rebuild();
    faceEd.rebuild();
    ctx.faceChanged(true);
    ctx.scalpChanged(true);
    ctx.skinChanged();
    syncGroomUi();
    ctx.stylesChanged();
  }

  /** Undo and redo cover everything: brushes, sliders, points, style picks. */
  function syncHistoryUi() {
    $<HTMLButtonElement>('undo').disabled = !store.canUndo;
    $<HTMLButtonElement>('redo').disabled = !store.canRedo;
  }
  store.onHistory = syncHistoryUi;

  function syncGroomUi() {
    const id = ctx.styleId();
    syncHistoryUi();
    $<HTMLButtonElement>('groomReset').disabled = !store.hasEdits(id);
    const n = store.strokes(id);
    $<HTMLParagraphElement>('groomInfo').textContent = n ? `${n} edit${n === 1 ? '' : 's'} on this style` : 'No edits on this style yet';
    syncStyleUi();
  }

  // ----- tabs, and what is shown

  function setTab(t: Tab) {
    tab = t;
    document.querySelectorAll<HTMLButtonElement>('.panel.right .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
    document.querySelectorAll<HTMLElement>('.tab').forEach((e) => (e.hidden = e.dataset.tab !== t));
    if (head.mode !== 'none' && !headEditing()) setHeadMode('none');
    if (t !== faceEd.mode) setFaceMode('none');
    refreshView();
    // While one kind of hair is shown alone, opening another's settings shows that one instead.
    follow(t === 'head' ? 'hair' : t === 'look' ? null : t, { tab: false });
  }
  document.querySelectorAll<HTMLButtonElement>('.panel.right .tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab as Tab)));

  /**
   * Show the kinds of hair that are ticked. One kind left alone also opens its settings and
   * its tab of the library and points the camera at it; any other combination leaves them be.
   */
  function applyShown(sync: { tab?: boolean; library?: boolean } = {}) {
    const on = KINDS.filter((k) => shown[k]);
    const alone = on.length === 1 ? on[0] : null;
    part = alone ?? 'all';
    hair.show({ ...shown });
    document.querySelectorAll<HTMLInputElement>('#parts input').forEach((c) => (c.checked = shown[c.dataset.part as Kind]));
    document.querySelector<HTMLButtonElement>('#parts button[data-part=all]')?.classList.toggle('on', on.length === KINDS.length);
    // Some grooming tools work on the head's hair only.
    if (!shown.hair && groom.tool !== 'orbit' && !FACE_BRUSHES.includes(groom.tool)) setTool('orbit');
    if (alone) {
      if (sync.tab !== false && tab !== alone) setTab(alone);
      if (sync.library !== false) ctx.showLibrary(alone);
    }
    ctx.frame(part);
  }
  /** Show everything, or one kind of hair alone. */
  function setPart(p: Part, sync: { tab?: boolean; library?: boolean } = {}) {
    for (const k of KINDS) shown[k] = p === 'all' || k === p;
    applyShown(sync);
  }
  /** Show or hide kinds of hair, leaving the others as they are. */
  function setShown(kinds: Partial<Record<Kind, boolean>>) {
    Object.assign(shown, kinds);
    applyShown();
  }
  /** One kind of hair is shown alone and the user turns to another: show that one. */
  function follow(p: Part | null, sync: { tab?: boolean; library?: boolean }) {
    if (part !== 'all' && p && p !== part) setPart(p, sync);
  }
  $<HTMLDivElement>('parts').querySelector<HTMLButtonElement>('button[data-part=all]')!.addEventListener('click', () => setPart('all'));
  document.querySelectorAll<HTMLInputElement>('#parts input').forEach((c) => {
    c.addEventListener('change', () => setShown({ [c.dataset.part as Kind]: c.checked }));
    // A double click on a name shows that kind alone.
    c.parentElement!.addEventListener('dblclick', (e) => {
      e.preventDefault();
      setPart(c.dataset.part as Kind);
    });
  });

  // ----- pointer and keyboard

  type Editor = { pointerDown(r: THREE.Ray, e: PointerEvent): boolean; pointerMove(r: THREE.Ray, e: PointerEvent): void; pointerUp(): void };
  let active: Editor | null = null;
  const editorFor = (): Editor | null => (headEditing() ? head : faceEd.mode !== 'none' && tab === faceEd.mode ? faceEd : groom.tool !== 'orbit' ? groom : null);
  canvas.addEventListener('pointerdown', (e) => {
    const ed = editorFor();
    if (!ed || e.button !== 0 || (ed === groom && e.altKey)) return;
    if (!ed.pointerDown(eventRay(e, camera, canvas), e)) return;
    // Taken: keep the camera still.
    e.stopImmediatePropagation();
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    active = ed;
  }, { capture: true });
  canvas.addEventListener('pointermove', (e) => {
    const ray = eventRay(e, camera, canvas);
    if (active) {
      active.pointerMove(ray, e);
      return;
    }
    if (e.buttons) return;
    if (headEditing()) head.hover(ray);
    faceEd.hover(ray);
    groom.hover(e.altKey ? null : ray);
  });
  const release = () => {
    active?.pointerUp();
    active = null;
    endFaceStroke();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => {
    if (!active) groom.hover(null);
  });

  window.addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement;
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type !== 'range' && (el as HTMLInputElement).type !== 'checkbox') return;
    if (el.tagName === 'SELECT' || el.tagName === 'TEXTAREA') return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod || e.altKey) return;
    const t = TOOLS.find((x) => x.key.toLowerCase() === e.key.toLowerCase());
    if (t) {
      setTool(t.id);
      return;
    }
    if (e.key === '[' || e.key === ']') {
      groom.radius = Math.min(0.045, Math.max(0.003, groom.radius * (e.key === '[' ? 0.85 : 1.18)));
      radiusSlider.set(groom.radius * 1000);
      return;
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && groom.selected) {
      e.preventDefault();
      deleteCard();
      return;
    }
    if (e.key === 'Escape') {
      if (groom.selected) groom.select(null);
      else if (head.mode !== 'none') setHeadMode('none');
      else if (faceEd.mode !== 'none') setFaceMode('none');
      else setTool('orbit');
    }
  });

  setTool('orbit');
  syncHeadUi();
  syncFaceUi();
  syncGroomUi();

  return {
    onStyle(_id: string) {
      groom.select(null);
      syncGroomUi();
    },
    onAsset(asset: GeneratedHair) {
      groom.setLines(asset.lines);
      syncGroomUi();
    },
    /** Hooks for automated tests. */
    /** The library turned to a tab: while one kind of hair is shown alone, show that tab's kind instead. */
    onLibrary(id: string) {
      follow(VIEW_PARTS.includes(id as Part) ? (id as Part) : null, { library: false });
    },
    api: {
      setTab,
      setTool,
      setHeadMode,
      setFaceMode,
      setPart,
      setShown,
      part: () => part,
      setScalp: (cfg: ScalpConfig) => {
        store.setScalp(cfg);
        store.commit();
        syncHeadUi();
        head.rebuild();
        ctx.scalpChanged(true);
      },
      setFace: (face: FaceConfig) => {
        store.setFace(face);
        store.commit();
        syncFaceUi();
        faceEd.rebuild();
        ctx.faceChanged(true);
      },
      setSettings: (s: StyleSettings) => {
        store.setSettings(ctx.styleId(), s);
        store.commit();
        ctx.regenerate();
        syncStyleUi();
        ctx.stylesChanged();
      },
      applyEdits: (ops: GroomOp[]) => groom.emit(ops.map((op) => ({ ...op, id: store.id() })), 0),
      undo,
      redo,
      importFile,
      exportFile: () => store.toFile(),
    },
  };
}
