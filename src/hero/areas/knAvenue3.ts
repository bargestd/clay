// Kwame Nkrumah Avenue from Adabraka (the Liberia Road junctions) south past Tudu and Cocoa House to the market
// blocks by the railway station, batch 3 (the route streets). Street View look-only, Sept and Oct 2024 (one view Feb
// 2016). Written from the batch file. Brands, logos, billboards and murals are left out.
//
// Left out (the procedural shell stays), not seen in their own pictures or their neighbours': p776723300 (the back
// part of the GLICO block, behind the glass wing), p773071230 and w626380502 (behind the electronics shop and behind
// Reinsurance House), w1011440005 (behind the new grey block), w910107915 (behind the Medical and Dental Council),
// ob@967.6,-6459.3 (in the notch at the back of Cocoa House), w772931426 (the Ghana Export Promotion Authority, behind
// the GCB block) and r14435106 (the railway station, behind the market blocks; only a turret top shows).
import { bld, ribbons, kernel, skip, glass } from '../kit';
import type { Finish, HeroSpec, Hex, Side, Skin } from '../types';

/** A market block of the Tudu and Kantamanto kind: shop units behind roller shutters on every floor, open galleries
 *  with tube railings along the street sides, a few small windows on the back walls. */
function gallery(id: string, o: { floors: number; wall: Hex; finish?: Finish; rail: Hex; shutters: Hex[]; front: Side; overhang?: number; top?: Hex; extra?: Partial<HeroSpec> }): HeroSpec {
  const gH = 3.6, fH = 3.3, fin = o.finish ?? 'render';
  const shops: Skin = { kind: 'shops', module: 3.2, pier: o.wall, finish: fin, shutters: o.shutters, closed: 0.55, glazed: 0.05, openH: 2.6 };
  const back: Skin = { kind: 'punched', wall: o.wall, finish: fin, module: 4.8, win: [0.9, 1.1], sill: 1.0, reveal: 0.15, frame: '#3e4246', glass: glass('dark') };
  const spec: HeroSpec = {
    id, floors: o.floors, groundH: gH, floorH: fH,
    skin: [{ sides: o.front, skin: shops }, { skin: back }],
    balconies: [{ sides: o.front, floors: [1, o.floors - 1], every: 1, w: 1, depth: 1.8, slab: o.wall, rail: 'bars', railColour: o.rail }],
    // a sheet awning hung along the top gallery
    ...(o.top ? { ground: { canopies: [{ sides: o.front, depth: 2.2, h: gH + (o.floors - 1) * fH - 0.1, colour: o.top, slope: 0.8, finish: 'sheet' as const }] } } : {}),
    roof: o.overhang ? { parapet: 0, canopy: { overhang: o.overhang, t: 0.3, h: 0, colour: o.wall } } : { parapet: 1.0, coping: o.wall },
  };
  return o.extra ? { ...spec, ...o.extra } : spec;
}

const ORANGE: Hex = '#e27b52';
const STEEL: Hex = '#c4c7c8';
const NAYAK: Hex = '#c9b89c';

export const specs: HeroSpec[] = [
  // The tall block of the NCR building behind the corner of P.A. Smith Lane (the roof sign is the company's, left
  // out; the lower wing with the shops in front is p776795991, not in this batch): beige 1970s concrete, a deep
  // projecting band at every floor over recessed dark windows, a stair head on the roof. About 20 m to the top.
  // ref: SV Sept 2024 (5.55705,-0.21215 h46); the near view is behind a tree.
  ribbons('p776795992', '', { floors: 5, band: '#cdbd9f', finish: 'concrete', glass: 'dark', glassH: 1.5, groundH: 4.5, floorH: 3.6, bandD: 0.9,
    extra: { roof: { parapet: 1.2, coping: '#cdbd9f', plant: [{ w: 5, d: 4, h: 3.2, colour: '#cdbd9f' }] } } }),
  // Both views are centred on a big tree behind the car park of the GLICO block; the 10 m "building" is its crown.
  skip('ob@826.9,-5878.2', 'a tree in the car park behind the gate, not a building'),
  // The long block behind the fuel station: white walls with glazed shopfronts and doors on the ground floor, the upper
  // floor a band of green glass in white frames, under a long low hipped roof of dark sheet with green fascias.
  // ref: SV Sept 2024 (5.55705,-0.21215 h115) and (5.55667,-0.21205 h37).
  bld('w776795988', 'Ghana Co-Operative Marketing Association - Head Office', { floors: 2, groundH: 4.2, floorH: 3.4, wall: '#ecebe6', trim: '#e2e2dc',
    win: 'green', winW: 1.3, winH: 1.8, sill: 0.6, module: 1.5, frame: '#e6e8e4', front: { facing: 252 }, shops: true, shopModule: 4.5, shutters: ['#d8d6cc', '#b9bbb8'],
    roof: 'hip', roofColour: '#6a625b', pitch: 0.2, eaves: 0.8 }),
  // The fuel station's canopy in front of it: a flat white roof with a deep fascia on columns over the pumps (the
  // brand's colours left out). ref: SV Sept 2024 (5.55687,-0.21210 h90).
  { id: 'ob@889.1,-5880.7', floors: 1, groundH: 5.2, skin: [{ skin: { kind: 'open', module: 7.7, colW: 0.5, colour: '#d9dad6', fascia: 1.0, fasciaColour: '#e4e5e1' } }],
    roof: { parapet: 0 } },
  // The GLICO block (the insurer's flags and the "G" on the fence; no name on the building), its tower: two storeys
  // above the glass wing, white panel cladding with small blue windows and a blue glass corner, a railed roof with a
  // satellite dish and masts. ref: SV Sept 2024 (5.55676,-0.21207 h257) and (5.55637,-0.21205 h305).
  bld('p776723301', '', { floors: 5, groundH: 4.4, floorH: 3.6, wall: '#e7e9e9', finish: 'acp', trim: '#d7dada', win: 'blue', winW: 1.4, winH: 1.3, module: 2.6,
    extra: { roof: { parapet: 1.1, coping: '#d7dada', antennas: { n: 3, h: 5 } } } }),
  skip('p776723299', 'a sliver part overlapping the glass wing, the tower and the back part (duplicate)'),
  // The glass wing along the avenue and Liberia Road: three storeys of large blue-green glass panes in a grid of white
  // panel cladding, a chamfered corner with an arched glass gable over the entrance, a low hipped roof of grey-green
  // sheet with deep eaves and white fascias. ref: SV Sept 2024 (5.55657,-0.21204 h281) and (5.55676,-0.21207 h213).
  {
    id: 'p776723298', floors: 3, groundH: 4.4, floorH: 3.8,
    skin: [{ skin: { kind: 'curtain', module: 1.7, mullion: '#e4e6e6', mullionW: 0.14, glass: glass('green', { tint: '#3f7f8a', refl: 0.55 }), spandrel: { h: 1.1, colour: '#e7e9e9' } } }],
    roof: { parapet: 0 },
    procedural: { roof: 'hip', roofMat: 'sheet', roofColour: '#7b877f', wall: '#e7e9e9', pitch: 0.22, overhang: 1.1, roofOnly: true },
  },
  // Nayak Plaza (its name is on the building): four storeys of beige concrete, a deep projecting band at every floor
  // over recessed dark windows behind curtains, the ground floor set back behind round arches; the top storey (the
  // next spec) set back in the middle. ref: SV Sept 2024 (5.55647,-0.21203 h86) and (5.55657,-0.21204 h96).
  ribbons('p772867065', 'Nayak Plaza', { floors: 4, band: NAYAK, finish: 'concrete', glass: 'dark', glassH: 1.7, groundH: 4.6, floorH: 3.4, bandD: 0.7,
    extra: { ground: { arcade: [{ sides: { facing: 254 }, floors: 1, module: 4.4, depth: 1.2, colW: 0.6, colour: NAYAK, arch: true }] } } }),
  // Its fifth storey: a plain concrete band (the lettering left out) on the middle of the block, 3 m back from the front.
  { id: 'p772867064', floors: 5, groundH: 4.6, floorH: 3.4, skin: [{ skin: { kind: 'solid', wall: NAYAK, finish: 'concrete' } }], roof: { parapet: 0.8, coping: NAYAK } },
  // The two-storey office block on the south corner of the junction (to let): cream render, big windows behind grey
  // steel grilles on both floors, grilled shopfronts between two orange-brown pilasters on the avenue, a hipped roof of
  // dark blue sheet. ref: SV Sept 2024 (5.55602,-0.21188 h47).
  bld('w626380499', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e8dcbf', trim: '#e0d3b4', win: 'clear', winW: 2.6, winH: 1.9, sill: 0.7, module: 3.2,
    bars: '#8d9093', shops: { facing: 256 }, shopModule: 3.2, shutters: ['#8f9295', '#a3a6a8'], roof: 'hip', roofColour: '#2f3d5e', pitch: 0.25, eaves: 0.6 }),
  // Absa's Avenue Central branch (as its sign reads): three storeys of weathered grey concrete, the two upper floors
  // behind continuous projecting slabs with low upstands and thin sunshade brackets, strip windows (barred at the south
  // end), a glazed banking hall at the north end, a stair head on the roof. ref: SV Sept 2024 (5.55558,-0.21171 h36)
  // and (5.55567,-0.21174 h38).
  ribbons('p772867061', 'Absa Bank, Avenue Central branch', { floors: 3, band: '#bdbcb4', finish: 'concrete', glass: 'clear', glassH: 1.5, groundH: 4.2, floorH: 3.4,
    bandD: 0.9, extra: { roof: { parapet: 1.0, coping: '#bdbcb4', plant: [{ w: 5, d: 4, h: 2.8, colour: '#bdbcb4' }] } } }),
  // Reinsurance House (its name is on the building; an Ecobank branch on the ground floor): six storeys of beige 1970s
  // concrete, deep cantilevered floor bands over recessed bronze windows, tall square columns carrying the front, a
  // double-height glazed entrance hall, a ribbed band round the top. ref: SV Sept 2024 (5.55529,-0.21163 h47) and
  // (5.55558,-0.21171 h114).
  ribbons('w772867059', 'Reinsurance House', { floors: 6, band: '#cfc3aa', finish: 'concrete', glass: 'bronze', glassH: 1.5, groundH: 6.0, floorH: 3.4, bandD: 1.0,
    extra: {
      // the glazed ground floor set back under the floors above, the columns on the old line of the front
      tiers: [{ floors: [0, 0], inset: 2.5 }, { floors: [1, 5] }],
      ground: { arcade: [{ sides: 'all', floors: 1, module: 6.0, depth: 2.2, colW: 0.8, colour: '#cfc3aa' }],
        skin: [{ skin: { kind: 'curtain', module: 1.6, mullion: '#6e5e48', glass: glass('bronze', { lit: 'always' }) } }] },
      roof: { parapet: 0.6, coping: '#cfc3aa', crown: { h: 2.6, skin: { kind: 'solid', wall: '#cfc3aa', finish: 'ribbed' } } },
    } }),
  // A school block behind the sports pitch (no name seen): three storeys of cream render, small windows with red-brown
  // frames, open galleries with red-brown railings along the north side, a hipped red-brown sheet roof over eaves.
  // ref: SV Oct 2024 (5.55528,-0.21175 h263) and (5.55586,-0.21191 h203).
  bld('w626380504', '', { floors: 3, groundH: 3.6, floorH: 3.4, wall: '#ebe1c8', trim: '#8e3e30', win: 'louvre', frame: '#8e3e30', winW: 1.2, winH: 1.2, module: 3.2,
    front: { facing: 344 }, balcony: { sides: { facing: 344 }, floors: [1, 2], depth: 1.8, rail: 'bars', colour: '#8e3e30', slab: '#e2d8be' },
    roof: 'hip', roofColour: '#7c3b32', pitch: 0.25, eaves: 0.8 }),
  // The rounded corner block at Southern Liberia Road (a pharmacy on the ground floor): three storeys, cream tiled bands
  // round the curve between ribbons of light blue glass, the ground floor in white tiles over a grey dado with roller
  // shutters. ref: SV Feb 2016 (5.55520,-0.21159 h71) and Sept 2024 from the north (5.55548,-0.21168 h124).
  {
    id: 'w772867058', floors: 3, groundH: 4.0, floorH: 3.4,
    skin: [
      { floors: [0, 0], skin: { kind: 'shops', module: 3.2, pier: '#ecebe6', finish: 'tile', shutters: ['#9fa1a2', '#8b8d8f'], openH: 2.8 } },
      { skin: { kind: 'ribbon', band: '#e3d8c2', finish: 'tile', glassH: 1.7, sill: 0.8, module: 1.6, mullion: '#5d6a74', glass: glass('blue', { tint: '#5d86ad' }), bandD: 0.2 } },
    ],
    roof: { parapet: 0.6, coping: '#e3d8c2' },
  },
  // The mustard-yellow block at the west end of this footprint (a savings and loans shop on the ground floor): three
  // storeys, big white-framed windows, a slab band round the first floor, roller grilles on the ground floor, a roof
  // terrace behind railings with a small shed. The rest of its length, back from the avenue, is not seen.
  // ref: SV Sept 2024 (5.55490,-0.21153 h64) and (5.55463,-0.21145 h28).
  bld('w772867056', '', { floors: 3, groundH: 4.2, floorH: 3.4, wall: '#d8ae58', trim: '#cda04a', win: 'clear', frame: '#e8e8e4', winW: 3.0, winH: 1.6, module: 4.1,
    ledges: true, front: { facing: 255 }, shops: true, shopModule: 3.6, shutters: ['#8e9092', '#a2a4a5'], parapet: 1.1, plant: 1 }),
  // The north-west corner of the new six-storey grey block (two floors of black-framed glazing under four floors of
  // grey panels with tall narrow windows); its own outline, w772867057 (not in this batch), is the older building's and
  // stops short of the avenue. ref: SV Sept 2024 (5.55473,-0.21148 h64) and (5.55499,-0.21156 h135).
  {
    id: 'w1011440004', floors: 6, groundH: 4.2, floorH: 3.4,
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 1.6, mullion: '#2a2c2e', mullionW: 0.1, glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#a7a8a3', finish: 'concrete', module: 1.2, win: [0.45, 1.9], sill: 0.7, reveal: 0.15, frame: '#2a2c2e', glass: glass('dark') } },
    ],
    roof: { parapet: 1.0, coping: '#7e7f7b' },
  },
  // One footprint for 74 m of frontage: from the north a two-storey grey block with roller shutters and a few small
  // windows, then lower shops in green, white and grey cladding further south. Drawn as one two-storey grey row with
  // shops along the avenue. ref: SV Oct 2024 (5.55444,-0.21150 h202) and Sept 2024 (5.55388,-0.21131 h299).
  bld('w236177442', '', { floors: 2, groundH: 4.4, floorH: 3.4, wall: '#b8b6ae', finish: 'concrete', win: 'dark', winW: 0.9, winH: 0.9, module: 6.0,
    front: { facing: 75 }, shops: true, shopModule: 4.0, shutters: ['#9c9ea0', '#8a8c8e'], parapet: 1.0 }),
  // Freemason Hall: a single tall storey behind a wall, cream render, a white temple front of round columns under an
  // entablature and a low pediment, blue window and door frames, hipped roofs of blue-grey sheet over the hall and its
  // wings (the pediment is not drawn). ref: SV Sept 2024 (5.55377,-0.21117 h51) and (5.55405,-0.21127 h103).
  bld('w482522349', 'Freemason Hall', { floors: 1, groundH: 5.6, wall: '#e9ddb4', trim: '#f1ede2', win: 'clear', frame: '#2f5c95', winW: 1.3, winH: 2.4, sill: 0.9,
    module: 3.2, front: { facing: 253 }, ledges: true, roof: 'hip', roofColour: '#5d6c7c', pitch: 0.25, eaves: 0.5,
    extra: { ground: { arcade: [{ sides: { facing: 253 }, at: 0.5, w: 15, floors: 1, module: 2.2, depth: 2.4, colW: 0.6, colour: '#f1ede2' }] } } }),
  // A long two-storey block whose east end faces the avenue: cream render, blue-glazed windows in brick-red surrounds,
  // a brick-red porch; a showroom with sloping blue glass at the north end. ref: SV Sept 2024 (5.55350,-0.21122 h264).
  bld('w155291671', '', { floors: 2, groundH: 4.0, floorH: 3.6, wall: '#eadcb8', trim: '#a9533c', win: 'blue', winW: 1.6, winH: 1.5, module: 3.6, surrounds: true,
    front: { facing: 73 }, parapet: 0.9 }),
  // Prudential Bank (its name on the building): three storeys of beige tile with a ribbon of light blue glass on each
  // upper floor, the ground floor set back behind square tiled columns over a row of shops with arched maroon frames;
  // the north end a wall of blue glass. ref: SV Sept 2024 (5.55332,-0.21118 h214) and (5.55278,-0.21105 h292).
  ((s: HeroSpec): HeroSpec => ({ ...s, skin: [{ sides: { facing: 349 }, floors: [1, 2], skin: { kind: 'curtain', module: 1.6, mullion: '#9aa6ad', glass: glass('blue', { tint: '#4f7fae' }) } }, ...s.skin] }))(
    ribbons('w236177433', 'Prudential Bank', { floors: 3, band: '#e2d8c5', finish: 'tile', glass: 'blue', glassH: 2.0, groundH: 4.5, floorH: 3.8, bandD: 0.15,
      extra: { tiers: [{ floors: [0, 0], inset: 2.4 }, { floors: [1, 2] }],
        ground: { arcade: [{ sides: { facing: 78 }, floors: 1, module: 6.5, depth: 2.1, colW: 0.9, colour: '#e2d8c5' }],
        skin: [{ skin: { kind: 'shops', module: 3.2, pier: '#7c3a38', finish: 'tile', shutters: ['#8e9092'], glazed: 0.5, closed: 0.2 } }] } } })),
  // The Medical and Dental Council (its name on the board in front): two storeys, cream render in a raised diamond
  // pattern, small brown-framed windows, a pair of maroon pilasters at the entrance bay, a low hipped roof of
  // brown sheet. ref: SV Sept 2024 (5.55245,-0.21098 h261) and (5.55256,-0.21100 h231).
  bld('w773055344', 'Medical and Dental Council', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ece3c9', trim: '#9b4a3a', win: 'clear', frame: '#5b4332', winW: 1.0,
    winH: 1.4, module: 3.0, front: { facing: 79 }, roof: 'hip', roofColour: '#7d5545', pitch: 0.2, eaves: 0.6,
    extra: { blades: [0.45, 0.52].map((at) => ({ side: { facing: 79 }, at, floors: [0, 1] as [number, number], w: 0.5, d: 0.3, colour: '#9b4a3a' as Hex })) } }),
  // A long single storey of the Pharmacy Council's compound on the avenue: cream render, a row of small barred windows
  // high in the wall, a low roof of grey sheet. ref: SV Sept 2024 (5.55215,-0.21092 h228) and (5.55185,-0.21088 h296).
  kernel('w773055346', '', 1, '#ece0bd', '#7e7f7a', { roof: 'gable', pitch: 0.15, groundH: 4.2, eaves: 0.5 }),
  // The long block east of the GCB building, seen only from 90 m up the avenue: three storeys, white floor bands and
  // piers framing windows and brick-red panels, a stair head on the roof. ref: SV Oct 2024 (5.55247,-0.21085 h121).
  bld('w773055334', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#a9533f', finish: 'brick', trim: '#e6e4dc', ledges: true, pilasters: true, win: 'clear',
    winW: 1.5, winH: 1.5, module: 3.0, front: { facing: 352 }, plant: 1 }),
  // GCB's Republic House branch (as its sign reads): a nine-storey slab, light blue sunshade bands along every floor
  // over recessed windows with grilles between grey piers, blank end walls (a billboard on each, left out), a
  // recessed ground floor behind a white fence, a round white stair drum at the south-east corner (an external stair
  // with cantilevered landings at the north end is not drawn). ref: SV Oct 2024 (5.55177,-0.21073 h36), (5.55168,
  // -0.21071 h64) and (5.55247,-0.21085 h121).
  ribbons('w746945424', 'GCB Bank, Republic House branch', { floors: 9, band: '#7aa3cb', finish: 'render', glass: 'dark', glassH: 1.7, groundH: 4.2, floorH: 3.2,
    bandD: 0.8, ends: '#d4d3cc', extra: {
      parts: [{ anchor: { side: { facing: 175 }, at: 0.8, w: 4.6, d: 2.3, out: 2.3 }, round: 2.2, floors: [0, 8],
        skin: [{ skin: { kind: 'solid', wall: '#ebebe6', finish: 'render' } }], roof: { parapet: 0.5, coping: '#ebebe6' } }],
    } }),
  skip('ob@1049.7,-6442.7', 'the round stair drum at the south-east corner of the GCB block, drawn with it'),
  // The Ghana Co-operative Bank tower (the name is lettered along its parapet): seven storeys, a grid of square clear
  // windows in light aluminium frames between grey-beige spandrel panels, a white ground floor with small windows,
  // masts on the roof. ref: SV Sept 2024 (5.55102,-0.21076 h269) and (5.55072,-0.21071 h301).
  {
    id: 'p774921160', name: 'Ghana Co-operative Bank', floors: 7, groundH: 4.0, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#e6e5df', finish: 'render', module: 3.0, win: [1.2, 1.0], sill: 1.4, reveal: 0.15, frame: '#5d6266', glass: glass('dark') } },
      { skin: { kind: 'curtain', module: 1.4, mullion: '#cfccc2', mullionW: 0.12, glass: glass('clear'), spandrel: { h: 1.6, colour: '#c8c3b4' } } },
    ],
    roof: { parapet: 1.2, coping: '#d9d5ca', antennas: { n: 2, h: 5 } },
  },
  skip('p774921158', 'a part lying wholly inside the west block of the same building (duplicate)'),
  // The gate of the Accra Regional Police Headquarters (the name is lettered over it; the crest left out): a flat white
  // canopy on tiled square columns over the entrance, beside a cream gatehouse in the wall. ref: SV Sept 2024
  // (5.55093,-0.21061 h106) and (5.55084,-0.21060 h99).
  { id: 'ob@1052.7,-6540.4', name: 'Accra Regional Police Headquarters', floors: 1, groundH: 5.0,
    skin: [{ skin: { kind: 'open', module: 2.9, colW: 0.6, colour: '#ecebe7', fascia: 1.2, fasciaColour: '#efefeb' } }], roof: { parapet: 0 } },
  // The stair tower of the block below (the bank's own billboard covers the end wall beside it): plain white render,
  // one storey above the roof. ref: SV Sept 2024 (5.55072,-0.21071 h274) and (5.55102,-0.21076 h214).
  { id: 'p774921157', floors: 6, groundH: 3.6, floorH: 3.4, skin: [{ skin: { kind: 'solid', wall: '#e2e1db', finish: 'render' } }], roof: { parapet: 0.5, coping: '#e2e1db' } },
  // The east wing of the National Investment Bank's block (its billboard says so; no name on the building): five
  // storeys of light grey concrete with a dense grid of deep blue windows in grey frames on the long sides, the end
  // wall to the avenue blank behind a billboard. ref: SV Sept 2024 (5.55061,-0.21068 h279) and (5.55095,-0.21075 h215).
  bld('p774921156', '', { floors: 5, groundH: 3.6, floorH: 3.4, wall: '#d9dad5', finish: 'concrete', win: 'blue', frame: '#8c9093', winW: 1.15, winH: 2.0, sill: 0.8,
    module: 1.4, blank: { facing: 82 } }),
  // Its west block: six storeys of white render, blue windows in grey frames, a low hipped roof of grey sheet.
  // ref: SV Sept 2024 (5.55061,-0.21068 h263) and (5.55095,-0.21075 h226).
  bld('p774921155', '', { floors: 6, groundH: 3.6, floorH: 3.4, wall: '#dedfda', win: 'blue', frame: '#8c9093', winW: 1.5, winH: 1.5, module: 2.6,
    roof: 'hip', roofColour: '#55595b', pitch: 0.2, eaves: 0.6 }),
  // Inside the police compound: single-storey cream buildings under red-brown sheet roofs. ref: SV Sept 2024
  // (5.55084,-0.21060 h99).
  kernel('w772867901', '', 1, '#e6d49c', '#8c5a49', { roof: 'gable', pitch: 0.25, groundH: 3.8, eaves: 0.6 }),
  // The market blocks south of the junction: three storeys painted orange, shop units behind grey roller shutters on
  // every floor, galleries with orange tube railings, the roof slab overhanging the top gallery.
  // ref: SV Sept 2024 (5.54991,-0.21058 h256), (5.54973,-0.21056 h292) and (5.54935,-0.21051 h313).
  gallery('ob@999.0,-6650.3', { floors: 3, wall: ORANGE, rail: '#e98a62', shutters: ['#a7a9a8', '#8f9291'], front: { facing: 60, spread: 50 }, overhang: 1.8 }),
  gallery('ob@1011.3,-6656.0', { floors: 3, wall: ORANGE, rail: '#e98a62', shutters: ['#a7a9a8', '#8f9291'], front: { facing: 70, spread: 50 }, overhang: 1.8 }),
  // The long one along the avenue: orange like its neighbours, its south end still bare grey concrete.
  gallery('ob@1022.3,-6677.6', { floors: 3, wall: ORANGE, rail: '#e98a62', shutters: ['#a7a9a8', '#8f9291'], front: { facing: 60, spread: 25 }, overhang: 1.8 }),
  // Bare grey concrete, three storeys of shutters behind galleries with steel railings, a fourth floor started (columns,
  // props and some blockwork). ref: SV Sept 2024 (5.54927,-0.21049 h242) and (5.54898,-0.21046 h313).
  gallery('ob@1036.7,-6730.1', { floors: 3, wall: '#a8a59d', finish: 'concrete', rail: STEEL, shutters: ['#a3a5a6', '#8c8f90'], front: { facing: 84 },
    extra: { roof: { parapet: 0 }, parts: [{ inset: 0.4, floors: [3, 3], roof: { parapet: 0 }, skin: [{ skin: { kind: 'frame', frame: '#a8a59d', finish: 'concrete',
      module: 4.0, colW: 0.35, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 3.0, infill: { kind: 'solid', wall: '#8d8a83', finish: 'concrete' } } }] }] } }),
  // Grey concrete and blockwork, three storeys of shutters behind galleries with steel railings, a red sheet awning
  // along the top gallery, bare blockwork above. ref: SV Sept 2024 (5.54907,-0.21047 h240) and (5.54880,-0.21043 h308).
  gallery('ob@1037.5,-6748.7', { floors: 3, wall: '#b9b5aa', finish: 'concrete', rail: STEEL, shutters: ['#a3a5a6', '#8c8f90'], front: { facing: 84 }, top: '#d8473a' }),
];
