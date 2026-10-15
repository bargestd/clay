// Kwame Nkrumah Avenue from the Kantamanto market edge and UMB south past Derby Avenue to FirstBank (Accra Central),
// batch 4 (the route streets). Street View look-only, Sept 2024 (and a few undated low-resolution panos, named where
// used). Written from the batch file. Brands, signs, billboards and the occupants' lettering are left out.
import { bld, frame, glass, kernel, shed, shophouse } from '../kit';
import type { Hex, HeroSpec, Side, SkinRule } from '../types';

// Rules put ahead of the kit's own (the first rule that matches wins): a glazed banking hall, shops along the upper
// galleries of the market blocks, a glass top, an egg-crate frame.
const lead = (s: HeroSpec, ...rules: SkinRule[]): HeroSpec => ({ ...s, skin: [...rules, ...s.skin] });
const hall = (sides: Side, mullion: Hex): SkinRule =>
  ({ sides, floors: [0, 0], skin: { kind: 'curtain', module: 2.4, mullion, glass: glass('clear', { lit: 'always' }) } });
const gallery = (sides: Side, floors: [number, number], pier: Hex, shutters: Hex[], module: number): SkinRule =>
  ({ sides, floors, skin: { kind: 'shops', module, pier, shutters, openH: 2.5, glazed: 0.1 } });
// the red column-and-slab grid of 107's back walls, filled with grey-blue panels
const redGrid = (sides: Side): SkinRule =>
  ({ sides, skin: { kind: 'frame', frame: '#b05748', finish: 'render', module: 3.6, colW: 0.45, colD: 0.1, slabH: 0.35, slabD: 0.1, recess: 0,
    infill: { kind: 'solid', wall: '#8f9aa2', finish: 'render' } } });

// Kantamanto market as the Sept 2024 pictures show it: rows of stalls of timber posts, block walls and tarpaulins under
// low rusty sheet roofs, one storey of about 3 m (the height data's 7 to 9 m runs high).
const stalls = (id: string): HeroSpec => shed(id, '', 3.2, '#9b958a', '#7a5d4a', { roof: 'gable', wallMat: 'block', pitch: 0.12 });

// Open bus shelters: thin steel posts and a brown sheet roof over benches, no walls.
const shelter = (id: string, name: string): HeroSpec => ({
  id, ...(name ? { name } : {}), floors: 1, groundH: 2.9,
  skin: [{ skin: { kind: 'open', module: 3.2, colW: 0.12, colour: '#6f6c66', fascia: 0.3, fasciaColour: '#8a7863' } }],
  roof: { parapet: 0 },
});

// The shopping block from 223 to 233 Kwame Nkrumah Avenue (the addresses on the panos) down to Derby Avenue, in three
// outlines: two floors of shops, the upper one along a gallery with steel rails under a sloping sheet canopy, and over
// them a box of blue-green glass.
const GLASS_TOP: SkinRule = { floors: [2, 9], skin: { kind: 'curtain', module: 1.6, mullion: '#5f6e70', glass: { tint: '#4f7d84', refl: 0.55 } } };
const shopBlock = (id: string, floors: number, sides: Side, sheet: Hex[]): HeroSpec => lead(
  bld(id, '', {
    floors, groundH: 4.0, floorH: 3.5, wall: '#d6d3cc', trim: '#bdb9b0', win: 'clear', module: 3.4, front: sides, shops: sides, shopModule: 3.4,
    shutters: ['#9a9c9c', '#3c5fa8', '#8d8f90'], balcony: { floors: [1, 1], depth: 2.0, rail: 'bars', colour: '#9a9d9e', slab: '#c9c6bf' },
    extra: { ground: { canopies: [{ sides, depth: 2.6, h: 7.9, colour: sheet[0], colours: sheet, slope: 0.8, finish: 'sheet', piece: 4.0 }] } },
  }),
  GLASS_TOP,
  gallery(sides, [1, 1], '#d6d3cc', ['#9a9c9c', '#8d8f90', '#3c5fa8'], 3.4),
);

export const specs: HeroSpec[] = [
  // UMB Accra Main Branch (the name on its pylon sign): four storeys of cream concrete, the three upper floors behind
  // wavy full-height fins about 2.4 m apart with dark windows between them, a deep mosaic fascia over a glazed banking
  // hall behind a railing; the north end in plain windows and coloured panels, masts on the roof.
  // ref: SV Sept 2024 (5.54899,-0.21032 h132; 5.54928,-0.21037 h155; 5.54909,-0.21034 h123)
  lead(bld('w381386710', 'UMB Accra Main Branch', {
    floors: 4, groundH: 4.4, floorH: 3.4, wall: '#d9d0bb', finish: 'concrete', win: 'dark', winW: 1.4, winH: 1.6, module: 2.4, front: 'W',
    canopy: { depth: 1.2, colour: '#d6cfbf' }, extra: { roof: { parapet: 0.9, coping: '#d9d0bb', antennas: { n: 4, h: 6 } } },
  }),
  hall('W', '#3a3530'),
  { sides: 'W', floors: [1, 3], skin: { kind: 'punched', wall: '#d9d0bb', finish: 'concrete', module: 2.4, win: [1.4, 1.6], sill: 0.8, reveal: 0.2, frame: '#33373b',
    glass: glass('dark'), pilaster: { w: 0.55, d: 0.7, colour: '#d4cbb5' } } }),
  // w388245695, the block behind UMB to the east: hidden by UMB in both its pictures and its neighbours'; left to the shell.

  // Kantamanto market's stall rows west of the avenue. ref: SV Sept 2024 (5.54834,-0.21041 h276; 5.54807,-0.21045 h284;
  // 5.54825,-0.21042 h281)
  stalls('w881318736'),
  stalls('w881318733'),
  stalls('w881318715'),
  // A new block going up where the old three-storey one stood (the OSM outline): a bare concrete frame of seven floors
  // behind a hoarding, the top slab still on props, a tower crane on its avenue side.
  // ref: SV Sept 2024 (5.54824,-0.21022 h56; 5.54880,-0.21029 h135; 5.54909,-0.21034 h123)
  frame('w388248504', 7, { extra: { cranes: [{ at: [-22, 8], h: 31, jib: 22, heading: 250 }] } }),
  stalls('w881318714'),
  stalls('w881318719'),
  stalls('w881318732'),
  stalls('w881318717'),
  stalls('w881318706'),
  // The three-storey market block on the curve south of the stalls: open galleries with pipe rails along both upper
  // floors, shops behind roller shutters on every floor, light grey render with blue-grey edges, a deep roof canopy over
  // the top gallery (the billboards on the roof left out). ref: SV Sept 2024 (5.54781,-0.21054 h319; 5.54720,-0.21066 h334)
  lead(bld('w388245646', '', {
    floors: 3, groundH: 4.0, floorH: 3.4, wall: '#d2d5d3', trim: '#8a9ea9', shops: 'all', shopModule: 3.2, shutters: ['#8d9196', '#7c6a5c', '#5d7690'],
    balcony: { sides: 'all', floors: [1, 2], depth: 1.8, rail: 'bars', colour: '#c4c8c6', slab: '#aeb6ba' },
    extra: { roof: { parapet: 0.4, coping: '#8a9ea9', canopy: { overhang: 1.8, t: 0.3, colour: '#7f8f98' } } },
  }),
  gallery('all', [1, 2], '#d2d5d3', ['#8d9196', '#7c6a5c', '#5d7690'], 3.2)),
  // Chandirame (the name in raised letters over the shops): a white 1950s block of three storeys, blue-painted bands and
  // pilasters, the corner to the side street rounded, louvred windows, curved balconies on the top floor under a deep
  // roof slab, shops behind blue lattice gates. ref: SV Sept 2024 (5.54805,-0.21020 h68; 5.54834,-0.21024 h142)
  bld('w388248505', 'Chandirame', {
    floors: 3, groundH: 4.6, floorH: 3.3, wall: '#e7e6e1', trim: '#4f83b4', win: 'louvre', winW: 1.2, winH: 1.3, module: 3.4, ledges: true, pilasters: true,
    front: { facing: 200, spread: 80 }, shops: { facing: 200, spread: 80 }, shopModule: 3.4, shutters: ['#3f7ba6', '#4a86ad'],
    balcony: { floors: [2, 2], every: 2, w: 2, depth: 1.1, rail: 'solid', colour: '#e7e6e1', slab: '#4f83b4', round: 1.0 },
    // (its rounded corner is the outline's cut corner: rounding the whole outline would merge the sides into one run)
    extra: {
      ground: { canopies: [{ sides: { facing: 200, spread: 80 }, depth: 0.9, h: 4.3, t: 0.2, colour: '#4f83b4' }] },
      roof: { parapet: 0.6, coping: '#4f83b4', canopy: { overhang: 0.9, t: 0.25, colour: '#e7e6e1' } },
    },
  }),
  // At the back of the yard behind Chandirame: a tall single-storey shed, pale blue-grey walls under a low gable of grey
  // sheet, its end to the avenue. ref: SV Sept 2024 (5.54795,-0.21018 h78)
  shed('w388245669', '', 5.0, '#b7c1c6', '#8c8e8d', { roof: 'gable', wallMat: 'render', pitch: 0.15 }),
  // Société Générale Ghana (its branch fills the ground floor): five storeys of white render, rows of punched windows,
  // dark frame lines at the ends, a grey fascia band over the red-framed glazing of the banking hall.
  // ref: SV Sept 2024 (5.54795,-0.21018 h78; 5.54746,-0.21067 h35), undated low-resolution pano (5.54777,-0.21016 h74)
  lead(bld('w388245671', 'Société Générale Ghana', {
    floors: 5, groundH: 4.8, floorH: 3.3, wall: '#e8e8e4', trim: '#d9d9d5', base: '#8f8d89', win: 'clear', frame: '#dcdcd8', winW: 1.3, winH: 1.5, module: 3.0, plant: 1,
    extra: { ground: { canopies: [{ sides: { facing: 300, spread: 80 }, depth: 1.0, h: 4.4, t: 0.6, colour: '#8f8d89' }] } },
  }),
  hall({ facing: 300, spread: 80 }, '#b3282b')),
  // Metro Mass Transport Terminal: two open shelters with barrel roofs of brown sheet on thin posts over benches, and a
  // timber kiosk painted salmon-red under a small gable. ref: SV Sept 2024 (5.54773,-0.21059 h103; 5.54746,-0.21067 h48;
  // 5.54764,-0.21063 h99)
  shelter('w772926508', 'Metro Mass Transport Terminal'),
  kernel('w772926507', '', 1, '#c98676', '#7c5a48', { roof: 'gable', groundH: 2.8, pitch: 0.3, eaves: 0.4 }),
  shelter('w772926506', ''),
  // w388248511, on the side street behind 107: not made out in its pictures or its neighbours'; left to the shell.

  // 107 Kwame Nkrumah Avenue (the address on the panos): four storeys of open galleries behind square terracotta-red
  // columns, grey slab edges and steel rails, shops behind grey roller shutters on every floor along the avenue and the
  // side street; the back a red grid of columns and slabs filled with grey-blue panels and breeze-block vents.
  // ref: SV Sept 2024 (5.54748,-0.21012 h110; 5.54759,-0.21013 h105; 5.54720,-0.21008 h41)
  lead(bld('w388248510', '', {
    floors: 4, groundH: 4.2, floorH: 3.3, wall: '#c9c7c2', trim: '#b05748', pilasters: true, win: 'clear', module: 3.6,
    front: { facing: 310, spread: 55 }, shops: { facing: 310, spread: 55 }, shopModule: 3.6, shutters: ['#9b9e9f', '#8a8d8f', '#7a7d80'],
    balcony: { floors: [1, 3], depth: 1.6, rail: 'bars', colour: '#6b6662', slab: '#a3a5a4' },
  }),
  gallery({ facing: 310, spread: 55 }, [1, 3], '#b05748', ['#9b9e9f', '#8a8d8f', '#7a7d80'], 3.6), redGrid('S')),
  // Its back wing, the same build: the galleries carry on along the side street; the east side the red grid.
  lead(bld('w381385600', '', {
    floors: 4, groundH: 4.2, floorH: 3.3, wall: '#c9c7c2', trim: '#b05748', pilasters: true, win: 'clear', module: 3.6,
    front: 'N', shops: 'N', shopModule: 3.6, shutters: ['#9b9e9f', '#8a8d8f', '#7a7d80'],
    balcony: { floors: [1, 3], depth: 1.6, rail: 'bars', colour: '#6b6662', slab: '#a3a5a4' },
  }),
  gallery('N', [1, 3], '#b05748', ['#9b9e9f', '#8a8d8f', '#7a7d80'], 3.6), redGrid({ facing: 130, spread: 60 })),
  // At the end of the lane behind 107: a foam-mattress depot, a big shed clad in blue-painted sheet (the firm's colour,
  // its lettering left out), about two storeys high. ref: SV Sept 2024 (5.54730,-0.21009 h59, at the end of the lane)
  shed('w381385597', '', 7.0, '#3d6aa8', '#8b8d8c', { roof: 'gable', wallMat: 'metal', pitch: 0.12 }),
  // On the triangle across the road: three storeys of pale peach render, a gallery with orange-red rails along the first
  // floor in front of red shutters, plain windows above, a stair head on the flat roof (the billboard frames left out),
  // stalls and umbrellas round the ground floor. ref: SV Sept 2024 (5.54692,-0.21052 h247; 5.54720,-0.21066 h201)
  lead(bld('w776164036', '', {
    floors: 3, groundH: 4.0, floorH: 3.3, wall: '#e6bfae', trim: '#dcb4a2', win: 'clear', winW: 1.2, winH: 1.4, module: 3.2, plant: 1,
    front: { facing: 34, spread: 30 }, shops: { facing: 34, spread: 30 }, shutters: ['#8f8f8c', '#a8392f'],
    balcony: { floors: [1, 1], depth: 1.5, rail: 'bars', colour: '#c7643f', slab: '#e0c2b3' },
  }),
  gallery({ facing: 34, spread: 30 }, [1, 1], '#e6bfae', ['#b3402f', '#c04a36'], 3.2)),
  // A one-storey arcade being built up: round arches on blue-painted piers (a foam firm's colour, its lettering left
  // out), shops behind, and on top a new concrete frame, the first floor's columns and blockwork up on timber props,
  // starter columns above. ref: SV Sept 2024 (5.54693,-0.21004 h53; 5.54720,-0.21008 h134)
  {
    id: 'w772926503', floors: 3, groundH: 4.6, floorH: 3.3,
    skin: [
      { floors: [0, 0], skin: { kind: 'shops', module: 3.4, pier: '#3f6aa8', shutters: ['#8f9293', '#3a3532'], openH: 3.4 } },
      { skin: { kind: 'frame', frame: '#a8a296', finish: 'concrete', module: 3.4, colW: 0.4, colD: 0.05, slabH: 0.3, slabD: 0.1, recess: 1.5,
        infill: { kind: 'solid', wall: '#8f8a80', finish: 'concrete' } } },
    ],
    ground: { arcade: [{ sides: 'W', floors: 1, module: 3.4, depth: 0.5, colW: 0.6, colour: '#3f6aa8', arch: true }] },
    roof: { parapet: 0, deck: '#8d887f' },
  },
  // Wrapped round it to the road junction: a pink two-storey shophouse, its tip rounded, a gallery of dark steel rails
  // round the first floor under a deep hipped roof of dark sheet; red-brown shopfronts below, blue awnings.
  // ref: SV Sept 2024 (5.54685,-0.21049 h252; 5.54692,-0.21052 h247)
  shophouse('w388245644', '', {
    floors: 2, groundH: 4.0, floorH: 3.4, wall: '#e6a8bd', base: '#bd5a4b', trim: '#efd5dc', win: 'clear', winW: 1.2, winH: 1.5, module: 3.0, pilasters: false,
    front: 'all', shops: 'all', shutters: ['#6e3a30', '#8f8f8c'], roofColour: '#3e4043', eaves: 1.2,
    extra: {
      // the outer sides only: its inner sides are walls shared with the peach block
      balconies: [
        { sides: { facing: 150, spread: 58 }, floors: [1, 1], depth: 1.6, slab: '#e9d3d9', rail: 'bars', railColour: '#4a3f3a' },
        { sides: { facing: 45, spread: 15 }, floors: [1, 1], depth: 1.6, slab: '#e9d3d9', rail: 'bars', railColour: '#4a3f3a' },
      ],
      ground: { canopies: [
        { sides: { facing: 150, spread: 58 }, depth: 1.4, h: 3.6, colour: '#2f5f9f', colours: ['#2f5f9f', '#3a6db0'], slope: 0.55, finish: 'fabric' },
        { sides: { facing: 45, spread: 15 }, depth: 1.4, h: 3.6, colour: '#2f5f9f', colours: ['#2f5f9f', '#3a6db0'], slope: 0.55, finish: 'fabric' },
      ] },
    },
  }),
  // Glimpsed at the end of the alley beside the arcade: a three-storey block clad in red panels with white bands and
  // windows. ref: SV Sept 2024 (5.54693,-0.21004 h77)
  bld('ob@1148.3,-6961.3', '', { floors: 3, groundH: 3.8, floorH: 3.3, wall: '#c3383a', finish: 'acp', trim: '#ecebe7', ledges: true, win: 'clear', frame: '#e6e6e2', winW: 1.4, winH: 1.3, module: 2.8, front: 'W' }),
  // On the corner of the side street: three storeys of ochre render, louvred windows, shops behind grey shutters and blue
  // awnings (the big banners and the rooftop billboard left out). ref: SV Sept 2024 (5.54676,-0.20993 h69)
  bld('w388248514', '', {
    floors: 3, groundH: 4.0, floorH: 3.2, wall: '#d7b47b', trim: '#c69f66', win: 'louvre', winW: 1.2, winH: 1.4, module: 3.0, ledges: true,
    front: { facing: 215, spread: 60 }, shops: { facing: 215, spread: 60 }, shutters: ['#8e9090', '#7d8080'], awnings: ['#3a6fb0', '#2f5f9f'],
  }),
  // 3 Kwame Nkrumah Avenue, on the corner of the main road: a 1960s office block, an egg-crate of deep concrete fins and
  // slab edges with a terracotta-red panel under each window, four floors of it over a band of louvred vents and a row
  // of shops with glazed fronts and stone-faced piers under a salmon canopy round the corner.
  // ref: SV Sept 2024 (5.54660,-0.21002 h232; 5.54652,-0.20997 h193; 5.54720,-0.21066 h201)
  lead(bld('w320540113', '', {
    floors: 6, groundH: 4.5, floorH: 3.4, wall: '#cfccc4', finish: 'concrete', win: 'clear', module: 2.6, front: { facing: 40, spread: 60 },
    shops: { facing: 40, spread: 60 }, shopModule: 3.6, shutters: ['#a9aaa8', '#b8b9b6'], canopy: { depth: 1.6, colour: '#d98274' },
  }),
  { sides: { facing: 40, spread: 60 }, floors: [1, 1], skin: { kind: 'solid', wall: '#cfccc4', finish: 'louvre' } },
  { sides: { facing: 40, spread: 60 }, floors: [2, 5], skin: { kind: 'frame', frame: '#d2cfc7', finish: 'concrete', module: 2.6, colW: 0.35, colD: 0.7, slabH: 0.35, slabD: 0.5, recess: 0,
    infill: { kind: 'punched', wall: '#b5573f', module: 2.2, win: [1.8, 1.6], sill: 1.0, reveal: 0.1, frame: '#e2e0da', glass: glass('clear') } } }),
  // The shopping block (above): red sheet over the gallery and three floors of glass at the north end, green and red
  // sheet and two floors of glass at the Derby Avenue corner (a stair up from the corner).
  // ref: SV Sept 2024 (5.54612,-0.20990 h255 and h223; 5.54584,-0.20987 h317; 5.54575,-0.20985 h311; 5.54652,-0.20997 h193),
  // undated low-resolution pano (5.54612,-0.20990 h269)
  shopBlock('w320540152', 5, { facing: 80, spread: 30 }, ['#b3352f']),
  shopBlock('ob@1086.5,-7068.4', 5, { facing: 80, spread: 30 }, ['#b3352f']),
  // w888021414 and w888021413, behind the orange block: hidden by it in all their pictures; left to the shell.

  // The orange block on the lane corner: four storeys of open galleries with steel rails, the gallery edges cut into
  // salmon-pink scalloped arches, shops behind dark brown steel doors on every floor, awnings over the ground-floor shops,
  // a sheet roof over the top gallery. ref: SV Sept 2024 (5.54602,-0.20989 h52 and h76; 5.54575,-0.20985 h12)
  lead(bld('w320540157', '', {
    floors: 4, groundH: 4.0, floorH: 3.3, wall: '#e2874e', trim: '#e3a08d', win: 'clear', module: 3.2, front: { facing: 218, spread: 60 },
    shops: { facing: 218, spread: 60 }, shopModule: 3.2, shutters: ['#4b3a33', '#5b4a40'], awnings: ['#3e64a8', '#d9857a'],
    balcony: { floors: [1, 3], depth: 1.6, rail: 'bars', colour: '#aeb0ae', slab: '#e3a08d' },
    roof: 'gable', roofColour: '#8a7c68', pitch: 0.15, eaves: 1.4,
  }),
  gallery({ facing: 218, spread: 60 }, [1, 3], '#e2874e', ['#4b3a33', '#5b4a40', '#3c3c3a'], 3.2)),
  shopBlock('w320540175', 4, { facing: 125, spread: 50 }, ['#3f7c55', '#b3352f']),
  // w888021412, in the angle of Hammond House (1931, the yellow balustraded shophouse on the corner, not in this batch):
  // hidden by it; left to the shell.
  // w320540191, behind the salmon block and the cream one south of it: hidden in both pictures; left to the shell.

  // Five storeys clad in salmon-pink marble-look tiles: pairs of blue-tinted windows on the top two floors, corridors with
  // black wrought-iron rails along the first and second, a blue glass stair tower in the avenue front, shops behind
  // brown glazed doors (the occupants' signs left out). ref: SV Sept 2024 (5.54529,-0.20976 h301 and h278)
  bld('w320540162', '', {
    floors: 5, groundH: 4.0, floorH: 3.3, wall: '#d69d88', finish: 'tile', trim: '#c98d78', win: 'blue', winW: 1.0, winH: 1.7, perModule: 2, module: 2.8, ledges: true,
    front: { facing: 125, spread: 50 }, shops: { facing: 125, spread: 50 }, shopModule: 3.0, shutters: ['#6f3a2f', '#7a4234'],
    balcony: { floors: [1, 2], depth: 1.2, rail: 'bars', colour: '#262626', slab: '#d69d88' },
    extra: { parts: [{ anchor: { side: 'E', at: 0.7, w: 3.6, d: 2.0, out: 0.6 }, floors: [0, 4],
      skin: [{ skin: { kind: 'curtain', module: 1.2, mullion: '#4b5c6a', glass: glass('blue') } }], roof: { parapet: 0.6, coping: '#c98d78' } }] },
  }),
  // North of 39 Kwame Nkrumah Avenue across the side street: four storeys of salmon render, curved balconies with solid
  // pale pink fronts on the top two floors, a deep hipped roof of rusty sheet, shops behind dark red steel doors, blue
  // and pink awnings. ref: SV Sept 2024 (5.54475,-0.20968 h279; 5.54439,-0.20964 h320)
  bld('w776162334', '', {
    floors: 4, groundH: 4.0, floorH: 3.2, wall: '#d98b74', trim: '#eccabf', win: 'clear', frame: '#3b3633', winW: 1.2, winH: 1.4, module: 3.0, ledges: true,
    front: { facing: 30, spread: 55 }, shops: { facing: 30, spread: 55 }, shutters: ['#6e2e26', '#5a2a24'], awnings: ['#3d6db0', '#e0a0a8'],
    balcony: { floors: [2, 3], every: 2, w: 1, depth: 1.3, rail: 'solid', colour: '#eccabf', slab: '#eccabf', round: 1.1 },
    roof: 'hip', roofColour: '#7a5a46', eaves: 1.0,
  }),
  // w881623016, behind 39 Kwame Nkrumah Avenue: hidden by it and by the cream shophouse on the corner; left to the shell.

  // FirstBank Ghana (its branch in the ground floor): five storeys, the upper three wrapped in a screen of cream ribbed
  // cladding under a projecting cornice, a row of windows on the first floor, the ground floor white with the bank's
  // glazed doors and shopfronts. ref: SV Sept 2024 (5.54439,-0.20964 h109), undated low-resolution pano (5.54412,-0.20960 h57)
  lead(bld('w776162323', 'FirstBank Ghana', {
    floors: 5, groundH: 4.5, floorH: 3.4, wall: '#d8ccb3', trim: '#e3dccb', base: '#ecebe6', win: 'clear', winW: 1.6, winH: 1.4, module: 3.0,
    front: { facing: 215, spread: 60 }, shops: { facing: 215, spread: 60 }, shopModule: 4.0, shutters: ['#9c9e9e'],
    extra: { tiers: [{ floors: [0, 4], cap: { d: 0.6, h: 0.5, colour: '#e3dccb' } }] },
  }),
  { floors: [2, 4], skin: { kind: 'solid', wall: '#d8ccb3', finish: 'ribbed' } }),
  // On the forecourt behind FirstBank: a narrow four-storey shop, a glass front two floors high in a white frame, light
  // blue render above with framed windows (the shop's lettering left out). ref: SV Sept 2024 (5.54403,-0.20958 h80)
  lead(bld('w881623031', '', { floors: 4, groundH: 4.0, floorH: 3.4, wall: '#a9c2da', trim: '#ecebe6', surrounds: true, win: 'clear', winW: 2.0, winH: 1.4, module: 4.0, front: 'W' }),
    { sides: 'W', floors: [0, 1], skin: { kind: 'curtain', module: 2.0, mullion: '#d9d9d6', glass: glass('clear', { lit: 'always' }) } }),
  // Three storeys of beige render (a fishing-net firm's offices, by its signboard), rows of dark windows in pale frames
  // over string courses, shops behind stalls and blue awnings along the avenue. ref: SV Sept 2024 (5.54403,-0.20958 h125
  // and h80; 5.54439,-0.20964 h150)
  bld('w776162316', '', {
    floors: 3, groundH: 4.0, floorH: 3.3, wall: '#d8cfbe', trim: '#e2dbcd', win: 'dark', frame: '#e6e2d8', winW: 1.2, winH: 1.3, module: 3.2, ledges: true, plant: 1,
    front: { facing: 290, spread: 65 }, shops: 'W', shutters: ['#8e9090', '#3e64a8'], awnings: ['#2f5f9f'],
  }),
];
