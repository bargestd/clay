// Nsawam Road (N6) from Kwame Nkrumah Circle north through Kokomlemle, Avenor, Alajo, Kotobabi and Apenkwa to Achimota
// Mall (the route streets, Kobina, 15 Oct 2026). Inventory: docs/hero/nsawam-road/.
// Street View 2024 on the road, looked at only. Brands, signs and murals are left out.
import type { HeroArea } from '../types';
import { specs as b1 } from './nsawamRoad1';
import { specs as b2 } from './nsawamRoad2';
import { specs as b3 } from './nsawamRoad3';
import { specs as b4 } from './nsawamRoad4';
import { specs as b5 } from './nsawamRoad5';
import { specs as b6 } from './nsawamRoad6';
import { specs as b7 } from './nsawamRoad7';
import { specs as b8 } from './nsawamRoad8';
import { specs as b9 } from './nsawamRoad9';

// batches from the reference pass, north (Achimota) to south (Circle)
const area: HeroArea = { id: 'nsawam-road', name: 'Nsawam Road', bounds: [-2950, -4550, 700, 3650], specs: [...b1, ...b2, ...b3, ...b4, ...b5, ...b6, ...b7, ...b8, ...b9] };
export default area;
