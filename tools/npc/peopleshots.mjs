// Close looks at people in the running game: the camera goes to a pose, picks someone out of the simulation's snapshot
// (the nearest playing a given clip: a walker, a jogger, someone carrying a load) and stands in front of them, a few
// frames in a row, so faces, hair, clothes and the gait can be judged where they are drawn, in the game's own light.
//   node tools/npc/peopleshots.mjs --out=people-wip --at=kerb [--clip=walk,walkF] [--n=4] [--dist=3] [--fov=30]
//   options: --base= --q=high --size=1600x900 --side=25 (degrees off straight ahead) --every=0.25 (seconds between
//   frames) --height= (the camera's, above the ground; by default the person's own eye level) --pitch=-3 --whole (frame
//   the whole person) --pick=0 (0 nearest, 1 the next ...) --child / --adult --face=N (only those with that face: 0 to 7
//   men, 8 to 15 women, 16 and 17 boys, 18 and 19 girls) --hair=N (only those with that hairstyle: 0 to 7 the men's,
//   8 to 15 the women's, in tools/npc/people/build.py's order) --nocap (nobody in a cap or under a load) --aim (pitch the
//   camera at the person's own eyes by their height in the scene: for a long lens, where a kerb's step is out of frame)
//   --own=1|0 (only Kobina's Sketchfab people, or none of them: tools/npc/people/lowpoly.py) --variant=N (only those
//   drawn as the preset's Nth people variant: the people built here first, then the Sketchfab ones) --night --qset= --extra=
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';
import { openClips } from './clipstore.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const [W, H] = (args.size ?? '1600x900').split('x').map(Number);
const poses = JSON.parse(await readFile(join(ROOT, 'tools/npc/poses.json'), 'utf8'));
const at = poses.find((p) => p.id === (args.at ?? 'kerb'));
const store = await openClips(), frames = store.frames;
const want = (args.clip ?? 'walk,walkF,walkBrisk,walkStroll').split(',');
const rows = args.clip === 'any' ? [] : store.clips.filter((c) => want.includes(c.name)).map((c) => c.row);
const outDir = join(ROOT, 'docs/screens/citylife', args.out ?? 'people-wip');
await mkdir(outDir, { recursive: true });
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text().slice(0, 600)); });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}${args.night ? '&night=1' : ''}${args.qset ? '&qset=' + args.qset : ''}${args.extra ? '&' + args.extra : ''}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [at.x, at.y, at.agl, at.heading, at.pitch]);
  await page.evaluate(() => window.__accra.idle(120000));
  await page.waitForFunction(() => { const l = window.__accra.stats().life; return l && l.loadMs > 0; }, null, { timeout: 60000, polling: 250 });
  await page.waitForTimeout(Number(args.settle ?? 8) * 1000);
  // someone to look at: the pick-th nearest to the pose playing one of the wanted clips
  const filt = { child: args.child ? 1 : args.adult ? 0 : -1, face: args.face === undefined ? -1 : Number(args.face), hair: args.hair === undefined ? -1 : Number(args.hair), nocap: args.nocap ? 1 : 0,
    own: args.own === undefined ? -1 : Number(args.own), frames, variant: args.variant === undefined ? -1 : Number(args.variant) };
  const find = (rows_, origin, pick, lock) => page.evaluate(([rows__, o, pk, lk, fl]) => {
    const f = window.__accra.life.u.uLife.value.image.data;
    const start = f[12], n = f[13], ox = f[2], oy = f[3];
    // (a variant's records: its four levels' runs, src/npc/layout.ts B.ped, PED_LEVELS)
    const runs = fl.variant < 0 ? null : [0, 1, 2, 3].map((lv) => { const g = 17 + fl.variant * 4 + lv; return [f[16 + g * 2], f[16 + g * 2 + 1]]; });
    const found = [];
    for (let i = 0; i < n; i++) {
      const k = (start + i * 6) * 4;
      if (runs && !runs.some(([s0, c0]) => start + i * 6 >= s0 && start + i * 6 < s0 + c0 * 6)) continue;
      // (a clip row past the clips' frames is a Sketchfab person's: the same clip on a skeleton of their own)
      const row = f[k + 8] % 65536, own = row >= fl.frames ? 1 : 0;
      if ((rows__.length && !rows__.includes(row % fl.frames)) || f[k + 14] < 0 || (fl.own >= 0 && own !== fl.own)) continue;
      const child = (f[k + 21] >> 8) & 1;
      if ((fl.child >= 0 && child !== fl.child) || (fl.face >= 0 && (f[k + 13] & 31) !== fl.face) || (fl.hair >= 0 && ((f[k + 13] >> 5) & 15) !== fl.hair)
        || (fl.nocap && ((f[k + 13] >> 9) & (4 | 64)) !== 0)) continue;
      const e = f[k + 4] + ox, nn = oy - f[k + 6];
      found.push({ e, n: nn, z: f[k + 5], h: f[k + 7], look: f[k + 13], scale: f[k + 14], d: Math.hypot(e - o[0], nn - o[1]) });
    }
    if (lk) found.sort((a, b) => Math.hypot(a.e - lk.e, a.n - lk.n) - Math.hypot(b.e - lk.e, b.n - lk.n));
    else found.sort((a, b) => a.d - b.d);
    return found[lk ? 0 : pk] ?? null;
  }, [rows_, origin, pick, lock, filt]);
  let who = await find(rows, [at.x, at.y], Number(args.pick ?? 0), null);
  if (!who) throw new Error(`nobody near ${at.id} is playing ${want.join(', ')}`);
  const dist = Number(args.dist ?? 3), side = (Number(args.side ?? 25) * Math.PI) / 180;
  const fov = Number(args.fov ?? (args.whole ? 38 : 30));
  for (let k = 0; k < Number(args.n ?? 4); k++) {
    who = (await find(rows, [at.x, at.y], 0, who)) ?? who;
    // in front of them (they face east sin h, north -cos h), a little to one side, looking back at them
    const ce = who.e + dist * Math.sin(who.h + side), cn = who.n - dist * Math.cos(who.h + side);
    const heading = (Math.atan2(who.e - ce, who.n - cn) * 180) / Math.PI;
    // at their own eye level, or half their height for the whole of them. The game's camera keeps an adult's eye level
    // above the ground at least, so at a child it looks down
    const up = Number(args.height ?? (args.whole ? 0.95 : 1.62) * who.scale) + 0.1;
    const agl = Math.max(1.62, up);
    const pitch = Number(args.pitch ?? (Math.atan2(up - agl, dist) * 180) / Math.PI - (args.whole ? 2 : 0));
    const aimed = await page.evaluate(([x, y, a, hd, pt, fv, aim]) => {
      window.__accra.look(x, y, a, hd, pt);
      const c = window.__accra.life.o.camera; c.fov = fv; c.updateProjectionMatrix();
      // the person's eyes by their own height in the scene (the ground under the camera may be a step higher)
      if (aim !== null) { const pt2 = (Math.atan2(aim[0] - c.position.y, aim[1]) * 180) / Math.PI; window.__accra.look(x, y, a, hd, pt2); return [c.position.y, aim[0], pt2]; }
      return null;
    }, [ce, cn, agl, heading, pitch, fov, args.aim ? [who.z + Number(args.eye ?? 1.63) * who.scale, dist] : null]);
    await page.waitForTimeout(k === 0 ? 2500 : Number(args.every ?? 0.25) * 1000);
    const file = join(outDir, `${args.name ?? want[0]}-${k}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
    console.log(`${file.replace(ROOT, '')}  look ${who.look} (face ${who.look & 31}, hair ${(who.look >> 5) & 15}), scale ${who.scale.toFixed(2)}, px/m ${(H / (2 * dist * Math.tan((fov * Math.PI) / 360))).toFixed(0)}${aimed ? `, camera ${aimed[0].toFixed(2)} m, eyes ${aimed[1].toFixed(2)} m, pitch ${aimed[2].toFixed(1)}` : ''}`);
  }
} finally {
  await browser.close();
}
