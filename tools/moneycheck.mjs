// Money in the game is written with the cedi sign alone, right before the number: ₵15 (Kobina, 1 Jan 2027; CLAUDE.md "Money is written with the cedi sign alone"). Fails on GH₵, GH¢, GHS, GHC
// and "Ghana cedis" in the code, the tools that draw signs and labels, the playgrounds and the game's own data files. Research notes quote their sources as they are, and are not read.
//   node tools/moneycheck.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
// (a word of its own: BGHS is a beach bar's flags. \u20b5 is ₵ written as code)
const WRONG = /GH\s?(?:₵|¢|\\u20b5|\\u00a2|\\xa2)|(?<![A-Za-z0-9])GH[SC](?![A-Za-z0-9])|Ghana(?:ian)? cedi/i;
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src', 'wasm', 'tools', 'pipeline', 'playground', 'public/edits', 'public/data'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n')
  .filter((f) => /\.(ts|tsx|js|mjs|py|rs|html|css|json|glsl)$/.test(f) && f !== 'tools/moneycheck.mjs' && !/\/vendor\/|\.gen\.ts$/.test(f));
let bad = 0, read = 0;
for (const f of files) {
  let t; try { t = readFileSync(ROOT + f, 'utf8'); } catch { continue; } if (t.length > 4e6) continue; read++;
  if (!WRONG.test(t)) continue;
  t.split('\n').forEach((l, i) => { const m = WRONG.exec(l); if (m) { bad++; console.log(`FAIL ${f}:${i + 1}: "${l.slice(Math.max(0, m.index - 20), m.index + 24).trim()}" (write ₵ right before the number)`); } });
}
console.log(bad ? `${bad} places` : `ok: ₵ alone in ${read} files`); process.exit(bad ? 1 : 0);
