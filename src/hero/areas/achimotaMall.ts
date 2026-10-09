// Achimota Retail Centre (Achimota Mall, 2015) on the Nsawam Road at St John's (M5 Track B, the next places: the
// Achimota "Left" list). Notes: docs/hero/achimota/notes.md. Signs, logos and the anchors' brand boxes are left out.
import type { Glass, HeroArea, HeroSpec, Hex } from '../types';

const GLASS: Glass = { tint: '#2a3238', refl: 0.5 };
const WALL: Hex = '#dcdcd8';
const FASCIA: Hex = '#4a4d50';

/** A mall block: one tall storey of pale grey wall with panel joints (drawn as a 4.4 m ground storey and the wall above
 *  it), the glazed shopfronts under a dark grey canopy band on the car park's side. */
const block = (id: string, name: string, h: number, canopy: boolean): HeroSpec => ({
  id, ...(name ? { name } : {}), floors: 2, groundH: 4.4, floorH: h - 4.4,
  skin: [{ skin: { kind: 'solid', wall: WALL, finish: 'render', panel: [3.0, h - 4.4], joint: '#c4c4c0' } }],
  ground: canopy ? {
    skin: [{ sides: 'SW', skin: { kind: 'curtain', module: 1.5, mullion: '#3d4043', mullionW: 0.08, glass: GLASS } },
      { skin: { kind: 'solid', wall: WALL, finish: 'render', panel: [3.0, 4.4], joint: '#c4c4c0' } }],
    canopies: [{ sides: 'SW', depth: 3.0, h: 4.4, t: 0.7, colour: FASCIA }],
  } : undefined,
  roof: { parapet: 1.2, coping: FASCIA },
});

const specs: HeroSpec[] = [
  // ref: Street View, Nsawam Road at the mall's entrance (Oct 2024, 5.63772,-0.24172 h50): a long single storey of pale
  // grey wall about 8 m high facing the car park, a dark grey canopy band over the glazed shopfronts, taller white
  // entrance boxes (their logos left out), flat roofs; the satellite, looked at only, for the round pavilion by the car
  // park (OSM maps the buildings, w614856645 to w614856649).
  block('w614856647', 'Achimota Mall', 8.5, true),
  block('w614856645', '', 7.0, true),
  block('w614856649', '', 7.5, true),
  block('w614856642', '', 6.0, false),
];

const area: HeroArea = { id: 'achimota-mall', name: 'Achimota Retail Centre', bounds: [-2500, 2950, -2150, 3320], specs };
export default area;
