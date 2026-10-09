// Kaneshie (M5 Track B, the next places). Inventory and notes: docs/hero/kaneshie/. "ref" in each comment says what the
// spec rests on; brands, brand colours and signs are left out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Kaneshie Market Complex is hand-built (blender/landmarks/kaneshie_market.py): its cresting parapet and vaults.
  // The Kaneshie Second footbridge over Dr. Busia High Street, south of the market: Open Buildings took the bridge (lying
  // across the carriageways) for a building (Kobina).
  { id: 'ob@-1761.1,-4944.5', name: 'footbridge detected as a building', skip: true, floors: 1, skin: [] },
];

const area: HeroArea = { id: 'kaneshie', name: 'Kaneshie', bounds: [-3550, -5750, -550, -3310], specs };
export default area;
