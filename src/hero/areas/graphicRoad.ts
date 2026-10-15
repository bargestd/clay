// Graphic Road from Kantamanto across the Korle Lagoon to Obetsebi Lamptey Circle (the route streets, Kobina, 15 Oct
// 2026). Inventory: docs/hero/graphic-road/. Street View 2024 on the road, looked at only. Brands, signs and murals
// are left out.
import type { HeroArea } from '../types';
import { specs as b1 } from './graphicRoad1';
import { specs as b2 } from './graphicRoad2';
import { specs as b3 } from './graphicRoad3';

// batches from the reference pass, west (Obetsebi Lamptey) to east (Kantamanto)
const area: HeroArea = { id: 'graphic-road', name: 'Graphic Road', bounds: [-1150, -6300, 1050, -5250], specs: [...b1, ...b2, ...b3] };
export default area;
