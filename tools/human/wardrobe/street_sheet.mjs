// J6's look (Clay's look-check: every side, with evidence): the street pack's dressed variants drawn front, side and
// back at each level, each vertex in its class's colour (the garments' tint defaults where they have one), as the
// people program would draw them before the palette. docs/adam/wardrobe/phase-j/street-<variant>.png, a row a kind.
//   node tools/human/wardrobe/street_sheet.mjs [--variant <id>]
import { readFileSync } from 'node:fs';
import { here } from '../../clay.mjs';
import { OUT_DOCS, image, png, render, blit } from './lib.mjs';
import { tsModule } from './runtime_node.mjs';

const { readDressed, DRESSED_CLASSES } = await tsModule('src/human/wardrobe/runtime/dressed.ts');
const argv = process.argv.slice(2), only = argv[argv.indexOf('--variant') + 1] ?? null;
const DIR = here('public/data/v1/npc/human/dressed');
const index = JSON.parse(readFileSync(`${DIR}/index.json`, 'utf8'));
// the classes' colours for the look (the people program's palettes choose the real ones a person)
const COLOUR = { SKIN: [150, 104, 78], KNIT: [214, 211, 204], TOP: [70, 110, 170], BOTTOM: [52, 62, 92], SHOES: [235, 235, 230], OUTER: [90, 90, 96], ACC: [180, 60, 50],
  DARK: [40, 40, 44], WHITE: [240, 240, 236], SOLE: [60, 58, 54], GOLD: [200, 160, 60] };
const TW = 150, TH = 300, VIEWS = [0, 90, 180];
const byVariant = new Map();
for (const c of index.combos) { if (only && c.variant !== only) continue; if (!byVariant.has(c.variant)) byVariant.set(c.variant, []); byVariant.get(c.variant).push(c); }
for (const [variant, combos] of byVariant) {
  const sheet = image(TW * 9, TH * combos.length);
  combos.forEach((c, row) => {
    const levels = readDressed(new Uint8Array(readFileSync(`${DIR}/${c.file}`)).buffer);
    // one frame for the row (the near level's height)
    let lo = Infinity, hi = -Infinity;
    for (let v = 1; v < levels[0].position.length; v += 3) { lo = Math.min(lo, levels[0].position[v]); hi = Math.max(hi, levels[0].position[v]); }
    const frame = { cx: 0, cy: (lo + hi) / 2, h: (hi - lo) * 1.08 };
    levels.forEach((l, li) => {
      const color = new Uint8Array(l.index.length);
      for (let t = 0; t < l.index.length; t += 3) {
        // (a triangle's class: its corners' most, a garment's over the skin)
        const cs = [0, 1, 2].map((k) => l.cls[l.index[t + k]]), cl = cs[0] === cs[1] || cs[0] === cs[2] ? cs[0] : cs[1];
        color.set(COLOUR[DRESSED_CLASSES[cl]] ?? [255, 0, 255], t);
      }
      VIEWS.forEach((yaw, vi) => blit(sheet, render([{ pos: l.position, tri: l.index, color }], { w: TW, h: TH, yaw, frame }), (li * 3 + vi) * TW, row * TH));
    });
  });
  const f = `${OUT_DOCS}/phase-j/street-${variant}.png`;
  png(f, sheet);
  console.log(`${f}: ${combos.map((c) => c.kind).join(', ')}`);
}
