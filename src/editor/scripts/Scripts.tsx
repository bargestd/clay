// The Scripts window (docs/research/studio D9): a project's scripts in the list, the one picked to be written, and beside it the guide
// and all a script can do (public/clay, the one text of both). Admins and owners write; the others read. And Play.
import { game } from '../game';
import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { isBuilt, lastOf } from '../../script/files';
import { NewScript } from './NewScript';
import { SchemePick } from '../code/SchemePick';
import { DocShell, SaveButton } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { drawn } from '../frame/drawn';
import { bringFront, useDoc } from '../frame/docs';
import { useDocKeys } from '../engine/parts';
import { useRoom } from '../live/room';
import { makeKit } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { findApps } from './acts';
import { ConsoleActs, ConsoleButton, ConsoleTab } from './Console';
import { FilesActs, FilesTab, useFolds } from './Files';
import { GitBranch, GitLog, GitShown, GitTab, useGitCount, useGitLook } from './Git';
import { graphKeys } from './graph/Graph';
import { useGit } from './history';
import { add, dirtyScripts, goLine, openFile, play, readAll, refresh, saveAll, settle, stop, type, useScripts } from './play';
import { STARTERS, starterText } from './starters';
import { BUILT_STARTERS, classOf, firstOf, type Built } from './starters/native';
import { LiveFoot, Times, useLive, Values } from './values';
import { Write } from './Write';
import './scripts.css';

// (Kobina, 2 Jan 2027: a V in a ring, and lucide's book-search in our line)
registerIcon('sc.values', drawn(['M12 3.500a8.500 8.500 0 1 0 0 17a8.500 8.500 0 0 0 0-17z', 'M8.700 8.700L12 15.700L15.300 8.700']));
registerIcon('sc.ref', drawn(['M11 22H5.500a1 1 0 0 1 0-5H10', 'M21 22l-1.880-1.880', 'M3 19.500v-15A2.500 2.500 0 0 1 5.500 2H18a1 1 0 0 1 1 1v8', 'M17 15a3 3 0 1 0 0 6a3 3 0 0 0 0-6z']));
registerIcon('sc.guide', drawn(['M12 7c-2-1.500-4.500-2-7.500-2v13c3 0 5.500.500 7.500 2c2-1.500 4.500-2 7.500-2V5c-3 0-5.500.500-7.500 2z', 'M12 7v13']));
registerIcon('sc.clear', drawn(['M12 5a7 7 0 1 0 0 14a7 7 0 0 0 0-14z', 'M7.100 7.100l9.800 9.800']));
registerIcon('sc.time', drawn(['M12 5.500a7.500 7.500 0 1 0 0 15a7.500 7.500 0 0 0 0-15z', 'M12 9v4l2.700 1.800M10 2.800h4M12 2.800v2.700']));
// (no list of the frame's and no options bar: the files are a tab of its own, on the left with Git. Kobina, 2 Jan 2027)
const kit = makeKit('scripts', layoutOf([[['files', 'git'], 'files', 'left'], [['guide', 'reference', 'console', 'values', 'times', 'log'], 'guide']]), { rails: 'both', bar: false, home: 'files', lows: ['under', 'bottom'], low: { console: 'under' } });
export const openScripts = (file?: string): void => { if (useScripts.getState().open) bringFront('scripts'); useScripts.setState({ open: true }); void refresh().then(readAll); if (file) void openFile(file); };
const close = (): void => useScripts.setState({ open: false });
export const useWrites = (): boolean => useRoom((s) => !s.on || ['admin', 'owner'].includes(s.people[s.me]?.role ?? ''));

const endOf = (f: string): string => f.slice(f.lastIndexOf('.'));
/** what its class is called: never as what it takes in or what the browser has (math.js would be left without Math) */
const nameIn = (file: string): string => { const n = lastOf(file).replace(/\.\w+$/, '').replace(/(^|-)([a-z0-9])/g, (_, _d, c: string) => c.toUpperCase()).replace(/^(?=\d)/, 'Script'); return n === 'Script' || n in globalThis ? `My${n}` : n; };
/** what a new one starts as: what was picked, in its language */
const first = (file: string, from: string): string => (isBuilt(file) ? firstOf(endOf(file).slice(1) as Built, classOf(lastOf(file)), BUILT_STARTERS.find((x) => x.id === from)?.id) : starterText(STARTERS.some((x) => x.id === from) ? from : STARTERS[0].id, nameIn(file)));

/** the scripts run where the editor stands: Play, in a project where they are all there is to play; where the game has a Play of its own, Run scripts beside it */
export function PlayScripts() {
  const on = useScripts((s) => s.playing), n = useScripts((s) => s.running), bad = useScripts((s) => s.bad.filter((b) => b.on).length), beside = game().plays, name = on ? (beside ? 'Stop scripts' : 'Stop') : beside ? 'Run scripts' : 'Play';
  return (
    <>
      {on && <button type="button" className={`sc-run ${bad ? 'bad' : ''}`} onClick={() => openScripts()}>{bad ? `${bad} stopped` : `${n} running`}</button>}
      <button type="button" className={`${beside ? 'fr-save sc-go' : 'fr-go'} ${on ? 'sc-on' : ''}`} aria-pressed={on} onClick={() => { if (on) stop(); else void play(); }}
        {...tipAttrs(on ? { name, hint: 'Everything goes back to where it was' } : { name, hint: 'Runs the scripts on your things and blocks. The project itself is not changed' })}>
        {on ? <i className="sc-sq" /> : <Icon name="play" size={14} />} {name}</button>
    </>
  );
}

const Ink = lazy(() => import('../code/Ink'));
/** in the code's colours once those are here */
const Coloured = (p: { text: string; lang: string; line?: number; className?: string }) => <Suspense fallback={<pre className={p.className}>{p.text}</pre>}><Ink {...p} /></Suspense>;
/** the guide's few marks: headings, lists, code, bold, and links (one within the docs, "/docs/water/", is a button where `go` has that page, and read as words where not) */
export interface Go { has(page: string): boolean; to(page: string, part?: string): void }
function words(s: string, go?: Go): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/).map((p, i) => {
    if (p.startsWith('**')) return <b key={i}>{p.slice(2, -2)}</b>;
    if (p.startsWith('`')) return <code key={i}>{p.slice(1, -1)}</code>;
    const l = /^\[([^\]]+)\]\((?:\/docs\/([\w-]+)\/(?:#(.+))?|(https:.+))\)$/.exec(p);
    return !l ? p : l[4] ? <a key={i} href={l[4]} target="_blank" rel="noreferrer">{l[1]}</a> : go?.has(l[2]) ? <button key={i} type="button" className="sc-a" onClick={() => go.to(l[2], l[3])}>{l[1]}</button> : l[1];
  });
}
export function Guide({ text, go }: { text: string; go?: Go }) {
  return <div className="sc-guide su-thin">{text.split(/(```[\s\S]*?\n```)/).flatMap((part, i): ReactNode[] => (part.startsWith('```')
    ? [<Coloured key={i} text={part.replace(/^```.*\n/, '').replace(/\n```$/, '')} lang={{ rust: 'rs', 'c++': 'cpp' }[/^```(\S*)/.exec(part)![1]] ?? (/^```(\S+)/.exec(part)?.[1] || 'js')} />]
    : part.split(/\n{2,}/).filter((p) => p.trim()).map((p, j) => {
      const k = `${i}.${j}`, h = /^(#+) (.*)$/.exec(p.trim());
      if (h) return h[1].length === 1 ? <h2 key={k}>{h[2]}</h2> : <h3 key={k}>{h[2]}</h3>;
      const l = p.trim().split('\n'), n = /^\d+\. /.exec(l[0]);
      if (n || l[0].startsWith('- ')) return n ? <ol key={k} start={parseInt(l[0], 10)}>{l.map((x, q) => <li key={q}>{words(x.replace(/^\d+\. /, ''), go)}</li>)}</ol> : <ul key={k}>{l.map((x, q) => <li key={q}>{words(x.slice(2), go)}</li>)}</ul>;
      return <p key={k}>{words(p, go)}</p>;
    })))}</div>;
}
/** all that can be called, a line of it lit when the code led there */
export const Reference = ({ text, lang = 'ts', line = 0 }: { text: string; lang?: string; line?: number }) => <Coloured text={text} lang={lang} line={line} className="sc-ref su-thin" />;
export function useText(name: string): string {
  const [t, setT] = useState('');
  useEffect(() => { void fetch(`${import.meta.env.BASE_URL}clay/${name}`).then(async (r) => setT(r.ok ? await r.text() : 'It could not be read')); }, [name]);
  return t;
}

function Doc({ front }: { front: boolean }) {
  const s = useScripts(), t = s.texts[s.file], [naming, setNaming] = useState<string | null>(null), folds = useFolds(), changed = useGitCount(), shown = useGit((g) => !!g.shown), [bar, setBar] = useState<HTMLElement | null>(null), [line, setLine] = useState(0), writes = useWrites(), live = useLive(s.file), guide = useText('scripts.md'), ref = useText({ rs: 'clay.rs', zig: 'clay.zig', cpp: 'clay.hpp' }[endOf(s.file).slice(1)] ?? 'script.d.ts');
  useGitLook(front);
  const wrong = s.bad.filter((b) => b.file === s.file), dirty = dirtyScripts();
  const others = useMemo(() => Object.fromEntries(s.files.map((f) => [`scripts/${f}`, s.texts[f]?.text ?? ''])), [s.files, s.texts]);
  const go = (path: string, at: number): void => { if (path.startsWith('scripts/')) void openFile(path.slice(8)); else { setLine(at); kit.useDock.getState().show('reference'); } };
  useEffect(findApps, []);
  useDocKeys(front, null, close, (e, k, mod) => { if (useGit.getState().shown) { if (k !== 'escape') return false; useGit.setState({ shown: null }); return true; } return graphKeys(e, k, mod); });
  useEffect(() => {
    if (!front) return;
    const f = (e: KeyboardEvent): void => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopImmediatePropagation(); void saveAll(); } };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [front]);
  return (
    <>
    {naming !== null && <NewScript files={s.files} within={naming} close={() => setNaming(null)} make={(file, from) => void add(file, first(file, from))} />}
    <DocShell kit={kit} front={front} title="Scripts" icon="fr.code" label="Scripts" className="en-doc" close={close}
      bar={<><SaveButton dirty={dirty} busy={s.busy} onSave={() => void saveAll()} keys="⌘S" hint="Into the project. What plays now takes it at once" /><PlayScripts /></>}
      tool={{ icon: 'fr.code', name: s.file || 'Scripts' }} hint={writes ? 'Saved while it plays, a script goes on with what it held' : 'Admins and owners write scripts. You can put them on things'}
      tabs={{ files: { title: 'Files', icon: 'sc.files', count: s.files.length, acts: <FilesActs writes={writes} folds={folds} make={setNaming} />, node: <FilesTab writes={writes} folds={folds} make={setNaming} /> }, git: { title: 'Commit', icon: 'sc.git', count: changed || undefined, node: <GitTab /> }, log: { title: 'History', icon: 'gt.log', node: <GitLog /> }, console: { title: 'Console', icon: 'fr.console', acts: <ConsoleActs />, node: <ConsoleTab /> }, values: { title: 'Values', icon: 'sc.values', node: <Values file={s.file} /> }, times: { title: 'Time', icon: 'sc.time', node: <Times /> }, guide: { title: 'Guide', icon: 'sc.guide', node: <Guide text={guide} /> }, reference: { title: 'Reference', icon: 'sc.ref', node: <Reference text={ref} lang={isBuilt(s.file) ? endOf(s.file).slice(1) : 'ts'} line={line} /> } }}
      view={<main className="viewport-host en-view sc-view">
        {shown ? <GitShown /> : <Write writes={writes} empty={s.note || 'A script makes a thing or a block do something. Make one in Files, on the left; the guide is on the right.'}
          props={(f, on) => ({ text: s.texts[f].text, still: !writes, type: (x) => type(f, x), bad: s.bad.filter((b) => b.file === f), others, to: on ? s.to : null, go, write: (p, x) => type(p.slice(8), x), live: on ? live : null, bar: on ? bar : null, foot: <><LiveFoot file={f} /><SchemePick /></> })} />}
        {t && !shown && (t.newer || wrong.length > 0 || s.note) && <div className="sc-foot" role="status">
          {t.newer && <p>Somebody else changed it since.<button type="button" className="fr-bt" onClick={() => void settle(s.file, 'theirs')}>Take theirs</button><button type="button" className="fr-bt" onClick={() => void settle(s.file, 'mine')}>Keep mine</button></p>}
          {wrong.map((b, i) => <p key={i} className={b.soft ? '' : 'bad'}>{b.line ? <button type="button" className="sc-line" onClick={() => void goLine(b.file, b.line!)}>Line {b.line}</button> : ''}{b.text}{b.on && <small> on {b.on}</small>}</p>)}
          {s.note && <p className="bad">{s.note}</p>}
        </div>}
      </main>}
      status={<><ConsoleButton kit={kit} /><GitBranch />{s.playing && <span>{s.running} running</span>}<div className="sc-bar" ref={setBar} /></>} />
    </>
  );
}
export function ScriptsDoc() {
  const open = useScripts((s) => s.open), editing = useEditor((x) => x.editing), dirty = useScripts(dirtyScripts);
  const front = useDoc('scripts', open ? { title: 'Scripts', icon: 'fr.code', kit, dirty, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
