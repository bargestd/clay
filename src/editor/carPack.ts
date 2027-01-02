// Packing the traffic's cars again from the editor (the vehicles' viewer and the Cars row under Street life): Save
// first (the packer reads the cars' edits from public/edits/world.json), then the dev server runs
// tools/npc/pack_models.py --vehicles (tools/vite.world.ts POST /__carpack, about 12 s), watched until it ends. The
// viewer then reads the cars anew; the game shows them after a reload. A static build has no dev server, and says so.
// What the vehicles were packed with is a hash of the edits the packer reads (`editsHash`, written into vehicles.json),
// so the viewer can tell whether what is saved has reached the game (Kobina, 24 Oct 2026: the close button "should ask
// you to save and pack if not done"). And the cars' catalogue from the viewer (tools/models/catalogue.py through
// /__cars): a car added (converted, published), removed or restored, each followed by a pack.
import { create } from 'zustand';
import { useEditor } from '@sculptor/state/store';
import { saveAll } from './actions';
import { host } from './host';
import { forgetPack } from './vehiclePreview';
import { CARS, PACKED_KINDS } from '../npc/carEdits';
import { SERVED } from '../core/served';

export interface PackState {
  running: boolean; ok: boolean | null; error: string; tail: string[]; at: number;
  /** the hash of the edits the vehicles as read were packed with (null: not read yet) */
  packed: string | null;
}
export const usePack = create<PackState>(() => ({ running: false, ok: null, error: '', tail: [], at: 0, packed: null }));

/** why one car cannot be packed alone from here, for the preview ('' where it can) */
export const previewBlocked = (): string => (SERVED ? '' : 'Needs the dev server, which runs the packer');
/** why the cars cannot be packed from here ('' where they can): a page that shows this window alone cuts the one car again as it saves */
export const packBlocked = (): string => previewBlocked() || (host().saveAlone ? 'In the editor: this page cuts the car in hand again, not every vehicle' : '');

/** what to do once they are packed (the viewer reads them again) */
const after = new Set<() => void>();
export function onPacked(f: () => void): () => void {
  after.add(f);
  return () => after.delete(f);
}

/** a value as JSON with its keys in order */
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);

const fnv = (s: string, h = 0x811c9dc5): number => {
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
};
/** each array's or object's hash, kept while it lives (an edit makes a new value of the key it changes and keeps the
 *  others: the 124 KB of a car's parts and operations are hashed once, not on every step of a drag) */
const valueHash = new WeakMap<object, number>();
const hashOf = (v: unknown): number => {
  if (!v || typeof v !== 'object') return fnv(JSON.stringify(v ?? null));
  let h = valueHash.get(v);
  if (h === undefined) { h = fnv(stable(v)); valueHash.set(v, h); }
  return h;
};

/** the edits the packer reads (src/npc/carEdits.ts PACKED_KINDS), as a short hash (FNV-1a) */
export function editsHash(data: Record<string, unknown> | undefined = useEditor.getState().entities[CARS]?.data): string {
  let h = 0x811c9dc5;
  for (const k of Object.keys(data ?? {}).sort()) if (PACKED_KINDS.has(k.slice(k.lastIndexOf(':') + 1))) h = fnv(`${k}=${hashOf(data![k])};`, h);
  return h.toString(16).padStart(8, '0');
}

/** the vehicles read: what they were packed with (vehicles.json `edits`), or, packed from the command line, the edits as
 *  they are when first read (changes from then on want a pack) */
export function packedWith(hash: string | undefined): void {
  if (hash) usePack.setState({ packed: hash });
  else if (usePack.getState().packed === null) usePack.setState({ packed: editsHash() });
}

/** whether the edits saved or not have changes the packer reads that the game does not have yet */
export const needsPack = (): boolean => { if (host().saveAlone) return false; const p = usePack.getState().packed; return p !== null && p !== editsHash(); };

export async function packCars(): Promise<boolean> {
  if (usePack.getState().running || packBlocked()) return false;
  usePack.setState({ running: true, ok: null, error: '', tail: [] });
  const status = (s: string) => useEditor.getState().setStatus(s);
  try {
    await saveAll();
    status('Packing the cars…');
    const hash = editsHash();
    const r = await fetch(`/__carpack?edits=${hash}`, { method: 'POST' });
    // (a dev server started before the endpoint existed answers with the page or a 404: it has to be restarted)
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) throw new Error(`this dev server (port ${location.port}) was started before the cars could be packed from the editor: restart it`);
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 700));
      const st = await (await fetch('/__carpack')).json() as { running: boolean; ok: boolean | null; error: string; tail: string[] };
      usePack.setState({ tail: st.tail });
      if (!st.running) {
        if (!st.ok) throw new Error(st.error || 'the packer failed');
        break;
      }
    }
    usePack.setState({ running: false, ok: true, at: Date.now(), packed: hash });
    forgetPack();
    for (const f of after) f();
    status('Cars packed: Reload to see them in the traffic');
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    usePack.setState({ running: false, ok: false, error: msg });
    status(`Cars not packed: ${msg}`);
    return false;
  }
}

// ---- the catalogue

export interface RemovedCar { id: string; title: string; role: string; removed: number }
export interface AddState { running: boolean; id: string; ok: boolean | null; error: string; tail: string[] }
export const useCatalogue = create<{ removed: RemovedCar[]; add: AddState | null; busy: string }>(() => ({ removed: [], add: null, busy: '' }));

/** the cars removed (models/removed-cars) and how an addition is going */
export async function readCatalogue(): Promise<void> {
  if (packBlocked()) return;
  try {
    const r = await fetch('/__cars');
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return;
    const j = await r.json() as { removed: RemovedCar[]; add: AddState };
    useCatalogue.setState({ removed: j.removed, add: j.add.id ? j.add : null });
  } catch { /* (no dev server) */ }
}

async function post(url: string, body?: BodyInit): Promise<{ ok: boolean; error: string }> {
  const r = await fetch(url, { method: 'POST', body });
  if (!(r.headers.get('content-type') ?? '').includes('json')) return { ok: false, error: `this dev server (port ${location.port}) was started before cars could be added and removed from the editor: restart it` };
  return await r.json() as { ok: boolean; error: string };
}

/** car `id` out of the catalogue (into models/removed-cars), or back (`restore`), then the cars packed */
export async function removeCar(id: string, restore = false): Promise<boolean> {
  if (packBlocked() || useCatalogue.getState().busy) return false;
  const status = (s: string) => useEditor.getState().setStatus(s);
  useCatalogue.setState({ busy: id });
  try {
    const r = await post(`/__cars/${restore ? 'restore' : 'remove'}?id=${encodeURIComponent(id)}`);
    await readCatalogue();
    if (!r.ok) { status(`${id} not ${restore ? 'restored' : 'removed'}: ${r.error}`); return false; }
    status(`${id} ${restore ? 'restored' : 'removed'}: packing the cars…`);
    return await packCars();
  } finally {
    useCatalogue.setState({ busy: '' });
  }
}

export interface NewCar { title: string; make: string; role: string; weight: number; author: string; licence: string; source: string; length: string; turn: string }
/** a model file converted and published as a car of the catalogue, then the cars packed; its id, or null */
export async function addCar(file: File, c: NewCar): Promise<string | null> {
  if (packBlocked() || useCatalogue.getState().busy) return null;
  const status = (s: string) => useEditor.getState().setStatus(s);
  const q = new URLSearchParams({ file: file.name, name: c.title, title: c.title, role: c.role, make: c.make, weight: String(c.weight), author: c.author, licence: c.licence, source: c.source, length: c.length, turn: c.turn });
  for (const [k, v] of [...q]) if (!v) q.delete(k);
  useCatalogue.setState({ busy: 'add', add: { running: true, id: '', ok: null, error: '', tail: [`Sending ${file.name} (${(file.size / 1048576).toFixed(1)} MB)…`] } });
  try {
    const r = await post(`/__cars/add?${q}`, file) as { ok: boolean; error: string; id?: string };
    if (!r.ok || !r.id) { useCatalogue.setState({ add: { running: false, id: '', ok: false, error: r.error, tail: [] } }); status(`Not added: ${r.error}`); return null; }
    status(`Converting ${c.title}…`);
    for (;;) {
      await new Promise((ok) => setTimeout(ok, 1000));
      await readCatalogue();
      const a = useCatalogue.getState().add;
      if (a && !a.running) {
        if (!a.ok) { status(`${c.title} not added: ${a.error}`); return null; }
        break;
      }
    }
    status(`${c.title} added: packing the cars…`);
    return (await packCars()) ? r.id : null;
  } finally {
    useCatalogue.setState({ busy: '' });
  }
}
