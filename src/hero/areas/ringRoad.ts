// Ring Road (Ring Road West, Central and East) (M5 Track B, street 5). Inventory: docs/hero/ring-road/ (2,848
// buildings within 90 m). Much of the road is lined with trees and compound walls; only what Street View shows clearly
// is authored. "ref" in each comment says what the spec rests on; brands and signs are left out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Societe Generale Ghana head office. ref: Street View Ring Road Central Oct 2024 (5.57158,-0.20775 h346): eight
  // storeys of dark blue glass with a thin red sunshade blade at every floor, white end panels and a glazed stair at
  // the west end; the ground floor's brand stripes left out.
  {
    id: 'w414615665', name: 'Societe Generale Ghana', floors: 8, groundH: 4.5, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion: '#2f3438', glass: { tint: '#1d2328', refl: 0.55, lit: 'always' } } },
      { skin: { kind: 'curtain', module: 1.5, mullion: '#3a3f45', glass: { tint: '#1f3e66', refl: 0.55 }, spandrel: { h: 0.5, colour: '#e9eaea' }, shades: { depth: 0.9, colour: '#c8302c' } } },
    ],
    roof: { parapet: 1.2, coping: '#e9eaea' },
  },
];

const area: HeroArea = { id: 'ring-road', name: 'Ring Road', bounds: [-1450, -8800, 6050, -3800], specs };
export default area;
