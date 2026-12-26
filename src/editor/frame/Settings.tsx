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
import { FRAME_DEFAULTS, closeModal, setFrame, setWhere, useFrame, useOpenNow, type FrameSet } from './prefs';
import { useSoundView } from './soundView';

const PAGES = [
  { id: 'ui', name: 'Interface', icon: 'g:panel' }, { id: 'keys', name: 'Keyboard', icon: 'fr.keys' }, { id: 'camera', name: 'Camera', icon: 'orbit' },
  { id: 'picture', name: 'Picture and speed', icon: 'fps' }, { id: 'sound', name: 'Sound', icon: 'sound' },
];

function Row({ name, note, children }: { name: string; note?: string; children: ReactNode }) {
  return <div className="fr-sr"><div><b>{name}</b>{note && <p>{note}</p>}</div>{children}</div>;
}
function Seg<T extends string | number>({ name, value, options, onChange }: { name: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <span className="fr-seg" role="radiogroup" aria-label={name}>{options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}</span>;
}
function Switch({ name, value, onChange }: { name: string; value: boolean; onChange: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={value} aria-label={name} className={`fr-sw ${value ? 'on' : ''}`} onClick={() => onChange(!value)}><i /></button>;
}

function Interface() {
  const f = useFrame(), set = (p: Partial<FrameSet>) => setFrame(p);
  return (
    <>
      <Row name="The list" note="A pane of its own on the left, or a tab in the dock">
        <Seg name="The list" value={f.list} options={[['left', 'Left pane'], ['dock', 'Dock tab']]} onChange={(list) => set({ list, listOpen: true })} /></Row>
      <Row name="Assets" note="A window over the view, or a pane along the bottom you can size">
        <Seg name="Assets" value={f.assets} options={[['window', 'Window'], ['bottom', 'Bottom pane']]} onChange={(w) => setWhere('assets', w)} /></Row>
      <Row name="Sounds"><Seg name="Sounds" value={f.sound} options={[['window', 'Window'], ['bottom', 'Bottom pane']]} onChange={(w) => setWhere('sound', w)} /></Row>
      <Row name="Button size" note="The toolbox, the camera bar and the dock's tabs">
        <Seg name="Button size" value={f.size} options={[[26, 'Small'], [30, 'Medium'], [36, 'Large']]} onChange={(size) => set({ size })} /></Row>
      <Row name="Names on hover"><Seg name="Names on hover" value={f.tips} options={[['on', 'At once'], ['slow', 'After a moment'], ['off', 'Never']]} onChange={(tips) => set({ tips })} /></Row>
      <Row name="Say what to do next" note="The grey line at the end of the options bar"><Switch name="Say what to do next" value={f.next} onChange={(next) => set({ next })} /></Row>
      <Row name="Open Properties when something is picked"><Switch name="Open Properties when something is picked" value={f.openOnPick} onChange={(openOnPick) => set({ openOnPick })} /></Row>
      <Row name="Less motion" note="No fades and no sliding in the editor"><Switch name="Less motion" value={f.calm} onChange={(calm) => set({ calm })} /></Row>
      <Row name="Start the layout again" note="The dock's groups, the windows, the toolbox's place and everything on this page">
        <button type="button" className="fr-bt" onClick={() => { resetDocks(); setWhere('assets', 'window'); setWhere('sound', 'window'); setFrame({ ...FRAME_DEFAULTS }); }}>Reset</button></Row>
    </>
  );
}

function Keys() {
  useKeys((s) => s.set);
  const [q, setQ] = useState(''), [rec, setRec] = useState<string | null>(null);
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
      <div className="fr-kt"><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an action or a key" aria-label="Find an action or a key" />
        <button type="button" className="fr-bt" onClick={() => { resetKeys(); setNo(null); }}>Put every key back</button></div>
      <p className="fr-t3">Click a key, then press the new one. Del clears it, Esc leaves it.</p>
      {groups.map((g) => (
        <div key={g} className="fr-kg"><h6>{g}</h6>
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
      {!w && <div className="fr-kg"><h6>Fixed</h6>{FIXED.map((f) => <div key={f.name} className="fr-kr fixed"><span>{f.name}</span><span className="fr-kc"><kbd>{shown(f.key)}</kbd></span></div>)}</div>}
      {!list.length && <p className="fr-t3">Nothing by that name.</p>}
    </>
  );
}

function Camera() {
  const v = useEditor((s) => s.zoomSpeed), set = useEditor((s) => s.setZoomSpeed);
  return (
    <>
      <Row name="Zoom speed" note="The wheel, the Zoom tool and the zoom keys">
        <span className="fr-rng"><input type="range" aria-label="Zoom speed" min={MIN_ZOOM_SPEED} max={MAX_ZOOM_SPEED} step={0.05} value={v} onChange={(e) => set(Number(e.target.value))} /><b>{v.toFixed(2)}×</b></span></Row>
      <Row name="Keys" note={`Orbit ${shown(keyOf('orbit')) || 'none'}, Pan ${shown(keyOf('pan')) || 'none'}, Fly ${shown(keyOf('fly')) || 'none'}`}>
        <button type="button" className="fr-bt" onClick={() => useOpenNow.setState({ page: 'keys' })}>Change</button></Row>
    </>
  );
}
function Picture() {
  const h = host(), [hold, setHold] = useState(h.frameHold.enabled), [perf, setPerf] = useState(h.perf.visible);
  return (
    <>
      <Row name="Hold the screen's rate" note="Draws the city a little smaller when a frame would be late"><Switch name="Hold the screen's rate" value={hold} onChange={(v) => { h.frameHold.setEnabled(v); setHold(v); }} /></Row>
      <Row name="Performance overlay"><Switch name="Performance overlay" value={perf} onChange={(v) => { if (v !== h.perf.visible) h.perf.toggle(); setPerf(v); }} /></Row>
      <Row name="Quality" note="Reloads the page where you are; save first">
        <Seg name="Quality" value={h.q.preset} options={[['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']]} onChange={(q) => h.reloadHere((u) => u.searchParams.set('q', q))} /></Row>
    </>
  );
}
function Sound() {
  const on = useSyncExternalStore(onSoundOn, soundOn), v = useSoundView();
  return (
    <>
      <Row name="The game's sound"><Switch name="The game's sound" value={on} onChange={setSoundOn} /></Row>
      <Row name="Show sound in the view" note={`How far each placed sound carries${keyOf('soundview') ? ` (${shown(keyOf('soundview'))})` : ''}. Its options are in Debug, Sound`}><Switch name="Show sound in the view" value={v.on} onChange={(x) => v.put({ on: x })} /></Row>
    </>
  );
}

export function Settings() { return useOpenNow((s) => s.modal === 'settings') ? <Box /> : null; }
function Box() {
  const page = useOpenNow((s) => s.page), now = PAGES.find((p) => p.id === page) ?? PAGES[0];
  return (
    <div className="fr-veil" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } }}>
      <div className="fr-mod fr-sets" role="dialog" aria-modal="true" aria-label="Settings">
        <header><h2>Settings</h2><button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <nav>{PAGES.map((p) => <button key={p.id} type="button" className={p === now ? 'on' : ''} onClick={() => useOpenNow.setState({ page: p.id })}><Icon name={p.icon} />{p.name}</button>)}</nav>
        <div className="fr-page su-thin" key={now.id}>
          <h3>{now.name}</h3>
          {now.id === 'ui' ? <Interface /> : now.id === 'keys' ? <Keys /> : now.id === 'camera' ? <Camera /> : now.id === 'picture' ? <Picture /> : <Sound />}
        </div>
      </div>
    </div>
  );
}
