// What a click takes in the car editor (Kobina, 22 Oct 2026: "change the Triangle/Piece/Part buttons to icons buttons"),
// redrawn on 31 Dec 2026 in the family's thin lines ("good but lack the clean thin lines of the new icon style"): an
// estate in side view, the part of it a click takes in the accent: Part its door, Piece its glass, Wheel its wheels.
// Triangle, and the two for any mesh, joined triangles and a whole object, are the shared library's (../frame/drawn.tsx).
import type { ReactNode } from 'react';
import { DRAWN, drawn, type Layer } from '../frame/drawn';

export type PickKind = 'triangle' | 'joined' | 'object' | 'face' | 'material' | 'piece' | 'part' | 'wheel';

const BODY = 'M10.3 17H26.7M4.7 17H3.8Q2 17 2 15.2V12.8Q2 10.7 4 10.2L12 8.5 17.3 4.7Q18.9 3.5 21 3.5H31.5Q33.3 3.5 34.3 5L36 8.2Q37 9.4 37 11V15Q37 17 35 17H32.3';
const WHEEL = (x: number) => `M${x - 2.8} 17a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0z`;
const GLASS = ['M14.8 8.8 18.6 6.2Q19.3 5.7 20.2 5.7H22.2V8.8z', 'M24.6 5.7H31.2Q32 5.7 32.4 6.4L33.7 8.8H24.6z'];
const DOOR = 'M13.5 9.7H23.4V16.2H15.2Q13.5 14 13.5 9.7z';
const A = 'var(--accent, #ff8a2a)';
const on = (d: string): Layer => ({ d, fill: A, line: null });
const CAR = [BODY, ...GLASS.map((d) => ({ d, w: .8 })), WHEEL(7.5), WHEEL(29.5)];
const CARS = {
  piece: drawn([...GLASS.map(on), ...CAR], '0 0 39 21', 1.05),
  part: drawn([on(DOOR), ...CAR, { d: DOOR, w: .8 }], '0 0 39 21', 1.05),
  wheel: drawn([on(WHEEL(7.5)), on(WHEEL(29.5)), ...CAR], '0 0 39 21', 1.05),
};
const SQUARE = { triangle: drawn(DRAWN.picktri), joined: drawn(DRAWN.pickjoined), object: drawn(DRAWN.pickobject), face: drawn(DRAWN.pickface), material: drawn(DRAWN.pickmaterial) };

/** the icon for what a click takes; `size`: how high */
export function PickIcon({ kind, size = 18 }: { kind: PickKind; size?: number }): ReactNode {
  const I = kind in CARS ? CARS[kind as keyof typeof CARS] : SQUARE[kind as keyof typeof SQUARE];
  return <I size={size} />;
}
