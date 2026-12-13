// node tools/human/seal_check.mjs [count] [--only=a,b] [--face=id]
// Phase 6's seal check (PROMPT §9: the socket, lids and caruncle seal against the eyeball at any face and expression),
// run and pictured: wasm/accra-human/examples/seal_check.rs on the golden faces and `count` made ones (its report in
// docs/adam/phase-6/seal-check.json), then the worst case of each measure side by side, each as the check saw
// it (skin, lining red, eyeball white, back faces blue, the caruncle's ring yellow), via strip.py:
// docs/adam/phase-6/seal-worst.png. Exits as the check does: non-zero on a failure.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { here } from '../clay.mjs';

const args = process.argv.slice(2);
const run = spawnSync('cargo', ['run', '--release', '--locked', '-q', '--example', 'seal_check', '--', ...args], {
  cwd: here('wasm/accra-human'), stdio: 'inherit',
});
const report = JSON.parse(readFileSync(here('docs/adam/phase-6/seal-check.json'), 'utf8'));
const measures = ['socket', 'caruncle', 'closed', 'poke', 'back'];
const pics = measures.map((m) => here(`.cache/seal/${m}.ppm`)).filter(existsSync);
if (pics.length) {
  const labels = measures.filter((m) => existsSync(here(`.cache/seal/${m}.ppm`))).map((m) => {
    const w = (report.worst ?? []).find((x) => x.measure === m);
    return w ? `${m} ${w.value.toFixed(2)} mm (limit ${report.limitsMm?.[m] ?? '?'}): ${w.at}`.replaceAll(',', ';') : m;
  });
  const out = here('docs/adam/phase-6/seal-worst.png');
  const py = spawnSync('node', [here('tools/py.mjs'), here('tools/human/strip.py'), out, ...pics, `--labels=${labels.join(',')}`], { stdio: 'inherit' });
  if (py.status === 0) console.log(`the worst of each measure: ${out}`);
}
process.exitCode = run.status ?? 1;
