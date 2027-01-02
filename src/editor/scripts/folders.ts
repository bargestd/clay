// Scripts and their folders moved, named and deleted. What has a script on it goes with it, and so do the files that take it in: `import './move.js'`
// is written anew where either of the two is somewhere else now (Kobina, 2 Jan 2027: "a user should be able to organise scripts in directories").
import { useEditor } from '@sculptor/state/store';
import { dropFolder, folderOf, lastOf, makeFolder, moveOnDisk, writeScript, type On } from '../../script/files';
import { onBlocks } from '../../script/stage';
import { isAsset } from '../modules/placedAssets';
import { setData } from '../ui/props';
import { whereOn } from './acts';
import { renameHooks } from './hooks';
import { drop, fresh, readAll, refresh, useScripts } from './play';
import { calledNow, inHand } from './views';

export const bare = (file: string): string => file.replace(/\.\w+$/, '');
const get = useScripts.getState, say = (e: unknown): void => useScripts.setState({ note: e instanceof Error ? e.message : String(e) });
/** all that is in a folder */
export const inFolder = (folder: string): string[] => get().files.filter((f) => f.startsWith(`${folder}/`));
/** is there one of that name, by any ending (both would be built to the one file) or as a folder */
export const nameTaken = (path: string, but = ''): boolean => get().files.some((f) => f !== but && bare(f) === bare(path)) || get().folders.some((f) => f !== but && f === path);
/** from one folder to a file, as it is written in an import */
function way(from: string, to: string): string {
  const a = from.split('/').slice(0, -1), b = to.split('/');
  while (a.length && b.length > 1 && a[0] === b[0]) { a.shift(); b.shift(); }
  return (a.length ? '../'.repeat(a.length) : './') + b.join('/');
}

/** scripts and folders, each to where it is now. One that cannot be moved is said, and those before it stay moved */
export async function moveAll(list: readonly (readonly [string, string])[]): Promise<void> {
  await readAll();
  const went = new Map<string, string>(), all = [...get().files];
  try {
    for (const [from, to] of list) {
      if (from === to) continue;
      if (nameTaken(to, from) && bare(to) !== bare(from)) throw new Error(`There is a ${lastOf(to)} there already`);
      await moveOnDisk(from, to);
      if (all.includes(from)) went.set(from, to); else for (const f of all) if (f.startsWith(`${from}/`)) went.set(f, to + f.slice(from.length));
    }
  } catch (e) { say(e); }
  const note = get().note;
  if (went.size) {
    // (known by their new names before the list is read, so that no tab is shut for a file that is not there any more)
    useScripts.setState((s) => ({ texts: Object.fromEntries(Object.entries(s.texts).map(([f, t]) => [went.get(f) ?? f, t])), files: s.files.map((f) => went.get(f) ?? f), bad: s.bad.map((b) => ({ ...b, file: went.get(b.file) ?? b.file })) }));
    calledNow(went);
    const onto = put(went);
    await takenIn(went);
    for (const [a, b] of went) { fresh(a, false); fresh(b, false); }
    if (onto && !note) useScripts.setState({ note: `${went.size === 1 ? `What had ${[...went.keys()][0]} on has ${[...went.values()][0]} now` : 'What had those scripts on has them where they are now'}. Save the project to keep that` });
  }
  const said = get().note; await refresh(); useScripts.setState({ file: inHand(), note: said });
}
/** things, blocks, and all else a script can be on; was anything */
function put(went: ReadonlyMap<string, string>): boolean {
  const is = (o: On): boolean => went.has(o.file), to = (l: On[]): On[] => l.map((o) => (is(o) ? { ...o, file: went.get(o.file)! } : o)), s = useEditor.getState();
  const onto = [...went.keys()].some((f) => whereOn(f).length > 0);
  if (onto) s.pushHistory(went.size === 1 ? `Move ${[...went.keys()][0]}` : `Move ${went.size} scripts`);
  for (const e of Object.values(s.entities)) if (isAsset(e) && Array.isArray(e.data.scripts) && (e.data.scripts as On[]).some(is)) setData(e.id, 'scripts', to(e.data.scripts as On[]));
  const f = s.entities.floor, by = f ? onBlocks(f.data.scripts) : {};
  if (f && Object.values(by).some((l) => l.some(is))) setData('floor', 'scripts', JSON.stringify(Object.fromEntries(Object.entries(by).map(([b, l]) => [b, to(l)]))));
  for (const [a, b] of went) renameHooks(a, b);
  return onto;
}
/** what they take in, and what takes them in, written anew and saved. What is being written and is not saved stays so, with the same put right in it */
async function takenIn(went: ReadonlyMap<string, string>): Promise<void> {
  const { takesIn, withFiles } = await import('../code/reads'), were = new Map([...went].map(([a, b]) => [b, a])), known = new Set(get().files.map((f) => were.get(f) ?? f));
  const right = (now: string, text: string): string => {
    const was = were.get(now) ?? now, l = takesIn(text) ?? [], other = new Map<string, string>();
    for (const t of l) {
      if (!t.file.startsWith('.')) continue;
      const at = new URL(t.file, `http://x/${folderOf(was)}`).pathname.slice(1); if (!known.has(at)) continue;
      const to = way(now, went.get(at) ?? at); if (to !== way(was, at)) other.set(t.file, to);
    }
    return other.size ? withFiles(text, l.filter((t) => other.has(t.file)), (f) => other.get(f)!) : text;
  };
  for (const f of get().files) {
    const t = get().texts[f]; if (!t || !f.endsWith('.js')) continue;
    const saved = right(f, t.saved), text = t.text === t.saved ? saved : right(f, t.text);
    if (saved === t.saved && text === t.text) continue;
    try { const v = saved === t.saved ? t.v : await writeScript(f, saved, t.v); useScripts.setState((s) => ({ texts: { ...s.texts, [f]: { ...s.texts[f], text, saved, v } } })); fresh(f); } catch (e) { say(e); }
  }
}
export async function newFolder(folder: string): Promise<void> { try { await makeFolder(folder); } catch (e) { say(e); return; } await refresh(); }
/** scripts, and folders with all that is in them */
export async function dropAll(list: readonly string[]): Promise<void> {
  const files = new Set<string>(), dirs = new Set<string>();
  await readAll();
  for (const p of list) if (get().files.includes(p)) files.add(p); else { dirs.add(p); for (const f of inFolder(p)) files.add(f); for (const d of get().folders) if (d.startsWith(`${p}/`)) dirs.add(d); }
  for (const f of files) await drop(f);
  // (the inner ones first. One with a file in it that is no script of ours stays, and that is said)
  let wrong: unknown = null;
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) try { await dropFolder(d); } catch (e) { wrong ??= `${d} is still there: ${e instanceof Error ? e.message : String(e)}`; }
  await refresh(); if (wrong) say(wrong);
}
