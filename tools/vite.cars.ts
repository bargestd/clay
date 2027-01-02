// Dev-server endpoint for playground/interiors.html: POST /__insides { file, name, set } writes a vehicle's own numbers, moved by hand, into src/npc/bodies.json or
// src/npc/cabins.json: one vehicle's named fields and nothing else, so two pages never undo each other. And POST /__carmarks { was, set }: the vehicles' marks made in the
// editor's window on that page (parts, panels, cuts, wheels: settings.cars' keys in public/edits/world.json), those keys alone and only over what the page had read; then
// each car changed is cut again by them (tools/npc/designated.py) and packed for the game's near level (tools/npc/insidepack.mjs), about 4 s a car. Dev only.
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import type { Plugin } from 'vite';
import { writeOnto } from './guard.mjs';

const FIELDS: Record<string, string[]> = { bodies: ['badgeAt'], cabins: ['badge', 'inner', 'inner2'] };
const plain = (v: unknown): boolean => v === null || (Array.isArray(v) && v.length < 200 && v.every((x) => (typeof x === 'number' ? Number.isFinite(x) : Array.isArray(x) && x.length === 2 && x.every((y) => Number.isFinite(y)))));

const run = (cmd: string, args: string[], cwd: string): Promise<string> => new Promise((ok, no) => {
  execFile(cmd, args, { cwd, timeout: 120000, maxBuffer: 1 << 24 }, (e, out, err) => (e ? no(new Error((err || out || String(e)).trim().slice(-600))) : ok(out)));
});
/** the cars cut again, one lot at a time: both files each lot writes hold every car */
let cutting: Promise<unknown> = Promise.resolve();
function cut(root: string, ids: string[]): Promise<void> {
  const go = async (): Promise<void> => {
    const said = await run('uv', ['run', 'python', '../tools/npc/designated.py', `--cars=${ids.join()}`], `${root}/pipeline`), bad = said.split('\n').find((l) => l.includes('FAILED'));
    if (bad) throw new Error(bad.slice(0, 600));
    // (only a vehicle with a designed inside has a file of its own)
    const inside = JSON.parse(await readFile(`${root}/src/npc/cabins.json`, 'utf8')) as Record<string, unknown>, own = ids.filter((x) => Object.hasOwn(inside, x));
    if (own.length) await run('node', ['tools/npc/insidepack.mjs', ...own], root);
  };
  const mine = cutting.then(go, go);
  cutting = mine.catch(() => {});
  return mine;
}
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function carNumbers(root: string): Plugin {
  return {
    name: 'accra-car-numbers', apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__carmarks', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const parts: Buffer[] = []; let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 2e7) req.destroy(); });
        req.on('end', async () => {
          const say = (code: number, o: object): void => { res.statusCode = code; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
          let saved = false;
          try {
            const { was, set } = JSON.parse(Buffer.concat(parts).toString('utf8')) as { was: Record<string, unknown>; set: Record<string, unknown> }, keys = Object.keys(set ?? {});
            if (!keys.length || !keys.every((k) => /^[\w.-]+:[a-z]$/.test(k))) throw new Error('not a vehicle\u2019s marks');
            const at = `${root}/public/edits/world.json`;
            for (let k = 0; ; k++) {
              const file = await readFile(at), j = JSON.parse(file.toString('utf8')) as { settings: Record<string, Record<string, unknown>>; savedAt?: number }, cars = (j.settings.cars ??= {});
              const clash = keys.filter((x) => !same(cars[x], was?.[x]) && !same(cars[x], set[x]));
              if (clash.length) { say(409, { error: `somebody else has changed ${clash.join(', ')} since this page read them: load the page again`, clash }); return; }
              for (const x of keys) if (set[x] === null) delete cars[x]; else cars[x] = set[x];
              j.savedAt = Date.now();
              if (await writeOnto(at, createHash('sha256').update(file).digest('hex'), `${JSON.stringify(j, null, 1)}\n`)) break;
              if (k > 4) throw new Error('the file kept changing');
            }
            saved = true;
            const ids = [...new Set(keys.map((k) => k.slice(0, -2)))];
            await cut(root, ids);
            say(200, { cut: ids });
          } catch (e) { say(400, { saved, error: e instanceof Error ? e.message : String(e) }); }
        });
      });
      server.middlewares.use('/__insides', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const parts: Buffer[] = []; let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 1e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const { file, name, set } = JSON.parse(Buffer.concat(parts).toString('utf8')) as { file: string; name: string; set: Record<string, unknown> }, may = FIELDS[file];
            if (!may || !set || !Object.keys(set).length || !Object.entries(set).every(([k, v]) => may.includes(k) && plain(v))) throw new Error('not a vehicle\u2019s numbers');
            const at = `${root}/src/npc/${file}.json`;
            for (let k = 0; ; k++) {
              const was = await readFile(at), j = JSON.parse(was.toString('utf8')) as Record<string, Record<string, unknown>>;
              if (!Object.hasOwn(j, name) || typeof j[name] !== 'object') throw new Error(`${name}: not in ${file}.json`);
              for (const [f, v] of Object.entries(set)) if (v === null) delete j[name][f]; else j[name][f] = v;
              // (a vehicle a line, as the files are kept)
              const text = `{\n${Object.entries(j).map(([c, v]) => `  ${JSON.stringify(c)}: ${JSON.stringify(v)}`).join(',\n')}\n}\n`;
              if (await writeOnto(at, createHash('sha256').update(was).digest('hex'), text)) break;
              if (k > 4) throw new Error('the file kept changing');
            }
            res.statusCode = 200; res.end('ok');
          } catch (e) { res.statusCode = 400; res.end(String(e)); }
        });
      });
    },
  };
}
