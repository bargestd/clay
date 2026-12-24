// The stones in the game: shots at the stone sites (docs/research/stone-surfaces/README.md D7) on the look server, in
// headless Chromium on the real GPU, every other system as the preset has it, muted.
//   node tools/stone/game.mjs shots <tag> '<qset>' [views]       -> docs/screens/look/stone-game-<tag>/<view>.jpg
//   node tools/stone/game.mjs bench '<qset1>|<qset2>|...' [views] [--rounds=3] [--frames=240] [--preset=high]
// The bench: one page per variant at a time (a page left open keeps drawing), every view, the frame interval uncapped
// (no vsync), the median of 240 frames after the page is idle; rounds interleaved, the median of the rounds reported.
import { launchGpuBrowser } from '../lib.mjs';

const [mode, a1, a2, a3, ...rest] = process.argv.slice(2);
const opt = Object.fromEntries([a1, a2, a3, ...rest].filter((a) => a?.startsWith('--')).map((a) => a.replace(/^--/, '').split('=')));
const base = opt.base ?? 'http://127.0.0.1:5271/tools/look/run.html';
const [W, H] = (opt.size ?? '1920x1080').split('x').map(Number);
const MUTE = 'sounds:0,engineVoices:0,sfxVoices:0';

// x east, y north (local m), z: metres above the ground there (agl), heading (deg from north, clockwise), pitch (deg)
const VIEWS = {
  // Tetteh Quarshie cutting (cut-tq): the road runs north-south between two pitched banks, the west-facing one centred
  // at E 4854 N 1424 (2,700 m2 of pitching), the east-facing one at E 4809
  tq_along: [4832, 1360, 1.3, 8, -3],                   // the driver's eye along the cutting, both banks in view
  tq_across: [4834, 1450, 1.3, 90, -8],                 // across at the west-facing bank, about 20 m
  tq_close: [4843, 1470, 1.7, 80, -28],                 // a walker at its toe, looking up and along it
  tq_graze: [4846, 1380, 1.7, 12, -6],                  // along the bank at a grazing angle (where parallax breaks first)
  tq_oblique30: [4822, 1440, 30, 90, -42],
  tq_down25: [4856, 1430, 25, 0, -89.9],
  tq_down60: [4856, 1430, 60, 0, -89.9],
  tq_down150: [4856, 1430, 150, 0, -89.9],
  // Achimota cutting (cut-achimota): the east-facing bank at E -950 N 232
  ach_across: [-930, 235, 1.3, 270, -8],
  // Liberation Road's rail bridge (railbridges.py, 5.6185 N 0.1761 W): the abutments' stone-pitched slopes, drawn by
  // the road shader (layer 12), from the road
  rail_south: [4864, 900, 1.3, 0, 3],
  rail_north: [4864, 980, 1.3, 180, 3],
  // the track (the railway work, docs/research/railways): the ballast's colour and the gauge, a walker 3 m beside the
  // track looking along it, and straight down (points from public/data/v1/rail/routes.json)
  new_track: [23727.8, 7122.5, 1.7, 340, -12],          // the new line (1,435 mm) north of Community 1
  new_down25: [23725.0, 7121.5, 25, 0, -89.9],
  old_track: [43.2, -3732.0, 1.7, 355, -12],            // the old line in town (Odaw)
  old_track2: [4065.8, 706.8, 1.7, 57, -12],            // the Tema branch past Dzorwulu
  // close on each kind of track (src/rail/track.ts): standing on it at the eye, looking down at the sleepers and along
  new_close: [23725.2, 7121.1, 1.7, 340, -45],
  new_along: [23725.2, 7121.1, 1.7, 340, -14],
  new_side: [23729.0, 7122.0, 1.7, 250, -30],         // from the shoulder, across the track
  open_close: [8417.9, 1094.7, 1.7, 92, -45],          // the Tema branch, old and open
  open_along: [8417.9, 1094.7, 1.7, 92, -14],
  buried_close: [7634.3, 1088.7, 1.7, 88, -45],        // the Tema branch, old and buried
  circle_along: [115.1, -4553.0, 1.7, 356, -12],       // Circle (Odaw)
  new_oblique30: [23700.0, 7130.0, 30, 160, -40],
  new_down60: [23725.0, 7121.5, 60, 0, -89.9], new_down150: [23725.0, 7121.5, 150, 0, -89.9],
  open_down25: [8417.9, 1094.7, 25, 0, -89.9], open_oblique30: [8380.0, 1080.0, 30, 70, -40],
  new_far: [23690.0, 7215.0, 1.7, 160, -4],            // 100 m up the line: the change from the detailed to the simple and the rails alone
  // level crossings (docs/research/railways/02-level-crossings.md, sites L3 Circle, L39 Dzorwulu, L4 Avenor, L50
  // Accra-Tema Beach Road at 26 degrees, L55 Tema port on the new line, L49 Numawose Road): on the track 14 m back
  // looking along it, an oblique from 22 m, straight down from 25 m
  xL3_trk: [116.2, -4565.2, 1.7, 355, -8], xL3_ob: [97.0, -4563.9, 22, 55, -42], xL3_down: [115.0, -4551.3, 25, 0, -89.9],
  xL39_trk: [3145.9, 121.6, 1.7, 59, -8], xL39_ob: [3138.7, 139.5, 22, 119, -42], xL39_down: [3157.9, 128.8, 25, 0, -89.9],
  xL4_trk: [3.8, -3324.3, 1.7, 355, -8], xL4_ob: [-15.4, -3323.0, 22, 55, -42], xL4_down: [2.6, -3310.4, 25, 0, -89.9],
  xL50_trk: [21209.7, 432.6, 1.7, 80, -8], xL50_ob: [21209.4, 451.9, 22, 140, -42], xL50_down: [21223.5, 435.0, 25, 0, -89.9],
  xL55_trk: [25124.7, 2690.0, 1.7, 206, -8], xL55_ob: [25140.5, 2678.9, 22, 266, -42], xL55_down: [25118.6, 2677.4, 25, 0, -89.9],
  xL49_trk: [19227.5, 195.8, 1.7, 82, -8], xL49_ob: [19227.9, 215.0, 22, 142, -42], xL49_down: [19241.4, 197.7, 25, 0, -89.9],
  // (and from the road: a driver's eye 18 m out each way along it, looking at the crossing; low beside the table's end;
  // L2 Graphic Road's slip roads, L21 Anyaa-Awoshie Road at 16 degrees; from public/data/v1/rail/crossings.json)
  xL3_rda: [132.5, -4547.1, 1.3, 256, -4], xL3_rdb: [97.5, -4555.5, 1.3, 76, -4], xL3_low: [112.9, -4542.5, 1.7, 166, -10],
  xL39_rda: [3175.4, 120.2, 1.3, 304, -4], xL39_rdb: [3145.7, 140.6, 1.3, 124, -4], xL39_low: [3165.7, 137.8, 1.7, 214, -10],
  xL4_rda: [18.9, -3303.4, 1.3, 247, -4], xL4_rdb: [-14.2, -3317.6, 1.3, 67, -4], xL4_low: [-1.2, -3302.2, 1.7, 157, -10],
  xL50_rda: [21211.6, 425.8, 1.3, 53, -4], xL50_rdb: [21240.5, 447.3, 1.3, 233, -4], xL50_low: [21231.5, 429.3, 1.7, 323, -10],
  xL55_rda: [25104.1, 2687.1, 1.3, 128, -4], xL55_rdb: [25132.5, 2665.0, 1.3, 308, -4], xL55_low: [25112.8, 2668.9, 1.7, 38, -10],
  xL49_rda: [19247.6, 180.8, 1.3, 340, -4], xL49_rdb: [19235.3, 214.6, 1.3, 160, -4], xL49_low: [19249.9, 200.8, 1.7, 250, -10],
  xL2_rda: [-20.1, -6017.7, 1.3, 108, -4], xL2_rdb: [14.2, -6028.9, 1.3, 288, -4], xL2_low: [-5.7, -6031.8, 1.7, 18, -10],
  xL21_rda: [-7261.0, 7790.3, 1.3, 213, -4], xL21_rdb: [-7280.7, 7760.3, 1.3, 33, -4], xL21_low: [-7278.4, 7780.2, 1.7, 123, -10],
  // (the tiling check over the timber (L4) and the paving blocks (L49): straight down from 60 and 150 m, 25 m being _down;
  // and an oblique from 30 m)
  xL4_d60: [2.6, -3310.4, 60, 0, -89.9], xL4_d150: [2.6, -3310.4, 150, 0, -89.9], xL4_ob30: [-18.6, -3326.2, 30, 45, -45],
  xL49_d60: [19241.4, 197.7, 60, 0, -89.9], xL49_d150: [19241.4, 197.7, 150, 0, -89.9], xL49_ob30: [19220.2, 176.5, 30, 45, -45],
  // (the new line's table on Aflao Road, a trunk road with traffic: a driver's eye 25 m short of it both ways, an oblique)
  xA79_rda: [23239.3, 8666.6, 1.3, 234, -3], xA79_rdb: [23198.7, 8637.4, 1.3, 54, -3], xA79_ob: [23199.0, 8672.0, 18, 135, -35],
  xL4_top10: [2.6, -3310.4, 12, 0, -89.9],
  xL4_kerbE: [-4.0, -3311.0, 1.4, 125, -20], xL4_kerbW: [9.0, -3311.5, 1.4, 235, -20], xL49_face: [19244.5, 204.5, 1.2, 215, -20],
  xL3_top6: [114.5, -4545.0, 6, 180, -89.9],
  xL3_sideW: [101.0, -4545.0, 5, 100, -28], xL3_sideE: [129.0, -4549.0, 5, 280, -28],
  xA79_med1: [23232.8, 8643.9, 1.6, 260, -6], xA79_med2: [23209.2, 8639.6, 1.6, 80, -6], xA79_ob2: [23236.0, 8656.0, 8, 225, -30],
  // (Matti Blume's Dzorwulu picture, P1090897, 2 Feb 2023: its file position, on Nii Noi Fetreke Road 8.7 m short of
  // the track, looking a little right of along the road; three turns of it, the picture's position being a phone's)
  xL39_ref: [3167.5, 125.0, 1.6, 329, -8], xL39_ref2: [3167.5, 125.0, 1.6, 316, -8], xL39_ref3: [3164.0, 121.0, 1.6, 340, -8],
  // (beside the track 14 m from it, 14 m along past the table's middle, square to it: the track's descent to a sunk
  // crossing, both sides)
  xL39_side: [3165.5, 149.6, 1.7, 149, -6], xL39_side2: [3155.7, 111.3, 1.7, 329, -6],
  xL4_side: [-12.8, -3297.7, 1.7, 85, -6], xL4_side2: [17.4, -3323.3, 1.7, 265, -6],
  xL3_side: [99.9, -4538.4, 1.7, 85, -6], xL3_side2: [130.1, -4564.1, 1.7, 265, -6],
  xL50_side: [21237.3, 452.8, 1.7, 170, -6], xL50_side2: [21214.8, 420.2, 1.7, 350, -6],
  // Beach Road regraded at its crossing (11 Dec): along the road from 45 m both ways, the beach-side kerb where the plane
  // eases back to the old ground, the track's far end, and the no-tiling heights
  xL50_far1: [21187.6, 411.5, 1.3, 56, -3], xL50_far2: [21262.6, 461.1, 1.3, 236, -3], xL50_kerb: [21208.9, 415.5, 1.7, 56, -6],
  xL50_trk2: [21254.8, 440.5, 1.7, 262, -8], xL50_d60: [21223.5, 435.0, 60, 0, -89.9], xL50_d150: [21223.5, 435.0, 150, 0, -89.9],
  xL50_ob30: [21203.0, 418.0, 30, 50, -45],
  xL49_side: [19253.4, 213.4, 1.7, 172, -6], xL49_side2: [19229.5, 181.9, 1.7, 352, -6],
  none_street: [1089.5, -4326.9, 1.7, 77, -3],          // (tools/profile.mjs's street pose)
  none_air: [2500, -2000, 600, 25, -25],                // (and its air pose)
};

const browser = await launchGpuBrowser({ uncapped: mode === 'bench' });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });

async function open(qset) {
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 3000)); });
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 2000)));
  const q = [MUTE, qset].filter(Boolean).join(',');
  // (shots: the look page, which keeps the frame for the canvas; the bench: the game itself, harness mode, no UI, as
  // tools/profile.mjs measures it)
  const url = mode === 'bench' ? `${opt.app ?? 'http://127.0.0.1:5271/'}?harness=1&q=${opt.preset ?? 'high'}` : `${base}?ui=0${opt.preset ? `&q=${opt.preset}` : ''}`;
  await page.goto(`${url}&qset=${q}${opt.extra ? '&' + opt.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 240000, polling: 500 });
  await page.evaluate(() => window.__accra.ready);
  return { page, errs };
}
async function goTo(page, v) {
  await page.evaluate(([x, y, agl, hd, p]) => window.__accra.look(x, y, agl, hd, p), v);
  await page.evaluate(() => window.__accra.idle(90000));
  await page.waitForTimeout(1500);
}

if (mode === 'shots') {
  const tag = a1, qset = a2 ?? '', views = (a3 && !a3.startsWith('--') ? a3.split(',') : Object.keys(VIEWS));
  const { page, errs } = await open(qset);
  for (const id of views) {
    await goTo(page, VIEWS[id]);
    // (inside a frame, as tools/look/ring.ts grabs it; the look server takes one folder: stone-game-<tag>/<view>.jpg)
    const r = await page.evaluate(async (n) => {
      const u = await new Promise((res) => requestAnimationFrame(() => res((document.getElementById('c') ?? document.querySelector('canvas')).toDataURL('image/jpeg', 0.9))));
      return (await fetch(`/__shot/${n}`, { method: 'POST', body: u })).ok;
    }, `stone-game-${tag}/${id}.jpg`);
    console.log(r ? `docs/screens/look/stone-game-${tag}/${id}.jpg` : `failed ${id}`);
  }
  if (errs.length) console.log('errors:\n' + errs.join('\n'));
} else {
  const variants = a1.split('|'), views = (a2 && !a2.startsWith('--') ? a2.split(',') : ['tq_along', 'tq_close', 'none_street']);
  const rounds = Number(opt.rounds ?? 3), frames = Number(opt.frames ?? 240);
  const res = {}, extra = {};
  for (let r = 0; r < rounds; r++) {
    for (const v of variants) {
      const { page, errs } = await open(v);
      if (errs.length) console.log(`[${v}] errors:\n` + errs.join('\n'));
      for (const id of views) {
        await goTo(page, VIEWS[id]);
        const m = await page.evaluate(async (n) => {
          const t = [];
          let last = performance.now();
          await new Promise((res) => {
            const f = () => { const now = performance.now(); t.push(now - last); last = now; if (t.length >= n) res(); else requestAnimationFrame(f); };
            requestAnimationFrame(f);
          });
          t.sort((x, y) => x - y);
          // (what else moved: draws and triangles of the last frame, GPU memory as registered, the main thread's frame,
          // and the modelled track's pieces when it is on)
          const st = window.__accra.stats();
          return { m: t[t.length >> 1], calls: st.calls, tris: st.tris, mem: st.gpuMemMB, cpu: st.cpuMs?.frame, track: window.__accra.track?.() ?? null };
        }, frames);
        ((res[id] ??= {})[v] ??= []).push(m.m);
        ((extra[id] ??= {})[v] ??= []).push(m);
      }
      await page.close();
    }
  }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const last = (id, v) => extra[id][v][extra[id][v].length - 1];
  for (const id of views) {
    console.log(`\n${id} (${W}x${H}${opt.preset ? ' ' + opt.preset : ''}, median of ${rounds} x ${frames} frames, uncapped)`);
    const b = med(res[id][variants[0]]);
    for (const v of variants) {
      const m = med(res[id][v]);
      const e = last(id, v);
      console.log(`  ${m.toFixed(2)} ms  ${(m - b >= 0 ? '+' : '') + (m - b).toFixed(2)}  [${res[id][v].map((x) => x.toFixed(2)).join(' ')}]  ${v || '(preset)'}` +
        `   draws ${e.calls} tris ${(e.tris / 1e6).toFixed(2)}M gpu ${e.mem?.toFixed(0)} MB main ${e.cpu?.toFixed(2)} ms${e.track ? ` track ${JSON.stringify(e.track)}` : ''}`);
    }
  }
}
await browser.close();
