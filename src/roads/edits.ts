// City edits made in the toolbox: structure placements and named areas. The shared copy is public/edits/city-edits.json
// (in the repository); on the dev server the toolbox saves straight into it (tools/vite.edits.ts, POST /__edits), on a
// static build it keeps them in this browser and offers the file to download. Loaded before the road chunks generate,
// so the pipeline's decks under moved structures give way from the start.
import type { AreaEdit, CityEdits, NodeEdit, RoadEdit, StructureEdit, SurfaceKind } from './types';
import { nodeEditKey } from './nodeEdits';
import { EditFile, noAsk, NotSaved, type AskClash } from '../data/editFile';
import { SERVED } from '../core/served';

const LOCAL_KEY = 'accra.cityEdits';
const EMPTY = (): CityEdits => ({ v: 1, structures: [], areas: [], surfaces: [], roads: [] });

interface Stored extends CityEdits { savedAt?: number }

/** the data of a file: every part it has, the ones not edited here too (the pipeline's hand-set lanes and signals) */
function tidy(from: Stored): CityEdits {
  const { savedAt: _, ...rest } = from;
  return { ...rest, v: 1, structures: rest.structures ?? [], areas: rest.areas ?? [], surfaces: rest.surfaces ?? [], roads: rest.roads ?? [] };
}

export class EditStore {
  data: CityEdits = EMPTY();
  /** where the last save went */
  savedTo: 'file' | 'browser' | null = null;
  private listeners: (() => void)[] = [];
  private fileAt = 0;
  /** the edits as loaded or last written out, and when they were saved: a Save that changed nothing keeps that time,
   *  so the file stays as it was, byte for byte */
  private last = { body: '', at: 0 };
  /** the file this came from: what this page has changed in it, and saving onto it */
  readonly file = new EditFile('city-edits', () => '/__edits', () => `${import.meta.env.BASE_URL}edits/city-edits.json`, (raw) => tidy(raw as Stored), () => this.data, true);

  async load(): Promise<void> {
    let file: Stored | null = null, text = '';
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}edits/city-edits.json`, { cache: 'no-store' });
      if (r.ok) { const got = await r.text(); file = JSON.parse(got) as Stored; text = got; }
    } catch { /* no file yet */ }
    let local: Stored | null = null;
    try { const s = localStorage.getItem(LOCAL_KEY); if (s) local = JSON.parse(s) as Stored; } catch { /* private mode */ }
    this.fileAt = file?.savedAt ?? 0;
    // on the dev server the repository file is the truth (saves go straight into it); a static build has only the
    // browser's copy to add to what it shipped with
    const pick = !SERVED && local && (local.savedAt ?? 0) > this.fileAt ? local : file ?? local;
    this.data = await this.file.read(text, pick ? tidy(pick) : EMPTY());
    this.last = { body: JSON.stringify(this.data, null, 1), at: pick?.savedAt ?? 0 };
  }

  onChange(fn: () => void): void { this.listeners.push(fn); }
  private changed(): void { for (const f of this.listeners) f(); }

  structure(id: string): StructureEdit | undefined { return this.data.structures.find((s) => s.id === id); }

  setStructure(e: StructureEdit): void {
    const i = this.data.structures.findIndex((s) => s.id === e.id);
    if (i >= 0) this.data.structures[i] = { ...this.data.structures[i], ...e };
    else this.data.structures.push(e);
    this.changed();
  }

  /** back to the OSM site (a structure added in the toolbox keeps only where it stands) */
  resetStructure(id: string): void {
    const e = this.structure(id);
    if (!e) return;
    if (e.base) Object.keys(e).forEach((k) => { if (!['id', 'base', 'name', 'x', 'y', 'heading'].includes(k)) delete (e as unknown as Record<string, unknown>)[k]; });
    else this.data.structures = this.data.structures.filter((s) => s.id !== id);
    this.changed();
  }

  removeStructure(id: string): void { this.data.structures = this.data.structures.filter((s) => s.id !== id); this.changed(); }

  setArea(a: AreaEdit): void {
    const i = this.data.areas.findIndex((x) => x.id === a.id);
    if (i >= 0) this.data.areas[i] = a; else this.data.areas.push(a);
    this.changed();
  }

  removeArea(id: string): void { this.data.areas = this.data.areas.filter((a) => a.id !== id); this.changed(); }

  surface(way: number): SurfaceKind | undefined { return this.data.surfaces.find((s) => s.way === way)?.surface; }

  /** set a road's surface by hand, or `null` to leave it to OSM and the classifier again */
  setSurface(way: number, surface: SurfaceKind | null): void {
    this.data.surfaces = this.data.surfaces.filter((s) => s.way !== way);
    if (surface) this.data.surfaces.push({ way, surface });
    this.changed();
  }

  /** a road stretch's edit set (by its id), or taken out with `null` */
  setRoad(id: string, e: RoadEdit | null): void {
    const i = this.data.roads.findIndex((r) => r.id === id);
    if (e && i >= 0) this.data.roads[i] = e;
    else if (e) this.data.roads.push(e);
    else if (i >= 0) this.data.roads.splice(i, 1);
    this.changed();
  }

  /** a road node's edit set (by its key: the node's id, and the road for a taking out of one road alone), or taken out
   *  with `null` */
  setNode(key: string, e: NodeEdit | null): void {
    const list = (this.data.nodes ??= []), i = list.findIndex((n) => nodeEditKey(n) === key);
    if (e && i >= 0) list[i] = e;
    else if (e) list.push(e);
    else if (i >= 0) list.splice(i, 1);
    if (!list.length) delete this.data.nodes;
    this.changed();
  }

  /** a junction's signals set by hand (`off`: taken away), by a node of it, or left to the stage with `null` */
  setSignal(node: number, e: { node: number; off?: boolean } | null): void {
    const list = (this.data.signals ??= []).filter((n) => n.node !== node);
    if (e) list.push(e);
    if (list.length) this.data.signals = list; else delete this.data.signals;
    this.changed();
  }

  json(): string {
    const body = JSON.stringify(this.data, null, 1);
    if (body !== this.last.body || !this.last.at) this.last = { body, at: Date.now() };
    const out: Stored = { ...this.data, savedAt: this.last.at };
    return JSON.stringify(out, null, 1) + '\n';
  }

  /** save: to the repository file on the dev server, else to this browser. Onto what is there now: where somebody else
   *  has saved since, the two are put together, and `ask` is asked about what both changed */
  async save(ask: AskClash = noAsk): Promise<'file' | 'browser'> {
    if (SERVED) {
      await this.file.write(ask);
      return this.savedTo = 'file';
    }
    try { localStorage.setItem(LOCAL_KEY, this.json()); } catch { throw new NotSaved('this browser has no room for it. Files downloads it'); }
    this.file.settled();
    return this.savedTo = 'browser';
  }

  download(): void {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([this.json()], { type: 'application/json' }));
    a.download = 'city-edits.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
