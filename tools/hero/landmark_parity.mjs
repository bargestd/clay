// Checks the worker's landmark builder (src/gen/landmark.ts) against the loader it replaced (three's GLTFLoader and
// the old main-thread conversion, kept in tools/hero/parity/reference.ts): every model in the registry, full and low,
// on the game's terrain, compared value for value. Run it after adding or re-exporting a model, and after touching
// the builder; it also says so when a file uses something the builder does not read.
//   node tools/hero/landmark_parity.mjs --base=http://localhost:5181/      (a running dev server)
import { launchGpuBrowser } from '../lib.mjs';

const base = process.argv.find((a) => a.startsWith('--base='))?.slice(7) ?? 'http://localhost:5173/';
const browser = await launchGpuBrowser();
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto(`${base}tools/hero/parity/index.html`);
  await page.waitForFunction(() => window.__parity?.done, null, { timeout: 300000, polling: 250 });
  const res = await page.evaluate(() => window.__parity);
  if (res.error) { console.log('failed:', res.error); failed = true; }
  for (const r of res.rows) {
    console.log(`${r.ok ? 'same  ' : 'DIFFER'} ${r.file.padEnd(38)} ${String(r.tris).padStart(8)} tris ${String(r.instances).padStart(6)} inst  worker builder ${r.newMs.toFixed(1).padStart(6)} ms, old loader ${r.oldMs.toFixed(1).padStart(6)} ms`);
    for (const n of r.notes) console.log(`         ${n}`);
    if (!r.ok) failed = true;
  }
  const same = res.rows.filter((r) => r.ok).length;
  console.log(`${same} of ${res.rows.length} files the same`);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
