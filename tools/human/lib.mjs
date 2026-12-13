// The measuring and shooting helpers, from Clay's own tools/lib.mjs (imported, not copied): Chromium with the real GPU
// and no frame cap, waiting for the game's harness API. Plus what Adam's tools share.
import { clay } from '../clay.mjs';

const lib = await import(clay('tools/lib.mjs'));
export const { waitForApp, today } = lib;

// Clay's Playwright (its node_modules) launches the Chromium build it was released with. When that build is not in the
// browser cache (20 Nov 2026: Playwright 1.63 wants chromium-1243, the machine has only chromium-1248, Chrome for
// Testing 156), the newest installed build is used instead, with Clay's own launch flags (tools/lib.mjs
// launchGpuBrowser), for the sandbox and for Clay's page alike. Nothing is downloaded: installing the build Clay wants
// is `npx playwright install chromium` in Clay, Kobina's call.
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
const { chromium } = await import(clay('node_modules/playwright/index.mjs'));
export let browserNote = `Clay's Playwright Chromium (${chromium.executablePath()})`;
if (!existsSync(chromium.executablePath())) {
  const cache = process.env.PLAYWRIGHT_BROWSERS_PATH ?? join(homedir(), 'Library/Caches/ms-playwright');
  const builds = existsSync(cache) ? readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => +b.split('-')[1] - +a.split('-')[1]) : [];
  const exe = builds.map((d) => join(cache, d, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')).find(existsSync);
  if (!exe) throw new Error(`no Chromium for Playwright: ${chromium.executablePath()} is missing and no other build is in ${cache}`);
  const launch = chromium.launch.bind(chromium);
  chromium.launch = (opts = {}) => launch({ executablePath: exe, ...opts });
  browserNote = `installed ${exe.split('/').find((x) => x.startsWith('chromium-'))} in place of Playwright's ${chromium.executablePath().split('/').find((x) => x.startsWith('chromium-'))}`;
}
export const { launchGpuBrowser } = lib;

/** Clay's bench viewports per preset (tools/bench.mjs VIEWPORTS), read from the file so they stay Clay's */
import { readFileSync } from 'node:fs';
const benchSrc = readFileSync(clay('tools/bench.mjs'), 'utf8');
const vp = /const VIEWPORTS = (\{[\s\S]*?\n\});/.exec(benchSrc)?.[1];
if (!vp) throw new Error("Clay's tools/bench.mjs VIEWPORTS not found: update tools/human/lib.mjs");
export const VIEWPORTS = Function(`return (${vp});`)();

/** Clay's people poses (tools/npc/poses.json) */
export const POSES = JSON.parse(readFileSync(clay('tools/npc/poses.json'), 'utf8'));
