// A strip of pictures of a creature's motion, for judging how a stagger, a fall or a walk looks without the playground:
// reads the frames `examples/walk.rs film=path` (or carhit.rs, with the car's outline; ride.rs, with the bike's) writes (every part's joint and
// centre of mass, 24 a second) and draws
// every `--every`th as a stick figure, from behind (the way it walked, +z) and from its left, in a headless Chromium;
// the picture goes to --out.
//
//   node engine/physics/tools/film.mjs frames.jsonl --out=strip.png [--every=3] [--cols=14]
import { readFileSync } from 'node:fs';
import { launchGpuBrowser } from '../../../tools/lib.mjs';

const file = process.argv[2];
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const out = arg('out', file.replace(/\.jsonl$/, '.png'));
const every = Number(arg('every', 3));
const cols = Number(arg('cols', 14));
const frames = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((_, i) => i % every === 0);

const cell = 110, rows = Math.ceil(frames.length / cols);
const html = `<!doctype html><body style="margin:0;background:#fff"><canvas id="c"></canvas><script>
const F = ${JSON.stringify(frames)}, CELL = ${cell}, COLS = ${cols}, ROWS = ${rows};
const c = document.getElementById('c'); c.width = CELL * COLS; c.height = CELL * 2.2 * ROWS;
const g = c.getContext('2d'); g.font = '10px system-ui'; g.lineCap = 'round';
const S = 55; // px a metre
F.forEach((f, i) => {
  const col = i % COLS, row = Math.floor(i / COLS);
  const com = f.parts[0];
  for (const [view, oy] of [[0, 0], [1, CELL * 1.1]]) {
    const x0 = col * CELL + CELL / 2, y0 = row * CELL * 2.2 + oy + CELL * 0.95;
    // (from behind: x across, flipped so its left is on the left; from its left side: z across)
    const px = (p) => x0 + (view === 0 ? -(p[0] - com[0]) : (p[2] - com[2])) * S;
    const py = (p) => y0 - p[1] * S;
    g.strokeStyle = '#ccc'; g.lineWidth = 1; g.beginPath(); g.moveTo(col * CELL + 4, y0); g.lineTo(col * CELL + CELL - 4, y0); g.stroke();
    // (a car's outline in side view, when the frames carry one: [z, y] points, from examples/carhit.rs)
    if (view === 1 && f.car) {
      g.save(); g.beginPath(); g.rect(col * CELL, y0 - CELL, CELL, CELL + 6); g.clip();
      g.fillStyle = '#e6e6e6'; g.strokeStyle = '#999'; g.lineWidth = 1.2; g.beginPath();
      f.car.forEach(([z, y], i) => { const X = x0 + (z - com[2]) * S, Y = y0 - y * S; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
      g.closePath(); g.fill(); g.stroke(); g.restore();
    }
    // (a bike's outline in side view, when the frames carry one: its wheels' middles and frame, [z, y], from
    // examples/ride.rs; a line through them, the wheels as circles)
    if (view === 1 && f.bike) {
      g.save(); g.beginPath(); g.rect(col * CELL, y0 - CELL, CELL, CELL + 6); g.clip();
      g.strokeStyle = '#7a7a7a'; g.lineWidth = 1.5; g.beginPath();
      f.bike.lines.forEach(([z, y], i) => { const X = x0 + (z - com[2]) * S, Y = y0 - y * S; if (i) g.lineTo(X, Y); else g.moveTo(X, Y); });
      g.stroke();
      for (const [z, y] of f.bike.wheels) { g.beginPath(); g.arc(x0 + (z - com[2]) * S, y0 - y * S, f.bike.r * S, 0, Math.PI * 2); g.stroke(); }
      g.restore();
    }
    f.parts.forEach((p, k) => {
      const end = [2 * p[3] - p[0], 2 * p[4] - p[1], 2 * p[5] - p[2]];
      const leg = [11, 12, 13, 14, 15, 16].includes(k), left = [5, 6, 7, 11, 12, 13].includes(k);
      g.strokeStyle = k <= 4 ? '#333' : left ? '#d0602a' : '#2a7de1';
      g.lineWidth = leg ? 3 : 2.2;
      const par = f.parents[k];
      if (par >= 0) { const q = f.parts[par]; g.beginPath(); g.moveTo(px(q), py(q)); g.lineTo(px(p), py(p)); g.stroke(); }
      g.beginPath(); g.moveTo(px(p), py(p)); g.lineTo(px(end), py(end)); g.stroke();
      if ((f.support >> k) & 1) { g.fillStyle = '#1f9d55'; g.beginPath(); g.arc(px(p), y0 + 3, 3, 0, 7); g.fill(); }
    });
    const head = f.parts[4]; g.fillStyle = '#333'; g.beginPath(); g.arc(px(head), py(head) - 6, 5, 0, 7); g.fill();
    if (view === 0) { g.fillStyle = '#000'; g.fillText(f.t.toFixed(2) + ' ' + f.mode + (f.swing >= 0 ? ' s' + f.steps : ''), col * CELL + 4, row * CELL * 2.2 + 11); }
    if (view === 0 && f.urgency > 0) { g.fillStyle = 'rgba(224,99,42,' + f.urgency + ')'; g.fillRect(col * CELL + 4, row * CELL * 2.2 + 14, (CELL - 8) * f.urgency, 3); }
  }
});
</script></body>`;
const browser = await launchGpuBrowser();
const tab = await browser.newPage({ viewport: { width: cell * cols, height: Math.ceil(cell * 2.2 * rows) } });
await tab.setContent(html);
await tab.screenshot({ path: out, fullPage: true });
await browser.close();
console.log(`${frames.length} frames -> ${out}`);
