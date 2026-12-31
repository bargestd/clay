// node tools/veg/editcheck.mjs: bundles and runs editcheck.ts
import { rolldown } from 'rolldown';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const root = new URL('../..', import.meta.url).pathname, out = join(mkdtempSync(join(tmpdir(), 'editcheck-')), 'check.mjs');
const b = await rolldown({ input: join(root, 'tools/veg/editcheck.ts'), platform: 'node', logLevel: 'silent', transform: { define: { 'import.meta.env': '({})' } } });
await b.write({ file: out, format: 'esm', codeSplitting: false });
await (await import(out)).run(root);
