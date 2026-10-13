// Do wheels and feet meet the ground? At each pose, every vehicle and person in the simulation's snapshot is compared
// with the height of the terrain as drawn under it (the dev server's own TerrainSampler). Reports, per pose, how many
// stand within 10 cm, the worst sunk and the worst floating; things on decks (more than 2.5 m above the terrain) are
// counted apart. Run it after any change to how heights are found.
//   node tools/npc/groundcheck.mjs --base=http://127.0.0.1:5183/ [--poses=a,b] [--q=high]
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, launchGpuBrowser } from '../lib.mjs';

const args = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => {
  const [k, ...v] = a.slice(2).split('=');
  return [k, v.length ? v.join('=') : '1'];
}));
const base = args.base ?? 'http://127.0.0.1:5183/';
const all = JSON.parse(await readFile(join(ROOT, 'tools/npc/poses.json'), 'utf8'));
const want = args.poses ? args.poses.split(',') : all.filter((p) => !p.fov).map((p) => p.id);
const browser = await launchGpuBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.error('  page error:', e.message));
  await page.goto(`${base}?harness=1&q=${args.q ?? 'high'}`);
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout: 180000, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
  await page.waitForFunction(() => window.__accra.life?.ready || window.__accra.life?.note, null, { timeout: 120000, polling: 250 });
  let bad = 0;
  for (const id of want) {
    const p = all.find((x) => x.id === id);
    if (!p) continue;
    await page.evaluate(([x, y, a, hd, pt]) => window.__accra.look(x, y, a, hd, pt), [p.x, p.y, p.agl, p.heading, p.pitch]);
    await page.evaluate(() => window.__accra.idle(120000));
    await page.waitForTimeout(7000);
    const r = await page.evaluate(async () => {
      const { TerrainSampler } = await import('/src/gen/terrainSampler.ts');
      const life = window.__accra.life, t = new TerrainSampler(life.o.terrain);
      const f = life.tex.image.data, ox = f[2], oy = f[3];
      const out = {};
      // the vehicles' run (3 texels a record) and the people's and dogs' (5): place now is the second texel
      for (const [name, at, texels, lift] of [['vehicles', 10, 3, 0.05], ['people', 12, 5, 0.05]]) {
        const start = f[at], n = f[at + 1];
        let ok = 0, deck = 0, sunk = 0, high = 0;
        for (let k = 0; k < n; k++) {
          const o = (start + k * texels + 1) * 4;
          const x = f[o] + ox, y = -f[o + 2] + oy, d = f[o + 1] - t.heightAt(x, y) - lift;
          if (d > 2.5) deck++;
          else { if (Math.abs(d) <= 0.1) ok++; sunk = Math.min(sunk, d); high = Math.max(high, d); }
        }
        out[name] = { n, ok, deck, sunk: +sunk.toFixed(2), high: +high.toFixed(2) };
      }
      return out;
    });
    for (const [name, v] of Object.entries(r)) {
      const ground = v.n - v.deck;
      if (v.sunk < -0.3 || v.high > 0.45) bad++;
      console.log(`${id.padEnd(14)} ${name.padEnd(9)} ${v.ok} of ${ground} on the ground within 10 cm (worst ${v.sunk} m below, ${v.high} m above); ${v.deck} on decks`);
    }
  }
  console.log(bad ? `${bad} sets outside 30 cm below / 45 cm above` : 'all within 30 cm below and 45 cm above (a sidewalk is 16 cm up, a kerb 18)');
} finally {
  await browser.close();
}
