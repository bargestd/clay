// Settings (Kobina, 26 Dec 2026: "in our current app we don't have settings: we need it"): how the editor is laid out,
// the keymap, the camera, the picture and speed, the sound. Every control here does something now; nothing is a promise.
import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { autoUpdate, useUpdate } from '../update';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { MAX_ZOOM_SPEED, MIN_ZOOM_SPEED } from '@sculptor/viewport/zoomGesture';
import { onSoundOn, setSoundOn, soundOn } from '../../sound/master';
import { bringScheme, CODE_DEFAULTS, dropScheme, giveScheme, PRESETS, schemeNow, schemes, setCode, setTabs, useCodeSet } from '../code/prefs';
import { cssOf, markOf, type Role, type Scheme } from '../code/scheme';
import '../code/code.css';
import { host } from '../host';
import { resetDocks } from '../ui/dockFloat';
import { hasBuilds, useBuilds } from '../project/builds';
import { usePacks } from '../project/packs';
import { ACCENTS, ORANGE } from './accent';
import { Keymap, keysFound } from './Keymap';
import { Modal, MODAL_HEAD } from './Modal';
import { keyOf, shown } from './keys';
import { FRAME_DEFAULTS, closeModal, setFrame, setWhere, useFrame, useOpenNow, type FrameSet, type GraphView, type Where } from './prefs';
import { graphsAt, showGraphs } from './graphView';
import { useSoundView } from './soundView';
import { canFeel } from '../../platform/haptics';

const PAGES = [
  { id: 'ui', name: 'Interface', icon: 'g:panel' }, { id: 'keys', name: 'Keymap', icon: 'fr.keys' }, { id: 'camera', name: 'Camera', icon: 'orbit' },
  { id: 'code', name: 'Code', icon: 'fr.code' }, { id: 'tabs', name: 'Editor tabs', icon: 'gx.tab' }, { id: 'picture', name: 'Picture and speed', icon: 'fps' }, { id: 'sound', name: 'Sound', icon: 'sound' },
];
/** ... and of a project of its own, the packs it has on and what it is built for */
const pages = () => (hasBuilds() ? [...PAGES, { id: 'packs', name: 'Packs', icon: 'fr.many' }, { id: 'builds', name: 'Builds', icon: 'fr.build' }] : PAGES);

function Seg<T extends string | number>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <span className="fr-seg" role="radiogroup" aria-label={name}>{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</span>;
}
function Switch({ name, value, off, onChange }: { name: string; value: boolean; off?: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" disabled={off} aria-checked={value} aria-label={name} className={`fr-sw ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><i /></button>;
}

/** the editor's colour: Clay's own, one of the good ones, or any */
function Accent({ value }: { value: string }) {
  const own = !!value && !ACCENTS.some((a) => a.at === value), put = (at: string) => setFrame({ accent: at === ORANGE ? '' : at });
  return (
    <span className="fr-accs" role="radiogroup" aria-label="Colour">
      {ACCENTS.map((a) => { const on = a.at === (value || ORANGE); return <button key={a.at} type="button" role="radio" aria-checked={on} aria-label={a.name} title={a.name} className={on ? 'on' : ''} style={{ ['--at' as string]: a.at }} onClick={() => put(a.at)} />; })}
      <label className={own ? 'on' : ''} title="One of your own" style={{ ['--at' as string]: value || ORANGE }}><input type="color" aria-label="A colour of your own" value={value || ORANGE} onChange={(e) => put(e.target.value)} /></label>
    </span>
  );
}

/** the screen in small, the part in question lit: [x, y, w, h, class] over 132 × 78 */
type Box5 = [number, number, number, number, string?];
const SCREENS: Record<string, Box5[]> = {
  left: [[4, 14, 30, 56, 'a'], [37, 14, 54, 56, 'v'], [94, 14, 26, 56], [123, 14, 5, 56]],
  dock: [[4, 14, 87, 56, 'v'], [94, 14, 26, 17, 'a'], [94, 33, 26, 20], [94, 55, 26, 15], [123, 14, 5, 17, 'a'], [123, 33, 5, 20], [123, 55, 5, 15]],
  window: [[4, 14, 20, 56], [27, 14, 68, 56, 'v'], [98, 14, 30, 56], [30, 20, 72, 44, 'a']],
  bottom: [[4, 14, 20, 34], [27, 14, 68, 34, 'v'], [98, 14, 30, 34], [4, 51, 124, 20, 'a']],
  tab: [[4, 14, 124, 57, 'a']],
};
function Pics<T extends string>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className="fr-pics" role="radiogroup" aria-label={name}>
      {options.map(([v, l]) => (
        <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          <svg viewBox="0 0 132 78" aria-hidden="true"><rect width="132" height="78" className="b" /><rect x="4" y="4" width="124" height="7" rx="2" />
            {SCREENS[v].map(([x, y, w, h, c]) => <rect key={`${x} ${y}`} x={x} y={y} width={w} height={h} rx="2" className={c} />)}</svg>
          {l}</button>
      ))}
    </span>
  );
}

/** one setting: what it is, its control, and how it came (given: a changed one can be put back alone) */
interface Set1 { name: string; note?: string; big?: boolean; at: ReactNode; back?: () => void }
interface Group { title: string; rows: Set1[] }
const Row = ({ name, note, big, at, back }: Set1) => (
  <div className={`fr-sr ${big ? 'big' : ''}`}><div><b>{name}</b>{note && <p>{note}</p>}</div>
    {back && <button type="button" className="fr-ib" title="Back to how it came" aria-label={`${name}: back to how it came`} onClick={back}><Icon name="undo" size={13} /></button>}{at}</div>
);

function useInterface(): Group[] {
  const f = useFrame(), up = useUpdate((u) => u.said);
  const back = <K extends keyof FrameSet>(k: K) => (f[k] === FRAME_DEFAULTS[k] ? undefined : () => (k === 'assets' || k === 'sound' ? setWhere(k, 'window') : setFrame({ [k]: FRAME_DEFAULTS[k] })));
  const sw = (k: 'next' | 'openOnPick' | 'calm' | 'feel', name: string, note?: string): Set1 => ({ name, note, back: back(k), at: <Switch name={name} value={f[k]} onChange={(v) => setFrame({ [k]: v })} /> });
  // (open now: moved there at once; a tab of their own would come over this window, so it waits)
  const graphs = (v: GraphView) => { if (v !== 'tab' && graphsAt()) showGraphs(v); else setFrame({ graphs: v }); };
  const WHERE: [Where, string][] = [['window', 'A window'], ['bottom', 'Along the bottom']];
  return [
    { title: 'Where things are', rows: [
      { name: 'The list', note: 'Scene entities with Drive and Project, and each other workspace’s own list', big: true, back: back('list'), at: <Pics name="The list" value={f.list} options={[['left', 'A pane on the left'], ['dock', 'A tab in the dock']]} onChange={(list) => setFrame({ list, listOpen: true })} /> },
      { name: 'Assets open as', note: 'Drag the pane’s top edge to size it', big: true, back: back('assets'), at: <Pics name="Assets open as" value={f.assets} options={WHERE} onChange={(w) => setWhere('assets', w)} /> },
      { name: 'Sounds open as', big: true, back: back('sound'), at: <Pics name="Sounds open as" value={f.sound} options={WHERE} onChange={(w) => setWhere('sound', w)} /> },
      { name: 'Graphs open', note: 'The switch in their own bar moves them too', big: true, back: back('graphs'), at: <Pics name="Graphs open" value={f.graphs} options={[['dock', 'In the dock'], ['window', 'A window'], ['bottom', 'Along the bottom'], ['tab', 'A tab']]} onChange={graphs} /> },
    ] },
    { title: 'How it feels', rows: [
      { name: 'Colour', note: 'What is lit, picked or ready to press', back: back('accent'), at: <Accent value={f.accent} /> },
      { name: 'Tool, camera and tab buttons', back: back('size'), at: <Seg name="Button size" value={f.size} options={[[26, 'Small'], [30, 'Normal'], [36, 'Large']]} onChange={(size) => setFrame({ size })} /> },
      { name: 'Name and key on hover', back: back('tips'), at: <Seg name="Name and key on hover" value={f.tips} options={[['on', 'At once'], ['slow', 'After a moment'], ['off', 'Never']]} onChange={(tips) => setFrame({ tips })} /> },
      sw('next', 'Say what to do next', 'The grey line at the end of the options bar'),
      sw('openOnPick', 'Picking a thing opens its Properties'),
      sw('calm', 'Less movement', 'No fades and no sliding in the editor'),
      ...(canFeel() ? [sw('feel', 'Feel it on the trackpad', 'A light tap for a slider’s steps, a switch, a field, and what is dragged as it finds its place')] : []),
    ] },
    // (the desktop app alone)
    ...(up ? [{ title: `Clay ${up.now}`, rows: [{ name: 'Look for new versions', note: up.can ? 'Each time Clay opens. Nothing is fetched or changed until you press Update' : up.why, at: up.can ? <Switch name="Look for new versions" value={up.auto} onChange={autoUpdate} /> : undefined }] }] : []),
  ];
}

function useCamera(): Group[] {
  const v = useEditor((s) => s.zoomSpeed), set = useEditor((s) => s.setZoomSpeed);
  return [{ title: 'Moving about', rows: [
    { name: 'Zoom speed', note: 'The wheel, the Zoom tool and the zoom keys', back: v === 1 ? undefined : () => set(1),
      at: <span className="fr-rng"><input type="range" aria-label="Zoom speed" min={MIN_ZOOM_SPEED} max={MAX_ZOOM_SPEED} step={0.05} value={v} onChange={(e) => set(Number(e.target.value))} /><b>{v.toFixed(2)}×</b></span> },
    { name: 'Camera keys', note: `Orbit ${shown(keyOf('orbit')) || 'none'}, Pan ${shown(keyOf('pan')) || 'none'}, Fly ${shown(keyOf('fly')) || 'none'}`,
      at: <button type="button" className="fr-bt" onClick={() => useOpenNow.setState({ page: 'keys' })}>Change</button> },
  ] }];
}
function usePicture(): Group[] {
  const h = host(), [hold, setHold] = useState(h.frameHold.enabled), [perf, setPerf] = useState(h.perf.visible);
  return [{ title: 'While editing', rows: [
    { name: 'Quality', note: 'Reloads the page where you are; save first',
      at: <Seg name="Quality" value={h.q.preset} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]} onChange={(q) => h.reloadHere((u) => u.searchParams.set('q', q))} /> },
    { name: 'Hold the screen’s rate', note: 'Draws the city a little smaller when a frame would be late', at: <Switch name="Hold the screen’s rate" value={hold} onChange={(v) => { h.frameHold.setEnabled(v); setHold(v); }} /> },
    { name: 'Show the performance overlay', at: <Switch name="Show the performance overlay" value={perf} onChange={(v) => { if (v !== h.perf.visible) h.perf.toggle(); setPerf(v); }} /> },
  ] }];
}
function useSound(): Group[] {
  const on = useSyncExternalStore(onSoundOn, soundOn), v = useSoundView();
  return [{ title: 'Listening', rows: [
    { name: 'The game’s sound', at: <Switch name="The game’s sound" value={on} onChange={setSoundOn} /> },
    { name: 'Show sound in the view', note: `How far each placed sound carries${keyOf('soundview') ? ` (${shown(keyOf('soundview'))})` : ''}. Its options are in Debug, Sound`, at: <Switch name="Show sound in the view" value={v.on} onChange={(x) => v.put({ on: x })} /> },
  ] }];
}

/** a scheme as it looks, in a few words of a script */
const SAY: [Role | '', string][][] = [[['comment', '// it turns']], [['keyword', 'class '], ['class', 'Spin '], ['braces', '{']], [['', '  '], ['method', 'update'], ['parens', '('], ['parameter', 'dt'], ['parens', ')']], [['', '  '], ['self', 'this'], ['dot', '.'], ['property', 'turn '], ['operator', '+= '], ['number', '45']]];
function Swatches({ s, on, pick }: { s: Scheme; on: boolean; pick(): void }) {
  return <button type="button" role="radio" aria-checked={on} className={`fr-ink ${on ? 'on' : ''}`} onClick={pick}><pre style={{ background: s.ui.back, color: s.ui.text }}>{SAY.map((l, i) => <div key={i}>{l.map(([r, t], k) => <span key={k} style={r ? cssOf(markOf(s, r, 'js')) : undefined}>{t}</span>)}</div>)}</pre>{s.name}</button>;
}
function useCodePage(): Group[] {
  const s = useCodeSet(), now = schemeNow(s), own = !PRESETS.includes(now), file = useRef<HTMLInputElement>(null), [said, say] = useState('');
  return [
    { title: 'Colour scheme', rows: [
      { name: now.name, note: said || 'Yours too: in WebStorm or IntelliJ, Settings, Editor, Color Scheme, the gear, Export, and bring in the .icls file', big: true, back: s.scheme === CODE_DEFAULTS.scheme ? undefined : () => setCode({ scheme: CODE_DEFAULTS.scheme }),
        at: <div className="fr-inks"><span role="radiogroup" aria-label="Colour scheme">{schemes(s).map((x) => <Swatches key={x.name} s={x} on={x === now} pick={() => setCode({ scheme: x.name })} />)}</span>
          <span className="fr-own"><button type="button" className="fr-bt" onClick={() => file.current?.click()}>Bring one in…</button><button type="button" className="fr-bt" onClick={() => giveScheme(now)}>Save as a file</button>{own && <button type="button" className="fr-bt" onClick={() => dropScheme(now.name)}>Take it out</button>}
            <input ref={file} type="file" accept=".icls,.json,.xml" hidden aria-label="A colour scheme’s file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) bringScheme(f).then((n) => say(`${n} is brought in`), (x: Error) => say(x.message)); }} /></span></div> },
    ] },
    { title: 'Files', rows: [
      { name: 'Icons in colour', note: 'Off: the files’ icons are in the colour of the text beside them', back: s.icons === CODE_DEFAULTS.icons ? undefined : () => setCode({ icons: CODE_DEFAULTS.icons }), at: <Switch name="Icons in colour" value={s.icons === 'colour'} onChange={(on) => setCode({ icons: on ? 'colour' : 'plain' })} /> },
    ] },
    { title: 'What changed', rows: [
      { name: 'Shown', back: s.diff === CODE_DEFAULTS.diff ? undefined : () => setCode({ diff: CODE_DEFAULTS.diff }), at: <Seg name="What changed is shown" value={s.diff} options={[['split', 'Split'], ['unified', 'Unified']]} onChange={(diff) => setCode({ diff })} /> },
      { name: 'All files in one place', note: 'Off: a commit shows one file at a time', back: s.allFiles ? () => setCode({ allFiles: false }) : undefined, at: <Switch name="All files in one place" value={s.allFiles} onChange={(allFiles) => setCode({ allFiles })} /> },
    ] },
    { title: 'Letters', rows: [
      { name: 'Size', back: s.size === CODE_DEFAULTS.size ? undefined : () => setCode({ size: CODE_DEFAULTS.size }), at: <span className="fr-rng"><input type="range" aria-label="Size of the code’s letters" min={9} max={28} step={1} value={s.size} onChange={(e) => setCode({ size: Number(e.target.value) })} /><b>{s.size} px</b></span> },
      { name: 'Joined signs', note: '=> and !== as one sign, where the letters have them. JetBrains Mono is used if it is on this computer', back: s.joined ? undefined : () => setCode({ joined: true }), at: <Switch name="Joined signs" value={s.joined} onChange={(joined) => setCode({ joined })} /> },
    ] },
  ];
}
function useTabsPage(): Group[] {
  const t = useCodeSet((s) => s.tabs), d = CODE_DEFAULTS.tabs, back = (k: keyof typeof d) => (t[k] === d[k] ? undefined : () => setTabs({ [k]: d[k] }));
  return [{ title: 'In the Scripts window', rows: [
    { name: 'A file opens', back: back('opens'), at: <Seg name="A file opens" value={t.opens} options={[['beside', 'Beside the one in hand'], ['end', 'At the end']]} onChange={(opens) => setTabs({ opens })} /> },
    { name: 'Tabs in a group', note: 'One more closes the one longest not looked at. One that is not saved stays', back: back('most'), at: <Seg name="Tabs in a group" value={t.most} options={[[5, '5'], [10, '10'], [20, '20'], [0, 'Any number']]} onChange={(most) => setTabs({ most })} /> },
    { name: 'When one is closed, go to', back: back('then'), at: <Seg name="When one is closed, go to" value={t.then} options={[['left', 'The one before'], ['right', 'The one after']]} onChange={(then) => setTabs({ then })} /> },
    { name: 'A split goes', back: back('split'), at: <Seg name="A split goes" value={t.split} options={[['right', 'To the right'], ['down', 'Down']]} onChange={(split) => setTabs({ split })} /> },
  ] }];
}
function Picture({ name, src, off, set }: { name: string; src: string; off: boolean; set: (f: Blob | null) => void }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <span className="fr-own">
      {src && <img src={src} width={name === 'Icon' ? 40 : 71} height={40} alt={`${name}, as it is`} />}
      <button type="button" className="fr-bt" aria-label={`${name}: choose`} disabled={off} onClick={() => file.current?.click()}>Choose…</button>
      {src && <button type="button" className="fr-ib" aria-label={`${name}: take out`} title="Take out" disabled={off} onClick={() => set(null)}><Icon name="x" size={13} /></button>}
      <input ref={file} type="file" accept="image/*" aria-label={name} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) set(f); }} />
    </span>
  );
}
function useBuildPage(): Group[] {
  const b = useBuilds();
  return [
    { title: 'What this project is for', rows: b.targets.map((t) => ({ name: t.name, note: t.about, at: <Switch name={t.name} value={t.on} off={!b.sets} onChange={t.set} /> })) },
    { title: 'How it opens', rows: b.pictures.map((p) => ({ name: p.name, note: p.note, big: true, at: <Picture {...p} off={!b.sets} /> })) },
    { title: 'Make the game', rows: b.targets.filter((t) => t.ready && t.on).map((t) => ({ name: t.id === 'web' ? 'Export for the web' : t.id === 'mac' ? 'Export for the Mac' : `Export for ${t.name}`, big: true,
      note: !b.makes ? 'The machine the project is on exports it' : b.of === t.id && b.said ? b.said : 'Saves the project, then puts the game in its builds folder. It starts from the view you have now',
      at: <button type="button" className="fr-bt" aria-label={`Export for ${t.name}`} disabled={!!b.busy || !b.makes} onClick={() => b.make(t.id)}>{b.busy === t.id ? 'Exporting' : 'Export'}</button> })) },
    ...(b.said && !b.of ? [{ title: b.said, rows: [] }] : []),
  ];
}

function usePackPage(): Group[] {
  const p = usePacks();
  return [{ title: 'What this project can use besides', rows: p.packs.map((k) => ({ name: k.name, note: k.about, at: <Switch name={k.name} value={k.on} off={!p.sets} onChange={k.set} /> })) },
    { title: 'What a pack costs', rows: [{ name: 'Only where it is on', note: 'A pack that is off is not fetched, and not in an exported game. A change saves the project and opens it again. What you made with a pack stays in the project while it is off', at: null }] },
    ...(p.said ? [{ title: p.said, rows: [] }] : [])];
}

export function Settings() { return useOpenNow((s) => s.modal === 'settings') ? <Box /> : null; }
function Box() {
  const shownPages = pages(), page = useOpenNow((s) => s.page), now = shownPages.find((p) => p.id === page) ?? PAGES[0], [q, setQ] = useState(''), w = q.toLowerCase().trim();
  const all: Record<string, Group[]> = { ui: useInterface(), camera: useCamera(), picture: usePicture(), sound: useSound(), code: useCodePage(), tabs: useTabsPage(), builds: useBuildPage(), packs: usePackPage() };
  // (a search looks through every page at once, and the keys)
  const found = !w ? [] : shownPages.flatMap((p) => {
    const rows = (all[p.id] ?? []).flatMap((g) => g.rows.filter((r) => `${p.name} ${g.title} ${r.name} ${r.note ?? ''}`.toLowerCase().includes(w)));
    return rows.length ? [{ title: p.name, rows }] : [];
  });
  const keys = !!w && keysFound(w).length > 0;
  const go = (id: string) => { setQ(''); useOpenNow.setState({ page: id }); };
  const list = (gs: Group[]) => gs.map((g) => <section key={g.title}><h4>{g.title}</h4>{g.rows.map((r) => <Row key={r.name} {...r} />)}</section>);
  return (
    <Modal close={closeModal} name="settings" sizes={{ w: 920, h: 680, least: { w: 620, h: 360 } }} onEsc={() => { if (q) setQ(''); return !!q; }}>
      <div className="fr-mod fr-sets" role="dialog" aria-modal="true" aria-label="Settings">
        <header title={MODAL_HEAD}><h2>Settings</h2>
          <label className="fr-bfind"><Icon name="fr.search" size={13} /><input value={q} autoFocus placeholder="Search settings and keys" aria-label="Search settings and keys" onChange={(e) => setQ(e.target.value)} /></label>
          <span className="fr-sp" /><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <nav>{shownPages.map((p) => <button key={p.id} type="button" className={!w && p === now ? 'on' : ''} onClick={() => go(p.id)}><Icon name={p.icon} />{p.name}</button>)}
          <span className="fr-sp" />
          <button type="button" title="The dock's groups, the windows, the toolbox's place and everything on the Interface page"
            onClick={() => { resetDocks(); setWhere('assets', 'window'); setWhere('sound', 'window'); setFrame({ ...FRAME_DEFAULTS }); }}><Icon name="undo" />Reset the layout</button></nav>
        <div className="fr-page su-thin" key={w ? 'q' : now.id}>
          {w ? <>{list(found)}{keys && <Keymap q={q} />}{!found.length && !keys && <p className="fr-t3">Nothing by that name.</p>}</>
            : now.id === 'keys' ? <Keymap q="" /> : list(all[now.id])}
        </div>
      </div>
    </Modal>
  );
}
