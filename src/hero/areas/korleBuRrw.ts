// Ring Road West from Obetsebi Lamptey Circle south to Korle Bu, and Guggisberg Avenue past the Korle Bu Teaching
// Hospital (the route streets, Kobina, 15 Oct 2026). Inventory: docs/hero/korle-bu-rrw/. Street View 2024 on the
// roads, looked at only. The hospital's own blocks are in korleBu.ts. Brands, signs and murals are left out.
import type { HeroArea } from '../types';
import { specs as b1 } from './korleBuRrw1';
import { specs as b2 } from './korleBuRrw2';
import { specs as b3 } from './korleBuRrw3';
import { specs as b4 } from './korleBuRrw4';
import { specs as b5 } from './korleBuRrw5';
import { specs as b6 } from './korleBuRrw6';
import { specs as b7 } from './korleBuRrw7';

// batches from the reference pass, north (Obetsebi Lamptey) to south (Korle Bu)
const area: HeroArea = { id: 'korle-bu-rrw', name: 'Ring Road West and Korle Bu', bounds: [-2250, -8550, 200, -5350], specs: [...b1, ...b2, ...b3, ...b4, ...b5, ...b6, ...b7] };
export default area;
