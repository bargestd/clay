// Winneba Road (N1) through Weija junction, from the National Investment Bank and the Ecobank plaza east past the Star
// Oil station, Crown Hope House, the Prudential Bank branch and Kwaah Budget Guest House to the Goil and Shell stations,
// the blue warehouse and the Eye Clinic block, batch 2 (the route streets). Street View look-only, Oct 2024 (one view
// May 2016). Written from the batch file. Brands, signs, billboards and painted adverts are left out; the walls under
// them are drawn.
import { bld, glass, kernel, skip } from '../kit';
import type { Glass, Hex, HeroSpec, SkinRule } from '../types';

/** Rules put ahead of a spec's own (the first rule that matches wins). */
const lead = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });

/** An empty window opening in an unfinished building: no glass, no room behind, never lit. */
const OPEN: Glass = { tint: '#1e1c1a', refl: 0.03, rooms: false, lit: 'never' };

/** An unfinished block building: a concrete frame, its columns and slab edges a little proud, filled with bare sandcrete
 *  block, the window openings left empty, a low parapet. */
function blockFrame(id: string, floors: number, o: { block?: Hex; frame?: Hex; module?: number; win?: [number, number]; recess?: number; groundH?: number;
  parapet?: number; lead?: SkinRule[] } = {}): HeroSpec {
  const block = o.block ?? '#a8a194', m = o.module ?? 4.0;
  return {
    id, floors, groundH: o.groundH ?? 3.6, floorH: 3.2,
    skin: [...(o.lead ?? []), { skin: { kind: 'frame', frame: o.frame ?? '#b3ad9f', finish: 'concrete', module: m, colW: 0.4, colD: 0.08, slabH: 0.3, slabD: 0.08,
      recess: o.recess ?? 0.15, infill: { kind: 'punched', wall: block, finish: 'concrete', module: m, win: o.win ?? [1.4, 1.4], sill: 0.9, reveal: 0.2, frame: '#3d3a36', glass: OPEN } } }],
    roof: { parapet: o.parapet ?? 0.6, coping: block, deck: '#8d887f' },
  };
}

export const specs: HeroSpec[] = [
  // Three storeys of bare cement-grey render on the south side, blue glass in tan frames, two bays of recessed balconies
  // behind blue glass rails on the upper floors, shops along the ground floor, a hipped terracotta-pink sheet roof with
  // deep eaves. ref: SV Oct 2024 (5.55021,-0.33171 h177) and (5.55034,-0.33142 h209)
  bld('w1466886437', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#a09f9a', win: 'blue', winW: 1.3, winH: 1.5, module: 3.4, frame: '#c49a52',
    front: { facing: 338 }, shops: true, shopsClosed: 0.3, shutters: ['#8d8f91', '#b9a23c'],
    balcony: { floors: [1, 2], every: 3, w: 2, rail: 'glass', colour: '#3f6db0', depth: 1.0, slab: '#a09f9a' },
    roof: 'hip', roofColour: '#bf6f5c', pitch: 0.3, eaves: 0.8 }),
  // The Ecobank plaza: three storeys of pale cream behind a giant order of square columns that rise to the eaves, galleries
  // with dark steel rails on both upper floors, the bank's glazed hall on the ground floor, a low grey hipped sheet roof
  // with a small blue-trimmed pediment over the middle (not drawn). The name on the pediment is not legible; the name
  // is the OSM point's. ref: SV Oct 2024 (5.55052,-0.33137 h329) and (5.55048,-0.33146 h3)
  bld('w1436052695', 'Ecobank', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#ebe2c6', trim: '#e3d6b0', win: 'dark', winW: 1.5, winH: 1.6, module: 3.4,
    frame: '#3b3f44', front: { facing: 167 }, shops: true, shopModule: 3.6, shopsClosed: 0.1, shopsGlazed: 0.8,
    balcony: { floors: [1, 2], rail: 'bars', colour: '#3a3d40', depth: 1.6 }, roof: 'hip', roofColour: '#8d9093', pitch: 0.15, eaves: 2.0,
    extra: { ground: { arcade: [{ sides: { facing: 167 }, floors: 3, module: 3.6, depth: 1.8, colW: 0.45, colour: '#e8dcb8' }] } } }),
  // The National Investment Bank branch: three storeys of sand-beige render with ledges, white-framed windows in pale
  // surrounds on the top floor, a row of wide dark windows on the first, the banking hall glazed below; the east wall grey
  // render with blue glass; a low hipped roof with a glazed pediment over the middle (not drawn), a rounded bay at the
  // west corner (drawn square). ref: SV Oct 2024 (5.55031,-0.33150 h175) and (5.55040,-0.33122 h207)
  lead(bld('w765938400', 'National Investment Bank', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#d8be96', trim: '#c9ac80', win: 'clear', winW: 1.3, winH: 1.4,
    module: 3.0, frame: '#ecebe6', surrounds: true, ledges: true, front: { facing: 339 }, shops: true, shopModule: 3.8, shopsClosed: 0.1, shopsGlazed: 0.7,
    roof: 'hip', roofColour: '#a2988a', pitch: 0.18, eaves: 0.6 }),
  { sides: { facing: 339 }, floors: [1, 1], skin: { kind: 'punched', wall: '#d8be96', finish: 'render', module: 3.0, win: [2.4, 1.9], sill: 0.6, reveal: 0.15, frame: '#5a5048', glass: glass('dark'),
    ledge: { d: 0.18, h: 0.22, colour: '#c9ac80' } } },
  { sides: { facing: 69 }, skin: { kind: 'punched', wall: '#9b9a95', finish: 'render', module: 3.2, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: glass('blue') } }),
  // Three storeys in salmon-peach render with red-orange bands and balcony fronts, recessed balconies on the upper
  // floors, glazed shopfronts below, a red hipped sheet roof with a gable over the middle of the front (not drawn); the
  // billboards across it left out. ref: SV Oct 2024 (5.55058,-0.33119 h331) and (5.55048,-0.33146 h3)
  bld('w1436052694', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#e9a587', trim: '#d65a3e', win: 'clear', winW: 1.3, winH: 1.5, module: 3.0, frame: '#ecebe6',
    ledges: true, front: { facing: 166 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.6,
    balcony: { floors: [1, 2], every: 2, rail: 'solid', colour: '#d65a3e', depth: 1.0 }, roof: 'hip', roofColour: '#c24a3b', pitch: 0.3, eaves: 0.7 }),
  // An unfinished five-storey block: bare concrete columns and slabs, grey sandcrete infill, round arches along the
  // galleries and arched windows with round grilles on the front (drawn as square openings), roller shutters along the
  // ground floor, column stubs on the roof. ref: SV Oct 2024 (5.55065,-0.33101 h328) and (5.55055,-0.33128 h2)
  blockFrame('w1436052692', 5, { module: 3.6, win: [1.6, 1.8], recess: 0.4, groundH: 3.8, parapet: 0.5, block: '#968f81', frame: '#a59e8f',
    lead: [{ sides: { facing: 166 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#a59e8f', finish: 'concrete', shutters: ['#9a9a96', '#8c8d8b'], closed: 0.95, glazed: 0, openH: 3.0 } }] }),
  // Two storeys in light blue with white pilasters: a gallery along the upper floor behind white rails with glazed
  // shopfronts in white frames, the ground-floor shops painted the brand's deep blue (the lettering left out), a brown
  // hipped sheet roof with three small gables along the front (not drawn).
  // ref: SV Oct 2024 (5.55077,-0.33073 h320) and (5.55065,-0.33101 h357)
  lead(bld('w1436052690', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#8fb1dc', trim: '#eceeee', base: '#3b64ac', win: 'clear', winW: 1.6, winH: 1.8, module: 3.4,
    frame: '#eceeee', pilasters: true, front: { facing: 167 }, shops: true, shopsClosed: 0.5, shopsGlazed: 0.1, shutters: ['#3b64ac', '#4a72b8'],
    balcony: { floors: [1, 1], rail: 'bars', colour: '#e8eaea', depth: 1.4 }, roof: 'hip', roofColour: '#7a5545', pitch: 0.3, eaves: 0.7 }),
  { sides: { facing: 167 }, floors: [1, 1], skin: { kind: 'shops', module: 3.4, pier: '#8fb1dc', shutters: ['#d9dcdc'], openH: 2.5, glazed: 0.7, closed: 0.1 } }),
  // The Star Oil station's canopy over the pumps: a flat roof on white columns with a deep fascia, blue below a yellow
  // band (the logo left out); its two-storey shop stands behind it. ref: SV Oct 2024 (5.55043,-0.33112 h165) and
  // (5.55052,-0.33084 h196)
  { id: 'w1466886434', name: 'One Star', floors: 1, groundH: 5.4,
    skin: [{ skin: { kind: 'open', module: 8.0, colW: 0.6, colour: '#ecebe7', fascia: 1.2, fasciaColour: '#2c5ca8', stripe: '#f0a43a' } }],
    roof: { parapet: 0, deck: '#d9d8d4' } },
  // Two storeys of salmon pink: a projecting slab band in pale pink over the ground floor, big windows behind white
  // grilles upstairs, glazed and barred shopfronts below, a flat roof (the microfinance sign left out).
  // ref: SV Oct 2024 (5.55059,-0.33066 h148) and (5.55069,-0.33041 h189)
  bld('w1436531925', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#e8b59e', trim: '#f0cbbb', win: 'clear', winW: 2.4, winH: 1.7, module: 3.2, frame: '#e9e6e2',
    bars: '#ecebe8', front: { facing: 340 }, shops: true, shopsClosed: 0.3, shopsGlazed: 0.4, canopy: { depth: 1.2, colour: '#f0cbbb' }, parapet: 0.6 }),
  // Bare sandcrete block, three storeys, a few windows behind white grilles, open shops along the ground floor; a fourth
  // storey begun as an open frame over the west end with a round stair turret (not drawn).
  // ref: SV Oct 2024 (5.55073,-0.33033 h149) and (5.55084,-0.33005 h183)
  bld('w1436052689', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#a8a090', finish: 'concrete', win: 'clear', winW: 1.4, winH: 1.4, module: 4.5, frame: '#c9c6bf',
    bars: '#e6e6e2', front: { facing: 342 }, shops: true, shopsClosed: 0.3, shopsGlazed: 0.3, shutters: ['#8e908f'], parapet: 0.9 }),
  // Four storeys of cement-grey render with blue-framed windows: a central bay framed by round columns that rise to the
  // eaves, curved balconies with white scrolled railings on its three upper floors, a glazed restaurant on the ground
  // floor, a grey-green hipped sheet roof with a gable over the central bay.
  // ref: SV Oct 2024 (5.55109,-0.32987 h328) and (5.55100,-0.33012 h359)
  bld('w1436051230', '', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#bcb6a8', win: 'clear', winW: 1.5, winH: 1.4, module: 3.4, frame: '#2f62b0',
    front: { facing: 159 }, shops: true, shopsClosed: 0.1, shopsGlazed: 0.7, roof: 'hip', roofColour: '#7e8b88', pitch: 0.3, eaves: 0.7,
    extra: {
      ground: { arcade: [{ sides: { facing: 159 }, at: 0.5, w: 8.4, floors: 4, module: 4.2, depth: 1.9, colW: 0.45, colour: '#d6d1c4' }] },
      parts: [{ anchor: { side: { facing: 159 }, at: 0.5, w: 8.0, d: 2.0, out: 0.3 }, floors: [0, 3],
        skin: [{ skin: { kind: 'punched', wall: '#bcb6a8', finish: 'render', module: 4.0, win: [2.2, 2.2], sill: 0.2, reveal: 0.15, frame: '#2f62b0', glass: glass('clear') } }],
        balconies: [{ sides: { facing: 159 }, floors: [1, 3], depth: 1.3, slab: '#d6d1c4', rail: 'lattice', railColour: '#ecebe6', round: 0.8 }],
        roof: { gables: { n: 1, pitch: 0.55, colour: '#7e8b88', overhang: 0.9 } } }],
    } }),
  // Three storeys of white frame on green round columns: galleries with grey rails on the upper floors set back behind
  // the columns, wide windows, a deep white fascia along the roof, shops under a green sheet canopy on the ground floor
  // (the billboard on the front left out). ref: SV Oct 2024 (5.55099,-0.32971 h179) and (5.55106,-0.32954 h208)
  bld('w1436052687', '', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#e9e6dd', trim: '#ecebe6', win: 'clear', winW: 2.2, winH: 1.7, module: 4.0, frame: '#c9cccc',
    front: { facing: 337 }, shops: true, shopsClosed: 0.3, shutters: ['#8e9193', '#c9a43c'], balcony: { floors: [1, 2], rail: 'bars', colour: '#9aa0a3', depth: 1.6 },
    parapet: 1.1,
    extra: { ground: {
      canopies: [{ sides: { facing: 337 }, depth: 2.4, h: 3.6, colour: '#4f8a5c', slope: 0.5, finish: 'sheet' }],
      arcade: [{ sides: { facing: 337 }, floors: 3, module: 4.0, depth: 1.8, colW: 0.45, colour: '#7cae84' }],
    } } }),
  // Two storeys of salmon render: a gallery along the upper floor behind grey steel rails with shop doors along it, shops
  // below, a flat roof with reinforcing bars standing up for another floor (the billboards on the roof left out).
  // ref: SV Oct 2024 (5.55141,-0.32923 h320) and (5.55129,-0.32952 h358)
  lead(bld('w1478587840', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#e3a790', trim: '#d68f78', win: 'dark', front: { facing: 157 }, shops: true, shopsClosed: 0.4,
    shutters: ['#8f9294', '#6f7376'], balcony: { floors: [1, 1], rail: 'bars', colour: '#8d9093', depth: 1.5 }, parapet: 0.4 }),
  { sides: { facing: 157 }, floors: [1, 1], skin: { kind: 'shops', module: 3.4, pier: '#e3a790', shutters: ['#8f9294'], openH: 2.4, glazed: 0.3, closed: 0.4 } }),
  // Two storeys of cream render under a steep hipped salmon-pink sheet roof, its hip end to the road: a gallery with
  // steel rails upstairs, shops under red awnings below. ref: SV Oct 2024 (5.55123,-0.32917 h162) and
  // (5.55138,-0.32881 h206)
  bld('w1455421908', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#ebe4d3', win: 'dark', winW: 1.3, winH: 1.5, module: 3.2, front: { facing: 335 }, shops: true,
    shopsClosed: 0.3, awnings: ['#c8473d', '#e8e4dc'], balcony: { floors: [1, 1], rail: 'bars', colour: '#9a9c9e', depth: 1.2 },
    roof: 'hip', roofColour: '#d88d77', pitch: 0.45, eaves: 0.7 }),
  // Three storeys of bare cement-grey render: five green-framed windows spaced along the top floor, a gallery behind grey
  // steel rails with shop doors along the first floor, shops under blue awnings below, a flat roof.
  // ref: SV Oct 2024 (5.55130,-0.32900 h171) and (5.55138,-0.32881 h206)
  lead(bld('w1455421909', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#bbb6ab', win: 'clear', winW: 1.2, winH: 1.3, module: 3.6, frame: '#3f9a6e',
    front: { facing: 335 }, shops: true, shopsClosed: 0.3, awnings: ['#2f5fa8', '#e7e5df'], balcony: { floors: [1, 1], rail: 'bars', colour: '#8f9295', depth: 1.4 },
    parapet: 0.5 }),
  { sides: { facing: 335 }, floors: [1, 1], skin: { kind: 'shops', module: 3.0, pier: '#bbb6ab', shutters: ['#9a9d9f'], openH: 2.4, glazed: 0.3, closed: 0.3 } }),
  // A long row of one-storey shops in white render with grey and orange roller shutters under a thin canopy slab, and on
  // top of it an unfinished second storey of bare sandcrete block, open to the sky, reinforcing bars standing up (drawn
  // with a flat roof). ref: SV Oct 2024 (5.55148,-0.32907 h15) and (5.55152,-0.32897 h25); its west end in
  // (5.55163,-0.32866 h344)
  lead(bld('w1476960917', '', { floors: 2, groundH: 3.6, floorH: 3.0, wall: '#b4ac9b', finish: 'concrete', base: '#e2ded5', win: 'dark', winW: 1.2, winH: 1.2, module: 4.0,
    front: { facing: 157 }, shops: true, shopsClosed: 0.5, shutters: ['#8e9193', '#d0743e'], canopy: { depth: 1.0, colour: '#d8d3c8' }, parapet: 0.2 }),
  { floors: [1, 1], skin: { kind: 'punched', wall: '#b4ac9b', finish: 'concrete', module: 4.0, win: [1.2, 1.2], sill: 0.9, reveal: 0.2, frame: '#3d3a36', glass: OPEN } }),
  // Danica Plastics (its name on the front): two storeys of pale blue-grey render, the upper floor a loggia of round
  // arches on columns (drawn as tall dark windows in white surrounds), plain walls with brown doors below behind a front
  // wall and brown gates, a hipped pale-green sheet roof with two dark-red-trimmed gables on the front (not drawn).
  // ref: SV Oct 2024 (5.55163,-0.32866 h352) and (5.55152,-0.32897 h25)
  bld('w1476960918', 'Danica Plastics', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#b8ced1', trim: '#e2e8e7', win: 'dark', winW: 1.6, winH: 1.9, sill: 0.5, module: 2.6,
    frame: '#3a3d40', surrounds: true, front: { facing: 157 }, roof: 'hip', roofColour: '#8fbd97', pitch: 0.3, eaves: 0.6 }),
  // A bar and events place: one storey of white shops and an open bar under low sheet roofs on posts along the front,
  // and over the middle a taller block clad in a patchwork of white, red, blue and ochre square panels (the lettering on
  // the roof left out). ref: SV Oct 2024 (5.55206,-0.32761 h327) and (5.55196,-0.32787 h360)
  bld('w1436084391', '', { floors: 1, groundH: 4.0, wall: '#e6e3dc', front: { facing: 161 }, shops: true, shopModule: 4.0, shopsClosed: 0.3, shopsGlazed: 0.3,
    shutters: ['#9a9d9f'], awnings: ['#3f7d4f', '#9a8f84'], awningD: 2.4, parapet: 0.5,
    extra: { parts: [{ rect: [0, 0, 16, 12], floors: [1, 1], floorH: 4.4,
      skin: [{ skin: { kind: 'mosaic', module: 1.6, rows: 2, colours: ['#efeee9', '#efeee9', '#e7e5df', '#efeee9', '#c8392e', '#2e4f9c', '#d9a24a'], finish: 'acp' } }],
      roof: { parapet: 0.6, coping: '#efeee9' } }] } }),
  // Two storeys of pale green render: the upper floor a long row of tall clear windows in white frames, glazed
  // shopfronts below (a pizza restaurant and insurers' offices) under a green fascia band, a salmon-pink hipped sheet roof
  // over several wings (the signs left out). ref: SV Oct 2024 (5.55221,-0.32726 h329) and (5.55210,-0.32754 h357)
  bld('w1436084388', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#abcfab', trim: '#e9ece6', win: 'clear', winW: 2.0, winH: 2.2, sill: 0.5, module: 2.6, frame: '#e9ece6',
    front: { facing: 165 }, shops: true, shopModule: 4.0, shopsClosed: 0.05, shopsGlazed: 0.85, canopy: { depth: 0.9, colour: '#8fb98f' },
    roof: 'hip', roofColour: '#dc8b73', pitch: 0.3, eaves: 0.8 }),
  // Phastor Limited (its name along the roof): three storeys of cream render with royal-blue cladding up the corners and
  // either side of a strip of blue glass over the entrance, blue-framed windows in pairs, a deep blue fascia round the
  // roof; breeze-block screens along the west wing (not drawn). ref: SV Oct 2024 (5.55190,-0.32749 h159) and
  // (5.55202,-0.32715 h190)
  bld('w1442782350', 'Phastor Limited', { floors: 3, groundH: 4.0, floorH: 3.6, wall: '#e3dcc9', trim: '#2f5cb4', win: 'blue', winW: 1.2, winH: 1.6, perModule: 2,
    module: 3.6, frame: '#2f5cb4', front: { facing: 307, spread: 40 }, parapet: 0.3,
    extra: {
      blades: [
        { side: { facing: 307, spread: 40 }, at: 0.02, floors: [0, 2], w: 1.6, d: 0.15, colour: '#2f5cb4' },
        { side: { facing: 307, spread: 40 }, at: 0.98, floors: [0, 2], w: 1.6, d: 0.15, colour: '#2f5cb4' },
        { side: { facing: 307, spread: 40 }, at: 0.42, floors: [0, 2], w: 1.2, d: 0.15, colour: '#2f5cb4' },
        { side: { facing: 307, spread: 40 }, at: 0.58, floors: [0, 2], w: 1.2, d: 0.15, colour: '#2f5cb4' },
      ],
      parts: [{ anchor: { side: { facing: 307, spread: 40 }, at: 0.5, w: 3.6, d: 0.4, out: 0.25 }, floors: [0, 2],
        skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#2f5cb4', glass: glass('blue') } }], roof: { parapet: 0.3, coping: '#2f5cb4' } }],
      tiers: [{ floors: [0, 2], cap: { d: 0.6, h: 1.0, colour: '#2f5cb4' } }],
    } }),
  // Not a building: a big roadside billboard on a steel frame in front of the unfinished block (the advert left out).
  // ref: SV Oct 2024 (5.55225,-0.32713 h334) and (5.55213,-0.32746 h12)
  skip('ob@-11890.0,-6356.3', 'a roadside billboard on a steel frame and a heap of building materials, not a building'),
  // One footprint over two buildings side by side: at the west end an unfinished two-storey block of raw render, grey
  // roller shutters along the ground floor and an open gallery behind columns upstairs, a flat roof; at the east end a
  // two-storey building in lime green with white-framed windows, round-arched openings and a shop below, under a hipped
  // blue-grey sheet roof. ref: SV Oct 2024 (5.55229,-0.32703 h324), (5.55221,-0.32726 h359) and (5.55225,-0.32713 h334)
  lead(bld('w1436084387', '', { floors: 2, groundH: 3.8, floorH: 3.3, wall: '#cbbfa6', finish: 'concrete', win: 'dark', winW: 1.4, winH: 1.4, module: 3.6,
    front: { facing: 173 }, shops: true, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#7d8083', '#8e9194'], parapet: 0.15,
    extra: { parts: [{ rect: [6.7, 0, 16.5, 11.1], floors: [0, 1],
      skin: [
        { sides: { facing: 173 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#8fcf6a', shutters: ['#6c4a3a'], openH: 2.8, glazed: 0.4, closed: 0.2 } },
        { skin: { kind: 'punched', wall: '#8fcf6a', finish: 'render', module: 3.0, win: [1.3, 1.3], sill: 0.9, reveal: 0.15, frame: '#ecebe6', glass: glass('clear'),
          surround: { w: 0.12, d: 0.05, colour: '#ecebe6' } } },
      ],
      roof: { hip: { pitch: 0.28, overhang: 0.6, colour: '#9fb0bd', finish: 'metal' } } }] } }),
  { sides: { facing: 173 }, floors: [1, 1], skin: { kind: 'frame', frame: '#cbbfa6', finish: 'concrete', module: 3.6, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 1.6,
    infill: { kind: 'punched', wall: '#b9ad94', finish: 'concrete', module: 3.6, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#3d3a36', glass: OPEN } } }),
  // Crown Hope House (its name on the front): three storeys of sand render with dark-framed windows, a box of dark glass
  // windows projecting over the west half of the front on the upper floors, two slender round columns rising to the
  // eaves either side of the entrance bay, a brown hipped roof of tile-profile sheet with deep eaves (the to-let banner
  // left out). ref: SV Oct 2024 (5.55246,-0.32654 h334) and (5.55236,-0.32684 h7)
  bld('w1475184276', 'Crown Hope House', { floors: 3, groundH: 3.6, floorH: 3.3, wall: '#d7c8aa', trim: '#cbb994', win: 'dark', winW: 1.3, winH: 1.5, module: 3.2,
    frame: '#3a3532', front: { facing: 171 }, roof: 'hip', roofColour: '#6f4f40', roofMat: 'tile', pitch: 0.35, eaves: 1.6,
    extra: {
      ground: { arcade: [{ sides: { facing: 171 }, at: 0.55, w: 5.0, floors: 3, module: 5.0, depth: 1.4, colW: 0.5, colour: '#d9cfb8' }] },
      parts: [{ anchor: { side: { facing: 171 }, at: 0.22, w: 4.5, d: 0.5, out: 0.8 }, floors: [1, 2],
        skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#3a3532', glass: glass('dark') } }], roof: { parapet: 0.2, coping: '#cbb994' } }],
    } }),
  // Prudential Bank's Weija branch (the name on its sign): one tall storey of white render with a blue fascia, tall dark
  // windows, two blue columns at the entrance, a hipped roof of brown tile-profile sheet with a glazed gable over the
  // entrance (not drawn). ref: SV Oct 2024 (5.55252,-0.32636 h340) and (5.55242,-0.32666 h12)
  bld('w1436084394', 'Prudential Bank, Weija branch', { floors: 1, groundH: 4.6, wall: '#ecebe6', trim: '#2f5fb0', win: 'dark', winW: 1.4, winH: 2.2, sill: 0.8, module: 3.4,
    frame: '#e9e9e6', front: { facing: 172 }, roof: 'hip', roofMat: 'tile', roofColour: '#7b4b37', pitch: 0.4, eaves: 1.8,
    extra: { ground: { arcade: [{ sides: { facing: 172 }, at: 0.45, w: 5.0, floors: 1, module: 2.5, depth: 1.6, colW: 0.4, colour: '#3f8fc8' }] } } }),
  // Three storeys on the south side: the lower two painted blue with a white band at the slab, shops under red awnings,
  // the top storey still bare block with an open gallery behind round columns, all under a finished maroon hipped sheet
  // roof. The near view is blocked by a tree; seen in the far one. ref: SV Oct 2024 (5.55234,-0.32619 h209)
  lead(bld('w1475184330', '', { floors: 3, groundH: 3.8, floorH: 3.2, wall: '#3e6ebf', trim: '#e6e6e2', win: 'dark', winW: 1.3, winH: 1.4, module: 3.2, frame: '#e6e6e2',
    ledges: true, front: { facing: 333 }, shops: true, shopsClosed: 0.4, shutters: ['#3e6ebf', '#8e9194'], awnings: ['#c8403a'],
    roof: 'hip', roofColour: '#8b3f40', pitch: 0.3, eaves: 0.7 }),
  { floors: [2, 2], skin: { kind: 'frame', frame: '#b0a896', finish: 'concrete', module: 3.4, colW: 0.45, colD: 0.1, slabH: 0.3, slabD: 0.1, recess: 1.2,
    infill: { kind: 'punched', wall: '#a49c8c', finish: 'concrete', module: 3.4, win: [1.2, 1.3], sill: 0.9, reveal: 0.2, frame: '#3d3a36', glass: OPEN } } }),
  // Hotel VI Channel (its name on the front): four storeys of white render with a roof terrace behind brown timber rails
  // and a green-roofed bar on it, white-framed windows, three arched recesses with glass-railed balconies on each upper
  // floor, the west wall clad in brown stone tiles with small windows; a bar under a timber pergola in the forecourt
  // (not drawn). ref: SV Oct 2024 (5.55266,-0.32587 h350) and (5.55257,-0.32616 h22)
  lead(bld('w1475184278', 'Hotel VI Channel', { floors: 4, groundH: 4.0, floorH: 3.3, wall: '#f0efea', trim: '#e3e1db', win: 'clear', winW: 1.4, winH: 1.6, module: 3.4,
    frame: '#ecebe6', surrounds: true, front: { facing: 165 }, shops: true, shopsClosed: 0.1, shopsGlazed: 0.6,
    balcony: { floors: [1, 3], every: 2, rail: 'glass', colour: '#9fb4bd', depth: 1.0 },
    extra: { roof: { parapet: 1.1, coping: '#6b4b36', plant: [{ w: 6, d: 4, h: 2.6, at: [-6, 0], colour: '#5d6e4f' }] } } }),
  { sides: { facing: 255 }, skin: { kind: 'punched', wall: '#8a6c53', finish: 'stone', module: 3.0, win: [0.9, 1.1], sill: 1.0, reveal: 0.12, frame: '#ecebe6', glass: glass('clear') } }),
  // Two storeys of cream render along the road: glazed shopfronts (a bank's hall among them) under a slab canopy, wide
  // dark windows upstairs, the east end's upper floor an open frame, reinforcing bars on the roof. The building's name
  // stands on the roof edge but is not legible enough to use. ref: SV Oct 2024 (5.55256,-0.32544 h203) and
  // (5.55267,-0.32509 h232)
  bld('w1475184338', '', { floors: 2, groundH: 4.2, floorH: 3.4, wall: '#ddd3bf', trim: '#cfc4ae', win: 'dark', winW: 2.4, winH: 1.7, module: 3.6, frame: '#8e8f8d',
    front: { facing: 340 }, shops: true, shopModule: 4.0, shopsClosed: 0.2, shopsGlazed: 0.5, shutters: ['#8e9193'], canopy: { depth: 1.2, colour: '#cfc4ae' }, parapet: 0.6 }),
  // Two storeys with a terracotta-red frame and walls: a gallery along the upper floor behind blue steel rails, open shops
  // below, a roof of three gabled bays in pale blue-grey sheet with blue fascias along the front (the company's signs
  // left out). ref: SV Oct 2024 (5.55282,-0.32524 h335) and (5.55277,-0.32545 h15)
  bld('w1477854282', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#c7604a', trim: '#d77a62', win: 'dark', winW: 2.0, winH: 2.0, sill: 0.3, module: 3.4, frame: '#3f5f9a',
    front: { facing: 168 }, shops: true, shopsClosed: 0.3, shutters: ['#3f68b0', '#8e9194'], balcony: { floors: [1, 1], rail: 'bars', colour: '#3a64b0', depth: 1.5 },
    gables: { n: 3, pitch: 0.55, colour: '#93a8b0', overhang: 0.6 } }),
  // Seen only far down the side street between the cream shop block and the white arcaded block: three storeys of cream
  // render with galleries behind brown rails on the upper floors and a red hipped sheet roof.
  // ref: SV Oct 2024 (5.55256,-0.32544 h168) and (5.55256,-0.32544 h203)
  bld('w1475184337', '', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e4cf9d', trim: '#d9c08a', win: 'dark', winW: 1.3, winH: 1.4, module: 3.2,
    front: { facing: 30, spread: 70 }, balcony: { floors: [1, 2], rail: 'bars', colour: '#6b4a3a', depth: 1.4 }, roof: 'hip', roofColour: '#b0503c', pitch: 0.3, eaves: 0.7 }),
  // One footprint over two buildings side by side: at the west end two storeys of cream-salmon render with an orange-red
  // band, barred windows upstairs and a shop under a lean-to sheet canopy on posts, under a red hipped sheet roof; at the
  // east end two storeys with a lilac upper floor of big barred windows over a white ground floor, a fast-food place
  // under a sheet canopy, a flat roof with a thin overhang. ref: SV Oct 2024 (5.55284,-0.32514 h346) and
  // (5.55279,-0.32539 h22)
  bld('w1477854283', '', { floors: 2, groundH: 3.8, floorH: 3.2, wall: '#d8c4d8', base: '#ecebe6', win: 'clear', winW: 2.0, winH: 1.4, module: 3.4, frame: '#3a3d40',
    bars: '#3f4245', front: { facing: 168 }, shops: true, shopsClosed: 0.2, shopsGlazed: 0.2, awnings: ['#d9d6cf', '#a9aba9'], awningD: 2.2, parapet: 0.15,
    extra: { parts: [{ rect: [7.15, 0, 16.1, 15.4], floors: [0, 1],
      skin: [
        { sides: { facing: 168 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#e9c3a6', shutters: ['#8e9194'], openH: 2.8, glazed: 0.2, closed: 0.2 } },
        { skin: { kind: 'punched', wall: '#e9c3a6', finish: 'render', module: 3.2, win: [1.4, 1.4], sill: 0.9, reveal: 0.15, frame: '#5a3e2c', glass: glass('dark'), bars: '#3f4245',
          ledge: { d: 0.18, h: 0.3, colour: '#d6603f' } } },
      ],
      roof: { hip: { pitch: 0.3, overhang: 0.6, colour: '#b5473a', finish: 'metal' } } }] } }),
  // Three storeys of white render with arcaded galleries along the whole front: blue steel rails on both upper floors,
  // round arches between the columns on the top floor with terracotta walls behind, white-framed windows, shops with
  // blue doors below, a low hipped roof with a blue-grey fascia and a gable with a fan window over the middle (not drawn)
  // (the company's sign left out). ref: SV Oct 2024 (5.55262,-0.32527 h156) and (5.55267,-0.32509 h198)
  lead(bld('w1475184341', '', { floors: 3, groundH: 3.8, floorH: 3.4, wall: '#ecebe4', win: 'clear', winW: 1.6, winH: 1.9, sill: 0.4, module: 3.6, frame: '#7a6a5a',
    front: { facing: 338 }, shops: true, shopsClosed: 0.4, shutters: ['#3a64b0', '#8e9194'], balcony: { floors: [1, 2], rail: 'bars', colour: '#3a64b0', depth: 1.8 },
    roof: 'hip', roofColour: '#8a9aa3', pitch: 0.2, eaves: 2.2,
    extra: { ground: { arcade: [{ sides: { facing: 338 }, floors: 3, module: 4.2, depth: 2.0, colW: 0.45, colour: '#ecebe4', arch: true }] } } }),
  { sides: { facing: 338 }, floors: [2, 2], skin: { kind: 'punched', wall: '#d58a5c', finish: 'render', module: 3.6, win: [1.6, 1.9], sill: 0.4, reveal: 0.15, frame: '#7a6a5a', glass: glass('clear') } }),
  // Kwaah Budget Guest House (its name on the front): three storeys of yellow render with white pilasters, a projecting
  // ledge over the ground floor, wide brown-framed windows, brown timber doors and a carriage entrance on the ground
  // floor, a red-brown hipped sheet roof with a small gable over the middle (not drawn).
  // ref: SV Oct 2024 (5.55273,-0.32489 h199) and (5.55280,-0.32453 h230)
  bld('w1475184343', 'Kwaah Budget Guest House', { floors: 3, groundH: 3.6, floorH: 3.2, wall: '#e9c95c', trim: '#f0ede4', win: 'dark', winW: 1.8, winH: 1.4, module: 3.6,
    frame: '#5a3e2c', pilasters: true, front: { facing: 345 }, shops: true, shopModule: 3.6, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#8a5236', '#7d4a31'],
    canopy: { depth: 0.9, colour: '#e9c95c' }, roof: 'hip', roofColour: '#93473a', pitch: 0.3, eaves: 0.7 }),
  // Four storeys of pale grey render with blue-framed windows, a big corner window upstairs, a rounded balcony with steel
  // rails on the first floor and a smaller one above, a stair tower with breeze-block screens on the east side (not
  // drawn), blue garage doors on the ground floor, a low hipped roof with teal-blue eaves and a fan window in a gable.
  // Mostly hidden by a bus in both views. ref: SV Oct 2024 (5.55280,-0.32453 h160) and (5.55288,-0.32415 h208)
  bld('w1475184346', '', { floors: 4, groundH: 3.8, floorH: 3.2, wall: '#d0cbbf', trim: '#dcd8cf', win: 'clear', winW: 1.6, winH: 1.5, module: 3.4, frame: '#2f62b0',
    front: { facing: 1 }, shops: true, shopModule: 4.0, shopsClosed: 0.9, shopsGlazed: 0, shutters: ['#3a64ad'],
    balcony: { floors: [1, 2], every: 3, w: 2, rail: 'bars', colour: '#c7cbcf', depth: 1.4, round: 1.0 }, roof: 'hip', roofColour: '#5d8796', pitch: 0.22, eaves: 0.9 }),
  // Three storeys: a glazed restaurant on the ground floor between orange-red pilasters under black and orange bands, a
  // gallery behind steel rails on the first floor, a white top floor with a row of big blue-framed arched windows, a low
  // hipped roof with a blue fascia, a spiral steel stair at the west end (not drawn) (the school's and restaurant's signs
  // left out). The near view is blocked by a bus. ref: SV Oct 2024 (5.55294,-0.32378 h193)
  bld('w1468490066', '', { floors: 3, groundH: 4.0, floorH: 3.4, wall: '#ecebe5', trim: '#e2563b', win: 'clear', winW: 2.6, winH: 1.9, sill: 0.6, module: 3.4,
    frame: '#2f62b8', pilasters: true, ledges: true, front: { facing: 353 }, shops: true, shopsClosed: 0.1, shopsGlazed: 0.7,
    balcony: { floors: [1, 1], rail: 'bars', colour: '#c0c4c7', depth: 1.4 }, roof: 'hip', roofColour: '#6e7f8c', pitch: 0.15, eaves: 0.6 }),
  // Two storeys of shops in peach render: orange-red columns two storeys high along the front carry the roof slab over a
  // gallery behind dark lattice railings, barred windows upstairs, green steel lock-up doors mostly shut below.
  // ref: SV Oct 2024 (5.55294,-0.32378 h149) and (5.55290,-0.32403 h117)
  bld('w1476219482', '', { floors: 2, groundH: 3.6, floorH: 3.2, wall: '#dfb17f', trim: '#e06a4e', win: 'dark', winW: 1.4, winH: 1.5, module: 3.4, bars: '#3a3533',
    front: { facing: 353 }, shops: true, shopsClosed: 0.85, shopsGlazed: 0, shutters: ['#6f9a80', '#8aa597', '#7a8f86'],
    balcony: { floors: [1, 1], rail: 'lattice', colour: '#3a3533', depth: 1.8, slab: '#dfb17f' }, parapet: 0.3,
    extra: { ground: { arcade: [{ sides: { facing: 353 }, floors: 2, module: 4.2, depth: 1.9, colW: 0.35, colour: '#e06a4e' }] } } }),
  // Three storeys clad on the upper floors in a chequer of white and ochre squares, wide white-framed windows, a
  // continuous steel-railed balcony on the first floor and a round one on the bay in the middle (drawn straight), glazed
  // shopfronts on the ground floor behind a timber pergola (not drawn), a grey hipped sheet roof with a small gable.
  // ref: SV Oct 2024 (5.55317,-0.32340 h347) and (5.55313,-0.32366 h25)
  lead(bld('w1431833843', '', { floors: 3, groundH: 4.0, floorH: 3.3, wall: '#f0eee8', win: 'clear', winW: 1.8, winH: 1.8, module: 3.0, frame: '#ecebe6',
    front: { facing: 175 }, shops: true, shopModule: 3.0, shopsClosed: 0.05, shopsGlazed: 0.9, balcony: { floors: [1, 1], rail: 'bars', colour: '#c9ccce', depth: 1.0 },
    roof: 'hip', roofColour: '#7c8386', pitch: 0.25, eaves: 0.6 }),
  { floors: [1, 2], skin: { kind: 'mosaic', module: 1.5, rows: 2, colours: ['#f1efe9', '#e1a23b'], finish: 'render',
    windows: { every: 2, w: 1.3, h: 1.5, sill: 0.8, frame: '#ecebe6', glass: glass('clear') } } }),
  // The Goil station's canopy over the pumps: a flat roof with rounded ends, a deep fascia in the brand's orange-red on
  // orange-red columns (the logo left out); the station's shop stands behind it. ref: SV Oct 2024
  // (5.55304,-0.32307 h167) and (5.55308,-0.32280 h209)
  { id: 'w1468490065', name: 'BoilMax', floors: 1, groundH: 5.6,
    skin: [{ skin: { kind: 'open', module: 7.0, colW: 0.6, colour: '#e0582f', fascia: 1.0, fasciaColour: '#e5552f' } }],
    roof: { parapet: 0, deck: '#e4e3df' } },
  // The Shell station's buildings behind its canopy: one storey of white render with a yellow fascia band (a red stripe
  // through it), the shop's glass front and, to the east, open service bays (the brand's signs left out).
  // ref: SV Oct 2024 (5.55325,-0.32287 h352) and (5.55321,-0.32317 h22)
  bld('w1431833844', 'Shell', { floors: 1, groundH: 4.2, wall: '#eceae5', trim: '#f2c21c', front: { facing: 180 }, shops: true, shopModule: 4.0, shopsClosed: 0.1,
    shopsGlazed: 0.5, shutters: ['#d8d8d4'], canopy: { depth: 0.8, colour: '#f2c21c' }, parapet: 0.6 }),
  // A tall narrow block end-on to the road behind a blue wall: four storeys of cream render, small windows with little
  // hoods along its long sides, orange-pink stripes up the blank end wall. ref: SV Oct 2024 (5.55309,-0.32267 h179) and
  // (5.55312,-0.32239 h217)
  bld('ob@-11375.1,-6328.2', '', { floors: 4, groundH: 3.4, floorH: 3.2, wall: '#e6d2a6', trim: '#dc9a72', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0,
    front: 'longest', blank: 'shortest', parapet: 0.6,
    extra: { blades: [
      { side: { facing: 354 }, at: 0.25, floors: [0, 3], w: 0.4, d: 0.08, colour: '#dc9a72' },
      { side: { facing: 354 }, at: 0.75, floors: [0, 3], w: 0.4, d: 0.08, colour: '#dc9a72' },
    ] } }),
  // A big warehouse in pale blue render: tall walls with long bands of louvred vents high up, lock-up shops along the
  // road under a lean-to sheet canopy, five barrel vaults of beige sheet side by side across it (the to-let sign left
  // out). ref: SV Oct 2024 (5.55314,-0.32218 h200) and (5.55309,-0.32267 h179)
  bld('w1476219465', '', { floors: 2, groundH: 3.8, floorH: 4.8, wall: '#a9bddf', win: 'louvre', winW: 4.8, winH: 1.0, sill: 2.6, module: 6.0, frame: '#9fb2d4',
    front: { facing: 353 }, shops: true, shopModule: 3.4, shopsClosed: 0.6, shopsGlazed: 0, shutters: ['#3f4a62', '#7e8796'],
    vault: { rise: 2.6, colour: '#c8b48e', finish: 'ribbed', n: 5, overhang: 0.4 },
    extra: { ground: { canopies: [{ sides: { facing: 353 }, depth: 3.2, h: 3.5, colour: '#bca98a', slope: 0.6, finish: 'sheet' }] } } }),
  // Three storeys in charcoal-grey render with mustard posts and beams: continuous galleries with ornate cream steel
  // balustrades on both upper floors, deep eaves on posts, a grey hipped sheet roof with a gable over the middle, shops
  // with steel doors below (the eye clinic's banner left out). ref: SV Oct 2024 (5.55332,-0.32231 h342) and
  // (5.55329,-0.32258 h29)
  bld('w1431833849', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#4c5057', trim: '#c4a052', win: 'dark', winW: 1.6, winH: 1.5, module: 3.6, frame: '#2e3035',
    front: { facing: 175 }, shops: true, shopsClosed: 0.5, shutters: ['#5b5e63', '#6d7075'],
    balcony: { floors: [1, 2], rail: 'lattice', colour: '#d6c7a6', depth: 1.5, slab: '#55595f' }, roof: 'hip', roofColour: '#6f7377', pitch: 0.3, eaves: 1.8,
    extra: { ground: { arcade: [{ sides: { facing: 175 }, floors: 3, module: 6.5, depth: 1.6, colW: 0.35, colour: '#c4a052' }] } } }),
  // A one-storey garage in white render in front of the white house: a grey roller shutter, a low red hipped sheet roof.
  // ref: SV Oct 2024 (5.55314,-0.32218 h164) and (5.55316,-0.32190 h231)
  bld('w1476219463', '', { floors: 1, groundH: 3.4, wall: '#eceae4', front: { facing: 357 }, shops: true, shopModule: 4.0, shopsClosed: 1, shopsGlazed: 0,
    shutters: ['#a3a6a8'], roof: 'hip', roofColour: '#b4503f', pitch: 0.18, eaves: 0.4 }),
  // An unfinished building going up behind sheet hoarding: four storeys of concrete frame filled with bare sandcrete
  // block, empty window openings, columns of a fifth storey begun at the west end (not drawn). The near view (May 2016)
  // shows an empty lot. ref: SV Oct 2024 (5.55332,-0.32231 h28)
  blockFrame('w1476219589', 4, { module: 4.0, win: [1.4, 1.5], recess: 0.2, parapet: 0.9 }),
  // A white two-storey house or hall behind a white compound wall: a portico of round columns carrying a balcony at the
  // east end of the front under a gable with a rosette and an arched opening, arched windows with fanlights in white
  // surrounds along the walls, a red hipped sheet roof. ref: SV Oct 2024 (5.55315,-0.32211 h166) and
  // (5.55317,-0.32182 h211)
  bld('w1476219464', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#efede6', trim: '#e4dfd2', win: 'dark', winW: 1.0, winH: 1.9, sill: 0.7, module: 2.6, frame: '#e9e7e0',
    surrounds: true, front: { facing: 356 }, roof: 'hip', roofColour: '#a34c3d', pitch: 0.35, eaves: 0.6,
    extra: {
      ground: { arcade: [{ sides: { facing: 356 }, at: 0.3, w: 8.0, floors: 1, module: 2.7, depth: 2.2, colW: 0.45, colour: '#f2f0ea' }] },
      parts: [{ anchor: { side: { facing: 356 }, at: 0.3, w: 9.0, d: 3.0, out: 0.4 }, floors: [0, 1],
        skin: [{ skin: { kind: 'punched', wall: '#efede6', finish: 'render', module: 3.0, win: [1.4, 2.2], sill: 0.3, reveal: 0.2, frame: '#7a3a30', glass: glass('dark'),
          surround: { w: 0.15, d: 0.05, colour: '#e4dfd2' } } }],
        roof: { gables: { n: 1, pitch: 0.6, colour: '#a34c3d', overhang: 0.6 } } }],
    } }),
  // A small roadside kiosk of boards painted pale yellow with a green fascia, under a little sheet roof (the phone number
  // on it left out). ref: SV Oct 2024 (5.55316,-0.32190 h170) and (5.55318,-0.32160 h225)
  kernel('ob@-11286.2,-6308.0', '', 1, '#d9cf8a', '#6f6152', { roof: 'skillion', groundH: 2.6, pitch: 0.08, eaves: 0.3 }),
  // An unfinished four-storey block: bare sandcrete walls between concrete slab edges, empty window openings, boarded
  // openings on the ground floor, the block walls carried up into a tall upstand round the roof.
  // ref: SV Oct 2024 (5.55316,-0.32190 h170) and (5.55318,-0.32160 h225)
  blockFrame('w1476219461', 4, { module: 3.8, win: [1.5, 1.5], recess: 0.1, parapet: 1.6, block: '#aaa395', frame: '#b5afa1' }),
];
