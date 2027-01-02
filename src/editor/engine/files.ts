// The files an engine window edits (tables, on-screen panels): read from the dev server (tools/vite.engine.ts), changed
// here with undo and redo, given to the running game as they change, written on Save.
import { create, type StoreApi, type UseBoundStore } from 'zustand';

export interface Kept<T> { file: string; data: T }
export interface FilesState<T> {
  open: boolean;
  list: Kept<T>[];
  file: string;
  /** what is on disk, as text by its file */
  disk: Record<string, string>;
  past: Kept<T>[][]; future: Kept<T>[][];
  say: string; busy: boolean;
}
export interface Files<T> {
  use: UseBoundStore<StoreApi<FilesState<T>>>;
  load(): Promise<void>;
  /** the open one changed; `step`: a run of changes of one name is one undo */
  edit(f: (d: T) => T, step?: string, file?: string): void;
  add(file: string, data: T): void;
  /** several files at once, as one undo; the one open after */
  all(f: (list: Kept<T>[]) => Kept<T>[], step?: string, file?: string): void;
  drop(file: string): void;
  undo(): void; redo(): void;
  save(): Promise<void>;
}
export const dirtyOf = <T,>(s: FilesState<T>): boolean => s.list.length !== Object.keys(s.disk).length || s.list.some((k) => s.disk[k.file] !== JSON.stringify(k.data));

/** `opens`: a file shown in the list (the panels' theme is not) */
export function filesOf<T>(which: 'tables' | 'screens' | 'samples', live: (all: T[]) => void, opens: (file: string) => boolean = () => true): Files<T> {
  const firstOf = (l: Kept<T>[], f: string): string => (l.some((k) => k.file === f) ? f : l.find((k) => opens(k.file))?.file ?? '');
  const use = create<FilesState<T>>(() => ({ open: false, list: [], file: '', disk: {}, past: [], future: [], say: '', busy: false }));
  let last = { step: '', t: 0 }, timer = 0;
  // (dragging a slider: the running game is given what it came to, a few times a second)
  const tell = () => { clearTimeout(timer); timer = window.setTimeout(() => live(use.getState().list.map((k) => k.data)), 80); };
  const put = (list: Kept<T>[], step = '', more: Partial<FilesState<T>> = {}) => {
    const s = use.getState(), now = performance.now(), one = !!step && step === last.step && now - last.t < 900;
    last = { step, t: now };
    use.setState({ list, past: one ? s.past : [...s.past, s.list].slice(-200), future: [], say: '', ...more });
    tell();
  };
  const post = async (body: unknown) => {
    const r = await fetch(`/__engine/${which}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `the server said ${r.status}`);
  };
  return {
    use,
    async load() {
      if (dirtyOf(use.getState())) return;
      const r = await fetch(`/__engine/${which}`).catch(() => null);
      if (!r?.ok) { use.setState({ say: 'The files could not be listed: this page has no dev server' }); return; }
      const all = (await r.json()) as { file: string; data?: T; error?: string }[], list = all.flatMap((x) => (x.data ? [{ file: x.file, data: x.data }] : [])), bad = all.filter((x) => x.error);
      const f = use.getState().file;
      // (panels read one another, their pieces and their look: what was on disk is what there is, from now on)
      if (which !== 'tables') live(list.map((k) => k.data));
      use.setState({ list, disk: Object.fromEntries(list.map((k) => [k.file, JSON.stringify(k.data)])), file: firstOf(list, f), past: [], future: [],
        say: bad.length ? `Could not be read: ${bad.map((b) => b.file).join(', ')}` : '' });
    },
    edit(f, step, file) { const s = use.getState(), at = file ?? s.file; put(s.list.map((k) => (k.file === at ? { ...k, data: f(k.data) } : k)), step && `${at}:${step}`); },
    add(file, data) { put([...use.getState().list, { file, data }], '', { file }); },
    all(f, step, file) { put(f(use.getState().list), step, file ? { file } : {}); },
    drop(file) { const s = use.getState(), list = s.list.filter((k) => k.file !== file); put(list, '', { file: firstOf(list, s.file) }); },
    undo() { const s = use.getState(), was = s.past.at(-1); if (!was) return; last.step = ''; use.setState({ list: was, past: s.past.slice(0, -1), future: [...s.future, s.list], file: firstOf(was, s.file) }); tell(); },
    redo() { const s = use.getState(), to = s.future.at(-1); if (!to) return; last.step = ''; use.setState({ list: to, future: s.future.slice(0, -1), past: [...s.past, s.list], file: firstOf(to, s.file) }); tell(); },
    async save() {
      const s = use.getState();
      use.setState({ busy: true, say: '' });
      try {
        const disk = { ...s.disk };
        for (const k of s.list) { const t = JSON.stringify(k.data); if (disk[k.file] !== t) { await post({ file: k.file, data: k.data }); disk[k.file] = t; use.setState({ disk: { ...disk } }); } }
        for (const f of Object.keys(disk)) if (!s.list.some((k) => k.file === f)) { await post({ file: f, drop: true }); delete disk[f]; use.setState({ disk: { ...disk } }); }
        use.setState({ busy: false, say: 'Saved: the game has it now' });
      } catch (e) { use.setState({ busy: false, say: `Not saved: ${e instanceof Error ? e.message : String(e)}` }); }
    },
  };
}
