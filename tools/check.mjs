// One command for the checks: it runs them, says pass or fail for each, and ends with an error when any failed.
//
//   npm run check                    the quick set: types, graphs, the tests of the Rust that changed, the checks with no page,
//                                    and the five that open the editor and the game (two minutes, and what the Rust takes to build)
//   npm run check -- --all           everything in the table, and the tests of every Rust crate
//   npm run check -- save power      only the ones with these in their name or group (types, rust, plain, editor, game…)
//   npm run check -- --clean      only the ones a clean copy can run, with none of the city's data: what GitHub runs (.github/workflows/ci.yml)
//   npm run check -- --list          the table, and which old scripts are not in it and why
//   --base=http://localhost:5173/    on a server that is running (else one of its own, with no hot reload: what other
//                                    sessions change does not load a page again in the middle of a check)
//   --pages=1                        how many browsers at a time (two: more share the graphics chip and time out)
//
// A check goes in the table when it needs no hand: it ends by itself, says FAIL or ends with an error when something is wrong,
// and writes nothing in the repository but pictures git ignores. A file under tools/ named *check*.mjs that is neither in the
// table nor in LEFT_OUT is told at the end, so none is forgotten.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), OUT = join(tmpdir(), 'accra-check');
// (clay-host writes to the city last opened in Clay, which it reads in your own ~/.clay: every check has an empty home instead)
process.env.CLAY_HOME = mkdtempSync(join(tmpdir(), 'clay-home-'));
const argv = process.argv.slice(2), flags = Object.fromEntries(argv.filter((a) => a.startsWith('--')).map((a) => { const [k, ...v] = a.slice(2).split('='); return [k, v.join('=') || '1']; }));
const names = argv.filter((a) => !a.startsWith('--')), PAGES = Math.max(1, Number(flags.pages ?? 2)), PLAIN = 3;

/** [name, group, script and arguments, seconds it may take, in the quick set]. {base} is the server with a slash at its end,
 *  {host} without, {out} a folder for its pictures. A group of plain checks opens no page */
const TABLE = [
  ['types', 'types', 'npx tsc --noEmit', 120, 1],
  ['graphs', 'types', 'node tools/graph/build.mjs --check', 120, 1],
  ['changes', 'plain', 'node tools/editor/changescheck.mjs', 60, 1],
  ['core', 'plain', 'node tools/core/corecheck.mjs', 30, 1],
  ['borders', 'plain', 'node tools/core/borders.mjs', 30, 1],
  ['money', 'plain', 'node tools/moneycheck.mjs', 30, 1],
  ['words', 'plain', 'node tools/wordscheck.mjs', 30, 1],
  ['corners', 'plain', 'node tools/core/corners.mjs', 30, 1],
  ['frameplan', 'plain', 'node tools/core/plancheck.mjs', 30, 1],
  ['drawnlist', 'editor', 'node tools/core/pagecheck.mjs --base={base}', 120, 1],
  ['drawncity', 'editor', 'node tools/core/seen.mjs --url={base} --at=street --turns=6 --steps=6', 180],
  ['knockeddown', 'editor', 'node tools/core/knocked.mjs --is={base}', 120],
  ['peopleunseen', 'editor', 'node tools/occlusion/people.mjs --base={base} --at=makola --secs=8', 120],
  ['peoplebounds', 'editor', 'node tools/occlusion/peoplebounds.mjs --base={base}', 90],
  ['shaders', 'editor', 'node tools/core/shaders.mjs --url={base}', 180],
  ['frameplancity', 'editor', 'node tools/core/planpage.mjs --base={base}', 180],
  ['fencepick', 'plain', 'node tools/fence/pickcheck.mjs', 120],
  ['tyres', 'plain', 'node tools/game/tyrecheck.mjs', 120],
  ['homewaste', 'plain', 'node tools/houses/wastecheck.mjs', 120],
  ['dna', 'plain', 'node tools/human/check_dna.mjs', 120],
  ['glb', 'plain', 'node tools/models/glbcheck.mjs', 120],
  ['place', 'plain', 'node tools/models/placecheck.mjs', 120],
  ['feet', 'plain', 'node tools/npc/feetcheck.mjs', 120],
  ['seahost', 'plain', 'node tools/sea/framecheck.mjs', 120],
  ['sealife', 'plain', 'node tools/sea/lifecheck.mjs', 120],
  ['seamodel', 'plain', 'node tools/sea/modelcheck.mjs', 120],
  ['rivers', 'plain', 'node tools/sea/rivercheck.mjs', 120],
  ['waters', 'plain', 'node tools/sea/waterscheck.mjs', 120],
  ['floods', 'plain', 'node tools/shore/floodcheck.mjs', 120],
  ['solids', 'plain', 'node tools/solids/collidecheck.mjs --presets', 120],
  ['fresh', 'plain', 'node tools/swim/freshcheck.mjs', 120],
  ['seen', 'plain', 'node tools/terrain/seencheck.mjs', 120],
  ['vegedits', 'plain', 'node tools/veg/editcheck.mjs', 120],
  ['search', 'plain', 'node tools/search/searchcheck.mjs', 60],
  ['services', 'plain', 'node tools/services/places.mjs --check', 60],
  ['trainstand', 'plain', 'node tools/train/standcheck.mjs', 60],
  ['trainsounds', 'plain', 'node tools/sound/tablecheck.mjs', 60],
  ['save', 'editor', 'node tools/editor/savecheck.mjs --base={base}', 240, 1],
  ['day', 'editor', 'node tools/editor/daycheck.mjs --base={base}', 180, 1],
  ['samehost', 'rust', 'node tools/host/samecheck.mjs --build', 240, 1],
  ['live', 'rust', 'node tools/host/livecheck.mjs --build', 240, 1],
  ['many', 'rust', 'node tools/host/manycheck.mjs --build', 120],
  ['host', 'editor', 'node tools/host/hostcheck.mjs --build', 300, 1],
  ['city-app', 'editor', 'node tools/host/hostcheck.mjs --as-app', 300, 1],
  ['together', 'editor', 'node tools/host/togethercheck.mjs --build', 300, 1],
  ['jail', 'editor', 'node tools/host/jailcheck.mjs', 150, 1],
  ['export', 'editor', 'node tools/host/exportcheck.mjs --build', 240, 1],
  ['packs', 'editor', 'node tools/host/packscheck.mjs --build', 240, 1],
  ['clouds', 'editor', 'node tools/host/cloudscheck.mjs --build', 240, 1],
  ['sky', 'editor', 'node tools/host/skycheck.mjs --build', 240, 1],
  ['mac', 'editor', 'node tools/host/maccheck.mjs --build', 240, 1],
  ['windows', 'editor', 'node tools/host/wincheck.mjs --build', 240, 1],
  ['quick', 'editor', 'node tools/editor/quickcheck.mjs --base={base}', 240],
  ['blocks', 'editor', 'node tools/editor/blockscheck.mjs', 90, 1],
  ['code', 'editor', 'node tools/editor/codecheck.mjs', 120, 1],
  ['scripts', 'editor', 'node tools/editor/scriptcheck.mjs --build', 240, 1],
  ['keep', 'plain', 'node tools/editor/keepcheck.mjs', 60, 1],
  ['guard', 'plain', 'node tools/editor/guardcheck.mjs', 60, 1],
  ['graph', 'plain', 'node tools/editor/graphcheck.mjs', 60, 1],
  ['loops', 'editor', 'node tools/editor/loopcheck.mjs', 120, 1],
  ['js', 'editor', 'node tools/editor/jscheck.mjs', 130, 1],
  ['native', 'editor', 'node tools/editor/nativecheck.mjs', 180, 1],
  ['languages', 'editor', 'node tools/editor/langcheck.mjs', 430, 1],
  ['tabs', 'editor', 'node tools/editor/tabscheck.mjs', 180, 1],
  ['files', 'editor', 'node tools/editor/filescheck.mjs', 180, 1],
  ['hooks', 'editor', 'node tools/editor/hookcheck.mjs', 180, 1],
  ['city-scripts', 'editor', 'node tools/editor/cityscriptcheck.mjs', 300, 1],
  ['plugins', 'editor', 'node tools/editor/plugincheck.mjs --build', 240, 1],
  ['site', 'plain', 'node website/tools/check.mjs --draft', 90, 1],
  ['sitehelp', 'editor', 'node website/tools/help.mjs', 90],
  ['sitefirst', 'editor', 'node website/tools/shots.mjs first', 90],
  ['siteexamples', 'editor', 'node website/tools/examples.mjs', 200],
  ['backups', 'editor', 'node tools/editor/backupcheck.mjs --build', 240, 1],
  ['plants', 'editor', 'node tools/editor/plantscheck.mjs --base={base}', 240],
  ['together-far', 'editor', 'node tools/host/togethercheck.mjs --far --build', 300, 1],
  ['far', 'rust', 'node tools/host/farcheck.mjs --build', 240, 1],
  ['google', 'editor', 'node tools/host/googlecheck.mjs --build', 240, 1],
  ['project', 'editor', 'node tools/editor/projectcheck.mjs --base={base}', 240, 1],
  ['rail', 'editor', 'node tools/editor/railcheck.mjs --base={base}', 240, 1],
  ['engine', 'editor', 'node tools/editor/enginecheck.mjs --base={base}', 240, 1],
  ['blank-project', 'editor', 'node tools/editor/blankprojectcheck.mjs --base={base}', 240, 1],
  ['blank-tools', 'editor', 'node tools/editor/blankcheck.mjs --base={base} --part=tools', 240, 1],
  ['prefabs', 'editor', 'node tools/editor/prefabcheck.mjs --base={base} --many=100', 90, 1],
  ['blank-rows', 'editor', 'node tools/editor/blankcheck.mjs --base={base} --part=rows', 240],
  ['blockmenu', 'editor', 'node tools/editor/blockmenucheck.mjs --base={base}', 240],
  ['docks', 'editor', 'node tools/editor/dockcheck.mjs --base={base}', 240],
  ['drains', 'editor', 'node tools/editor/draincheck.mjs --base={base}', 240],
  ['grassedge', 'editor', 'node tools/editor/grassedgecheck.mjs --base={base}', 240],
  ['motion-docks', 'editor', 'node tools/editor/motioncheck.mjs --base={base} --part=docks', 240],
  ['motion-windows', 'editor', 'node tools/editor/motioncheck.mjs --base={base} --part=windows', 240],
  ['motion-docs', 'editor', 'node tools/editor/motioncheck.mjs --base={base} --part=docs', 240],
  ['nodes', 'editor', 'node tools/editor/nodecheck.mjs --base={base}', 240],
  ['merge', 'editor', 'node tools/editor/mergecheck.mjs --base={base}', 400],
  ['parts', 'editor', 'node tools/editor/partscheck.mjs --base={base}', 600],
  ['pick', 'editor', 'node tools/editor/pickcheck.mjs --base={base}', 400],
  ['power', 'editor', 'node tools/editor/powercheck.mjs --base={base}', 500],
  ['reload', 'editor', 'node tools/editor/reloadcheck.mjs --base={base}', 240],
  ['select', 'editor', 'node tools/editor/selectcheck.mjs --base={base}', 240],
  ['assets', 'editor', 'node tools/editor/assetscheck.mjs {out} --base={host}', 240],
  ['grid', 'editor', 'node tools/editor/gridcheck.mjs --base={base}', 240],
  ['yards', 'editor', 'node tools/editor/yardcheck.mjs --base={base}', 240],
  ['thatch', 'editor', 'node tools/editor/thatchcheck.mjs {out} --base={host}', 240],
  ['bins', 'editor', 'node tools/editor/wastecheck.mjs --base={base}', 240],
  ['fence', 'editor', 'node tools/fence/editcheck.mjs --base={base}', 240],
  ['flags', 'editor', 'node tools/flags/editcheck.mjs --base={base}', 240],
  ['mapsigns', 'editor', 'node tools/search/mapcheck.mjs --base={base}', 120],
  ['fuel', 'editor', 'node tools/fuel/editcheck.mjs --base={base} --out=editor-fuel', 240],
  ['poles', 'editor', 'node tools/poles/editcheck.mjs --base={base}', 240],
  ['signs', 'editor', 'node tools/signs/editcheck.mjs --base={base}', 240],
  ['streetedit', 'editor', 'node tools/streetedit/editcheck.mjs --base={base} --out={out}', 240],
  ['surfaces', 'editor', 'node tools/streetedit/surfacecheck.mjs --base={base} --out={out}', 240],
  ['stands', 'editor', 'node tools/trade/editcheck.mjs {out} --base={base}', 240],
  ['play', 'game', 'node tools/playcheck.mjs --base={base}', 240, 1],
  ['kit', 'game', 'node tools/kitcheck.mjs --base={base}', 240, 1],
  ['keys', 'game', 'node tools/game/keyscheck.mjs --base={host}', 60, 1],
  ['photo', 'game', 'node tools/game/photocheck.mjs --base={host}', 60, 1],
  ['panels', 'game', 'node tools/panelcheck.mjs', 240, 1],
  ['quality', 'game', 'node tools/game/qualitycheck.mjs --base={host}', 30, 1],
  ['camera', 'game', 'node tools/game/cameracheck.mjs --base={host}', 120, 1],
  ['hear', 'game', 'node tools/hearcheck.mjs --url={base}', 240],
  ['playground', 'game', 'node tools/pgcheck.mjs --base={host}', 240],
  ['fencewalk', 'game', 'node tools/fence/walkcheck.mjs --base={base}', 240],
  ['towers', 'game', 'node tools/game/towercheck.mjs --base={base}', 240],
  ['stands-hit', 'game', 'node tools/trade/hitcheck.mjs {out} --base={host}', 240],
  ['music', 'game', 'node tools/sound/musiccheck.mjs --base={host}', 240],
  ['credits', 'game', 'node tools/game/creditscheck.mjs --base={host}', 240],
  ['radiopage', 'game', 'node tools/sound/radiocheck.mjs --base={host}', 240],
  ['grass-still', 'game', 'node tools/grass/stillcheck.mjs --base={base}', 240],
  ['sea-programs', 'game', 'node tools/sea/programscheck.mjs --base={host}', 240],
  ['lights', 'game', 'node tools/lights/gamecheck.mjs {out} --base={host}', 240],
];
/** those that need nothing but what is in git: no city data and no Rust to build (`site` opens a browser) */
const CLEAN = new Set(['types', 'graphs', 'changes', 'core', 'borders', 'money', 'words', 'corners', 'frameplan', 'keep', 'guard', 'graph', 'site']);
const NO_PAGE = new Set(['types', 'plain', 'rust']);

/** scripts that are not in the table, and why */
const LEFT_OUT = {
  'tools/editor/bakecheck.mjs': "writes the city's packs or files, so it is run by hand",
  'tools/editor/carrycheck.mjs': "writes the city's packs or files, so it is run by hand",
  'tools/editor/modelcheck.mjs': "writes the city's packs or files, so it is run by hand",
  'tools/editor/carscheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/check.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/clickcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/grassdelcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/grassmediancheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/grassroadcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/grasssitecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/hidecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/toolscheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/editor/vehcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/lights/lightcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/lights/pagecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/lights/yardcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/looks/nearcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/models/lowpoly/doorcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/models/lowpoly/taxicheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/npc/drivecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/npc/groundcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/origincheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/physcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/ragecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/roads/flushcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/roads/live/livecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/roads/sinkcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/signcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/soundcheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/roads/drivecheck.mjs': "prints what it finds and has no pass or fail: to be read",
  'tools/fence/portcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/grass/loopcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/occlusion/lampcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/solids/shellcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/terrain/editcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/terrain/portcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/terrain/roadeditcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/rail/pickcheck.mjs': "proves new code against the old it replaced, from a file or folder given to it",
  'tools/rail/timecheck.mjs': "proves new code against the old it replaced, from a file or folder given to it",
  'tools/rail/piececheck.mjs': "proves new code against the old it replaced, from a file or folder given to it",
  'tools/terrain/streetcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/trade/portcheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/human/scale/gpuskincheck.mjs': "proves new code against the old it replaced, from a folder given to it",
  'tools/grass/portcheck.mjs': "proved a port on the day; what it compares was changed on purpose since",
  'tools/sea/boatcheck.mjs': "proved a port on the day; what it compares was changed on purpose since",
  'tools/sea/washcheck.mjs': "does not start since the sea reads a page's address (import.meta.env)",
  'tools/human/finish_check.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/scale/farcheck.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/scale/lookcheck.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/scale/nearcheck.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/seal_check.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/wardrobe/check.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/wardrobe/look_check.mjs': "Adam's, run in Adam's own sandbox",
  'tools/human/wardrobe/shoes/lookcheck.mjs': "Adam's, run in Adam's own sandbox",
  'tools/swim/drawncheck.mjs': "needs a page of its own and a preset given to it",
  'tools/swim/watercheck.mjs': "needs a page of its own and a preset given to it",
  'tools/editor/pathscheck.mjs': "writes its table into docs/, so it is run by hand",
};

const rel = (f) => relative(ROOT, f);
const scripts = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' ? [] : e.isDirectory() ? scripts(join(dir, e.name)) : /check.*\.mjs$/.test(e.name) ? [rel(join(dir, e.name))] : []));
const scriptOf = (c) => c.cmd.find((a) => a.startsWith('tools/'));

/** the Rust crates with tests: all of them, or those changed since the last commit */
function crates(changed) {
  const said = changed ? execFileSync('git', ['status', '--porcelain', '--untracked-files=all', '--', 'wasm'], { cwd: ROOT, encoding: 'utf8' }) : '';
  const tests = (dir) => existsSync(dir) && readdirSync(dir, { withFileTypes: true, recursive: true }).some((e) => e.isFile() && e.name.endsWith('.rs') && readFileSync(join(e.parentPath, e.name), 'utf8').includes('#[test]'));
  return readdirSync(join(ROOT, 'wasm')).filter((c) => (!changed || said.includes(`wasm/${c}/`)) && (tests(join(ROOT, 'wasm', c, 'src')) || tests(join(ROOT, 'wasm', c, 'tests'))));
}
const rust = (c) => ({ name: c.replace(/^accra-/, ''), group: 'rust', limit: 900, cwd: join(ROOT, 'wasm', c), cmd: ['nice', '-n', '10', 'cargo', 'test', '--release', '-q', '-j', '6'] });

const table = TABLE.map(([name, group, line, limit, quick]) => ({ name, group, limit, quick, cmd: line.split(' ') }));
let run;
if (names.length) run = [...table, ...crates(false).map(rust)].filter((c) => names.some((n) => c.group === n || c.name.includes(n)));
else if (flags.clean) run = table.filter((c) => CLEAN.has(c.name));
else if (flags.all) run = [...table, ...crates(false).map(rust)];
else run = [...table.filter((c) => c.quick), ...crates(true).map(rust)];

const known = new Set([...table.map(scriptOf), ...Object.keys(LEFT_OUT), 'tools/check.mjs']), strays = scripts(join(ROOT, 'tools')).filter((f) => !known.has(f));
if (flags.list) {
  for (const c of [...table, ...crates(false).map(rust)]) console.log(`${c.quick ? '*' : ' '} ${c.group.padEnd(7)} ${c.name.padEnd(16)} ${c.cmd.join(' ')}`);
  console.log(`\n* in the quick set (with the tests of the Rust that changed)\n\nNot in the table:`);
  for (const [f, why] of Object.entries(LEFT_OUT)) console.log(`  ${f}: ${why}`);
  for (const f of strays) console.log(`  ${f}: nobody has said yet`);
  process.exit(0);
}
if (!run.length) { console.log(`no check is called ${names.join(' or ')}: npm run check -- --list`); process.exit(1); }

const freePort = () => new Promise((ok) => { const s = createServer(); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
let server = null, base = flags.base;
const going = new Set();
/** a process and everything it started (the browsers are its children) */
const kill = (p) => { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* gone */ } };
const end = () => { for (const p of going) kill(p); if (server) kill(server); };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { end(); process.exit(130); });

async function serve() {
  if (base) return;
  const port = await freePort();
  server = spawn(join(ROOT, 'node_modules/.bin/vite'), ['--config', 'tools/vite.check.config.ts', '--port', String(port), '--host', '127.0.0.1', '--strictPort'], { cwd: ROOT, stdio: 'ignore', detached: true });
  base = `http://localhost:${port}/`;
  for (let i = 0; i < 150; i++) {
    try { if ((await fetch(base)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('the server did not start');
}

const FAILED = /^\s*(FAIL|not ok|✗)|\b[1-9]\d* (FAILED|failed)\b/m;
/** what to show of a check that failed: its own lines about it, else its last words */
const said = (text) => { const l = text.trimEnd().split('\n'), f = l.filter((x) => FAILED.test(x) || /^\s*(Error|error\b|thread '.*panicked)/.test(x)); return (f.length ? f : l.slice(-6)).slice(0, 8).map((x) => `         ${x.trim().slice(0, 220)}`).join('\n'); };
const results = [];
function one(c) {
  const out = join(OUT, c.name), log = join(OUT, `${c.name}.txt`), t0 = performance.now(), host = base?.replace(/\/$/, '');
  mkdirSync(out, { recursive: true });
  const cmd = c.cmd.map((a) => a.replace('{base}', `${host}/`).replace('{host}', host).replace('{out}', out));
  return new Promise((done) => {
    const p = spawn(cmd[0], cmd.slice(1), { cwd: c.cwd ?? ROOT, detached: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CARGO_INCREMENTAL: '0' } });
    let text = '', late = false;
    going.add(p);
    p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
    const timer = setTimeout(() => { late = true; kill(p); }, c.limit * 1000);
    p.on('error', (e) => { text += String(e); });
    p.on('close', (code) => {
      clearTimeout(timer); going.delete(p);
      kill(p);   // (a browser it left)
      const ok = !late && code === 0 && !FAILED.test(text), s = Math.round((performance.now() - t0) / 1000);
      writeFileSync(log, text);
      results.push({ ...c, ok, s });
      console.log(`${ok ? 'pass' : 'FAIL'}  ${c.group.padEnd(7)} ${c.name.padEnd(16)} ${String(s).padStart(4)} s${late ? `  stopped: over ${c.limit} s` : ''}`);
      if (!ok) console.log(`${said(text)}\n         all it said: ${log}`);
      done();
    });
  });
}
/** a list worked through by `n` at a time */
const lane = (list, n) => Promise.all(Array.from({ length: n }, async () => { for (let c; (c = list.shift());) await one(c); }));

const t0 = performance.now(), of = (f) => run.filter(f), paged = of((c) => !NO_PAGE.has(c.group));
console.log(`${run.length} checks${names.length || flags.all || flags.clean ? '' : ' (the quick set: --all for every one)'}`);
try {
  if (paged.length) await serve();
  // the ones with no page first, so nothing else loads the machine while a page is timed or waited for
  await Promise.all([lane(of((c) => c.group === 'types' || c.group === 'plain'), PLAIN), lane(of((c) => c.group === 'rust'), 1)]);
  await lane(paged, PAGES);
} catch (e) { console.log(`FAIL  ${e.message}`); results.push({ ok: false, name: e.message }); } finally { end(); }
const bad = results.filter((r) => !r.ok);
if (strays.length) console.log(`\nnot in the table nor left out with a reason (tools/check.mjs): ${strays.map((f) => basename(dirname(f)) + '/' + basename(f)).join(', ')}`);
console.log(`\n${bad.length ? `FAILED: ${bad.map((r) => r.name).join(', ')}` : 'all passed'} · ${results.length - bad.length} of ${results.length} · ${Math.round((performance.now() - t0) / 1000)} s`);
process.exit(bad.length ? 1 : 0);
