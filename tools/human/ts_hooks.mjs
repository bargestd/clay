// Node hooks for tools that run Clay's hair system (src/hair/vendor, tools/hair/vendor: Kobina's hair project) as it
// is: relative imports without extensions resolve to `.ts` (Clay's tsconfig resolves them so), and its TypeScript is
// compiled by the oxc transform that Clay's Vite runs (rolldown/experimental transformSync; node_modules is Clay's,
// nothing installed here), since Node strips types only and his code has parameter properties (`constructor(readonly
// x)`), which stripping refuses. (Clay's typescript is 7, the native compiler, with no JavaScript API.)
//   import './ts_hooks.mjs';   first, before any import of his code
// It also resolves tsconfig's @clay/* and @sculptor/* to Clay's sources (read, never written), for the tools that run
// Adam code which imports Clay's (the rig's pose maths).
import { registerHooks, createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CLAY_ROOT } from '../clay.mjs';

const require = createRequire(import.meta.url);
const { transformSync } = require('rolldown/experimental');

registerHooks({
  resolve(specifier, context, next) {
    // (tsconfig's @clay/* and @sculptor/*: Clay's sources, read in place)
    const alias = specifier.startsWith('@clay/') ? `${CLAY_ROOT}/src/${specifier.slice(6)}` : specifier.startsWith('@sculptor/') ? `${CLAY_ROOT}/src/editor/vendor/sculptor/${specifier.slice(10)}` : null;
    if (alias) {
      const u = pathToFileURL(alias).href;
      if (/\.[cm]?[jt]s$/.test(alias)) return next(u, context);
      try { return next(`${u}.ts`, context); } catch { return next(u, context); }
    }
    if (/^\.\.?\//.test(specifier) && !/\.[cm]?[jt]s$/.test(specifier)) {
      try { return next(`${specifier}.ts`, context); } catch { /* not a .ts module: as written */ }
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith('file:') || !url.endsWith('.ts')) return next(url, context);
    const source = readFileSync(fileURLToPath(url), 'utf8');
    const out = transformSync(fileURLToPath(url), source, { lang: 'ts' });
    if (out.errors?.length) throw new Error(`${url}: ${out.errors.map((e) => e.message).join('; ')}`);
    return { format: 'module', source: out.code, shortCircuit: true };
  },
});
