// The game's own pieces of the status bar: where you are (while editing, when the HUD panel at the top hides: a pin
// with the place's name, the rest in its drop-up), and the quality switch that sat at the top of the page. One 2 Hz timer reads the
// flight while the drop-up is open; nothing here renders per frame. The night switch is the Sky's time of day now and
// the trees' switch is in the Debug drop-up (Kobina, 15 Oct 2026). And the speaker: the game's sound on or off, kept in
// this browser (src/sound/master.ts). Beside it the freeze frame: the scene stands still, the camera flies on. Before it
// the camera: the game's or the editor's (Kobina, 25 Oct 2026).
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MENU_ITEM, type MenuItem } from '@sculptor/core/contextMenu';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { menuAt } from './dockFloat';
import { onSoundOn, setSoundOn, soundOn } from '../../sound/master';
import { frozen, onFrozen, setFrozen } from '../../core/freeze';
import { Icon } from '@sculptor/ui/icons';
import { game } from '../game';
import { host } from '../host';
import type { FlightReadout } from '../host';
import type { PresetName } from '../../core/quality';
import type { CameraView } from '../../game/game';
import { FaultsButton } from '../engine/Faults';
import { GraphsButton } from './GraphEditor';

/** the flight, twice a second, while `on` */
function useReadout(on: boolean): FlightReadout | null {
  const [r, setR] = useState<FlightReadout | null>(null);
  useEffect(() => {
    if (!on) return;
    const tick = () => setR(host().readout());
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [on]);
  return on ? r : null;
}

/** the name of the place under the view, once a second; drawn again only when it changes */
function usePlace(): string {
  const [name, setName] = useState('');
  useEffect(() => {
    const tick = () => { const r = host().readout(); setName(r.area || r.place || 'Greater Accra'); };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  return name;
}

/** where you are, as the drawing has it (Kobina, 26 Dec 2026): a pin and the place's name; a click opens the rest as rows */
export function LocationPin() {
  const [open, setOpen] = useState(false), ref = useRef<HTMLSpanElement>(null);
  const name = usePlace(), r = useReadout(open);
  useDismissOnOutside(open, ref, () => setOpen(false));
  const rows: [string, string][] = r ? [
    ['Place', r.place ? `${r.place}${r.area ? ', ' + r.area : ''}` : 'Greater Accra'],
    ['Height', `${Math.round(r.agl)} m`], ['Flying speed', `${Math.round(r.speed * 3.6)} km/h`],
    ...(game().city ? [['Latitude', r.lat.toFixed(5)], ['Longitude', r.lon.toFixed(5).replace('-', '−')],
      ['Buildings loaded', `${r.buildings.toLocaleString()} of ${r.totalBuildings.toLocaleString()}`]] as [string, string][] : []),
  ] : [];
  return (
    <span className="status-tool loc-pin" ref={ref}>
      <button type="button" className={`status-tool-btn fr-stn ${open ? 'on' : ''}`} title="Where you are" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="pin" size={14} /><span>{name}</span>
      </button>
      {open && r && (
        <div className="status-dropup loc-drop" role="dialog" aria-label="Where you are">
          <div className="status-dropup-title">Where you are</div>
          <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {r.detail.map((d) => <p key={d}>{d}</p>)}
          {r.notes.map((n) => <p key={n} className="loc-note">{n}</p>)}
        </div>
      )}
    </span>
  );
}

const PRESETS: { v: PresetName; label: string }[] = [
  { v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }, { v: 'ultra', label: 'Ultra' },
];

const CAMERAS: { v: CameraView; label: string; note: string }[] = [
  { v: 'editor', label: 'Editor', note: 'Flies free while the game runs on (its keys off)' },
  { v: 'game', label: 'Game', note: 'Follows you, on foot or at the wheel' },
];

/** whose camera the view is, by name, and a menu of the two (src/game/game.ts CameraView) */
function CameraPick() {
  const cam = host().gameCamera, view = useSyncExternalStore(cam.on, cam.get), now = view ?? 'editor';
  return (
    <button type="button" className="status-tool-btn fr-stn cam-pick" title="Camera" aria-haspopup="menu" onClick={(e) => {
      const r = e.currentTarget.getBoundingClientRect();
      menuAt([{ id: 'camera', items: CAMERAS.map((c) => ({ kind: MENU_ITEM.RADIO, id: c.v, label: `${c.label} camera`, checked: now === c.v, hint: c.note,
        disabled: view === null && c.v === 'game' ? 'Press Play first' : undefined, run: () => cam.set(c.v) }) as MenuItem) }], { x: r.left, y: r.top - 6 });
    }}><Icon name="fr.camera" size={14} /><span>{CAMERAS.find((c) => c.v === now)!.label}</span></button>
  );
}

/** the game's sound, on or off (the surf, the traffic, the markets, the weather, the placed sounds, the horns) */
function SoundToggle() {
  const on = useSyncExternalStore(onSoundOn, soundOn);
  return (
    <button type="button" className={`status-tool-btn ${on ? '' : 'on'}`} aria-pressed={!on}
      title={on ? 'Sound on: click to turn the game\'s sound off' : 'Sound off: click to turn the game\'s sound on'}
      onClick={() => setSoundOn(!on)}>
      <Icon name={on ? 'sound.on' : 'sound.off'} size={14} />
    </button>
  );
}

/** the freeze frame: the scene stands still and the camera still flies (src/core/freeze.ts) */
function FreezeToggle() {
  const on = useSyncExternalStore(onFrozen, frozen);
  return (
    <button type="button" className={`status-tool-btn ${on ? 'on' : ''}`} aria-pressed={on}
      title={on ? 'Frozen: click to let the scene move again' : 'Freeze the frame: nothing moves, the camera still flies'}
      onClick={() => setFrozen(!on)}>
      <Icon name={on ? 'freeze.on' : 'freeze.off'} size={14} />
    </button>
  );
}

export function GameControls() {
  const h = host();
  return (
    <span className="gamectl">
      {game().plays && <><CameraPick /><SoundToggle /></>}
      <FreezeToggle />
      {game().plays && <GraphsButton />}
      <FaultsButton />
      <select
        aria-label="Quality (reloads where you are)"
        title="Quality (reloads where you are)"
        value={h.q.preset}
        onChange={(e) => h.reloadHere((u) => u.searchParams.set('q', e.target.value))}
      >
        {PRESETS.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}
      </select>
    </span>
  );
}
