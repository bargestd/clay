// The beaches' ground as the game has it (the coast's profile, the gradings, the editor's sculpting), 2 m apart, for the
// layout (pipeline/accra_pipeline/beach.py, which runs this when the terrain is newer):
//   node tools/trade/beach/ground.mjs     writes pipeline/cache/trade/beach/ground.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { terrainOf } from '../../terrain/terrain.mjs';

const ROOT = new URL('../../..', import.meta.url).pathname;
const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', define: { __EDITOR__: 'true' }, server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const { terrain } = await terrainOf(vite, ROOT);
const { initGround } = await vite.ssrLoadModule('/src/gen/groundKernel.ts');
await initGround(readFileSync(`${ROOT}src/wasm/ground/accra_ground_bg.wasm`));
const { TerrainSampler } = await vite.ssrLoadModule('/src/gen/terrainSampler.ts'), t = new TerrainSampler(terrain), out = {};
for (const [name, x0, y0, x1, y1] of [['labadi', 8640, -5460, 9320, -5080], ['laboma', 9440, -5230, 9960, -4960]]) {
  const h = [];
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) h.push(+t.heightAt(x, y).toFixed(2));
  out[name] = { x0, y0, w: (x1 - x0) / 2 + 1, step: 2, h };
}
writeFileSync(`${ROOT}pipeline/cache/trade/beach/ground.json`, JSON.stringify(out));
await vite.close();
process.exit(0);
