// The game's own pieces of the status bar: where you are (while editing, when the HUD panel at the top hides: a pin
// whose drop-up shows it on hover), and the quality switch that sat at the top of the page. One 2 Hz timer reads the
// flight while the drop-up is open; nothing here renders per frame. The night switch is the Sky's time of day now and
// the trees' switch is in the Debug drop-up (Kobina, 15 Oct 2026). And the speaker: the game's sound on or off, kept in
// this browser (src/sound/master.ts).
import { useEffect, useState, useSyncExternalStore } from 'react';
import { onSoundOn, setSoundOn, soundOn } from '../../sound/master';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import type { FlightReadout } from '../host';
import type { PresetName } from '../../core/quality';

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

/** where you are: a pin, and on hover a drop-up with the place, the street, the height and the position */
export function LocationPin() {
  const [open, setOpen] = useState(false);
  const r = useReadout(open);
  const where = r ? (r.place ? `${r.place}${r.area ? ', ' + r.area : ''}` : 'Greater Accra') : '';
  return (
    <span className="status-tool loc-pin" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className={`status-tool-btn ${open ? 'on' : ''}`} title="Where you are" onClick={() => setOpen(!open)}>
        <Icon name="pin" size={14} />
      </button>
      {open && r && (
        <div className="status-dropup loc-drop" style={{ left: 0, right: 'auto' }}>
          <div className="status-dropup-title"><Icon name="pin" size={14} /> {where}</div>
          <div className="credits">
            {r.detail.map((d) => <p key={d}>{d}</p>)}
            <p><b>{Math.round(r.agl)}</b> m above the ground · {r.speed.toFixed(0)} m/s</p>
            <p>{r.lat.toFixed(5)}°N {Math.abs(r.lon).toFixed(5)}°{r.lon < 0 ? 'W' : 'E'}</p>
            <p>{r.buildings.toLocaleString()} of {r.totalBuildings.toLocaleString()} buildings loaded</p>
            {r.notes.map((n) => <p key={n} className="loc-note">{n}</p>)}
          </div>
        </div>
      )}
    </span>
  );
}

const PRESETS: { v: PresetName; label: string }[] = [
  { v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }, { v: 'ultra', label: 'Ultra' },
];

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

export function GameControls() {
  const h = host();
  return (
    <span className="gamectl">
      <SoundToggle />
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
