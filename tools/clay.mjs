// Clay's root, for Adam's tools (tools/human, tools/sandbox-server.mjs, tools/py.mjs). Adam was its own repo
// beside Clay, reading Clay through clay.config.json; since 7 Dec 2026 (Kobina: "bring [Adam] fully into clay", Phase 12)
// its folders are Clay's, at the same paths, so `clay()` and `here()` are both Clay's root. They are kept so the tools'
// calls stay as they were.
//
// Two things here keep a tool's run from writing where nobody asked:
//   - Vite's default config loader writes a temporary bundle into node_modules/.vite-temp: every Vite run here passes
//     configLoader 'native' (VITE_ARGS, viteOptions).
//   - Python writes __pycache__ beside every module it imports, and the uv environment would sync itself:
//     pythonEnv() and UV_ARGS run the pipeline's environment as it is (--frozen --no-sync) with bytecode writing off.
import { realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Clay's root, as its real path (~/WebstormProjects/clay-human was a link into it) */
export const HERE = realpathSync(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
/** Clay's root (the same: Adam is inside Clay) */
export const CLAY_ROOT = HERE;
export const clay = (...p) => join(CLAY_ROOT, ...p);
export const here = (...p) => join(HERE, ...p);

/** Vite's CLI flags for every tool's run (see above) */
export const VITE_ARGS = ['--configLoader', 'native'];
/** the same for Vite's API (createServer, build, preview) */
export const viteOptions = { configLoader: 'native' };

/** `uv run` under Clay's pipeline project, as it is: no lock update, no sync */
export const UV_ARGS = ['run', '--project', clay('pipeline'), '--frozen', '--no-sync'];
export const pythonEnv = (env = process.env) => ({ ...env, PYTHONDONTWRITEBYTECODE: '1', PYTHONUNBUFFERED: '1', UV_NO_SYNC: '1', UV_FROZEN: '1' });
