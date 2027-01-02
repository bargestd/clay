// The Git tab, second on the left of the Scripts window (Kobina, 2 Jan 2027: "can we build in git support"): what changed in the project since it was
// last committed, a commit of what is ticked, the branches, sending and getting, and what was done before. A click on a file or a commit shows its
// changes where the code is (GitShown).
import { useEffect, useMemo, useState, type MouseEvent } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import { FILE, lastOf, folderOf } from '../../script/files';
import { actIcon } from '../code/actIcons';
import { iconOf } from '../code/fileIcons';
import { askName } from '../frame/Ask';
import { drawn } from '../frame/drawn';
import { menuAt } from '../ui/dockFloat';
import { act, look, lookSoon, reaches, show, useGit, type GitChange } from './history';
import { openFile, useScripts } from './play';
import './git.css';

registerIcon('sc.git', drawn(['M7 4.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM7 15.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4zM17 6.500a2 2 0 1 0 0 4a2 2 0 0 0 0-4z', 'M7 8.500v7M17 10.500c0 3-3 3.500-5.500 3.700c-2 .200-4.500.300-4.500 1.300']));
registerIcon('sc.send', drawn(['M12 19V6M6.500 11.500L12 6l5.500 5.500']));
registerIcon('sc.get', drawn(['M12 5v13M6.500 12.500L12 18l5.500-5.500']));
registerIcon('sc.again', drawn(['M19 12a7 7 0 1 1-2.200-5.100', 'M17.500 3.500v3.800h-3.800']));

const LETTER: Record<GitChange['kind'], [string, string]> = { new: ['N', 'New'], changed: ['C', 'Changed'], gone: ['D', 'Deleted'], moved: ['M', 'Moved'], clash: ['!', 'Changed on two sides'] };
const ago = (s: number): string => { const m = Math.max(0, Date.now() / 1000 - s) / 60; return m < 1 ? 'now' : m < 60 ? `${Math.floor(m)} min` : m < 1440 ? `${Math.floor(m / 60)} h` : m < 43200 ? `${Math.floor(m / 1440)} d` : new Date(s * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }); };
const item = (id: string, label: string, run: () => void, more: object = {}): MenuItem => ({ id, kind: MENU_ITEM.ACTION, label, run, ...more } as MenuItem);

/** kept up to date while the window is open: as a script is saved, and as somebody comes back to the page */
export function useGitLook(front: boolean): void {
  const n = useScripts((s) => s.n), files = useScripts((s) => s.files), texts = useScripts((s) => Object.values(s.texts).map((t) => t.v).join());
  useEffect(() => { if (front) lookSoon(); }, [front, n, files, texts]);
  useEffect(() => { if (!front) return; addEventListener('focus', lookSoon); return () => removeEventListener('focus', lookSoon); }, [front]);
}
export const useGitCount = (): number => useGit((s) => s.now?.changes?.length ?? 0);

export function GitActs() {
  const { now, busy } = useGit();
  return now?.repo ? <button type="button" className="fr-ib" title={now.remote ? 'Look for what is new, here and there' : 'Look again'} aria-label="Look again" disabled={!!busy} onClick={() => void (now.remote && now.own ? act('fetch') : look())}><Icon name="sc.again" size={14} /></button> : null;
}
export function GitTab() {
  const { now, no, busy, bad, shown } = useGit(), [off, setOff] = useState<ReadonlySet<string>>(new Set()), [text, setText] = useState(''), dirty = useScripts((s) => Object.values(s.texts).some((t) => t.text !== t.saved));
  const list = useMemo(() => now?.changes ?? [], [now]), ticked = list.filter((c) => !off.has(c.path));
  useEffect(() => { void look(); }, []);
  if (no) return <p className="gt-none">{no}</p>;
  if (!now) return null;
  if (!now.git) return <div className="gt-none"><p>There is no git on this computer yet.</p><p>Install it from git-scm.com, then look again.</p><button type="button" className="fr-bt" onClick={() => void look()}>Look again</button></div>;
  const wrong = bad && <p className="gt-bad" role="alert">{bad}</p>;
  if (!now.repo) return <div className="gt-none"><p>Keep the history of this project: every commit is a place to come back to.</p><button type="button" className="fr-go" disabled={!!busy} onClick={() => void act('init')}>Start with git</button>{wrong}</div>;
  const commit = async (): Promise<void> => { if (await act('commit', { text, paths: ticked.flatMap((c) => (c.was ? [c.was, c.path] : [c.path])) })) { setText(''); useGit.setState((s) => (s.shown?.path ? { shown: null } : {})); } };
  const go = (): void => {
    if (!text.trim() || !ticked.length || busy) return;
    if (now.who) { void commit(); return; }
    // (git signs a commit with a name and an address: asked once)
    askName({ title: 'Your name', does: 'Next', note: 'Each commit has the name of who made it', make: (name) => askName({ title: 'Your email', does: 'Commit', note: 'It is written in each commit, beside your name', example: 'you@example.com', issue: (e) => (/^\S+@\S+$/.test(e) ? '' : 'An email address'), make: (email) => void act('who', { name, email }).then((ok) => { if (ok) void commit(); }) }) });
  };
  const branch = (e: MouseEvent<HTMLElement>): void => {
    const r = e.currentTarget.getBoundingClientRect(), larger = now.own ? undefined : `It is ${now.top}'s, which is larger than this project: change it in your own git program`;
    menuAt([{ id: 'new', items: [item('new', 'New branch…', () => askName({ title: 'New branch', does: 'Create', note: `It begins where ${now.branch || 'this'} is now`, tidy: (v) => v.replace(/\s+/g, '-'), issue: (v) => (/[~^:?*[\\]|\.\.|^[-/]|[/.]$/.test(v) ? 'None of ~ ^ : ? * [ and no two dots' : now.branches.includes(v) ? 'There is one of that name' : ''), make: (name) => void act('branch', { name }) }), { icon: 'plus', disabled: larger ?? (now.born ? undefined : 'Commit something first') })] },
      { id: 'all', items: now.branches.slice(0, 40).map((b) => item(`b ${b}`, b, () => void act('switch', { name: b }), { checked: b === now.branch, icon: b === now.branch ? 'check' : undefined, disabled: b === now.branch ? undefined : larger })) }], { x: r.left, y: r.bottom + 4 });
  };
  const menu = (c: GitChange) => (e: MouseEvent): void => {
    e.preventDefault(); e.stopPropagation();
    const f = c.path.startsWith('scripts/') ? c.path.slice(8) : '', out = reaches([c.path]), paths = c.was ? [c.was, c.path] : [c.path];
    menuAt([{ id: 'see', items: [item('see', 'Show what changed', () => void see(c)), ...(FILE.test(f) && c.kind !== 'gone' ? [item('open', 'Open', () => { void openFile(f); }, { icon: iconOf(f) })] : []), item('only', 'Tick only this', () => setOff(new Set(list.filter((x) => x !== c).map((x) => x.path))))] },
      { id: 'away', items: [out ? item('drop', 'Throw away what changed', () => {}, { icon: actIcon('delete'), disabled: 'Save first: this opens the project anew' }) : { id: 'drop', kind: MENU_ITEM.SUBMENU, label: 'Throw away what changed', icon: actIcon('delete'), items: [item('sure', c.kind === 'new' ? `Delete ${lastOf(c.path)} for good` : `Put ${lastOf(c.path)} back as it was committed`, () => void act('discard', { paths }), { destructive: true })] } as MenuItem] }], { x: e.clientX, y: e.clientY });
  };
  const see = (c: GitChange): Promise<void> => show({ title: lastOf(c.path), sub: folderOf(c.path).slice(0, -1), path: c.path });
  return (
    <div className="gt su-thin">
      <div className="gt-top">
        <button type="button" className="gt-br" title="The branch: change it, or make one" onClick={branch}><Icon name="sc.git" size={14} /><span>{now.branch || 'no branch'}</span><Icon name="chevronDown" size={11} /></button>
        {now.own && now.remote && now.up && now.behind > 0 && <button type="button" className="fr-bt" disabled={!!busy} title={`${now.behind} newer there: bring them here`} onClick={() => void act('pull')}><Icon name="sc.get" size={13} />Get {now.behind}</button>}
        {now.own && now.remote && now.born && (now.ahead > 0 || !now.up) && <button type="button" className="fr-bt" disabled={!!busy} title={`To ${now.remote}`} onClick={() => void act('push')}><Icon name="sc.send" size={13} />Send{now.up ? ` ${now.ahead}` : ''}</button>}
        {now.own && !now.remote && now.born && <button type="button" className="fr-bt" title="Where it is kept besides this computer, on GitHub say" onClick={() => askName({ title: 'Send it somewhere', does: 'Add', example: 'https://github.com/you/your-game.git', note: 'The address of an empty repository you made for it', issue: (u) => (/^(https:\/\/|ssh:\/\/|git@[^:]+:)\S+$/.test(u) ? '' : 'It begins with https:// or git@'), make: (url) => void act('remote', { url }) })}>Add a place to send it</button>}
      </div>
      {!now.own && <p className="gt-in">Inside {now.top}: only what is in {now.within} is shown and committed here.</p>}
      <form className="gt-say" onSubmit={(e) => { e.preventDefault(); go(); }}>
        <textarea value={text} rows={2} placeholder="What does it do?" aria-label="What the commit does" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } }} />
        <button type="submit" className="fr-go" disabled={!!busy || !text.trim() || !ticked.length}>{busy || (ticked.length ? `Commit ${ticked.length} ${ticked.length === 1 ? 'file' : 'files'}` : 'Nothing to commit')}</button>
      </form>
      {dirty && <p className="gt-in">What is not saved is not in it.</p>}
      {wrong}
      <h4><label><input type="checkbox" checked={!!list.length && ticked.length === list.length} disabled={!list.length} ref={(el) => { if (el) el.indeterminate = ticked.length > 0 && ticked.length < list.length; }} onChange={() => setOff(ticked.length === list.length ? new Set(list.map((c) => c.path)) : new Set())} aria-label="All of them" />Changes</label><small>{list.length || 'none'}</small></h4>
      <div className="gt-list">{list.slice(0, 500).map((c) => (
        <div key={c.path} className={`gt-row ${c.kind} ${shown?.path === c.path ? 'on' : ''}`} title={`${c.path}\n${LETTER[c.kind][1]}${c.was ? `, from ${c.was}` : ''}`} onContextMenu={menu(c)}>
          <input type="checkbox" checked={!off.has(c.path)} aria-label={`Commit ${c.path}`} onChange={() => { const n = new Set(off); if (!n.delete(c.path)) n.add(c.path); setOff(n); }} />
          <button type="button" onClick={() => void see(c)}><Icon name={iconOf(c.path)} size={13} /><span>{lastOf(c.path)}</span><small>{folderOf(c.path).slice(0, -1)}</small></button>
          <i aria-label={LETTER[c.kind][1]}>{LETTER[c.kind][0]}</i>
        </div>))}{list.length > 500 && <p className="gt-in">And {list.length - 500} more.</p>}</div>
      {now.log.length > 0 && <><h4>History</h4>
        <div className="gt-list">{now.log.map((c) => (
          <button key={c.id} type="button" className={`gt-was ${shown?.id === c.id ? 'on' : ''}`} title={`${c.text}\n${c.by}, ${new Date(c.at * 1000).toLocaleString()}\n${c.id.slice(0, 8)}${c.sent || !now.up ? '' : ', not sent yet'}`} onClick={() => void show({ title: c.text, sub: `${c.by}, ${ago(c.at)}`, id: c.id })}>
            <span>{c.text}</span>{!c.sent && now.up && <i title="Not sent yet" />}<small>{ago(c.at)}</small>
          </button>))}</div></>}
    </div>
  );
}

interface Line { kind: 'file' | 'part' | 'add' | 'del' | 'same' | 'note'; text: string; a?: number; b?: number }
/** git's own text of a change, line by line */
export function linesOf(t: string): Line[] {
  const out: Line[] = []; let a = 0, b = 0, head = true;
  for (const l of t.replace(/\n$/, '').split('\n')) {
    const at = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@ ?(.*)$/.exec(l);
    if (at) { a = +at[1]; b = +at[2]; head = false; out.push({ kind: 'part', text: at[3] }); continue; }
    const f = /^diff --git a\/.* b\/(.*)$/.exec(l); if (f) { head = true; out.push({ kind: 'file', text: f[1] }); continue; }
    if (l.startsWith('\\ No newline')) continue;
    if (l.startsWith('\\ ') || /^Binary files /.test(l)) { out.push({ kind: 'note', text: l.startsWith('\\') ? l.slice(2) : 'Not text: nothing to show line by line' }); continue; }
    if (head) continue;
    if (l[0] === '+') out.push({ kind: 'add', text: l.slice(1), b: b++ }); else if (l[0] === '-') out.push({ kind: 'del', text: l.slice(1), a: a++ }); else out.push({ kind: 'same', text: l.slice(1), a: a++, b: b++ });
  }
  return out;
}
const MOST = 4000;
/** the changes of a file or a commit, where the code is */
export function GitShown() {
  const s = useGit((g) => g.shown), lines = useMemo(() => linesOf(s?.text ?? ''), [s?.text]);
  if (!s) return null;
  const f = s.path?.startsWith('scripts/') ? s.path.slice(8) : '', one = !!s.path;
  return (
    <section className="gt-diff" aria-label={`What changed in ${s.title}`}>
      <header>{s.path && <Icon name={iconOf(s.path)} size={14} />}<b>{s.title}</b><small>{s.sub}</small>
        {FILE.test(f) && useScripts.getState().files.includes(f) && <button type="button" className="fr-bt" onClick={() => { void openFile(f); }}>Open it</button>}
        <button type="button" className="fr-ib" title="Back to the code (Esc)" aria-label="Back to the code" onClick={() => useGit.setState({ shown: null })}><Icon name="x" /></button></header>
      <div className="gt-lines su-thin">{s.text === null ? null : !lines.length ? <p className="gt-none">Nothing in its text changed.</p> : lines.slice(0, MOST).map((l, i) => (l.kind === 'file' ? (one ? null : <h5 key={i}><Icon name={iconOf(l.text)} size={13} />{l.text}</h5>) : l.kind === 'part' ? <div key={i} className="part">{l.text || '⋯'}</div> : l.kind === 'note' ? <p key={i} className="gt-in">{l.text}</p> : <div key={i} className={l.kind}><i>{l.a}</i><i>{l.b}</i><code>{l.text || ' '}</code></div>))}{lines.length > MOST && <p className="gt-in">And {lines.length - MOST} more lines.</p>}</div>
    </section>
  );
}
