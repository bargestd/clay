// Kaneshie (M5 Track B, the next places). Inventory and notes: docs/hero/kaneshie/. "ref" in each comment says what the
// spec rests on; brands, brand colours and signs are left out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Kaneshie Market Complex is hand-built (blender/landmarks/kaneshie_market.py): its cresting parapet and vaults.
  // The Kaneshie Second footbridge over Dr. Busia High Street, south of the market: Open Buildings took the bridge (lying
  // across the carriageways) for a building (Kobina).
  { id: 'ob@-1761.1,-4944.5', name: 'footbridge detected as a building', skip: true, floors: 1, skin: [] },
  // The Oil Dome, Royalhouse Chapel International's auditorium (about 21,000 seats) at Obetsebi Lamptey Circle: OSM's
  // "Oil Dome" area. No clear photograph (Street View: hidden behind the shops on Dr. Busia Highway and an unfinished
  // block on Ring Road West, with a cream wall showing). From the satellite, looked at only: one great low hipped roof of
  // maroon sheet over the irregular plan. The walls are cream; the height data's 24 m is kept for the ridge.
  {
    id: 'ob@-1066.8,-5217.7', name: 'Oil Dome, Royalhouse Chapel International', floors: 3, groundH: 6.0, floorH: 5.0,
    // an auditorium: plain walls (the kernel draws only the roof)
    skin: [{ skin: { kind: 'solid', wall: '#ddd2bc', finish: 'render' } }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#7d3a35', wall: '#ddd2bc', pitch: 0.18, roofOnly: true },
  },
];

const area: HeroArea = { id: 'kaneshie', name: 'Kaneshie', bounds: [-3550, -5750, -550, -3310], specs };
export default area;
