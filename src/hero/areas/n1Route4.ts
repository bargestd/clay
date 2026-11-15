// The N1, George Walker Bush Highway, frontage batch 4 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): Akweteyman, from
// the SSNIT Achimota office and Addae House west past the Cross Gates shop block, the Liberty Centre church (n1.ts),
// GTBank, the Gulf and Goil stations, Akro-Gate Towers (n1.ts) and the shop rows on the south side to the Treat Medical
// Centre. Highlights: the slate-blue SSNIT office, Addae House's blue glass between red columns, the GTBank branch's
// curved glass bay under its orange band, the sage-green loggia block with its arched gallery, the yellow chapel block
// and the green "media school" arcade. Street View look-only, Aug 2024 (both carriageways); the hidden ones from the
// satellite (low confidence, said so). Written from the batch file. Brands, logos, billboards, signboards and painted
// adverts are left out; the wall under them is drawn, except a bank's own colours (GTBank's orange band, kept).
// Fuel canopies are the stations' (skipped); a tent, a forecourt detected as a building and stalls gone by 2024 are
// skipped with their reasons.
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, PunchedSkin, ShopsSkin, Side, Terrace } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
const pw = (wall: Hex, module: number, w: number, h: number, g: Glass, o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// shops raised on a platform with steps: the ground floor stands `h` above the forecourt, a paved terrace in front
const raised = (s: HeroSpec, h: number, t: Terrace): HeroSpec =>
  ({ ...s, plinth: h, plinthWall: { colour: '#9e978b', finish: 'concrete' }, ground: { ...(s.ground ?? {}), terrace: [t] } });
// a helper spec's windows given another glass and glazing bars
const glazed = (s: HeroSpec, g: Glass, lights?: number): HeroSpec =>
  ({ ...s, skin: s.skin.map((r) => (r.skin.kind === 'punched' ? { ...r, skin: { ...r.skin, glass: g, ...(lights ? { lights } : {}) } } : r)) });
// a roof on posts (food spots, stall shelters): the open skin draws the posts
const posts = (id: string, h: number, roof: Hex, o: { module?: number; post?: Hex; hip?: number } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.0, colW: 0.12, colour: o.post ?? '#6b5a48', fascia: 0.2, fasciaColour: roof } }],
  roof: o.hip ? { hip: { pitch: o.hip, overhang: 0.3, colour: roof, finish: 'metal' } } : { parapet: 0, deck: roof },
});
const TANK: Hex = '#252627';
const SHUT: Hex[] = ['#8a8780', '#3f5f8c', '#b9b3a7', '#6f4a3a'];
const RED: Hex = '#c24a32'; // Addae House's red-orange frame
const OCHRE: Hex = '#cfae72'; // the gallery block on the south side
const LIME: Hex = '#8a9c5c'; // the green "media school" block and its wing

export const specs: HeroSpec[] = [
  // North side, set back behind a scalloped blue compound wall: the SSNIT Achimota office, three storeys of slate-blue
  // render, white-framed windows in recessed bays between pilasters (some bays with shallow arched heads), a darker blue
  // band at the flat roof. The fabric tent in its forecourt and the SSNIT sign over the door are left out.
  // ref: SV Aug 2024 (5.60913,-0.23897 h340), (5.60915,-0.23888 h320), (5.60907,-0.23924 h29)
  glazed(bld('w633108268', 'SSNIT Office, Achimota Branch', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#4d6684', trim: '#435b77', pilasters: true,
    win: 'clear', frame: '#eef0f0', winW: 2.0, winH: 1.6, module: 3.0, front: F(167, 95), parapet: 0.7,
    extra: { roof: { parapet: 0.7, coping: '#3b5470', plant: [{ w: 3.0, d: 2.4, h: 2.4, at: [-2, 0], colour: '#4d6684' }] } } }),
    { tint: '#8796a0', refl: 0.4 }, 3),
  // Behind the SSNIT office and hidden by it from the highway: a two-storey annex, its low brown sheet roof seen on the
  // satellite; its walls drawn in the office's blue, as its neighbour annex to the east is. Low confidence.
  // ref: SV Aug 2024 (5.60915,-0.23888 h320) and the satellite
  kernel('w633108253', '', 2, '#4d6684', '#8f7d6a', { roof: 'hip', pitch: 0.12, groundH: 3.4, floorH: 3.1, eaves: 0.4 }),
  // South side: Addae House (the name over its front). Three storeys: the ground floor glazed behind steel gates, two
  // floors of cobalt-blue mirror glass in a bowed front between pairs of tall red-orange columns, a deep red-orange band
  // over the glass all round, red render on the sides with blue glass windows on the east. The bowed front is drawn flat.
  // ref: SV Aug 2024 (5.60880,-0.23937 h164), (5.60880,-0.23937 h161), (5.60885,-0.23911 h200)
  {
    id: 'w666785983', name: 'Addae House', floors: 3, groundH: 4.2, floorH: 3.6,
    skin: [
      { sides: F(4, 60), floors: [0, 0], skin: shopsRow(RED, ['#a3a5a6', '#8e9092'], { module: 3.0, openH: 3.2, closed: 0.85, glazed: 0.1 }) },
      { sides: F(4, 60), skin: { kind: 'curtain', module: 1.4, mullion: '#23304f', glass: glass('blue', { tint: '#3b62c4', refl: 0.55 }) } },
      { sides: F(94, 40), floors: [1, 2], skin: pw(RED, 3.0, 2.2, 2.4, glass('blue', { tint: '#3b62c4', refl: 0.55 }), { sill: 0.6, frame: '#23304f' }) },
      { skin: { kind: 'solid', wall: RED, finish: 'render' } },
    ],
    blades: [
      { side: F(4), at: 0.04, floors: [0, 2], w: 0.8, d: 0.9, colour: RED },
      { side: F(4), at: 0.11, floors: [0, 2], w: 0.8, d: 0.9, colour: RED },
      { side: F(4), at: 0.73, floors: [0, 2], w: 0.8, d: 0.9, colour: RED },
      { side: F(4), at: 0.8, floors: [0, 2], w: 0.8, d: 0.9, colour: RED },
    ],
    ground: { canopies: [{ sides: F(4, 60), depth: 0.4, h: 3.6, t: 0.6, colour: RED }] },
    roof: { parapet: 0, canopy: { overhang: 0.9, t: 1.5, h: 0, colour: RED } },
  },
  // North side by the road: this outline is the raised forecourt and the awnings in front of the Cross Gates shop
  // block (the next spec), not a building of its own.
  // ref: SV Aug 2024 (5.60909,-0.23915 h315)
  skip('ob@-2145.9,-76.6', 'raised forecourt and awnings in front of the cross gates shop block (drawn with it, w633108267)'),
  // The Cross Gates shop block: two storeys, 35 m long, on a platform with steps up from the forecourt. The upper floor
  // white render with dark windows (white frames, some blue), the first-floor slab overhanging the shops with a
  // maroon-brown fascia, green and maroon sheet awnings, a low tan sheet roof behind a thin brown edge (a cross on it,
  // left out, with the signboards). Shops include a forex bureau and a savings and loans office.
  // ref: SV Aug 2024 (5.60909,-0.23915 h318), (5.60905,-0.23933 h345), (5.60909,-0.23915 h315)
  raised(bld('w633108267', 'Cross Gates Ministries', { floors: 2, groundH: 3.6, floorH: 3.3, wall: '#e4e1d9', base: '#d9d3c7', win: 'dark',
    frame: '#efefec', winW: 1.6, winH: 1.4, module: 3.2, front: F(173), shops: true, shutters: SHUT, shopsClosed: 0.25,
    awnings: ['#4f8a5c', '#94524b', '#8a8c88'], awningD: 2.4, canopy: { depth: 1.2, colour: '#6f4a45' },
    roof: 'hip', roofColour: '#a8977e', pitch: 0.1, eaves: 0.4 }), 0.8, { sides: F(173), d: 3.0, wall: '#a39b8e' }),
  // Behind the Cross Gates block, inside a walled yard: a single-storey shed under a light grey sheet roof (the
  // satellite); not seen from the highway. Low confidence.
  // ref: SV Aug 2024 (5.60901,-0.23952 h345) and the satellite
  kernel('w633108263', '', 1, '#cfc7b8', '#aa9d8f', { roof: 'gable', pitch: 0.15, groundH: 3.0, eaves: 0.4 }),
  // Behind the west end of the Cross Gates block: a single-storey building under a rusty maroon sheet roof (the
  // satellite); hidden from the highway by the block and a brown block wall. Low confidence.
  // ref: SV Aug 2024 (5.60901,-0.23952 h345) and the satellite
  kernel('w633108264', '', 1, '#d8cfc0', '#93685f', { roof: 'hip', pitch: 0.2, groundH: 3.1, eaves: 0.4 }),
  // The side street west of the Cross Gates block: in Aug 2024 nothing stands here; the dirt road runs where the map
  // has these two stalls (the satellite agrees).
  // ref: SV Aug 2024 (5.60901,-0.23952 h336) and the satellite
  skip('w633108237', 'gone by aug 2024: the side street runs where this stall stood'),
  // A food spot on the side street: a low green-grey sheet roof on timber posts over a table and benches.
  // ref: SV Aug 2024 (5.60901,-0.23952 h336)
  posts('w633108238', 2.6, '#55604f', { module: 4.5 }),
  // The second of the two stalls gone from the side street.
  // ref: SV Aug 2024 (5.60901,-0.23952 h336) and the satellite
  skip('w633108236', 'gone by aug 2024: the side street runs where this stall stood'),
  // At the corner of the side street by the billboard: open ground in Aug 2024, no kiosk.
  // ref: SV Aug 2024 (5.60901,-0.23952 h335), (5.60894,-0.23988 h50)
  skip('w750275447', 'gone by aug 2024: open ground at the side-street corner by the billboard'),
  // A food joint at the corner of the side street: a dark sheet roof on timber posts over a raised concrete slab.
  // ref: SV Aug 2024 (5.60901,-0.23952 h336), (5.60901,-0.23952 h335)
  posts('w671788684', 2.7, '#4f4a42', { module: 4.5 }),
  // South side among the tyre sellers: two storeys of sage-green render, the upper floor a deep gallery behind wide
  // (segmental-arched) openings with black iron railings, a projecting roof slab with two black water tanks on it, open
  // shops below (a timber kiosk and a sheet lean-to in front are not drawn). The arches are drawn as square bays.
  // ref: SV Aug 2024 (5.60873,-0.23974 h160)
  {
    id: 'w634834633', floors: 2, groundH: 3.8, floorH: 3.3,
    skin: [
      { sides: F(358), floors: [0, 0], skin: shopsRow('#8f966a', SHUT, { closed: 0.3 }) },
      { sides: F(358), floors: [1, 1], skin: { kind: 'frame', frame: '#9aa070', finish: 'render', module: 4.6, colW: 0.7, colD: 0.1, slabH: 0.5, slabD: 0.1, recess: 1.0,
        infill: pw('#a39d8c', 4.6, 1.4, 1.6, glass('dark'), { sill: 0.6 }) } },
      { skin: pw('#9aa070', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [{ sides: F(358), floors: [1, 1], every: 1, w: 1, depth: 0.3, slab: '#9aa070', rail: 'bars', railColour: '#2b2b2b' }],
    roof: { parapet: 0, canopy: { overhang: 0.6, t: 0.3, h: 0, colour: '#8f966a' },
      plant: [{ w: 2.0, d: 2.0, h: 1.8, at: [-3.5, 0], colour: TANK }, { w: 2.0, d: 2.0, h: 1.8, at: [-0.5, 0], colour: TANK }] },
  },
  // North side, east of the Liberty Centre: the Royal Sweets works, a long two-storey building of cream-grey render
  // running back from the highway, about 8 m high. Its end towards the road is a tall blank wall with the upper floor's
  // strip windows over it; windows on both floors along the entrance drive (the side street's brown block wall in front
  // of that side is the walls layer's).
  // ref: SV Aug 2024 (5.60898,-0.23970 h338), (5.60898,-0.23970 h345)
  {
    id: 'w633108240', name: 'Royal Sweets Limited', floors: 2, groundH: 4.0, floorH: 3.4,
    skin: [
      { sides: F(176, 30), floors: [0, 0], skin: { kind: 'solid', wall: '#d2c9b6', finish: 'render' } },
      { skin: pw('#d2c9b6', 3.0, 1.8, 0.9, glass('dark'), { sill: 1.4, frame: '#4a4d50' }) },
    ],
    roof: { parapet: 0.6, coping: '#c9bfab' },
  },
  // South side: the GTBank branch (its name on the fascia; the logo left out). Two tall storeys of cream render with
  // orange-framed windows, a curved bay of blue glass in the middle of the front under an orange band (the bank's
  // colour, kept), a grey cornice. The curve is drawn as a rounded box.
  // ref: SV Aug 2024 (5.60870,-0.23989 h172)
  {
    id: 'w666785982', name: 'GTBank', floors: 2, groundH: 4.4, floorH: 3.8,
    skin: [
      { sides: F(1, 60), skin: pw('#e8dcc0', 4.0, 1.8, 1.6, glass('dark'), { frame: '#e9e9e6', surround: { w: 0.25, d: 0.08, colour: '#d9632f' } }) },
      { skin: pw('#e8dcc0', 4.5, 1.2, 1.2, glass('dark'), { frame: '#e9e9e6' }) },
    ],
    parts: [{ anchor: { side: F(1), at: 0.5, w: 8.8, d: 1.0, out: 2.2 }, round: 2.0, floors: [0, 1],
      skin: [{ skin: { kind: 'curtain', module: 1.3, mullion: '#d3d6d8', glass: glass('blue', { tint: '#4a7fc4', refl: 0.5, lit: 'busy' }) } }],
      roof: { parapet: 1.4, coping: '#d9632f' } }],
    roof: { parapet: 1.2, coping: '#6b6e72' },
  },
  // The Gulf (Lapaz) station's forecourt canopy.
  // ref: SV Aug 2024 (5.60866,-0.24021 h170)
  skip('w680083395', 'fuel station canopy, drawn by the stations'),
  // North side: this outline is the steps, platform and awnings in front of the yellow chapel block (the next spec).
  // ref: SV Aug 2024 (5.60890,-0.24015 h333) and the satellite
  skip('ob@-2248.9,-87.0', 'steps, platform and awnings in front of the yellow chapel block (drawn with it, w633108189)'),
  // The yellow chapel block, up steps from the forecourt: the east 25 m two storeys of butter-yellow render with
  // blue-framed windows in pairs upstairs (the chapel's billboard on the roof left out), the west 15 m single-storey shop
  // fronts; shops all along behind brown and blue sheet awnings, a flat roof.
  // ref: SV Aug 2024 (5.60890,-0.24015 h333), (5.60890,-0.24015 h330)
  raised({
    id: 'w633108189', name: 'Christian Praise Family Chapel', floors: 1, groundH: 3.8, floorH: 3.3,
    skin: [
      { sides: F(173, 30), floors: [0, 0], skin: shopsRow('#dcbd78', SHUT, { closed: 0.3 }) },
      { skin: pw('#dcbd78', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    parts: [{ anchor: { side: F(171, 10), at: 0.5, w: 24.5, d: 9.2 }, floors: [1, 1],
      skin: [{ sides: F(171, 50), skin: pw('#dcbd78', 5.0, 2.6, 1.5, glass('dark'), { frame: '#3f6fa8' }) },
        { skin: pw('#dcbd78', 4.5, 1.0, 1.1, glass('dark'), { frame: '#3f6fa8' }) }],
      roof: { parapet: 0.9, coping: '#cfae6c' } }],
    ground: { canopies: [{ sides: F(173, 30), depth: 2.4, h: 3.3, colour: '#6e5f4a', colours: ['#6e5f4a', '#3c6aa8'], piece: 6.0, slope: 0.4, finish: 'sheet' }] },
    roof: { parapet: 0, deck: '#8d887f' },
  }, 0.8, { sides: F(173, 30), d: 3.0, wall: '#a39b8e' }),
  // South side behind a roadside kiosk and the cars of a lot: a single-storey house under a dark red hipped sheet roof;
  // its walls are hidden. Low confidence.
  // ref: SV Aug 2024 (5.60859,-0.24050 h170)
  kernel('ob@-2262.0,-188.4', '', 1, '#d9cbb0', '#8e3a32', { roof: 'hip', pitch: 0.3, groundH: 3.2, eaves: 0.5 }),
  // The gallery shop block, east half: two storeys of pale ochre render, shops with maroon steel doors along the ground
  // floor (a blue sheet awning over one), a gallery upstairs behind steel rails with barred windows behind, a rusty-red
  // low hipped sheet roof over it all (the signboards left out).
  // ref: SV Aug 2024 (5.60857,-0.24065 h170), (5.60857,-0.24065 h165)
  {
    id: 'ob@-2277.7,-189.1', floors: 2, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(357), floors: [0, 0], skin: shopsRow(OCHRE, ['#5a2a24', '#6b3a2c', '#8a8780'], { closed: 0.6 }) },
      { sides: F(357), floors: [1, 1], skin: { kind: 'frame', frame: OCHRE, finish: 'render', module: 3.6, colW: 0.5, colD: 0.1, slabH: 0.4, slabD: 0.1, recess: 1.6,
        infill: pw('#d9c08a', 3.6, 1.4, 1.5, glass('dark'), { bars: '#e8e8e4', frame: '#d9d4c8' }) } },
      { skin: pw(OCHRE, 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [{ sides: F(357), floors: [1, 1], every: 1, w: 1, depth: 0.3, slab: OCHRE, rail: 'bars', railColour: '#c9cbcc' }],
    ground: { canopies: [{ sides: F(357), at: 0.65, w: 6, depth: 1.6, h: 3.3, colour: '#3f6db0', slope: 0.4, finish: 'sheet' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8c5a4c', wall: OCHRE, pitch: 0.25, overhang: 1.0, roofOnly: true },
  },
  // The gallery shop block, west half, the same build: barred windows behind the gallery rails, a steel stair at its
  // west end (not drawn), a blue sheet canopy over the last shop.
  // ref: SV Aug 2024 (5.60857,-0.24075 h175), (5.60857,-0.24065 h165)
  {
    id: 'ob@-2291.3,-189.3', floors: 2, groundH: 3.8, floorH: 3.2,
    skin: [
      { sides: F(357), floors: [0, 0], skin: shopsRow(OCHRE, ['#5a2a24', '#6b3a2c', '#8a8780'], { closed: 0.5 }) },
      { sides: F(357), floors: [1, 1], skin: { kind: 'frame', frame: OCHRE, finish: 'render', module: 3.6, colW: 0.5, colD: 0.1, slabH: 0.4, slabD: 0.1, recess: 1.6,
        infill: pw('#d9c08a', 3.6, 1.4, 1.5, glass('dark'), { bars: '#e8e8e4', frame: '#d9d4c8' }) } },
      { skin: pw(OCHRE, 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [{ sides: F(357), floors: [1, 1], every: 1, w: 1, depth: 0.3, slab: OCHRE, rail: 'bars', railColour: '#c9cbcc' }],
    ground: { canopies: [{ sides: F(357), at: 0.8, w: 4, depth: 1.6, h: 3.3, colour: '#4a78b8', slope: 0.4, finish: 'sheet' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#8c5a4c', wall: OCHRE, pitch: 0.25, overhang: 1.0, roofOnly: true },
  },
  // Down the lane behind a timber shed: a two-storey house of pinkish-beige render, dark-framed windows, a low grey
  // hipped sheet roof. Partly hidden by the shed.
  // ref: SV Aug 2024 (5.60856,-0.24084 h164), (5.60856,-0.24084 h170)
  bld('ob@-2296.5,-207.6', '', { floors: 2, groundH: 3.2, floorH: 3.0, wall: '#d4b8a8', win: 'dark', frame: '#3a3330', winW: 1.2, winH: 1.3, module: 3.0,
    front: F(359), roof: 'hip', roofColour: '#7d7a75', pitch: 0.2, eaves: 0.5 }),
  // The Goil station's forecourt canopy.
  // ref: SV Aug 2024 (5.60880,-0.24077 h355)
  skip('w633108193', 'fuel station canopy, drawn by the stations'),
  // North side on a lorry park: a navy-blue shipping container used as a shop.
  // ref: SV Aug 2024 (5.60876,-0.24103 h0)
  {
    id: 'w633127559', floors: 1, groundH: 2.6,
    skin: [{ skin: { kind: 'solid', wall: '#2c3f6e', finish: 'ribbed' } }],
    roof: { parapet: 0, deck: '#34466f' },
  },
  // South side: two storeys, the upper floor of unpainted grey-brown cement render with blue glass windows in dark frames
  // behind a balcony slab edged in cream with a red-brown steel rail, shops below, a green-grey corrugated roof gabled at
  // its east and west ends with deep eaves.
  // ref: SV Aug 2024 (5.60847,-0.24130 h168), (5.60847,-0.24130 h175)
  bld('ob@-2348.3,-202.1', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#a8977a', trim: '#d4b583', win: 'blue', frame: '#2f2f30', winW: 1.6, winH: 1.3,
    module: 3.4, front: F(357), shops: true, shutters: ['#3a2a22', '#6b5040', '#8a8780'],
    balcony: { floors: [1, 1], depth: 1.0, rail: 'bars', colour: '#7a3b2e', slab: '#d4b583' },
    gables: { n: 1, pitch: 0.25, colour: '#8f9a86', overhang: 0.8 } }),
  // North side in front of Akro-Gate Towers: a red fabric tent over stalls, not a building.
  // ref: SV Aug 2024 (5.60873,-0.24128 h355), (5.60873,-0.24128 h338)
  skip('ob@-2355.4,-115.4', 'a red tent over stalls in front of akro-gate towers, not a building'),
  // Two storeys: the upper floor salmon-peach render with wide brown-framed windows, a grey hipped sheet roof with a green
  // fascia, shops below behind a blue patterned awning on timber posts.
  // ref: SV Aug 2024 (5.60847,-0.24130 h168), (5.60847,-0.24130 h175)
  bld('ob@-2358.4,-200.8', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#c29a82', base: '#d0b56c', win: 'dark', frame: '#5a3a2a', winW: 2.2, winH: 1.3,
    module: 3.6, front: F(3), shops: true, shutters: SHUT, awnings: ['#4a73a8', '#5b7fae'], awningD: 2.4,
    roof: 'hip', roofColour: '#6a6560', pitch: 0.2, eaves: 0.6 }),
  // The green two-storey with "media school" on it: lime-green render, white-framed windows upstairs, the ground floor an
  // arcade of round arches in front of the shops, a low brownish hipped sheet roof with a dark fascia (a red sheet
  // lean-to over one shop not drawn).
  // ref: SV Aug 2024 (5.60843,-0.24156 h170), (5.60843,-0.24156 h168), (5.60847,-0.24130 h175)
  bld('ob@-2378.3,-202.0', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: LIME, win: 'dark', frame: '#f2f2ef', winW: 2.0, winH: 1.4, module: 4.4,
    front: F(6), shops: true, shutters: SHUT, roof: 'hip', roofColour: '#8a7a68', pitch: 0.25, eaves: 0.8,
    extra: {
      tiers: [{ floors: [0, 0], cut: { side: F(6), d: 1.8 } }, { floors: [1, 1] }],
      ground: { arcade: [{ sides: F(6), floors: 1, module: 4.4, depth: 1.8, colW: 0.6, colour: LIME, arch: true }] },
    } }),
  // North side by Akro-Gate Towers' gate: a small olive-grey hipped sheet roof on posts over a plank booth.
  // ref: SV Aug 2024 (5.60871,-0.24144 h345), (5.60871,-0.24144 h340)
  posts('w750275393', 2.6, '#9a937a', { module: 6.0, hip: 0.35 }),
  // The green block's west wing (an L reaching behind it): its front a gallery behind round arches with white grilles
  // upstairs, shops under a green sheet awning, a lower grey hipped sheet roof with a brown fascia. Arches drawn square.
  // ref: SV Aug 2024 (5.60843,-0.24156 h170), (5.60843,-0.24156 h168)
  {
    id: 'ob@-2389.2,-209.2', floors: 2, groundH: 3.8, floorH: 3.1,
    skin: [
      { sides: F(6), floors: [0, 0], skin: shopsRow(LIME, SHUT, { closed: 0.3 }) },
      { sides: F(6), floors: [1, 1], skin: { kind: 'frame', frame: '#94a666', finish: 'render', module: 4.0, colW: 0.6, colD: 0.1, slabH: 0.4, slabD: 0.1, recess: 1.0,
        infill: pw('#a7a493', 4.0, 1.4, 2.0, glass('dark'), { sill: 0.3 }) } },
      { skin: pw(LIME, 4.5, 1.0, 1.1, glass('dark')) },
    ],
    balconies: [{ sides: F(6), floors: [1, 1], every: 1, w: 1, depth: 0.3, slab: '#94a666', rail: 'bars', railColour: '#e9e9e4' }],
    ground: { canopies: [{ sides: F(6), depth: 1.6, h: 3.2, colour: '#3d6b4f', slope: 0.45, finish: 'sheet' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#7a7570', wall: LIME, pitch: 0.15, overhang: 0.6, roofOnly: true },
  },
  // Behind the red-roofed shop and hidden by it from the highway: grey sheet roofs on the satellite; two storeys going by
  // the height data. Low confidence.
  // ref: SV Aug 2024 (5.60839,-0.24173 h165) and the satellite
  kernel('ob@-2389.7,-222.5', '', 2, '#c9c1b2', '#857c7a', { roof: 'hip', pitch: 0.18, groundH: 3.2, floorH: 3.0, eaves: 0.4 }),
  // Next to it, hidden the same way (the data calls it unfinished): bare grey block under a grey sheet roof. Low
  // confidence.
  // ref: SV Aug 2024 (5.60839,-0.24173 h165) and the satellite
  kernel('ob@-2396.3,-221.8', '', 2, '#a9a397', '#766b63', { roof: 'hip', pitch: 0.18, groundH: 3.2, floorH: 3.0, eaves: 0.4, wallMat: 'block' }),
  // Two storeys under a steep bright red hipped sheet roof: the upper floor clad in red and light grey panels in a
  // staggered pattern with a big panel of dark blue glass on its east half and a white-framed window, a red sheet awning
  // over an open shop (its back wall painted blue), a spiral stair at the east end (not drawn).
  // ref: SV Aug 2024 (5.60839,-0.24173 h172), (5.60839,-0.24173 h165)
  {
    id: 'ob@-2401.7,-200.9', floors: 2, groundH: 3.8, floorH: 3.4,
    skin: [
      { sides: F(354), floors: [0, 0], skin: shopsRow('#d5d0c6', ['#3f6db0', '#8a8780'], { closed: 0.2, inside: '#35598c' }) },
      { sides: F(354), floors: [1, 1], skin: { kind: 'mosaic', module: 1.4, rows: 5, stagger: true, colours: ['#cf5a43', '#cf5a43', '#aeaba5'], finish: 'acp',
        windows: { every: 4, w: 1.4, h: 1.2, sill: 0.9, frame: '#f0f0ee', glass: glass('dark') } } },
      { skin: pw('#cf5a43', 4.5, 1.0, 1.1, glass('dark')) },
    ],
    parts: [{ anchor: { side: F(354), at: 0.26, w: 4.2, d: 0.4, out: 0.05 }, floors: [1, 1],
      skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#1d2433', glass: glass('blue', { tint: '#2b4fa8', refl: 0.55 }) } }], roof: { parapet: 0 } }],
    ground: { canopies: [{ sides: F(354), depth: 1.8, h: 3.3, colour: '#9a3e36', slope: 0.4, finish: 'sheet' }] },
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#9a3e36', wall: '#cf5a43', pitch: 0.4, overhang: 0.7, roofOnly: true },
  },
  // Behind a compound wall and brown steel gates: a two-storey house of cream-yellow render, brown-framed windows (one
  // behind a big iron grille), a low dull red-brown hipped roof.
  // ref: SV Aug 2024 (5.60839,-0.24173 h172), (5.60839,-0.24173 h165)
  bld('ob@-2406.8,-214.3', '', { floors: 2, groundH: 3.3, floorH: 3.1, wall: '#dcc795', win: 'dark', frame: '#5a3a2a', bars: '#4a3a30', winW: 1.6, winH: 1.4,
    module: 3.6, front: F(6), roof: 'hip', roofColour: '#8f6f5f', pitch: 0.25, eaves: 0.6 }),
  // The Goil station's forecourt canopy at Akweteyman.
  // ref: SV Aug 2024 (5.60868,-0.24160 h320), (5.60871,-0.24144 h340)
  skip('ob@-2408.2,-119.1', 'fuel station canopy, drawn by the stations'),
  // South side behind a low block wall: the Treat Medical Centre (Google Maps and its sign), one storey with a pharmacy
  // at its east end: off-white render, a beige parapet band carrying the signboards (left out), glazed doors and dark
  // windows, a flat roof.
  // ref: SV Aug 2024 (5.60837,-0.24181 h212), (5.60835,-0.24207 h188), (5.60835,-0.24207 h175)
  bld('ob@-2439.4,-214.9', 'Treat Medical Centre', { floors: 1, groundH: 4.2, wall: '#e2ddd2', trim: '#c9b796', win: 'dark', front: F(3), shops: true,
    shopModule: 3.2, shutters: ['#8a8780', '#3e3a36'], shopsClosed: 0.1, shopsGlazed: 0.6, parapet: 1.2 }),
  // Between the clinic and the three-storey block to the west: a single-storey annex of white render under a low grey
  // sheet roof, its narrow end to the road.
  // ref: SV Aug 2024 (5.60835,-0.24207 h188), (5.60837,-0.24181 h212)
  kernel('ob@-2454.0,-212.6', '', 1, '#e6e4df', '#6c6260', { roof: 'hip', pitch: 0.15, groundH: 3.4, eaves: 0.4 }),
  // Behind it: a long single-storey L under grey sheet roofs (the satellite); nothing of it shows over the annex from
  // the highway. Low confidence.
  // ref: SV Aug 2024 (5.60835,-0.24207 h175) and the satellite
  kernel('ob@-2454.3,-239.6', '', 1, '#d2ccc0', '#6f6560', { roof: 'hip', pitch: 0.15, groundH: 3.2, eaves: 0.4 }),
  // Behind the annex, hidden the same way: a single storey under a grey sheet roof (the satellite). Low confidence.
  // ref: SV Aug 2024 (5.60835,-0.24207 h188) and the satellite
  kernel('ob@-2455.6,-224.7', '', 1, '#d2ccc0', '#74675f', { roof: 'hip', pitch: 0.15, groundH: 3.2, eaves: 0.4 }),
];
