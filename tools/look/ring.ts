// The look check's camera (.claude/skills/look-check): sets the game's camera to each view of a site, waits for the
// city to stream in and settle, and saves the frame through the look server (tools/vite.look.config.ts, :5271,
// POST /__shot/<site>/<view>.jpg into docs/screens/look). Not part of the game: the page imports it from the pane.
//
//   const L = await import('/tools/look/ring.ts');
//   const site = { name: 'alajo', x: 187, y: -2300, z: 7.5, r: 60 };   // centre (local m), its level, its reach
//   await L.shoot(site, L.ring(site));                                  // the standard ring: about 30 views
//   await L.shoot(site, [L.at('under_n', 190, -2280, 9.2, 180, 8)]);    // the site's own views (below, on, details)
//   await L.shoot(site, L.along('n6', [[120, -2230], [260, -2330]], 1.3)); // driver's eye along a road, both ways
//
// Coordinates are the game's local metres (x east, y north), z the camera's height above the datum, hd the heading
// (degrees clockwise from north), p the pitch (degrees, up positive). The camera cannot go under the terrain's
// height + 1.7 m (src/camera/freecam.ts), so a view from below stands on the street under the deck.

export interface Site { name: string; x: number; y: number; z: number; r: number }
export interface View { id: string; x: number; y: number; z: number; hd: number; p: number; fov?: number }

type Api = {
  game?: { o: { free: { set(v: { x: number; y: number; z: number; yaw: number; pitch: number }): void }[] } };
  look(x: number, y: number, agl: number, heading: number, pitch: number): void;
  idle(ms?: number): Promise<boolean>;
  groundAt?(x: number, y: number): number;
  setFov?(deg?: number): void;
};
const api = (): Api => (window as unknown as { __accra: Api }).__accra;
// (waits on a worker's timer: a page's own timers are held to one a second, then one a minute, while the pane is not on
// screen; tools/look/run.html drives the frames the same way)
const pending = new Map<number, () => void>();
let sleeper: Worker | null = null, nSleep = 0;
const wait = (ms: number): Promise<void> => new Promise((res) => {
  if (!sleeper) {
    sleeper = new Worker(URL.createObjectURL(new Blob(['onmessage = (e) => setTimeout(() => postMessage(e.data[0]), e.data[1]);'], { type: 'text/javascript' })));
    sleeper.onmessage = (e: MessageEvent<number>) => { const f = pending.get(e.data); pending.delete(e.data); f?.(); };
  }
  const k = ++nSleep;
  pending.set(k, res);
  sleeper.postMessage([k, ms]);
});
const DIRS: [string, number][] = [['n', 0], ['ne', 45], ['e', 90], ['se', 135], ['s', 180], ['sw', 225], ['w', 270], ['nw', 315]];

/** the terrain's height (the game's own sampler) */
export const ground = (x: number, y: number): number => api().groundAt?.(x, y) ?? 0;

/** a view at (x, y, z) looking along heading hd with pitch p */
export const at = (id: string, x: number, y: number, z: number, hd: number, p: number, fov?: number): View => ({ id, x, y, z, hd, p, fov });

/** a view at (x, y, z) looking at the point (tx, ty, tz) */
export const toward = (id: string, x: number, y: number, z: number, tx: number, ty: number, tz: number, fov?: number): View => {
  const dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy);
  return { id, x, y, z, hd: (Math.atan2(dx, dy) * 180) / Math.PI, p: (Math.atan2(tz - z, Math.max(d, 1e-3)) * 180) / Math.PI, fov };
};

/** the standard ring round a site: top-down and four oblique aerials, eight far views, eight from the middle
 *  distance and eight at eye level, all looking at the centre. `sets` picks some of 'air', 'far', 'mid', 'eye' */
export const ring = (s: Site, sets: string[] = ['air', 'far', 'mid', 'eye']): View[] => {
  const v: View[] = [];
  const out = (hd: number, d: number) => [s.x + d * Math.sin((hd * Math.PI) / 180), s.y + d * Math.cos((hd * Math.PI) / 180)];
  if (sets.includes('air')) {
    v.push(at('air_top', s.x, s.y, s.z + Math.max(2.3 * s.r, 120), 0, -89.9));
    for (const [n, hd] of DIRS.filter((_, i) => i % 2 === 0)) {
      const [x, y] = out(hd, 1.6 * s.r);
      v.push(toward(`air_${n}`, x, y, s.z + 1.2 * s.r, s.x, s.y, s.z));
    }
  }
  if (sets.includes('far')) for (const [n, hd] of DIRS) {
    const d = Math.max(6 * s.r, 350), [x, y] = out(hd, d);
    v.push(toward(`far_${n}`, x, y, Math.max(ground(x, y), s.z) + 30, s.x, s.y, s.z));
  }
  if (sets.includes('mid')) for (const [n, hd] of DIRS) {
    const [x, y] = out(hd, 2 * s.r);
    v.push(toward(`mid_${n}`, x, y, ground(x, y) + 12, s.x, s.y, s.z));
  }
  if (sets.includes('eye')) for (const [n, hd] of DIRS) {
    const [x, y] = out(hd, 1.1 * s.r), g = ground(x, y);
    v.push(toward(`eye_${n}`, x, y, g + 1.7, s.x, s.y, Math.max(s.z, g) + 2));
  }
  return v;
};

/** a small orbit round one part (a pier, a joint, a wall end): `n` views at distance d, height h above (x, y, z) */
export const orbit = (id: string, x: number, y: number, z: number, d: number, h: number, n = 8): View[] =>
  Array.from({ length: n }, (_, i) => {
    const hd = (i * 360) / n, cx = x + d * Math.sin((hd * Math.PI) / 180), cy = y + d * Math.cos((hd * Math.PI) / 180);
    return toward(`${id}_${Math.round(hd)}`, cx, cy, z + h, x, y, z);
  });

/** driver's-eye views along a road (a polyline of local x, y), both ways, every `every` metres: the camera `eye`
 *  above the drawn ground at each point (pass `zs`, one height per point, where the road is on a deck the terrain
 *  does not know) and looking `ahead` metres down the road */
export const along = (id: string, line: [number, number][], eye = 1.3, every = 30, ahead = 40, zs?: number[]): View[] => {
  const pts: [number, number, number][] = [];
  let next = 0, run = 0;                                   // (spaced by distance along the whole line, not per segment)
  for (let i = 0; i + 1 < line.length; i++) {
    const [ax, ay] = line[i], [bx, by] = line[i + 1], L = Math.hypot(bx - ax, by - ay);
    const za = zs ? zs[i] : NaN, zb = zs ? zs[i + 1] : NaN;
    while (next <= run + L) {
      const t = L > 0 ? (next - run) / L : 0, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
      pts.push([x, y, zs ? za + (zb - za) * t : ground(x, y)]);
      next += every;
    }
    run += L;
  }
  const [lx, ly] = line[line.length - 1];
  pts.push([lx, ly, zs ? zs[zs.length - 1] : ground(lx, ly)]);
  const v: View[] = [];
  const look = (k: number, dir: 1 | -1, tag: string) => {
    let j = k, d = 0;
    while (j + dir >= 0 && j + dir < pts.length && d < ahead) { d += Math.hypot(pts[j + dir][0] - pts[j][0], pts[j + dir][1] - pts[j][1]); j += dir; }
    if (j === k) return;
    const [x, y, z] = pts[k], [tx, ty, tz] = pts[j];
    v.push(toward(`${id}_${tag}${String(k).padStart(2, '0')}`, x, y, z + eye, tx, ty, tz + eye));
  };
  for (let k = 0; k < pts.length; k++) look(k, 1, 'f');
  for (let k = pts.length - 1; k >= 0; k--) look(k, -1, 'b');
  return v;
};

type Row = [number, number, number, number, number, number, number];   // x, y, along, road, ground, width, lanes
/** the views of a viaduct site from its routes file (`/blender/sites/<id>-routes.json`, written by viaducts.py; rows
 *  relative to its anchor and ground): along each route within `within` m of the anchor at the driver's eye, both ways
 *  (`rt_<route>_f/b..`); and where it is raised more than 3.5 m, every `every` m, one view from the ground under its
 *  middle looking along it and up (`un_<route>..`) and one from the ground beside it looking at its edge and soffit
 *  (`by_<route>..`, on the side given by `side`: 1 right of the route's direction, -1 left) */
export const routeViews = async (file: string, within = 250, every = 45, side = 1): Promise<View[]> => {
  const d = await (await fetch(file)).json() as { anchor: [number, number]; ground: number; routes: Record<string, { route: Row[] }> };
  const [ax, ay] = d.anchor, g0 = d.ground, v: View[] = [];
  for (const [name, r] of Object.entries(d.routes)) {
    const rows = r.route.filter((q) => Math.hypot(q[0], q[1]) < within);
    if (rows.length < 2) continue;
    v.push(...along(`rt_${name}`, rows.map((q) => [q[0] + ax, q[1] + ay] as [number, number]), 1.3, every, 50, rows.map((q) => q[3] + g0)));
    let last = -1e9;
    for (let i = 1; i + 1 < rows.length; i++) {
      const q = rows[i], h = q[3] - q[4];
      if (h < 3.5 || q[2] - last < every) continue;
      last = q[2];
      const [px, py] = [rows[i + 1][0] - rows[i - 1][0], rows[i + 1][1] - rows[i - 1][1]], L = Math.hypot(px, py) || 1;
      const tx = px / L, ty = py / L, nx = ty * side, ny = -tx * side;          // (right of the direction, for side 1)
      const x = q[0] + ax, y = q[1] + ay, zr = q[3] + g0, gz = ground(x, y);
      const k = String(Math.round(q[2])).padStart(4, '0');
      v.push(toward(`un_${name}_${k}`, x, y, gz + 1.7, x + tx * 30, y + ty * 30, zr - 1.5));
      const o = q[5] / 2 + 8, bx = x + nx * o, by = y + ny * o;
      v.push(toward(`by_${name}_${k}`, bx, by, ground(bx, by) + 1.7, x, y, zr - 1.0));
    }
  }
  return v;
};

/** the views along every road an earthworks site designed (`/blender/sites/cut-<id>.json`, or a scratch run's copy
 *  served from the project; earthworks.py writes it: roads relative to its anchor and datum): the driver's eye both
 *  ways every `every` m (`<un|ov><id>_f/b..`, `rail_..` on foot along the track). `anchor` overrides the file's when
 *  the game places the model at another one */
export const siteViews = async (file: string, every = 35): Promise<View[]> => {
  const d = await (await fetch(file)).json() as { anchor: [number, number]; datum: number;
    roads: { id: number; over: boolean; rail?: boolean; pts: [number, number, number][] }[] };
  const [ax, ay] = d.anchor, v: View[] = [];
  for (const r of d.roads) {
    if (r.pts.length < 2) continue;
    const id = r.rail ? 'rail' : (r.over ? 'ov' : 'un') + String(r.id).slice(-4);
    v.push(...along(id, r.pts.map((p) => [p[0] + ax, p[1] + ay] as [number, number]), r.rail ? 1.7 : 1.3, every, 45, r.pts.map((p) => p[2] + d.datum)));
  }
  return v;
};

/** the frame as the screen has it, right after the game's next frame */
const grab = (q: number): Promise<string> => new Promise((res) => requestAnimationFrame(() => {
  const c = document.getElementById('c') as HTMLCanvasElement;
  res(c.toDataURL('image/jpeg', q));
}));

/** each view: the camera set, the city streamed in, a settle, the frame saved as docs/screens/look/<site>/<id>.jpg.
 *  Returns the files written. `settle` ms after the stream goes idle (shadows, AO, the sky's reprojection) */
export const shoot = async (s: Site | string, views: View[], o: { settle?: number; q?: number; fov?: number } = {}): Promise<string[]> => {
  const A = api(), name = typeof s === 'string' ? s : s.name, done: string[] = [];
  const free = A.game?.o.free[0];
  for (const v of views) {
    A.setFov?.(v.fov ?? o.fov ?? 56.8);
    const yaw = (-v.hd * Math.PI) / 180, pitch = (v.p * Math.PI) / 180;
    if (free) free.set({ x: v.x, y: v.z, z: -v.y, yaw, pitch });
    else A.look(v.x, v.y, v.z - ground(v.x, v.y), v.hd, v.p);
    await wait(600);
    await A.idle(60000);
    await wait(o.settle ?? 2200);
    const file = `${name}/${v.id}.jpg`;
    const r = await fetch(`/__shot/${file}`, { method: 'POST', body: await grab(o.q ?? 0.9) });
    if (r.ok) done.push(file);
  }
  A.setFov?.();
  return done;
};
