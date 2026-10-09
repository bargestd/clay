// Accra Academy, Bubuashie (M5 Track B, the next places): the campus is hand-built with its gateway and clock tower
// (blender/landmarks/accra_academy.py; notes docs/hero/accra-academy/). These entries only carry the buildings' names
// for Fly-to: the landmark registry already leaves their footprints out.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  { id: 'w452666541', name: 'K. G. Konuah Hall and clock tower, Accra Academy', skip: true, floors: 1, skin: [] },
  { id: 'w452666123', name: 'Accra Academy Dining Hall', skip: true, floors: 1, skin: [] },
  { id: 'w452663390', name: 'Nana Akuoko Sarpong Hall, Accra Academy', skip: true, floors: 1, skin: [] },
  { id: 'w452663431', name: 'Accra Academy Science Resource Centre', skip: true, floors: 1, skin: [] },
  { id: 'w452662724', name: 'Accra Academy Computer Laboratory', skip: true, floors: 1, skin: [] },
  { id: 'w452664635', name: 'Accra Academy Canteen', skip: true, floors: 1, skin: [] },
  { id: 'w741341025', name: 'Accra Academy Administration Block', skip: true, floors: 1, skin: [] },
];

const area: HeroArea = { id: 'accra-academy', name: 'Accra Academy', bounds: [-2990, -4480, -2240, -3920], specs };
export default area;
