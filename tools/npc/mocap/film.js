// Strips of a move as the physics plays it, shot on the moves playground (/playground/moves.html on the look server, which
// saves them: tools/vite.look.config.ts): the clock held and stepped, so every frame is shot however slowly the page draws.
//   const F = await import('/tools/npc/mocap/film.js');
//   await F.film('vault43', { at: [-40, -9.5, 0], run: 1, press: 'jump', when: 0.9 });
//   -> docs/screens/look/mocap/vault43.jpg
const BTN = { jump: 1, crouch: 128, shove: 512, sprint: 64, walk: 16384 };
const pg = () => window.__pg.game.pg;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const key = (code, down) => dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));

/** the player's record in the newest snapshot: place, turn */
export function player(slot = -1) {
  const c = window.__pg.game.snapshot, OFF = 64 + 32 * 16, REC = 20 + 18 * 12 + 18 * 4;
  for (let i = 0; i < c[16]; i++) {
    const o = OFF + i * REC;
    if (c[o + 8] === (slot < 0 ? c[32] : slot)) return { x: c[o] + c[1], y: c[o + 1], z: c[o + 2] - c[2], turn: c[o + 3] };
  }
  return null;
}

/** `n` steps of 1/120 s while held, and the frame they make */
export async function step(n) {
  const g = window.__pg.game, t0 = g.snapshot[0];
  window.__pg.frame();
  pg().step(n);
  for (let k = 0; k < 400; k++) {
    await sleep(2);
    window.__pg.frame();
    if (g.snapshot[0] >= t0 + n / 120 - 0.004) return true;
  }
  return false;
}

/** the view of the player from `round` degrees round them (0 in front, 90 on their left), `d` off, `h` up, looking at `at` up */
function look(o, p) {
  const cam = window.__pg.camera.clone();
  const a = (o.turn ?? p.turn) + ((o.round ?? 90) * Math.PI) / 180, d = o.d ?? 4, x = o.fix ? o.fix[0] : p.x, y = o.fix ? o.fix[1] : o.flat ? 0 : p.y, z = o.fix ? o.fix[2] : p.z;
  cam.position.set(x + Math.sin(a) * d, y + (o.h ?? 1.2), z + Math.cos(a) * d);
  cam.fov = o.fov ?? 45;
  cam.updateProjectionMatrix();
  cam.lookAt(x, y + (o.up ?? 0.9), z);
  cam.updateMatrixWorld();
  return cam;
}

/** A strip. at: [x, z, heading]; before(): async, once there; keys: codes held; press: the button, `when` seconds in (the
 *  clock held from `from` seconds in); n frames, every `every` steps of 1/120 s; cam: look()'s */
export async function film(name, o) {
  const { renderer, scene } = window.__pg, g = window.__pg.game;
  pg().time(1, false);
  for (const c of ['KeyW', 'ShiftLeft', 'ControlLeft', 'KeyS']) key(c, false);
  pg().scene('show', { id: -1 });
  if (o.at) pg().scene('player', { x: o.at[0], z: o.at[1], heading: o.at[2] ?? 0 });
  g.setView('game');
  for (let k = 0; k < 12; k++) { await sleep(60); window.__pg.frame(); }
  await o.before?.();
  for (let k = 0; k < 4; k++) { await sleep(40); window.__pg.frame(); }
  pg().time(1, true);
  await sleep(120);
  window.__pg.frame();
  for (const c of o.keys ?? []) key(c, true);
  let t = 0, done = false;
  const n = o.n ?? 12, every = o.every ?? 8, cols = o.cols ?? 4, W = o.w ?? 420, H = o.hh ?? 340;
  const sheet = document.createElement('canvas');
  sheet.width = W * cols; sheet.height = H * Math.ceil(n / cols);
  const q = sheet.getContext('2d');
  const log = [];
  const go = async (steps) => { for (let s = steps; s > 0; s -= 60) { await step(Math.min(60, s)); } t += steps / 120; };
  const press = async () => { if (!done && o.press && t + 1e-6 >= (o.when ?? 0)) { done = true; g.press(BTN[o.press]); window.__pg.frame(); } };
  // up to where the strip starts
  const start = Math.round((o.from ?? 0) * 120);
  for (let s = 0; s < start; s += 4) { await press(); await go(Math.min(4, start - s)); }
  let k = 0;
  while (k < n) {
    await press();
    for (const [at, f] of o.then ?? []) if (!f.done && t + 1e-6 >= at) { f.done = true; f({ key, pg: pg(), g, BTN }); window.__pg.frame(); }
    const p = player(o.slot ?? -1);
    if (p) {
      const cam = look(o.cam ?? {}, p);
      renderer.render(scene, cam);
      const cv = renderer.domElement, s = Math.max(W / cv.width, H / cv.height), w = W / s, h = H / s;
      q.drawImage(cv, (cv.width - w) / 2, (cv.height - h) / 2, w, h, (k % cols) * W, Math.floor(k / cols) * H, W, H);
      q.fillStyle = '#fff'; q.font = '15px sans-serif';
      const st = pg().status?.people.find((x) => (o.slot === undefined ? x.player : x.slot === o.slot))?.doing;
      q.fillText(`${t.toFixed(2)} s  y ${p.y.toFixed(2)}${st ? `  ${st.state}:${st.clip}:${st.frame.toFixed(0)}` : ''}`, (k % cols) * W + 8, Math.floor(k / cols) * H + 20);
      log.push([+t.toFixed(3), +p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)]);
    }
    k++;
    await go(every);
  }
  for (const c of o.keys ?? []) key(c, false);
  pg().time(1, false);
  await fetch(`/__shot/mocap/${name}.jpg`, { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.85) });
  return log;
}
