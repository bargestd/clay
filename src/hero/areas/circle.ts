// Kwame Nkrumah Circle, Adabraka, Asylum Down and the west of North Ridge (M5 Track B, street 5, the next places).
// Inventory and notes: docs/hero/circle/. The Bank Square (the new Bank of Ghana head office) is hand-built. "ref" in
// each comment says what the spec rests on; brands, signs and murals are left out. SU Tower is hand-built too
// (blender/landmarks/su_tower.py: its corner frames splay out across the faces).
import type { Glass, HeroArea, HeroSpec } from '../types';

const DARK: Glass = { tint: '#1f262c', refl: 0.5 };

const specs: HeroSpec[] = [
  // GCB Towers, Kwame Nkrumah Circle. ref: Commons "Kwame Nkrumah Circle, Accra, Ghana 3.jpg" and "Ghana Commerical Bank
  // in Accra.jpg" (Oluniyi Ajao, CC BY-SA 2.0, 2007-08) and Street View St Stephen Rd Sept 2024 (5.56844,-0.21597 h158):
  // about twelve storeys of tan tile in deep horizontal bands round bands of windows, the floors stepping back up one
  // side, a cluster of telecom masts on the roof.
  {
    id: 'w306111851', name: 'GCB Towers', floors: 12, groundH: 4.5, floorH: 3.4,
    // (its windows read brown-grey, not black, from the street: Street View Oct 2024 at Kwame Nkrumah Avenue)
    skin: [{ skin: { kind: 'ribbon', band: '#cfae8e', finish: 'tile', glassH: 1.6, sill: 0.9, module: 1.6, mullion: '#5a5650', glass: { tint: '#5b5751', refl: 0.35 }, bandD: 0.6 } }],
    roof: { parapet: 1.2, coping: '#bf9f80', plant: [{ w: 10, d: 7, h: 3.0, colour: '#cfae8e' }], antennas: { n: 4, h: 14 } },
  },
  // Trust Towers, Farrar Avenue. ref: Street View Farrar Ave Sept 2024 (5.56486,-0.20697 h343): nine storeys, a tower of
  // blue-green glass between brown concrete piers with small windows, on a two-storey podium of glass and panels (its
  // relief mural and signs left out).
  {
    id: 'w156362146', name: 'Trust Towers', floors: 9, groundH: 5.0, floorH: 3.5,
    skin: [
      { floors: [0, 1], skin: { kind: 'curtain', module: 2.4, mullion: '#8f9397', mullionW: 0.12, glass: { tint: '#7c98a0', refl: 0.35, lit: 'always' }, spandrel: { h: 0.9, colour: '#c9c2b8' } } },
      { sides: 'shortest', skin: { kind: 'punched', wall: '#6e4337', finish: 'concrete', module: 2.4, win: [0.9, 1.4], sill: 1.0, reveal: 0.2, frame: '#3b2c27', glass: DARK } },
      { skin: { kind: 'curtain', module: 1.5, mullion: '#4c6b6a', glass: { tint: '#4f8a8c', refl: 0.55 }, fins: { every: 4, depth: 0.6, w: 1.0, colour: '#6e4337' } } },
    ],
    roof: { parapet: 1.4, coping: '#6e4337' },
  },
  // Wesley Towers, the Methodist Church of Ghana's head office (2023). ref: Commons "Wesley Towers front view.jpg" (Joseph
  // Baah, CC BY-SA 4.0): bands of ochre render stacked like boxes, each with a strip of blue glass, over a yellow base
  // with a dark panel and a timber pergola at the entrance.
  {
    id: 'w307927559', name: 'Wesley Towers', floors: 9, groundH: 5.0, floorH: 3.4,
    skin: [
      { floors: [0, 1], skin: { kind: 'solid', wall: '#e6bf2a', finish: 'render' } },
      { skin: { kind: 'ribbon', band: '#d98b3f', finish: 'render', glassH: 1.0, sill: 1.4, module: 1.8, mullion: '#2f4f6e', glass: { tint: '#3f6c9a', refl: 0.5 }, bandD: 0.8 } },
    ],
    roof: { parapet: 1.0, coping: '#d98b3f' },
  },
  // Holy Spirit Cathedral, Adabraka, is hand-built with its bell tower (blender/landmarks/holy_spirit.py).
  // Premium Place, King Tackie Avenue (North Ridge, north of SU Tower). ref: Street View, Hilla Limann Highway at King
  // Tackie Avenue (5.56435,-0.20179 h245, low resolution): about twelve storeys of blue glass between grey stone fins,
  // under an open grey frame at the top. The height data's 57 m runs high (as in Ridge); drawn at twelve storeys.
  {
    id: 'w639750437', name: 'Premium Place', floors: 12, groundH: 4.5, floorH: 3.6,
    skin: [{ skin: { kind: 'curtain', module: 1.5, mullion: '#9a9c9c', mullionW: 0.1, glass: { tint: '#2f5f9a', refl: 0.55 },
      fins: { every: 3, depth: 0.55, w: 0.45, colour: '#b7b6b0', above: 3.0 } } }],
    roof: { parapet: 1.0, coping: '#b7b6b0' },
  },
  // Heritage Tower, UBA Ghana's head office, Cruickshank Road (the Ambassadorial Enclave; OSM tags it a "hut" named UBA).
  // ref: Street View 3 Cruickshank Road Sept 2024 (5.55709,-0.20189 h95): a white podium of six storeys in ribbons of
  // blue-green glass between white bands with thin red-brown lines, on brown square columns round a glazed ground
  // floor; a slender white tower rising from it to sixteen storeys (lists give 16 storeys and about 57 m; the height
  // data's 89 m runs high).
  {
    id: 'w155291662', name: 'Heritage Tower', floors: 16, groundH: 4.5, floorH: 3.4,
    skin: [{ skin: { kind: 'ribbon', band: '#f1efea', finish: 'render', glassH: 2.1, sill: 0.7, module: 1.5, mullion: '#8a4a35', glass: { tint: '#3f7f8a', refl: 0.5 }, bandD: 0.35 } }],
    tiers: [{ floors: [0, 6] }, { floors: [7, 15], inset: 9.0 }],
    ground: {
      colonnade: { inset: 2.0, module: 4.5, colW: 0.9, colour: '#8a4a35' },
      skin: [{ skin: { kind: 'curtain', module: 2.2, mullion: '#8a4a35', mullionW: 0.12, glass: DARK } }],
    },
    roof: { parapet: 1.2, coping: '#f1efea' },
  },
  // Africa Trade House (the AfCFTA Secretariat since 2020; built as the Export Trade House of GEXIM and the Ghana Export
  // Promotion Authority, 2018), Liberia Road by the British Council. ref: Street View Liberia Road (5.55615,-0.20212 h50,
  // low resolution) and the satellite, looked at only: a rounded front of blue glass in bands towards Cruickshank Road,
  // the rest a dark grey block in ribbons of windows; fifteen storeys (reported), not the height data's 88 m.
  {
    id: 'w685747347', name: 'Africa Trade House', floors: 15, groundH: 5.0, floorH: 3.6,
    skin: [
      { sides: { facing: 290, spread: 75 }, skin: { kind: 'curtain', module: 1.4, mullion: '#6f7d88', mullionW: 0.08, glass: { tint: '#3f6fa8', refl: 0.55 }, spandrel: { h: 0.9, colour: '#5d6f80', glass: true } } },
      { skin: { kind: 'ribbon', band: '#4d5257', finish: 'acp', glassH: 1.6, sill: 0.9, module: 1.5, mullion: '#2f3337', glass: DARK, bandD: 0.15 } },
    ],
    roof: { parapet: 1.2, coping: '#4d5257' },
  },
  // Advantage Place, Mayor Road (Ridge). ref: Street View Mayor Road Sept 2024 (5.56092,-0.20086 h312): about twelve
  // storeys of sand-coloured stone with a convex front, a ribbon of blue glass on every floor, over a double-height
  // glazed lobby on a stone base; a cornice at the top. The height data's 60 m runs high; drawn at twelve storeys.
  {
    id: 'w187124276', name: 'Advantage Place', floors: 12, groundH: 6.0, floorH: 3.5,
    skin: [{ skin: { kind: 'ribbon', band: '#d8c7a6', finish: 'stone', glassH: 1.5, sill: 0.9, module: 1.5, mullion: '#3d5f86', glass: { tint: '#2f63a8', refl: 0.5 }, bandD: 0.25 } }],
    ground: { skin: [{ skin: { kind: 'curtain', module: 1.8, mullion: '#c9b994', mullionW: 0.25, glass: { tint: '#2f63a8', refl: 0.5 } } }] },
    roof: { parapet: 1.4, coping: '#c9b994' },
  },
  // The tower with the masts off Cruickshank Road (North Ridge). ref: Street View Cruickshank Rd Sept 2024 (5.55983,
  // -0.19945 h250): about fourteen storeys, a face of blue-green glass between grey panelled sides with punched windows,
  // telecom masts on the roof. The height data's 88 m is too high.
  {
    id: 'w890073176', floors: 14, groundH: 4.5, floorH: 3.5,
    skin: [
      { sides: 'shortest', skin: { kind: 'punched', wall: '#b5b8bb', finish: 'acp', module: 2.6, win: [1.4, 1.6], sill: 0.9, reveal: 0.15, frame: '#5b5f63', glass: DARK } },
      { skin: { kind: 'curtain', module: 1.5, mullion: '#5d7f86', glass: { tint: '#3f8a92', refl: 0.55 } } },
    ],
    roof: { parapet: 1.2, coping: '#a9adb1', antennas: { n: 3, h: 12 } },
  },
  // The block just south of it: the height data's 86 m is wrong (Street View from Cruickshank Road shows only the mast
  // tower standing high there); four storeys, the kernel's look.
  { id: 'ob@2187.8,-5588.5', floors: 4, groundH: 4.0, floorH: 3.4, skin: [], procedural: { roof: 'flat' } },
  // The white block on Cruickshank Road, south of the mast tower. ref: Street View Cruickshank Rd Sept 2024 (5.55983,
  // -0.19945 h195): about seven storeys of white render with large dark windows; the height data's 71 m is wrong.
  {
    id: 'w601250003', floors: 7, groundH: 4.5, floorH: 3.5,
    skin: [{ skin: { kind: 'punched', wall: '#eeeeea', finish: 'render', module: 3.0, win: [2.0, 2.0], sill: 0.8, reveal: 0.15, frame: '#5b5f63', glass: { tint: '#2f4a66', refl: 0.45 } } }],
    roof: { parapet: 1.0, coping: '#dcdad4' },
  },
  // Ridge Hospital, the Greater Accra Regional Hospital (rebuilt 2018), Castle Road. ref: Commons "Ridge Hospital
  // Accra.jpg" and "Ridge Hospital Ghana.jpg" (Amuzujoe), "Greater Accra Regional Hospital.jpg" (Fquasie), "The greater
  // Accra regional hospital in Ghana.jpg" (Sir Amugi), all CC BY-SA 4.0: a long block whose first and second floors are
  // clad in staggered planks of timber-look panels in tans, browns and greys, with ribbon windows of different
  // lengths; the ground floor set back behind white columns; the top floor of blue glass in a white grid under a
  // floating white roof frame over its west end (the lettering and signs left out).
  {
    id: 'w298260318', name: 'Ridge Hospital, Greater Accra Regional Hospital', floors: 4, groundH: 4.8, floorH: 3.9,
    ground: { colonnade: { inset: 2.8, module: 7.2, colW: 0.6, colour: '#f2f2ef' } },
    skin: [
      { floors: [3, 3], skin: { kind: 'curtain', module: 1.5, mullion: '#eceded', mullionW: 0.12, glass: { tint: '#3f6c9a', refl: 0.5 } } },
      { floors: [1, 2], skin: { kind: 'mosaic', module: 6.0, rows: 5, stagger: true, finish: 'acp',
        colours: ['#b88a5e', '#8a6446', '#cfb08a', '#a07a58', '#7d7b78', '#c4a27a', '#9a8f84'],
        windows: { every: 2, stagger: true, w: 5.6, h: 1.6, sill: 1.0, frame: '#e9eaea', glass: { tint: '#3d5a6c', refl: 0.5 } } } },
    ],
    // the floating white roof frame over the west end is left out: as a canopy it covered the whole block
    roof: { parapet: 1.0, coping: '#f2f2ef' },
  },
];

const area: HeroArea = { id: 'circle', name: 'Kwame Nkrumah Circle, Adabraka, Asylum Down', bounds: [-560, -5980, 2500, -3420], specs };
export default area;
