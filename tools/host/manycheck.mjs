// Many people building in one project at once on clay-host: forty of them, each on blocks of their own and now and then on somebody
// else's, for some seconds. All end with the same world, nothing taken is lost, and how long an edit takes to reach everybody is said.
//   node tools/host/manycheck.mjs [--build] [--people=40] [--secs=15] [--each=4]      (edits a second, each)
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('='))), PEOPLE = +(args.people ?? 40), SECS = +(args.secs ?? 15), EACH = +(args.each ?? 4);
const ROOT = resolve(import.meta.dirname, '../..'), tmp = mkdtempSync(join(tmpdir(), 'clay-many-')), dir = join(tmp, 'projects/town'), KEY = 'k'.repeat(32);
if ('build' in args) execFileSync('cargo', ['build', '-q', '--profile', 'native', '-p', 'clay-host'], { cwd: join(ROOT, 'wasm'), stdio: 'inherit' });
let bad = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) bad++; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 15000) => { for (const t = Date.now(); Date.now() - t < ms;) { if (f()) return true; await wait(20); } return false; };
mkdirSync(join(dir, 'assets'), { recursive: true }); cpSync(join(ROOT, 'templates/blank'), dir, { recursive: true });
const { block, grid } = JSON.parse(readFileSync(join(dir, 'clay.project.json'), 'utf8'));
const host = spawn(join(ROOT, 'wasm/target/native/clay-host'), ['--shell', `--root=${ROOT}`, `--projects=${join(tmp, 'projects')}`, `--home=${join(tmp, 'home')}`, '--port=0', `--key=${KEY}`], { stdio: ['pipe', 'pipe', 'inherit'] });
const sent = new Map(), took = [], due = [];
class One {
  constructor(key) { this.key = key; this.things = new Map(); }
  async do(op, more) { const r = await fetch(`${base}/__live/town/do`, { method: 'POST', headers: { 'x-clay-key': this.key }, body: JSON.stringify({ op, ...more }) }), t = await r.text(); return { code: r.status, ...(t.startsWith('{') ? JSON.parse(t) : { text: t }) }; }
  async listen() {
    this.off = new AbortController();
    const r = await fetch(`${base}/__live/town/news?`, { headers: { 'x-clay-key': this.key }, signal: this.off.signal });
    void (async () => { let b = ''; const d = new TextDecoder(); try { for await (const c of r.body) { b += d.decode(c, { stream: true }); let from = 0; for (let i; (i = b.indexOf('\n\n', from)) >= 0; from = i + 2) { const e = /event: (\w+)\ndata: (.*)/.exec(b.slice(from, i)); if (e) this.hear(e[1], JSON.parse(e[2])); } b = b.slice(from); } } catch { /* stopped */ } })();
    return until(() => this.whole);
  }
  hear(e, d) {
    if (e === 'whole') { this.whole = true; this.things = new Map((d.world.assets ?? []).map((a) => [a.id, a])); this.n = d.n; return; }
    if (e === 'at') return;
    if (d.n !== this.n + 1) this.gap = true;
    this.n = d.n;
    for (const c of d.edit?.changes ?? []) if (c.path[0] === 'assets') { if (c.now) this.things.set(c.path[1].id, c.now); else this.things.delete(c.path[1].id); const t = sent.get(c.now?.mark); if (t) took.push(performance.now() - t); }
  }
  get has() { return JSON.stringify([...this.things.values()].sort((a, b) => (a.id < b.id ? -1 : 1))); }
}
let base;
const cpu = () => { const m = /(?:(\d+):)?(\d+):([\d.]+)/.exec(execFileSync('ps', ['-o', 'time=', '-p', String(host.pid)]).toString()); return +(m[1] ?? 0) * 3600 + +m[2] * 60 + +m[3]; };
try {
  base = await new Promise((ok, no) => { host.on('exit', () => no(new Error('clay-host ended'))); host.stdout.on('data', (d) => { const m = /http:\/\/localhost:\d+/.exec(d); if (m) ok(m[0]); }); });
  const boss = new One(KEY); await boss.listen();
  const all = [];
  for (let i = 0; i < PEOPLE; i++) { const r = await boss.do('invite', { name: `P${i}`, role: 'builder' }); all.push(new One(new URL(r.address).searchParams.get('key'))); }
  check((await Promise.all(all.map((p) => p.listen()))).every(Boolean), `${PEOPLE} people come in`);
  // (each has a block of their own; one edit in twenty is meant for the next one's)
  const cols = grid[0], spot = (i) => [((i % cols) - (cols - 1) / 2) * block, ((Math.floor(i / cols) % grid[1]) - (grid[1] - 1) / 2) * block];
  check(PEOPLE <= grid[0] * grid[1], `a block for each (${grid.join(' by ')})`);
  const c0 = cpu(), t0 = performance.now(); let ok = 0, held = 0, other = 0, mark = 0, worst = 0;
  await Promise.all(all.map(async (p, i) => {
    for (let k = 0; performance.now() - t0 < SECS * 1000; k++) {
      const away = k % 20 === 19, [x, y] = spot(away ? (i + 1) % PEOPLE : i), id = away ? `x${i}-${k}` : `t${i}-${k % 10}`, m = ++mark, now = performance.now();
      sent.set(m, now);
      const r = await p.do('edit', { step: k + 1, label: 'Build', changes: [{ path: ['assets', { by: 'id', id }], now: { id, x: x + (k % 7), y, mark: m } }] }), t = performance.now() - now;
      worst = Math.max(worst, t); due.push(t);
      if (r.code === 200 && !r.no && !r.waits) ok++; else if (r.code < 500) held++; else other++;
      await wait(Math.max(0, 1000 / EACH - t));
    }
  }));
  const secs = (performance.now() - t0) / 1000, used = cpu() - c0;
  check(other === 0 && ok > PEOPLE * SECS * EACH * 0.7, `${ok} edits taken in ${secs.toFixed(0)} s, ${held} left waiting on whoever has the block, none failed`);
  check(await until(() => all.every((p) => p.n === boss.n)), 'everybody has heard all of it');
  check(all.every((p) => p.has === boss.has && !p.gap) && boss.things.size >= PEOPLE * 10, `and has the same world (${boss.things.size} things)`);
  await wait(900);
  const file = JSON.parse(readFileSync(join(dir, 'world.json'), 'utf8')).assets; check(JSON.stringify([...file].sort((a, b) => (a.id < b.id ? -1 : 1))) === boss.has, 'as has the file');
  took.sort((a, b) => a - b); due.sort((a, b) => a - b); const p = (l, q) => l[Math.floor((l.length - 1) * q)].toFixed(0);
  check(+p(took, 0.95) < 250, `an edit reaches the others in ${p(took, 0.5)} ms, 95 in 100 within ${p(took, 0.95)} (${took.length} deliveries, all on this one machine)`);
  console.log(`     answered in ${p(due, 0.5)} ms, 95 in 100 within ${p(due, 0.95)}, the longest ${worst.toFixed(0)}; the host used ${(used / secs * 100).toFixed(0)}% of one core, ${Math.round(+execFileSync('ps', ['-o', 'rss=', '-p', String(host.pid)]) / 1024)} MB`);
  for (const p of [boss, ...all]) p.off.abort();
} catch (e) { check(false, e.stack); } finally { host.removeAllListeners('exit'); const gone = new Promise((r) => host.on('exit', r)); host.stdin.end(); await gone; rmSync(tmp, { recursive: true, force: true }); }
console.log(bad ? `${bad} FAILED` : 'all right'); process.exit(bad ? 1 : 0);
