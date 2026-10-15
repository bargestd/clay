// Benchmark runner: the fixed CBD -> Ring Road -> Airport City flight on High (1920x1080) and Low (phone viewport),
// plus time-to-flyable with throttled broadband (25 Mbit/s, 40 ms RTT). Results -> docs/perf/<date>-<milestone>-<preset>.json
//   npm run bench -- M0 [--no-build] [--presets=high,low]
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, build, launchGpuBrowser, startPreview, today, waitForApp } from './lib.mjs';

const args = process.argv.slice(2);
const milestone = args.find((a) => !a.startsWith('--')) ?? 'M0';
const presets = (args.find((a) => a.startsWith('--presets='))?.slice(10) ?? 'high,low').split(',');
const qset = args.find((a) => a.startsWith('--qset='))?.slice(7) ?? '';      // A/B: e.g. --qset=terrainStride:2
const data = args.find((a) => a.startsWith('--data='))?.slice(7) ?? '';      // another data folder (public/data/<it>): e.g. --data=v1-first
const tag = qset ? '-' + qset.replace(/[:,]/g, '-') : '';
const VIEWPORTS = {
  high: { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 },
  medium: { viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 },
  low: { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true },
  ultra: { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1 },
};

if (!args.includes('--no-build')) build();
const preview = await startPreview();
const browser = await launchGpuBrowser({ uncapped: !args.includes('--vsync') });
await mkdir(join(ROOT, 'docs/perf'), { recursive: true });

try {
for (const preset of presets) {
  // 1) time to flyable, cold cache, throttled network
  const ctx = await browser.newContext(VIEWPORTS[preset]);
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: (25e6 / 8), uploadThroughput: (5e6 / 8) });
  await page.goto(`${preview.url}?harness=1&q=${preset}${qset ? '&qset=' + qset : ''}${data ? '&data=' + data : ''}${args.includes('--m5') ? '&m5=1' : ''}`);
  await waitForApp(page);
  const flyableMs = await page.evaluate(() => window.__accra.flyableMs);
  const bytes = await page.evaluate(() => window.__accra.flyableBytes);
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  console.log(`${preset}: flyable in ${(flyableMs / 1000).toFixed(2)} s at 25 Mbit/s, ${(bytes / 1e6).toFixed(2)} MB transferred`);

  // 2) the benchmark flight
  page.on('console', (m) => { if (m.type() === 'error') console.error('  console error:', m.text()); });
  const r = await page.evaluate(() => window.__accra.bench());
  const result = { milestone, date: today(), qset, uncapped: !args.includes('--vsync'), ...r, flyableMs, initialMB: +(bytes / 1e6).toFixed(2), network: '25 Mbit/s, 40 ms RTT, cold cache' };
  const file = join(ROOT, 'docs/perf', `${today()}-${milestone}-${preset}${tag}.json`);
  await writeFile(file, JSON.stringify(result, null, 1) + '\n');
  // the WebGL timer query over-reports on Apple GPUs (6.7 ms with only the sky drawn): the uncapped frame p50 is the
  // GPU cost while GPU-bound; the timer stays in the JSON for comparison with older runs
  console.log(`${preset}: ${r.fpsAvg} fps avg, 1% low ${r.low1Fps}, p50 ${r.p50Ms} ms, p99 ${r.p99Ms} ms, worst ${r.worstMs} ms, ` +
    `${r.framesOver33ms} frames > 33 ms, ${r.drawCallsMax} draws max, ${r.trianglesMaxM} M tris max (GPU timer ${r.gpuMsAvg ?? 'n/a'} ms) -> ${file.replace(ROOT, '')}`);
  await ctx.close();
}
} finally {
  await browser.close();
  preview.stop();
}
