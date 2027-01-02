// The prefabs in the editor (docs/research/prefabs): the masters are kept on one row ("Prefabs", `data.masters`), each copy is a row of its own
// with its differences on it, so a step back, a Save and working together have them as they have everything else. A copy's pieces are rows only
// while it is open: one copy at a time, either for itself (what is done to a piece is this copy's own) or for the prefab (it is done to the
// master, and every copy follows). What was done is read off the rows after each change (`settle`), whatever it was and whoever did it: no pane,
// gizmo or script has to know that it is working on a piece.
import { create } from 'zustand';
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { descendantIdsOf, localTransformUnder, topmostOf } from '@sculptor/state/sceneGraph';
import { entity, moduleOf, shown, worldOf } from '../accra';
import { host } from '../host';
import { GAME, hooksNow } from '../scripts/hooks';
import type { Hook } from '../../data/worldEdits';
import { copyIdOf, hookKey, isPiece, localTo, wayOf, type CopyRec, type Differs, type ListId, type Piece, type PrefabRec, type Rec, type Setting } from '../../prefab/lay';
import { listOf, piecer, PIECERS } from './piecers';

export const GROUP = 'prefabs';
type All = Record<string, EntityBase>;
type Masters = Record<string, PrefabRec>;
export const isCopy = (e: EntityBase): boolean => e.kind === 'prefab';
const all = (): All => useEditor.getState().entities;
const say = (t: string): void => useEditor.getState().setStatus(t);
export const mastersOf = (a: All = all()): Masters => (a[GROUP]?.data.masters as Masters | undefined) ?? {};
const idOf = (e: EntityBase): string => (e.id.startsWith('copy:') ? e.id.slice(5) : e.id);
const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);
const n = (v: number, p: number): number => +v.toFixed(p) || 0;

/** the copy that is open, and whether what is done in it is the prefab's */
export const usePrefabs = create<{ open: string | null; master: boolean }>(() => ({ open: null, master: false }));
const openRow = (a: All = all()): EntityBase | undefined => { const id = usePrefabs.getState().open; return id ? a[id] : undefined; };

// ------------------------------------------------------------------ a copy's row and its record
export function copyOf(e: EntityBase): CopyRec {
  const w = worldOf(e), d = e.data as Differs & { prefab?: string; dz?: number }, x = n(w.x, 2), y = n(-w.z, 2), prefab = String(d.prefab);
  const own = <K extends keyof Differs>(k: K): Partial<Differs> => { const v = d[k]; return v && (Array.isArray(v) ? v.length : Object.keys(v).length) ? { [k]: v } : {}; };
  return { id: idOf(e), prefab, ...(e.name !== mastersOf()[prefab]?.name && { name: e.name }), x, y, dz: n(Number(d.dz ?? 0), 2), g: n(host().terrain.heightAt(x, y), 2),
    turn: n(w.rotationY, 4), size: n(e.scale[0], 3), ...own('set'), ...own('changes'), ...own('removed'), ...own('added'), ...(!shown(e) && { hidden: true }) };
}
export function copyRow(r: CopyRec): EntityBase {
  const s = r.size || 1;
  return entity({ id: `copy:${r.id}`, name: r.name ?? mastersOf()[r.prefab]?.name ?? r.prefab, kind: 'prefab', parentId: GROUP, visible: !r.hidden,
    position: [r.x, host().terrain.heightAt(r.x, r.y) + (r.dz ?? 0), -r.y], rotation: [0, r.turn ?? 0, 0], scale: [s, s, s],
    data: { prefab: r.prefab, dz: r.dz ?? 0, ...(r.set && { set: r.set }), ...(r.changes && { changes: r.changes }), ...(r.removed && { removed: r.removed }), ...(r.added && { added: r.added }) } });
}
piecer('copies', { is: isCopy, rec: copyOf, row: (r: CopyRec) => copyRow(r), key: (id) => `copy:${id}`, relay: () => {} });
/** the copies that stand in the world on their own (not those within others, which are rows only while those are open) */
export const copiesOf = (prefab?: string, a: All = all()): EntityBase[] => Object.values(a).filter((e) => isCopy(e) && !isPiece(idOf(e)) && (!prefab || e.data.prefab === prefab));
/** how many copies have this prefab in them, one within another counted */
export function usedBy(prefab: string): number {
  const m = mastersOf(), within = new Map<string, boolean>(), has = (k: string, deep = 0): boolean => {
    if (k === prefab) return true;
    const was = within.get(k);
    if (was !== undefined || deep > 8) return !!was;
    const p = m[k], v = !!p && ((!!p.base && has(p.base, deep + 1)) || (p.pieces ?? []).some((x) => x.list === 'copies' && has(String(x.rec.prefab), deep + 1)));
    within.set(k, v);
    return v;
  };
  return copiesOf().filter((e) => has(String(e.data.prefab))).length;
}

// ------------------------------------------------------------------ changes to a master, and to what a copy has of its own
type Fields = Record<string, unknown>;
const merged = (was: Fields | undefined, more: Fields): Fields => ({ ...was, ...more });
const patched = (r: Fields, p: Fields): Fields => { const out = { ...r }; for (const [k, v] of Object.entries(p)) if (v === null) delete out[k]; else out[k] = v; return out; };
/** fields of the piece that `way` leads to, set in the master: in the piece, or (a piece of its base, or of a prefab within it) as its own difference from that */
function withPatch(m: PrefabRec, way: string, p: Fields): PrefabRec {
  const [first, rest] = way.includes('~') ? [way.slice(0, way.indexOf('~')), way.slice(way.indexOf('~') + 1)] : [way, ''], at = m.pieces.findIndex((x) => x.id === first);
  if (at < 0) return { ...m, changes: { ...m.changes, [way]: merged(m.changes?.[way], p) } };
  const x = m.pieces[at], ch = (x.rec.changes as Differs['changes']) ?? {};
  const rec = rest ? { ...x.rec, changes: { ...ch, [rest]: merged(ch[rest], p) } } : patched(x.rec, p);
  return { ...m, pieces: m.pieces.map((y, i) => (i === at ? { ...y, rec } : y)),
    // (a setting's own value goes with the field it sets)
    ...(m.settings && { settings: m.settings.map((s) => { for (const [piece, path] of s.to) if (piece === way) { const v = valueAt(p, path); if (v !== undefined) return { ...s, def: v }; } return s; }) }) };
}
function withoutPiece(m: PrefabRec, way: string): PrefabRec {
  const [first, rest] = way.includes('~') ? [way.slice(0, way.indexOf('~')), way.slice(way.indexOf('~') + 1)] : [way, ''], x = m.pieces.find((y) => y.id === first);
  const settings = m.settings?.map((s) => ({ ...s, to: s.to.filter(([p]) => p !== way) })).filter((s) => s.to.length);
  const rid = (o: PrefabRec): PrefabRec => ({ ...o, ...(m.settings && { settings }) });
  if (!x) return rid({ ...m, removed: [...m.removed ?? [], way] });
  if (rest) return rid({ ...m, pieces: m.pieces.map((y) => (y === x ? { ...y, rec: { ...y.rec, removed: [...(y.rec.removed as string[] | undefined) ?? [], rest] } } : y)) });
  return rid({ ...m, pieces: m.pieces.filter((y) => y !== x) });
}
export function valueAt(r: unknown, path: string): unknown { let v = r; for (const k of path.split('.')) { if (v === null || typeof v !== 'object') return undefined; v = (v as Fields)[k]; } return v; }
const lean = (d: Fields): Fields => Object.fromEntries(Object.entries(d).filter(([k, v]) => !(['set', 'changes', 'removed', 'added'].includes(k) && (!v || !(Array.isArray(v) ? v.length : Object.keys(v as object).length)))));
const fresh = (): string => `p${Math.random().toString(36).slice(2, 8)}`;

// ------------------------------------------------------------------ the rows and what they say
/** rows taken out of the open copy by a person: a row that is only missing (an undo) is put back */
const taken = new Set<string>();
/** what each piece's row was made of, and the row as it was last looked at */
const built = new Map<string, string>(), seen = new Map<string, EntityBase>(), hooked = new Map<string, string>();
let due = false, settling = false;
export function soon(): void { if (due) return; due = true; queueMicrotask(() => { due = false; settle(); }); }

function recOf(list: ListId | 'copies', e: EntityBase): Fields {
  const r = { ...PIECERS.get(list)!.rec(e) } as Fields, key = hookKey(list, String(r.id)), h = key ? hooksNow()[key] : undefined;
  return h?.on.length ? { ...r, hook: { on: h.on } } : r;
}
/** what was done to the open copy's pieces since the last look, put where it belongs */
function capture(a: All, row: EntityBase): All {
  const { master } = usePrefabs.getState(), L = host().worldEdits.laying, prefab = String(row.data.prefab), masters = mastersOf(a);
  let m = masters[prefab], c = copyOf(row), sel: string[] | null = null;
  const was = { m, c }, out = { ...a };
  const own = (way: string, p: Fields | null): void => { const { [way]: _, ...rest } = c.changes ?? {}; c = { ...c, changes: p && Object.keys(p).length ? { ...rest, [way]: p } : rest }; };
  for (const id of taken) {
    if (out[id]) continue;
    const list = [...PIECERS].find(([, p]) => id.startsWith(p.key(`${c.id}~`)));
    if (!list) continue;
    const way = id.slice(list[1].key(`${c.id}~`).length);
    if (c.added?.some((x) => x.id === way)) c = { ...c, added: c.added.filter((x) => x.id !== way) };
    else if (master) m = withoutPiece(m, way); else c = { ...c, removed: [...c.removed ?? [], way] };
    own(way, null);
  }
  taken.clear();
  const kids = descendantIdsOf(row.id, a).map((id) => a[id]), rows: [EntityBase, ListId | 'copies'][] = [];
  for (const e of kids) {
    const list = listOf(e);
    if (!list) continue;
    if (!isPiece(e.id)) {
      // (put in by a person: a duplicate of a piece, or a row filed in it)
      if (e.parentId !== row.id) { delete out[e.id]; continue; }
      const rec = recOf(list, e), id = fresh();
      if (list === 'copies' && L.loops(prefab, String(rec.prefab))) { say(`${e.name} cannot go into ${row.name}: one would be within itself`); out[e.id] = { ...e, parentId: GROUP }; continue; }
      const p: Piece = { id, list, rec: localTo(c, list, rec) };
      if (master) m = { ...m, pieces: [...m.pieces, p] }; else c = { ...c, added: [...c.added ?? [], p] };
      for (const k of [e.id, ...descendantIdsOf(e.id, a)]) delete out[k];
      if (useEditor.getState().selectedIds.includes(e.id)) (sel ??= []).push(PIECERS.get(list)!.key(`${c.id}~${id}`));
      continue;
    }
    const key = hookKey(list, String((PIECERS.get(list)!.rec(e) as Rec).id)), h = key ? JSON.stringify(hooksNow()[key]?.on ?? null) : '';
    if (seen.get(e.id) === e && (hooked.get(e.id) ?? 'null') === (h || 'null')) continue;
    if (seen.has(e.id)) rows.push([e, list]);
    seen.set(e.id, e); hooked.set(e.id, h);
  }
  // (a prefab within it before its pieces: they are measured from it)
  const deep = (e: EntityBase): number => e.id.split('~').length * 2 - (isCopy(e) ? 1 : 0);
  for (const [e, list] of rows.sort((p, q) => deep(p[0]) - deep(q[0]))) {
    const rec = recOf(list, e), way = wayOf(String(rec.id)), had = c.changes?.[way], now = L.own(c, way, rec) ?? {};
    // (the ground's height is where it stands, not what it is)
    if (list === 'copies') delete now.g;
    if (same(now, had ?? {})) continue;
    if (!master) { own(way, now); continue; }
    const p = Object.fromEntries(Object.entries(now).filter(([k, v]) => !had || !(k in had) || !same(had[k], v)));
    const back = Object.keys(had ?? {}).filter((k) => !(k in now));
    if (Object.keys(p).length) m = withPatch(m, way, p);
    if (had) own(way, Object.fromEntries(Object.entries(had).filter(([k]) => !(k in p) && !back.includes(k))));
    // (set by name on this copy, and now in the prefab: the prefab's is what it has)
    for (const s of m.settings ?? []) if (c.set && s.key in c.set && s.to.some(([q, path]) => q === way && path.split('.')[0] in p)) { const { [s.key]: _, ...set } = c.set; c = { ...c, set }; }
  }
  if (c !== was.c) { const { set, changes, removed, added } = c; out[row.id] = { ...out[row.id], data: lean({ ...out[row.id].data, set, changes, removed, added }) }; }
  if (m !== was.m) out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: { ...masters, [prefab]: m } } };
  const gone = Object.keys(a).length !== Object.keys(out).length;
  if (c === was.c && m === was.m && !gone && !sel) return a;
  useEditor.setState((s) => ({ entities: out, selectedIds: sel ?? s.selectedIds.filter((id) => out[id]) }));
  return out;
}

/** a row and those it is filed in, one in another */
function pick(a: All, id: string | null): All { const out: All = {}; for (let k = id; k && a[k] && !out[k]; k = a[k].parentId) out[k] = a[k]; return out; }
/** the open copy's pieces as rows, as they are laid out now; a piece's row anywhere else is taken out */
function rowsFor(a: All, row: EntityBase | undefined): void {
  const out = { ...a }, want = new Set<string>(), off = new Set<ListId | 'copies'>(), g = { ...hooksNow() };
  let any = false, hooks = false;
  if (row) {
    const id = idOf(row), lists = host().worldEdits.laying.piecesOf(id), order = [...lists].sort(([p], [q]) => (p === 'copies' ? 0 : 1) - (q === 'copies' ? 0 : 1));
    for (const [list, recs] of order) for (const r of recs) {
      const P = PIECERS.get(list);
      if (!P) continue;
      const key = P.key(r.id), text = JSON.stringify(r), hk = hookKey(list, r.id);
      want.add(key);
      if (out[key] && built.get(key) === text) continue;
      const holder = `copy:${r.id.slice(0, r.id.lastIndexOf('~'))}`, parent = out[holder] ? holder : row.id;
      if (!(out[key] && seen.get(key) === out[key] && built.get(key) === '')) {
        const { hook: h, ...rec } = r as Rec & { hook?: Hook }, e = { ...P.row(rec as never), parentId: null }, t = localTransformUnder(e, parent, { ...pick(out, parent), [key]: e });
        out[key] = { ...e, parentId: parent, position: t.position, rotation: t.rotation };
        if (hk && !same(g[hk]?.on, h?.on)) { if (h) g[hk] = { ...h, name: e.name, kind: list === 'triggers' ? 'area' : e.kind }; else delete g[hk]; hooks = true; }
        hooked.set(key, JSON.stringify(h?.on ?? null));
        any = true;
      }
      built.set(key, text); seen.set(key, out[key]);
    }
  }
  for (const k of Object.keys(out)) {
    if (!isPiece(k) && !(out[k].parentId && isCopy(out[out[k].parentId!] ?? ({} as EntityBase)))) continue;
    if (want.has(k)) continue;
    const l = listOf(out[k]);
    if (l) off.add(l);
    delete out[k]; built.delete(k); seen.delete(k); hooked.delete(k); any = true;
  }
  for (const k of Object.keys(g)) if (isPiece(k) && !want.has(k)) { delete g[k]; hooks = true; }
  if (hooks && out[GAME]) { out[GAME] = { ...out[GAME], data: { ...out[GAME].data, hooks: Object.keys(g).length ? g : undefined } }; any = true; }
  if (!any) return;
  useEditor.setState((s) => ({ entities: out, ...(s.selectedIds.every((id) => out[id]) ? {} : { selectedIds: s.selectedIds.filter((id) => out[id]) }) }));
  // (rows gone, their things are the copy's again)
  for (const l of off) PIECERS.get(l)?.relay();
}

/** the rows, the world and what is drawn of them brought together: after any change to any of them */
export function settle(): void {
  if (settling) return;
  settling = true;
  try {
    let a = all();
    if (!a[GROUP]) return;
    const row = openRow(a);
    if (usePrefabs.getState().open && !row) { usePrefabs.setState({ open: null }); forget(); }
    if (row && mastersOf(a)[String(row.data.prefab)]) a = capture(a, row);
    write();
    rowsFor(all(), openRow());
  } finally { settling = false; }
}
function forget(): void { built.clear(); seen.clear(); hooked.clear(); taken.clear(); }
/** the masters and the copies into the world */
export function write(): void {
  // (in the order their seed lists them: ../accra.ts seededRows)
  host().worldEdits.copiesAre(mastersOf(), copiesOf().reverse().map(copyOf));
}

let wired = false;
export function wirePrefabs(): void {
  if (wired) return;
  wired = true;
  host().worldEdits.onLaid = (lists) => { for (const l of lists) PIECERS.get(l)?.relay(); };
  useEditor.subscribe((s, was) => {
    if (s.entities === was.entities || settling) return;
    if (usePrefabs.getState().open || s.past.length < was.past.length || s.future.length < was.future.length) soon();
  });
  useEditor.subscribe((s, was) => { if (was.editing && !s.editing) closeCopy(); });
}

// ------------------------------------------------------------------ what a person does
export function openCopy(id: string, master: boolean): void {
  const e = all()[id];
  if (!e || !isCopy(e)) return;
  // (one within another: the outermost is the one that opens)
  const top = isPiece(idOf(e)) ? `copy:${copyIdOf(idOf(e))}` : id, at = all()[top] ? top : id;
  if (usePrefabs.getState().open !== at) { settle(); forget(); }
  usePrefabs.setState({ open: at, master });
  settle();
}
export function closeCopy(): void {
  const { open } = usePrefabs.getState();
  if (!open) return;
  settle();
  usePrefabs.setState({ open: null }); forget();
  settle();
  if (all()[open]) useEditor.getState().select([open]);
}
/** the Delete's say: pieces of the open copy are taken out of it, and that is remembered */
export function removing(ids: string[]): string[] { for (const id of ids) if (isPiece(id)) taken.add(id); if (ids.some(isPiece)) soon(); return ids; }
/** may a row be filed there (null: not for this to say) */
export function mayFile(e: EntityBase, parent: EntityBase | null): boolean | null {
  if (isPiece(e.id)) { say(`${e.name} is a piece of ${openRow()?.name ?? 'a copy'}: Detach makes it a thing of its own`); return false; }
  if (!parent || !isCopy(parent)) return null;
  if (parent.id !== usePrefabs.getState().open) { say(`Open ${parent.name} first: then things can be put into it`); return false; }
  return listOf(e) !== null;
}

/** what of the picked rows can go into a prefab, groups opened up */
function pickable(ids: readonly string[]): EntityBase[] {
  const a = all(), out: EntityBase[] = [], add = (id: string): void => {
    const e = a[id];
    if (!e || isPiece(e.id)) return;
    if (e.kind === 'group') { for (const k of Object.values(a)) if (k.parentId === id) add(k.id); return; }
    if (listOf(e)) out.push(e);
  };
  for (const id of topmostOf(ids, a)) add(id);
  return out;
}
export const canMake = (ids: readonly string[]): number => pickable(ids).length;
const spot = (r: Fields): [number, number] => { const ring = r.ring as [number, number][] | undefined, at = r.at_m as number[] | undefined;
  return ring ? [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length] : at ? [at[0], at[1]] : [Number(r.x), Number(r.y)]; };
function named(want: string, m = mastersOf()): string { const had = new Set(Object.values(m).map((x) => x.name)); let t = want, i = 2; while (had.has(t)) t = `${want} ${i++}`; return t; }
const slug = (t: string, m: Masters): string => { const b = t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'prefab'; let k = b; while (m[k]) k = `${b}-${Math.random().toString(36).slice(2, 5)}`; return k; };

/** the things picked made one prefab, and they its first copy, where they stand */
export function makePrefab(ids: readonly string[], name?: string): string | null {
  const l = pickable(ids);
  if (!l.length) { say('Pick models, lights, areas, effects, sounds or texts first: those can be a prefab'); return null; }
  closeCopy();
  const recs = l.map((e) => { const list = listOf(e)!; return { e, list, rec: recOf(list, e) }; }), at = recs.map((r) => spot(r.rec));
  const mid = (i: 0 | 1): number => n((Math.min(...at.map((p) => p[i])) + Math.max(...at.map((p) => p[i]))) / 2, 2), x = mid(0), y = mid(1);
  const a = all(), masters = mastersOf(a), groups = topmostOf(ids, a).map((id) => a[id]).filter((e) => e.kind === 'group' && !e.data.undeletable);
  const title = named(name ?? (groups.length === 1 ? groups[0].name : l.length === 1 ? l[0].name : 'Prefab'), masters), prefab = slug(title, masters), id = nextId('prefab');
  const c: CopyRec = { id, prefab, x, y, dz: 0, g: n(host().terrain.heightAt(x, y), 2), turn: 0, size: 1 };
  const pieces = recs.map(({ e, list, rec }): Piece => ({ id: fresh(), list, rec: { ...(list === 'assets' || list === 'copies' ? {} : { name: e.name }), ...localTo(c, list, rec) } }));
  const st = useEditor.getState();
  st.pushHistory(`Make ${title} a prefab`);
  useEditor.setState((s) => {
    const out = { ...s.entities }, kill = new Set([...l.map((e) => e.id), ...groups.map((g) => g.id)]), hooks = { ...hooksNow() };
    for (const k of kill) { delete out[k]; if (hooks[k]) delete hooks[k]; }
    if (out[GAME] && !same(hooks, hooksNow())) out[GAME] = { ...out[GAME], data: { ...out[GAME].data, hooks: Object.keys(hooks).length ? hooks : undefined } };
    const made = { ...masters, [prefab]: { name: title, pieces } };
    out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: made } };
    const row = { ...copyRow(c), name: title };
    out[row.id] = row;
    return { entities: out, order: s.order.filter((k) => !kill.has(k)), selectedIds: [row.id] };
  });
  settle();
  say(`${title} is a prefab of ${pieces.length} pieces. Place more of it from Assets, Prefabs`);
  return prefab;
}
/** a variant: what the base has, and what this one has differently (`from`: what a copy has of its own goes into it, and the copy is of it) */
export function makeVariant(row: EntityBase): string | null {
  const c = copyOf(row), m = mastersOf(), base = m[c.prefab];
  if (!base) return null;
  closeCopy();
  const title = named(`${base.name} variant`), prefab = slug(title, m), { set, changes, removed, added } = c;
  step(`Make ${title}`, (out) => {
    out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: { ...m, [prefab]: { name: title, base: c.prefab, pieces: added ?? [], ...(set && { set }), ...(changes && { changes }), ...(removed && { removed }) } } } };
    out[row.id] = { ...row, name: title, data: { prefab, dz: row.data.dz } };
  });
  return prefab;
}
/** one step of the undo list: `f` changes the rows it is given */
function step(label: string | null, f: (out: All) => void, sel?: string[]): void {
  if (label) useEditor.getState().pushHistory(label);
  useEditor.setState((s) => { const out = { ...s.entities }; f(out); return { entities: out, selectedIds: sel ?? s.selectedIds.filter((id) => out[id]) }; });
  settle();
}
/** a copy placed at a point of the view */
export function placeCopy(prefab: string, point: readonly number[], turn = 0): string | null {
  const m = mastersOf()[prefab], x = n(point[0], 2), y = n(-point[2], 2), g = host().terrain.heightAt(x, y);
  if (!m) return null;
  const dz = point[1] - g > 0.05 ? n(point[1] - g, 2) : 0, e = copyRow({ id: nextId('prefab'), prefab, x, y, dz, g, turn, size: 1 });
  useEditor.getState().addEntities([e], [e.id], `Add ${m.name}`);
  return e.id;
}
export function setMaster(prefab: string, p: Partial<PrefabRec>, label: string | null): void {
  const m = mastersOf();
  step(label, (out) => { out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: { ...m, [prefab]: { ...m[prefab], ...p } } } };
    // (its copies that were called after it still are)
    if (p.name) for (const e of copiesOf(prefab, out)) if (e.name === m[prefab].name) out[e.id] = { ...e, name: p.name }; });
}
export function dropMaster(prefab: string): void {
  const m = mastersOf(), used = usedBy(prefab), in_ = Object.values(m).filter((x) => x.base === prefab || x.pieces.some((p) => p.list === 'copies' && p.rec.prefab === prefab)).map((x) => x.name);
  if (used || in_.length) { say(used ? `${m[prefab].name} stands in the world ${used === 1 ? 'once' : `${used} times`}: delete or detach those first` : `${m[prefab].name} is in ${in_.join(', ')}`); return; }
  step(`Delete prefab ${m[prefab].name}`, (out) => { const { [prefab]: _, ...rest } = m; out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: rest } }; });
}
/** what is set by name on a copy (undefined: as the prefab has it) */
export function setSetting(id: string, key: string, v: unknown, label: string | null): void {
  step(label, (out) => { const { [key]: _, ...rest } = (out[id].data.set as Fields | undefined) ?? {}; out[id] = { ...out[id], data: lean({ ...out[id].data, set: v === undefined ? rest : { ...rest, [key]: v } }) }; });
}
/** a copy's own changes put back: all, a piece's, or one field of it */
export function putBack(id: string, way?: string, field?: string): void {
  step('Put back as the prefab has it', (out) => {
    const { set, changes, removed, added, ...rest } = out[id].data as Differs & Fields;
    if (!way) { out[id] = { ...out[id], data: rest }; return; }
    const { [way]: had, ...others } = changes ?? {}, left = field ? Object.fromEntries(Object.entries(had ?? {}).filter(([k]) => k !== field)) : {};
    out[id] = { ...out[id], data: lean({ ...rest, set, changes: Object.keys(left).length ? { ...others, [way]: left } : others, removed: removed?.filter((k) => k !== way), added: added?.filter((p) => p.id !== way) }) };
  });
  // (the rows of an open one are made again from what it now is)
  if (usePrefabs.getState().open === id) { built.clear(); settle(); }
}
/** a copy's own changes given to its prefab: every copy has them, and this one has nothing of its own of them any more */
export function giveToPrefab(id: string, way?: string, field?: string): void {
  const row = all()[id], prefab = String(row.data.prefab), d = row.data as Differs & Fields;
  let m = mastersOf()[prefab];
  const ch = { ...d.changes };
  for (const [w, f] of Object.entries(ch)) {
    if (way && w !== way) continue;
    const p = field ? { [field]: f[field] } : f, left = Object.fromEntries(Object.entries(f).filter(([k]) => !(k in p)));
    m = withPatch(m, w, p);
    if (Object.keys(left).length) ch[w] = left; else delete ch[w];
  }
  const gone = (d.removed ?? []).filter((w) => !way || w === way), put = (d.added ?? []).filter((p) => !way || p.id === way);
  for (const w of gone) m = withoutPiece(m, w);
  if (put.length) m = { ...m, pieces: [...m.pieces, ...put] };
  step(`Give it to ${m.name}`, (out) => {
    out[id] = { ...row, data: lean({ ...d, changes: ch, removed: d.removed?.filter((w) => !gone.includes(w)), added: d.added?.filter((p) => !put.includes(p)) }) };
    out[GROUP] = { ...out[GROUP], data: { ...out[GROUP].data, masters: { ...mastersOf(), [prefab]: m } } };
  });
  if (usePrefabs.getState().open === id) { built.clear(); settle(); }
}
/** a copy made plain things of their own, where they stand; a prefab within it stays one */
export function detach(ids: readonly string[]): void {
  closeCopy();
  const rows = ids.map((id) => all()[id]).filter((e) => e && isCopy(e));
  if (!rows.length) return;
  const sel: string[] = [], L = host().worldEdits.laying, hooks = { ...hooksNow() };
  step(rows.length === 1 ? `Detach ${rows[0].name}` : `Detach ${rows.length} copies`, (out) => {
    for (const c of rows) {
      const made: EntityBase[] = [];
      for (const [list, recs] of L.piecesOf(idOf(c))) for (const r of recs) {
        if (wayOf(r.id).includes('~')) continue;
        const P = PIECERS.get(list)!, { hook: h, ...rec } = r as Rec & { hook?: Hook }, id = nextId(list === 'copies' ? 'prefab' : list === 'triggers' ? 'trigger' : list), e = P.row({ ...rec, id } as never), key = hookKey(list, id);
        if (h && key) hooks[key] = h;
        made.push(e);
      }
      delete out[c.id];
      const gid = nextId('group'), w = worldOf(c), g = entity({ id: gid, name: c.name, kind: 'group', position: [w.x, w.y, w.z] });
      const may = made.filter((e) => moduleOf(e)?.canReparent?.(e, g) ?? true);
      if (may.length > 1) { out[gid] = g; sel.push(gid); }
      for (const e of made) {
        if (may.length > 1 && may.includes(e)) { const t = localTransformUnder({ ...e, parentId: null }, gid, { [gid]: g, [e.id]: { ...e, parentId: null } }); out[e.id] = { ...e, parentId: gid, position: t.position, rotation: t.rotation }; } else { out[e.id] = e; sel.push(e.id); }
      }
    }
    if (out[GAME] && !same(hooks, hooksNow())) out[GAME] = { ...out[GAME], data: { ...out[GAME].data, hooks } };
  }, sel);
  useEditor.setState((s) => ({ order: [...new Set([...s.order, ...sel.filter((id) => s.entities[id] && !s.entities[id].parentId)])].filter((id) => s.entities[id]), selectedIds: sel }));
}

// ------------------------------------------------------------------ settings by name
/** the fields of a piece that can be set by name: each plain value in it, however deep, with the kind of control it takes */
export function fieldsOf(rec: Fields, at = '', out: { path: string; value: string | number | boolean }[] = []): typeof out {
  for (const [k, v] of Object.entries(rec)) {
    const path = at ? `${at}.${k}` : k;
    if (!at && ['id', 'hidden', 'g', 'changes', 'set', 'removed', 'added', 'prefab'].includes(k)) continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out.push({ path, value: v });
    else if (v && typeof v === 'object' && (!Array.isArray(v) || k === 'scripts')) fieldsOf(v as Fields, path, out);
  }
  return out;
}
export function addSetting(prefab: string, label: string, way: string, path: string, value: string | number | boolean): void {
  const m = mastersOf()[prefab], had = new Set((m.settings ?? []).map((s) => s.key));
  let key = slug(label, {}), i = 2;
  while (had.has(key)) key = `${slug(label, {})}-${i++}`;
  const s: Setting = { key, label, kind: typeof value === 'boolean' ? 'switch' : typeof value === 'number' ? 'number' : /^#[0-9a-f]{6}$/i.test(value) ? 'colour' : 'text', def: value, to: [[way, path]],
    ...(typeof value === 'number' && { min: value > 0 ? 0 : Math.min(-10, value * 3), max: value > 0 ? Math.max(1, value * 3) : 10, step: Number.isInteger(value) && Math.abs(value) > 10 ? 1 : 0.05 }) };
  setMaster(prefab, { settings: [...m.settings ?? [], s] }, `Setting ${label}`);
}
