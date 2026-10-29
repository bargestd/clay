// The car editor's pick icons (Kobina, 22 Oct 2026: "change the Triangle/Piece/Part buttons to icons buttons ... make
// SVGs from the attached images"): what a click takes. The car is traced from his reference drawing (an estate in side
// view, outline): its body's outer line, the two wheels, the window glass and the front door. Part: the outline with the
// door filled; Piece: with the glass filled; Triangle: a square cut by its diagonal into two, one filled. The fills are
// the accent; the lines are the text's colour (currentColor), a pixel and a half whatever the size. Wheel (24 Oct 2026, for
// "select the wheels to move them"): the outline with the wheels filled.
import type { ReactNode } from 'react';

export type PickKind = 'triangle' | 'piece' | 'part' | 'wheel';

/** the traced car: its box (units: a tenth of the drawing's pixels), body, wheels (x, y, r), glass and front door */
const CAR = {
  w: 52.0, h: 18.7,
  body: 'M0.4 11.3C0.54 10.79 1.01 9.52 1.3 9.1C1.59 8.68 1.3 8.85 2.3 8.5C3.31 8.15 6.25 7.22 8 6.8C9.75 6.38 12.65 6.08 14 5.7C15.35 5.33 16.04 4.83 17 4.3C17.96 3.77 19.49 2.68 20.4 2.2C21.32 1.72 22.08 1.36 23.1 1.1C24.12 0.84 25.69 0.6 27.2 0.5C28.72 0.39 31.3 0.33 33.2 0.4C35.11 0.48 37.92 0.76 39.9 1C41.88 1.24 45.4 1.71 46.4 2C47.41 2.29 46.52 2.72 46.6 2.9C46.68 3.08 46.41 2.87 46.9 3.2C47.4 3.53 49.3 4.67 49.9 5.1C50.5 5.54 50.72 5.4 50.9 6.1C51.08 6.81 51 8.74 51.1 9.8C51.2 10.87 51.57 12.59 51.6 13.2C51.63 13.82 51.53 13.63 51.3 13.9C51.08 14.17 50.8 14.79 50.1 15C49.4 15.21 47.23 15.33 46.6 15.3C45.97 15.27 46.13 15.16 45.9 14.8C45.68 14.44 45.4 13.39 45.1 12.9C44.8 12.41 44.29 11.8 43.9 11.5C43.51 11.2 42.97 11.01 42.5 10.9C42.03 10.79 41.33 10.73 40.8 10.8C40.28 10.88 39.41 11.18 39 11.4C38.59 11.62 38.38 11.78 38.1 12.3C37.82 12.83 37.36 14.38 37.1 14.9C36.84 15.43 37.1 15.62 36.4 15.8C35.7 15.98 35.66 16.04 32.4 16.1C29.14 16.16 17.45 16.26 14.7 16.2C11.96 16.14 14.31 16.24 14.1 15.7C13.89 15.16 13.57 13.23 13.3 12.6C13.03 11.97 12.62 11.74 12.3 11.5C11.99 11.26 11.71 11.11 11.2 11C10.69 10.89 9.46 10.76 8.9 10.8C8.35 10.85 7.84 11.11 7.5 11.3C7.16 11.5 6.89 11.67 6.6 12.1C6.32 12.54 5.77 13.62 5.6 14.2C5.44 14.79 5.54 15.69 5.5 16C5.46 16.32 5.42 16.25 5.3 16.3C5.18 16.35 5.2 16.38 4.7 16.3C4.21 16.23 2.6 15.98 2 15.8C1.4 15.62 0.88 15.43 0.7 15.1C0.52 14.77 0.85 13.99 0.8 13.6C0.76 13.21 0.46 12.85 0.4 12.5C0.34 12.15 0.27 11.81 0.4 11.3Z',
  wheels: [[9.75, 14.52, 3.5], [41.46, 14.51, 3.5]] as const,
  glass: [
    'M16.2 6.7C16.26 6.63 16.57 6.3 16.7 6.2C16.83 6.1 17.11 5.92 17.3 5.8C17.49 5.68 18.1 5.32 18.3 5.2C18.5 5.08 18.79 4.92 19 4.8C19.21 4.68 19.82 4.35 20.1 4.2C20.38 4.05 21.11 3.65 21.4 3.5C21.69 3.35 22.38 3.01 22.6 2.9C22.82 2.8 23.15 2.66 23.3 2.6C23.45 2.54 23.74 2.45 23.9 2.4C24.06 2.35 24.55 2.24 24.7 2.2C24.85 2.17 25.07 2.12 25.2 2.1C25.33 2.08 25.57 2.04 25.8 2C26.03 1.97 27.01 1.82 27.2 1.8C27.39 1.78 27.34 1.77 27.4 1.8C27.46 1.83 27.67 2.01 27.7 2.1C27.74 2.19 27.78 2.13 27.7 2.6C27.62 3.07 27.13 5.65 27 6.1C26.87 6.56 26.75 6.44 26.6 6.5C26.45 6.56 26.38 6.55 25.7 6.6C25.02 6.65 21.85 6.84 20.8 6.9C19.75 6.96 17.2 7.08 16.7 7.1C16.2 7.12 16.56 7.14 16.5 7.1C16.44 7.07 16.23 6.85 16.2 6.8C16.16 6.75 16.14 6.77 16.2 6.7Z',
    'M29.3 5.2C29.31 4.77 29.34 2.72 29.4 2.3C29.46 1.88 29.53 1.68 29.8 1.6C30.07 1.52 30.98 1.55 31.7 1.6C32.42 1.65 35.31 1.72 36 2C36.69 2.28 37.41 3.57 37.6 4C37.79 4.43 37.63 5.47 37.6 5.7C37.57 5.93 38.23 5.93 37.3 6C36.37 6.07 30.53 6.3 29.6 6.3C28.67 6.3 29.34 6.13 29.3 6C29.27 5.87 29.29 5.63 29.3 5.2Z',
    'M38.7 2.6C38.43 2.18 38.93 2.34 39 2.3C39.07 2.27 38.79 2.24 39.3 2.3C39.81 2.36 42.76 2.66 43.4 2.8C44.04 2.94 44.52 3.3 44.8 3.5C45.08 3.7 45.67 4.33 45.8 4.5C45.93 4.67 45.97 4.87 45.9 5C45.83 5.13 45.33 5.52 45.2 5.6C45.07 5.68 45.26 5.67 44.8 5.7C44.35 5.74 42.01 6.26 41.3 5.9C40.59 5.54 38.97 3.02 38.7 2.6Z',
  ],
  door: 'M14.8 8.7C14.93 8.25 14.17 7.32 15.9 7C17.63 6.68 26.17 6.35 27.8 6.3C29.43 6.25 28.1 6.43 28.1 6.6C28.1 6.77 27.83 6.4 27.8 7.6C27.77 8.8 27.93 14.49 27.9 15.6C27.87 16.71 29.13 15.85 27.6 15.9C26.07 15.95 17.95 16.04 16.4 16C14.85 15.96 16.12 15.92 16 15.6C15.88 15.28 15.65 14.29 15.5 13.6C15.35 12.91 14.99 11.05 14.9 10.4C14.81 9.75 14.67 9.15 14.8 8.7Z',
};

const line = { vectorEffect: 'non-scaling-stroke' as const };

function Car({ fill, width }: { fill: 'door' | 'glass' | 'wheels'; width: number }) {
  return (
    <svg width={width} height={(width * CAR.h) / CAR.w} viewBox={`0 0 ${CAR.w} ${CAR.h}`} fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {fill === 'door' && <path d={CAR.door} fill="var(--accent)" stroke="none" />}
      {fill === 'glass' && CAR.glass.map((g) => <path key={g} d={g} fill="var(--accent)" stroke="none" />)}
      {CAR.glass.map((g) => <path key={g} d={g} strokeWidth={1} opacity={0.9} {...line} />)}
      <path d={CAR.body} strokeWidth={1.5} {...line} />
      {CAR.wheels.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} strokeWidth={1.5} fill={fill === 'wheels' ? 'var(--accent)' : 'none'} {...line} />)}
    </svg>
  );
}

function Triangle({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinejoin="round" aria-hidden="true">
      {/* (the upper triangle, its corners rounded as the square's are) */}
      <path d="M5.44 18.56A1.5 1.5 0 0 1 5 17.5V6.5A1.5 1.5 0 0 1 6.5 5H17.5A1.5 1.5 0 0 1 18.56 5.44Z" fill="var(--accent)" stroke="none" />
      <rect x={5} y={5} width={14} height={14} rx={1.5} strokeWidth={1.5} {...line} />
      <path d="M5.44 18.56L18.56 5.44" strokeWidth={1.5} {...line} />
    </svg>
  );
}

/** the icon for what a click takes; `size`: the triangle's square, the cars as wide as {40 / 18} of it */
export function PickIcon({ kind, size = 18 }: { kind: PickKind; size?: number }): ReactNode {
  return kind === 'triangle' ? <Triangle size={size} /> : <Car fill={kind === 'part' ? 'door' : kind === 'wheel' ? 'wheels' : 'glass'} width={(size * 40) / 18} />;
}
