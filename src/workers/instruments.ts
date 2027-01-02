// The instruments of what the player drives or rides, drawn by the minimap's worker (src/workers/minimap.worker.ts) from the pose the page writes once a frame
// (src/ui/minimapWire.ts MM): the meter at the bottom right of the screen (Kobina, 1 Jan 2027, after a sailing game's: a dark clear dial, fine ticks, one big number, what
// else matters beside it in plain words, no boxes), and the vehicle's own screens, seen from its driver's eyes. The screens are drawn over the design's painted ones
// (tools/npc/cabins, `live` in src/npc/cabins/<id>.json says what is where), clear where nothing moves. Canvas calls alone: nothing here loops over the city.
import { KIND, LOW_FUEL, MM, WARN, type Glass, type RadioCard, type Widget } from '../ui/minimapWire';

type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
const TAU = Math.PI * 2, DEG = 180 / Math.PI;
const FONT = "Instruments, 'Plus Jakarta Sans', system-ui, sans-serif";
const face = (size: number, weight = 700): string => `${weight} ${size}px ${FONT}`;
const INK = '#ffffff', DIM = 'rgba(255,255,255,.74)', AMBER = '#ffd23c', RED = '#e8484c', GREEN = '#43d884', PORT = '#ff6157';
const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);
/** an angle brought to -pi .. pi */
const near = (a: number): number => a - TAU * Math.round(a / TAU);

/** the font, for a worker and a page alike; drawn with the system's until it is here */
export async function instrumentFont(url: string): Promise<void> {
  const f = new FontFace('Instruments', `url(${url})`, { weight: '200 800' });
  // (a worker keeps its fonts on itself, a page on its document)
  const set = typeof document === 'undefined' ? (self as unknown as { fonts: FontFaceSet }).fonts : document.fonts;
  set.add(await f.load());
}

// ---------------------------------------------------------------- the radio, the tank and the warning lamps: on the screens and at the meter alike
/** what the radio shows (src/sound/radio/face.ts), and a count of its changes */
let radio: RadioCard | null = null, told = 0;
export function setRadio(c: RadioCard): void { radio = c; told++; }
// (told straight to whichever worker draws them: it has nothing to do with the map)
if (typeof document === 'undefined') (self as unknown as EventTarget).addEventListener('message', (e) => { const m = (e as MessageEvent<{ type?: string; card?: RadioCard }>).data; if (m?.type === 'radio' && m.card) setRadio(m.card); });

/** signs in a box of 16 by 16, a line 1.5 wide: a pump, a battery, a thermometer in water, an engine, a tyre with a mark of warning, a car with its bonnet up */
const SIGN = {
  pump: 'M2.6 13.6V3.4q0-1 1-1h4.6q1 0 1 1v10.2M1.6 13.7h8.6M4.4 4.6h3v2.6h-3zM9.2 8h1q1.3 0 1.3 1.3v2.3q0 1.2 1.1 1.2t1.1-1.2V6.2L11.6 4',
  battery: 'M1.8 4.8h11v7h-11zM14.4 7v2.6M7.9 5.8L5.9 8.5h2.8L6.8 10.9',
  warm: 'M6.6 9.3V3.1q0-1.1 1.1-1.1t1.1 1.1v6.2q1 .6 1 1.7 0 2.1-2.1 2.1t-2.1-2.1q0-1.1 1-1.7M8.9 4h2M8.9 6.3h2M1.4 11.4q1-.9 2 0M12 11.4q1-.9 2 0',
  engine: 'M4.2 5.2h5.6l1.8 1.9h1.3v-1h1.7v5.8h-1.7v-1h-1.2l-1.5 1.9H5.9L4.3 10.9H2.9V7h1.3zM1.3 6.6v4.6M6 3.1h3.6M7.8 3.1v2.1',
  tyre: 'M3.6 2.4Q1.2 7.6 3.4 11.4h9.2Q14.8 7.6 12.4 2.4M4.6 11.6v1.6M7 11.6v1.6M9 11.6v1.6M11.4 11.6v1.6M8 3.9v3.6M8 9.1v.3',
  lid: 'M1.4 10.9h13.2V8.6L12.4 7.9 10.6 5.2H7.1L5.6 7.6H1.4zM5.5 7.3L1.3 3.3M4.4 11.2a1.3 1.3 0 1 0 .01 0M11.6 11.2a1.3 1.3 0 1 0 .01 0',
} as const;
const paths: Partial<Record<keyof typeof SIGN, Path2D>> = {};
/** a sign about a point, `s` high */
function sign(c: Ctx, k: keyof typeof SIGN, x: number, y: number, s: number, ink: string, edge = false): void {
  const p = (paths[k] ??= new Path2D(SIGN[k]));
  c.save(); c.translate(x - s / 2, y - s / 2); c.scale(s / 16, s / 16); c.lineJoin = c.lineCap = 'round';
  if (edge) { c.lineWidth = 4; c.strokeStyle = 'rgba(6,9,13,.5)'; c.stroke(p); }
  c.lineWidth = 1.5; c.strokeStyle = ink; c.stroke(p); c.restore();
}
/** the lamps that are lit, in their order, with their colours */
const LAMPS: readonly [number, keyof typeof SIGN, string][] = [[WARN.stop, 'engine', RED], [WARN.engine, 'engine', AMBER], [WARN.tyre, 'tyre', AMBER], [WARN.lid, 'lid', AMBER], [WARN.fuel, 'pump', AMBER]];
const lit: (readonly [number, keyof typeof SIGN, string])[] = [];
/** in a row about a point, or from it (`al`) */
function lamps(c: Ctx, warn: number, x: number, y: number, s: number, al: CanvasTextAlign, edge = false): void {
  lit.length = 0;
  for (const l of LAMPS) if (warn & l[0] && !(l[0] === WARN.engine && warn & WARN.stop)) lit.push(l);
  const gap = s * 1.3, x0 = al === 'left' ? x + s / 2 : al === 'right' ? x - s / 2 - gap * (lit.length - 1) : x - (gap * (lit.length - 1)) / 2;
  for (let k = 0; k < lit.length; k++) sign(c, lit[k][1] === 'pump' && warn & WARN.electric ? 'battery' : lit[k][1], x0 + k * gap, y, s, lit[k][0] === WARN.fuel && warn & WARN.dark ? 'rgba(255,210,60,.18)' : lit[k][2], edge);
}
/** how warm the engine reads: from cold (40) to boiling (130), too warm from here, and dangerously */
const COLD = 40, BOILS = 130, WARM = 108, HOT = 118;
/** the tank or the heat on its scale, its colour (`own`, unless it is a warning) and how it reads */
const tint = (of: 'fuel' | 'temp', p: Float32Array, own: string): string => (of === 'fuel' ? (p[MM.fuel] >= LOW_FUEL ? own : p[MM.warn] & WARN.dark ? 'rgba(255,210,60,.2)' : AMBER) : p[MM.temp] >= HOT ? RED : p[MM.temp] >= WARM ? AMBER : own);
const share = (of: 'fuel' | 'temp', p: Float32Array): number => (of === 'fuel' ? clamp(p[MM.fuel], 0, 1) : clamp((p[MM.temp] - COLD) / (BOILS - COLD), 0, 1));
const worded = (of: 'fuel' | 'temp', p: Float32Array): string => (of === 'temp' ? `${Math.round(p[MM.temp])} °C` : p[MM.warn] & WARN.electric || !(p[MM.tank] > 0) ? `${Math.round(p[MM.fuel] * 100)} %` : `${Math.round(p[MM.fuel] * p[MM.tank])} L`);

/** words cut to what fits, with three dots (kept: the same few are asked for at every drawing) */
const cuts = new Map<string, string>();
function fit(c: Ctx, t: string, max: number, font: string): string {
  c.font = font;
  const key = `${font}|${Math.round(max)}|${t}`, had = cuts.get(key);
  if (had !== undefined) return had;
  let out = t;
  if (c.measureText(t).width > max) { let a = 0, b = t.length; while (a < b - 1) { const m = (a + b) >> 1; if (c.measureText(`${t.slice(0, m).trimEnd()}…`).width <= max) a = m; else b = m; } out = `${t.slice(0, a).trimEnd()}…`; }
  if (cuts.size > 64) cuts.clear();
  cuts.set(key, out);
  return out;
}
/** the station's own picture: its colour, with a record's middle in it, or, tuning or off, the waves of a mast */
function cover(c: Ctx, k: RadioCard, x: number, y: number, s: number): void {
  c.fillStyle = k.colour; c.globalAlpha = k.is === 'on' || k.is === 'tuning' ? 1 : 0.35; c.beginPath(); c.roundRect(x, y, s, s, s * 0.14); c.fill(); c.globalAlpha = 1;
  const u = x + s / 2, v = y + s / 2;
  if (k.is === 'on') { c.fillStyle = 'rgba(20,12,8,.62)'; c.beginPath(); c.arc(u, v, s * 0.26, 0, TAU); c.fill(); c.fillStyle = k.colour; c.beginPath(); c.arc(u, v, s * 0.07, 0, TAU); c.fill(); return; }
  c.strokeStyle = 'rgba(20,12,8,.7)'; c.lineWidth = s * 0.07; c.lineCap = 'round';
  for (const q of [0.14, 0.27]) for (const a of [0, Math.PI]) { c.beginPath(); c.arc(u, v, s * q, a - 0.8, a + 0.8); c.stroke(); }
  c.fillStyle = 'rgba(20,12,8,.7)'; c.beginPath(); c.arc(u, v, s * 0.05, 0, TAU); c.fill(); c.lineCap = 'butt';
}
/** what is on, in a line: the song alone where the singer does not fit beside it */
function song(c: Ctx, k: RadioCard, max: number, font: string): string {
  if (k.is === 'tuning') return '';
  if (!k.artist || !k.song) return k.song || k.artist;
  const both = `${k.song} · ${k.artist}`; c.font = font;
  return c.measureText(both).width > max ? k.song : both;
}

// ---------------------------------------------------------------- the meter
/** its own size, in the units it is drawn in; the dial's middle and radius */
export const METER_W = 456, METER_H = 244;
const CX = 228, CY = 104, R = 94;
/** the dial's rev scale: from the lower left round to the lower right */
const A0 = (135 * Math.PI) / 180, SWEEP = (270 * Math.PI) / 180;
/** how far each is steered at most (rad): the slider's ends */
const LOCK = 0.6;
/** the station's card stays up this long (ms; src/sound/radio/face.ts SHOWN) */
const CARD_MS = 2000;
/** what the gearbox changes up at, of the redline (wasm/accra-phys vehicle.rs) */
const SHIFT = 0.88;

export class Meter {
  /** the ticks, drawn once for a scale and a size */
  private ticks: OffscreenCanvas | null = null;
  private key = '';
  /** what was last drawn, rounded to what can be seen */
  private readonly was = new Float32Array(19).fill(NaN);
  private readonly now = new Float32Array(19);

  /** draws it if anything on it has changed; whether it did. `b`: device pixels a unit */
  draw(c: Ctx, w: number, h: number, p: Float32Array, force: boolean): boolean {
    const kind = p[MM.kind], n = this.now, v = p[MM.along];
    n[0] = kind; n[1] = Math.round(Math.abs(v) * 36) / 10; n[2] = Math.round(p[MM.revs] * 250); n[3] = p[MM.gear]; n[4] = Math.round(near(p[MM.heading]) * DEG * 2); n[5] = Math.round(p[MM.steer] * DEG);
    n[6] = Math.round(p[MM.lean] * DEG * 2); n[7] = Math.round(p[MM.pitch] * DEG * 2); n[8] = Math.round(near(p[MM.course] - p[MM.heading]) * DEG); n[9] = Math.round(p[MM.trip] / 100); n[10] = Math.round(p[MM.toGo] / 10); n[11] = p[MM.flags];
    n[12] = Math.round(p[MM.water] * 50); n[13] = p[MM.redline];
    // (its condition; the radio's card, up for a moment after a change)
    const warn = p[MM.warn], t = radio ? Date.now() : 0, up = radio && t < radio.until ? Math.round(clamp(Math.min((t - radio.until + CARD_MS) / 140, (radio.until - t) / 220), 0, 1) * 12) / 12 : 0;
    n[14] = Math.round(p[MM.fuel] * 100); n[15] = Math.round(p[MM.temp] / 1.5); n[16] = warn; n[17] = up; n[18] = up > 0 ? told : 0;
    let same = !force;
    for (let k = 0; k < n.length; k++) { if (n[k] !== this.was[k]) same = false; this.was[k] = n[k]; }
    if (same) return false;
    const b = w / METER_W, afloat = kind >= KIND.boat, engine = kind !== KIND.bicycle && kind !== KIND.canoe;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, h);
    c.setTransform(b, 0, 0, b, 0, 0);
    // the glass, and the level: the ground's or the sea's line, tilted as she leans and lower as she climbs
    c.beginPath(); c.arc(CX, CY, R, 0, TAU);
    c.fillStyle = 'rgba(9,13,18,.68)'; c.fill();
    c.save();
    c.beginPath(); c.arc(CX, CY, R - 13, 0, TAU); c.clip();
    c.translate(CX, CY); c.rotate(-p[MM.lean]); c.translate(0, clamp(p[MM.pitch] * 130, -46, 46));
    c.fillStyle = 'rgba(255,255,255,.075)'; c.fillRect(-R * 2, 0, R * 4, R * 4);
    c.fillStyle = 'rgba(255,255,255,.42)'; c.fillRect(-R * 2, -0.6, R * 4, 1.2);
    c.restore();
    c.beginPath(); c.arc(CX, CY, R - 0.8, 0, TAU); c.lineWidth = 1.6; c.strokeStyle = 'rgba(255,255,255,.16)'; c.stroke();
    if (afloat) this.compass(c, b, p); else if (engine) this.revs(c, b, p[MM.revs], p[MM.redline]); else this.pace(c, b, Math.abs(v) * 3.6);
    // the speed
    const kn = Math.abs(v) * 1.943844, kmh = Math.abs(v) * 3.6, num = afloat ? (kn < 9.95 ? kn.toFixed(1) : String(Math.round(kn))) : String(Math.round(kmh));
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    this.say(c, num, CX, CY + 15, face(num.length > 2 && !afloat ? 50 : 54, 800), INK);
    this.say(c, afloat ? 'knots' : 'km/h', CX, CY + 33, face(13, 600), DIM);
    if (engine && !afloat) this.say(c, p[MM.gear] < 0 ? 'R' : p[MM.gear] === 0 ? 'N' : String(p[MM.gear]), CX, CY + 76, face(27, 800), p[MM.gear] < 0 ? AMBER : INK);
    // beside it, in words
    const hdg = ((Math.round(near(p[MM.heading]) * DEG) % 360) + 360) % 360, lean = Math.round(Math.abs(p[MM.lean]) * DEG), right = p[MM.lean] > 0, out = p[MM.warn] & (WARN.burns | WARN.electric) ? 21 : 15, L = CX - R - out, Q = CX + R + out;
    this.pair(c, L, 88, -1, 'HDG', `${hdg}°`);
    if (afloat) this.pair(c, L, 112, -1, 'Heel', `${lean}°`, lean ? (right ? 'Stb' : 'Port') : '', right ? GREEN : PORT);
    else if (kind === KIND.moto || kind === KIND.bicycle) this.pair(c, L, 112, -1, 'Lean', `${lean}°`, lean ? (right ? 'R' : 'L') : '', AMBER);
    else if (kind === KIND.quad && lean > 4) this.pair(c, L, 112, -1, 'Tilt', `${lean}°`, right ? 'R' : 'L', lean > 24 ? RED : AMBER);
    else { const s = Math.round(Math.tan(p[MM.pitch]) * 100); this.pair(c, L, 112, -1, 'Slope', `${Math.abs(s)}%`, s > 1 ? 'up' : s < -1 ? 'down' : ''); }
    const slip = near(p[MM.course] - p[MM.heading]), slide = Math.round(Math.abs(slip) * DEG), km = (m: number): string => (m < 9950 ? (m / 1000).toFixed(1) : String(Math.round(m / 1000)));
    if (kind === KIND.boat || kind === KIND.jet) { const e = Math.round(p[MM.throttle] * 100); this.pair(c, Q, 88, 1, 'Engine', `${Math.abs(e)}%`, e < -1 ? 'astern' : '', AMBER); } else this.pair(c, Q, 88, 1, 'Trip', `${km(p[MM.trip])} km`);
    if (afloat && p[MM.water] > 0.03) this.pair(c, Q, 112, 1, 'Water', `${Math.round(p[MM.water] * 1000)} L`, '', PORT);
    else if (Math.abs(v) > 2 && slide > (afloat ? 3 : 9) && slide < 120) this.pair(c, Q, 112, 1, 'Drift', `${slide}°`, afloat ? (slip > 0 ? 'Stb' : 'Port') : slip > 0 ? 'R' : 'L', afloat ? (slip > 0 ? GREEN : PORT) : AMBER);
    else if (p[MM.toGo] > 0) this.pair(c, Q, 112, 1, 'Left', p[MM.toGo] < 950 ? `${Math.round(p[MM.toGo] / 10) * 10} m` : `${km(p[MM.toGo])} km`);
    // the lamps, the handbrake
    if (p[MM.flags] & 1 && !afloat) { c.beginPath(); c.arc(CX - 40, CY + 66, 4, Math.PI / 2, Math.PI * 1.5); c.fillStyle = GREEN; c.fill(); c.lineWidth = 1.5; c.strokeStyle = GREEN; c.beginPath(); for (const y of [-3, 0, 3]) { c.moveTo(CX - 37.5, CY + 66 + y); c.lineTo(CX - 31, CY + 66 + y); } c.stroke(); }
    if (p[MM.flags] & 2 && !afloat) { c.beginPath(); c.arc(CX + 36, CY + 66, 5.5, 0, TAU); c.fillStyle = RED; c.fill(); }
    // what it runs on and how warm it is, round the dial's sides; what is wrong with it
    if (warn & (WARN.burns | WARN.electric)) this.side(c, -1, 'fuel', p, warn & WARN.electric ? 'battery' : 'pump');
    if (warn & WARN.burns && !afloat) this.side(c, 1, 'temp', p, 'warm');
    lamps(c, warn, CX, CY + (afloat ? 50 : 43.5), 13, 'center');
    if (up > 0) this.station(c, radio!, up);
    if (up >= 1) return true;
    c.globalAlpha = 1 - up;
    // what steers her, from stop to stop
    const y = 226, at = clamp(p[MM.steer] / LOCK, -1, 1), deg = Math.round(p[MM.steer] * DEG);
    c.textBaseline = 'middle';
    c.textAlign = 'right'; this.say(c, kind === KIND.canoe ? 'Paddle' : afloat ? 'Rudder' : 'Steer', CX - 92, y, face(13, 600), DIM);
    this.cap(c, CX - 77, y, 'A'); this.cap(c, CX + 77, y, 'D');
    c.fillStyle = 'rgba(9,13,18,.45)'; c.beginPath(); c.roundRect(CX - 59, y - 3, 118, 6, 3); c.fill();
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.roundRect(CX - 57, y - 1, 114, 2, 1); c.fill();
    c.beginPath(); c.arc(CX + at * 52, y, 6, 0, TAU); c.fillStyle = INK; c.fill();
    c.textAlign = 'left'; this.say(c, `${Math.abs(deg)}°`, CX + 92, y, face(14, 700), INK);
    c.globalAlpha = 1;
    return true;
  }

  /** the tank (side -1) or the heat (1): a thin bar round the dial, filled from below, its sign at its foot; too warm from the mark up */
  private side(c: Ctx, side: number, of: 'fuel' | 'temp', p: Float32Array, k: keyof typeof SIGN): void {
    const r = R + 8, lo = side < 0 ? Math.PI - 0.56 : 0.56, hi = side < 0 ? Math.PI + 0.56 : -0.56, at = (t: number): number => lo + (hi - lo) * t, bar = (a: number, b: number): void => { c.beginPath(); c.arc(CX, CY, r, at(a), at(b), side > 0); c.stroke(); };
    const t = share(of, p), ink = tint(of, p, 'rgba(255,255,255,.94)');
    c.lineCap = 'round'; c.lineWidth = 6.4; c.strokeStyle = 'rgba(9,13,18,.5)'; bar(0, 1);
    c.lineWidth = 3; c.strokeStyle = 'rgba(255,255,255,.26)'; bar(0, 1);
    // (where it is a warning)
    const from = of === 'fuel' ? 0 : (WARM - COLD) / (BOILS - COLD); c.strokeStyle = of === 'fuel' ? 'rgba(255,210,60,.55)' : 'rgba(232,72,76,.75)'; bar(from, of === 'fuel' ? LOW_FUEL : 1);
    if (t > 0.005) { c.lineWidth = 3.4; c.strokeStyle = ink; bar(0, t); }
    c.lineCap = 'butt';
    const a = lo - side * -0.2; sign(c, k, CX + Math.cos(a) * (r + 1), CY + Math.sin(a) * (r + 1), 15, ink, true);
  }

  /** the station just picked, where the steering is shown: its colour, its name and place on the dial, what is on; or the volume just set */
  private station(c: Ctx, k: RadioCard, up: number): void {
    const w = 296, h = 42, x = CX - w / 2, y = 201 + (1 - up) * 5, X = x + h + 3, W = w - h - 15;
    c.save(); c.globalAlpha = up;
    c.fillStyle = 'rgba(9,13,18,.78)'; c.beginPath(); c.roundRect(x, y, w, h, 9); c.fill();
    cover(c, k, x + 6, y + 6, h - 12);
    c.textAlign = 'left'; c.textBaseline = 'middle';
    const fq = face(12, 600); c.font = fq; const wide = k.freq ? c.measureText(k.freq).width + 8 : 0, nm = face(15, 800), name = fit(c, k.name, W - wide, nm); c.fillStyle = INK; c.fillText(name, X, k.song || k.volume >= 0 || k.is === 'tuning' ? y + 14 : y + h / 2 + 0.5);
    if (k.freq) { const at = c.measureText(name).width; c.font = fq; c.fillStyle = DIM; c.fillText(k.freq, X + at + 7, y + 14.5); }
    if (k.volume >= 0) { c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.roundRect(X, y + 27, W, 4, 2); c.fill(); if (k.volume > 0) { c.fillStyle = INK; c.beginPath(); c.roundRect(X, y + 27, Math.max(4, W * k.volume), 4, 2); c.fill(); } } else { c.fillStyle = DIM; const f = face(12.5, 600); c.fillText(k.is === 'tuning' ? 'Tuning…' : fit(c, song(c, k, W, f), W, f), X, y + 29.5); }
    c.restore();
  }

  /** words on no ground of their own: a dark edge keeps them over a bright street */
  private say(c: Ctx, t: string, x: number, y: number, font: string, ink: string): void {
    c.font = font; c.lineJoin = 'round'; c.lineWidth = 5; c.strokeStyle = 'rgba(6,9,13,.26)'; c.strokeText(t, x, y); c.lineWidth = 2.6; c.strokeStyle = 'rgba(6,9,13,.55)'; c.strokeText(t, x, y); c.fillStyle = ink; c.fillText(t, x, y);
  }

  /** what it is, how much, and which way: from the dial outwards (side 1) or towards it (-1) */
  private pair(c: Ctx, x: number, y: number, side: number, name: string, value: string, way = '', ink = DIM): void {
    const A = face(13, 600), B = face(17, 800); c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.font = A; const a = c.measureText(name).width, e = way ? c.measureText(way).width + 5 : 0; c.font = B; const m = c.measureText(value).width;
    let at = side > 0 ? x : x - (a + 6 + m + e);
    this.say(c, name, at, y, A, DIM); at += a + 6; this.say(c, value, at, y, B, way || ink === DIM ? INK : ink); at += m + 5; if (way) this.say(c, way, at, y, A, ink);
  }

  /** a key's cap */
  private cap(c: Ctx, x: number, y: number, t: string): void {
    c.beginPath(); c.roundRect(x - 9, y - 9, 18, 18, 4); c.fillStyle = 'rgba(9,13,18,.55)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,255,255,.55)'; c.stroke();
    c.textAlign = 'center'; c.font = face(11, 700); c.fillStyle = INK; c.fillText(t, x, y + 0.5);
  }

  /** the ring kept for a scale: `paint` draws it the first time, in the meter's units round the dial's middle */
  private ring(b: number, key: string, paint: (c: Ctx) => void): OffscreenCanvas {
    const size = Math.ceil(R * 2 * b) + 2, k = `${key}/${size}`;
    if (this.ticks && this.key === k) return this.ticks;
    this.ticks = new OffscreenCanvas(size, size); this.key = k;
    const c = this.ticks.getContext('2d')!; c.setTransform(b, 0, 0, b, size / 2, size / 2); paint(c);
    return this.ticks;
  }
  private lay(c: Ctx, b: number, ring: OffscreenCanvas, turn: number): void { c.save(); c.translate(CX, CY); c.rotate(turn); c.drawImage(ring, -ring.width / 2 / b, -ring.height / 2 / b, ring.width / b, ring.height / b); c.restore(); }
  /** a mark on the rim pointing in: at an angle on the dial */
  private mark(c: Ctx, a: number, ink: string, size = 7, out = 2): void {
    c.save(); c.translate(CX + Math.cos(a) * (R + out), CY + Math.sin(a) * (R + out)); c.rotate(a + Math.PI / 2); c.beginPath(); c.moveTo(0, size * 1.5); c.lineTo(size * 0.72, 0); c.lineTo(-size * 0.72, 0); c.closePath();
    c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = 'rgba(6,9,13,.55)'; c.stroke(); c.fillStyle = ink; c.fill(); c.restore();
  }

  /** what the engine turns: thousands (a lorry's hundreds), the red from the limit, where the gearbox changes up */
  private revs(c: Ctx, b: number, at: number, redline: number): void {
    const low = redline < 4000, step = low ? 500 : 1000, top = Math.ceil((redline * 1.06) / step) * step, on = (rpm: number): number => A0 + (SWEEP * rpm) / top;
    this.lay(c, b, this.ring(b, `r${redline}`, (g) => {
      const n = top / step;
      g.beginPath(); g.arc(0, 0, R - 4, on(redline), A0 + SWEEP); g.lineWidth = 5; g.strokeStyle = RED; g.stroke();
      for (let k = 0; k <= n * 5; k++) {
        const big = k % 5 === 0, a = A0 + (SWEEP * k) / (n * 5); g.beginPath(); g.moveTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); g.lineTo(Math.cos(a) * (R - (big ? 13 : 8)), Math.sin(a) * (R - (big ? 13 : 8)));
        g.lineWidth = big ? 1.9 : 1; g.strokeStyle = big ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)'; g.stroke();
      }
      g.font = face(11.5, 700); g.fillStyle = 'rgba(255,255,255,.88)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let k = 0; k <= n; k++) { const a = A0 + (SWEEP * k) / n; g.fillText(String(low ? k * 5 : k), Math.cos(a) * (R - 23), Math.sin(a) * (R - 23) + 0.5); }
    }), 0);
    const a = on(clamp(at, 0, 1.06) * redline);
    c.beginPath(); c.arc(CX, CY, R - 2.2, A0, Math.max(A0 + 0.001, a)); c.lineWidth = 2.6; c.strokeStyle = at > SHIFT + 0.1 ? RED : 'rgba(255,255,255,.92)'; c.stroke();
    this.mark(c, on(SHIFT * redline), AMBER, 5, 1); this.mark(c, a, INK);
  }

  /** a bicycle has no engine: the rim is how fast */
  private pace(c: Ctx, b: number, kmh: number): void {
    const top = 50;
    this.lay(c, b, this.ring(b, 'pace', (g) => {
      for (let k = 0; k <= 50; k++) { const big = k % 10 === 0, a = A0 + (SWEEP * k) / 50; g.beginPath(); g.moveTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); g.lineTo(Math.cos(a) * (R - (big ? 13 : 8)), Math.sin(a) * (R - (big ? 13 : 8))); g.lineWidth = big ? 1.9 : 1; g.strokeStyle = big ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)'; g.stroke(); }
      g.font = face(11.5, 700); g.fillStyle = 'rgba(255,255,255,.88)'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let k = 0; k <= 5; k++) { const a = A0 + (SWEEP * k) / 5; g.fillText(String(k * 10), Math.cos(a) * (R - 23), Math.sin(a) * (R - 23) + 0.5); }
    }), 0);
    const a = A0 + SWEEP * clamp(kmh / top, 0, 1); c.beginPath(); c.arc(CX, CY, R - 2.2, A0, Math.max(A0 + 0.001, a)); c.lineWidth = 2.6; c.strokeStyle = 'rgba(255,255,255,.92)'; c.stroke(); this.mark(c, a, INK);
  }

  /** afloat: the compass turning under her bow (white, at the top), which way she really goes (amber), and how hard the engine pushes on the rim */
  private compass(c: Ctx, b: number, p: Float32Array): void {
    const h = p[MM.heading];
    this.lay(c, b, this.ring(b, 'compass', (g) => {
      for (let k = 0; k < 72; k++) { const big = k % 6 === 0, a = (k * Math.PI) / 36; g.beginPath(); g.moveTo(Math.cos(a) * (R - 3), Math.sin(a) * (R - 3)); g.lineTo(Math.cos(a) * (R - (big ? 12 : 8)), Math.sin(a) * (R - (big ? 12 : 8))); g.lineWidth = big ? 1.9 : 1; g.strokeStyle = big ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)'; g.stroke(); }
    }), -h);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = face(14, 800);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI * 0.5 - h - Math.PI / 2; c.fillStyle = k ? 'rgba(255,255,255,.92)' : AMBER; c.fillText('NESW'[k], CX + Math.cos(a) * (R - 23), CY + Math.sin(a) * (R - 23) + 0.5); }
    const e = clamp(p[MM.throttle], -1, 1), u = -Math.PI / 2;
    if (Math.abs(e) > 0.02) { c.beginPath(); c.arc(CX, CY, R - 2.5, e > 0 ? u : u + e * Math.PI, e > 0 ? u + e * Math.PI : u); c.lineWidth = 5; c.strokeStyle = e > 0 ? RED : AMBER; c.stroke(); }
    if (Math.abs(p[MM.along]) > 0.4) this.mark(c, u + near(p[MM.course] - h), AMBER);
    this.mark(c, u, INK);
  }
}

// ---------------------------------------------------------------- the vehicle's own screens
const two = (n: number): string => String(n).padStart(2, '0');
/** how far along its scale a widget's number is, and how it reads */
const reads = (w: Widget, p: Float32Array): number => (w.of === 'revs' ? p[MM.revs] * p[MM.redline] : Math.abs(p[MM.along]) * 3.6);

/** every moving part of a design's screens, over its painted picture: `q` pixels a pixel of the sheet; `map` draws the map in a box (device pixels) */
export function drawGlass(c: Ctx, g: Glass, q: number, p: Float32Array, map: (x: number, y: number, w: number, h: number, r: number, b: number) => void): void {
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, g.w * q, g.h * q);
  for (const w of g.parts) {
    c.setTransform(q, 0, 0, q, 0, 0);
    const [x, y, a = 0, b = 0, r = 0] = w.at, ink = w.ink ?? g.ink, dim = g.dim, hot = w.hot ?? g.hot;
    const say = (t: string, u: number, v: number, size: number, col: string, al: CanvasTextAlign = 'center', wt = 700): void => { c.font = face(size, wt); c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(t, u, v); };
    // (what the painting has there goes first)
    const ground = w.bg ?? g.bg, wipe = (x0: number, y0: number, x1: number, y1: number, rd = 2): void => {
      if (ground === 'none') return;
      c.fillStyle = ground; if (w.soft) { c.shadowColor = ground; c.shadowBlur = w.soft * q; }
      c.beginPath(); c.roundRect(x0, y0, x1 - x0, y1 - y0, rd); c.fill(); c.shadowBlur = 0; c.shadowColor = 'transparent';
    };
    if (w.k === 'wipe') { c.fillStyle = w.bg ?? g.bg; c.beginPath(); c.roundRect(x, y, a, b, r); c.fill(); }
    else if (w.k === 'map') { c.setTransform(1, 0, 0, 1, 0, 0); map(x * q, y * q, a * q, b * q, r * q, q * (w.size ?? 1)); }
    else if (w.k === 'dial') {
      // a round clock with its hand, its marks as the design has them
      const marks = w.marks ?? ['0', '1', '2', '3', '4', '5', '6', '7'], n = marks.length, top = w.top ?? 1, unit = top / (Number(marks[n - 1]) || 1), at = (t: number): number => A0 + SWEEP * t, lim = w.of === 'revs' ? p[MM.redline] / top : 2;
      c.beginPath(); c.arc(x, y, a, 0, TAU); c.fillStyle = w.bg ?? '#10151a'; c.fill();
      c.beginPath(); c.arc(x, y, a * 0.982, A0, A0 + SWEEP); c.lineWidth = a * 0.035; c.strokeStyle = w.rim ?? '#5f666c'; c.stroke();
      if (lim < 1) { c.beginPath(); c.arc(x, y, a * 0.935, at(lim), at(1)); c.lineWidth = a * 0.07; c.strokeStyle = w.red ?? '#c8402e'; c.stroke(); }
      for (let k = 0; k <= (n - 1) * 5; k++) { const big = k % 5 === 0, t = at(k / ((n - 1) * 5)), i = big ? 0.82 : 0.89; c.beginPath(); c.moveTo(x + Math.cos(t) * a * 0.95, y + Math.sin(t) * a * 0.95); c.lineTo(x + Math.cos(t) * a * i, y + Math.sin(t) * a * i); c.lineWidth = a * (big ? 0.03 : 0.016); c.strokeStyle = big ? ink : w.rim ?? '#5f666c'; c.stroke(); }
      marks.forEach((m, k) => say(m, x + Math.cos(at(k / (n - 1))) * a * 0.66, y + Math.sin(at(k / (n - 1))) * a * 0.66, a * 0.17, ink, 'center', 600));
      const v = reads(w, p), t = at(clamp(v / top, 0, 1.02));
      c.beginPath(); c.moveTo(x + Math.cos(t) * a * 0.3, y + Math.sin(t) * a * 0.3); c.lineTo(x + Math.cos(t) * a * 0.9, y + Math.sin(t) * a * 0.9); c.lineWidth = a * 0.05; c.lineCap = 'round'; c.strokeStyle = hot; c.stroke(); c.lineCap = 'butt';
      say(w.of !== 'revs' ? String(Math.round(v)) : w.name === 'gear' ? gearOf(p) : unit > 500 ? (v / unit).toFixed(1) : String(Math.round(v / unit)), x, y - a * 0.03, a * 0.32, ink, 'center', 800); say(w.of === 'revs' ? `x${Math.round(unit)} rpm` : 'km/h', x, y + a * 0.22, a * 0.13, dim, 'center', 500);
    } else if (w.k === 'arc') {
      // a bar bent round the number: of a scale, or (with no end given) to a little past the redline of whatever wears the design
      const a0 = ((w.from ?? 140) * Math.PI) / 180, a1 = ((w.to ?? 400) * Math.PI) / 180, top = w.top ?? Math.max(1, p[MM.redline] * 1.1), v = reads(w, p), t = a0 + (a1 - a0) * clamp(v / top, 0, 1), wd = b || a * 0.11;
      c.lineWidth = wd + 0.8; c.beginPath(); c.arc(x, y, a, a0, a1); c.strokeStyle = w.rim ?? '#262c33'; c.stroke(); c.lineWidth = wd;
      if (w.of === 'revs') { const l = a0 + (a1 - a0) * clamp(p[MM.redline] / top, 0, 1); if (l < a1 - 0.01) { c.beginPath(); c.arc(x, y, a, l, a1); c.strokeStyle = w.red ?? '#8d2a2c'; c.stroke(); } }
      if (t > a0 + 0.004) { c.beginPath(); c.arc(x, y, a, a0, t); c.strokeStyle = w.of === 'revs' && v > p[MM.redline] * 0.96 ? w.red ?? RED : hot; c.stroke(); }
      if (w.name) {
        // (the painted number under it, out, with no edge to be seen)
        if (ground !== 'none') { const f = c.createRadialGradient(x, y, 0, x, y, a * 0.8); f.addColorStop(0, ground); f.addColorStop(0.88, ground); f.addColorStop(1, `${ground}00`); c.fillStyle = f; c.beginPath(); c.arc(x, y, a * 0.8, 0, TAU); c.fill(); }
        if (w.name === 'speed') { say(String(Math.round(Math.abs(p[MM.along]) * 3.6)), x, y - a * 0.08, a * 0.66, ink, 'center', 800); say('km/h', x, y + a * 0.38, a * 0.2, dim, 'center', 600); }
        else if (w.name === 'gear') say(gearOf(p), x, y - a * 0.08, a * 0.72, ink, 'center', 800);
        else { say((v / 1000).toFixed(1), x, y - a * 0.06, a * 0.5, ink, 'center', 800); say('x1000', x, y + a * 0.34, a * 0.22, dim, 'center', 600); }
      }
    } else if (w.k === 'speed') {
      // the number, its unit under it or (`al` right) after it
      const s = a, side = w.al === 'right', n = String(Math.round(Math.abs(p[MM.along]) * 3.6));
      wipe(x - s * 1.02, y - s * 0.6, x + s * (side ? 1.95 : 1.02), y + s * (side ? 0.55 : 0.92)); say(n, x, y, s, ink, 'center', 800);
      if (side) say('km/h', x + s * 1.02, y + s * 0.18, s * 0.32, dim, 'left', 600); else say('km/h', x, y + s * 0.65, Math.max(9, s * 0.24), dim, 'center', 600);
    }
    else if (w.k === 'gear') {
      if (w.marks) { const s = gearOf(p), on = s === 'R' ? 'R' : s === 'N' ? 'N' : 'D', d = b || a * 1.7; wipe(x - d * (w.marks.length / 2 + 0.1), y - a * 0.8, x + d * (w.marks.length / 2 + 0.1), y + a * 0.8); w.marks.forEach((m, k) => say(m, x + d * (k - (w.marks!.length - 1) / 2), y, m === on ? a * 1.2 : a, m === on ? hot : '#5a6068')); }
      else { wipe(x - a * 0.72, y - a * 0.62, x + a * 0.72, y + a * 0.62); say(gearOf(p), x, y, a, hot, 'center', 800); }
    } else if (w.k === 'clock') { const al = w.al ?? 'center', wd = a * 2.75, x0 = al === 'left' ? x : al === 'right' ? x - wd : x - wd / 2, h = Math.floor(p[MM.hour]) % 24; wipe(x0 - 1, y - a * 0.62, x0 + wd + 1, y + a * 0.62); say(`${two(h)}:${two(Math.floor((p[MM.hour] % 1) * 60))}`, x, y, a, ink, al); }
    else if (w.k === 'bar') {
      // (its end past the redline in red, as a dial's)
      const top = w.top ?? Math.max(1, p[MM.redline] * 1.1), v = reads(w, p) / top, lim = w.of === 'revs' ? p[MM.redline] / top : 1;
      wipe(x - 1, y - 1, x + a + 1, y + b + 1, b / 2); c.save(); c.beginPath(); c.roundRect(x, y, a, b, b / 2); c.clip(); c.fillStyle = w.rim ?? '#262c33'; c.fillRect(x, y, a, b);
      if (lim < 1) { c.fillStyle = w.red ?? '#8d2a2c'; c.fillRect(x + a * lim, y, a * (1 - lim), b); }
      if (v > 0.005) { c.fillStyle = w.of === 'revs' && p[MM.revs] > 0.96 ? RED : hot; c.fillRect(x, y, a * clamp(v, 0, 1), b); } c.restore();
    }
    else if (w.k === 'heading') { const h = ((Math.round(near(p[MM.heading]) * DEG) % 360) + 360) % 360, al = w.al ?? 'center', wd = a * 3.4, x0 = al === 'left' ? x : al === 'right' ? x - wd : x - wd / 2; wipe(x0 - 1, y - a * 0.62, x0 + wd + 1, y + a * 0.62); say(`${['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(h / 45) % 8]} ${h}°`, x, y, a, w.ink ?? dim, al); }
    else if (w.k === 'trip') { const al = w.al ?? 'center', wd = a * 4.6, x0 = al === 'left' ? x : al === 'right' ? x - wd : x - wd / 2; wipe(x0 - 1, y - a * 0.62, x0 + wd + 1, y + a * 0.62); say(`${(p[MM.trip] / 1000).toFixed(1)} km`, x, y, a, w.ink ?? dim, al); }
    else if (w.k === 'radio') card(c, w, g);
    else if (w.k === 'fuel' || w.k === 'temp') gauge(c, w, g, p, wipe);
    else if (w.k === 'warn') lamps(c, p[MM.warn], x, y, a, w.al ?? 'center');
    else if (w.k === 'togo' && p[MM.toGo] > 0) {
      // how far to the waypoint, on the map's corner
      const t = p[MM.toGo] < 950 ? `${Math.round(p[MM.toGo] / 10) * 10} m` : `${(p[MM.toGo] / 1000).toFixed(1)} km`; c.font = face(a, 700); const wd = c.measureText(t).width + a * 2.1;
      c.fillStyle = 'rgba(10,13,16,.9)'; c.beginPath(); c.roundRect(x, y - a * 0.85, wd, a * 1.7, a * 0.4); c.fill(); c.fillStyle = hot; c.beginPath(); c.moveTo(x + a * 0.95, y - a * 0.5); c.lineTo(x + a * 1.35, y + a * 0.45); c.lineTo(x + a * 0.95, y + a * 0.2); c.lineTo(x + a * 0.55, y + a * 0.45); c.fill(); say(t, x + a * 1.65, y, a, ink, 'left');
    }
  }
}
const gearOf = (p: Float32Array): string => (p[MM.gear] < 0 ? 'R' : p[MM.gear] === 0 ? 'N' : String(p[MM.gear]));

/** the tank, the battery or the engine's heat on a vehicle's screens, as its design has them */
function gauge(c: Ctx, w: Widget, g: Glass, p: Float32Array, wipe: (x0: number, y0: number, x1: number, y1: number, r?: number) => void): void {
  const of = w.k as 'fuel' | 'temp', electric = (p[MM.warn] & WARN.electric) !== 0, k = of === 'temp' ? 'warm' : electric ? 'battery' : 'pump';
  const [x, y, a = 0, b = 0, r = 0] = w.at, t = share(of, p), own = w.hot ?? g.hot, ink = tint(of, p, own), say = (v: string, u: number, n: number, size: number, col: string, al: CanvasTextAlign, wt = 700): void => { c.font = face(size, wt); c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(v, u, n); };
  const rail = w.rim ?? 'rgba(255,255,255,.16)', bar = (X: number, Y: number, W: number, H: number): void => { c.fillStyle = rail; c.beginPath(); c.roundRect(X, Y, W, H, H / 2); c.fill(); if (t > 0.01) { c.fillStyle = ink; c.beginPath(); c.roundRect(X, Y, Math.max(H, W * t), H, H / 2); c.fill(); } };
  // (a battery has no heat to show: what is painted there for it goes with the rest)
  const none = of === 'temp' && electric;
  if (w.form === 'bar') { const s = w.size ?? b * 2.6; { const hh = Math.max(b + 3, s) * 0.62; wipe(x - s * 1.3 - 1, y + b / 2 - hh, x + a + 2, y + b / 2 + hh); } if (none) return; if (s) sign(c, k, x - s * 0.75, y + b / 2, s, t < LOW_FUEL && of === 'fuel' ? ink : w.ink ?? g.dim); bar(x, y, a, b); }
  else if (w.form === 'arc') {
    const a0 = ((w.from ?? 140) * Math.PI) / 180, a1 = ((w.to ?? 400) * Math.PI) / 180, ground = w.bg ?? g.bg;
    if (ground !== 'none') { const f = c.createRadialGradient(x, y, 0, x, y, a + b); f.addColorStop(0, ground); f.addColorStop(0.9, ground); f.addColorStop(1, `${ground}00`); c.fillStyle = f; c.beginPath(); c.arc(x, y, a + b, 0, TAU); c.fill(); }
    c.lineWidth = b; c.lineCap = 'round'; c.beginPath(); c.arc(x, y, a, a0, a1); c.strokeStyle = rail; c.stroke(); if (t > 0.005 && !none) { c.beginPath(); c.arc(x, y, a, a0, a0 + (a1 - a0) * t); c.strokeStyle = ink; c.stroke(); } c.lineCap = 'butt';
    if (none) return;
    say(worded(of, p).replace(' %', '%'), x, y - a * 0.05, a * 0.44, w.ink ?? g.ink, 'center', 800); sign(c, k, x, y + a * 0.5, a * 0.4, of === 'fuel' && t < LOW_FUEL ? ink : g.dim);
  } else if (w.form === 'steps') {
    // five, one over the other, what is under them in words
    wipe(x - 2, y - 2, x + a + 2, y + b + (w.size ?? 11) * 2); if (none) return;
    sign(c, k, x + a / 2, y - 12, 13, of === 'fuel' && t < LOW_FUEL ? ink : g.dim);
    for (let n = 0; n < 5; n++) { const h = b / 5; c.fillStyle = (5 - n) / 5 <= t + 0.1 ? ink : rail; c.fillRect(x, y + n * h, a, h * 0.62); }
    say(worded(of, p).replace(' °C', '°'), x + a / 2, y + b + (w.size ?? 11) * 1.3, w.size ?? 11, w.ink ?? g.ink, 'center', 600);
  } else if (w.form === 'text') { const al = w.al ?? 'left', s = a, v = w.top ? String(Math.round(p[MM.fuel] * w.top)) : worded(of, p), wd = b || s * 4, x0 = al === 'left' ? x : al === 'right' ? x - wd : x - wd / 2; wipe(x0 - 2, y - s * 0.66, x0 + wd + 2, y + s * 0.66); if (!none) say(v, x, y, s, of === 'fuel' && t < LOW_FUEL ? ink : of === 'temp' && p[MM.temp] >= WARM ? ink : w.ink ?? g.ink, al); }
  else if (w.form === 'box') {
    // a card of its own: its name, how much, a bar at its foot
    wipe(x, y, x + a, y + b, r || 8);
    const q = Math.min(b * 0.14, 9), big = w.size ?? Math.min(20, b * 0.34); if (none) { say('Electric', x + q * 1.4, y + b / 2, big * 0.7, g.dim, 'left', 600); return; }
    say(of === 'temp' ? 'Engine' : electric ? 'Battery' : 'Fuel', x + q * 1.4, y + b * 0.24, Math.max(9.5, big * 0.6), g.dim, 'left', 600); say(worded(of, p), x + q * 1.4, y + b * 0.54, big, ink === own ? w.ink ?? g.ink : ink, 'left', 800);
    sign(c, k, x + a - q * 1.4 - big * 0.5, y + b * 0.4, big * 1.05, ink === own ? g.dim : ink); bar(x + q * 1.4, y + b * 0.8, a - q * 2.8, Math.max(2.4, b * 0.06));
  }
}

/** the radio on a dashboard: the station's picture, its name and place on the dial, what is on and how far through it. Laid out by the room it has: a tall card, a low one, or a
 *  strip that is only there for a moment after a change (`flash`) where the design has no radio of its own */
function card(c: Ctx, w: Widget, g: Glass): void {
  const k = radio, now = Date.now();
  if (w.form === 'flash' && (!k || now >= k.until)) return;
  const [x, y, a, b, r = 8] = w.at, ink = w.ink ?? g.ink, dim = g.dim;
  if (w.form === 'open') { open(c, w, g, k, now); return; }
  c.fillStyle = w.bg ?? g.bg; c.beginPath(); c.roundRect(x, y, a, b, r); c.fill();
  if (!k) return;
  const tall = b >= 80, u = clamp(Math.min(a * 0.055, tall ? 9 : b * 0.14), 5, 9), s = w.size ?? (tall ? Math.min(44, b * 0.42, a * 0.3) : Math.min(40, b - u * 2 - 5)), X = x + u + s + u, W = a - s - u * 3, line = (t: string, u_: number, v: number, size: number, col: string, max: number, wt = 600): void => { const f = face(size, wt), m = fit(c, t, max, f); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(m, u_, v); };
  cover(c, k, x + u, y + u, s);
  const n = clamp(s * 0.38, 11, 17), part = k.long > 0 && k.is === 'on' ? clamp((now - k.began) / k.long, 0, 1) : 0, played = (X0: number, Y: number, L: number): void => { c.fillStyle = 'rgba(128,140,150,.35)'; c.beginPath(); c.roundRect(X0, Y, L, 2.6, 1.3); c.fill(); if (part > 0) { c.fillStyle = k.colour; c.beginPath(); c.roundRect(X0, Y, Math.max(2.6, L * part), 2.6, 1.3); c.fill(); } };
  // (a long name a little smaller before it is cut)
  c.font = face(n, 800);
  line(k.name, X, y + u + s * (k.freq || k.song ? 0.28 : 0.52), c.measureText(k.name).width > W ? n * 0.84 : n, k.is === 'on' || k.is === 'tuning' ? ink : dim, W, 800);
  // (a volume just changed is shown where the time is)
  const loud = k.volume >= 0 && now < k.until, loudness = (X0: number, Y: number, L: number): void => { c.fillStyle = 'rgba(128,140,150,.35)'; c.beginPath(); c.roundRect(X0, Y, L, 4, 2); c.fill(); if (k.volume > 0) { c.fillStyle = ink; c.beginPath(); c.roundRect(X0, Y, Math.max(4, L * k.volume), 4, 2); c.fill(); } };
  if (!tall) { line(song(c, k, W, face(n * 0.82, 600)) || k.freq, X, y + u + s * 0.74, n * 0.82, dim, W); if (loud) loudness(x + u, y + b - u - 2.5, a - u * 2); else if (k.is === 'on' || k.is === 'tuning') played(x + u, y + b - u - 1, a - u * 2); return; }
  line(k.freq, X, y + u + s * 0.74, n * 0.82, dim, W);
  const left = b - u - s, two_ = left > 46 && !!k.artist, f = clamp(left * 0.24, 10, 14), Y = y + u + s;
  if (two_) { line(k.song, x + u, Y + left * 0.24, f, ink, a - u * 2, 700); line(k.artist, x + u, Y + left * 0.24 + f * 1.25, f * 0.88, dim, a - u * 2); } else line(k.is === 'tuning' ? 'Tuning…' : song(c, k, a - u * 2, face(f, 600)), x + u, Y + left * 0.36, f, k.is === 'on' ? ink : dim, a - u * 2, 600);
  if (loud) loudness(x + u, y + b - u - 4, a - u * 2); else if (k.is === 'on' || k.is === 'tuning') played(x + u, y + b - u - 3, a - u * 2);
}

/** the radio with a screen to itself and a drawing on it, which stays: the station at its left, what is on at its right, how far through along its foot */
function open(c: Ctx, w: Widget, g: Glass, k: RadioCard | null, now: number): void {
  const [x, y, a, b] = w.at, half = a * 0.46, ink = w.ink ?? g.ink, put = (t: string, u: number, v: number, size: number, col: string, al: CanvasTextAlign, wt: number, max = half): void => { const m = fit(c, t, max, face(size, wt)); c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(m, u, v); };
  c.fillStyle = w.bg ?? g.bg; c.fillRect(x, y, half + 8, 46); c.fillRect(x + a - half, y, half, 34); c.fillRect(x, y + b - 10, a, 10);
  if (!k) return;
  const live = k.is === 'on' || k.is === 'tuning', X = x + 8, L = a - 12, Y = y + b - 5, loud = k.volume >= 0 && now < k.until;
  put(k.name, X, y + 16, 18, live ? ink : g.dim, 'left', 700); put(k.is === 'tuning' ? `${k.freq} · tuning` : k.freq || (k.song && !k.artist ? k.song : ''), X, y + 36, 13, g.dim, 'left', 600);
  if (k.freq && k.is !== 'tuning') { put(k.song, x + a - 4, y + 12, 13.5, ink, 'right', 700); put(k.artist, x + a - 4, y + 27, 11.5, g.dim, 'right', 600); }
  if (!live && !loud) return;
  const t = loud ? k.volume : k.long > 0 && k.is === 'on' ? clamp((now - k.began) / k.long, 0, 1) : 0, h = loud ? 4 : 2.6;
  c.fillStyle = 'rgba(128,140,150,.35)'; c.beginPath(); c.roundRect(X, Y - h / 2, L, h, h / 2); c.fill();
  if (t > 0) { c.fillStyle = loud ? ink : k.colour; c.beginPath(); c.roundRect(X, Y - h / 2, Math.max(h, L * t), h, h / 2); c.fill(); }
}
