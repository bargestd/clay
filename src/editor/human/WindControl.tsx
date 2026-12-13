// The wind in the status bar (Kobina, 26 Nov: "add a wind toggle (and its current speed value to the right of it
// looking like a text input but popping out a drop up with a slider for changing the value in it) to the status bar").
// It sets the world's one wind (src/core/wind.ts; Kobina, 7 Dec 2026: "wind (direction, speed, etc) should have a
// single source of truth"): the hair and the clothes here, the flags, the grass and the rest of the city all feel the
// same air, each in its own way. The check box stills it (its speed kept for when it is checked again); the drop-up
// sets its speed and the side it comes from. The drop-up is Clay's status bar's (StatusToolbox.tsx: `status-tool`,
// `status-dropup`; a press outside or Escape closes it).
import { useRef, useState, useSyncExternalStore } from 'react';
import { Icon } from '@sculptor/ui/icons';
import RangeSlider from '@sculptor/ui/RangeSlider';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { SEA_BREEZE, onWind, setWind, wind } from '../../core/wind';

/** the slider's range in m/s: light air to a strong breeze (a storm's 12 is the Weather row's) */
const LOW = 0.5, HIGH = 15;
/** the Beaufort scale's name for a speed */
const named = (mps: number) => (mps < 1.6 ? 'Light air' : mps < 3.4 ? 'A light breeze' : mps < 5.5 ? 'A gentle breeze' : mps < 8 ? 'A moderate breeze' : mps < 10.8 ? 'A fresh breeze' : 'A strong breeze');
/** the compass side, named (from where it blows) */
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const sideOf = (deg: number) => SIDES[Math.round(deg / 45) % 8];
/** the speed it had before it was stilled, for the check box to bring back */
let lastSpeed = SEA_BREEZE.speed;

const useWind = () => useSyncExternalStore(onWind, () => wind.version);

export function WindControl() {
  useWind();
  const mps = wind.speed, on = mps > 0;
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useDismissOnOutside(open, ref, () => setOpen(false));
  const check = (v: boolean) => {
    if (!v) { if (wind.speed > 0) lastSpeed = wind.speed; setWind({ speed: 0 }); } else setWind({ speed: lastSpeed > 0 ? lastSpeed : SEA_BREEZE.speed });
  };
  const shown = on ? mps : lastSpeed;
  return (
    <span className="chm-wind" role="group" aria-label="Wind">
      {/* (a check box, Kobina, 26 Nov: "add a checkbox to the wind toggle") */}
      <label className={`chm-wind-check${on ? ' on' : ''}`}
        title={on ? `Wind: ${mps.toFixed(1)} m/s from the ${sideOf(wind.from)}, through the hair and the clothes and the whole city (one wind for everything). Uncheck to still it` : 'Wind: still air, everywhere. Check for the breeze back'}>
        <input type="checkbox" checked={on} onChange={(e) => check(e.target.checked)} />
        <Icon name="wind" size={13} /><span>Wind</span>
      </label>
      <span className="status-tool" ref={ref}>
        {open && (
          <div className="status-dropup chm-wind-pop" role="dialog" aria-label="Wind">
            <div className="status-dropup-title"><Icon name="wind" size={14} /> Wind</div>
            <div className="status-dropup-body chm-wind-body">
              <RangeSlider value={Math.min(HIGH, Math.max(LOW, shown))} min={LOW} max={HIGH} step={0.1} showMinMax
                format={(v) => `${v.toFixed(1)} m/s`} onChange={(v) => { lastSpeed = v; setWind({ speed: v }); }} />
              <RangeSlider value={wind.from} min={0} max={359} step={1} showMinMax
                format={(v) => `from ${Math.round(v)}°`} onChange={(v) => setWind({ from: v })} />
              <div className="chm-wind-foot">
                <span>{on ? `${named(mps)} from the ${sideOf(wind.from)}` : 'Still air'}</span>
                <button type="button" className="chm-link" title={`Back to Accra's sea breeze: ${SEA_BREEZE.speed.toFixed(1)} m/s from the ${sideOf(SEA_BREEZE.from)}`}
                  disabled={mps === SEA_BREEZE.speed && wind.from === SEA_BREEZE.from}
                  onClick={() => { lastSpeed = SEA_BREEZE.speed; setWind({ speed: SEA_BREEZE.speed, from: SEA_BREEZE.from }); }}>Sea breeze</button>
              </div>
            </div>
          </div>
        )}
        <button type="button" className={`chm-wind-speed${open ? ' open' : ''}${on ? '' : ' off'}`} aria-haspopup="dialog" aria-expanded={open}
          title={`The wind: ${shown.toFixed(1)} m/s${on ? '' : ' (still now)'} from ${Math.round(wind.from)}°. Click for its speed and side`}
          onClick={() => setOpen((v) => !v)}>
          <span>{shown.toFixed(1)}</span><small>m/s</small>
        </button>
      </span>
    </span>
  );
}
