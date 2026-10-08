// Shared helpers for the screenshot harness and the benchmark runner.
import { spawn, execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

export const ROOT = new URL('..', import.meta.url).pathname;
export const PREVIEW_PORT = Number(process.env.PREVIEW_PORT ?? 4173);
/** build output folder: set OUT_DIR (and PREVIEW_PORT) to run next to another session's harness without sharing dist/ or :4173 */
export const OUT_DIR = process.env.OUT_DIR ?? 'dist';

export function build() {
  execSync(`npx vite build --outDir ${OUT_DIR}`, { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
}

/** Start `vite preview` on the production build; resolves once it answers. */
export async function startPreview() {
  // spawn vite itself (not npx) so stop() kills the server rather than orphaning it
  const proc = spawn(join(ROOT, 'node_modules/.bin/vite'), ['preview', '--outDir', OUT_DIR, '--port', String(PREVIEW_PORT), '--host', '127.0.0.1', '--strictPort'],
    { cwd: ROOT, stdio: 'ignore' });
  const url = `http://127.0.0.1:${PREVIEW_PORT}/`;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) return { url, stop: () => proc.kill() }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error('vite preview did not start');
}

/** Static server for reference/ (the old single-file viewer). */
export async function startStatic(dir, port) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
  const server = createServer(async (req, res) => {
    try {
      const p = normalize(join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
      if (!p.startsWith(dir)) throw new Error('outside');
      await stat(p);
      res.writeHead(200, { 'Content-Type': types[extname(p)] ?? 'application/octet-stream' });
      res.end(await readFile(p));
    } catch {
      res.writeHead(404); res.end();
    }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${port}/`, stop: () => server.close() };
}

/** Chromium with the real GPU: the default headless shell falls back to SwiftShader, the new headless mode doesn't. */
export async function launchGpuBrowser({ uncapped = false } = {}) {
  const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
  // benchmarks run without vsync / frame cap: at a capped 60 fps the GPU clocks down and timings stop meaning cost
  if (uncapped) args.push('--disable-gpu-vsync', '--disable-frame-rate-limit');
  return chromium.launch({ headless: true, channel: 'chromium', args });
}

/** Wait for the app's harness API (it appears once boot finishes), then for the first loaded frame. */
export async function waitForApp(page, timeout = 180000) {
  await page.waitForFunction(() => window.__accra !== undefined, null, { timeout, polling: 250 });
  await page.evaluate(() => window.__accra.ready);
}

export function today() {
  return new Date().toISOString().slice(0, 10);
}
