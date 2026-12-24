// The Wardrobe's live cloth in the editor (ADR-0043): the worn garments simulated as cloth while the window shows
// them, every one the same way (runtime/live.ts), in a worker of their own (runtime/liveWorker.ts). The driver
// (driver.ts) gives it the outfit as fitted with the body it was fitted to, then the body and the skinned garments as
// they are posed; the window's frame loop steps it (tick) and each step's cloth is drawn in place of the skinned
// garment (view.ts placeLive). It sleeps when nothing has moved for half a second and no wind blows.
//
// The wind is the world's one (src/core/wind.ts, Kobina 7 Dec 2026), turned into the person's space by the stage
// (figure.ts air), so the hair and the clothes blow together; its switch and speed are the status bar's (WindControl).
import { create } from 'zustand';
import type { FittedGarment } from '../../../human/wardrobe/runtime/fitter';
import type { GarmentPin } from '../../../human/contract';
import type { LiveBodyMesh } from '../../../human/wardrobe/runtime/live';
import { LiveCloth as Cloth, BREEZE, type GarmentCloth, type LiveState } from '../../../human/wardrobe/runtime/liveCloth';
import type { LiveFrame } from '../../../human/wardrobe/look/view';
export { BREEZE, type GarmentCloth, type LiveFrame };

export interface LiveUi extends LiveState {
  /** the cloth on (off unless switched on: Kobina, 20 Dec 2026, the clothes fitted and draped once instead,
   *  OutfitItem.drape): it hangs from where the body carries it, falls, swings and blows (the Outfit's Physics) */
  on: boolean;
}
export const useLive = create<LiveUi>(() => ({ on: false, state: 'off', error: '', ms: 0, free: 0, carried: [] }));
/** the pin tool (the Garment tab's Physics): off, pinning or unpinning where the picture is clicked; the size of a pin
 *  (m, its radius on the cloth); the pins shown on the garments */
export const usePins = create<{ mode: 'off' | 'pin' | 'unpin'; size: number; show: boolean }>(() => ({ mode: 'off', size: 0.04, show: true }));
/** the garment in hand's cloth (Make's: not an outfit item's until it is worn from the Outfit), for this session: its
 *  stiffness (a top's is its recipe's), its weight (g/m²) and its wrinkles; its fabric's when not given */
export const useMadeCloth = create<MadeCloth>(() => ({}));
export interface MadeCloth { stiffness?: number; weight?: number; wrinkles?: number; carry?: { opening?: boolean; rest?: boolean }; pins?: GarmentPin[] }

/** the window's live cloth: the library's (runtime/liveCloth.ts), its state in the Physics' store, on by its switch */
export class LiveCloth extends Cloth {
  constructor(onFrame: (frame: LiveFrame, pose: number) => void) {
    super(onFrame, (st) => useLive.setState(st));
  }
  override setOutfit(garments: FittedGarment[], cloth: (GarmentCloth | undefined)[], body: LiveBodyMesh | null): boolean[] {
    return super.setOutfit(garments, cloth, body, useLive.getState().on);
  }
}
