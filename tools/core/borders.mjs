// What may import what (docs/research/studio, D5): the engine and the game never need the editor or an app, so either can be taken away.
//   node tools/core/borders.mjs            fails on a line that crosses, and says which
// There are no exceptions to keep: the 28 crossings of 31 Dec 2026 were taken out that day. A type is a crossing too (it goes with the package). The
// one door: src/main.ts loads the editor when it is opened, and knows the shape of what it hands over (src/editor/host.ts).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const EDITOR = /^src\/editor\//, CLAY = 'src/vendor/sculptor/';
/** the part of the vendored Clay that is the editor: its window, its state, its panels (the rest is shapes, roads, bridges, assets: the engine's) */
const CLAY_UI = /^src\/vendor\/(scrubby-slider\/|sculptor\/(App|devPerformanceBuffer|state\/|ui\/|viewport\/|core\/(?!types|eventBus)|modules\/placement|modules\/.*(Panel|Module|Scene|Menu|Editing|Selection|Hud)))/;
const zone = (f) => EDITOR.test(f) || CLAY_UI.test(f) ? 'editor' : f.startsWith('apps/') ? 'app' : /^(playground|src\/playground)\//.test(f) ? 'playground' : 'engine';
const DOOR = { 'src/main.ts': /^src\/editor\/(host|boot)\.tsx?$/ };
const real = (p) => [p, `${p}.ts`, `${p}.tsx`, p.replace(/\.js$/, '.ts'), join(p, 'index.ts'), join(p, 'index.tsx')].find((c) => existsSync(c) && statSync(c).isFile());
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\bURL\(\s*)(['"])((?:\.{1,2}\/|@sculptor\/)[^'"\n]+)\1/g;
let bad = 0, files = 0;
const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) read(p); } };
function read(p) {
  const f = relative(ROOT, p);
  if (zone(f) !== 'engine') return;
  files++;
  // (comments blanked, their line breaks kept, so a line's number is right)
  const s = readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, (c) => c.replace(/[^\n]/g, ' '));
  for (const m of s.matchAll(SPEC)) {
    const w = m[2].split('?')[0], to = real(w.startsWith('@sculptor/') ? join(ROOT, CLAY, w.slice(10)) : resolve(dirname(p), w));
    if (!to) continue;
    const t = relative(ROOT, to), z = zone(t);
    if (z === 'engine' || DOOR[f]?.test(t)) continue;
    bad++;
    console.log(`FAIL ${f}:${s.slice(0, m.index).split('\n').length} imports ${t} (${z})\n     move what both need out of there, or hand it over (src/editor/host.ts)`);
  }
}
walk(join(ROOT, 'src'));
console.log(bad ? `FAIL: ${bad} crossings` : `ok: none of the engine's ${files} files needs the editor, an app or a playground`); process.exit(bad ? 1 : 0);
