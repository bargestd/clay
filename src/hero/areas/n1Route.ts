// The N1, George Walker Bush Highway, from the Tetteh Quarshie Interchange west to Mallam Junction: the frontage, every
// building of 7 m and more within 45 m of the carriageways and every building within 12 m (Kobina, 15 Nov 2026: "let's
// build (model) the buildings on the N1 from Tetteh Quarshie to Mallam"). Inventory: docs/hero/n1-route/. The 8 Oct
// specs of the tallest and named buildings stay in n1.ts (area `n1`). Street View 2024 on the highway, looked at only.
// Brands, signs, billboards and murals are left out. A route street: Quality.heroRoutes.
import type { HeroArea } from '../types';
import { specs as b1 } from './n1Route1';
import { specs as b2 } from './n1Route2';
import { specs as b3 } from './n1Route3';
import { specs as b4 } from './n1Route4';
import { specs as b5 } from './n1Route5';
import { specs as b6 } from './n1Route6';
import { specs as b7 } from './n1Route7';
import { specs as b8 } from './n1Route8';
import { specs as b9 } from './n1Route9';
import { specs as b10 } from './n1Route10';

// batches from the reference pass, east (Tetteh Quarshie) to west (Mallam)
const area: HeroArea = {
  id: 'n1-route', name: 'George Walker Bush Highway (N1)', bounds: [-7600, -4750, 4520, 1440],
  specs: [...b1, ...b2, ...b3, ...b4, ...b5, ...b6, ...b7, ...b8, ...b9, ...b10],
};
export default area;
