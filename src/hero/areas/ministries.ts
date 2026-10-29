// The Ministries and State House district (M5 Track B, street 5). Its buildings with specs here (the Accra
// International Conference Centre, the Kempinski Hotel Gold Coast City and the Galleria) are hand-built models now
// (blender/landmarks, 22 Oct 2026); what is left are footprints the models make redundant.
import type { HeroArea, HeroSpec } from '../types';

const specs: HeroSpec[] = [
  // Job 600 is hand-built with its towers, mast and murals (blender/landmarks/job_600.py, 21 Oct 2026).
  // Two Open Buildings footprints at 72 and 77 m beyond Job 600's south-east end, where its podium's link and the annex
  // stand: the lean's copies of the slab's height, not buildings of their own.
  { id: 'ob@3397.0,-5796.2', name: 'Job 600 stair tower duplicate', skip: true, floors: 1, skin: [] },
  { id: 'ob@3393.3,-5821.7', name: 'Job 600 stair tower duplicate', skip: true, floors: 1, skin: [] },
  // The Accra International Conference Centre is hand-built: its stepped terraces, towers and lanterns on the raised
  // terrace (blender/landmarks/aicc.py, 22 Oct 2026).
  // The Kempinski Hotel Gold Coast City and The Galleria beside it are hand-built (blender/landmarks/kempinski.py,
  // 22 Oct 2026).
];

const area: HeroArea = { id: 'ministries', name: 'Ministries and State House', bounds: [2300, -6400, 3500, -5600], specs };
export default area;
