// The surf page's buttons: a boat sent past the eye, and the rain. Dev only.
import type { SeaLife } from '../render/seaLife';
import type { BoatRuns } from '../render/water/boatRuns';
import { surfFish } from './surfFish';

interface Here {
  runs: BoatRuns | null;
  /** how high the ground stands (m), east and north */
  ground(x: number, y: number): number;
  /** what lies there already, which she keeps clear of: east, north */
  lie: readonly (readonly [number, number])[];
  /** where the eye stands and the way it looks, east and north */
  eye(): { x: number; y: number; dx: number; dy: number };
  /** the eye put there: east and north, m over the water, the way it looks and how far down (degrees) */
  look(x: number, y: number, up: number, heading: number, pitch: number): void;
  rain(how: number): void;
  life(): Promise<SeaLife> | null;
  hard: number;
  /** what the editor's panes take of the page's right side (px) */
  right: number;
}

/** a way across the picture that has water under a keel all along it: as near as that is, and as square to the look as it can be; its middle is before the eye */
function crossing(h: Here, reach: number, keel: number, room: number): [[number, number], [number, number]] | null {
  const e = h.eye(), l = Math.hypot(e.dx, e.dy) || 1, dx = e.dx / l, dy = e.dy / l;
  for (let off = 16; off < 260; off += 8) for (const turn of [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.15, -1.15]) {
    const cx = e.x + dx * off, cy = e.y + dy * off, ax = dy * Math.cos(turn) + dx * Math.sin(turn), ay = -dx * Math.cos(turn) + dy * Math.sin(turn);
    let deep = true;
    for (let k = -reach; k <= reach && deep; k += 6) deep = h.ground(cx + ax * k, cy + ay * k) < -keel;
    // (near enough to rock them, and no nearer: `room` is what she turns in at either end)
    for (const b of h.lie) { const px = b[0] - cx, py = b[1] - cy; if (Math.abs(px * ay - py * ax) < 12 + room && Math.abs(px * ax + py * ay) < reach + 12 + room) deep = false; }
    if (deep) return [[cx - ax * reach, cy - ay * reach], [cx + ax * reach, cy + ay * reach]];
  }
  return null;
}

/** what it returns, called every frame, keeps the eye with the boat that is watched */
export function surfBar(h: Here): () => void {
  // where she is watched from: from here, from behind her, from high over her; and she: the way she is followed by, when she is through
  let from = 1;
  let she: { dx: number; dy: number; end: number; jet: boolean; slow: boolean } | null = null;
  const bar = document.createElement('div'), note = document.createElement('span');
  bar.style.cssText = `position:fixed;left:calc(50% - ${h.right / 2}px);bottom:14px;transform:translateX(-50%);display:flex;gap:6px;align-items:center;padding:6px 8px;border-radius:9px;background:#0e1a20d9;color:#dfe9ec;font:12px/1 system-ui,sans-serif;z-index:5;max-width:calc(96vw - ${h.right}px);flex-wrap:wrap;justify-content:center`;
  const button = (name: string, tip: string, on: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = name; b.title = tip;
    b.style.cssText = 'border:0;border-radius:6px;padding:7px 10px;background:#24363f;color:inherit;font:inherit;cursor:pointer';
    b.onclick = () => { on(); b.blur(); };
    bar.append(b);
    return b;
  };
  const word = (t: string): void => { const s = document.createElement('span'); s.textContent = t; s.style.cssText = 'opacity:.65;margin:0 2px 0 6px'; bar.append(s); };
  let said = 0;
  const say = (t: string): void => { note.textContent = t; clearTimeout(said); said = window.setTimeout(() => { note.textContent = ''; }, 4000); };
  if (h.runs) {
    word('Send past');
    const send = (craft: 0 | 1, speed: number, reach: number) => (): void => {
      const room = (speed * speed) / (craft ? 6 : 1.5), way = crossing(h, reach, 3.5, room) ?? crossing(h, reach, 1.4, room) ?? crossing(h, reach * 0.5, 1.4, 3);
      if (!way) { say('Turn to the sea first'); return; }
      const half = Math.hypot(way[1][0] - way[0][0], way[1][1] - way[0][1]) / 2;
      // (she comes in from the side with her wake behind her already)
      // (she gathers way first: run.rs CRAFTS)
      const gathers = craft ? 2.6 : 0.35, to = (m: number): number => m / speed + speed / (2 * gathers), into = to(half * 0.75);
      void h.runs!.pass(craft, way[0], way[1], speed, into).then(() => { she = { dx: 0, dy: 0, end: to(2 * half - (craft ? 25 : 12)), jet: craft === 1, slow: speed < 3 }; });
    };
    button('Canoe', 'A canoe at 6 m/s', send(0, 6, 110));
    button('Slow canoe', 'A canoe at walking pace', send(0, 2, 45));
    button('Jet ski', 'A jet ski at 13 m/s', send(1, 13, 140));
    button('None', 'She goes', () => { she = null; void h.runs!.passed(); });
    word('Watch');
    const ways = ['From here', 'Behind', 'Above'].map((name, k) => button(name, ['The eye stays where it is', 'The eye goes along behind her; drag or press a key to let go', 'The eye goes along high over her'][k], () => { from = k; lit(); }));
    const lit = (): void => ways.forEach((b, k) => { b.style.background = k === from ? '#14808f' : '#24363f'; });
    lit();
  }
  const fish = surfFish({ life: h.life, ground: h.ground, look: h.look, say, mine: () => { she = null; } });
  word('Fish');
  const kinds = document.createElement('select');
  kinds.title = 'Beside one of them under the water, along with it; drag or press a key to let go';
  kinds.style.cssText = 'border:0;border-radius:6px;padding:6px 4px;background:#24363f;color:inherit;font:inherit;max-width:116px';
  kinds.append(new Option('Swim beside…', ''), ...fish.kinds.map(([id, name]) => new Option(name, id)), new Option('A hunt', 'chase:white'));
  kinds.onchange = () => { if (kinds.value) void fish.beside(kinds.value); kinds.blur(); };
  bar.append(kinds);
  button('Shoal', 'Sardinella from over the water', () => { void fish.over('sardinella'); });
  button('Mullet', 'A mullet leaps', () => { void fish.leap('mullet'); });
  button('Dolphinfish', 'A dolphinfish leaps', () => { void fish.leap('dolphinfish'); });
  button('The catch', 'In pans, on the sand and on a sheet by the canoes', () => fish.caught());
  word('Rain');
  let hard = h.hard;
  const all: HTMLButtonElement[] = [], mark = (b: HTMLButtonElement | undefined): void => { for (const o of all) o.style.background = o === b ? '#14808f' : '#24363f'; };
  for (const [name, how] of [['Dry', 0], ['Drizzle', 0.15], ['Rain', 0.5], ['Downpour', 1]] as const) {
    const b = button(name, `Rain at ${how}`, () => { h.rain(how); hard = how; mark(b); });
    all.push(b);
    if (how === h.hard) mark(b);
  }
  word('Go to');
  // (a page of its own: the lagoon's water is only made where it is what one looks at)
  const u = new URL(location.href), there = u.searchParams.get('view') === 'korle';
  u.searchParams.set('view', there ? 'sea' : 'korle');
  button(there ? 'Beach' : 'Lagoon', there ? 'Back to the beach' : 'Korle lagoon', () => { u.searchParams.set('rain', String(hard)); location.href = u.href; });
  bar.append(note);
  document.body.append(bar);
  // (the eye is his the moment he takes it)
  const free = (e: Event): void => { if (!bar.contains(e.target as Node)) { she = null; fish.free(); } };
  for (const k of ['pointerdown', 'wheel', 'keydown'] as const) addEventListener(k, free, { capture: true, passive: true });
  return () => {
    fish.tick();
    if (!she || from === 0) return;
    const a = h.runs!.sentAt();
    if (!a.length || h.runs!.clock > she.end) { she = null; return; }
    // (by the way she goes, taken gently: she steers)
    const g = she.dx === 0 && she.dy === 0 ? 1 : 0.06, dx = she.dx + (a[2] - she.dx) * g, dy = she.dy + (-a[3] - she.dy) * g, l = Math.hypot(dx, dy) || 1;
    she.dx = dx / l; she.dy = dy / l;
    const back = from === 1 ? (she.jet ? 16 : she.slow ? 19 : 34) : she.jet ? 34 : 38, side = from === 1 ? 4 : 0, up = from === 1 ? (she.jet ? 6 : she.slow ? 7 : 12) : 40;
    const x = a[0] - she.dx * back + she.dy * side, y = -a[1] - she.dy * back - she.dx * side;
    h.look(x, y, up, (Math.atan2(she.dx, she.dy) * 180) / Math.PI, from === 1 ? -19 : -50);
  };
}
