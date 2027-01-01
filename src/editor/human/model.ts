// The Adam window's state and its work with the accra-human worker (no React here; HumanWindow.tsx draws it).
//
// - The characters live in one editor row, `humans` (id → the DNA's canonical JSON text), as the Faces row keeps the
//   faces: Clay's undo history snapshots it, so Ctrl+Z takes an edit back, and Save writes it to the world edits'
//   `settings.humans` (clay.ts; ui-spec.md §7). An edit is written to the row once, on release: one undo step.
// - A drag is live (ADR-0001 as amended): the worker's live set for the parameter (the bake and its slopes) is asked
//   for when the pointer comes over the field, and again at the dragged value while the drag goes on (the latest
//   wins); the stage draws value − centre through two uniforms in the next frame. The release commits and bakes.
// - The expression on show (ADR-0010) is the window's, not the DNA's: one weight per shape. While one shows (or the
//   Expr mode is open) a bake asks the worker to carry the shapes onto the character too; the stage weighs them.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { DNA_DEFAULT, DNA_RANGES, type HumanDNA, type HumanEyes, type HumanSkin, type MeasurementPins } from '../../human/dna.gen';
import { HumanClient, expect } from '../../human/client';
import { MEASURES, type DnaReport, type ExprCarry, type MeasureName, type SolveReport, type LevelTopology, type Topology } from '../../human/protocol';
import { specNumbers, type LevelSpec } from '../../human/levelSpec';
import { HumanStage } from './stage';
import { showHair, showLook, type Grown } from '../../human/person';
import { HeadTools, type FaceInfo, type HeadTool } from './head';
import { baseLayerRequired } from '../../human/contract';
import type { BodyLevel } from '../../human/hair/lod';
import type { HeelStance } from '../../human/wardrobe/runtime/heel';

export const HUMANS = 'humans';
import { HUMAN_PACK_URL as PACK_URL } from '../../human/roots';
export { PACK_URL };
// (`making`: the garment in Make's hand, its recipe and its cloth, kept in the row only so undo puts it back: not a
// character, not saved; wardrobe/making.ts)
const META = new Set(['undeletable', 'icon', 'poses', 'making']);

/** the DNA's hair: the head's, the face's, the body's, and whether the parts take the head's colour */
export type HairPatch = Partial<Pick<HumanDNA, 'hair' | 'eyebrows' | 'eyelashes' | 'facialHair' | 'colorFromHair' | 'bodyHair'>>;

export type Mode = 'presets' | 'body' | 'head' | 'skin' | 'eyes' | 'hair' | 'bodyHair' | 'wardrobe' | 'rig' | 'pose' | 'anim' | 'expr' | 'levels' | 'export';
export const MODES: readonly { id: Mode; title: string; phase?: string }[] = [
  { id: 'presets', title: 'Presets' }, { id: 'body', title: 'Body' }, { id: 'head', title: 'Head', phase: 'Phase 5' },
  { id: 'skin', title: 'Skin', phase: 'Phase 7' }, { id: 'eyes', title: 'Eyes', phase: 'Phase 7' }, { id: 'hair', title: 'Hair', phase: 'the hair work' },
  { id: 'bodyHair', title: 'Body hair', phase: 'the hair work' }, { id: 'wardrobe', title: 'Wardrobe', phase: 'the Wardrobe work' },
  { id: 'rig', title: 'Rig', phase: 'Phase 9' }, { id: 'pose', title: 'Pose', phase: 'Phase 9' }, { id: 'anim', title: 'Anim', phase: 'Phase 9' },
  { id: 'expr', title: 'Expr', phase: 'Phase 6' }, { id: 'levels', title: 'Levels', phase: 'Phase 10' }, { id: 'export', title: 'Export', phase: 'Phase 10' },
];
export type BodyTool = 'blend' | 'parameters' | 'measurements';

export interface Control { name: string; group: 'proportions' | 'regional' | 'face'; range: [number, number]; sides?: string }
export interface PresetInfo { id: string; tags: string[] }
export interface Manifest { controls: Control[]; presets: PresetInfo[] }

/** a parameter: 'body.age' … 'body.definition', 'body.proportions:<control>', 'body.regionalShape:<control>' */
export type ParamPath = string;
export const MACROS = ['age', 'sex', 'height', 'weight', 'muscle', 'bodyFat', 'definition'] as const;

// ---- the look: the DNA's parts the shader alone draws (no bake)
/** `a` and `b` differ in the look alone: the skin, the eyes, the teeth's shade */
export function lookOnly(a: HumanDNA, b: HumanDNA): boolean {
  // (the hair is grown in its own worker and put on the body baked last: the hair's fields are the look's too; the
  //  outfit likewise, fitted in the wardrobe's worker to the body baked last: wardrobe/driver.ts)
  const shape = (d: HumanDNA) => JSON.stringify({ ...d, skin: 0, eyes: 0, mouth: { ...d.mouth, teethColor: 0 }, hair: 0, eyebrows: 0, eyelashes: 0, facialHair: 0, colorFromHair: 0, bodyHair: 0, wardrobe: 0 });
  return shape(a) === shape(b);
}

// ---- the characters' row
export const charactersOf = (e: EntityBase | undefined): Record<string, string> =>
  Object.fromEntries(Object.entries(e?.data ?? {}).filter(([k, v]) => !META.has(k) && typeof v === 'string')) as Record<string, string>;

/** the row, with the saved characters in it */
export function humansRow(saved: Record<string, string>): EntityBase {
  return {
    id: HUMANS, name: 'Adam', kind: 'streetlife' as EntityBase['kind'], parentId: null, visible: true, locked: false,
    position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1], data: { ...saved, undeletable: true, icon: 'face' },
  };
}

function ensureRow(): void {
  const s = useEditor.getState();
  if (!s.entities[HUMANS]) useEditor.setState({ entities: { ...s.entities, [HUMANS]: humansRow({}) } });
}

/** one undo step: character `id` becomes `text` (null: removed) */
function writeCharacter(label: string, id: string, text: string | null, step = true): void {
  writeCharacters(label, { [id]: text }, step);
}

/** one undo step: each character in `to` becomes its text (null: removed); `step` false: into the step open (a
 *  slider's, which opens one as its drag starts: so a drag is one step, not one a move) */
function writeCharacters(label: string, to: Readonly<Record<string, string | null>>, step = true): void {
  ensureRow();
  const st = useEditor.getState();
  if (step) st.pushHistory(label);
  const e = useEditor.getState().entities[HUMANS]!;
  const data = { ...e.data };
  for (const [id, text] of Object.entries(to)) if (text === null) delete data[id]; else data[id] = text;
  useEditor.getState().updateEntity(HUMANS, { data });
}

// ---- parameters
/** the pack's controls' own ranges (a one-sided control runs 0..1), filled when the manifest is read */
const CONTROL_RANGE = new Map<string, readonly [number, number]>();

/** the controls that run past -1..1 (the bake's morph.rs CUP_RANGE, FIRMNESS_RANGE and EXTENDED): the targets' shape
 *  carried on, for the fuller busts and seats. The cup size and the firmness are the bake's macros, not the pack's
 *  controls (so they have no range of their own in the manifest) */
export const EXTENDED_RANGE: Readonly<Record<string, readonly [number, number]>> = {
  'breast/size': [-1, 1.6], 'breast/firmness': [-1.5, 1], 'breast/breast-volume-vert': [-1, 2], 'buttocks/buttocks-volume': [-1, 2],
};

export function rangeOf(p: ParamPath): readonly [number, number, number] {
  const [head, name] = p.split(':');
  const ext = name !== undefined ? EXTENDED_RANGE[name] : undefined;
  if (ext) return [ext[0], ext[1], 0];
  const own = name !== undefined ? CONTROL_RANGE.get(name) : undefined;
  if (own) return [own[0], own[1], 0];
  // (the DNA keeps a control to -2..2 for the extended few; any other runs -1..1)
  if (head === 'body.proportions' || head === 'body.regionalShape') return [-1, 1, 0];
  return DNA_RANGES[p] ?? [0, 1, 0];
}

/** pinned: the parameter itself, or its group ('body.proportions', 'body.regionalShape', 'body') */
export function isPinned(d: HumanDNA, p: ParamPath): boolean {
  const head = p.split(':')[0];
  return d.pins.includes(p) || d.pins.includes(head) || d.pins.includes('body');
}
/** the schema's cap on `pins` */
export const PINS_MAX = 32;

export function getParam(d: HumanDNA, p: ParamPath): number {
  const [head, name] = p.split(':');
  if (head === 'body.proportions') return d.body.proportions[name] ?? 0;
  if (head === 'body.regionalShape') return d.body.regionalShape[name] ?? 0;
  const k = head.slice(5) as (typeof MACROS)[number];
  return d.body[k] ?? DNA_RANGES[p]?.[2] ?? 0;
}

export function withParam(d: HumanDNA, p: ParamPath, v: number): HumanDNA {
  const [head, name] = p.split(':');
  const body = { ...d.body, proportions: { ...d.body.proportions }, regionalShape: { ...d.body.regionalShape } };
  if (head === 'body.proportions') { if (v === 0) delete body.proportions[name]; else body.proportions[name] = v; }
  else if (head === 'body.regionalShape') { if (v === 0) delete body.regionalShape[name]; else body.regionalShape[name] = v; }
  // (an optional macro at its default is left out, as the saved characters have it)
  else if (head === 'body.definition' && v === 0) delete body.definition;
  else (body as unknown as Record<string, number>)[head.slice(5)] = v;
  return { ...d, body };
}

/** the stature (cm) at height `h`, from the last bake's (made at `hBaked`): MakeHuman's height z-score scales the
 *  stature by (1 + 0.043 z), z = (h − 0.5) × 6 (ADR-0007) */
const statureF = (x: number) => 1 + 0.258 * (x - 0.5);
export function heightCm(report: DnaReport | null, hBaked: number, h: number): number {
  if (!report) return 170;
  return (report.statureM * 100 * statureF(h)) / statureF(hBaked);
}
export function heightOfCm(report: DnaReport | null, hBaked: number, cm: number): number {
  if (!report) return 0.5;
  const base = (report.statureM * 100) / statureF(hBaked);
  return Math.min(1, Math.max(0, (cm / base - 1) / 0.258 + 0.5));
}

export const MEASURE_TITLES: Record<MeasureName, string> = {
  height: 'Height', chest: 'Chest / bust', waist: 'Waist', hips: 'Hips', inseam: 'Inseam', armLength: 'Arm',
  shoulderWidth: 'Shoulders', neck: 'Neck', headCircumference: 'Head', handLength: 'Hand', footLength: 'Foot',
};

// ---- the window's state, for React
export interface HumanUi {
  phase: 'loading' | 'ready' | 'error';
  error: string;
  manifest: Manifest | null;
  /** the character on show; `draft`: not in the row yet (nothing saved, nothing to undo) */
  current: string | null;
  draft: boolean;
  /** what the panes show: the DNA with a drag's value in it */
  dna: HumanDNA | null;
  /** the DNA of the last bake (what `report` and `measures` are of) */
  baked: HumanDNA | null;
  report: DnaReport | null;
  measures: Record<MeasureName, number> | null;
  solve: SolveReport | null;
  /** the characters picked in the list (Ctrl/⌘ toggles, Shift a range) */
  picked: string[];
  mode: Mode;
  tool: BodyTool;
  /** Head mode's tool in hand */
  headTool: HeadTool;
  thumbs: Record<string, string>;
  /** the expression on show: one weight per shape (Topology.expressions' order); not the DNA's */
  expr: number[];
  /** the last carry's time in the worker (ms) */
  exprMs: number;
  bakeMs: number;
  liveMs: number;
  status: string;
}

export const useHuman = create<HumanUi>(() => ({
  phase: 'loading', error: '', manifest: null, current: null, draft: false, dna: null, baked: null, report: null, measures: null, solve: null,
  picked: [], mode: 'body', tool: 'parameters', headTool: 'sculpt', thumbs: {}, expr: [], exprMs: 0, bakeMs: 0, liveMs: 0, status: '',
}));

const set = useHuman.setState;
const get = useHuman.getState;

/** the default new character: an adult, between the sexes' averages */
/** what the New dialog asks for */
export interface NewCharacter { name?: string; sex?: number; age?: number; skin?: Partial<Pick<HumanDNA['skin'], 'melanin' | 'hemoglobin' | 'pheomelaninRatio'>> }

export function newDna(name: string): HumanDNA {
  const d = structuredClone(DNA_DEFAULT);
  d.name = name;
  return d;
}

export class HumanEditor {
  readonly client: HumanClient;
  stage: HumanStage | null = null;
  private thumbStage: HumanStage | null = null;
  private topology: Topology | null = null;
  private base: { position: Float32Array; normal: Float32Array } | null = null;
  /** the text of the DNA as last written (the row's, or a draft's) */
  private text = '';
  /** the live set on show: its parameter and the value it was made at */
  private centre: { path: ParamPath; value: number } | null = null;
  /** bumped at every commit: older live sets are dropped */
  private gen = 0;
  private unsub: (() => void) | null = null;
  private loaded: Promise<void>;
  /** the face's landmarks and features (face.json), and where the landmarks are on the last bake: 3 each as baked,
   *  then 3 each without the sculpt */
  face: FaceInfo | null = null;
  landmarks: Float32Array | null = null;
  /** Head mode's tools on the stage (made with the stage once the face is in) */
  private head: HeadTools | null = null;
  /** the expressions carried onto the character on show (null: none yet, or for another bake) */
  private carry: ExprCarry | null = null;
  /** the weights on show (the store's `expr` is the last one set from outside the frame loop) */
  private exprNow: number[] = [];
  /** the pose's face (Pose and Anim modes: the face's joints, a look's eyes and blink; pose.ts sets it) */
  poseFace: () => Record<string, number> | null = () => null;
  /** the Pose modes' editor (pose.ts PoseEditor), for the checks and the shots (tools/human/pose_shots.mjs) */
  poser: object | null = null;
  /** told each pose the stage shows (the street's matrices, the skin mode's index in SKINS, the full rig's extra
   *  turns), and null when the body is back at rest: the Wardrobe's garments pose with it (wardrobe/driver.ts) */
  onPosed: ((p: { street: Float32Array; skin: number; extra: Float32Array } | null) => void) | null = null;
  /** the Wardrobe's driver (wardrobe/driver.ts), for the checks and the shots */
  wardrobe: object | null = null;
  /** J5: the stance the worn shoes give (the wardrobe worker's, driver.ts), and told when it changes: the poses stand
   *  in it (pose.ts apply: the feet pitched, the hips lifted) */
  heel: HeelStance | null = null;
  onHeel: (() => void) | null = null;

  constructor(client?: HumanClient) {
    this.client = client ?? new HumanClient();
    this.loaded = this.load().catch((e: unknown) => { set({ phase: 'error', error: e instanceof Error ? e.message : String(e) }); });
  }

  ready(): Promise<void> { return this.loaded; }

  private async load(): Promise<void> {
    const url = new URL(PACK_URL, location.href).href;
    const [r, manifest, face] = await Promise.all([
      this.client.ask({ type: 'load', url }),
      fetch(new URL('human.json', url)).then((x) => x.json() as Promise<Manifest>),
      fetch(new URL('face.json', url)).then((x) => x.json() as Promise<{ landmarks: { id: string; twin: string }[]; landmarkText: Record<string, string>; features: FaceInfo['features'] }>),
    ]);
    this.face = { landmarks: face.landmarks.map(({ id, twin }) => ({ id, twin })), text: face.landmarkText, features: face.features };
    this.topology = expect(r, 'load').topology;
    this.stage?.setTopology(this.topology, PACK_URL);
    for (const c of manifest.controls) CONTROL_RANGE.set(c.name, c.range);
    set({ manifest: { controls: manifest.controls, presets: manifest.presets } });
    // undo and redo reach the window through the row
    this.unsub = useEditor.subscribe((s, prev) => { if (s.entities[HUMANS] !== prev.entities[HUMANS]) this.fromRow(); });
    const ids = Object.keys(charactersOf(useEditor.getState().entities[HUMANS]));
    if (ids.length) await this.select(ids[0]);
    else await this.draft();
    set({ phase: 'ready' });
  }

  /** the viewport's canvas (the window mounts it) */
  attach(canvas: HTMLCanvasElement): HumanStage {
    this.head?.dispose();
    this.head = null;
    this.stage?.dispose();
    const s = new HumanStage(canvas);
    this.stage = s;
    this.grown = { hair: '', bodyHair: '' };
    if (this.topology) s.setTopology(this.topology, PACK_URL);
    if (this.base) { s.setBase(this.base.position, this.base.normal); s.frame('body', true); }
    if (this.carry) s.setExprCarry(this.carry);
    s.setExpression(this.exprNow);
    const d = get().dna;
    if (d) { s.setBaseLayer(baseLayerRequired(d.body.age)); s.setWrinkleAge(d.body.age, d.skin.wrinkles); s.setDefinition(d.body); s.setSkin(d.skin, d.body.age, d.face.lips); s.setEyes(d.eyes, d.body.age); s.setMouth(d.mouth, d.skin, d.body.age); this.hair(d); }
    return s;
  }

  detach(): void { this.head?.dispose(); this.head = null; this.stage?.dispose(); this.stage = null; }

  // ---- Head mode (head.ts)
  topologyNow(): Topology | null { return this.topology; }
  dnaNow(): HumanDNA | null { return get().dna; }
  currentId(): string | null { return get().current; }
  /** a sculpt offset of 1 m moves its landmark this far (the report's) */
  faceScale(): number { return get().report?.face.faceScale || 1; }

  /** Head mode on with its tool in hand, or off (null): the tools take the picture's pointer, the section view is
   *  Teeth & Eyelashes' */
  headMode(tool: HeadTool | null): void {
    const s = this.stage;
    if (!s) return;
    if (tool && !this.head && this.face && this.topology) this.head = new HeadTools(this, s, this.face);
    this.head?.use(tool);
    s.tool = tool ? this.head : null;
    s.section = tool === 'mouth';
    s.hairHidden = tool === 'mouth';
  }

  /** show a DNA without keeping it (a head tool's drag): the panes follow and it bakes (the latest wins); the drag's
   *  release commits it */
  preview(dna: HumanDNA): void {
    this.gen++;
    set({ dna });
    void this.bake();
  }

  characters(): Record<string, string> { return charactersOf(useEditor.getState().entities[HUMANS]); }

  // ---- characters
  private async draft(): Promise<void> {
    const dna = newDna('Character 1');
    this.text = JSON.stringify(dna);
    set({ current: 'human-1', draft: true, dna, picked: ['human-1'], thumbs: {} });
    await this.bake(true);
  }

  async select(id: string): Promise<void> {
    const text = this.characters()[id];
    if (text === undefined) return;
    this.text = text;
    // (a character selected from outside the picked rows (New, Duplicate, Remove, an arrow key) is picked alone)
    set((s) => ({ current: id, draft: false, dna: JSON.parse(text) as HumanDNA, thumbs: {}, solve: null, picked: s.picked.includes(id) ? s.picked : [id] }));
    await this.bake(true);
  }

  /** the name a new character gets by default */
  nextName(): string {
    const have = this.characters();
    let n = Object.keys(have).length + 1;
    while (have[`human-${n}`] !== undefined || (get().draft && get().current === `human-${n}`)) n++;
    return `Character ${n}`;
  }

  /** a new character (one undo step): the New dialog's basics (name, sex, age, the skin's tone), the rest the
   *  defaults */
  async create(o: NewCharacter = {}): Promise<void> {
    const have = this.characters();
    let n = Object.keys(have).length + 1;
    while (have[`human-${n}`] !== undefined || (get().draft && get().current === `human-${n}`)) n++;
    const id = `human-${n}`;
    const d = newDna(o.name?.trim() || `Character ${n}`);
    if (o.sex !== undefined) d.body.sex = Math.min(1, Math.max(0, o.sex));
    if (o.age !== undefined) d.body.age = Math.min(100, Math.max(0, o.age));
    if (o.skin) d.skin = { ...d.skin, ...o.skin };
    const text = await this.canonical(JSON.stringify(d));
    writeCharacter('New character', id, text);
    await this.select(id);
  }

  /** Save As (Kobina, 24 Nov 2026: "save a copy of a saved character as another with the current settings"), one
   *  undo step: the character as it is now becomes a new character named `name`, and the one it came from goes back to
   *  as it was last saved (`saved`: the characters as Save last wrote them). A character never saved has nothing to go
   *  back to: it is renamed instead. The window saves after it. Returns the id the settings are now under */
  async saveAs(name: string, saved: Readonly<Record<string, string>>): Promise<string | null> {
    const { current, dna, draft } = get();
    if (!current || !dna) return null;
    const d: HumanDNA = { ...dna, name: name.trim().slice(0, 64) || undefined };
    const text = await this.canonical(JSON.stringify(d));
    const was = saved[current];
    if (was === undefined) {
      writeCharacters(`Save as ${d.name ?? current}`, { [current]: text });
      this.text = text;
      set({ draft: draft ? false : get().draft, dna: JSON.parse(text) as HumanDNA });
      await this.show();
      return current;
    }
    // (a new id clear of the row's and of the saved ones, so the original's saved text is not overwritten)
    const have = this.characters();
    let n = Object.keys(have).length + 1;
    while (have[`human-${n}`] !== undefined || saved[`human-${n}`] !== undefined) n++;
    const nid = `human-${n}`;
    writeCharacters(`Save as ${d.name ?? nid}`, { [nid]: text, [current]: was });
    await this.select(nid);
    return nid;
  }

  /** character `id` back to `text`, as it was last saved (one undo step) */
  async revert(id: string, text: string | undefined): Promise<void> {
    if (text === undefined || this.characters()[id] === text) return;
    writeCharacter('Back to as saved', id, text);
    if (get().current === id) await this.select(id);
  }

  /** a copy of character `id` as a new character (one undo step) */
  async duplicate(id: string): Promise<void> {
    const text = this.characters()[id] ?? (get().current === id ? JSON.stringify(get().dna) : undefined);
    if (!text) return;
    const have = this.characters();
    let n = Object.keys(have).length + 1;
    while (have[`human-${n}`] !== undefined) n++;
    const d = JSON.parse(text) as HumanDNA;
    d.name = `${d.name || id} (copy)`.slice(0, 64);
    const nid = `human-${n}`;
    writeCharacter(`Duplicate ${d.name}`, nid, await this.canonical(JSON.stringify(d)));
    await this.select(nid);
  }

  /** the body's numbers back to the defaults (macros, proportions, regional shape, measurement pins), keeping the
   *  face, the name and the pins that are not the body's: one undo step */
  resetBody(): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    return this.commit('Reset the body', { ...dna, body: structuredClone(DNA_DEFAULT.body), pins: dna.pins.filter((p) => !p.startsWith('body')) });
  }

  async remove(id: string): Promise<void> {
    if (this.characters()[id] === undefined) return;
    writeCharacter('Remove character', id, null);
    const rest = Object.keys(this.characters());
    if (rest.length) await this.select(rest[0]); else await this.draft();
  }

  pick(id: string, e: { ctrl: boolean; shift: boolean }): void {
    const ids = this.listIds();
    const { picked, current } = get();
    if (e.ctrl) set({ picked: picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id] });
    else if (e.shift && current) {
      const [a, b] = [ids.indexOf(current), ids.indexOf(id)].sort((x, y) => x - y);
      set({ picked: ids.slice(a, b + 1) });
    } else set({ picked: [id] });
    if (!e.ctrl && !e.shift && id !== current) void this.select(id);
  }

  /** the list's ids: the row's, and the draft */
  listIds(): string[] {
    const ids = Object.keys(this.characters());
    const { draft, current } = get();
    return draft && current && !ids.includes(current) ? [...ids, current] : ids;
  }

  /** the row changed (an undo, a redo, another window): show what it now holds */
  private fromRow(): void {
    const { current, draft } = get();
    const all = this.characters();
    if (!current) return;
    const text = all[current];
    if (text === undefined) {
      if (draft) return;
      const first = Object.keys(all)[0];
      if (first) void this.select(first); else void this.draft();
      return;
    }
    if (text === this.text) return;
    this.text = text;
    this.gen++;
    set({ dna: JSON.parse(text) as HumanDNA, draft: false });
    void this.show();
  }

  // ---- bakes
  /** bake the DNA on show (the latest request wins) */
  async bake(frame = false): Promise<void> {
    const dna = get().dna;
    if (!dna) return;
    const r = await this.client.latest('bake', { type: 'bake', dna: JSON.stringify(dna), expr: this.wantsExpr() });
    if (!r) return;
    if (r.type === 'refused') { set({ status: `refused: ${r.report.refused}` }); return; }
    const { bake, report } = expect(r, 'bake');
    this.base = { position: bake.position, normal: bake.normal };
    this.centre = null;
    this.stage?.setBase(bake.position, bake.normal);
    this.carry = bake.expr ?? null;
    if (bake.expr) { this.stage?.setExprCarry(bake.expr); set({ exprMs: bake.expr.ms }); } else this.stage?.clearExprCarry();
    if (bake.landmarks?.length) this.landmarks = bake.landmarks;
    this.stage?.setWrinkleAge(dna.body.age, dna.skin.wrinkles);
    this.look(dna);
    if (frame) this.stage?.frame(undefined, true);
    const measures = Object.fromEntries(MEASURES.map((k, i) => [k, bake.measures[i]])) as Record<MeasureName, number>;
    const issues = report.issues.length ? `; the validator changed ${report.issues.length}` : '';
    set({ baked: dna, report, measures, bakeMs: bake.ms, status: `bake ✓ ${bake.ms.toFixed(1)} ms${issues}` });
    this.head?.refresh();
  }

  // ---- expressions (ADR-0010)
  /** the shapes' names, in order (Topology.expressions) */
  exprShapes(): string[] { return this.topology?.expressions.shapes.map((x) => x.name) ?? []; }
  private wantsExpr(): boolean { return get().mode === 'expr' || this.exprNow.some((x) => x !== 0); }

  /** the expression on show (one weight per shape; missing ones 0): drawn in the next frame; the first one on a
   *  character without a carry asks for the bake that carries the shapes onto it. `live`: from the frame loop (the
   *  Expr driver), so the store is left alone */
  setExpression(w: ArrayLike<number>, live = false): void {
    const n = this.exprShapes().length;
    const e = Array.from({ length: n }, (_, i) => (i < w.length ? w[i] : 0));
    this.exprNow = e;
    if (!live) set({ expr: e });
    this.stage?.setExpression(e);
    if (!this.carry && e.some((x) => x !== 0)) this.carryOnce();
  }
  private carrying = false;
  /** one bake for the carry, not one a frame */
  private carryOnce(): void {
    if (this.carrying) return;
    this.carrying = true;
    void this.bake().finally(() => { this.carrying = false; });
  }

  /** the carry for the character on show, if there isn't one (the Expr mode opening) */
  ensureCarry(): void { if (!this.carry) this.carryOnce(); }

  private async canonical(text: string): Promise<string> {
    const r = await this.client.ask({ type: 'canonical', dna: text });
    return expect(r, 'canonical').dna;
  }

  /** keep `dna` as the character: one undo step (a draft becomes a character), then the exact bake. `step` false: into
   *  the step a slider opened as its drag started (Clay's sliders and scrub fields open one; a commit at each move of
   *  the drag would make one a move) */
  async commit(label: string, dna: HumanDNA, step = true): Promise<void> {
    this.gen++;
    set({ dna });
    const text = await this.canonical(JSON.stringify(dna));
    const { current, draft } = get();
    if (!current) return;
    // a drag or a pick that came back to where it started (to the bit, once canonical) keeps no undo step
    const same = !draft && text === this.text;
    this.text = text;
    if (!same) writeCharacter(label, current, text, step);
    if (draft) set({ draft: false });
    set({ dna: JSON.parse(text) as HumanDNA });
    await this.show();
  }

  // ---- the look (ADR-0011): the skin, the eyes' and the teeth's colours are the shader's alone, so a change to them
  //      alone needs no bake
  /** the DNA's hair onto the stage (src/human/hair/dna.ts): a new grow when what it grows from changed, the colour
   *  always (a uniform) */
  private grown: Grown = { hair: '', bodyHair: '' };
  private hair(dna: HumanDNA): void {
    if (this.stage) showHair(this.stage, dna, this.level, this.grown);
  }
  /** the body's level the hair is sent at (hair/lod.ts's handshake): the editor's, or one previewed */
  private level: BodyLevel = 'editor';
  /** preview the hair at a body level (the handshake): every kind of hair switches with it */
  setLevel(level: BodyLevel): void {
    this.level = level;
    this.stage?.setLevel(level);
    const dna = get().dna;
    if (dna) this.hair(dna);
  }

  /** the street's levels cut again to these budgets, live (the Levels panel): the body's worker cuts them, the clothes'
   *  hides are made for them, and both are drawn together. The newest asked while one is being cut is the one made.
   *  The cut's time (ms), or null when a newer one took its place */
  async recut(spec: LevelSpec): Promise<number | null> {
    const r = await this.client.latest('recut', { type: 'recut', spec: specNumbers(spec) });
    if (!r) return null;
    const c = expect(r, 'recut');
    if (this.topology) this.topology = { ...this.topology, levels: c.levels };
    if (this.wardrobe) await (this.wardrobe as { recut(levels: LevelTopology[], bytes: Uint8Array): Promise<void> }).recut(c.levels, c.bytes);
    else this.stage?.setLevels(c.levels);
    return c.ms;
  }
  /** the hair grown again at the budgets or the way of drawing set now (hair/lod.ts) */
  regrowHair(): void {
    const dna = get().dna;
    if (dna) this.hair(dna);
  }

  /** the DNA's look onto the stage */
  private look(dna: HumanDNA): void {
    if (this.stage) showLook(this.stage, dna, this.level, this.grown);
  }

  /** the DNA on show drawn: the look alone changed since the bake → the uniforms; else a bake */
  private async show(): Promise<void> {
    const { dna, baked } = get();
    if (dna && baked && lookOnly(dna, baked)) { this.look(dna); set({ baked: dna }); return; }
    await this.bake();
  }

  /** a skin drag: the store and the stage, nothing kept */
  skinLive(patch: Partial<HumanSkin>): void {
    const dna = get().dna;
    if (!dna) return;
    const next: HumanDNA = { ...dna, skin: { ...dna.skin, ...patch } };
    set({ dna: next });
    this.look(next);
  }

  /** a skin value to keep: one undo step */
  skinSet(label: string, patch: Partial<HumanSkin>): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    return this.commit(label, { ...dna, skin: { ...dna.skin, ...patch } });
  }

  /** a hair drag or pick (Hair and Body hair modes): the store and the stage (a new grow when what the hair grows from
   *  changed, the latest wins; the colour a uniform), nothing kept */
  hairLive(patch: HairPatch): void {
    const dna = get().dna;
    if (!dna) return;
    const next: HumanDNA = { ...dna, ...patch };
    set({ dna: next });
    this.look(next);
  }

  /** a hair value to keep: one undo step */
  hairSet(label: string, patch: HairPatch): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    return this.commit(label, { ...dna, ...patch });
  }

  /** an eyes drag (Eyes mode): the store and the stage, nothing kept */
  eyesLive(patch: Partial<HumanEyes>): void {
    const dna = get().dna;
    if (!dna) return;
    const next: HumanDNA = { ...dna, eyes: { ...dna.eyes, ...patch } };
    set({ dna: next });
    this.look(next);
  }

  /** an eyes value to keep: one undo step */
  eyesSet(label: string, patch: Partial<HumanEyes>): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    return this.commit(label, { ...dna, eyes: { ...dna.eyes, ...patch } });
  }

  /** the teeth's shade dragged: the store and the stage, nothing kept */
  teethLive(teethColor: number): void {
    const dna = get().dna;
    if (!dna) return;
    const next: HumanDNA = { ...dna, mouth: { ...dna.mouth, teethColor } };
    set({ dna: next });
    this.look(next);
  }

  // ---- the live drag
  /** the pointer is over parameter `path`'s field: have its live set ready at the value on show */
  prime(path: ParamPath): void {
    const dna = get().dna;
    if (!dna) return;
    const v = getParam(dna, path);
    if (this.centre && this.centre.path === path && this.centre.value === v) return;
    void this.liveAt(path, v);
  }

  private async liveAt(path: ParamPath, value: number): Promise<void> {
    const dna = get().dna;
    if (!dna) return;
    // (a pose on the body, kept from the toolbox's poses: a live set is the rest's, and drawn it would put the body back
    // at rest under the pointer; the posed body takes the new shape when the drag is let go, from its bake)
    if (this.stage?.posed) { this.centre = null; return; }
    const [min, max] = rangeOf(path);
    const step = 0.05 * (max - min);
    const gen = this.gen;
    const r = await this.client.latest('live', {
      type: 'live', dna: JSON.stringify(withParam(dna, path, value)), param: path,
      up: Math.max(0, Math.min(step, max - value)), down: Math.max(0, Math.min(step, value - min)),
    });
    if (!r || gen !== this.gen || r.type !== 'live') return;
    this.stage?.setLive(r.live);
    this.centre = { path, value };
    const now = get().dna;
    this.stage?.drag(now ? getParam(now, path) - value : 0);
    set({ liveMs: r.live.ms });
  }

  /** a drag's change: drawn in the next frame from the live set on show; a new live set is asked for once the drag is
   *  half a step from the one on show (the latest wins), so the slopes stay close to the curve without a set a move */
  live(path: ParamPath, v: number): void {
    const dna = get().dna;
    if (!dna) return;
    const next = withParam(dna, path, v);
    set({ dna: next });
    // (the muscles' relief is the shader's: it follows the drag itself)
    this.stage?.setDefinition(next.body);
    // (an age drag below 18 draws a minor's body: the base layer comes on with it, before the release)
    if (path === 'body.age') this.stage?.setBaseLayer(baseLayerRequired(v) || baseLayerRequired(dna.body.age));
    const c = this.centre;
    if (c?.path === path) this.stage?.drag(v - c.value);
    const [min, max] = rangeOf(path);
    if (!c || c.path !== path || Math.abs(v - c.value) >= 0.025 * (max - min)) void this.liveAt(path, v);
  }

  /** a drag let go of with Esc: the DNA as last kept, on the stage too (baked again); nothing kept, no undo step */
  revertLive(): void {
    if (!this.text) return;
    this.gen++;
    set({ dna: JSON.parse(this.text) as HumanDNA });
    void this.bake();
  }

  /** a value to keep */
  set(path: ParamPath, v: number, label: string): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    return this.commit(label, withParam(dna, path, v));
  }

  pin(key: string, on: boolean): Promise<void> {
    const dna = get().dna;
    if (!dna) return Promise.resolve();
    const pins = on ? [...new Set([...dna.pins, key])].sort() : dna.pins.filter((p) => p !== key);
    return this.commit(on ? `Pin ${key}` : `Unpin ${key}`, { ...dna, pins });
  }

  // ---- measurements
  pinMeasure(name: MeasureName, on: boolean, cm?: number): Promise<void> {
    const dna = get().dna, m = get().measures;
    if (!dna) return Promise.resolve();
    const locked: MeasurementPins = { ...(dna.body.measurementsLocked ?? {}) };
    if (on) locked[name] = Math.round((cm ?? m?.[name] ?? 0) * 10) / 10; else delete locked[name];
    const body = { ...dna.body, measurementsLocked: Object.keys(locked).length ? locked : undefined };
    if (!body.measurementsLocked) delete body.measurementsLocked;
    return this.commit(on ? `Pin ${MEASURE_TITLES[name].toLowerCase()}` : `Unpin ${MEASURE_TITLES[name].toLowerCase()}`, { ...dna, body });
  }

  /** a measurement typed or dragged to: pinned there, then solved */
  async setMeasure(name: MeasureName, cm: number): Promise<void> {
    await this.pinMeasure(name, true, cm);
    await this.solve();
  }

  /** solve the pinned measurements (the worker's Levenberg–Marquardt) and keep what it sets */
  async solve(): Promise<void> {
    const dna = get().dna;
    if (!dna) return;
    const r = expect(await this.client.ask({ type: 'solve', dna: JSON.stringify(dna) }), 'solve');
    set({ solve: r.solve });
    if (!r.solve.changed.length) return;
    let d = dna;
    for (const c of r.solve.changed) d = withParam(d, c.field === 'body.height' ? 'body.height' : `body.proportions:${c.key}`, c.after);
    await this.commit('Solve to measurements', d);
  }

  // ---- presets
  async startFromPreset(id: string): Promise<void> {
    const dna = get().dna;
    if (!dna) return;
    await this.commit(`Start from ${id}`, { ...dna, face: { ...dna.face, presetBlend: [{ presetId: id, weight: 1 }] } });
  }

  /** a face picture of each preset on this body (a small stage of its own) */
  async thumbs(): Promise<void> {
    const { manifest, dna, current } = get();
    if (!manifest || !dna || !this.topology) return;
    if (!this.thumbStage) {
      const c = document.createElement('canvas');
      c.width = c.height = 160;
      this.thumbStage = new HumanStage(c);
      this.thumbStage.setTopology(this.topology, PACK_URL);
      this.thumbStage.look = 'clay';
    }
    const ts = this.thumbStage;
    for (const p of manifest.presets) {
      if (get().current !== current) return;
      const d = { ...dna, face: { ...dna.face, presetBlend: [{ presetId: p.id, weight: 1 }], regionBlends: {} } };
      const r = await this.client.ask({ type: 'bake', dna: JSON.stringify(d) });
      if (r.type !== 'bake') continue;
      ts.setBase(r.bake.position, r.bake.normal);
      ts.setBaseLayer(baseLayerRequired(d.body.age));
      await ts.baseLayerReady.catch(() => undefined);
      ts.frame('face', true);
      ts.draw(160, 160, 0);
      const url = (ts.canvas as HTMLCanvasElement).toDataURL('image/jpeg', 0.85);
      set((s) => ({ thumbs: { ...s.thumbs, [p.id]: url } }));
    }
  }

  dispose(): void {
    this.unsub?.();
    this.detach();
    this.thumbStage?.dispose();
    this.client.terminate();
  }
}
