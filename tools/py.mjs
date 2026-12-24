// Run a Adam Python tool under Clay's uv environment (PROMPT.md §2.1 "Python"), as it is:
//   node tools/py.mjs tools/human/<script>.py [args]
// = uv run --project $CLAY_ROOT/pipeline --frozen --no-sync python -I -B -u <script> [args], from this repo's root.
// Clay's lockfile is never updated, its .venv never synced, and no __pycache__ lands beside Clay's modules
// (tools/clay.mjs). A package Clay's environment lacks is an ADR and Kobina's call, not an install here.
// -I (isolated): the tools read downloaded, untrusted files (.cache/sources), so neither the current folder nor the
// script's own folder is on sys.path; a tool that imports a sibling puts its own folder on sys.path itself.
import { spawnSync } from 'node:child_process';
import { HERE, UV_ARGS, pythonEnv } from './clay.mjs';

const args = process.argv.slice(2);
if (!args.length) { console.error('node tools/py.mjs <script.py> [args]'); process.exit(2); }
const r = spawnSync('uv', [...UV_ARGS, 'python', '-I', '-B', '-u', ...args], { stdio: 'inherit', env: pythonEnv(), cwd: HERE });
process.exit(r.status ?? 1);
