// The plants extension's pieces of the editor's UI: the Assets panel's plants, the Place Plant tool's bar, and the
// Trees switch in the status bar.
import { useState } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import RangeSlider from '@sculptor/ui/RangeSlider';
import { host } from '../../host';
import { useTools } from '../../tools';
import { armTool } from '../../toolAvailability';
import type { BrowseItem } from '../../frame/browse';
import { SPECIES_NAMES } from './module';
import { choices, take } from './choice';
import { VEG_BEND_MAX, VEG_BEND_STEP } from '../../../veg/species';

export function usePlantItems(): BrowseItem[] {
  const tool = useEditor((s) => s.activeTool), kind = useTools((s) => s.plantSpecies);
  const own = choices();
  if (own) return own.map((c, i): BrowseItem => ({
    id: `plant:${i}`, name: c.name, cat: 'Plants', words: c.group, icon: c.group === 'Palms' ? 'g:palm' : c.group === 'Shrubs' ? 'place.plant' : 'g:tree', on: (tool === 'place.plant' || tool === 'paint.plant') && kind === i,
    place: () => { take(i); return tool === 'paint.plant' || armTool('place.plant', 'Place Plant'); },
  }));
  return SPECIES_NAMES.map((n, i): BrowseItem => ({
    id: `plant:${i}`, name: n, cat: 'Plants', icon: i > 5 ? 'g:palm' : i === 5 ? 'place.plant' : 'g:tree', on: (tool === 'place.plant' || tool === 'paint.plant') && kind === i,
    // (with the plant brush in hand, the brush goes on with this kind)
    place: () => { useTools.getState().set({ plantSpecies: i }); return tool === 'paint.plant' || armTool('place.plant', 'Place Plant'); },
  }));
}

/** the Place Plant and Paint Plants tools' bar: species, size (and, painting, the brush) */
export function PlantBar({ paint }: { paint?: boolean }) {
  const t = useTools();
  const brush = useEditor((s) => s.brush);
  const setBrush = useEditor((s) => s.setBrush), own = choices();
  return (
    <>
      <span className="to-name">{paint ? 'paint plants' : 'plant'}</span>
      <label className="to-field">
        <span>{own ? 'Plant' : 'Species'}</span>
        <select value={t.plantSpecies} onChange={(e) => (own ? take(+e.target.value) : t.set({ plantSpecies: +e.target.value }))}>
          {(own?.map((c) => c.name) ?? SPECIES_NAMES).map((n, i) => <option key={i} value={i}>{n}</option>)}
          {paint && <option value={-1}>{own ? 'Mixed trees' : 'Mixed (as the city\'s)'}</option>}
        </select>
      </label>
      <label className="to-field"><span>Size</span><RangeSlider value={t.plantSize} min={0} max={31} step={1} onChange={(v) => t.set({ plantSize: v })} size="sm" showValue={false} /><b>{t.plantSize}</b></label>
      {/* (Kobina, 17 Oct 2026: "a trunk bend setting"): the next plant's; at the left end its own (a coconut palm leans) */}
      {!paint && <label className="to-field" title="How far the next plant's trunk bends, towards the way it faces; at the left end its own (a coconut palm leans, a royal palm stands straight)"><span>Trunk bend</span>
        <RangeSlider value={t.plantBend} min={-1} max={VEG_BEND_MAX} step={1} onChange={(v) => t.set({ plantBend: Math.round(v) })} size="sm" showValue={false} />
        <b>{t.plantBend < 0 ? 'its own' : `${t.plantBend * VEG_BEND_STEP}°`}</b></label>}
      {paint && (
        <>
          <label className="to-field"><span>Radius</span><RangeSlider value={brush.radius} min={2} max={60} step={1} onChange={(v) => setBrush({ radius: v })} size="sm" showValue={false} /><b>{brush.radius} m</b></label>
          <label className="to-field"><span>Density</span><RangeSlider value={brush.strength} min={0.05} max={1} step={0.05} onChange={(v) => setBrush({ strength: v })} size="sm" showValue={false} /><b>{Math.round(brush.strength * 100)}%</b></label>
        </>
      )}
      <span className="to-readout">
        {paint ? 'drag on the ground to plant · Shift-drag to take plants out · [ and ] size the brush'
          : 'click the ground to plant one · drag a card from Assets into the view'}
      </span>
    </>
  );
}

/** Trees on or off (they are off unless asked for; the switch reloads where you are) */
/** the far trees' impostors (or Medium's billboards) on or off, live: off, the plain ellipsoid stands in, as on Low
 *  (Kobina, 11 Dec 2026: "keep them and add a toggle for it"). Not shown where the preset has none */
export function ImpostorsSwitch() {
  const v = host().veg();
  const [on, setOn] = useState(() => v?.impostors ?? null);
  if (on === null) return null;
  return (
    <button className={`status-tool-btn ${on ? 'on' : ''}`} title="Far trees drawn from pictures of themselves (impostors), or as plain ellipsoids"
      onClick={() => { v?.setImpostors(!on); setOn(v?.impostors ?? null); }}>
      <Icon name="plant" size={13} /> Far tree impostors
    </button>
  );
}

export function TreesSwitch() {
  const h = host();
  const on = (h.q as { veg?: boolean }).veg === true;
  return (
    <button className={`status-tool-btn ${on ? 'on' : ''}`} title="Trees and shrubs, on or off (reloads where you are)"
      onClick={() => h.reloadHere((u) => u.searchParams.set('veg', on ? '0' : '1'))}>
      <Icon name="plant" size={13} /> Trees
    </button>
  );
}
