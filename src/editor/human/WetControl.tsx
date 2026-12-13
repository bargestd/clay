// The wet in the status bar, beside the wind (Kobina, 28 Nov 2026: "let's implement sweating, body and clothes wetness
// for when a character gets wet from emerging from water of rain drenched"). Its button names how wet the character
// is and opens a drop-up with:
// - the presets (src/human/wet.ts WET_PRESETS): a glow to drenched in sweat, a shower to soaked, waist-deep to out of
//   the water;
// - the three amounts (sweat, rain, how high the water came, a share of the body's height);
// - how fast it dries: held as set, or the sim at real time or faster. The readout shows each surface as it is now.
// One wet for the skin, the clothes and the hair: the stage's (stage.ts setWet, its sim), as the wind is the hair's and
// the cloth's.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Icon } from '@sculptor/ui/icons';
import RangeSlider from '@sculptor/ui/RangeSlider';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import type { HumanEditor } from './model';
import { WET_PRESETS, isWet, wetFrom, type WetLevels } from '../../human/wet';

/** the amounts as set (sweat and rain 0..1, the water a share of the height), how fast it dries (0 held), and each
 *  surface now (0..1: its wettest source) while it dries */
export const useWet = create<{ sweat: number; rain: number; water: number; drying: number; now: { skin: number; cloth: number; hair: number } | null }>(() => ({
  sweat: 0, rain: 0, water: 0, drying: 0, now: null,
}));

/** how fast it may dry: held, real time, and faster to watch it */
const DRYING = [{ v: 0, name: 'Hold' }, { v: 1, name: 'Real time' }, { v: 20, name: '×20' }, { v: 120, name: '×120' }] as const;

/** how high the water came, by the body */
const waterName = (w: number) => (w <= 0.02 ? 'Not in the water' : w < 0.3 ? 'Up to the knees' : w < 0.5 ? 'Up to the thighs' : w < 0.64 ? 'Up to the waist'
  : w < 0.76 ? 'Up to the chest' : w < 0.86 ? 'Up to the shoulders' : w < 0.95 ? 'Up to the chin' : 'Over the head');
const pct = (v: number) => `${Math.round(v * 100)}%`;
const most = (l: WetLevels) => Math.max(l.sweat, l.rain, l.soak);

/** the wet as set onto the stage (when it is ready and on every change), and the stage's drying back into the readout */
export function useWetSync(editor: HumanEditor, ready = true): void {
  useEffect(() => {
    if (!ready) return;
    let set = '';
    const put = () => {
      const st = editor.stage, w = useWet.getState();
      if (!st) return;
      st.wetDrying = w.drying;
      // (the amounts again only when they changed: the drying keeps going through a change of its pace)
      const key = `${w.sweat}|${w.rain}|${w.water}`;
      if (key !== set) { set = key; st.setWet(wetFrom(w.sweat, w.rain, w.water * st.bodyHeight)); }
      st.redraw();
    };
    put();
    const unsub = useWet.subscribe(put);
    let last = 0;
    const st = editor.stage;
    if (st) st.onWetStep = () => {
      const t = performance.now();
      if (t - last < 200) return;
      last = t;
      const s = st.wetSim;
      useWet.setState({ now: isWet(s.skin) || isWet(s.cloth) || isWet(s.hair) ? { skin: most(s.skin), cloth: most(s.cloth), hair: most(s.hair) } : { skin: 0, cloth: 0, hair: 0 } });
    };
    return () => { unsub(); if (st) st.onWetStep = null; };
  }, [editor, ready]);
}

export function WetControl() {
  const w = useWet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useDismissOnOutside(open, ref, () => setOpen(false));
  const preset = WET_PRESETS.find((p) => Math.abs(p.sweat - w.sweat) < 0.005 && Math.abs(p.rain - w.rain) < 0.005 && Math.abs(p.water - w.water) < 0.005);
  const wet = w.sweat > 0 || w.rain > 0 || w.water > 0.02;
  const dry = !!w.now && w.now.skin === 0 && w.now.cloth === 0 && w.now.hair === 0;
  const name = !wet ? 'Dry' : dry ? 'Dried off' : preset?.name ?? 'Wet';
  // (an amount set afresh: wet as set again, the readout from there)
  const set = (o: Partial<{ sweat: number; rain: number; water: number }>) => useWet.setState({ ...o, now: null });
  return (
    <span className="chm-wet status-tool" ref={ref}>
      {open && (
        <div className="status-dropup chm-wet-pop" role="dialog" aria-label="Wet">
          <div className="status-dropup-title"><Icon name="chm.wet" size={14} /> Wet</div>
          <div className="status-dropup-body chm-wet-body">
            <div className="chm-seg chm-wet-presets">
              {WET_PRESETS.map((p) => (
                <button key={p.id} type="button" className={preset?.id === p.id ? 'on' : ''} onClick={() => set({ sweat: p.sweat, rain: p.rain, water: p.water })}>{p.name}</button>
              ))}
            </div>
            <RangeSlider label="Sweat" value={w.sweat} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ sweat: v })} />
            <RangeSlider label="Rain" value={w.rain} min={0} max={1} step={0.01} format={pct} onChange={(v) => set({ rain: v })} />
            <RangeSlider label={`Water: ${waterName(w.water).toLowerCase()}`} value={w.water} min={0} max={1.1} step={0.01} format={pct} onChange={(v) => set({ water: v < 0.02 ? 0 : v })} />
            <div className="chm-wet-dry">
              <span>Dry off</span>
              <div className="chm-seg">
                {DRYING.map((d) => (
                  <button key={d.v} type="button" className={w.drying === d.v ? 'on' : ''} title={d.v ? `Dry at ${d.v === 1 ? 'real time' : `${d.v} times real time`}: the skin in minutes, the hair in ten, the clothes in twenty and more` : 'Held as set'}
                    onClick={() => useWet.setState({ drying: d.v })}>{d.name}</button>
                ))}
              </div>
            </div>
            <div className="chm-wind-foot">
              <span>{w.now && wet ? `Now: skin ${pct(w.now.skin)} · clothes ${pct(w.now.cloth)} · hair ${pct(w.now.hair)}` : wet ? 'Wet as set' : 'Dry'}</span>
              <button type="button" className="chm-link" disabled={!wet} onClick={() => set({ sweat: 0, rain: 0, water: 0 })}>Dry</button>
            </div>
          </div>
        </div>
      )}
      <button type="button" className={`chm-wet-btn${open ? ' open' : ''}${wet && !dry ? ' on' : ''}`} aria-haspopup="dialog" aria-expanded={open}
        title={`Wet: ${name.toLowerCase()}. Click for sweat, rain and water`} onClick={() => setOpen((v) => !v)}>
        <Icon name="chm.wet" size={13} /><span>{name}</span>
      </button>
    </span>
  );
}
