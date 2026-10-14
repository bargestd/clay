// The vegetation tools' own dev server (tools/vite.veg.config.ts: hot reload off, its own dependency cache), started for
// one tool run and stopped with it, so a measuring run never shares a server or a port with another session's.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from '../lib.mjs';

/** `isolate`: serve the page cross-origin isolated (a 5 microsecond clock for tools/veg/mainprof.mjs) */
export async function startVegServer(port = Number(process.env.VEG_PORT ?? 5184), { isolate = false } = {}) {
  const url = `http://127.0.0.1:${port}/`;
  try { if ((await fetch(url)).ok) return { url, stop() {} }; } catch { /* not running: start it */ }
  const proc = spawn(join(ROOT, 'node_modules/.bin/vite'), ['--config', 'tools/vite.veg.config.ts', '--port', String(port), '--host', '127.0.0.1', '--strictPort'],
    { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VEG_ISOLATE: isolate ? '1' : '' } });
  for (let i = 0; i < 200; i++) {
    try { if ((await fetch(url)).ok) return { url, stop: () => proc.kill() }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  proc.kill();
  throw new Error('vite did not start');
}
