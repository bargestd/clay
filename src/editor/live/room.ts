// This page in a project's room (docs/research/studio D3; the room: wasm/clay-host/src/live.rs, its rules: wasm/clay-live). What is edited
// here shows at once and is sent a moment later, one post at a time; what the room says, this page's own come back among it, is laid into
// the document in the room's order (wasm/clay-doc: `hear`), then into the editor's rows (the store's `takeTheirs`), so an undo here takes
// back this person's work and nobody else's. Refused, an edit is taken out again and kept as a draft. Cut off, the page goes on, and what
// was made meanwhile goes up thing by thing when the room is there again. The room saves the project: there is no Save.
import { create } from 'zustand';
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { editing } from '../../data/editFile';
import { project } from '../../data/project';
import { platform } from '../../platform';
import { accraModules, type AccraModule } from '../accra';
import { host } from '../host';
import { applyLayout, saveLayout } from '../layout';

export type Role = 'viewer' | 'builder' | 'admin' | 'owner';
export interface Person { id: string; name: string; role: Role; here: boolean; seen: number }
export interface Claim { key: string; holder: string | null; number: number; since: number }
interface Changed { path: (string | { by: string; id: string | number })[]; was?: unknown; now?: unknown }
export interface Waiting { id: number; by: string; label: string; at: number; waits: string[]; changes: Changed[] }
export interface No { no: string; key: string; by: string }
export interface Draft { id: number; label: string; at: number; why: No; changes: Changed[] }
export interface Note { at: number; who: string; did: string; key: string; other: string | null }
/** where somebody looks from, which way, and what they have picked */
export interface At { p: [number, number, number]; yaw: number; pitch: number; sel: string[] }
interface Whole { run: string; n: number; me: string; world: object; people: Person[]; claims: Claim[]; proposals: Waiting[] }
type Told = { n: number; edit?: { by: string; step: number; label: string; changes: Changed[] }; claim?: Claim; person?: Person; gone?: string; proposal?: Waiting; settled?: number };

interface RoomState {
  /** can: this project can be worked on together here. on: it is */
  can: boolean; on: boolean;
  link: 'live' | 'away' | 'out';
  me: string;
  people: Record<string, Person>; claims: Record<string, Claim>; waiting: Waiting[]; at: Record<string, At>;
  /** edits refused here since the page opened, not looked at yet */
  refused: number;
  /** something of this page's is not in the room yet */
  sending: boolean;
}
export const useRoom = create<RoomState>(() => ({ can: false, on: false, link: 'away', me: '', people: {}, claims: {}, waiting: [], at: {}, refused: 0, sending: false }));
const set = useRoom.setState, get = useRoom.getState, say = (t: string): void => useEditor.getState().setStatus(t);
export const nameOf = (id: string | null): string => (id === null ? 'nobody' : id === get().me ? 'you' : id === 'file' ? 'the file' : get().people[id]?.name ?? 'somebody who has left');
export const myRole = (): Role => get().people[get().me]?.role ?? 'owner';

// ---- the room asked
export class Refused extends Error { constructor(readonly why: No) { super(sayNo(why)); } }
const at = (): string => `/__live/${project().id}`;
export async function ask<T = Record<string, unknown>>(op: string, more: object = {}): Promise<T> {
  const r = await fetch(`${at()}/do`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, ...more }) });
  if (r.ok) return await r.json() as T;
  // (the machine the project is on is out of reach: as if nobody had answered)
  if (r.status === 502) throw new TypeError(await r.text());
  const t = await r.text();
  if (r.status === 409 && t.startsWith('{')) throw new Refused(JSON.parse(t) as No);
  throw new Error(t || `the room said ${r.status}`);
}

/** what is held, as a person would say it */
export function thingOf(key: string): string {
  const i = key.indexOf(':'), kind = key.slice(0, i), id = key.slice(i + 1), all = useEditor.getState().entities;
  if (kind === 'block') { const [a, b] = id.split(',').map(Number), f = host().frame; return `block ${a - (f.chunksX - 1) / 2}, ${b - (f.chunksY - 1) / 2}`; }
  if (kind === 'all') return 'the order of a list';
  return all[id]?.name ?? Object.values(all).find((e) => e.id.endsWith(`:${id}`))?.name ?? (kind === 'proposal' ? 'a change' : `${kind} ${id}`);
}
export function sayNo(w: No): string {
  switch (w.no) {
    case 'held': return `${nameOf(w.by)} has ${thingOf(w.key)}`;
    case 'late': return `${thingOf(w.key)} changed hands before this reached it`;
    case 'may not': return myRole() === 'viewer' ? 'you can look, and not change anything' : 'that is not yours to do';
    case 'sent back': return `${nameOf(w.by)} sent it back`;
    case 'not held': return `nobody has ${thingOf(w.key)}`;
    case 'not there': return 'it is not there any more';
    default: return 'the project cannot take it';
  }
}

// ---- the rows and the document
const copy = () => host().worldEdits.file.copy!;
/** every module's rows into the document, as a Save puts them */
function write(): void { for (const m of accraModules()) m.save?.(); saveLayout(useEditor.getState().entities); host().worldEdits.file.tell(); }
/** the rows the world gives, each with the module it is of */
function rows(): { all: Record<string, EntityBase>; by: Map<AccraModule, string[]> } {
  const all: Record<string, EntityBase> = {}, by = new Map<AccraModule, string[]>();
  for (const m of [...accraModules()].reverse()) { const l = (m.rows ?? m.seed)?.() ?? []; by.set(m, l.map((e) => e.id)); for (const e of [...l].reverse()) all[e.id] = e; }
  applyLayout(all);
  return { all, by };
}
const eq = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
/** the document changed by `f`, and what that changes in the rows. Only what differs between the world before and after goes into a row:
 *  a number this page has finer than the file keeps is not somebody else's change */
function lay(f: () => void): void {
  write();
  const was = rows().all;
  f();
  host().worldEdits.laid();
  const now = rows(), mine = copy().mine(), have = useEditor.getState().entities, theirs: Record<string, EntityBase | null> = {};
  for (const id of new Set([...Object.keys(was), ...Object.keys(now.all)])) {
    const a = was[id], b = now.all[id], cur = have[id];
    if (!b) { if (cur) theirs[id] = null; continue; }
    if (!a || !cur) { if (!a || !eq(a, b)) theirs[id] = b; continue; }
    if (eq(a, b)) continue;
    const row = { ...cur, data: { ...cur.data } } as EntityBase & Record<string, unknown>;
    for (const k of Object.keys({ ...a, ...b }) as (keyof EntityBase)[]) if (k !== 'data' && !eq(a[k], b[k])) (row as Record<string, unknown>)[k] = b[k];
    for (const k of Object.keys({ ...a.data, ...b.data })) if (!eq(a.data[k], b.data[k])) { if (k in b.data) row.data[k] = b.data[k]; else delete row.data[k]; }
    theirs[id] = row;
  }
  if (Object.keys(theirs).length) useEditor.getState().takeTheirs(theirs);
  for (const [m, ids] of now.by) m.laid?.(ids);
  // (what the rows write another way than whoever made the change is not an edit of this page's)
  write();
  copy().quiet(mine);
}

// ---- news
let run = '', n = 0, news: EventSource | null = null, tries = 0;
/** a post on its way; the number the room gave this page's last edit, until it is heard back */
let posting = false, own = 0, held = false;
/** cut off: the numbers of what was held then, and the changes made since, which go up one by one */
let under: Record<string, number> | null = null, apart = false;
const heard: (['whole', Whole] | ['told', Told])[] = [];

function listen(): void {
  news?.close();
  const es = news = new EventSource(`${at()}/news?run=${run}&after=${n}`);
  es.addEventListener('whole', (e) => { heard.push(['whole', JSON.parse((e as MessageEvent<string>).data) as Whole]); drain(); });
  es.addEventListener('told', (e) => { heard.push(['told', JSON.parse((e as MessageEvent<string>).data) as Told]); drain(); });
  es.addEventListener('out', () => out());
  es.addEventListener('at', (e) => { const d = JSON.parse((e as MessageEvent<string>).data) as { who: string; at: At }; set((s) => ({ at: { ...s.at, [d.who]: d.at } })); });
  es.onopen = () => {
    tries = 0;
    if (get().link === 'live') return;
    apart = under !== null;
    set({ link: 'live' });
    if (run) say('Connected again'); soon();
  };
  es.onerror = () => {
    es.close();
    if (news !== es || get().link === 'out') return;
    if (get().link === 'live') { under = numbers(); set({ link: 'away', at: {} }); say('Cut off from the others. Go on: what you make goes up when they are back'); }
    // (sent away, or only out of reach?)
    if (++tries % 3 === 0) void fetch(at()).then((r) => { if (r.status === 403) out(); }).catch(() => {});
    setTimeout(() => { if (news === es) listen(); }, Math.min(8000, 700 * tries));
  };
}
function out(): void { news?.close(); news = null; set({ link: 'out', at: {} }); say('You were taken out of this project. What you see is no longer saved'); }
const numbers = (): Record<string, number> => Object.fromEntries(Object.values(get().claims).filter((c) => c.holder === get().me).map((c) => [c.key, c.number]));

/** the news laid in, all there is at once: not while a post is on its way (its answer says which news is this page's own), nor in the middle of a drag */
function drain(): void {
  if (posting || held || !heard.length) return;
  const l = heard.splice(0), edits: (() => void)[] = [];
  let mine = 0, seen: Partial<RoomState> = {};
  const now = (): RoomState => ({ ...get(), ...seen });
  for (const [kind, d] of l) {
    if (kind === 'whole') {
      run = d.run; n = d.n; own = 0;
      edits.push(() => copy().whole(JSON.stringify(d.world)));
      seen = { ...seen, me: d.me, people: Object.fromEntries(d.people.map((p) => [p.id, p])), claims: Object.fromEntries(d.claims.map((c) => [c.key, c])), waiting: d.proposals };
      editing.by = d.me;
      continue;
    }
    if (d.n <= n) continue;
    n = d.n;
    if (d.edit) {
      const e = d.edit, me = d.n === own;
      if (me) { own = 0; mine++; }
      edits.push(() => copy().hear(JSON.stringify(e.by), e.step, JSON.stringify(e.label), JSON.stringify(e.changes), me));
    } else if (d.claim) { const c = { ...now().claims }; if (d.claim.holder === null) delete c[d.claim.key]; else c[d.claim.key] = d.claim; seen.claims = c; }
    else if (d.person) seen.people = { ...now().people, [d.person.id]: d.person };
    else if (d.gone) {
      if (d.gone === now().me) { out(); return; }
      const { [d.gone]: _, ...people } = now().people, { [d.gone]: _a, ...where } = now().at;
      seen.people = people; seen.at = where;
    } else if (d.proposal) seen.waiting = [...now().waiting, d.proposal];
    else if (d.settled !== undefined) seen.waiting = now().waiting.filter((w) => w.id !== d.settled);
  }
  for (const [id, p] of Object.entries(now().people)) if (!p.here && now().at[id]) { const { [id]: _, ...where } = now().at; seen.at = where; }
  // (only this page's own come back: nothing to show)
  if (mine === edits.length) { if (mine) write(); for (const f of edits) f(); } else lay(() => { for (const f of edits) f(); });
  set(seen);
  soon(0);
}

// ---- what is made here
let timer = 0, waitedFor: (() => void)[] = [];
export function soon(ms = 200): void { clearTimeout(timer); timer = window.setTimeout(() => void send(), ms); }
async function send(): Promise<void> {
  if (heard.length) drain();
  if (!get().on || get().link === 'out') return;
  if (posting || own || held || get().link !== 'live' || !run) { if (useEditor.getState().dirty) set({ sending: true }); return; }
  const was = useEditor.getState().dirty;
  write();
  const all = JSON.parse(copy().mine()) as Changed[], l = apart ? all.slice(0, 1) : all;
  const done = (): void => useEditor.setState((s) => ({ dirty: Math.max(0, s.dirty - was) }));
  if (!l.length) { under = null; apart = false; done(); set({ sending: false }); for (const f of waitedFor.splice(0)) f(); return; }
  posting = true;
  set({ sending: true });
  let back = '';
  try {
    const a = await ask<{ n?: number; waits?: number; on?: string[] }>('edit', { step: editing.step, label: editing.label, changes: l, under: under ?? numbers() });
    if (a.n) own = a.n;
    if (a.waits) back = `Waiting for ${(a.on ?? []).map(nameOf).join(' and ')} to say yes: it goes into what they hold`;
    if (l.length === all.length) done();
  } catch (e) {
    if (e instanceof Refused) {
      back = `Not in: ${e.message}. It is in your drafts`;
      set((s) => ({ refused: s.refused + 1 }));
      if (l.length === all.length) done();
    } else {
      // (nobody there: the news says so in a moment, and it goes up after. Said no to in another way: it stays here, and is tried again with the next edit)
      posting = false;
      if (e instanceof TypeError) setTimeout(() => { if (get().link === 'live') soon(); }, 1500); else say(`Not sent: ${e instanceof Error ? e.message : String(e)}`);
      drain();
      return;
    }
  }
  posting = false;
  if (back) { lay(() => copy().back(JSON.stringify(l))); say(back); }
  if (heard.length) drain(); else if (!own) soon(0);
}
/** everything of this page's is in the room (a Save asked for) */
export function settled(): Promise<void> { return new Promise((ok) => { waitedFor.push(ok); soon(0); }); }

/** a draft made again, on the world as it now is */
export async function again(d: Draft): Promise<void> {
  const a = await ask<{ n?: number; waits?: number }>('edit', { step: ++editing.step, label: d.label, changes: d.changes.map(({ was: _, ...c }) => c) });
  await ask('drop', { id: d.id });
  say(a.waits ? 'It waits for a yes' : 'It is in');
}

// ---- where this person is
let told = '';
function where(): void {
  const s = get();
  if (s.link !== 'live' || document.hidden || !Object.values(s.people).some((p) => p.here && p.id !== s.me)) { told = ''; return; }
  const c = host().camera.position, r = (v: number): number => +v.toFixed(1), cam = host().cam;
  const now: At = { p: [r(c.x), r(c.y), r(c.z)], yaw: +cam.yaw.toFixed(2), pitch: +cam.pitch.toFixed(2), sel: useEditor.getState().selectedIds.slice(0, 20) }, t = JSON.stringify(now);
  if (t === told) return;
  told = t;
  void ask('at', { at: now }).catch(() => { told = ''; });
}

// ---- coming in
let wired = false;
/** into the room, with what this page has not saved */
export async function join(): Promise<void> {
  if (get().on) return;
  const file = host().worldEdits.file;
  if (!file.ready) throw new Error('the project has not been read yet');
  file.live = true;
  set({ on: true });
  if (!wired) {
    wired = true;
    useEditor.subscribe((s, was) => { if (s.dirty > was.dirty) { if (!get().sending) set({ sending: true }); soon(); } else if (s.entities !== was.entities && s.dirty) soon(); });
    addEventListener('pointerdown', () => { held = true; }, true);
    for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, () => { if (!held) return; held = false; setTimeout(() => { drain(); soon(); }, 0); }, true);
    setInterval(where, 300);
  }
  listen();
  await new Promise<void>((ok) => { const stop = useRoom.subscribe((s) => { if (s.me) { stop(); ok(); } }); if (get().me) { stop(); ok(); } });
  const name = localStorage.getItem('clay.name');
  if (get().me === 'owner' && name && name !== get().people.owner?.name) void ask('name', { name }).catch(() => {});
}
/** as a project opens: one that others were invited to is worked on together from the start */
export async function startRoom(): Promise<void> {
  if (!project().id || !(await platform()).can.live) return;
  const r = await fetch(at(), { cache: 'no-store' }).catch(() => null);
  if (!r?.ok) return;
  set({ can: true });
  if ((await r.json() as { together: boolean }).together) await join();
}
