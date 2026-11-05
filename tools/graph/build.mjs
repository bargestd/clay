// npm run graphs [-- --check] [-- --schema]: every game graph (src/game/graphs/*.graph.json) checked and compiled to
// TypeScript (src/game/graphs/generated/<id>.ts, with a map from its lines to the nodes, and an index the game worker
// imports). --check: compile and compare, exit 1 if a generated file is stale or missing (CI). --schema: also write
// docs/game/graph.schema.json and docs/game/nodes.md from the node library, for whoever writes graphs by hand or by AI.
// The compiler is the same TypeScript the editor runs (src/game/graph/compile.ts), loaded through Vite. First the
// physics' tunables are read from the Rust (tools/graph/tunables.mjs) into src/game/graph/tunables.ts, which the
// physics nodes offer.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { compileAll, stale, writeAll } from './lib.mjs';
import { tunablesTs } from './tunables.mjs';

const ROOT = new URL('../..', import.meta.url).pathname;
const check = process.argv.includes('--check'), schema = process.argv.includes('--schema');

const tunPath = join(ROOT, 'src/game/graph/tunables.ts'), tun = tunablesTs(ROOT);
const tunStale = !existsSync(tunPath) || readFileSync(tunPath, 'utf8') !== tun;
if (check && tunStale) { console.error('stale: src/game/graph/tunables.ts (wasm/accra-phys/src/tune.rs changed)\nrun: npm run graphs'); process.exit(1); }
if (!check && tunStale) { writeFileSync(tunPath, tun); console.log('wrote src/game/graph/tunables.ts from tune.rs'); }

const vite = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { middlewareMode: true, hmr: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { compile, report } = await vite.ssrLoadModule('/src/game/graph/compile.ts');
  const r = compileAll(ROOT, compile, report);
  for (const line of r.lines) console[line.includes(': error') ? 'error' : 'warn'](line);
  if (r.errors) { console.error(`${r.errors} graph(s) with errors: nothing written`); process.exit(1); }
  if (check) {
    const s = stale(ROOT, r.out);
    for (const f of s) console.error(`stale: src/game/graphs/generated/${f}`);
    if (s.length) { console.error('run: npm run graphs'); process.exit(1); }
    console.log(`${r.files.length} graphs, generated code up to date`);
  } else {
    writeAll(ROOT, r.out);
    console.log(`${r.files.length} graphs compiled into src/game/graphs/generated`);
  }
  if (schema) {
    const { graphSchema, catalogue } = await vite.ssrLoadModule('/src/game/graph/schema.ts');
    writeFileSync(join(ROOT, 'docs/game/graph.schema.json'), JSON.stringify(graphSchema(), null, 1) + '\n');
    writeFileSync(join(ROOT, 'docs/game/nodes.md'), catalogue() + '\n');
    console.log('wrote docs/game/graph.schema.json and docs/game/nodes.md');
  }
} finally {
  await vite.close();
}
