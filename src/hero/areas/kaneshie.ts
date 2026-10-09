// Kaneshie (M5 Track B, the next places). Inventory and notes: docs/hero/kaneshie/. "ref" in each comment says what the
// spec rests on; brands, brand colours and signs are left out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Kaneshie Market Complex is hand-built (blender/landmarks/kaneshie_market.py): its cresting parapet and vaults.
];

const area: HeroArea = { id: 'kaneshie', name: 'Kaneshie', bounds: [-3550, -5750, -550, -3310], specs };
export default area;
