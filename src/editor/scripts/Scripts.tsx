// The Scripts window (docs/research/studio D9): a project's scripts in the list, the one picked to be written, and beside it the guide
// and all a script can do (public/clay, the one text of both). Admins and owners write; the others read. And Play.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { useEditor } from '@sculptor/state/store';
import { FILE } from '../../script/files';
import { Code } from '../code/Code';
import { SchemePick } from '../code/SchemePick';
import { DocShell, SaveButton } from '../frame/DocShell';
import { layoutOf } from '../frame/dock';
import { drawn } from '../frame/drawn';
import { bringFront, useDoc } from '../frame/docs';
import { NameNew, Rows, Sure, useDocKeys } from '../engine/parts';
import { useRoom } from '../live/room';
import { makeKit } from '../ui/dockFloat';
import { tipAttrs } from '../ui/ToolTip';
import { add, dirtyScripts, drop, goLine, openFile, play, readAll, refresh, saveAll, settle, stop, type, useScripts } from './play';
import { STARTERS, starterText } from './starters';
import { LiveFoot, Times, useLive, Values } from './values';
import './scripts.css';

registerIcon('sc.values', drawn(['M4 6.500h7M4 12h7M4 17.500h7', 'M15 6.500h5M15 12h5M15 17.500h3']));
registerIcon('sc.time', drawn(['M12 5.500a7.500 7.500 0 1 0 0 15a7.500 7.500 0 0 0 0-15z', 'M12 9v4l2.700 1.800M10 2.800h4M12 2.800v2.700']));
const kit = makeKit('scripts', layoutOf([[['guide', 'reference', 'console', 'values', 'times'], 'guide']]));
export const openScripts = (file?: string): void => { if (useScripts.getState().open) bringFront('scripts'); useScripts.setState({ open: true }); void refresh().then(readAll); if (file) void openFile(file); };
const close = (): void => useScripts.setState({ open: false });
export const useWrites = (): boolean => useRoom((s) => !s.on || ['admin', 'owner'].includes(s.people[s.me]?.role ?? ''));

const fileOf = (id: string): string => (/\.(js|rs)$/.test(id) ? id : `${id}.js`);
/** what its class is called: never as what it takes in or what the browser has (math.js would be left without Math) */
const nameIn = (file: string): string => { const n = file.replace(/\.\w+$/, '').replace(/(^|-)([a-z0-9])/g, (_, _d, c: string) => c.toUpperCase()).replace(/^(?=\d)/, 'Script'); return n === 'Script' || n in globalThis ? `My${n}` : n; };
/** what a new one starts as: in JavaScript what was picked, in Rust one that turns */
const first = (file: string, from: string): string => (file.endsWith('.rs') ? `use clay::*;

struct ${nameIn(file)};

impl Script for ${nameIn(file)} {
    fn props() -> Vec<Prop> {
        vec![number("speed", 45.0).range(-360.0, 360.0).unit("degrees a second")]
    }
    fn start(_me: &mut Me) -> Self {
        Self
    }
    fn update(&mut self, me: &mut Me, dt: f64) {
        me.thing.turn += me.number("speed") * dt;
    }
}
script!(${nameIn(file)});
` : starterText(from, nameIn(file)));

/** Play, in a project whose scripts are all there is to play: it runs where the editor stands */
export function PlayScripts() {
  const on = useScripts((s) => s.playing), n = useScripts((s) => s.running), bad = useScripts((s) => s.bad.filter((b) => b.on).length);
  return (
    <>
      {on && <button type="button" className={`sc-run ${bad ? 'bad' : ''}`} onClick={() => openScripts()}>{bad ? `${bad} stopped` : `${n} running`}</button>}
      <button type="button" className={`fr-go ${on ? 'sc-on' : ''}`} aria-pressed={on} onClick={() => { if (on) stop(); else void play(); }}
        {...tipAttrs(on ? { name: 'Stop', hint: 'Everything goes back to where it was' } : { name: 'Play', hint: 'Runs the scripts on your things and blocks. The project itself is not changed' })}>
        {on ? <i className="sc-sq" /> : <Icon name="play" size={14} />} {on ? 'Stop' : 'Play'}</button>
    </>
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
/** all that can be called, a line of it lit when the code led there */
export function Reference({ text, line = 0 }: { text: string; line?: number }) {
  const at = useRef<HTMLPreElement>(null);
  useEffect(() => { at.current?.querySelector('.on')?.scrollIntoView({ block: 'center' }); }, [line, text]);
  return <pre ref={at} className="sc-ref su-thin">{text.split('\n').map((l, i) => <span key={i} className={i + 1 === line ? 'on' : undefined}>{l}{'\n'}</span>)}</pre>;
}
export function useText(name: string): string {
  const [t, setT] = useState('');
  useEffect(() => { void fetch(`${import.meta.env.BASE_URL}clay/${name}`).then(async (r) => setT(r.ok ? await r.text() : 'It could not be read')); }, [name]);
  return t;
}

/** what the scripts said as they ran (console.log), and where: a click goes there */
function Console() {
  const said = useScripts((s) => s.said), bad = useScripts((s) => s.bad), end = useRef<HTMLDivElement>(null), n = said.length;
  useEffect(() => { const p = end.current?.parentElement; if (p && p.scrollHeight - p.scrollTop - p.clientHeight < 120) p.scrollTop = p.scrollHeight; }, [said]);
  return (
    <div className="sc-says su-thin" role="log" aria-label="What the scripts said">
      {said.map((x, i) => <button type="button" key={i} className={x.kind} onClick={() => void goLine(x.file, x.line)}><span>{x.text}</span>{x.times > 1 && <i>{x.times}</i>}<small>{x.file.replace(/\.js$/, '')}:{x.line}</small></button>)}
      {bad.map((x, i) => <button type="button" key={`b${i}`} className="error" onClick={() => void goLine(x.file, x.line ?? 1)}><span>{x.text}</span><small>{x.file.replace(/\.js$/, '')}{x.line ? `:${x.line}` : ''}</small></button>)}
      {!n && !bad.length && <p className="hint">What a script writes with console.log shows here while it plays.</p>}
      <div ref={end} />
    </div>
  );
}

function Doc({ front }: { front: boolean }) {
  const s = useScripts(), t = s.texts[s.file], [naming, setNaming] = useState(false), [line, setLine] = useState(0), writes = useWrites(), live = useLive(s.file), guide = useText('scripts.md'), ref = useText(s.file.endsWith('.rs') ? 'clay.rs' : 'script.d.ts');
  const [from, setFrom] = useState(STARTERS[0]), taken = (id: string): boolean => s.files.some((f) => f.replace(/\.\w+$/, '') === id.replace(/\.\w+$/, '')), free = (id: string): string => { let n = 1; while (taken(n > 1 ? `${id}-${n}` : id)) n++; return n > 1 ? `${id}-${n}` : id; };
  const wrong = s.bad.filter((b) => b.file === s.file), dirty = dirtyScripts();
  const others = useMemo(() => Object.fromEntries(s.files.map((f) => [`scripts/${f}`, s.texts[f]?.text ?? ''])), [s.files, s.texts]);
  const go = (path: string, at: number): void => { if (path.startsWith('scripts/')) void openFile(path.slice(8)); else { setLine(at); kit.useDock.getState().show('reference'); } };
  useDocKeys(front, null, close);
  useEffect(() => {
    if (!front) return;
    const f = (e: KeyboardEvent): void => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); e.stopImmediatePropagation(); void saveAll(); } };
    addEventListener('keydown', f, true);
    return () => removeEventListener('keydown', f, true);
  }, [front]);
  return (
    <DocShell kit={kit} front={front} title="Scripts" icon="fr.code" label="Scripts" className="en-doc" close={close}
      bar={<><SaveButton dirty={dirty} busy={s.busy} onSave={() => void saveAll()} keys="⌘S" hint="Into the project. What plays now takes it at once" /><PlayScripts /></>}
      tool={{ icon: 'fr.code', name: s.file || 'Scripts' }} hint={writes ? 'Saved while it plays, a script goes on with what it held' : 'Admins and owners write scripts. You can put them on things'}
      list={{ title: `Scripts · ${s.files.length}`, icon: 'fr.code', node: <div className="gx-pane">
        {naming && <NameNew example={free(from.file)} meant={free(from.file)} note="Small letters, figures and dashes. End it in .rs to write it in Rust" close={() => setNaming(false)} issue={(id) => (!FILE.test(fileOf(id)) ? 'Small letters, figures and dashes' : taken(id) ? 'There is one of that name' : '')} make={(id) => void add(fileOf(id), first(fileOf(id), from.id))}>
          {(id) => !id.endsWith('.rs') && <div className="sc-from" role="radiogroup" aria-label="What it starts from">{STARTERS.map((x) => <button type="button" role="radio" key={x.id} aria-checked={x === from} className={x === from ? 'on' : ''} onClick={() => setFrom(x)}><span>{x.name}</span><small>{x.about}</small></button>)}</div>}
        </NameNew>}
        <Rows on={s.file} pick={(f) => void openFile(f)} items={s.files.map((f) => { const x = s.texts[f]; return { id: f, name: f.replace(/\.js$/, ''), sub: s.building === f ? 'building' : x && x.text !== x.saved ? 'not saved' : undefined, bad: s.bad.some((b) => b.file === f && !b.soft) }; })} />
        {!s.files.length && !naming && <p className="hint">No scripts yet.</p>}
      </div>, acts: writes ? <button type="button" className="fr-ib" aria-label="A new script" title="A new script" onClick={() => setNaming(!naming)}><Icon name="plus" size={15} /></button> : undefined }}
      tabs={{ console: { title: 'Console', icon: 'fr.console', node: <Console /> }, values: { title: 'Values', icon: 'sc.values', node: <Values file={s.file} /> }, times: { title: 'Time', icon: 'sc.time', node: <Times /> }, guide: { title: 'Guide', icon: 'credits', node: <Guide text={guide} /> }, reference: { title: 'Reference', icon: 'tables', node: <Reference text={ref} line={line} /> } }}
      view={<main className="viewport-host en-view sc-view">
        {t ? <Code path={`scripts/${s.file}`} text={t.text} still={!writes} type={(x) => type(s.file, x)} bad={wrong} others={others} to={s.to} go={go} write={(p, x) => type(p.slice(8), x)} live={live} foot={<><LiveFoot file={s.file} /><SchemePick /></>} />
          : <p className="en-empty">{s.note || 'A script makes a thing or a block do something. Make one with + in the list; the guide is on the right.'}</p>}
        {t && (t.newer || wrong.length > 0 || s.note) && <div className="sc-foot" role="status">
          {t.newer && <p>Somebody else changed it since.<button type="button" className="fr-bt" onClick={() => void settle(s.file, 'theirs')}>Take theirs</button><button type="button" className="fr-bt" onClick={() => void settle(s.file, 'mine')}>Keep mine</button></p>}
          {wrong.map((b, i) => <p key={i} className={b.soft ? '' : 'bad'}>{b.line ? <button type="button" className="sc-line" onClick={() => void goLine(b.file, b.line!)}>Line {b.line}</button> : ''}{b.text}{b.on && <small> on {b.on}</small>}</p>)}
          {s.note && <p className="bad">{s.note}</p>}
        </div>}
      </main>}
      status={<><span>{s.playing ? `${s.running} running` : ''}</span><span className="push-right">{t && writes && <Sure key={s.file} label="Delete the script" run={() => void drop(s.file)} />}</span></>} />
  );
}
export function ScriptsDoc() {
  const open = useScripts((s) => s.open), editing = useEditor((x) => x.editing), dirty = useScripts(dirtyScripts);
  const front = useDoc('scripts', open ? { title: 'Scripts', icon: 'fr.code', kit, dirty, own: true, close } : null);
  return open && editing ? <Doc front={front} /> : null;
}
