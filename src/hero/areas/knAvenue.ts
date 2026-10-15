// Kwame Nkrumah Avenue from Kantamanto through Accra Central (COCOBOD) and Adabraka to Kwame Nkrumah Circle (the route
// streets, Kobina, 15 Oct 2026). Inventory: docs/hero/kn-avenue/. Street View Sept and Oct 2024 on the avenue, looked
// at only. Buildings already authored in cbd.ts and circle.ts (Cocoa House, GCB Makola, GCB Towers) are not repeated.
// Brands, signs and murals are left out.
import { bld } from '../kit';
import type { HeroArea, HeroSpec } from '../types';
import { specs as b1 } from './knAvenue1';
import { specs as b2 } from './knAvenue2';
import { specs as b3 } from './knAvenue3';
import { specs as b4 } from './knAvenue4';
import { specs as b5 } from './knAvenue5';

const specs: HeroSpec[] = [
  // 39 Kwame Nkrumah Avenue: a yellow block in three parts, two bays of terracotta-edged balconies with lattice rails
  // (rounded on the street), the middle recessed, a row of shops with brown steel doors. ref: SV Sept 2024
  // (5.54460,-0.20999 h270).
  bld('p776162331', '', { floors: 4, wall: '#e6b84c', trim: '#c4664a', win: 'clear', winW: 1.0, winH: 1.2, module: 3.2, shops: 'W', shutters: ['#8a3f2c', '#6e3324'],
    balcony: { sides: 'W', floors: [1, 3], depth: 1.6, rail: 'lattice', colour: '#b0644c', slab: '#c4664a', round: 1.4 }, roof: 'hip', roofColour: '#55504b', eaves: 0.6 }),
  bld('p776162333', '', { floors: 4, wall: '#e6b84c', trim: '#c4664a', win: 'clear', winW: 1.0, winH: 1.2, module: 3.2, shops: 'W', shutters: ['#8a3f2c', '#6e3324'],
    balcony: { sides: 'W', floors: [1, 3], depth: 0.9, rail: 'lattice', colour: '#b0644c', slab: '#c4664a' }, roof: 'hip', roofColour: '#55504b', eaves: 0.6 }),
  bld('p776162332', '', { floors: 4, wall: '#e6b84c', trim: '#c4664a', win: 'clear', winW: 1.0, winH: 1.2, module: 3.2, shops: 'W', shutters: ['#8a3f2c', '#6e3324'],
    balcony: { sides: 'W', floors: [1, 3], depth: 1.6, rail: 'lattice', colour: '#b0644c', slab: '#c4664a', round: 1.4 }, roof: 'hip', roofColour: '#55504b', eaves: 0.6 }),
];

// batches from the reference pass, north (Circle) to south (Kantamanto)
const area: HeroArea = { id: 'kn-avenue', name: 'Kwame Nkrumah Avenue', bounds: [300, -7400, 1400, -4300], specs: [...specs, ...b1, ...b2, ...b3, ...b4, ...b5] };
export default area;
