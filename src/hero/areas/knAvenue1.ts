// Kwame Nkrumah Avenue, the northern stretch from Kwame Nkrumah Circle south through Adabraka, batch 1 (the route
// streets). Street View look-only, Aug to Oct 2024. Written from the batch file. Brands, signs, billboards and murals
// are left out; panos are given as lat,lon and the heading looked.
import { bld, shophouse, office, kernel, shed, skip, glass } from '../kit';
import type { HeroSpec } from '../types';

export const specs: HeroSpec[] = [
  // Circle, north of the overpass: past the market stalls and umbrellas, a row of low market sheds under rusty-brown
  // sheet roofs (seen only from a distance). ref: SV Aug 2024 (5.56986,-0.21543 h7)
  shed('ob@514.4,-4385.2', '', 3.2, '#c4b399', '#8a5b45', { roof: 'gable', wallMat: 'block', pitch: 0.2 }),
  // ref: SV Aug 2024 (5.56985,-0.21528 h13 and 5.56982,-0.21554 h48): the footprint is the double billboard on its blue
  // steel column (both views cross on it).
  skip('ob@529.6,-4401.7', 'a double billboard on a blue steel column at Circle, not a building'),
  // Circle market, south of the overpass: stalls under umbrellas round an open passage to the lorry park, under a
  // big tree; nothing built stands on these two footprints. ref: SV Oct 2024 (5.56905,-0.21578 h212, 5.56888,-0.21555 h264)
  skip('ob@452.6,-4549.9', 'market stalls under umbrellas at Circle, no building'),
  skip('w502468248', 'market stalls and the passage to the lorry park at Circle, no building stands here now'),
  // The Absa branch by the Circle overpass: a plain white two-storey box, its street side blank but for a glazed
  // entrance under a flat white canopy (the rooftop logo box left out). ref: SV Oct 2024 (5.56852,-0.21525 h82)
  bld('w357470769', 'Absa Bank', { floors: 2, groundH: 4.0, floorH: 3.0, wall: '#ecebe6', trim: '#e2e0da', front: { facing: 256 },
    blank: { facing: 256, spread: 40 }, canopy: { depth: 2.5, colour: '#efeeea' }, win: 'dark', parapet: 1.0 }),
  // ref: SV Oct 2024 (5.56806,-0.21518 h267): no fuel canopy here now, only the wall of the GCB Towers car park with
  // stalls in front of it.
  skip('w356779241', 'no fuel canopy stands here now: the GCB Towers car park behind a wall, market stalls in front'),
  // IPMC Technology Center (its name on the street face): seven storeys, the street face dark grey concrete with rows of
  // three-light blue windows, a pink band up the north corner, a big white round column standing in front of the face;
  // the north face cream render with a stack of service balconies full of air-conditioners; a gold fascia crown
  // wrapping the top (the CalBank and IPMC signs on it left out). ref: SV Sept and Oct 2024 (5.56783,-0.21500 h96,
  // 5.56806,-0.21511 h123)
  {
    id: 'w880405288', name: 'IPMC Technology Center', floors: 7, groundH: 4.5, floorH: 3.3,
    skin: [
      { sides: { facing: 255 }, skin: { kind: 'punched', wall: '#625b56', finish: 'concrete', module: 3.4, win: [2.6, 1.5], sill: 0.9, reveal: 0.12, frame: '#7aa6d6', glass: glass('blue'), lights: 3 } },
      { skin: { kind: 'punched', wall: '#e6dfcf', finish: 'render', module: 4.0, win: [1.2, 1.4], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: glass('dark') } },
    ],
    balconies: [{ sides: { facing: 345 }, floors: [1, 6], every: 6, w: 1, depth: 1.0, slab: '#e6dfcf', rail: 'bars', railColour: '#cfcac0' }],
    blades: [
      { side: { facing: 255 }, at: 0.04, floors: [0, 6], w: 1.2, d: 0.2, colour: '#cf8086' },
      { side: { facing: 255 }, at: 0.5, floors: [1, 6], w: 1.6, d: 1.2, colour: '#e9e7e2' },
    ],
    roof: { parapet: 0.6, coping: '#d6a33f', crown: { h: 2.4, inset: -0.3, skin: { kind: 'solid', wall: '#d6a33f', finish: 'acp' } } },
  },
  // The old fuel station canopy in front of IPMC: a deep flat white canopy on slim columns, cars parked under it.
  // ref: SV Oct 2024 (5.56776,-0.21508 h116)
  { id: 'w880405287', floors: 1, groundH: 5.2, skin: [{ skin: { kind: 'open', module: 6, colW: 0.5, colour: '#dedcd6', fascia: 0.8, fasciaColour: '#e7e5df' } }],
    roof: { parapet: 0, deck: '#d8d5cf' } },
  // A three-storey glass office: two blocks of blue-tinted reflective glass in royal-blue frames, linked by a recessed
  // glass bay, over a glazed ground floor with blue columns ("office space" banners left out). ref: SV Oct 2024
  // (5.56758,-0.21502 h253)
  office('w356779339', '', { floors: 3, glass: glass('blue', { tint: '#3d76a8', refl: 0.6 }), mullion: '#2a45b8', module: 1.6, groundH: 3.8, floorH: 3.1,
    spandrel: '#2a45b8', extra: { roof: { parapet: 0.6, coping: '#2a45b8' } } }),
  // First African House: a 1960s office slab of six storeys in ochre render, its long faces in narrow bays between
  // concrete fins with grey sunshade louvres under each row of windows; the end on the avenue a near-blank wall in a
  // tan and grey-blue panel pattern (drawn plain) with strips of screen block; a flat white entrance canopy; an open
  // concrete pergola frame round the roof terrace. ref: SV Oct 2024 (5.56749,-0.21499 h88, 5.56776,-0.21508 h116)
  {
    id: 'w356946981', name: 'First African House', floors: 6, groundH: 4.2, floorH: 3.3,
    skin: [
      { sides: { facing: 257, spread: 30 }, skin: { kind: 'solid', wall: '#c99f80', finish: 'render' } },
      { skin: { kind: 'punched', wall: '#dab66d', finish: 'render', module: 1.9, win: [1.2, 1.1], sill: 1.3, reveal: 0.2, frame: '#4a4a46', glass: glass('dark'),
        ledge: { d: 0.25, h: 0.35, colour: '#b9b2a4' }, pilaster: { w: 0.3, d: 0.45, colour: '#d6d0c2' } } },
    ],
    ground: { canopies: [{ sides: { facing: 257, spread: 30 }, depth: 3.5, h: 3.6, t: 0.35, colour: '#ebe6da' }] },
    roof: { parapet: 1.0, coping: '#dcd6c8', crown: { h: 2.6, inset: 0.5, skin: { kind: 'open', module: 4.0, colW: 0.3, colour: '#e3dccb', fascia: 0.45, fasciaColour: '#e3dccb' } } },
  },
  // Two storeys of white render under a dark hipped sheet roof; a row of small shops along the avenue under a
  // corrugated green sheet awning (the forex bureau and shop signs left out). ref: SV Oct 2024 (5.56721,-0.21493 h269)
  bld('w356776866', '', { floors: 2, wall: '#eceae4', front: { facing: 76 }, shops: true, shutters: ['#5f5040', '#3e4a58'], awnings: ['#8f9867', '#a3a06c'],
    win: 'dark', winW: 1.4, winH: 1.3, module: 3.4, roof: 'hip', roofColour: '#6e6862', eaves: 0.6 }),
  // Seen only at the edge of the view up the side street (its near view is blocked by a lorry): three storeys of cream
  // render under a maroon hipped sheet roof, windows with air-conditioners. ref: SV Oct 2024 (5.56721,-0.21493 h269)
  bld('w356768941', '', { floors: 3, wall: '#e5d8bf', win: 'dark', winW: 1.2, winH: 1.3, module: 3.0, roof: 'hip', roofColour: '#8c4a3b', eaves: 0.6 }),
  // Four storeys: a white concrete frame with deep white sunshade slabs, the bays between in rough grey render bulging
  // out in rounded panels, tall windows; a beige ground floor, part open on pilotis behind railings (the gallery's
  // lettering left out). ref: SV Oct 2024 (5.56683,-0.21484 h282)
  bld('w356770413', '', { floors: 4, groundH: 3.8, wall: '#8f9597', trim: '#ecebe7', front: { facing: 75 }, base: '#cbbfa6', win: 'clear', winW: 1.5, winH: 1.6,
    module: 3.2, surrounds: true, ledges: true, balcony: { floors: [1, 3], every: 2, depth: 1.0, rail: 'solid', colour: '#ecebe7' }, parapet: 0.8 }),
  // Five storeys of tan render with wide dark-framed windows, a stair tower at the back with railed landings, rounded
  // corner balconies with steel rails on the avenue, a glazed pharmacy front on the ground floor (signs left out).
  // ref: SV Oct 2024 (5.56683,-0.21484 h86, 5.56711,-0.21491 h125)
  bld('ob@597.0,-4774.1', '', { floors: 5, groundH: 4.2, floorH: 3.2, wall: '#b8a48e', trim: '#a8947e', front: { facing: 256 }, shops: true, win: 'dark',
    frame: '#4a4a4c', winW: 2.6, winH: 1.6, module: 3.6, balcony: { floors: [2, 3], every: 2, depth: 1.2, rail: 'bars', colour: '#8c9094', round: 1.0 }, plant: 1 }),
  // Four storeys clad in peach-beige tile, rows of dark two-pane windows, a narrow bay of dark glass standing proud at
  // the south end (the stair), a cornice; glazed shopfronts and the entrance on the ground floor (the pharmacy
  // wholesaler's sign left out). ref: SV Oct 2024 (5.56674,-0.21481 h224, 5.56701,-0.21488 h194)
  bld('w356800267', '', { floors: 4, groundH: 4.0, wall: '#dfb999', trim: '#d0aa88', finish: 'tile', front: { facing: 78 }, shops: true, win: 'dark', frame: '#3e4246',
    winW: 1.8, winH: 1.3, module: 3.4, parapet: 1.0, extra: { blades: [{ side: { facing: 78 }, at: 0.2, floors: [0, 3], w: 2.2, d: 0.6, colour: '#3a4248' }] } }),
  // An old two-storey block in dirty white render with pilasters, brown timber windows with louvred panes, a shallow
  // hipped sheet roof; shops on the ground floor (their signs and painted brand names left out). ref: SV Sept 2024
  // (5.56638,-0.21474 h56)
  bld('w356942786', '', { floors: 2, groundH: 3.8, wall: '#ebe9e3', trim: '#dedbd3', front: { facing: 256 }, shops: true, pilasters: true, win: 'louvre',
    frame: '#8f6236', winW: 1.2, winH: 1.5, module: 2.4, roof: 'hip', roofColour: '#6f645a', pitch: 0.15, eaves: 0.5 }),
  // Two storeys of white render under a low grey sheet roof with deep eaves: glazed offices behind grilles on the
  // ground floor under a fascia band, big windows above (the insurer's green signs and posters left out).
  // ref: SV Sept 2024 (5.56607,-0.21466 h41)
  bld('w356942787', '', { floors: 2, groundH: 4.0, wall: '#eeede9', front: { facing: 255 }, shops: true, shutters: ['#3d5f8a'], canopy: { depth: 1.0, colour: '#eeede9' },
    win: 'clear', winW: 2.2, winH: 1.5, module: 3.0, roof: 'hip', roofColour: '#8d8f8e', pitch: 0.12, eaves: 0.8 }),
  // The Methodist basic school: a long single-storey block in yellow render under a brown sheet roof with deep eaves,
  // brown timber louvre windows, behind the school gate. ref: SV Sept 2024 (5.56607,-0.21466 h74, 5.56597,-0.21464 h83)
  kernel('w356942790', 'Methodist Basic School', 1, '#e2c26c', '#7b5a43', { roof: 'hip', groundH: 3.8, eaves: 0.8 }),
  // Two storeys of salmon-pink render with yellow pilasters and string courses under a hipped sheet roof, on the
  // corner of a side street; small shops on the ground floor (their signs left out). ref: SV Sept 2024
  // (5.56579,-0.21461 h291, 5.56550,-0.21449 h319)
  shophouse('w457047635', '', { floors: 2, wall: '#d8877f', trim: '#e6bf4a', front: { facing: 75 }, roofColour: '#6e6862', win: 'dark', winW: 1.0, winH: 1.4,
    module: 3.0, shutters: ['#5a4a3c'] }),
  // The Methodist church: a two-storey nave in salmon render with green-framed windows and a long railed balcony along
  // the south side, under a gabled sheet roof with green fascias; the gable front on the avenue in pale pink with tall
  // arched windows; a brick-clad bell tower with a pointed top and a cross at the south-west corner.
  // ref: SV Sept 2024 (5.56565,-0.21453 h25, 5.56597,-0.21464 h83)
  {
    id: 'w906839825', floors: 2, groundH: 4.4, floorH: 3.6,
    skin: [
      { sides: { facing: 253, spread: 30 }, skin: { kind: 'punched', wall: '#ecdcd2', finish: 'render', module: 3.2, win: [1.4, 2.4], sill: 1.0, reveal: 0.2, frame: '#e9e6e0', glass: glass('dark') } },
      { skin: { kind: 'punched', wall: '#c99380', finish: 'render', module: 2.8, win: [1.6, 1.8], sill: 0.9, reveal: 0.15, frame: '#3f7a52', glass: glass('clear'), lights: 2 } },
    ],
    balconies: [{ sides: { facing: 163 }, floors: [1, 1], every: 1, w: 1, depth: 1.4, slab: '#e3d6cc', rail: 'bars', railColour: '#4a4f52' }],
    parts: [{ anchor: { side: { facing: 253, spread: 30 }, at: 0.9, w: 4.2, d: 4.2, out: 0.6 }, floors: [0, 3],
      skin: [{ skin: { kind: 'solid', wall: '#b88a72', finish: 'brick' } }], roof: { gables: { n: 1, pitch: 0.6, colour: '#b88a72' } } }],
    roof: { gables: { n: 1, pitch: 0.3, colour: '#6f8a78', along: true, overhang: 0.6 } },
  },
  // The fuel station shop under the canopy: one storey, white with a red band at the top, a glazed front.
  // ref: SV Sept 2024 (5.56550,-0.21449 h267)
  bld('w457047636', '', { floors: 1, groundH: 4.2, wall: '#efefed', trim: '#cf3a30', front: { facing: 74 }, win: 'clear', winW: 2.4, winH: 2.4, sill: 0.3,
    module: 3.0, parapet: 0.8 }),
  // A tower of eight storeys clad in a random mosaic of maroon-brown and white panels, with grey-green glass panels set
  // among them as windows, over a white base (the pharmacy's rooftop sign left out). ref: SV Sept 2024
  // (5.56539,-0.21446 h273, 5.56519,-0.21440 h302)
  {
    id: 'w457039045', floors: 8, groundH: 4.5, floorH: 2.9,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#e8e6e1', finish: 'render', module: 3.6, win: [2.4, 2.2], sill: 0.6, reveal: 0.15, frame: '#4a4f54', glass: glass('dark') } },
      { skin: { kind: 'mosaic', module: 1.2, rows: 1, stagger: true, finish: 'acp', colours: ['#7a3a2d', '#e9e7e2', '#7a3a2d', '#dcdad5', '#e9e7e2', '#6b3326', '#c8c8c3'],
        windows: { every: 3, stagger: true, w: 1.1, h: 1.3, sill: 0.9, frame: '#3a3f44', glass: glass('green', { tint: '#6f8c8e', refl: 0.4 }) } } },
    ],
    roof: { parapet: 1.0, coping: '#e9e7e2' },
  },
  // The fuel station canopy: grey and white, a red stripe along its fascia (the brand's paint, the logos left out).
  // ref: SV Sept 2024 (5.56550,-0.21449 h236 and 5.56519,-0.21440 h267)
  { id: 'ob@594.5,-4925.8', floors: 1, groundH: 5.5,
    skin: [{ skin: { kind: 'open', module: 6, colW: 0.5, colour: '#d9d9d6', fascia: 0.9, fasciaColour: '#e9e9e7', stripe: '#d3322b' } }],
    roof: { parapet: 0, deck: '#e2e2df' } },
  // A single-storey shop block in white with red-painted columns and edges: a deep porch on red square columns along
  // the front, glazed and grilled shopfronts behind it, a small raised box on the roof (the lettering left out).
  // ref: SV Sept 2024 (5.56550,-0.21449 h99, 5.56530,-0.21443 h29)
  bld('w356942784', '', { floors: 1, groundH: 4.6, wall: '#f1f0ee', trim: '#ecebe8', front: { facing: 252 }, shops: true, shutters: ['#c9ccd0'],
    arcade: { depth: 2.2, module: 4.5, colour: '#d6443d' }, parapet: 1.3 }),
  // ref: SV Sept 2024 (5.56519,-0.21440 h59): the paved car park in front of ABii House; nothing is built on it.
  skip('ob@628.4,-4944.0', 'the paved car park in front of ABii House, no building'),
  // ABii House (its name over the top): five storeys, the front in blue glass curtain wall between coral-red panels and
  // purple-grey frames, the sides in coral cladding with punched windows, a rounded glass corner, a coral band over a
  // white ground floor (the company's vertical lettering and the posters on the base left out).
  // ref: SV Sept 2024 (5.56530,-0.21443 h80, 5.56550,-0.21449 h99)
  {
    id: 'w356944399', name: 'ABii House', floors: 5, groundH: 4.5, floorH: 3.5, party: false,
    skin: [
      { floors: [0, 0], skin: { kind: 'punched', wall: '#eeedea', finish: 'render', module: 4.5, win: [2.6, 2.6], sill: 0.5, reveal: 0.15, frame: '#5e5568', glass: glass('dark') } },
      { sides: { facing: 250, spread: 40 }, skin: { kind: 'curtain', module: 1.4, mullion: '#5e5568', glass: glass('blue', { tint: '#3a6cb2', refl: 0.55 }),
        fins: { every: 7, depth: 0.25, w: 0.9, colour: '#e3826a' } } },
      { skin: { kind: 'punched', wall: '#e3826a', finish: 'acp', module: 3.6, win: [1.0, 1.5], sill: 0.9, reveal: 0.12, frame: '#5e5568', glass: glass('dark') } },
    ],
    tiers: [{ floors: [0, 0], cap: { d: 0.3, h: 0.5, colour: '#e3826a' } }, { floors: [1, 4] }],
    roof: { parapet: 1.0, coping: '#eee6dc' },
  },
  // w356944398 is left out: it stands behind ABii House and is hidden in both views (and its neighbours').
  // Samsung Mobile: two storeys of grey render under a hipped brown-grey sheet roof, a row of small windows above,
  // shops behind steel railings under a dark sheet awning (the big black sign band across the front left out).
  // ref: SV Sept 2024 (5.56519,-0.21440 h276, 5.56539,-0.21446 h208)
  bld('w306112365', 'Samsung Mobile', { floors: 2, groundH: 4.0, wall: '#a2a3a1', trim: '#8f908e', front: { facing: 73 }, shops: true, shutters: ['#3b3d3f', '#55585a'],
    awnings: ['#55534f'], win: 'dark', winW: 1.0, winH: 1.1, module: 2.6, roof: 'hip', roofColour: '#6b625a', pitch: 0.2, eaves: 0.7 }),
  // Low shops and sheds behind a big billboard: pink walls with screen-block tops, rusty sheet roofs, blue awnings (the
  // billboard left out). ref: SV Sept 2024 (5.56498,-0.21441 h93, 5.56469,-0.21429 h24)
  kernel('w457033974', '', 1, '#e5cfc6', '#8b5c45', { roof: 'hip', groundH: 3.4, eaves: 0.5 }),
  // A two-storey house in white render under a white-painted sheet roof with cross gables. ref: SV Sept 2024
  // (5.56478,-0.21431 h60, 5.56498,-0.21441 h93)
  kernel('w457033965', '', 2, '#eeeeea', '#d3d5d2', { roof: 'hip', pitch: 0.4, eaves: 0.6 }),
  // An old two-storey corner block in cream render under a hipped grey sheet roof with deep eaves, large timber
  // windows; shops and a bookshop behind grilles on both street fronts (the forest of signboards on the corner left
  // out). ref: SV Sept 2024 (5.56498,-0.21441 h228, 5.56469,-0.21429 h297)
  bld('w457031380', '', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#ebe6d8', trim: '#e0dacb', front: { facing: 31, spread: 50 }, shops: true,
    shutters: ['#d9d3c2', '#bfb8a6'], win: 'clear', frame: '#5a4632', winW: 1.3, winH: 1.6, module: 3.0, roof: 'hip', roofColour: '#8d8e8b', pitch: 0.25, eaves: 0.9 }),
  // Behind the boutique and the unfinished shop frame: four storeys of tan render with small white-framed windows and
  // louvred vents, a flat roof. ref: SV Sept 2024 (5.56448,-0.21421 h292, 5.56469,-0.21429 h266)
  bld('w356993677', '', { floors: 4, groundH: 3.6, floorH: 3.1, wall: '#c9a68a', trim: '#ecebe7', win: 'dark', frame: '#ecebe7', winW: 1.0, winH: 1.2, module: 3.2,
    surrounds: true, parapet: 0.8 }),
  // An old two-storey house in dirty white with dark timber louvre shutters on the upper floor, shops behind grilles
  // below, red-painted door frames and an outside stair; a hipped sheet roof. ref: SV Sept 2024 (5.56463,-0.21427 h62,
  // 5.56456,-0.21425 h25)
  shophouse('w457033967', '', { floors: 2, wall: '#e4e0d6', trim: '#d8d3c7', front: { facing: 255 }, pilasters: false, frame: '#55524e', winW: 1.2, winH: 1.6,
    module: 3.0, shutters: ['#4b4e51', '#b8473f'], roofColour: '#77706a', eaves: 0.5 }),
  // A narrow five-storey boutique block: half its front a slab of dark grey ribbed cladding (with a round window), half
  // a rose-brown frame with white-framed windows, a railed balcony and a glazed shop on the ground floor (the sign
  // left out). ref: SV Sept 2024 (5.56469,-0.21429 h260, 5.56438,-0.21419 h304)
  bld('w457031379', '', { floors: 5, groundH: 4.0, floorH: 3.2, wall: '#a87b6c', trim: '#ecebe7', front: { facing: 73 }, shops: true, win: 'dark', frame: '#ecebe7',
    winW: 1.8, winH: 1.4, module: 3.4, surrounds: true, balcony: { floors: [1, 1], depth: 1.0, rail: 'bars', colour: '#26282a', slab: '#8e6658' },
    extra: { parts: [{ anchor: { side: { facing: 73, spread: 30 }, at: 0.2, w: 4.5, d: 4.0, out: 0.3 }, floors: [0, 4],
      skin: [{ skin: { kind: 'solid', wall: '#3c3d41', finish: 'ribbed' } }], roof: { parapet: 0.3, coping: '#3c3d41' } }] } }),
  // An unfinished two-storey concrete frame: four shops with brown roller shutters under a scalloped white fascia on
  // the ground floor, the floor above open between bare columns under the roof slab. ref: SV Sept 2024
  // (5.56448,-0.21421 h271, 5.56420,-0.21414 h314)
  {
    id: 'w356993675', floors: 2, groundH: 3.8, floorH: 3.4,
    skin: [
      { sides: { facing: 74 }, floors: [0, 0], skin: { kind: 'shops', module: 3.6, pier: '#e2dfd8', finish: 'concrete', shutters: ['#8a6a55', '#7d5f4c'], closed: 1, glazed: 0 } },
      { floors: [0, 0], skin: { kind: 'solid', wall: '#b2ab9f', finish: 'concrete' } },
      { skin: { kind: 'frame', frame: '#8f8a80', finish: 'concrete', module: 3.6, colW: 0.4, colD: 0.05, slabH: 0.35, slabD: 0.1, recess: 6,
        infill: { kind: 'solid', wall: '#6f6a62', finish: 'concrete' } } },
    ],
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // A single-storey shop painted all over in green, big barred windows, a rusty orange hipped sheet roof (the seed
  // company's signs left out). ref: SV Sept 2024 (5.56438,-0.21419 h52)
  kernel('w457039048', '', 1, '#3f7d48', '#b07a57', { roof: 'hip', groundH: 3.6, eaves: 0.7 }),
  // Adabraka Presby basic school (the same two-storey block runs across both footprints): cream-yellow render, rows of
  // dark steel windows, screen-block vents on the ground floor, a low sheet roof, behind the painted school wall.
  // ref: SV Sept 2024 (5.56393,-0.21408 h262, 5.56402,-0.21411 h220)
  bld('w356993667', '', { floors: 2, wall: '#dfc99d', win: 'dark', frame: '#4a4844', winW: 1.4, winH: 1.5, module: 3.4, roof: 'hip', roofColour: '#857a6e',
    pitch: 0.12, eaves: 0.6 }),
  bld('w457039126', 'Adabraka Basic School', { floors: 2, wall: '#dfc99d', win: 'dark', frame: '#4a4844', winW: 1.4, winH: 1.5, module: 3.4, roof: 'hip',
    roofColour: '#857a6e', pitch: 0.12, eaves: 0.6 }),
  // A two-storey white house with lattice-grilled windows under a red-brown gabled sheet roof, behind a white wall.
  // ref: SV Sept 2024 (5.56393,-0.21408 h68)
  kernel('w457039097', '', 2, '#efeeea', '#9b4b3b', { roof: 'gable', pitch: 0.4, eaves: 0.5 }),
  // C.A. Vanderpuye Memorial (its name over the entrance): a white two-storey building with louvred windows in timber
  // frames, a porch with a balustraded balcony over the door, a gabled wing with big glass windows at the corner; a
  // dark hipped sheet roof. ref: SV Sept 2024 (5.56364,-0.21400 h46, 5.56374,-0.21403 h26)
  bld('w457039094', 'C.A. Vanderpuye Memorial', { floors: 2, groundH: 3.8, floorH: 3.4, wall: '#f0efea', trim: '#e2e0d9', front: { facing: 256 }, win: 'louvre',
    frame: '#a08a60', winW: 1.6, winH: 1.5, module: 3.2, ledges: true, roof: 'hip', roofColour: '#5f5a55', pitch: 0.3, eaves: 0.7 }),
  // An unfinished three-storey block of bare blockwork and concrete: roller-shuttered shops on the ground and first
  // floors, empty openings on the second, a flat slab roof (the "for rent" sign left out). ref: SV Sept 2024
  // (5.56374,-0.21403 h237, 5.56354,-0.21397 h308)
  {
    id: 'w457039135', floors: 3, groundH: 3.6, floorH: 3.2,
    skin: [
      { sides: { facing: 78 }, floors: [0, 1], skin: { kind: 'shops', module: 3.6, pier: '#a9a7a0', finish: 'concrete', shutters: ['#8e9194', '#9a9da0'], closed: 1, glazed: 0 } },
      { skin: { kind: 'punched', wall: '#a9a7a0', finish: 'concrete', module: 3.0, win: [1.4, 1.3], sill: 0.9, reveal: 0.2, frame: '#4a4a48', glass: { tint: '#2a2c2e', refl: 0.05, rooms: false } } },
    ],
    roof: { parapet: 0.25, coping: '#b1aea6' },
  },
  // An old two-storey shophouse in pale yellow render with timber louvre shutters and string courses, the ground floor
  // set back behind a colonnade of square columns, a hipped rusty sheet roof. ref: SV Sept 2024 (5.56344,-0.21395 h285)
  shophouse('w457039134', '', { floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e2cf98', trim: '#d6c48f', front: { facing: 74 }, frame: '#6a5a48', winW: 1.2, winH: 1.7,
    module: 3.0, roofColour: '#7c7366', eaves: 0.7, shutters: ['#5c5a55'], extra: { ground: { colonnade: { inset: 2.4, module: 3.6, colW: 0.45, colour: '#e0d8bd' } } } }),
  // Four storeys of white render: shops with teal, red and blue shutters on the ground floor, barred windows above, a
  // balustraded balcony floor and a top floor with teal panels (the pharmacy and chambers signs left out).
  // ref: SV Sept 2024 (5.56334,-0.21392 h49, 5.56305,-0.21382 h11)
  bld('w884930314', '', { floors: 4, groundH: 4.0, floorH: 3.1, wall: '#eeede8', trim: '#dcdad3', front: { facing: 256 }, shops: true, shutters: ['#3f8f8a', '#b8392e', '#2f4f9a'],
    win: 'dark', bars: '#3a3a3a', winW: 1.4, winH: 1.3, module: 3.2, balcony: { floors: [2, 2], depth: 0.8, rail: 'solid', colour: '#ecebe6' }, parapet: 1.0 }),
  // The UMB tower, 38 Kwame Nkrumah Avenue: a drum of beige stone panels with punched blue windows, bays of blue glass
  // curtain wall set into it (two on the avenue, one to the south), a flat wing on the north-east, a glass balustrade
  // ring round the roof; a glazed banking hall on the ground floor (the bus stop and signs in front left out). Seven
  // storeys counted; the height data's 35 m runs high. The dark glass strip at the wing's corner is left out.
  // ref: SV Sept 2024 (5.56305,-0.21382 h254, 5.56278,-0.21375 h299)
  {
    id: 'w1003302553', name: 'UMB Bank', floors: 7, groundH: 5.0, floorH: 3.6,
    skin: [
      { floors: [0, 0], skin: { kind: 'curtain', module: 1.6, mullion: '#6f7f8c', glass: { tint: '#3a6fb0', refl: 0.5, lit: 'always' } } },
      { sides: { facing: 74, spread: 6 }, skin: { kind: 'curtain', module: 1.3, mullion: '#7d8a96', glass: glass('blue', { tint: '#3570c0', refl: 0.55 }) } },
      { sides: { facing: 164, spread: 10 }, skin: { kind: 'curtain', module: 1.3, mullion: '#7d8a96', glass: glass('blue', { tint: '#3570c0', refl: 0.55 }) } },
      { skin: { kind: 'punched', wall: '#ddd4c4', finish: 'stone', module: 3.0, win: [1.3, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b6670', glass: glass('blue', { tint: '#3570c0' }) } },
    ],
    roof: { parapet: 0.4, coping: '#ddd4c4', crown: { h: 1.2, inset: 0.4, skin: { kind: 'curtain', module: 1.5, mullion: '#9aa4ac', glass: { tint: '#8fb3c8', refl: 0.6, rooms: false } } } },
  },
  // Three storeys on a corner: shops on the ground floor, the first floor in faded salmon-red with brown louvred
  // windows, the top floor grey with blue-glazed windows, a low hipped sheet roof with eaves (the shop sign and the
  // kiosk in front left out). ref: SV Sept 2024 (5.56305,-0.21382 h87, 5.56278,-0.21375 h46)
  bld('w457039123', '', { floors: 3, groundH: 4.0, floorH: 3.2, wall: '#d7d7d4', roof: 'hip', roofColour: '#6b4b40', pitch: 0.12, eaves: 0.8,
    extra: { skin: [
      { sides: { facing: 253 }, floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#d9d8d4', finish: 'render', shutters: ['#3d4a5a'], glazed: 0.4 } },
      { floors: [1, 1], skin: { kind: 'punched', wall: '#c97a72', finish: 'render', module: 3.4, win: [1.6, 1.3], sill: 0.9, reveal: 0.15, frame: '#6b5440', glass: glass('louvre'), louvres: 6 } },
      { skin: { kind: 'punched', wall: '#d7d7d4', finish: 'render', module: 3.4, win: [1.8, 1.3], sill: 0.9, reveal: 0.15, frame: '#d7d7d4', glass: glass('blue', { tint: '#2b4fd0' }) } },
    ] } }),
];
