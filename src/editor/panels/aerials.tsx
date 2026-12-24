// A building's TV aerials in its Properties (Quality.aerials; src/gen/aerials.ts, wasm/accra-aerials place.rs): how
// many satellite dishes it carries, which way they turn and how far up they tilt, and whether it has a Yagi for the
// terrestrial channels. Unset is the generator's (by the building's type and district: a compound house a dish a
// household; each dish's turn and tilt at random). The entity's data is written to world.json as BuildingEdit.aerials,
// yagi, dishYaw and dishTilt (src/editor/modules/buildings.tsx).
import type { EntityBase } from '@sculptor/core/types';
import type { BuildingEdit } from '../../data/worldEdits';
import { host } from '../host';
import { setData, setDataStep } from '../ui/props';
import { button, note, section, select, slider, type Items } from '../ui/panel/items';

const YAGI = [{ value: '', label: 'as generated' }, { value: 'on', label: 'Yes' }, { value: 'off', label: 'No' }];
/** wasm place.rs YAW_MAX, TILT_MAX */
const YAW_MAX = 55, TILT_MAX = 40;
/** the data's "at random" */
const AUTO_YAW = -999, AUTO_TILT = -1;

export function aerialsSection(e: EntityBase): Items[number] {
  if (!(host().q.aerials > 0)) return false;
  const d = e.data;
  const n = Number(d.aerials ?? -1);
  const yaw = Number(d.dishYaw ?? AUTO_YAW), tilt = Number(d.dishTilt ?? AUTO_TILT);
  const yawSet = yaw > -500, tiltSet = tilt >= 0;
  return section('TV aerials', [
    slider(`Satellite dishes${n >= 0 ? ' •' : ''}`, n >= 0 ? n : 1, [0, 6, 1], (v) => setData(e.id, 'aerials', v), { history: 'Satellite dishes', key: 'aerials' }),
    n >= 0 && button('Dishes as generated', () => setDataStep(e.id, 'aerials', -1, 'Satellite dishes')),
    slider(`Dish turn °${yawSet ? ' •' : ''}`, yawSet ? yaw : 0, [-YAW_MAX, YAW_MAX, 1], (v) => setData(e.id, 'dishYaw', v), { history: 'Dish turn', key: 'dishYaw' }),
    slider(`Dish tilt up °${tiltSet ? ' •' : ''}`, tiltSet ? tilt : 0, [0, TILT_MAX, 0.5], (v) => setData(e.id, 'dishTilt', v), { history: 'Dish tilt', key: 'dishTilt' }),
    (yawSet || tiltSet) && button('Turn and tilt at random', () => {
      setDataStep(e.id, 'dishYaw', AUTO_YAW, 'Dish turn');
      setDataStep(e.id, 'dishTilt', AUTO_TILT, 'Dish tilt');
    }),
    select(`Yagi antenna${d.yagi ? ' •' : ''}`, String(d.yagi ?? ''), YAGI, (v) => setDataStep(e.id, 'yagi', v, 'Yagi antenna')),
    note('Dishes go on the walls between the windows, on a fascia board, on a parapet or on a post on a concrete roof, never on sheets or tiles. Turn is off the wall\'s outward way (+ left); tilt is up only. A big mesh dish stands on a few concrete roofs.', { tone: 'tip' }),
  ].filter(Boolean) as Items);
}

/** the entity's data from the building's edit */
export function aerialsData(ed: BuildingEdit): { aerials: number; yagi: string; dishYaw: number; dishTilt: number } {
  return { aerials: ed.aerials ?? -1, yagi: ed.yagi === undefined ? '' : ed.yagi ? 'on' : 'off', dishYaw: ed.dishYaw ?? AUTO_YAW, dishTilt: ed.dishTilt ?? AUTO_TILT };
}

/** the edit from the entity's data (only what is set) */
export function aerialsEdit(x: Record<string, unknown>, out: BuildingEdit): void {
  if (Number(x.aerials) >= 0) out.aerials = Math.round(Number(x.aerials));
  if (x.yagi === 'on' || x.yagi === 'off') out.yagi = x.yagi === 'on';
  const yaw = Number(x.dishYaw), tilt = Number(x.dishTilt);
  if (Number.isFinite(yaw) && yaw > -500) out.dishYaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, yaw));
  if (Number.isFinite(tilt) && tilt >= 0) out.dishTilt = Math.min(TILT_MAX, tilt);
}
