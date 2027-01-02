// What is open to be written, and where: one group of tabs, or two beside or over each other where somebody splits them. Each shows its file as code, as a
// graph, or both (Kobina, 2 Jan 2027). Kept for each project in this
// browser. Which file is in hand is useScripts' `file` (./play.ts); this only says what stands in which view.
import { create } from 'zustand';
import { useCodeSet } from '../code/prefs';
import { project } from '../../data/project';

export type How = 'code' | 'graph' | 'both';
export interface View { tabs: string[]; on: string }
interface Views { views: View[]; /** the one in hand */ at: number; /** the first one's share of the room */ share: number; /** one over the other */ stacked: boolean; /** they scroll as one */ together: boolean; /** the code's share of a view that shows both */ inner: number; /** those not shown as code alone, each as its view and its file: one script may be code in one view and a graph in the other */ how: Record<string, 'graph' | 'both'> }
const KEY = (): string => `clay.scripttabs.${project().scripts}`, none = (): View => ({ tabs: [], on: '' });
/** good against what there is: two at most, none of them empty but the first, and each showing one it has */
function right(s: Views): Views {
  let views = s.views.slice(0, 2).map((v) => { const tabs = [...new Set(v.tabs)]; return { tabs, on: tabs.includes(v.on) ? v.on : tabs[0] ?? '' }; });
  let at = Math.min(Math.max(0, s.at), views.length - 1);
  if (views.length > 1 && views.some((v) => !v.tabs.length)) { const keep = views.findIndex((v) => v.tabs.length); views = keep < 0 ? [none()] : [views[keep]]; at = 0; }
  return { views: views.length ? views : [none()], at: Math.max(0, at), share: Math.min(0.85, Math.max(0.15, s.share || 0.5)), inner: Math.min(0.85, Math.max(0.15, s.inner || 0.5)), stacked: !!s.stacked, together: !!s.together, how: s.how ?? {} };
}
export const useViews = create<Views>(() => ({ views: [none()], at: 0, share: 0.5, inner: 0.5, stacked: false, together: false, how: {} }));
const get = useViews.getState;
function put(p: Partial<Views>): void {
  const s = right({ ...get(), ...p });
  useViews.setState(s);
  try { localStorage.setItem(KEY(), JSON.stringify(s)); } catch { /* private mode */ }
}
let read = '';
/** as they were left, of those files there still are */
export function broughtBack(files: readonly string[]): void {
  let s = get();
  if (read !== KEY()) {
    read = KEY();
    try { const k = JSON.parse(localStorage.getItem(KEY()) ?? 'null') as Views | null; if (k && Array.isArray(k.views) && k.views.every((v) => Array.isArray(v?.tabs))) s = get().views.some((v) => v.tabs.length) ? s : { ...get(), ...k, at: Number(k.at) || 0 }; } catch { /* none kept */ }
  }
  put({ ...s, views: s.views.map((v) => ({ on: v.on, tabs: v.tabs.filter((f) => files.includes(f)) })) });
}
export const inHand = (): string => { const s = get(); return s.views[s.at].on; };
const edit = (at: number, f: (v: View) => View): View[] => get().views.map((v, i) => (i === at ? f(v) : v));
export const take = (at: number): void => { if (get().at !== at && get().views[at]) put({ at }); };
/** when each was last in front, and which have changes not saved (./play.ts says) */
const last = new Map<string, number>(); let turn = 0, unsaved = (_: string): boolean => false;
export const askUnsaved = (f: (file: string) => boolean): void => { unsaved = f; };
/** a file in front: in the view in hand, or in the other where it is open there and not here */
export function show(file: string): void {
  if (!file) return;
  const s = get(), other = s.views.findIndex((v) => v.tabs.includes(file)), at = s.views[s.at].tabs.includes(file) || other < 0 ? s.at : other;
  const { opens, most } = useCodeSet.getState().tabs; last.set(file, ++turn);
  put({ at, views: edit(at, (v) => { if (v.tabs.includes(file)) return { ...v, on: file }; const i = opens === 'end' ? v.tabs.length : v.tabs.indexOf(v.on) + 1, tabs = [...v.tabs.slice(0, i), file, ...v.tabs.slice(i)];
    // (more than there is to be: the one longest not looked at goes, but never one with changes not saved)
    while (most && tabs.length > most) { const old = tabs.filter((f) => f !== file && !unsaved(f)).sort((a, b) => (last.get(a) ?? 0) - (last.get(b) ?? 0))[0]; if (!old) break; tabs.splice(tabs.indexOf(old), 1); }
    return { on: file, tabs }; }) });
}
/** closed in one view: the next beside it comes forward; the last one takes the view with it */
export function shut(at: number, files: readonly string[]): void {
  put({ views: edit(at, (v) => { const i = v.tabs.indexOf(v.on), tabs = v.tabs.filter((f) => !files.includes(f)), right = v.tabs.slice(i + 1).find((f) => tabs.includes(f)), left = v.tabs.slice(0, i).reverse().find((f) => tabs.includes(f)), next = useCodeSet.getState().tabs.then === 'left' ? left ?? right : right ?? left; return { tabs, on: tabs.includes(v.on) ? v.on : next ?? '' }; }) });
}
/** from one view to a place in another (`to` past the last: a second one is made), or along its own row */
export function move(file: string, from: number, to: number, before: string | null = null, copy = false): void {
  const s = get(), views = s.views.map((v) => ({ ...v, tabs: [...v.tabs] }));
  if (before === file || to > 1 || (!copy && from !== to && !views[to] && views[from].tabs.length < 2)) return;
  if (!copy || from === to) { const v = views[from], i = v.tabs.indexOf(file); v.tabs.splice(i, 1); if (v.on === file && from !== to) v.on = v.tabs[Math.min(i, v.tabs.length - 1)] ?? ''; }
  const v = views[to] ??= none();
  if (!v.tabs.includes(file)) { const i = before ? v.tabs.indexOf(before) : -1; v.tabs.splice(i < 0 ? v.tabs.length : i, 0, file); }
  v.on = file;
  put({ views, at: to });
}
/** the file in hand beside itself, or beside what else is open */
export function split(file: string, from: number, stacked?: boolean): void { if (get().views.length < 2) put({ stacked: stacked ?? useCodeSet.getState().tabs.split === 'down' }); move(file, from, from ? 0 : 1, null, true); }
/** one group again, with the tabs of both */
export function unsplit(): void { const { views, at } = get(); if (views.length > 1) put({ views: [{ tabs: [...new Set(views.flatMap((v) => v.tabs))], on: views[at].on }], at: 0, how: Object.fromEntries(Object.entries(get().how).flatMap(([k, h]) => (k[0] === String(at) || !views[at].tabs.includes(k.slice(2)) ? [[`0 ${k.slice(2)}`, h] as const] : []))) }); }
export const turned = (): void => put({ stacked: !get().stacked });
export const synced = (): void => put({ together: !get().together });
export const innerShared = (inner: number): void => put({ inner });
export const shared = (share: number): void => put({ share });
/** a graph is drawn of JavaScript only (./graph) */
export const hasGraph = (file: string): boolean => file.endsWith('.js');
export const howOf = (s: Views, at: number, file: string): How => (hasGraph(file) ? s.how[`${at} ${file}`] ?? 'code' : 'code');
export function setHow(at: number, file: string, as: How): void { const { [`${at} ${file}`]: _, ...how } = get().how; put({ how: as === 'code' ? how : { ...how, [`${at} ${file}`]: as } }); }
/** some have other names now */
export const calledNow = (went: ReadonlyMap<string, string>): void => put({ how: Object.fromEntries(Object.entries(get().how).map(([k, h]) => [`${k[0]} ${went.get(k.slice(2)) ?? k.slice(2)}`, h])), views: get().views.map((v) => ({ on: went.get(v.on) ?? v.on, tabs: v.tabs.map((f) => went.get(f) ?? f) })) });
