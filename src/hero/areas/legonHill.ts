// Legon Hill, University of Ghana (M5 Track B, street 5): the Great Hall (hand-built, blender/landmarks/great_hall.py),
// the old administration courts round it and Commonwealth Hall down the hill to the east. Notes:
// docs/hero/legon-hill/notes.md. No Street View on campus: Commons photos (Masssly, "Side view of Commonwealth Hall
// Legon.jpg", "Entrance to Commonwealth Hall Legon 1.jpg", CC BY-SA 4.0; Rtevels, "Legon Tower.JPG", CC BY-SA 3.0) and
// the satellite (look only) show the 1950s Legon style throughout: white render, terracotta tile hip roofs with deep
// eaves over courtyard ranges of two and three storeys. The procedural kernel draws them with that roof and colour (its
// straight skeleton handles the courtyard plans); storeys from the photos and the height data.
import type { HeroArea, HeroSpec } from '../types';

const legon = (id: string, name: string, floors: number, floorH = 3.6): HeroSpec => ({
  id, name: name || undefined, floors, groundH: floorH, floorH, skin: [], procedural: { roof: 'hip', roofMat: 'tile', roofColour: '#a4532f', wall: '#f1ede4', pitch: 0.42 },
});

// [pack id, name (empty: unnamed), storeys, storey height]
const HILL: [string, string, number, number][] = [
  // Commonwealth Hall: four courtyard ranges, two storeys (the upper one a loggia on the long sides), the north-west range
  // three; the dining hall, the library and the chapel (named by the OSM points inside them)
  ['w320072522', 'Commonwealth Hall', 3, 3.4],
  ['w565872083', 'Commonwealth Hall wing', 2, 3.6],
  ['w320072519', 'Commonwealth Hall wing', 2, 3.6],
  ['w603511029', 'Commonwealth Hall wing', 2, 3.6],
  ['w100307631', 'Commonwealth Hall Dining Hall', 2, 4.6],
  ['w320072526', 'Commonwealth Hall Library', 2, 4.4],
  ['w492731364', 'Commonwealth Hall Chapel', 2, 3.4],
  ['w100307692', '', 2, 3.4],
  ['w100307668', '', 2, 3.4],
  ['ob@3065.6,4570.2', '', 1, 3.6],
  ['w603511027', '', 2, 3.4],
  ['ob@2953.0,4507.9', '', 2, 3.2],
  ['ob@3015.7,4494.2', '', 2, 3.2],
  // the old administration court on Vice Chancellor's Road, between the Great Hall and Commonwealth Hall
  ['w100307690', '', 1, 4.2],
  ['w100307665', '', 1, 4.0],
  ['w565872087', '', 1, 4.0],
  ['w1051225976', '', 1, 4.2],
  ['w492099533', '', 2, 3.2],
  ['ob@2762.4,4525.0', '', 2, 3.0],
  ['w492099539', '', 2, 3.3],
  ['w100307658', '', 2, 3.4],
  ['w492099524', '', 1, 3.8],
  ['w492099530', '', 1, 3.6],
  ['ob@2762.6,4464.4', '', 2, 3.4],
  ['w492099540', '', 2, 3.3],
  ['w492099527', 'University of Ghana Registry', 2, 3.4],
  ['w492099521', '', 2, 3.4],
  // the ranges of the court east of the Great Hall
  ['w100307654', '', 2, 3.6],
  ['w100307636', '', 1, 4.2],
  // south of the hill
  ['w1555140568', '', 1, 4.0],
  ['w492729876', '', 1, 3.6],
  ['w492729889', '', 1, 3.6],
  ['w492729718', '', 1, 3.6],
  ['w492729745', '', 1, 3.6],
];

const specs: HeroSpec[] = HILL.map(([id, name, floors, floorH]) => legon(id, name, floors, floorH));

const area: HeroArea = { id: 'legon-hill', name: 'Legon Hill, University of Ghana', bounds: [2400, 4100, 3250, 4800], specs };
export default area;
