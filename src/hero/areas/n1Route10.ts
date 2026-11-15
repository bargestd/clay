// The N1, George Walker Bush Highway, frontage batch 10 (Tetteh Quarshie to Mallam, Kobina 15 Nov 2026): the Mallam
// end, from the Adoley Addo Street slip road south of Kwashieman down to the Mallam interchange and on to Mallam
// Junction. Highlights: the Rightech Home Solutions block (black, yellow and grey, three storeys) by the slip road; the
// front row of Mallam Market's long sheds under rusty gabled roofs along Dr. Busia High Street, east of the
// interchange, with the purple lock-up row and the blue shingle-roofed kiosk; the kiosks, tyre stands and container
// shops along the N1 north of the interchange; the Mallam Police Post (cream and police blue under a red-brown hip);
// the white two-storey market block with its front gable on Winneba Road; the cream annexe with the arched porch at
// Faith Chapel and the kiosks at Mallam Junction.
// Street View look-only, Jul to Oct 2024 (Aug 2024 east of the interchange, Sept 2024 on the ramps). Written from the
// batch file. Brands, logos, signboards, billboards and painted adverts are left out; the walls under them are drawn.
// Much of this stretch is seen from the interchange's raised ramps, over a concrete barrier: the low kiosks and sheds
// at the ramps' feet show only their roofs (said in each comment). Skipped: the blue tarpaulin tents at the slip road,
// the Mallam footbridge's switchback ramp and the Total station's canopy (drawn by the stations).
import { bld, glass, kernel, skip } from '../kit';
import type { Hex, HeroSpec, Part, PunchedSkin, ShopsSkin, Side } from '../types';

const F = (deg: number, spread?: number): Side => (spread ? { facing: deg, spread } : { facing: deg });
const pw = (wall: Hex, module: number, w: number, h: number, g: PunchedSkin['glass'], o: Partial<PunchedSkin> = {}): PunchedSkin =>
  ({ kind: 'punched', wall, finish: 'render', module, win: [w, h], sill: 0.9, reveal: 0.15, frame: '#3e4246', glass: g, ...o });
const shopsRow = (pier: Hex, shutters: Hex[], o: Partial<ShopsSkin> = {}): ShopsSkin =>
  ({ kind: 'shops', module: 3.4, pier, shutters, openH: 3.0, ...o });
// a roof on posts (a tyre fitter's stand, a stall shelter): the open skin draws the posts and the fascia
const posts = (id: string, h: number, roof: Hex, o: { module?: number; colW?: number; post?: Hex; fascia?: number; fasciaColour?: Hex } = {}): HeroSpec => ({
  id, floors: 1, groundH: h,
  skin: [{ skin: { kind: 'open', module: o.module ?? 3.0, colW: o.colW ?? 0.12, colour: o.post ?? '#6e6a62', fascia: o.fascia ?? 0.25, fasciaColour: o.fasciaColour ?? roof } }],
  roof: { parapet: 0, deck: roof },
});
// a row of Mallam Market's lock-ups: one storey of timber and sheet stalls opening on every side under a long gabled
// sheet roof (the same as the market's other rows in busiaHwy1.ts, a little taller: the sheds stand about 5 m to the ridge)
const marketRow = (id: string, name: string, roof: Hex, wall: Hex = '#7f7668'): HeroSpec =>
  bld(id, name, { floors: 1, groundH: 3.6, wall, finish: 'ribbed', shops: 'all', shopModule: 3.0, shopsClosed: 0.35, shopsGlazed: 0,
    shutters: ['#6d655a', '#8c7c66', '#5f6b70'], roof: 'gable', roofColour: roof, pitch: 0.25, eaves: 0.8 });

export const specs: HeroSpec[] = [
  // South of the highway at the Adoley Addo Street slip road, behind the long arcaded two-storey block (w1363427998, not
  // in this batch) and a compound wall: two storeys of white render under a green sheet hipped roof with deep eaves, a
  // front gable over the north side with a navy and white lattice in it and a first-floor balcony with a white
  // balustrade under it, dark-framed windows. Only the upper floor shows over the wall, from the highway to the north.
  // Medium confidence.
  // ref: SV Aug 2024 (5.58074,-0.27688 h160)
  bld('w1363427997', '', { floors: 2, groundH: 3.4, floorH: 3.2, wall: '#e8e4da', win: 'dark', frame: '#4a3a2e', winW: 1.3, winH: 1.4, module: 3.2,
    front: F(349), roof: 'hip', roofColour: '#5e8a5f', pitch: 0.3, eaves: 0.8,
    extra: { parts: [{ anchor: { side: F(349), at: 0.5, w: 5.5, d: 3, out: 0.3 }, floors: [1, 1],
      skin: [{ skin: pw('#e8e4da', 2.6, 1.6, 1.6, glass('dark'), { frame: '#8a5a32', sill: 0.3 }) }],
      roof: { gables: { n: 1, pitch: 0.5, colour: '#5e8a5f', finish: 'metal', overhang: 0.5, ends: '#34405e' } },
      balconies: [{ sides: F(349), floors: [1, 1], every: 1, w: 1, depth: 0.8, slab: '#e8e4da', rail: 'solid', railColour: '#f0eee8' }] }] } }),
  // Two blue tarpaulin gable tents over a metal fabricator's stall at the end of the slip road (racks of steel sections
  // under them); the footprint is the tents.
  // ref: SV Aug 2024 (5.58022,-0.27711 h104)
  skip('w1364293182', 'blue tarpaulin tents over a metal fabricator\'s stall, not a building'),
  // Rightech Home Solutions (the name on its parapet sign, left out): three storeys facing the highway across a car
  // park. Glazed showroom fronts on the ground floor under a deep orange-yellow fascia band; above it the front is black
  // panels with white-framed windows, two yellow boxes standing out on the first floor, black end bays rising through
  // both upper floors, and a white loggia with black railings and blue-framed windows across the middle of the top
  // floor (the railing not drawn); the side walls are light grey render with white-framed windows; flat roof.
  // ref: SV Aug 2024 (5.58003,-0.27740 h135), (5.58015,-0.27715 h176)
  {
    id: 'w810473281', name: 'Rightech Home Solutions', floors: 3, groundH: 4.0, floorH: 3.3,
    skin: [
      { sides: F(316), floors: [0, 0], skin: shopsRow('#2c2d2f', ['#8a8c8e', '#6f7174'], { module: 3.6, openH: 3.2, closed: 0.1, glazed: 0.8 }) },
      { sides: F(316), floors: [2, 2], skin: pw('#dcdcd8', 3.0, 1.8, 1.3, glass('dark'), { frame: '#2c4f96' }) },
      { sides: F(316), skin: pw('#2e2e2c', 3.4, 2.0, 1.4, glass('dark'), { finish: 'acp', frame: '#f0f0ee' }) },
      { skin: pw('#a3a7aa', 3.6, 1.2, 1.4, glass('dark'), { frame: '#f0f0ee' }) },
    ],
    ground: { canopies: [{ sides: F(316), depth: 0.9, h: 3.7, t: 0.6, colour: '#e9a91f' }] },
    roof: { parapet: 0.6, coping: '#2e2e2c' },
    parts: [
      ...[0.11, 0.89].map((at): Part => ({ anchor: { side: F(316), at, w: 5.2, d: 3, out: 0.3 }, floors: [1, 2],
        skin: [{ skin: pw('#2e2e2c', 2.6, 1.8, 1.4, glass('dark'), { finish: 'acp', frame: '#f0f0ee' }) }], roof: { parapet: 0.6, coping: '#2e2e2c' } })),
      ...[0.37, 0.63].map((at): Part => ({ anchor: { side: F(316), at, w: 4.2, d: 2, out: 0.45 }, floors: [1, 1],
        skin: [{ skin: pw('#e6bc2e', 4.2, 2.6, 1.4, glass('dark'), { frame: '#f0f0ee' }) }], roof: { parapet: 0.15, coping: '#e6bc2e' } })),
    ],
  },
  // East of the Mallam interchange, at the foot of the N1's ramp onto Dr. Busia High Street: a long row of lock-ups
  // behind the market's umbrellas, walls of navy-purple painted sheet (white at the west end), shutters along the front,
  // a weathered grey sheet roof running out over the front as a deep canopy.
  // ref: SV Aug 2024 (5.57329,-0.27942 h118), (5.57329,-0.27942 h96)
  bld('w1362277150', '', { floors: 1, groundH: 3.0, wall: '#403e72', finish: 'ribbed', front: F(328), shops: true, shopModule: 3.0, shopsClosed: 0.5,
    shopsGlazed: 0, shutters: ['#403e72', '#e2e1dc', '#3a3a3c'], roof: 'skillion', roofColour: '#9a958d', pitch: 0.08, eaves: 1.2 }),
  // Mallam Market, behind the footbridge's stairs and the cream two-storey shop block by the road: a long narrow shed
  // under a rusty sheet roof (the satellite), one of the market's rows. Hidden from the road in both pictures. Low
  // confidence.
  // ref: SV Aug 2024 (5.57315,-0.27956 h174), (5.57302,-0.27971 h147)
  marketRow('w1362277148', '', '#7d5340'),
  // The Mallam footbridge's switchback ramp (steel, from the satellite a U of two parallel ramps): not a building.
  // ref: SV Aug 2024 (5.57296,-0.27979 h200)
  skip('ob@-6630.0,-4116.7', 'the mallam footbridge\'s switchback ramp, not a building'),
  // The front row of Mallam Market, west of the footbridge: seven long sheds end-on to the road, each a row of timber
  // and sheet lock-ups under a rusty gabled sheet roof, umbrellas and produce spread over the open ground in front.
  // The data's 10 m is far too high: one tall storey, about 5 m to the ridge (the second shed's end, measured on the
  // picture). This first one carries the market's name.
  // ref: SV Aug 2024 (5.57282,-0.28004 h166), (5.57282,-0.28004 h154)
  marketRow('w1364471753', 'Mallam Market', '#86563f'),
  // Its end on the road side is a wall of grey vertical zinc sheets under a timber fascia.
  // ref: SV Aug 2024 (5.57282,-0.28004 h166)
  marketRow('w1364471752', '', '#7d5340', '#8a8984'),
  // ref: SV Aug 2024 (5.57282,-0.28004 h154)
  marketRow('w1364471749', '', '#8a5a40'),
  // ref: SV Aug 2024 (5.57282,-0.28004 h154)
  marketRow('w1364471748', '', '#86563f'),
  // ref: SV Aug 2024 (5.57262,-0.28036 h159)
  marketRow('w1364471747', '', '#7d5340'),
  // ref: SV Aug 2024 (5.57262,-0.28036 h159)
  marketRow('w1364471741', '', '#8a5a40'),
  // ref: SV Aug 2024 (5.57253,-0.28053 h150)
  marketRow('w1364471742', '', '#86563f'),
  // At the market's edge on the ramp: a kiosk of weathered grey vertical planks under a green sheet roof with a white
  // fascia board, its front open on the goods, an open stall under a beige canopy beside it.
  // ref: SV Aug 2024 (5.57253,-0.28053 h150)
  bld('ob@-6705.6,-4159.3', '', { floors: 1, groundH: 2.8, wall: '#7c786f', finish: 'ribbed', front: F(330), shops: true, shopModule: 3.0, shopsClosed: 0.2,
    shopsGlazed: 0, shutters: ['#7c786f'], roof: 'skillion', roofColour: '#6f8f6a', pitch: 0.08, eaves: 0.6 }),
  // Further along the ramp: a kiosk painted bright blue (white stripes on its side), a blue roller shutter under a blue
  // fabric awning, a dark red-brown shingle hipped roof.
  // ref: SV Aug 2024 (5.57230,-0.28093 h169)
  bld('ob@-6752.3,-4179.7', '', { floors: 1, groundH: 3.0, wall: '#3c6fa6', front: F(332), shops: true, shopModule: 4.0, shopsClosed: 1, shopsGlazed: 0,
    shutters: ['#3a72b4'], awnings: ['#3d7fc6'], awningD: 1.1, roof: 'hip', roofColour: '#6a4a44', roofMat: 'tile', pitch: 0.45, eaves: 0.5 }),
  // North of the N1 between Kwashieman and the interchange: an aluminium fabricator's container shop of maroon painted
  // corrugated sheet under a big flat sheet roof on steel posts, a navy signboard fascia all round (its words left out),
  // on a low concrete platform.
  // ref: SV Aug 2024 (5.57565,-0.28165 h333)
  {
    id: 'ob@-6835.4,-3783.7', floors: 1, groundH: 3.3,
    skin: [{ skin: { kind: 'open', module: 3.0, colW: 0.12, colour: '#5f6266', fascia: 0.4, fasciaColour: '#3d4256' } }],
    roof: { parapet: 0, deck: '#8d8f8c' },
    parts: [{ rect: [0, 0, 5.5, 2.6], floors: [0, 0], floorH: 2.6,
      skin: [{ sides: F(128), skin: shopsRow('#7a3428', ['#7a3428'], { module: 2.8, openH: 2.2, closed: 0.5, glazed: 0 }) },
        { skin: { kind: 'solid', wall: '#7a3428', finish: 'ribbed' } }],
      roof: { parapet: 0, deck: '#6a2e24' } }],
  },
  // Roadside kiosks of corrugated sheet, one weathered grey, one silver-white plastered with posters (left out), under
  // low rusty sheet roofs.
  // ref: SV Aug 2024 (5.57414,-0.28291 h301)
  kernel('ob@-6982.8,-3961.3', '', 1, '#b3b2ac', '#7d5e4e', { roof: 'gable', pitch: 0.1, groundH: 2.7, eaves: 0.4, wallMat: 'metal' }),
  // A tyre fitter's stand at the road edge: a blue corrugated sheet roof on thin steel posts over the tyres (a blue
  // tarpaulin tent with sacking walls beside it is left out).
  // ref: SV Aug 2024 (5.57384,-0.28314 h270), (5.57384,-0.28314 h319)
  posts('ob@-7006.7,-3995.5', 2.9, '#3c66b4', { module: 3.0, post: '#9a9c9e', fascia: 0.2 }),
  // South of the interchange's loop, at the foot of the raised ramp: a big hall under a hipped roof of mauve-grey sheet
  // (an L of about 45 by 35 m from the satellite). Only its roof shows from the ramp, below the barrier; walls unseen.
  // Low confidence.
  // ref: SV Aug 2024 (5.56966,-0.28291 h246), (5.56983,-0.28323 h190)
  kernel('ob@-7010.3,-4476.9', '', 1, '#d8d2c4', '#7e726d', { roof: 'hip', pitch: 0.22, groundH: 5.0, eaves: 0.6 }),
  // South side, inside the loop: a vulcaniser's open shed, a rusty corrugated sheet roof on timber posts, weathered
  // plank walls at the back, tyres stacked in front.
  // ref: SV Aug 2024 (5.57278,-0.28339 h148)
  posts('ob@-7019.2,-4128.0', 2.6, '#6e5242', { module: 2.8, post: '#5c4838', fascia: 0.2 }),
  // Below the raised ramp south of the loop, beside a compound's white wall: a small shed, hidden by the barrier; roof
  // light grey from the satellite. Low confidence.
  // ref: SV Aug 2024 (5.56997,-0.28337 h214)
  kernel('ob@-7027.6,-4441.3', '', 1, '#d3cdc0', '#857a73', { roof: 'gable', pitch: 0.12, groundH: 2.8, eaves: 0.4 }),
  // The Total station north of the N1 at the interchange: this footprint is its canopy over the pumps (grey, a red line).
  // The two-storey plaza around the forecourt (ob@-7055.0,-4005.5) is not in this batch.
  // ref: SV Aug 2024 (5.57360,-0.28333 h314)
  skip('ob@-7033.5,-4002.5', 'fuel station canopy, drawn by the stations'),
  // At the foot of the raised ramp, among builders' yards: a small shed with a reddish sheet roof (the satellite),
  // hidden from the ramp by the barrier and bushes. Low confidence.
  // ref: SV Aug 2024 (5.57027,-0.28357 h230)
  kernel('ob@-7051.3,-4403.0', '', 1, '#cfc8bb', '#9a6f66', { roof: 'gable', pitch: 0.12, groundH: 2.6, eaves: 0.4 }),
  // North of the N1 west of the interchange: a drinking spot behind a chevron timber lattice fence, teal painted timber
  // walls and shutters under a low weathered grey sheet roof.
  // ref: SV Aug 2024 (5.57290,-0.28386 h284)
  kernel('ob@-7087.2,-4099.3', '', 1, '#4f8580', '#a9a598', { roof: 'hip', pitch: 0.12, groundH: 2.7, eaves: 0.6 }),
  // A timber kiosk painted pale ochre over a green base band, a rusty maroon sheet roof (a grey zinc shed behind it).
  // ref: SV Aug 2024 (5.57271,-0.28401 h315)
  kernel('ob@-7092.5,-4113.5', '', 1, '#c4b072', '#6b3a32', { roof: 'skillion', pitch: 0.08, groundH: 2.7, eaves: 0.4 }),
  // A small kiosk of whitewashed planks up two concrete steps, a white curtain over the door, a rusty pink-red sheet
  // gable roof (a red container shop beside it, not in the footprint).
  // ref: SV Aug 2024 (5.57244,-0.28420 h300)
  kernel('ob@-7127.1,-4145.1', '', 1, '#cdc5b6', '#a8675a', { roof: 'gable', pitch: 0.2, groundH: 2.6, eaves: 0.4 }),
  // The Mallam Police Post (its sign and the map's name), between the ramps west of the interchange: one storey of
  // cream render over a police-blue base, blue door and window frames, a blue sign band under the eaves (its words left
  // out), a red-brown sheet hipped roof with deep eaves.
  // ref: SV Sept 2024 (5.57082,-0.28445 h290), (5.57082,-0.28445 h310)
  bld('ob@-7167.8,-4319.1', 'Mallam Police Post', { floors: 1, groundH: 2.7, wall: '#e6d69c', win: 'dark', frame: '#2b4aa8', winW: 1.4, winH: 1.2,
    module: 3.0, front: F(126), roof: 'hip', roofColour: '#a4503f', pitch: 0.32, eaves: 0.8,
    extra: { plinth: 1.0, plinthWall: { colour: '#2c4ca6', finish: 'render' } } }),
  // Between the N1 ramp and Gbawe Road: a cluster of low kiosks under rusty and grey sheet roofs (a red container shop
  // among them), seen from the ramp. Nothing rises over the container shops on Gbawe Road in front of it: the data's
  // 6.4 m and "unfinished" do not hold. Low confidence.
  // ref: SV Sept 2024 (5.57038,-0.28497 h22), Oct 2024 (5.57088,-0.28494 h152)
  kernel('ob@-7183.7,-4349.5', '', 1, '#a9a59b', '#8a5b45', { roof: 'gable', pitch: 0.1, groundH: 2.8, eaves: 0.4, wallMat: 'metal' }),
  // At the foot of the raised ramp, under the barrier: hidden from the ramp and from Gbawe Road (kiosks in front); a
  // small sheet shed from the satellite. Low confidence.
  // ref: SV Sept 2024 (5.57033,-0.28506 h335)
  kernel('ob@-7209.6,-4372.8', '', 1, '#a9a59b', '#8a5b45', { roof: 'skillion', pitch: 0.08, groundH: 2.6, eaves: 0.4, wallMat: 'metal' }),
  // Below the ramp: a big light grey corrugated zinc gable roof, its ridge about level with the ramp; walls unseen.
  // Low confidence on the walls.
  // ref: SV Sept 2024 (5.57018,-0.28532 h330), (5.57018,-0.28532 h345)
  kernel('ob@-7242.7,-4389.2', '', 1, '#b0aa9c', '#959389', { roof: 'gable', pitch: 0.2, groundH: 4.0, eaves: 0.5, wallMat: 'block' }),
  // A low shed under a weathered rusty sheet roof, in front of the white house's outside stair; walls unseen.
  // ref: SV Sept 2024 (5.57018,-0.28532 h330)
  kernel('ob@-7246.9,-4396.0', '', 1, '#bcb5a8', '#9a7462', { roof: 'skillion', pitch: 0.08, groundH: 2.7, eaves: 0.5 }),
  // The front of the white market block on Winneba Road: two storeys of white render, a long row of big dark louvred
  // windows upstairs, shops below behind the stalls under a run of blue sheet canopies, a light grey sheet hipped roof
  // with a gable over the middle of the front. Its back parts are ob@-7280.3,-4393.0 and ob@-7260.8,-4394.6 in
  // winnebaRoad4.ts, whose look this matches (the roof's grey is lighter here, as the pictures show it).
  // ref: SV Sept 2024 (5.57003,-0.28558 h314), (5.56998,-0.28566 h321)
  bld('ob@-7276.4,-4405.4', '', { floors: 2, groundH: 4.2, floorH: 3.6, wall: '#ecebe6', front: F(149), win: 'louvre', winW: 3.0, winH: 1.4, module: 3.6,
    frame: '#34373a', shops: true, shopModule: 3.6, shopsClosed: 0.5, awnings: ['#2f5e9f', '#2a5590'], roof: 'hip', roofColour: '#7d8482', pitch: 0.35, eaves: 0.9,
    extra: { parts: [{ anchor: { side: F(149), at: 0.42, w: 6, d: 3, out: 0.3 }, floors: [1, 1],
      skin: [{ skin: pw('#ecebe6', 3.0, 2.2, 1.4, glass('louvre'), { louvres: 6, frame: '#34373a' }) }],
      roof: { gables: { n: 1, pitch: 0.45, colour: '#7d8482', finish: 'metal', overhang: 0.5 } } }] } }),
  // West of it: a row of timber lock-ups of weathered planks under a light grey corrugated sheet roof, behind the stall
  // shelters and umbrellas at the road edge.
  // ref: SV Sept 2024 (5.56998,-0.28566 h321)
  bld('ob@-7290.2,-4411.5', '', { floors: 1, groundH: 2.7, wall: '#6e6a60', finish: 'ribbed', front: F(150), shops: true, shopModule: 3.0, shopsClosed: 0.4,
    shopsGlazed: 0, shutters: ['#6e6a60', '#8a8780'], roof: 'gable', roofColour: '#b2afa5', pitch: 0.12, eaves: 0.6 }),
  // At Mallam Junction, behind the bank branch and the tall tiled box (winnebaRoad4.ts) and the Mallam bus stop block
  // (n1.ts): a big plain block of weathered off-white render, its upper floor and low roof showing over the bank's
  // roof; a tan sheet hipped roof (the satellite). Two storeys going by the height over the bank. Low confidence.
  // ref: SV Sept 2024 (5.56890,-0.28697 h297), (5.56890,-0.28697 h304)
  bld('w666131924', '', { floors: 2, groundH: 3.6, floorH: 3.4, wall: '#d9d5ca', win: 'dark', winW: 1.2, winH: 1.3, module: 3.6, front: F(149),
    roof: 'hip', roofColour: '#b39f80', pitch: 0.2, eaves: 0.6 }),
  // In the Faith Chapel compound, end-on to the road behind a steel fence: one storey of cream render, an arched porch
  // on round columns at its road end, blue glass in white frames, a dark maroon sheet hipped roof.
  // ref: SV Jul 2024 (5.56789,-0.28782 h296)
  bld('ob@-7530.2,-4643.0', '', { floors: 1, groundH: 3.8, wall: '#ddd0b5', trim: '#e9e0cb', win: 'blue', frame: '#f2f0ea', winW: 1.0, winH: 1.3, module: 2.8,
    front: F(127), roof: 'hip', roofColour: '#6b3e35', pitch: 0.25, eaves: 0.6, arcade: { depth: 1.5, module: 2.6, colour: '#e9e0cb', arch: true } }),
  // Mallam Junction, the road edge south of the chapel: a row of kiosks, brown timber planks under a grey sheet roof, a
  // white box kiosk and a pale yellow pump and injector shop under a blue tarpaulin, open fronts.
  // ref: SV Jul 2024 (5.56762,-0.28799 h315), (5.56762,-0.28799 h270)
  bld('ob@-7539.6,-4682.0', '', { floors: 1, groundH: 2.8, wall: '#6b4a3a', finish: 'ribbed', front: F(120), shops: true, shopModule: 3.0, shopsClosed: 0.2,
    shopsGlazed: 0.2, shutters: ['#e3e1da', '#c9a54a'], roof: 'skillion', roofColour: '#a3a29c', pitch: 0.08, eaves: 0.6 }),
  // Beside it: a kiosk of blue painted timber (a pots and plastics seller) under a light grey sheet gable roof.
  // ref: SV Jul 2024 (5.56762,-0.28799 h270)
  kernel('ob@-7543.2,-4688.3', '', 1, '#4f6f95', '#b0aea6', { roof: 'gable', pitch: 0.15, groundH: 2.6, eaves: 0.5 }),
];
