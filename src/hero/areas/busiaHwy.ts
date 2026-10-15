// Dr. Busia High Street from Obetsebi Lamptey Circle west past Kaneshie Market, Mpamprom, Darkuman and Odorkor to
// Mallam (the route streets, Kobina, 15 Oct 2026). Inventory: docs/hero/busia-hwy/.
// Street View 2024 on the road, looked at only. Brands, signs and murals are left out.
import type { HeroArea } from '../types';
import { specs as b1 } from './busiaHwy1';
import { specs as b2 } from './busiaHwy2';
import { specs as b3 } from './busiaHwy3';
import { specs as b4 } from './busiaHwy4';
import { specs as b5 } from './busiaHwy5';
import { specs as b6 } from './busiaHwy6';
import { specs as b7 } from './busiaHwy7';
import { specs as b8 } from './busiaHwy8';
import { specs as b9 } from './busiaHwy9';

// batches from the reference pass, west (Mallam) to east (Obetsebi Lamptey)
const area: HeroArea = { id: 'busia-hwy', name: 'Dr. Busia High Street', bounds: [-6850, -5600, -900, -3050], specs: [...b1, ...b2, ...b3, ...b4, ...b5, ...b6, ...b7, ...b8, ...b9] };
export default area;
