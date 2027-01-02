// Clay with the code as it stands in this folder, without packing it: what changed is built (the page, the player, clay-host, side by side), and
// the desktop app is opened on that. It sits beside the packed Clay and has the same projects (~/Documents/Clay, or CLAY_PROJECTS).
//   npm run clay [-- <a project's or a game's folder>]     Enter builds again and ⌘R in Clay shows it; Ctrl+C ends it. --once: built, and no more
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..'), args = process.argv.slice(2), open = args.find((a) => !a.startsWith('--')), HOST = join(ROOT, 'wasm/target/native/clay-host');
const run = (name, cmd, a, cwd = ROOT) => new Promise((ok) => {
  const t = Date.now(), p = spawn(cmd, a, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }); let said = '';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { said += d; });
  p.on('error', (e) => { console.log(`${name}: ${e.message}`); ok(false); });
  p.on('close', (c) => { console.log(c ? `${name} could not be built:\n${said.trim().split('\n').slice(-25).join('\n')}` : `${name}  ${((Date.now() - t) / 1000).toFixed(0)} s`); ok(!c); });
});
const vite = (name, config) => run(name, process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error', '--config', `tools/${config}`]), made = () => (existsSync(HOST) ? statSync(HOST).mtimeMs : 0);
const build = async () => (await Promise.all([vite('the editor', 'vite.host.config.ts'), vite('the player', 'vite.player.config.ts'), run('clay-host', 'cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], join(ROOT, 'wasm'))])).every(Boolean);

if (!await build()) process.exit(1);
if (args.includes('--once')) process.exit(0);
const desk = join(ROOT, 'apps/desktop');
if (!existsSync(join(desk, 'node_modules/electron'))) { console.log('The desktop app’s own parts are not here yet: npm ci, in apps/desktop'); process.exit(1); }
const projects = process.env.CLAY_PROJECTS ?? join(homedir(), 'Documents/Clay'); mkdirSync(projects, { recursive: true });
(await import(join(desk, 'electron/haptics.mjs'))).haptics();
const { default: electron } = await import(join(desk, 'node_modules/electron/index.js'));
let app = null, again = false;
const start = () => { const a = app = spawn(electron, [desk, ...(open ? [resolve(open)] : [])], { stdio: 'inherit', env: { ...process.env, CLAY_PROJECTS: projects, CLAY_USER_DATA: process.env.CLAY_USER_DATA ?? join(homedir(), 'Library/Application Support/Clay from source') } }); a.on('close', () => { if (again) { again = false; start(); } else process.exit(0); }); };
start(); let was = made(), busy = false;
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { app?.kill(); });
console.log('Clay is open on this folder’s code. Enter builds it again; Ctrl+C ends it.');
process.stdin.on('data', async () => {
  if (busy) return; busy = true;
  if (await build()) { if (made() !== was) { was = made(); again = true; console.log('clay-host is another: Clay opens again'); app.kill(); } else console.log('Press ⌘R in Clay'); }
  busy = false;
});
