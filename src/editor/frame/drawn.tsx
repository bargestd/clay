// The frame's drawn icons: those of ./glyphs.ts that take more than one line, a filled piece or a colour (Kobina, 31 Dec
// 2026: "these icons should go into our icons library for use across board ... ours should have its own unique classy
// character"). One family: a 24 grid, thin lines of 1.15 with round ends, square corners on what is made (a picture, a panel),
// and at most one thing in colour: what the icon is about. The people's and the pack's are drawn after the pictures he
// gave (the frame off the rig, the hand's and the foot's outlines joined up, the cog small over the box). Registered as
// `g:<name>` with the glyphs (./icons.tsx).
import type { IconProps } from '@sculptor/ui/icons';
import type { ReactNode } from 'react';

/** a line, or a piece of its own: filled, in a colour, at a width of its own, fainter */
export type Layer = string | { d: string; fill?: string; line?: string | null; w?: number; o?: number };

/** the layers as an svg's insides */
export const layers = (list: readonly Layer[]): ReactNode => list.map((l, i) => (typeof l === 'string' ? <path key={i} d={l} />
  : <path key={i} d={l.d} fill={l.fill ?? 'none'} stroke={l.line === null ? 'none' : l.line} strokeWidth={l.w} opacity={l.o} />));

export const drawn = (list: readonly Layer[], box = '0 0 24 24', line = 1.15) => function Drawn({ size = 16, color = 'currentColor', className }: IconProps) {
  // (its own line whatever the caller asks: the family's)
  const [, , w, h] = box.split(' ').map(Number);
  return <svg className={className} width={w === h ? size : (Number(size) * w) / h} height={size} viewBox={box} fill="none" stroke={color} strokeWidth={line} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{layers(list)}</svg>;
};

/** a round dot as a path */
const dot = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0z`;
const solid = (d: string, fill = 'currentColor'): Layer => ({ d, fill, line: null });
const A = 'var(--accent, #ff8a2a)';

/** the cog over the pack: a ring and its six teeth */
const cog = (x: number, y: number, r: number, t: number) => Array.from({ length: 6 }, (_, k) => {
  const a = (k * Math.PI) / 3 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a), n = (v: number) => v.toFixed(2);
  return `M${n(x + c * r)} ${n(y + s * r)}L${n(x + c * t)} ${n(y + s * t)}`;
}).join('') + dot(x, y, r);

/** the parts' own colours (src/editor/vehiclePreview.ts PARTS): glass, paint, chrome, trim */
const GLASS = '#36d6e7', PAINT = '#4f8ef7', LAMP = '#fff0a0';

/** the car from above, its nose up: what the panels' icons share */
const TOP = 'M8 5.5C8.3 3.3 9.5 2.5 12 2.5S15.7 3.3 16 5.5L16.5 9V19C16.3 21 15 21.5 12 21.5S7.7 21 7.5 19V9z';
const BONNET = 'M8 5.5C8.3 3.3 9.5 2.5 12 2.5S15.7 3.3 16 5.5L16.4 8.5Q12 6.8 7.6 8.5z';
const BOOT = 'M7.5 17.8Q12 19.2 16.5 17.8V19C16.3 21 15 21.5 12 21.5S7.7 21 7.5 19z';
const DOORS = 'M7.5 9.8 2.5 12.3M16.5 9.8 21.5 12.3', DOORS2 = 'M7.5 14 2.5 16.5M16.5 14 21.5 16.5';
const ROOF = 'M9.3 11.2Q12 10.3 14.7 11.2V16.2Q12 17 9.3 16.2z';

/** a panel's icon in its colour: the car from above, that panel drawn in it (by its id: src/editor/carPanels.ts; 0 the body) */
export function panelLayers(id: number, colour: string): Layer[] {
  const car: Layer = { d: TOP, o: .6, w: 1.05 }, on = (d: string): Layer => ({ d, line: colour, w: 1.7 }), full = (d: string): Layer => ({ d, fill: colour, line: colour, w: 1.05 });
  switch (id) {
    case 3: return [car, full(BONNET)];
    case 5: return [car, full(BOOT)];
    case 1: return [car, on('M7.5 9.5 2.5 12.5M16.5 9.5 21.5 12.5')];
    case 2: return [car, on('M7.5 13.5 2.5 16.5M16.5 13.5 21.5 16.5')];
    case 6: return [{ d: 'M8 7 7.5 9V19C7.7 21 9 21.5 12 21.5S16.3 21 16.5 19V9L16 7', o: .6, w: 1.05 }, on('M7 5C7.6 3 9.2 2.2 12 2.2S16.4 3 17 5')];
    case 7: return [{ d: 'M7.5 17V9L8 5.5C8.3 3.3 9.5 2.5 12 2.5S15.7 3.3 16 5.5L16.5 9V17', o: .6, w: 1.05 }, on('M7 19C7.6 21 9.2 21.8 12 21.8S16.4 21 17 19')];
    case 8: return [car, on('M6.5 9.3 3.8 8.3M17.5 9.3 20.2 8.3')];
    default: return [{ d: TOP, fill: colour, w: 1.05 }, { d: ROOF, w: 1.05, o: .6 }];
  }
}

export const DRAWN: Record<string, readonly Layer[]> = {
  // ---- how a car, or any model, is shown
  // (as the game draws it: from the front, its lamps lit)
  carfinish: [solid('M3.6 13.2H7.6L6.8 16H3.6zM20.4 13.2H16.4L17.2 16H20.4z', LAMP), 'M5.5 10.5 7.3 5.4Q7.6 4.5 8.6 4.5H15.4Q16.4 4.5 16.7 5.4L18.5 10.5M3 18V13Q3 10.5 5.5 10.5H18.5Q21 10.5 21 13V18zM4.8 18V20.5H7.3V18M16.7 18V20.5H19.2V18M10 15.2H14'],
  // (its parts: a door in the parts' colours)
  cardoor: [solid('M7.2 11 11.3 5.8H17.2V11z', GLASS), solid('M4.5 13H19.5V17.5H4.5z', PAINT), 'M4.5 20.5V11.3L9.9 4.3Q10.6 3.5 11.6 3.5H19.5V20.5zM7.2 11 11.3 5.8H17.2V11zM14 14.5H16.8'],
  // (its panels: from above, what opens open, each in its colour)
  carpanels: [solid(BONNET, '#3e7bfa'), solid(BOOT, '#30a46c'), TOP, { d: DOORS, line: '#e5484d', w: 1.15 }, { d: DOORS2, line: '#f5a524', w: 1.5 }],
  mesh: ['M3.5 3.5H20.5V20.5H3.5zM12 8.2 16.4 15H7.6z', { d: 'M3.5 3.5 12 8.2 20.5 3.5M12 3.5V8.2M3.5 3.5 7.6 15 3.5 20.5M20.5 3.5 16.4 15 20.5 20.5M3.5 12 7.6 15 12 20.5 16.4 15 20.5 12', w: .85 }],
  seethrough: ['M3.5 3.5H20.5V20.5zM13.3 13.3 17 10.5 20.5 13.2', dot(14.6, 7.2, 1.4), 'M3.5 8 16 20.5M3.5 12.4 11.6 20.5M3.5 16.8 7.2 20.5'],
  packpreview: [cog(9.4, 5.2, 1.9, 3.4), 'M14.2 3.8Q17 4.3 17 8.6M15.1 6.9 17 8.8 18.9 6.9', 'M6 12H18L19 15H5zM6 12 2.8 14M18 12 21.2 14M6 15V21.5H18V15M13.5 18.7H15.5'],
  // ---- the Blocks window's: the ground map (folded in three), a block taken out, whose it is
  groundmap: ['M3.5 6 9 3.5 15 6 20.5 3.5V18L15 20.5 9 18 3.5 20.5z', { d: 'M9 3.5V18M15 6V20.5', w: .85 }],
  blockout: ['M4.5 8V4.5H8M11 4.5H13M16 4.5H19.5V8M19.5 11V13M19.5 16V19.5H16M13 19.5H11M8 19.5H4.5V16M4.5 13V11', 'M8.5 12H15.5'],
  blockmine: ['M4.5 19.5V4.5H19.5V19.5z', 'M9 19.5V7.5L15.5 9.8 9 12.2'],
  // ---- the windows' own
  // (Properties, and an editor's own Edit tab: a control panel of two lines, a knob on each. Kobina, 31 Dec 2026)
  props: ['M3 7.5H12.3M17.7 7.5H21M3 16.5H6.3M11.7 16.5H21', dot(15, 7.5, 2.7), dot(9, 16.5, 2.7)],
  // (the view brought onto the thing: a picture's four corners, the thing in the middle)
  frame: ['M3.5 8V3.5H8M16 3.5H20.5V8M20.5 16V20.5H16M8 20.5H3.5V16', 'M8.5 8.5H15.5V15.5H8.5z'],
  // ---- a person's
  rig: [{ d: 'M12 5.5V13.2M12 8 7.7 9.5 3.8 12.7M12 8 16.3 9.5 20.2 12.7M12 13.2 8.2 17V21.3M12 13.2 15.8 17V21.3', w: 1 }, solid(dot(12, 3.4, 1.8)), ...[[12, 8], [7.7, 9.5], [16.3, 9.5], [3.8, 12.7], [20.2, 12.7], [12, 13.2], [8.2, 17], [15.8, 17], [8.2, 21.3], [15.8, 21.3]].map(([x, y]) => solid(dot(x, y, 1.15)))],
  pose: [dot(16.3, 7.3, 2), 'M22 11.6H15.2Q13.6 11.6 12.7 10.6L7 2.8 3.2 8.2 8 14.5V21.5H10.8M8 14.5Q12.5 14.5 15.2 11.6'],
  hand: [{ d: 'M2.3 8.7C6 9.3 11 8.5 15 6.7L19 4.9C20.6 4.4 21 7 19.3 7.8L10.9 12C8.3 13.3 8.3 16.2 10.5 17.4 12.3 18.4 13 19.6 12.7 20.7 12.2 22.3 10.8 21.8 10.5 20.6 10 18.8 6.9 18.7 5.6 16.6 4.7 15.2 3.7 14.7 2.3 14.7', w: 1.15 }, { d: 'M17.3 8.8H20.3C22 8.8 21.6 11.3 19.8 11.3H13.5M17.6 11.4 19.3 12C20.8 12.6 20 14.7 18.3 14.3L12 12.7M16 13.8 17 14.5C18.2 15.6 16.8 17.3 15.2 16.4L12.7 14.9Q10.9 14.5 9.2 15.9', w: 1.1 }],
  foot: ['M2.5 2.5 5.8 8.3 4.3 10.5C2.7 12.9 3.6 14.5 5.2 15.3L12.2 19C12.3 20.9 14.1 21 14.6 19.9 14.9 21.5 16.8 21.5 17.2 20.3 18.3 21.6 20.5 21.7 21.5 20.4 22.3 19.2 21.5 18.3 20.7 17.9 18.2 16.7 16.6 14.7 15.5 12.8L9.8 2.5M14.6 19.9V18.4M17.2 20.3V18.7M7.9 8.5Q7 10 8.2 11.5'],
  motion: ['M12 2V22M12 2.6A2.8 2.8 0 0 0 12 8.2M12 10.8 7.2 12.8 3.6 8.2M12 16 9.5 18 3.5 20.8', 'M13.9 10.6 16 8.6M18 8.4 19.5 9.6M13.9 15.7 15.6 18.9M17.3 19.4 19.5 18.2', dot(17, 7.6, 1.25), dot(20.5, 10.4, 1.25), dot(16.2, 20, 1.25), dot(20.6, 17.6, 1.25)],
  // ---- what a click takes (the car's own four: src/editor/ui/pickIcons.tsx)
  picktri: [solid('M4 20V4H20z', A), 'M4 4H20V20H4zM4 20 20 4'],
  pickjoined: [solid('M4 4H20V20H4z', A), 'M4 4H20V20H4zM4 4 20 20M20 4 4 20'],
  pickobject: [solid('M12 2.5 20.3 7.2V16.8L12 21.5 3.7 16.8V7.2z', A), 'M12 2.5 20.3 7.2V16.8L12 21.5 3.7 16.8V7.2zM3.7 7.2 12 12 20.3 7.2M12 12V21.5'],
  pickface: [solid('M12 2.5 20.3 7.2 12 12 3.7 7.2z', A), 'M12 2.5 20.3 7.2V16.8L12 21.5 3.7 16.8V7.2zM3.7 7.2 12 12 20.3 7.2M12 12V21.5'],
  pickmaterial: [solid('M12 3A9 9 0 0 0 12 21Q6.5 12 12 3z', A), dot(12, 12, 9), 'M12 3Q6.5 12 12 21M12 3Q17.5 12 12 21'],
};
