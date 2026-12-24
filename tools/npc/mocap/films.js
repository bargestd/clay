// The whole set of films the moves are looked at by (film.js), so every reshoot is the same: on the moves page,
//   const A = await import('/tools/npc/mocap/films.js'); window.done = 0; window.log = {}; A.all(/vault/).then(() => { window.done = 1; });
import * as F from '/tools/npc/mocap/film.js';
const side = { round: 90, d: 4.6, h: 1.2, up: 0.8, flat: true }, back = { round: 150, d: 4.2, h: 1.6, up: 0.8, flat: true };
const N = { n: 20, cols: 5, every: 9, w: 360, hh: 300 };
const run = ['KeyW', 'ShiftLeft'], walk = ['KeyW', 'ControlLeft'], jog = ['KeyW'];
const dive = () => ({ pg }) => pg.scene('moves', { what: 4 });
/** south faces are seen from in front and to one side: behind are the other blocks */
const south = { round: 50, d: 7, h: 2.2, up: 2.0, flat: true, fov: 52 };
export const FILMS = {
  crouch: { at: [-60, 30, 0], cam: { round: 90, d: 3.6 }, press: 'crouch', when: 0.1, from: 0, every: 12, n: 10 },
  crouchwalk: { at: [-60, 30, 0], cam: { round: 60, d: 3.6 }, press: 'crouch', when: 0.1, keys: jog, from: 0.5, every: 10 },
  bar: { at: [12, -12.6, 0], cam: { round: 172, d: 3.6, h: 0.9, up: 0.8 }, press: 'crouch', when: 0, keys: jog, from: 0.8, every: 20 },
  crouchsquat: { at: [-60, 30, 0], cam: { round: 60, d: 3.6 }, press: 'crouch', when: 0.1, then: [[1.4, ({ g, BTN }) => g.press(BTN.crouch)], [4.2, ({ g, BTN }) => g.press(BTN.crouch)]], from: 0.8, every: 32 },
  v43stand: { at: [-40, -12.9, 0], cam: side, press: 'jump', when: 0 },
  v43walk: { at: [-40, -10, 0], cam: side, keys: walk, press: 'jump', when: 1.2, from: 2.0 },
  v43run: { at: [-40, 0, 0], cam: side, keys: run, press: 'jump', when: 1.9, from: 1.8 },
  v62stand: { at: [-36, -12.9, 0], cam: side, press: 'jump', when: 0 },
  v62walk: { at: [-36, -10, 0], cam: side, keys: walk, press: 'jump', when: 1.2, from: 2.0 },
  v62run: { at: [-36, 0, 0], cam: side, keys: run, press: 'jump', when: 1.9, from: 1.8 },
  v81stand: { at: [-32, -12.7, 0], cam: side, press: 'jump', when: 0 },
  v81walk: { at: [-32, -10, 0], cam: side, keys: walk, press: 'jump', when: 1.3, from: 1.7 },
  v81run: { at: [-32, 0, 0], cam: side, keys: run, press: 'jump', when: 1.7, from: 2.0 },
  v81jog: { at: [-32, -4, 0], cam: side, keys: jog, press: 'jump', when: 2.6, from: 2.5 },
  v98walk: { at: [-28, -10, 0], cam: side, keys: walk, press: 'jump', when: 1.3, from: 1.4 },
  v98run: { at: [-28, 0, 0], cam: side, keys: run, press: 'jump', when: 1.7, from: 2.0 },
  vdive: { at: [-32, 0, 0], cam: side, keys: run, then: [[1.75, dive()]], from: 1.9, every: 11 },
  on62: { at: [-23, -12.5, 0], cam: side, press: 'jump', when: 0, every: 11 },
  on86: { at: [-19, -12.4, 0], cam: side, press: 'jump', when: 0, every: 11 },
  on110run: { at: [-15, -2, 0], cam: side, keys: run, press: 'jump', when: 1.4, from: 1.3, every: 10 },
  wall15: { at: [-9, -12, 0], cam: { ...side, d: 5.4, up: 1.3, h: 1.6, flat: false }, press: 'jump', when: 0, from: 1.0, every: 16 },
  wall20: { at: [-5, -12, 0], cam: { ...side, d: 5.4, up: 1.3, h: 1.6, flat: false }, press: 'jump', when: 0, from: 1.0, every: 16 },
  wall25: { at: [-1, -12, 0], cam: { ...side, d: 5.4, up: 1.3, h: 1.6, flat: false }, press: 'jump', when: 0, from: 1.0, every: 16 },
  wall35: { at: [3, -12, 0], cam: { ...side, d: 5.5, flat: false }, press: 'jump', when: 0, keys: jog, every: 30 },
  wall50: { at: [7, -12, 0], cam: { ...back, d: 5.5, flat: false }, press: 'jump', when: 0, keys: jog, every: 45 },
  wall35down: { at: [3, -12.6, 0], cam: { ...side, d: 5, flat: false }, press: 'jump', when: 0, keys: jog, then: [[2.2, ({ key }) => { key('KeyW', false); key('KeyS', true); }]], from: 1.4, every: 16 },
  ladderup: { at: [18, -13, 0], cam: { ...side, d: 5, flat: false }, press: 'jump', when: 0, keys: jog, every: 45 },
  ladderback: { at: [18, -13, 0], cam: { round: 160, d: 4, h: 1.6, up: 1.0 }, press: 'jump', when: 0, keys: jog, every: 45 },
  ladderlean: { at: [24, -12.2, 0], cam: { ...side, d: 5, flat: false }, press: 'jump', when: 0, keys: jog, every: 45 },
  ladderdown: { at: [18, -14.7, 180], cam: { turn: 0, round: 40, d: 5, h: 1.4, up: 0.8 }, press: 'jump', when: 0, then: [[0.9, ({ key }) => key('KeyW', true)]], every: 40 },
  jumpstand: { at: [-60, 30, 0], cam: { round: 90, d: 4.4, flat: true }, press: 'jump', when: 0.1 },
  jumpjog: { at: [-60, 30, 0], cam: { round: 90, d: 4.4, flat: true }, keys: jog, press: 'jump', when: 1.0, from: 0.9 },
  jumprun: { at: [-60, 30, 0], cam: { round: 60, d: 4.4, flat: true }, keys: run, press: 'jump', when: 1.2, from: 1.1 },
  drop10: { at: [-40, 16.4, 180], cam: south, press: 'jump', when: 0, every: 8 },
  drop20: { at: [-30, 16.4, 180], cam: south, press: 'jump', when: 0, every: 10 },
  drop30: { at: [-25, 16.4, 180], cam: south, press: 'jump', when: 0, every: 10 },
  drop30run: { at: [-25, 13, 180], cam: { ...south, d: 8.5, fov: 58 }, keys: run, press: 'jump', when: 0.62, from: 0.7, every: 14 },
  drop40run: { at: [-20, 13, 180], cam: { ...south, d: 9, up: 2.6, fov: 60 }, keys: run, press: 'jump', when: 0.62, from: 0.7, every: 15 },
  dive10: { at: [-40, 13, 180], cam: south, keys: run, then: [[0.5, dive()]], from: 0.4, every: 10 },
  dive30: { at: [-25, 13, 180], cam: { ...south, d: 8.5, fov: 58 }, keys: run, then: [[0.5, dive()]], from: 0.4, every: 11 },
  diveflat: { at: [-60, 40, 0], cam: { round: 90, d: 5, flat: true }, keys: run, then: [[1.25, dive()]], from: 1.5, every: 11 },
  gap: { at: [-12, 13, 180], cam: { ...south, round: 90 }, keys: jog, press: 'jump', when: 0.82, from: 0.5, every: 12 },
};
export async function all(re = /./, o = {}) {
  for (const [k, f] of Object.entries(FILMS)) if (re.test(k)) { try { for (const t of f.then ?? []) t[1].done = false; window.log[k] = await F.film(k, { ...N, ...f, ...o }); } catch (e) { window.log[k] = String(e); } }
}
