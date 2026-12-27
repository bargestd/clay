// The road signs' faces as they are drawn, in the signs' worker (src/workers/signs.worker.ts): four inks (red, white,
// yellow, black, laid in that order) on the plate's ground colour, each drawn alone on its own canvas and turned into a
// distance layer by wasm/accra-signs face.rs. The designs follow Ghana's signs as photographed (docs/research/road-signs):
// British-pattern circles and triangles; map-type direction boards, white on blue or green, a junction's arms with the
// places written by their ends and the N route on a yellow patch; street names in narrow white capitals on blue.
import type { FixedDesign } from './faces';

export type Ink = 'red' | 'white' | 'yellow' | 'black';
export const INKS: readonly Ink[] = ['red', 'white', 'yellow', 'black'];
type Ctx = OffscreenCanvasRenderingContext2D;
/** four canvases of one size, and the pen for each */
export type Pens = Record<Ink, Ctx>;

/** self-hosted (public/fonts, SIL Open Font Licence): Overpass, drawn from the American highway alphabet Ghana's boards are
 *  lettered in; Archivo Narrow for the street names */
export const BOARD_FONT = 'SignOverpass', NAME_FONT = 'SignArchivoNarrow';

const TAU = Math.PI * 2;
const round = (c: Ctx, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
const poly = (c: Ctx, p: readonly (readonly [number, number])[], r = 0) => {
  c.beginPath();
  if (r <= 0) { p.forEach(([x, y]) => c.lineTo(x, y)); c.closePath(); return; }
  const n = p.length, m = [(p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2];
  c.moveTo(m[0], m[1]);
  for (let i = 0; i < n; i++) c.arcTo(p[i][0], p[i][1], (p[i][0] + p[(i + 1) % n][0]) / 2, (p[i][1] + p[(i + 1) % n][1]) / 2, r);
  c.closePath();
};
/** an outline of width `w` just inside a round rectangle */
const frame = (c: Ctx, x: number, y: number, w: number, h: number, r: number, t: number) => {
  c.beginPath(); c.roundRect(x, y, w, h, r); c.roundRect(x + t, y + t, w - 2 * t, h - 2 * t, Math.max(0, r - t)); c.fill('evenodd');
};
const stroke = (c: Ctx, w: number, cap: CanvasLineCap, ...p: number[]) => {
  c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round'; c.beginPath();
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.stroke();
};
/** an arrow's head: its tip at (x, y), pointing `a` (radians, 0 right, down positive), `l` long and `w` wide */
const head = (c: Ctx, x: number, y: number, a: number, l: number, w: number) => {
  const ux = Math.cos(a), uy = Math.sin(a), bx = x - ux * l, by = y - uy * l;
  c.beginPath(); c.moveTo(x, y); c.lineTo(bx - uy * w / 2, by + ux * w / 2); c.lineTo(bx + uy * w / 2, by - ux * w / 2); c.closePath(); c.fill();
};
const text = (c: Ctx, s: string, x: number, y: number, size: number, font: string, align: CanvasTextAlign, max: number) => {
  c.font = `700 ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'alphabetic';
  c.fillText(s, x, y, max);
};

// ------------------------------------------------------------------ the fixed designs, on a square
/** the warning triangle's white field inside its red border (the plate is the triangle itself: mesh.rs, apex at v 0.06) */
const warnField = (p: Pens, s: number) => {
  const h = 0.866 * s, top = 0.06 * s, cx = s / 2, g = top + h * 2 / 3, k = 0.68;
  const at = (x: number, y: number): [number, number] => [cx + (x - cx) * k, g + (y - g) * k];
  poly(p.white, [at(cx, top), at(s, top + h), at(0, top + h)], s * 0.02); p.white.fill();
};
const walker = (c: Ctx, x: number, y: number, h: number) => {
  // a person walking left, `h` tall, feet at y: head, leaning trunk, a stride, swung arms
  const u = h / 10;
  c.beginPath(); c.arc(x - 0.2 * u, y - 9 * u, 1.0 * u, 0, TAU); c.fill();
  stroke(c, 1.9 * u, 'round', x, y - 7 * u, x + 0.35 * u, y - 4.7 * u);
  stroke(c, 1.05 * u, 'round', x + 0.1 * u, y - 4.6 * u, x - 0.9 * u, y - 2.6 * u, x - 1.9 * u, y - 0.4 * u, x - 2.7 * u, y - 0.5 * u);
  stroke(c, 1.05 * u, 'round', x + 0.6 * u, y - 4.6 * u, x + 1.2 * u, y - 2.5 * u, x + 2.6 * u, y - 0.9 * u);
  stroke(c, 0.75 * u, 'round', x - 0.4 * u, y - 7.3 * u, x - 1.7 * u, y - 5.6 * u, x - 2.7 * u, y - 5.3 * u);
  stroke(c, 0.75 * u, 'round', x + 0.5 * u, y - 7.2 * u, x + 1.6 * u, y - 5.5 * u, x + 1.5 * u, y - 4.3 * u);
};
const DRAW: Record<FixedDesign, (p: Pens, s: number) => void> = {
  stop: (p, s) => {
    const c = p.white, oct = (r: number) => { c.beginPath(); for (let k = 0; k < 8; k++) { const a = TAU / 16 + k * TAU / 8; c.lineTo(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r); } c.closePath(); };
    oct(s * 0.482); c.fill(); c.globalCompositeOperation = 'destination-out'; oct(s * 0.452); c.fill(); c.globalCompositeOperation = 'source-over';
    text(c, 'STOP', s / 2, s * 0.614, s * 0.325, BOARD_FONT, 'center', s * 0.79);
  },
  giveway: (p, s) => {
    // (point down: its top edge at v 0.06)
    const h = 0.866 * s, top = 0.06 * s, cx = s / 2, g = top + h / 3, k = 0.64;
    const at = (x: number, y: number): [number, number] => [cx + (x - cx) * k, g + (y - g) * k];
    poly(p.white, [at(0, top), at(s, top), at(cx, top + h)], s * 0.02); p.white.fill();
  },
  ...Object.fromEntries([30, 50, 60, 80, 100].map((v) => [`speed${v}`, (p: Pens, s: number) => {
    p.white.beginPath(); p.white.arc(s / 2, s / 2, s * 0.392, 0, TAU); p.white.fill();
    const z = v >= 100 ? 0.4 : 0.5;
    text(p.black, String(v), s / 2, s * (0.5 + z * 0.355), s * z, BOARD_FONT, 'center', s * 0.68);
  }])) as Record<'speed30' | 'speed50' | 'speed60' | 'speed80' | 'speed100', (p: Pens, s: number) => void>,
  noentry: (p, s) => { p.white.fillRect(s * 0.165, s * 0.418, s * 0.67, s * 0.164); },
  ramp: (p, s) => {
    // (mesh.rs shape 8 on its square: the triangle 0.72 of it wide from 0.02 down, a plate from 0.7 to 0.96)
    const w = 0.72 * s, h = w * 0.866, cx = s / 2, top = 0.02 * s, g = top + h * 2 / 3, k = 0.68;
    const at = (x: number, y: number): [number, number] => [cx + (x - cx) * k, g + (y - g) * k];
    poly(p.white, [at(cx, top), at(cx + w / 2, top + h), at(cx - w / 2, top + h)], s * 0.014); p.white.fill();
    p.black.beginPath(); p.black.moveTo(s * 0.33, s * 0.553); p.black.lineTo(s * 0.33, s * 0.53);
    p.black.bezierCurveTo(s * 0.42, s * 0.53, s * 0.42, s * 0.445, s * 0.5, s * 0.445); p.black.bezierCurveTo(s * 0.58, s * 0.445, s * 0.58, s * 0.53, s * 0.67, s * 0.53);
    p.black.lineTo(s * 0.67, s * 0.553); p.black.closePath(); p.black.fill();
    round(p.white, s * 0.1, s * 0.69, s * 0.8, s * 0.28, s * 0.02); p.white.fill();
    frame(p.black, s * 0.133, s * 0.713, s * 0.734, s * 0.234, s * 0.014, s * 0.012);
    text(p.black, 'SPEED', s / 2, s * 0.822, s * 0.115, BOARD_FONT, 'center', s * 0.66);
    text(p.black, 'RAMP', s / 2, s * 0.925, s * 0.115, BOARD_FONT, 'center', s * 0.66);
  },
  busstop: (p, s) => {
    frame(p.white, s * 0.025, s * 0.025, s * 0.95, s * 0.95, s * 0.04, s * 0.025);
    const c = p.white;
    // a bus, side on: its body with the windows, the door and the wheels cut out
    round(c, s * 0.14, s * 0.15, s * 0.72, s * 0.4, s * 0.05); c.fill();
    c.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 4; k++) { round(c, s * (0.185 + k * 0.128), s * 0.2, s * 0.106, s * 0.13, s * 0.012); c.fill(); }
    round(c, s * 0.7, s * 0.2, s * 0.115, s * 0.29, s * 0.012); c.fill();
    c.fillRect(s * 0.185, s * 0.4, s * 0.49, s * 0.014);
    for (const x of [0.3, 0.63]) { c.beginPath(); c.arc(s * x, s * 0.555, s * 0.082, 0, TAU); c.fill(); }
    c.globalCompositeOperation = 'source-over';
    for (const x of [0.3, 0.63]) { c.beginPath(); c.arc(s * x, s * 0.555, s * 0.058, 0, TAU); c.fill(); }
    text(c, 'BUS STOP', s / 2, s * 0.86, s * 0.19, BOARD_FONT, 'center', s * 0.84);
  },
  noparking: (p, s) => {
    // (the ground is the blue; the red ring and stroke over it)
    const c = p.red; c.beginPath(); c.arc(s / 2, s / 2, s * 0.51, 0, TAU); c.arc(s / 2, s / 2, s * 0.4, 0, TAU); c.fill('evenodd');
    const d = s * 0.42 * Math.SQRT1_2; stroke(c, s * 0.1, 'butt', s / 2 - d, s / 2 - d, s / 2 + d, s / 2 + d);
  },
  nostopping: (p, s) => {
    DRAW.noparking(p, s);
    const d = s * 0.42 * Math.SQRT1_2; stroke(p.red, s * 0.1, 'butt', s / 2 + d, s / 2 - d, s / 2 - d, s / 2 + d);
  },
  keepright: (p, s) => {
    const c = p.white; c.beginPath(); c.arc(s / 2, s / 2, s * 0.482, 0, TAU); c.arc(s / 2, s / 2, s * 0.456, 0, TAU); c.fill('evenodd');
    stroke(c, s * 0.12, 'butt', s * 0.29, s * 0.29, s * 0.6, s * 0.6); head(c, s * 0.745, s * 0.745, Math.PI / 4, s * 0.24, s * 0.36);
  },
  roundabout: (p, s) => {
    warnField(p, s); const c = p.black, x = s / 2, y = s * 0.655, r = s * 0.115;
    for (let k = 0; k < 3; k++) {
      // (traffic keeps right: round it anticlockwise)
      const a = -Math.PI / 2 - k * TAU / 3, e = a - 1.35;
      c.lineWidth = s * 0.05; c.lineCap = 'butt'; c.beginPath(); c.arc(x, y, r, a, e, true); c.stroke();
      head(c, x + Math.cos(e - 0.42) * r * 1.03, y + Math.sin(e - 0.42) * r * 1.03, e - Math.PI / 2 - 0.2, s * 0.085, s * 0.12);
    }
  },
  crossroads: (p, s) => {
    warnField(p, s); const c = p.black, x = s / 2;
    stroke(c, s * 0.075, 'butt', x, s * 0.835, x, s * 0.44); stroke(c, s * 0.075, 'butt', x - s * 0.155, s * 0.665, x + s * 0.155, s * 0.665);
  },
  bendleft: (p, s) => {
    warnField(p, s); const c = p.black;
    c.lineWidth = s * 0.07; c.lineCap = 'butt'; c.beginPath(); c.moveTo(s * 0.56, s * 0.83); c.lineTo(s * 0.56, s * 0.68); c.quadraticCurveTo(s * 0.56, s * 0.585, s * 0.485, s * 0.56); c.stroke();
    head(c, s * 0.375, s * 0.525, Math.PI + 0.31, s * 0.13, s * 0.16);
  },
  bendright: (p, s) => {
    for (const c of [p.white, p.black]) { c.save(); c.translate(s, 0); c.scale(-1, 1); }
    DRAW.bendleft(p, s);
    for (const c of [p.white, p.black]) c.restore();
  },
  crossing: (p, s) => {
    warnField(p, s); walker(p.black, s * 0.5, s * 0.77, s * 0.36);
    for (let k = 0; k < 5; k++) { const x = s * (0.31 + k * 0.083); p.black.beginPath(); p.black.moveTo(x, s * 0.785); p.black.lineTo(x + s * 0.045, s * 0.785); p.black.lineTo(x + s * 0.045 + (k - 2) * s * 0.006, s * 0.845); p.black.lineTo(x + (k - 2) * s * 0.006 - s * 0.004, s * 0.845); p.black.closePath(); p.black.fill(); }
  },
};
export const drawFixed = (p: Pens, id: FixedDesign, s: number): void => DRAW[id](p, s);

// ------------------------------------------------------------------ street names and boards
/** a street's name on its blade: narrow capitals, as wide as they need up to the plate's length */
export function drawName(p: Pens, name: string, w: number, h: number): void {
  text(p.white, name.toUpperCase(), w / 2, h * 0.775, h * 0.8, NAME_FONT, 'center', w * 0.93);
}

export interface BoardSpec { over: boolean; route?: string; rows: { arrow: string; words: string }[] }
/** a place, or two, one under the other: "Tema / Spintex" */
const lines = (s: string) => s.split('/').map((x) => x.trim()).filter(Boolean).slice(0, 3);

/** lines of text in a box: the size that fits, from `size` down; from `y` (the box's top) on; how far down they reach */
function block(c: Ctx, ls: string[], x: number, y: number, w: number, h: number, size: number, align: CanvasTextAlign): number {
  c.font = `700 ${size}px ${BOARD_FONT}`;
  const wide = Math.max(...ls.map((l) => c.measureText(l).width), 1);
  // (narrowed a little before it is made smaller, as a sign shop does)
  const z = Math.min(size, size * (w / wide) * 1.12, h / (ls.length * 1.12));
  ls.forEach((l, i) => text(c, l, x, y + z * (0.78 + i * 1.12), z, BOARD_FONT, align, w));
  return z * ls.length * 1.12;
}
/** the route on its yellow patch, white-edged; (x, y) its left and middle; how wide it is */
function patch(p: Pens, route: string, x: number, y: number, z: number): number {
  p.black.font = `700 ${z}px ${BOARD_FONT}`;
  const w = p.black.measureText(route).width + z * 0.7, h = z * 1.24;
  round(p.white, x, y - h / 2, w, h, z * 0.18); p.white.fill();
  round(p.yellow, x + z * 0.08, y - h / 2 + z * 0.08, w - z * 0.16, h - z * 0.16, z * 0.13); p.yellow.fill();
  text(p.black, route, x + w / 2, y + z * 0.36, z, BOARD_FONT, 'center', w);
  return w;
}

/** a direction board, W by H */
export function drawBoard(p: Pens, b: BoardSpec, W: number, H: number): void {
  const c = p.white, u = H / 100;
  frame(c, 1.6 * u, 1.6 * u, W - 3.2 * u, H - 3.2 * u, 4 * u, 1.5 * u);
  const rows = b.rows.filter((r) => r.words.trim());
  if (!rows.length) return;
  if (b.over) {
    // over the lanes: a column a way, its places over its arrow, a line between two columns
    const n = rows.length, cw = (W - 8 * u) / n;
    rows.forEach((r, i) => {
      const x = 4 * u + cw * (i + 0.5);
      if (i) c.fillRect(4 * u + cw * i - 0.6 * u, 12 * u, 1.2 * u, 76 * u);
      const top = b.route && r.arrow === 'up' ? 27 : 12;
      if (top > 12) { p.black.font = `700 ${12 * u}px ${BOARD_FONT}`; patch(p, b.route!, x - (p.black.measureText(b.route!).width + 8.4 * u) / 2, 17 * u, 12 * u); }
      const ls = lines(r.words); block(c, ls, x, (top + (ls.length > 1 ? 0 : 6)) * u, cw - 9 * u, (60 - top) * u, 21 * u, 'center');
      const a = { up: -90, left: 180, right: 0, upleft: -135, upright: -45 }[r.arrow];
      if (a === undefined) return;
      const g = a * Math.PI / 180, dx = Math.cos(g), dy = Math.sin(g), cy = 76 * u, l = 12.5 * u;
      stroke(c, 5 * u, 'butt', x - dx * l, cy - dy * l, x + dx * l * 0.35, cy + dy * l * 0.35); head(c, x + dx * l, cy + dy * l, g, 12 * u, 16 * u);
    });
    return;
  }
  const way = (a: string) => rows.find((r) => r.arrow === a);
  if (!rows.some((r) => r.arrow)) {
    // no arrows: a list, the route over it
    let y = 14 * u; if (b.route) { p.black.font = `700 ${17 * u}px ${BOARD_FONT}`; patch(p, b.route, W / 2 - (p.black.measureText(b.route).width + 12 * u) / 2, 17 * u, 17 * u); y = 33 * u; }
    block(c, rows.map((r) => r.words.trim()), W / 2, y, W - 16 * u, 90 * u - y, 21 * u, 'center');
    return;
  }
  // the junction as a map: up from the foot of the board, an arm a way out, the places by the arms' ends
  const L = way('left') ?? way('upleft'), R = way('right') ?? way('upright'), A = way('up') ?? way('');
  const T = 5.4 * u, slant = L?.arrow === 'upleft' || R?.arrow === 'upright';
  const sx = L && !R ? W * 0.64 : R && !L ? W * 0.34 : W * 0.5;
  const ahead = A ? lines(A.words) : [];
  let tip = 0.46 * H;
  if (A) {
    const z = 13.5 * u, room = L && R ? W - 14 * u : W - 12 * u, cx = L && R ? sx : W / 2;
    let x0 = cx, w = room;
    if (b.route) {
      c.font = `700 ${z}px ${BOARD_FONT}`;
      p.black.font = `700 ${11 * u}px ${BOARD_FONT}`;
      const pw = p.black.measureText(b.route).width + 7.7 * u, tw = Math.min(room - pw - 4 * u, Math.max(...ahead.map((l) => c.measureText(l).width)));
      patch(p, b.route, cx - (pw + 4 * u + tw) / 2, 7 * u + z * 0.48, 11 * u);
      x0 = cx + (pw + 4 * u) / 2; w = tw + 1;
    }
    tip = 9 * u + block(c, ahead, x0, 7 * u, w, 31 * u, z, 'center');
  }
  const bar = Math.max(A ? tip + 14 * u : 0, 0.5 * H);
  const foot = 92 * u;
  if (A) { stroke(c, T, 'butt', sx, foot, sx, tip + 8 * u); head(c, sx, tip, -Math.PI / 2, 9 * u, 11.5 * u); }
  else stroke(c, T, 'butt', sx, foot, sx, bar - T / 2);
  const arm = (r: typeof L, s: number) => {
    if (!r) return;
    const diag = r.arrow === 'upleft' || r.arrow === 'upright', end = s < 0 ? 7 * u : W - 7 * u;
    if (diag) {
      const x1 = sx + s * Math.min(Math.abs(end - sx), 34 * u), y0 = bar + 14 * u, y1 = y0 - Math.abs(x1 - sx) * 0.72, a = Math.atan2(y1 - y0, x1 - sx);
      stroke(c, T, 'round', sx, y0, x1 - Math.cos(a) * 7 * u, y1 - Math.sin(a) * 7 * u); head(c, x1, y1, a, 9 * u, 11.5 * u);
    } else { stroke(c, T, 'butt', sx, bar, end - s * 7 * u, bar); head(c, end, bar, s < 0 ? Math.PI : 0, 9 * u, 11.5 * u); }
    const y = diag ? bar + 17 * u : bar + 6.5 * u, x = s < 0 ? 7 * u : sx + 7 * u, w = s < 0 ? sx - 14 * u : W - 7 * u - x;
    block(c, lines(r.words), x, y, w, 94 * u - y, 14.5 * u, 'left');
  };
  void slant;
  arm(L, -1); arm(R, 1);
}
