// Kaneshie (M5 Track B, the next places). Inventory and notes: docs/hero/kaneshie/. "ref" in each comment says what the
// spec rests on; brands, brand colours and signs are left out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Kaneshie Market Complex (1970s). ref: Commons "Kaneshie market.jpg" (Kwameghana, CC BY-SA 4.0, 2014), "Kaneshie Market
  // Accra.jpg" (NanaYawBotar, 2020) and "Kaneshi market - 2.jpg" (Fquasie, 2021), CC BY-SA 4.0: a long block of three
  // storeys, the upper floors screens of grey decorative concrete blocks between cream columns and slab bands, the
  // ground floor open stalls behind the columns, a parapet along the top. Since 2020 it is painted in a telecom brand's
  // yellow with its slogans: drawn in the cream of 2014 instead.
  {
    id: 'w276981508', name: 'Kaneshie Market Complex', floors: 3, groundH: 4.5, floorH: 4.0,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 4.5, mullion: '#3b3f44', mullionW: 0.3, glass: { tint: '#3b4249', refl: 0.15, lit: 'always' } } },
      { skin: { kind: 'frame', frame: '#ece2bd', finish: 'concrete', module: 4.5, colW: 0.6, colD: 0.3, slabH: 0.9, slabD: 0.3, recess: 0.4,
        infill: { kind: 'solid', wall: '#9d9c95', finish: 'louvre' } } },
    ],
    ground: { colonnade: { inset: 2.5, module: 4.5, colW: 0.6, colour: '#ece2bd' } },
    roof: { parapet: 1.6, coping: '#ece2bd' },
  },
];

const area: HeroArea = { id: 'kaneshie', name: 'Kaneshie', bounds: [-3550, -5750, -550, -3310], specs };
export default area;
