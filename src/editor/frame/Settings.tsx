// Settings (Kobina, 26 Dec 2026: "in our current app we don't have settings: we need it"): how the editor is laid out,
// the keymap, the camera, the picture and speed, the sound. Every control here does something now; nothing is a promise.
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { MAX_ZOOM_SPEED, MIN_ZOOM_SPEED } from '@sculptor/viewport/zoomGesture';
import { onSoundOn, setSoundOn, soundOn } from '../../sound/master';
import { host } from '../host';
import { resetDocks } from '../ui/dockFloat';
import { FIXED, bindings, clash, comboOf, firstKey, keyOf, resetKeys, setKey, shown, useKeys, type Binding } from './keys';
import { FRAME_DEFAULTS, closeModal, setFrame, setWhere, useFrame, useOpenNow, type FrameSet, type Where } from './prefs';
import { useSoundView } from './soundView';

const PAGES = [
  { id: 'ui', name: 'Interface', icon: 'g:panel' }, { id: 'keys', name: 'Keymap', icon: 'fr.keys' }, { id: 'camera', name: 'Camera', icon: 'orbit' },
  { id: 'picture', name: 'Picture and speed', icon: 'fps' }, { id: 'sound', name: 'Sound', icon: 'sound' },
];

function Seg<T extends string | number>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <span className="fr-seg" role="radiogroup" aria-label={name}>{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</span>;
}
function Switch({ name, value, onChange }: { name: string; value: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={name} className={`fr-sw ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><i /></button>;
}

/** the screen in small, the part in question lit: [x, y, w, h, class] over 132 × 78 */
type Box5 = [number, number, number, number, string?];
const SCREENS: Record<string, Box5[]> = {
  left: [[4, 14, 30, 56, 'a'], [37, 14, 54, 56, 'v'], [94, 14, 26, 56], [123, 14, 5, 56]],
  dock: [[4, 14, 87, 56, 'v'], [94, 14, 26, 17, 'a'], [94, 33, 26, 20], [94, 55, 26, 15], [123, 14, 5, 17, 'a'], [123, 33, 5, 20], [123, 55, 5, 15]],
  window: [[4, 14, 20, 56], [27, 14, 68, 56, 'v'], [98, 14, 30, 56], [30, 20, 72, 44, 'a']],
  bottom: [[4, 14, 20, 34], [27, 14, 68, 34, 'v'], [98, 14, 30, 34], [4, 51, 124, 20, 'a']],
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
  const f = useFrame();
  const back = <K extends keyof FrameSet>(k: K) => (f[k] === FRAME_DEFAULTS[k] ? undefined : () => (k === 'assets' || k === 'sound' ? setWhere(k, 'window') : setFrame({ [k]: FRAME_DEFAULTS[k] })));
  const sw = (k: 'next' | 'openOnPick' | 'calm', name: string, note?: string): Set1 => ({ name, note, back: back(k), at: <Switch name={name} value={f[k]} onChange={(v) => setFrame({ [k]: v })} /> });
  const WHERE: [Where, string][] = [['window', 'A window'], ['bottom', 'Along the bottom']];
  return [
    { title: 'Where things are', rows: [
      { name: 'The list', note: 'Entities, and each other workspace’s own list', big: true, back: back('list'), at: <Pics name="The list" value={f.list} options={[['left', 'A pane on the left'], ['dock', 'A tab in the dock']]} onChange={(list) => setFrame({ list, listOpen: true })} /> },
      { name: 'Assets open as', note: 'Drag the pane’s top edge to size it', big: true, back: back('assets'), at: <Pics name="Assets open as" value={f.assets} options={WHERE} onChange={(w) => setWhere('assets', w)} /> },
      { name: 'Sounds open as', big: true, back: back('sound'), at: <Pics name="Sounds open as" value={f.sound} options={WHERE} onChange={(w) => setWhere('sound', w)} /> },
    ] },
    { title: 'How it feels', rows: [
      { name: 'Tool, camera and tab buttons', back: back('size'), at: <Seg name="Button size" value={f.size} options={[[26, 'Small'], [30, 'Normal'], [36, 'Large']]} onChange={(size) => setFrame({ size })} /> },
      { name: 'Name and key on hover', back: back('tips'), at: <Seg name="Name and key on hover" value={f.tips} options={[['on', 'At once'], ['slow', 'After a moment'], ['off', 'Never']]} onChange={(tips) => setFrame({ tips })} /> },
      sw('next', 'Say what to do next', 'The grey line at the end of the options bar'),
      sw('openOnPick', 'Picking a thing opens its Properties'),
      sw('calm', 'Less movement', 'No fades and no sliding in the editor'),
    ] },
  ];
}

function Keys({ q }: { q: string }) {
  useKeys((s) => s.set);
  const [rec, setRec] = useState<string | null>(null);
  const [no, setNo] = useState<{ at: string; key: string; why?: string; with: Binding[] } | null>(null);
  // (the press is taken before anything else hears it, the editor's own keys included)
  useEffect(() => {
    if (!rec) return;
    const down = (e: KeyboardEvent) => {
      const k = comboOf(e);
      e.preventDefault(); e.stopImmediatePropagation();
      if (!k) return;
      setRec(null);
      if (k === 'Esc') return;
      if (k === 'Del' && rec !== 'delete') { setKey(rec, ''); setNo(null); return; }
      const c = clash(rec, k);
      if (c.why || c.with.length) setNo({ at: rec, key: k, ...c }); else { setKey(rec, k); setNo(null); }
    };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, [rec]);
  const w = q.toLowerCase().trim(), list = bindings().filter((b) => !w || `${b.name} ${b.group} ${shown(b.key)}`.toLowerCase().includes(w));
  const groups = [...new Set(list.map((b) => b.group))];
  return (
    <>
      {!w && <div className="fr-kt"><p className="fr-t3">Click a key, then press the new one. Del clears it, Esc leaves it.</p>
        <button type="button" className="fr-bt" onClick={() => { resetKeys(); setNo(null); }}>Put every key back</button></div>}
      {groups.map((g) => (
        <div key={g} className="fr-kg"><h4>{g}</h4>
          {list.filter((b) => b.group === g).map((b) => (
            <div key={b.at} className="fr-kr">
              {b.icon && <Icon name={b.icon} />}<span>{b.name}</span>
              {b.key !== firstKey(b.at) && <button type="button" className="fr-ib" title={`Back to ${shown(firstKey(b.at)) || 'no key'}`} aria-label={`Put ${b.name}'s key back`}
                onClick={() => { const k = firstKey(b.at), c = k ? clash(b.at, k) : { with: [] }; if (c.with.length) setNo({ at: b.at, key: k, ...c }); else setKey(b.at, k); }}><Icon name="undo" size={13} /></button>}
              <button type="button" className={`fr-kc ${rec === b.at ? 'rec' : ''}`} aria-label={`${b.name}: ${shown(b.key) || 'no key'}`} onClick={() => { setNo(null); setRec(rec === b.at ? null : b.at); }}>
                {rec === b.at ? 'Press a key' : b.key ? <kbd>{shown(b.key)}</kbd> : <i>none</i>}</button>
              {no?.at === b.at && (
                <p className="fr-kn" role="alert">{no.why ? `${no.why}.` : `${shown(no.key)} is ${no.with.map((x) => x.name).join(' and ')}.`}
                  {!no.why && <button type="button" className="fr-bt" onClick={() => { setKey(no.at, no.key, no.with.map((x) => x.at)); setNo(null); }}>Take it</button>}
                  <button type="button" className="fr-bt" onClick={() => setNo(null)}>Leave it</button></p>
              )}
            </div>
          ))}
        </div>
      ))}
      {!w && <div className="fr-kg"><h4>Fixed</h4>{FIXED.map((f) => <div key={f.name} className="fr-kr fixed"><span>{f.name}</span><span className="fr-kc"><kbd>{shown(f.key)}</kbd></span></div>)}</div>}
    </>
  );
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

export function Settings() { return useOpenNow((s) => s.modal === 'settings') ? <Box /> : null; }
function Box() {
  const page = useOpenNow((s) => s.page), now = PAGES.find((p) => p.id === page) ?? PAGES[0], [q, setQ] = useState(''), w = q.toLowerCase().trim();
  const all: Record<string, Group[]> = { ui: useInterface(), camera: useCamera(), picture: usePicture(), sound: useSound() };
  // (a search looks through every page at once, and the keys)
  const found = !w ? [] : PAGES.flatMap((p) => {
    const rows = (all[p.id] ?? []).flatMap((g) => g.rows.filter((r) => `${p.name} ${g.title} ${r.name} ${r.note ?? ''}`.toLowerCase().includes(w)));
    return rows.length ? [{ title: p.name, rows }] : [];
  });
  const keys = !!w && bindings().some((b) => `${b.name} ${b.group} ${shown(b.key)}`.toLowerCase().includes(w));
  const go = (id: string) => { setQ(''); useOpenNow.setState({ page: id }); };
  const list = (gs: Group[]) => gs.map((g) => <section key={g.title}><h4>{g.title}</h4>{g.rows.map((r) => <Row key={r.name} {...r} />)}</section>);
  return (
    <div className="fr-veil" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); if (q) setQ(''); else closeModal(); } }}>
      <div className="fr-mod fr-sets" role="dialog" aria-modal="true" aria-label="Settings">
        <header><h2>Settings</h2>
          <label className="fr-bfind"><Icon name="fr.search" size={13} /><input value={q} autoFocus placeholder="Search settings and keys" aria-label="Search settings and keys" onChange={(e) => setQ(e.target.value)} /></label>
          <span className="fr-sp" /><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <nav>{PAGES.map((p) => <button key={p.id} type="button" className={!w && p === now ? 'on' : ''} onClick={() => go(p.id)}><Icon name={p.icon} />{p.name}</button>)}
          <span className="fr-sp" />
          <button type="button" title="The dock's groups, the windows, the toolbox's place and everything on the Interface page"
            onClick={() => { resetDocks(); setWhere('assets', 'window'); setWhere('sound', 'window'); setFrame({ ...FRAME_DEFAULTS }); }}><Icon name="undo" />Reset the layout</button></nav>
        <div className="fr-page su-thin" key={w ? 'q' : now.id}>
          {w ? <>{list(found)}{keys && <Keys q={q} />}{!found.length && !keys && <p className="fr-t3">Nothing by that name.</p>}</>
            : now.id === 'keys' ? <Keys q="" /> : list(all[now.id])}
        </div>
      </div>
    </div>
  );
}
