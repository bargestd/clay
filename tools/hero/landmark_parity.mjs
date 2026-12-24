// Checks the workers' landmark builder in Rust (src/gen/landmarkKernel.ts, wasm/accra-gen/src/landmark.rs) against the
// TypeScript one (src/gen/landmark.ts), to the bit, and that against the loader it replaced (three's GLTFLoader and the
// old main-thread conversion, kept in tools/hero/parity/reference.ts) where the old one knows a model's looks: every
// model in the registry, full, low and what cars hit, on the game's terrain, and the trains. Run it after adding or
// re-exporting a model, and after touching a builder; it also says so when a file uses something they do not read.
//   node tools/hero/landmark_parity.mjs [--base=http://localhost:5181/] [--bench=7]      (a running dev server)
// --bench: the middle time of so many builds each way too: only on a free machine.
import { launchGpuBrowser } from '../lib.mjs';

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt('base', 'http://localhost:5173/').replace(/\/?$/, '/'), bench = opt('bench', '');
const browser = await launchGpuBrowser();
let failed = false;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto(`${base}tools/hero/parity/index.html${bench ? `?bench=${bench}` : ''}`);
  await page.waitForFunction(() => window.__parity?.done, null, { timeout: 600000, polling: 250 });
  const res = await page.evaluate(() => window.__parity);
  console.log(res.text);
  failed = res.bad > 0;
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
