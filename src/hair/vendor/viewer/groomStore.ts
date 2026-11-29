import type { GroomOp } from '../hair/groom';
import { isDefaultSettings, type StyleSettings } from '../hair/settings';
import { cloneFaceConfig, DEFAULT_FACE, normalizeFaceConfig, type FaceConfig } from '../head/face';
import { cloneScalpConfig, DEFAULT_SCALP, normalizeScalpConfig, type ScalpConfig } from '../head/scalp';

const STORAGE_KEY = 'hair-groom-v1';
const FORMAT = 'web-3d-hair-groom';

/** What a groom file holds: the head's hairline, ears and facial hair, and each style's settings and edits. */
export interface GroomFile {
  format: typeof FORMAT;
  version: 1 | 2;
  scalp: ScalpConfig;
  face?: FaceConfig;
  /** Skin tone as a hex colour (#rrggbb); absent for the grey mannequin. */
  skin?: string | null;
  /** Styles of the user's own, by library tab (beard, moustache, brows, sideburns). */
  styles?: Record<string, UserStyle[]>;
  settings?: Record<string, StyleSettings>;
  edits: Record<string, GroomOp[]>;
}

const NO_SETTINGS: StyleSettings = Object.freeze({});

/** A beard, moustache, brow or sideburn style saved by the user: the part's numbers, a name, and a thumbnail (a PNG with no background, as a data URL). */
export interface UserStyle {
  id: string;
  name: string;
  data: object;
  thumb?: string;
}

/** Everything the store holds, at one moment. Its values are never changed in place, only replaced, so a state can be kept as it is. */
interface State {
  scalp: ScalpConfig;
  face: FaceConfig;
  skin: string | null;
  settings: Map<string, StyleSettings>;
  edits: Map<string, GroomOp[]>;
}

/** What an undo or a redo changed, so only that is redrawn. */
export interface Change {
  scalp: boolean;
  face: boolean;
  skin: boolean;
  /** Styles whose settings or edits changed. */
  styles: Set<string>;
}

const HISTORY = 300;

/**
 * The head's hairline, ears and facial hair, and each style's settings and edits, with
 * one history over all of it: every finished change (a brush stroke, a slider let go, a
 * point dropped, a style picked, a reset, an import) is a step that undo takes back and
 * redo puts back. Kept in localStorage (when available) so the work survives a reload;
 * the history does not.
 */
export class GroomStore {
  scalp: ScalpConfig = cloneScalpConfig(DEFAULT_SCALP);
  face: FaceConfig = cloneFaceConfig(DEFAULT_FACE);
  /** Skin tone (#rrggbb), or null for the grey mannequin. */
  skin: string | null = null;
  /** Styles of the user's own, by library tab. (Not part of the history: saving a style changes nothing on the head.) */
  private styles: Record<string, UserStyle[]> = {};
  private settings = new Map<string, StyleSettings>();
  private edits = new Map<string, GroomOp[]>();
  /** Committed states, oldest first; the last is the present. */
  private past: State[] = [];
  private future: State[] = [];
  private lastKey: string | null = null;
  private nextId = 1;
  private nextStrokeId = 1;
  private saveTimer = 0;
  /** Called whenever the history changes (for the undo and redo buttons). */
  onHistory: () => void = () => {};

  constructor(private readonly persist = true) {
    if (persist) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) this.load(JSON.parse(raw) as GroomFile);
      } catch {
        // Unavailable or corrupt storage: start fresh.
      }
    }
    this.past = [this.snapshot()];
  }

  private snapshot(): State {
    return { scalp: this.scalp, face: this.face, skin: this.skin, settings: new Map(this.settings), edits: new Map(this.edits) };
  }

  /** What differs between two states. */
  private diff(a: State, b: State): Change {
    const styles = new Set<string>();
    for (const [m, n] of [[a.settings, b.settings], [a.edits, b.edits]] as Array<[Map<string, unknown>, Map<string, unknown>]>) {
      for (const k of new Set([...m.keys(), ...n.keys()])) if (m.get(k) !== n.get(k)) styles.add(k);
    }
    return {
      scalp: a.scalp !== b.scalp && JSON.stringify(a.scalp) !== JSON.stringify(b.scalp), face: a.face !== b.face && JSON.stringify(a.face) !== JSON.stringify(b.face),
      skin: a.skin !== b.skin, styles,
    };
  }

  /**
   * Make what has changed since the last step a step of the history. Call it when a change
   * is finished (not while a slider or a point is still moving). Changes that share a `key`
   * with the step before (the dabs of one brush stroke) are folded into that step.
   */
  commit(key: string | null = null): boolean {
    const now = this.snapshot(), last = this.past[this.past.length - 1];
    const d = this.diff(last, now);
    if (!d.scalp && !d.face && !d.skin && !d.styles.size) return false;
    if (key !== null && key === this.lastKey && this.past.length > 1) this.past[this.past.length - 1] = now;
    else this.past.push(now);
    if (this.past.length > HISTORY) this.past.shift();
    this.future = [];
    this.lastKey = key;
    this.onHistory();
    return true;
  }

  private restore(to: State): Change {
    const d = this.diff(this.snapshot(), to);
    this.scalp = to.scalp;
    this.face = to.face;
    this.skin = to.skin;
    this.settings = new Map(to.settings);
    this.edits = new Map(to.edits);
    this.lastKey = null;
    this.save();
    this.onHistory();
    return d;
  }

  /** Take back the last step. Returns what changed, or null if there was nothing to take back. */
  undo(): Change | null {
    // Anything not yet committed (a change still in progress) becomes a step first, so it is not lost.
    this.commit();
    if (this.past.length < 2) return null;
    this.future.push(this.past.pop()!);
    return this.restore(this.past[this.past.length - 1]);
  }

  redo(): Change | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(next);
    return this.restore(next);
  }

  get canUndo(): boolean {
    return this.past.length > 1;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  editsFor(styleId: string): GroomOp[] {
    return this.edits.get(styleId) ?? [];
  }

  /** Ids for new ops and strokes. */
  id(): number {
    return this.nextId++;
  }

  stroke(): number {
    return this.nextStrokeId++;
  }

  /** Add edits to a style: one step of the history per stroke. */
  push(styleId: string, ...ops: GroomOp[]) {
    if (!ops.length) return;
    this.edits.set(styleId, [...this.editsFor(styleId), ...ops]);
    this.save();
    this.commit(`stroke:${styleId}:${ops[ops.length - 1].stroke}`);
  }

  /** Whether a style has brush, razor or card edits. */
  hasEdits(styleId: string): boolean {
    return this.editsFor(styleId).length > 0;
  }

  strokes(styleId: string): number {
    return new Set(this.editsFor(styleId).map((o) => o.stroke)).size;
  }

  /** Remove every edit of a style (a step of the history, like any other). */
  reset(styleId: string) {
    if (!this.edits.has(styleId)) return;
    this.edits.delete(styleId);
    this.save();
    this.commit();
  }

  setScalp(c: ScalpConfig) {
    this.scalp = cloneScalpConfig(c);
    this.save();
  }

  setFace(f: FaceConfig) {
    this.face = cloneFaceConfig(f);
    this.save();
  }

  setSkin(hex: string | null) {
    this.skin = hex;
    this.save();
  }

  /** The user's own styles of a library tab. */
  userStyles(tab: string): readonly UserStyle[] {
    return this.styles[tab] ?? [];
  }

  /** Save a style of one's own; returns it. */
  saveStyle(tab: string, name: string, data: object, thumb?: string): UserStyle {
    const style: UserStyle = { id: `own-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, name, data: JSON.parse(JSON.stringify(data)) as object, thumb };
    this.styles = { ...this.styles, [tab]: [...this.userStyles(tab), style] };
    this.save();
    return style;
  }

  deleteStyle(tab: string, id: string) {
    this.styles = { ...this.styles, [tab]: this.userStyles(tab).filter((s) => s.id !== id) };
    this.save();
  }

  /** A style's settings (fade, texture, shape, part, razor lines); empty when untouched. */
  settingsFor(styleId: string): StyleSettings {
    return this.settings.get(styleId) ?? NO_SETTINGS;
  }

  setSettings(styleId: string, s: StyleSettings) {
    if (isDefaultSettings(s)) this.settings.delete(styleId);
    else this.settings.set(styleId, JSON.parse(JSON.stringify(s)) as StyleSettings);
    this.save();
  }

  hasSettings(styleId: string): boolean {
    return this.settings.has(styleId);
  }

  toFile(): GroomFile {
    return {
      format: FORMAT, version: 2, scalp: cloneScalpConfig(this.scalp), face: cloneFaceConfig(this.face), skin: this.skin, styles: this.styles,
      settings: Object.fromEntries(this.settings),
      edits: Object.fromEntries([...this.edits].map(([k, v]) => [k, compact(v)])),
    };
  }

  /** Replace everything with a groom file's contents (op ids are renumbered). */
  load(file: GroomFile) {
    if (file.format !== FORMAT) throw new Error('Not a groom file');
    this.scalp = normalizeScalpConfig(file.scalp);
    this.face = normalizeFaceConfig(file.face);
    this.skin = typeof file.skin === 'string' && /^#[0-9a-f]{6}$/i.test(file.skin) ? file.skin : null;
    this.styles = {};
    for (const [tab, list] of Object.entries(file.styles ?? {})) {
      if (Array.isArray(list)) this.styles[tab] = list.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.data === 'object');
    }
    this.settings = new Map(Object.entries(file.settings ?? {}));
    this.edits = new Map();
    const strokes = new Map<number, number>();
    for (const [styleId, ops] of Object.entries(file.edits ?? {})) {
      this.edits.set(styleId, ops.map((op) => {
        if (!strokes.has(op.stroke)) strokes.set(op.stroke, this.nextStrokeId++);
        return { ...op, id: this.nextId++, stroke: strokes.get(op.stroke)! };
      }));
    }
    this.save();
  }

  private save() {
    if (!this.persist) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.toFile()));
      } catch (err) {
        console.warn('Could not save hair edits', err);
      }
    }, 400);
  }
}

/**
 * Card edits within a stroke each replace the previous one (dragging a point, moving a
 * slider), so only the last per card and property is kept. Coordinates are rounded to
 * 0.01 mm to keep files small.
 */
export function compact(ops: readonly GroomOp[]): GroomOp[] {
  const out: GroomOp[] = [];
  const r = (v: number) => Math.round(v * 1e5) / 1e5;
  const seen = new Set<string>();
  for (let i = ops.length - 1; i >= 0; i--) {
    const op = ops[i];
    if (op.kind === 'card') {
      const props = Object.keys(op).filter((k) => !['id', 'kind', 'stroke', 'root', 'layer'].includes(k)).sort().join();
      const key = `${op.stroke}|${op.layer}|${op.root.join()}|${props}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...op, root: op.root.map(r) as typeof op.root, points: op.points?.map(r) });
    } else if (op.kind === 'razor') {
      out.push({ ...op, points: op.points.map(r) });
    } else {
      out.push({ ...op, c: op.c.map(r) as typeof op.c, a: op.a.map((v) => Math.round(v * 1e4) / 1e4) as typeof op.a, d: op.d?.map(r) as typeof op.d });
    }
  }
  return out.reverse();
}
