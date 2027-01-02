// What is open to be written, and where: one view of the code or two beside each other, each with tabs of its own. Kept for each project in this
// browser. Which file is in hand is useScripts' `file` (./play.ts); this only says what stands in which view.
import { create } from 'zustand';
import { project } from '../../data/project';

export interface View { tabs: string[]; on: string }
interface Views { views: View[]; /** the one in hand */ at: number; /** the first one's share of the width */ share: number; /** those drawn as a graph, each as its view and its file: one script may stand as code in one view and as a graph in the other */ graph: Record<string, true> }
const KEY = (): string => `clay.scripttabs.${project().scripts}`, none = (): View => ({ tabs: [], on: '' });
/** good against what there is: two at most, none of them empty but the first, and each showing one it has */
function right(s: Views): Views {
  let views = s.views.slice(0, 2).map((v) => { const tabs = [...new Set(v.tabs)]; return { tabs, on: tabs.includes(v.on) ? v.on : tabs[0] ?? '' }; });
  let at = Math.min(Math.max(0, s.at), views.length - 1);
  if (views.length > 1 && views.some((v) => !v.tabs.length)) { const keep = views.findIndex((v) => v.tabs.length); views = keep < 0 ? [none()] : [views[keep]]; at = 0; }
  return { views: views.length ? views : [none()], at: Math.max(0, at), share: Math.min(0.85, Math.max(0.15, s.share || 0.5)), graph: s.graph ?? {} };
}
export const useViews = create<Views>(() => ({ views: [none()], at: 0, share: 0.5, graph: {} }));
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
    try { const k = JSON.parse(localStorage.getItem(KEY()) ?? 'null') as Views | null; if (k && Array.isArray(k.views) && k.views.every((v) => Array.isArray(v?.tabs))) s = get().views.some((v) => v.tabs.length) ? s : { ...k, at: Number(k.at) || 0 }; } catch { /* none kept */ }
  }
  put({ ...s, views: s.views.map((v) => ({ on: v.on, tabs: v.tabs.filter((f) => files.includes(f)) })) });
}
export const inHand = (): string => { const s = get(); return s.views[s.at].on; };
const edit = (at: number, f: (v: View) => View): View[] => get().views.map((v, i) => (i === at ? f(v) : v));
export const take = (at: number): void => { if (get().at !== at && get().views[at]) put({ at }); };
/** a file in front: in the view in hand, or in the other where it is open there and not here */
export function show(file: string): void {
  if (!file) return;
  const s = get(), other = s.views.findIndex((v) => v.tabs.includes(file)), at = s.views[s.at].tabs.includes(file) || other < 0 ? s.at : other;
  put({ at, views: edit(at, (v) => ({ on: file, tabs: v.tabs.includes(file) ? v.tabs : [...v.tabs.slice(0, v.tabs.indexOf(v.on) + 1), file, ...v.tabs.slice(v.tabs.indexOf(v.on) + 1)] })) });
}
/** closed in one view: the next beside it comes forward; the last one takes the view with it */
export function shut(at: number, files: readonly string[]): void {
  put({ views: edit(at, (v) => { const i = v.tabs.indexOf(v.on), tabs = v.tabs.filter((f) => !files.includes(f)), next = v.tabs.slice(i + 1).find((f) => tabs.includes(f)) ?? v.tabs.slice(0, i).reverse().find((f) => tabs.includes(f)); return { tabs, on: tabs.includes(v.on) ? v.on : next ?? '' }; }) });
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
export const split = (file: string, from: number): void => move(file, from, from ? 0 : 1, null, true);
export const shared = (share: number): void => put({ share });
/** a graph is drawn of JavaScript only (./graph) */
export const hasGraph = (file: string): boolean => file.endsWith('.js');
/** as a graph in that view, or as code again */
export function asGraph(at: number, file: string, on = !get().graph[`${at} ${file}`]): void { const { [`${at} ${file}`]: _, ...graph } = get().graph; put({ graph: on ? { ...graph, [`${at} ${file}`]: true } : graph }); }
/** some have other names now */
export const calledNow = (went: ReadonlyMap<string, string>): void => put({ graph: Object.fromEntries(Object.keys(get().graph).map((k) => [`${k[0]} ${went.get(k.slice(2)) ?? k.slice(2)}`, true as const])), views: get().views.map((v) => ({ on: went.get(v.on) ?? v.on, tabs: v.tabs.map((f) => went.get(f) ?? f) })) });
