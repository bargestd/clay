// The substation at Tabora No. 2 as it stands ("Station 'S' Kwashieman, ECG 33/11 kV substation" on its sign), between Flower
// Street and Nii Amarkai Street: 5.60507, -0.26085. Measured off a straightened satellite view with a metre grid and nine Street
// View pictures (docs/research/power-grid, 27 Dec 2026). What is written here is in the measured frame: metres from that point, U
// towards Flower Street (47.5 degrees counterclockwise from east), V to its left; `L` puts it in the yard's own, whose busbars run along V.
import { packLook } from '../kit/gateLook';
import { WALL_MAT } from '../../gen/wallStyles';
import type { Bounds, Pt, Yard } from './doc';

export const TABORA = { lat: 5.60507, lon: -0.26085, turn_deg: 137.5 };
const L = (U: number, V: number): Pt => [+(V - 3.8).toFixed(2), +(-U - 2).toFixed(2)];
/** a place of the measured frame on the map, for a yard whose `at` is this one's middle of the busbars */
export const onMap = (at: Pt, U: number, V: number): Pt => { const [u, v] = L(U, V), a = (TABORA.turn_deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return [at[0] + c * u - s * v, at[1] + s * u + c * v]; };
/** the towers whose wires go underground here: outside the Flower Street gate, and inside the west corner */
export const TABORA_TOWERS: { flower: Pt; west: Pt } = { flower: [46.8, 0.5], west: [-38.7, 13] };

// (a wall's colour is linear bytes, a gate's paint sRGB: as the game keeps them)
const CREAM = '#b87a42', PLAIN = '#9b8b74', GREY = '#4e3e34', RAIL = '#1d0e09', BROWN = '#4a2a20';
const wall = (pts: Pt[], h: number, mat: number, colour: string, o: object = {}) => ({ pts, h, mat, colour, ...o });
const bounds: Bounds = {
  walls: [
    { ...wall([L(-45, 20.5), L(9, 20.3), L(27, 18.8)], 2.3, WALL_MAT.render, PLAIN), name: 'Wall to the neighbours' },
    { ...wall([L(27, 18.8), L(43, 3.2)], 2.4, WALL_MAT.panel, CREAM), name: 'Flower Street wall' },
    { ...wall([L(43, 3.2), L(43, -4)], 2.1, WALL_MAT.barrier, RAIL, { plinth: 0.6 }), name: 'Railing' },
    { ...wall([L(43, -4), L(43, -11.4)], 2.2, WALL_MAT.panel, CREAM, { piers: false }), name: 'Gate piers' },
    { ...wall([L(43, -11.4), L(42.6, -16)], 2.1, WALL_MAT.barrier, RAIL, { plinth: 0.6 }), name: 'Railing by the gatehouse' },
    { ...wall([L(42.6, -16), L(30, -15.8), L(29, -13.5), L(16, -12.5), L(-33, -9.6), L(-35, -9)], 2.3, WALL_MAT.panel, CREAM), name: 'Wall to the school' },
    { ...wall([L(-35, -9), L(-40, -1.5), L(-43.5, 8), L(-45, 20.5)], 2.5, WALL_MAT.render, GREY, { piers: false }), name: 'Nii Amarkai Street wall' },
    { ...wall([L(11.3, 17.5), L(10.3, -12)], 1.1, WALL_MAT.render, PLAIN, { piers: false }), name: 'Low wall along the switchyard' },
    { ...wall([L(35.8, 7), L(35.2, -4)], 0.6, WALL_MAT.render, PLAIN, { piers: false }), name: 'Kerb wall by the transformers' },
  ],
  gates: [
    { at: L(43, -7), out_deg: -90, w: 4.6, h: 1.95, look: packLook({ body: 11, top: 0, crest: 0, single: false, door: 3, slide: false }), colour: BROWN, name: 'Flower Street gate' },
    { at: L(-37.8, -4.8), out_deg: 123.7, w: 5.6, h: 2.4, look: packLook({ body: 10, top: 0, crest: 0, single: false, door: 4, slide: false }), colour: BROWN, name: 'Nii Amarkai Street gate' },
  ],
};
const [bu, bv] = L(-26, 9), [gu, gv] = L(39.6, -11.6), [hu, hv] = L(9.5, 2.5), [px, py] = L(26.75, 10);
export const taboraYard = (at: Pt): Partial<Yard> & { at: Pt } => ({
  name: "Tabora No. 2, Station 'S' Kwashieman", at, turn_deg: TABORA.turn_deg, kv: 33, layout: 'sides', lines: 8, transformers: 2, transformer: 'small', cables: true,
  pen_at: [px, +(py + 26).toFixed(2)], pen_turn_deg: 62.5, building: 'left', building_m: [18, 10.6], own: { 14: { right: bu, forward: +(bv - 22.3).toFixed(2), turn_deg: -4.3 } },
  added: [{ gear: 22, right: gu, forward: gv, turn_deg: 0 }, { gear: 14, right: hu, forward: hv, turn_deg: 45 }, { gear: 24, right: L(18, -9)[0], forward: L(18, -9)[1], turn_deg: 0 }, { gear: 24, right: L(37, 1)[0], forward: L(37, 1)[1], turn_deg: 90 }],
  bounds, ground: 'gravel', age: 0.45,
});
