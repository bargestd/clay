// The lights playground's test room (`?set=room`; docs/research/room-light, Kobina 27 Dec 2026: "take all six recommendations and start building the
// test room"): a sitting room, 4 by 5 by 2.8 m, and a small one beside it through a door, as in the research page's sums, shut off from the sky but
// for a louvred window that can be blocked. Map axes in (east, north, up), three's out.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoomDoc } from '../render/lights/bounce';
import type { Vec3 } from '../render/lights/doc';
import { box, pole, surface, type Compound } from './lightsSet';

/** paints as they give light back (docs/research/room-light/reports/real-rooms.md section 4), linear */
export const PAINTS: Record<string, { label: string; rgb: Vec3 }> = {
  cream: { label: 'Cream', rgb: [0.8, 0.72, 0.5] }, white: { label: 'White', rgb: [0.8, 0.8, 0.78] }, blue: { label: 'Blue', rgb: [0.18, 0.38, 0.6] }, green: { label: 'Green', rgb: [0.25, 0.5, 0.28] },
  pink: { label: 'Pink', rgb: [0.75, 0.42, 0.45] }, render: { label: 'Bare render', rgb: [0.27, 0.25, 0.2] },
};
export const FLOORS: Record<string, { label: string; rgb: Vec3 }> = { terrazzo: { label: 'Pale tile', rgb: [0.56, 0.54, 0.48] }, red: { label: 'Red oxide', rgb: [0.3, 0.06, 0.04] }, cement: { label: 'Cement', rgb: [0.25, 0.24, 0.21] } };
/** the lamps to try on the big room's ceiling */
export const TRIES: Record<string, { label: string; kind: string; drop: number }> = {
  recessed: { label: 'Set into the ceiling', kind: 'recessed_round', drop: 0 }, bulb: { label: 'Bulb on a cord', kind: 'compact_fluorescent', drop: 0 }, tube: { label: 'Tube on the ceiling', kind: 'porch_tube', drop: 0 },
  flat: { label: 'Flat round lamp', kind: 'flat_round', drop: 0 }, globe: { label: 'Globe pendant', kind: 'globe_pendant', drop: 0 },
};
/** the rooms, wall to wall */
export const UP = 2.8, A: [Vec3, Vec3] = [[0, 0, 0], [4, 5, UP]], B: [Vec3, Vec3] = [[4.12, 0, 0], [6.2, 5, UP]];
export const ROOMS: RoomDoc[] = [{ id: 'room-1', name: 'Sitting room', low_m: A[0], high_m: A[1], strength: 1 }, { id: 'room-2', name: 'Small room', low_m: B[0], high_m: B[1], strength: 1 }];

export interface TestRoom extends Compound {
  paint(where: 'walls' | 'walls2' | 'floor', rgb: Vec3): void;
  /** 0 open to 1 shut */
  setDoor(v: number): void;
  blind(shut: boolean): void;
  /** the near wall and the ceiling out of the way, to look in from outside (they still hold the light in) */
  cut(on: boolean): void;
}

export function testRoom(): TestRoom {
  const group = new THREE.Group(), fixed: THREE.Object3D[] = [], T = 0.15, D: [number, number] = [2.9, 3.8], DH = 2.1, W: [number, number, number, number] = [1.3, 2.7, 0.9, 2.1];
  const add = (m: THREE.Material, parts: THREE.BufferGeometry[], fix = false): THREE.Mesh => {
    const g = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)).map((p) => { p.deleteAttribute('uv'); return p; }))!, mesh = new THREE.Mesh(g, m);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    if (fix) fixed.push(mesh);
    return mesh;
  };
  const b = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.BufferGeometry => box((x0 + x1) / 2, (y0 + y1) / 2, z0, x1 - x0, y1 - y0, z1 - z0);
  const paint = (c: Vec3, r = 0.75): THREE.MeshStandardMaterial => { const m = surface('paint', 0xffffff, r); m.color.setRGB(...c); return m; };
  const walls = paint(PAINTS.cream.rgb), walls2 = paint(PAINTS.cream.rgb), white = paint([0.78, 0.78, 0.76]), out = paint([0.45, 0.42, 0.36], 0.9), floor = surface('tiles', 0xffffff, 0.22);
  floor.color.setRGB(...FLOORS.terrazzo.rgb);
  const ground = add(surface('dirt', 0x8a5a3c), [new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2).translate(3, -0.14, -2.5)], true);
  add(floor, [b(-T, 6.2 + T, -T, 5 + T, -0.12, 0)], true);
  const roof = add(white, [b(0, 6.2, 0, 5, UP, UP + 0.02)], true), slab = add(out, [b(-T - 0.2, 6.2 + T + 0.2, -T - 0.2, 5 + T + 0.2, UP + 0.02, UP + 0.16)]);
  // each wall's inside is its room's paint, its outside the render's: two skins with the wall's own thickness between
  const S = 0.03, [w0, w1, wz, wt] = W;
  add(walls, [b(0, S, 0, 5, 0, UP), b(0, w0, 5 - S, 5, 0, UP), b(w1, 4, 5 - S, 5, 0, UP), b(w0, w1, 5 - S, 5, 0, wz), b(w0, w1, 5 - S, 5, wt, UP), b(4 - S, 4.06, 0, D[0], 0, UP), b(4 - S, 4.06, D[1], 5, 0, UP), b(4 - S, 4.06, D[0], D[1], DH, UP)], true);
  add(walls2, [b(6.2 - S, 6.2, 0, 5, 0, UP), b(4.12, 6.2, 5 - S, 5, 0, UP), b(4.06, 4.12, 0, D[0], 0, UP), b(4.06, 4.12, D[1], 5, 0, UP), b(4.06, 4.12, D[0], D[1], DH, UP)], true);
  const near = [add(walls, [b(0, 4, 0, S, 0, UP)], true), add(walls2, [b(4.12, 6.2, 0, S, 0, UP)], true)];
  add(out, [b(-T, 0, -T, 5 + T, -0.12, UP), b(6.2, 6.2 + T, -T, 5 + T, -0.12, UP), b(-T, w0, 5, 5 + T, 0, UP), b(w1, 6.2 + T, 5, 5 + T, 0, UP), b(w0, w1, 5, 5 + T, 0, wz), b(w0, w1, 5, 5 + T, wt, UP)], true);
  near.push(add(out, [b(-T, 6.2 + T, -T, 0, -0.12, UP)], true));
  // the skirting, the door's frame and its leaf, the window's frame, bars, louvres and the board that blocks it
  const wood = surface('plain', 0x6b4427, 0.5), dark = surface('plain', 0x2b1a10, 0.45), steel = surface('metal', 0xd9d9d4, 0.4, 0.5), sk = 0.012;
  add(wood, [b(S, S + sk, S, 5 - S, 0, 0.1), b(S, 4 - S, 5 - S - sk, 5 - S, 0, 0.1), b(4 - S - sk, 4 - S, S, D[0] - 0.06, 0, 0.1), b(4 - S - sk, 4 - S, D[1] + 0.06, 5 - S, 0, 0.1),
    b(3.95, 4.14, D[0] - 0.06, D[0] + 0.012, 0, DH + 0.06), b(3.95, 4.14, D[1] - 0.012, D[1] + 0.06, 0, DH + 0.06), b(3.95, 4.14, D[0] + 0.012, D[1] - 0.012, DH - 0.012, DH + 0.06)]);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(D[1] - D[0] - 0.03, DH - 0.024, 0.04).translate((D[1] - D[0]) / 2, (DH - 0.02) / 2, 0), surface('plain', 0x8a5a33, 0.42));
  leaf.castShadow = leaf.receiveShadow = true;
  const turned = (v: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(((90 - 100 * (1 - v)) * Math.PI) / 180 ).setPosition(4.1, 0.005, -D[0]);
  leaf.matrixAutoUpdate = false;
  leaf.userData.doorAt = [turned(0), turned(1)];
  group.add(leaf);
  add(surface('metal', 0xb8bcc0, 0.25, 0.9), [b(w0 - 0.04, w0, 5 - S - 0.02, 5 + 0.05, wz, wt), b(w1, w1 + 0.04, 5 - S - 0.02, 5 + 0.05, wz, wt), b(w0 - 0.04, w1 + 0.04, 5 - S - 0.02, 5 + 0.05, wt, wt + 0.04), b(w0 - 0.04, w1 + 0.04, 5 - S - 0.02, 5 + 0.05, wz - 0.04, wz)]);
  add(steel, Array.from({ length: 9 }, (_, i) => pole([w0 + 0.14 * (i + 1), 5 + 0.1, wz], [w0 + 0.14 * (i + 1), 5 + 0.1, wt], 0.007, 0.007, 8)));
  add(surface('plain', 0x9fb4b0, 0.12), Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(w1 - w0, 0.005, 0.1).rotateX(0.6).translate((w0 + w1) / 2, wz + 0.05 + i * 0.1, -(5 + 0.02))));
  const board = add(dark, [b(w0, w1, 5 + 0.11, 5 + 0.13, wz, wt)]);
  // the furniture: a sofa and its table, a cupboard against the wall, a fridge, two chairs; a bed and a stool in the small room
  const cloth = surface('paint', 0x5d2430, 0.95), legs = (x: number, y: number, w: number, d: number, h: number, t = 0.05): THREE.BufferGeometry[] => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([i, j]) => box(x + i * (w / 2 - t), y + j * (d / 2 - t), 0, t, t, h));
  add(cloth, [b(0.1, 0.95, 1.2, 3.2, 0.12, 0.42), b(0.1, 0.34, 1.2, 3.2, 0.42, 0.86), b(0.1, 0.95, 1.2, 1.4, 0.42, 0.62), b(0.1, 0.95, 3.0, 3.2, 0.42, 0.62)]);
  add(surface('paint', 0xc9a24a, 0.95), [box(0.42, 1.65, 0.43, 0.13, 0.4, 0.38, 12), box(0.42, 2.78, 0.43, 0.13, 0.4, 0.38, -10)]);
  add(wood, [b(1.55, 2.25, 1.7, 2.8, 0.42, 0.46), ...legs(1.9, 2.25, 0.7, 1.1, 0.42)]);
  add(dark, [b(1.0, 2.2, 0.06, 0.5, 0, 0.55), b(1.15, 2.05, 0.2, 0.24, 0.62, 1.16)]);
  add(surface('plain', 0xe9e6df, 0.3), [b(3.3, 3.92, 0.1, 0.72, 0.03, 1.7)]);
  add(wood, [b(3.42, 3.94, 1.5, 2.6, 0, 1.95)]);
  add(steel, [pole([3.4, 2.02, 0.9], [3.4, 2.02, 1.1], 0.008, 0.008, 8), pole([3.4, 2.08, 0.9], [3.4, 2.08, 1.1], 0.008, 0.008, 8)]);
  add(surface('plain', 0xe9e6df, 0.35), [box(2.7, 4.0, 0.42, 0.44, 0.44, 0.035, 20), box(2.78, 4.2, 0.44, 0.44, 0.03, 0.45, 20), ...[[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].map(([x, y]) => box(2.7 + x, 4.0 + y, 0, 0.035, 0.035, 0.42))]);
  add(surface('paint', 0xb7b2a6, 0.95), [b(4.7, 6.12, 0.1, 2.05, 0.28, 0.5), box(5.45, 0.36, 0.5, 0.7, 0.4, 0.1)]);
  add(wood, [b(4.68, 6.14, 0.06, 2.1, 0.12, 0.28), b(4.68, 6.14, 0.04, 0.09, 0, 0.95)]);
  add(surface('plain', 0x1c57b8, 0.3), [pole([5.8, 4.5, 0], [5.8, 4.5, 0.62], 0.2, 0.22, 32)]);
  // (things of plain colour, to see what the walls do to them)
  add(surface('plain', 0xf2f0ea, 0.4), [new THREE.SphereGeometry(0.12, 40, 24).translate(1.9, 0.58, -2.5)]);
  add(surface('plain', 0xc4c8cc, 0.15, 1), [new THREE.SphereGeometry(0.1, 40, 24).translate(1.86, 0.56, -2.08)]);
  const hide = [roof, slab, ...near];
  const door = (v: number): void => { leaf.matrix.copy(turned(v)); leaf.matrixWorldNeedsUpdate = true; };
  door(0);
  return { group, fixed, ground: [ground], person: { at: [2.9, 2.9, 0], faces: 200 },
    paint: (w, c) => { (w === 'walls' ? walls : w === 'walls2' ? walls2 : floor).color.setRGB(...c); }, setDoor: door, blind: (on) => { board.visible = on; },
    // (their back faces alone: seen from inside they are there, from outside they are not)
    cut: (on) => { for (const m of hide) m.layers.set(on ? 5 : 0); } };
}
