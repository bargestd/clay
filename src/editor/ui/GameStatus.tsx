// The game's own pieces of the status bar: where you are (while editing: the HUD panel at the top hides then), and
// the quality and night switches that sat at the top of the page (and what extensions add: the trees). One 2 Hz
// timer reads the flight; nothing here renders per frame.
import { useEffect, useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import type { FlightReadout } from '../host';
import type { PresetName } from '../../core/quality';
import { statusControlList } from '../extensions';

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

export function FlightLine() {
  const editing = useEditor((s) => s.editing);
  const r = useReadout(editing);
  if (!r) return null;
  const where = r.place ? `${r.place}${r.area ? ', ' + r.area : ''}` : 'Greater Accra';
  return (
    <span className="flightline" title={[where, ...r.detail, ...r.notes].join(' · ')}>
      <em>{where}</em>{r.detail.length ? ` · ${r.detail.join(' · ')}` : ''} · <b>{Math.round(r.agl)}</b> m up ·{' '}
      {r.lat.toFixed(4)}°N {Math.abs(r.lon).toFixed(4)}°{r.lon < 0 ? 'W' : 'E'}
    </span>
  );
}

const PRESETS: { v: PresetName; label: string }[] = [
  { v: 'low', label: 'Low' }, { v: 'medium', label: 'Medium' }, { v: 'high', label: 'High' }, { v: 'ultra', label: 'Ultra' },
];

export function GameControls() {
  const h = host();
  const [night, setNight] = useState(h.night());
  // the N key switches night too: follow it
  useEffect(() => {
    const t = setInterval(() => setNight(h.night()), 500);
    return () => clearInterval(t);
  }, [h]);
  return (
    <span className="gamectl">
      <select
        aria-label="Quality (reloads where you are)"
        title="Quality (reloads where you are)"
        value={h.q.preset}
        onChange={(e) => h.reloadHere((u) => u.searchParams.set('q', e.target.value))}
      >
        {PRESETS.map((p) => <option key={p.v} value={p.v}>{p.label}</option>)}
      </select>
      <button className={`status-tool-btn ${night ? 'on' : ''}`} title="Night (N)" onClick={() => { h.setNight(!h.night()); setNight(h.night()); }}>
        <Icon name="night" size={13} /> Night
      </button>
      {statusControlList().map((C, i) => <C key={i} />)}
    </span>
  );
}
