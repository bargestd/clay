// The Scripts window (docs/research/studio D9): a project's scripts in the list, the one picked to be written, and beside it the guide
// and all a script can do (public/clay, the one text of both). Admins and owners write; the others read. And Play.
import { useEffect, useRef, useState, type KeyboardEvent as RKey, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { FILE } from '../../script/files';
import { DocShell, SaveButton } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { bringFront, useDoc } from '../frame/docs';
import { NameNew, Rows, Sure, useDocKeys } from '../engine/parts';
import { useRoom } from '../live/room';
import { makeKit } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { add, dirtyScripts, drop, openFile, play, refresh, save, settle, stop, type, useScripts } from './play';
import './scripts.css';

const kit = makeKit('scripts', layoutOf([[['guide', 'reference'], 'guide']]));
export const openScripts = (file?: string): void => { if (useScripts.getState().open) bringFront('scripts'); useScripts.setState({ open: true }); void refresh(); if (file) void openFile(file); };
const close = (): void => useScripts.setState({ open: false });
export const useWrites = (): boolean => useRoom((s) => !s.on || ['admin', 'owner'].includes(s.people[s.me]?.role ?? ''));

const first = (file: string): string => `import { Script, prop } from 'clay/script';

export default class ${file.replace(/\.js$/, '').replace(/(^|-)([a-z0-9])/g, (_, _d, c: string) => c.toUpperCase()).replace(/^(?=\d)/, 'Script')} extends Script {
  static props = { speed: prop.number(45, { min: -360, max: 360, unit: 'degrees a second' }) };

  update(dt) {
    this.thing.turn += this.props.speed * dt;
  }
}
`;

/** Play, in a project whose scripts are all there is to play: it runs where the editor stands */
export function PlayScripts() {
  const on = useScripts((s) => s.playing), n = useScripts((s) => s.running), bad = useScripts((s) => s.bad.length);
  return (
    <>
      {on && <button type="button" className={`sc-run ${bad ? 'bad' : ''}`} onClick={() => openScripts()}>{bad ? `${bad} stopped` : `${n} running`}</button>}
      <button type="button" className={`fr-go ${on ? 'sc-on' : ''}`} aria-pressed={on} onClick={() => { if (on) stop(); else void play(); }}
        {...tipAttrs(on ? { name: 'Stop', hint: 'Everything goes back to where it was' } : { name: 'Play', hint: 'Runs the scripts on your things and blocks. The project itself is not changed' })}>
        {on ? <i className="sc-sq" /> : <Icon name="play" size={14} />} {on ? 'Stop' : 'Play'}</button>
    </>
  );
}

export function Code({ file, text, still, bad, type }: { file: string; text: string; still: boolean; bad: ReadonlySet<number>; type(text: string): void }) {
  const lines = text.split('\n').length, gut = useRef<HTMLDivElement>(null);
  /** put in as if typed, so that the box's own undo has it */
  const put = (s: string): void => { document.execCommand('insertText', false, s); };
  const key = (e: RKey<HTMLTextAreaElement>): void => {
    const t = e.currentTarget, from = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1;
    if (still || e.nativeEvent.isComposing) return;
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (!e.shiftKey && t.selectionStart === t.selectionEnd) { put('  '); return; }
      const [a, b] = [t.selectionStart, t.selectionEnd], was = t.value.slice(from, b), now = was.split('\n').map((l) => (e.shiftKey ? l.replace(/^ {1,2}/, '') : `  ${l}`)).join('\n');
      t.setSelectionRange(from, b); put(now); t.setSelectionRange(a === b ? Math.max(from, b + now.length - was.length) : from, from + now.length);
    } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      const line = t.value.slice(from, t.selectionStart);
      put(`\n${/^ */.exec(line)![0]}${/[{([]\s*$/.test(line) ? '  ' : ''}`);
    } else if (e.key === 'Escape') { e.stopPropagation(); t.blur(); }
  };
  return (
    <div className="sc-code">
      <div className="sc-gut" ref={gut} aria-hidden="true">{Array.from({ length: lines }, (_, i) => <span key={i} className={bad.has(i + 1) ? 'bad' : ''}>{i + 1}</span>)}</div>
      <textarea key={file} aria-label={file} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" readOnly={still} value={text} onKeyDown={key}
        onChange={(e) => type(e.target.value)} onScroll={(e) => { if (gut.current) gut.current.scrollTop = e.currentTarget.scrollTop; }} />
    </div>
  );
}

/** the guide's few marks: headings, lists, code, bold */
function words(s: string): ReactNode[] {
  return s.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((p, i) => (p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : p));
}
export function Guide({ text }: { text: string }) {
  return <div className="sc-guide su-thin">{text.split(/(```[\s\S]*?\n```)/).flatMap((part, i): ReactNode[] => (part.startsWith('```')
    ? [<pre key={i}>{part.replace(/^```.*\n/, '').replace(/\n```$/, '')}</pre>]
    : part.split(/\n{2,}/).filter((p) => p.trim()).map((p, j) => {
      const k = `${i}.${j}`, h = /^(#+) (.*)$/.exec(p.trim());
      if (h) return h[1].length === 1 ? <h2 key={k}>{h[2]}</h2> : <h3 key={k}>{h[2]}</h3>;
      const l = p.trim().split('\n'), n = /^\d+\. /.exec(l[0]);
      if (n || l[0].startsWith('- ')) return n ? <ol key={k} start={parseInt(l[0], 10)}>{l.map((x, q) => <li key={q}>{words(x.replace(/^\d+\. /, ''))}</li>)}</ol> : <ul key={k}>{l.map((x, q) => <li key={q}>{words(x.slice(2))}</li>)}</ul>;
      return <p key={k}>{words(p)}</p>;
    })))}</div>;
}
export function useText(name: string): string {
  const [t, setT] = useState('');
  useEffect(() => { void fetch(`${import.meta.env.BASE_URL}clay/${name}`).then(async (r) => setT(r.ok ? await r.text() : 'It could not be read')); }, [name]);
  return t;
}

function Doc({ front }: { front: boolean }) {
  const s = useScripts(), t = s.texts[s.file], [naming, setNaming] = useState(false), writes = useWrites(), guide = useText('scripts.md'), ref = useText('script.d.ts');
  const wrong = s.bad.filter((b) => b.file === s.file), dirty = !!t && t.text !== t.saved;
  useDocKeys(front, null, close);
  useEffect(() => {
    if (!front) return;
    const f = (e: KeyboardEvent): void => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopImmediatePropagation(); void save(); } };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [front]);
  return (
    <DocShell kit={kit} front={front} title="Scripts" icon="graphs" label="Scripts" className="en-doc" close={close}
      bar={<><SaveButton dirty={dirty} busy={s.busy} onSave={() => void save()} keys="⌘S" hint="Into the project. What plays now takes it at once" /><PlayScripts /></>}
      tool={{ icon: 'graphs', name: s.file || 'Scripts' }} hint={writes ? 'Saved while it plays, a script goes on with what is new in it' : 'Admins and owners write scripts. You can put them on things'}
      list={{ title: `Scripts · ${s.files.length}`, icon: 'graphs', node: <div className="gx-pane">
        {naming && <NameNew example="spin" note="Small letters, figures and dashes" close={() => setNaming(false)} issue={(id) => (!FILE.test(`${id}.js`) ? 'Small letters, figures and dashes' : s.files.includes(`${id}.js`) ? 'There is one of that name' : '')} make={(id) => void add(`${id}.js`, first(id))} />}
        <Rows on={s.file} pick={(f) => void openFile(f)} items={s.files.map((f) => { const x = s.texts[f]; return { id: f, name: f.replace(/\.js$/, ''), sub: x && x.text !== x.saved ? 'not saved' : undefined, bad: s.bad.some((b) => b.file === f) }; })} />
        {!s.files.length && !naming && <p className="hint">No scripts yet.</p>}
      </div>, acts: writes ? <button type="button" className="fr-ib" aria-label="A new script" title="A new script" onClick={() => setNaming(!naming)}><Icon name="plus" size={15} /></button> : undefined }}
      tabs={{ guide: { title: 'Guide', icon: 'credits', node: <Guide text={guide} /> }, reference: { title: 'Reference', icon: 'tables', node: <pre className="sc-ref su-thin">{ref}</pre> } }}
      view={<main className="viewport-host en-view sc-view">
        {t ? <Code key={s.file} file={s.file} text={t.text} still={!writes} type={(x) => type(s.file, x)} bad={new Set(wrong.flatMap((b) => b.line ?? []))} />
          : <p className="en-empty">{s.note || 'A script makes a thing or a block do something. Make one with + in the list; the guide is on the right.'}</p>}
        {t && (t.newer || wrong.length > 0 || s.note) && <div className="sc-foot" role="status">
          {t.newer && <p>Somebody else changed it since.<button type="button" className="fr-bt" onClick={() => void settle(s.file, 'theirs')}>Take theirs</button><button type="button" className="fr-bt" onClick={() => void settle(s.file, 'mine')}>Keep mine</button></p>}
          {wrong.map((b, i) => <p key={i} className="bad">{b.line ? `Line ${b.line}: ` : ''}{b.text} <small>on {b.on}</small></p>)}
          {s.note && <p className="bad">{s.note}</p>}
        </div>}
      </main>}
      status={<><span>{t ? `${t.text.split('\n').length} lines` : ''}</span><span>{s.playing ? `${s.running} running` : ''}</span><span className="push-right">{t && writes && <Sure key={s.file} label="Delete the script" run={() => void drop(s.file)} />}</span></>} />
  );
}
export function ScriptsDoc() {
  const open = useScripts((s) => s.open), editing = useEditor((x) => x.editing), dirty = useScripts(dirtyScripts);
  const front = useDoc('scripts', open ? { title: 'Scripts', icon: 'graphs', kit, dirty, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
