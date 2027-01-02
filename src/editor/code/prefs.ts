// How code looks in every box it is written in: the scheme, the letters' size, joined letters. Kept in this browser, with the schemes
// brought in; the presets are files beside this (./schemes).
import { create } from 'zustand';
import clay from './schemes/clay.json';
import cobalt from './schemes/cobalt.json';
import dracula from './schemes/dracula.json';
import github from './schemes/github-light.json';
import onedark from './schemes/one-dark.json';
import solarized from './schemes/solarized-light.json';
import { fromIcls, wrongWith, type Scheme } from './scheme';

export const PRESETS = [cobalt, clay, dracula, onedark, github, solarized] as Scheme[];
/** how the editor's tabs behave: where a new one opens, how many a group holds (0: any), which comes forward as one is closed, which way a split goes */
export interface TabSet { opens: 'beside' | 'end'; most: number; then: 'right' | 'left'; split: 'right' | 'down' }
interface CodeSet { scheme: string; size: number; joined: boolean; mine: Scheme[]; /** the files' icons: in their own colours, or in the text's */ icons: 'colour' | 'plain'; tabs: TabSet; /** how what changed is shown */ diff: 'split' | 'unified'; /** a commit's files one under another, in place of one at a time */ allFiles: boolean }
export const CODE_DEFAULTS: CodeSet = { scheme: 'Cobalt', size: 13, joined: true, mine: [], icons: 'colour', tabs: { opens: 'beside', most: 0, then: 'right', split: 'right' }, diff: 'split', allFiles: false };
const KEY = 'clay.code';
function kept(): CodeSet {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<CodeSet>;
    return { scheme: typeof j.scheme === 'string' ? j.scheme : CODE_DEFAULTS.scheme, size: Math.min(28, Math.max(9, Number(j.size) || CODE_DEFAULTS.size)), joined: j.joined !== false, icons: j.icons === 'plain' ? 'plain' : 'colour', tabs: { ...CODE_DEFAULTS.tabs, ...j.tabs }, diff: j.diff === 'unified' ? 'unified' : 'split', allFiles: j.allFiles === true, mine: Array.isArray(j.mine) ? j.mine.filter((s) => !wrongWith(s)) : [] };
  } catch { return { ...CODE_DEFAULTS }; }
}
export const useCodeSet = create<CodeSet>(kept);
export function setCode(p: Partial<CodeSet>): void {
  useCodeSet.setState(p);
  const { scheme, size, joined, mine, icons, tabs, diff, allFiles } = useCodeSet.getState();
  try { localStorage.setItem(KEY, JSON.stringify({ scheme, size, joined, mine, icons, tabs, diff, allFiles })); } catch { /* private mode */ }
}
export const setTabs = (p: Partial<TabSet>): void => setCode({ tabs: { ...useCodeSet.getState().tabs, ...p } });
export const schemes = (s: CodeSet): Scheme[] => [...PRESETS, ...s.mine];
export const schemeNow = (s: CodeSet): Scheme => schemes(s).find((x) => x.name === s.scheme) ?? PRESETS[0];

/** a scheme's file: WebStorm's or IntelliJ's (.icls), or one of ours (.json). One of the same name is replaced; a preset's name gets a number */
export async function bringScheme(f: File): Promise<string> {
  if (f.size > 4e6) throw new Error('It is too big to be a colour scheme');
  const t = (await f.text()).replace(/^\uFEFF/, '');
  let s: Scheme;
  if (/^\s*</.test(t)) s = fromIcls(t, PRESETS[1]); else { try { s = JSON.parse(t) as Scheme; } catch { throw new Error('It is neither a WebStorm scheme (.icls) nor one of Clay’s (.json)'); } }
  const w = wrongWith(s); if (w) throw new Error(w);
  let name = s.name.trim().slice(0, 40); for (let n = 2; PRESETS.some((p) => p.name === name); n++) name = `${s.name.trim().slice(0, 36)} ${n}`;
  setCode({ mine: [...useCodeSet.getState().mine.filter((x) => x.name !== name), { ...s, name }], scheme: name });
  return name;
}
export const dropScheme = (name: string): void => { const s = useCodeSet.getState(); setCode({ mine: s.mine.filter((x) => x.name !== name), ...(s.scheme === name && { scheme: CODE_DEFAULTS.scheme }) }); };
/** as a file, to give to somebody */
export function giveScheme(s: Scheme): void {
  const a = document.createElement('a'), u = URL.createObjectURL(new Blob([`${JSON.stringify(s, null, 1)}\n`], { type: 'application/json' }));
  a.href = u; a.download = `${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'scheme'}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
