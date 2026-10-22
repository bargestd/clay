// Lane changes and bends, close up and moving (Kobina, 22 Oct 2026: changing lanes the vehicles "just drift, never
// turning wheels or angle tilt on the direction of movement"; bends look "steppy/jagged ... like the vehicles follow the
// jagged or polygon-like curves of the roads"). Watches the simulation's snapshot near a pose until a vehicle that has
// held its heading for 1.5 s begins to turn (a lane change, a bend, a turn at a junction), then follows it with the
// camera a few metres behind and above, its direction trailing the vehicle's by about a second, and again, recording
// the page. What each was (its heading back where it began: a lane change; else a bend or a turn) and how smoothly its
// drawn heading turned frame to frame (the change of the turn from one frame to the next: a corner taken at once is a
// spike); the lane changes and bends wanted cut out of the recording and joined into one video (ffmpeg). Runs against a
// dev server.
//   node tools/npc/drivecheck.mjs [--base=http://127.0.0.1:5193/] [--at=kerb] [--x= --y=] [--lanes=2] [--bends=2]
//   [--minutes=4] [--secs=6] [--out=drive] [--back=11] [--up=4.5] [--pitch=-14] [--within=90] [--q=high] [--size=1280x720]
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser, waitForApp } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5193/';
const [W, H] = (args.size ?? '1280x720').split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, 'tools/npc/poses.json'), 'utf8'));
const at = { ...poses.find((p) => p.id === (args.at ?? 'kerb')) };
if (args.x !== undefined) { at.x = Number(args.x); at.y = Number(args.y); }
const out = join(ROOT, 'docs/screens', args.out ?? 'drive');
const raw = join(out, 'raw');
await rm(raw, { recursive: true, force: true });
await mkdir(raw, { recursive: true });
const cam = { back: Number(args.back ?? 11), up: Number(args.up ?? 4.5), pitch: Number(args.pitch ?? -14) };

const browser = await launchGpuBrowser();
const want = { 'lane change': Number(args.lanes ?? 2), 'bend or turn': Number(args.bends ?? 2) };
const secs = Number(args.secs ?? 6);
const clips = [];
let video = null, videoAt = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, recordVideo: { dir: raw, size: { width: W, height: H } } });
  const page = await ctx.newPage();
  videoAt = Date.now();
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await waitForApp(page);
  const home = () => page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [at.x, at.y, at.agl, at.heading, at.pitch]);
  await home();
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 60000, polling: 250 });
  await page.waitForTimeout(6000);
  const until = Date.now() + Number(args.minutes ?? 4) * 60000;
  while (Date.now() < until && Object.values(want).some((n) => n > 0)) {
    await home();
    await page.waitForTimeout(1500);
    // watch, then follow: all in the page, a frame at a time
    const r = await page.evaluate(([o, within, secs, cam, bends]) => new Promise((resolve) => {
      const A = window.__accra, u = A.life.u;
      // the vehicles' records, three texels each: the place before and now (x, height, z, yaw: east, -north)
      const read = () => {
        const f = u.uLife.value.image.data, start = f[10], n = f[11], ox = f[2], oy = f[3], list = [];
        for (let i = 0; i < n; i++) {
          const k = (start + i * 3) * 4;
          list.push({ px: f[k] + ox, pn: oy - f[k + 2], ph: f[k + 3], e: f[k + 4] + ox, n: oy - f[k + 6], z: f[k + 5], h: f[k + 7] });
        }
        return list;
      };
      const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
      // a vehicle's headings by step, found again each step by where it was (its "before" is the last step's "now")
      let tracks = new Map(), lastStamp = '', steps = 0, found = null;
      const key = (e, n) => `${Math.round(e * 100)},${Math.round(n * 100)}`;
      const watch = () => {
        // (a new step: the first vehicle's place now, and how many, are not as they were)
        const f = u.uLife.value.image.data, k0 = f[10] * 4, stamp = `${f[k0 + 4]},${f[k0 + 6]},${f[11]}`;
        if (stamp !== lastStamp) {
          lastStamp = stamp;
          steps++;
          const next = new Map();
          for (const v of read()) {
            const was = tracks.get(key(v.px, v.pn));
            const hist = was ? [...was.hist.slice(-40), v.h] : [v.h];
            next.set(key(v.e, v.n), { hist });
            const d = Math.hypot(v.e - o[0], v.n - o[1]), speed = Math.hypot(v.e - v.px, v.n - v.pn) / 0.05;
            // held its heading for 1.5 s (30 steps), and now turning: from here it is followed
            if (!found && hist.length > 31 && d < within && speed > 4) {
              const h0 = hist[hist.length - 31], held = hist.slice(-31, -3).every((h) => Math.abs(wrap(h - h0)) < 0.006);
              if (held && Math.abs(wrap(v.h - hist[hist.length - 2])) > 0.0012) found = { e: v.e, n: v.n, h0 };
            }
          }
          tracks = next;
        }
        if (found) follow(); else if (steps < 1200) requestAnimationFrame(watch); else resolve(null);
      };
      // following it: where it is drawn this frame (between its two records, as the shader puts it), the camera behind
      // and above along a direction that trails its heading by about a second
      let me = null, dir = 0, t0 = 0, at0 = 0, best = null;
      const hs = [];
      const follow = () => {
        if (!t0) { t0 = performance.now(); at0 = Date.now(); me = found; dir = found.h0; }
        const a = u.uAlpha.value;
        best = null;
        let bd = 4;
        for (const v of read()) {
          const d = Math.min(Math.hypot(v.px - me.e, v.pn - me.n), Math.hypot(v.e - me.e, v.n - me.n));
          if (d < bd) { bd = d; best = v; }
        }
        if (best) {
          me = { e: best.e, n: best.n };
          const e = best.px + (best.e - best.px) * a, n = best.pn + (best.n - best.pn) * a, h = best.ph + wrap(best.h - best.ph) * a;
          hs.push(h);
          dir += wrap(h - dir) * 0.03;
          const fe = Math.sin(dir), fn = -Math.cos(dir);
          A.look(e - fe * cam.back, n - fn * cam.back, cam.up, (Math.atan2(fe, fn) * 180) / Math.PI, cam.pitch);
        }
        // (no more bends wanted: one that has turned well past a lane change's angle is let go)
        const gone = !bends && hs.length && Math.abs(wrap(hs[hs.length - 1] - found.h0)) > 0.44;
        if (!gone && performance.now() - t0 < secs * 1000) { requestAnimationFrame(follow); return; }
        // how its drawn heading turned: each frame's turn (degrees), and that turn's change from the frame before
        const turns = hs.slice(1).map((h, k) => (wrap(h - hs[k]) * 180) / Math.PI);
        const jerks = turns.slice(1).map((t, k) => Math.abs(t - turns[k])).sort((x, y) => x - y);
        resolve({ h0: found.h0, h1: hs.length ? hs[hs.length - 1] : found.h0, frames: hs.length, lost: !best || gone, at0,
          jerkMax: jerks[jerks.length - 1] ?? 0, jerk99: jerks[Math.floor(jerks.length * 0.99)] ?? 0,
          turnMax: Math.max(0, ...turns.map(Math.abs)) });
      };
      requestAnimationFrame(watch);
    }), [[at.x, at.y], Number(args.within ?? 90), secs, cam, want['bend or turn'] > 0]);
    if (!r) { console.log('nobody began to turn within a minute'); continue; }
    const turn = Math.abs((Math.atan2(Math.sin(r.h1 - r.h0), Math.cos(r.h1 - r.h0)) * 180) / Math.PI);
    const what = turn < 4 ? 'lane change' : 'bend or turn';
    const keep = want[what] > 0 && !r.lost;
    console.log(`${what} (heading ${turn.toFixed(1)} deg from where it began), ${r.frames} frames: turn a frame up to ${r.turnMax.toFixed(2)} deg, its change frame to frame p99 ${r.jerk99.toFixed(3)} max ${r.jerkMax.toFixed(3)} deg${r.lost ? ', lost it' : ''}${keep ? '' : ' (not kept)'}`);
    if (keep) { want[what]--; clips.push({ what, from: (r.at0 - videoAt) / 1000 }); }
  }
  video = page.video();
  await ctx.close();
} finally {
  await browser.close();
}
// the clips kept, cut out of the recording as mp4, then joined
const file = await video.path();
const parts = [];
for (const [k, c] of clips.entries()) {
  const p = join(out, `${c.what.split(' ')[0]}-${k}.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', Math.max(0, c.from - 0.2).toFixed(2), '-i', file, '-t', String(secs), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-r', '30', p]);
  parts.push(p);
}
if (parts.length) {
  const list = join(out, 'list.txt');
  await writeFile(list, parts.map((p) => `file '${p}'`).join('\n'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', join(out, 'drive.mp4')]);
  console.log(`${join(out, 'drive.mp4').replace(ROOT + '/', '')}: ${clips.map((c) => c.what).join(', ')}`);
}
