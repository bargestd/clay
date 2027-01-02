// The projects that are not the city (docs/research/studio, D6), for project.html. Dev only. Each is a folder in projects/: its
// clay.project.json, its world.json and assets/.
//   GET  /__projects                        the list: id, name, when it was last saved
//   POST /__projects {name, targets?}       a new one from templates/blank, under a folder name made from its name
//   POST /__projects/<id>/targets           what it is built for (src/data/targets.ts)
//   POST /__projects/<id>/packs             the engine's packs it has on (src/data/packs.ts)
//   POST /__projects/<id>/export {target, start?}   its game made, in its builds folder: clay-host does it (wasm/clay-host/src/export.rs)
//   GET, POST, DELETE /__projects/<id>/icon.png, loading.jpg   what its game shows; 204 where there is none
//   GET  /__projects/<id>/<file>            one of its files: clay.project.json, world.json, assets/<model>
//   POST /__projects/<id>/world.json        saved whole, and only onto the version the page read (x-onto: tools/guard.mjs)
//   GET, POST, DELETE /__projects/<id>/scripts[/<name>.js]   its scripts (src/script), each kept onto the version it was read at. A name is a path:
//                                           enemies/move.js. The list has the folders too, each with a stroke at its end
//   POST /__projects/<id>/scripts {folder} | {move, to} | {drop}   a folder made; a script or a folder moved; an empty folder deleted
//   POST /__projects/<id>/scripts/<name>.js/open, /folder   opened in another program of this machine (the body: which; none: its own choice
//                                           for text), or shown in its folder. Which there are: clay-host says (/__apps); here there are none
//   .../__city/scripts[...]                 the same for the whole game's own scripts, in public/edits/scripts
//   POST, DELETE /__projects/<id>/assets/<name>   a model kept, or its copy deleted once the saved world no longer has it
// Nothing outside a project's own folder can be named: an id and a model's name have no dot-dot and no slash in them.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cp, lstat, mkdir, readFile, readdir, rename, rm, rmdir, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { writeOnto } from './guard.mjs';

const ID = /^[a-z0-9][a-z0-9-]{0,59}$/, MODEL = /^[a-z0-9-]+\.(glb|gltf)$/;
const slug = (s: string): string => s.normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50).replace(/-+$/, '');
/** a project's own pictures and how each begins, as wasm/clay-host/src/export.rs has them */
const PICTURES: Record<string, [string, number[]]> = { 'icon.png': ['image/png', [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]], 'loading.jpg': ['image/jpeg', [0xff, 0xd8, 0xff]] };
const TYPE: Record<string, string> = { json: 'application/json', glb: 'model/gltf-binary', gltf: 'model/gltf+json' };
const reads = (req: IncomingMessage): boolean => req.method === 'GET' || req.method === 'HEAD';
class Said extends Error { code: number; constructor(code: number, m: string) { super(m); this.code = code; } }
const body = (req: IncomingMessage, most: number): Promise<Buffer> => new Promise((ok, no) => {
  const l: Buffer[] = [];
  let n = 0;
  req.on('data', (c: Buffer) => { n += c.length; if (n > most) { no(new Said(413, `more than ${most / 1e6} MB`)); req.destroy(); } else l.push(c); });
  req.on('end', () => ok(Buffer.concat(l))); req.on('error', no);
});

const DEEP = 8, SCRIPT = /^(?:[a-z0-9][a-z0-9-]{0,59}\/){0,7}[a-z0-9][a-z0-9-]{0,59}\.js$/, PATH = /^(?:[a-z0-9][a-z0-9-]{0,59}\/){0,7}[a-z0-9][a-z0-9-]{0,59}$/, PLUGIN = /^[a-z0-9][a-z0-9-]{0,39}\.[a-z0-9][a-z0-9-]{0,39}$/;
const TARGETS = ['web', 'mac', 'windows', 'xbox', 'ps5'], plain = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);
const targets = (t: unknown): object => { if (plain(t) && Object.entries(t).every(([k, v]) => TARGETS.includes(k) && plain(v))) return t; throw new Said(400, `targets are ${TARGETS.join(', ')}`); };
const PACKS = ['sky', 'water', 'plants', 'cars', 'people'], packs = (t: unknown): object => { if (plain(t) && Object.entries(t).every(([k, v]) => PACKS.includes(k) && plain(v))) return t; throw new Said(400, `packs are ${PACKS.join(', ')}`); };
export function projects(root: string): Plugin {
  const DIR = `${root}/projects`;
  const list = async (): Promise<{ id: string; name: string; at: number }[]> => {
    const out = [];
    for (const d of await readdir(DIR, { withFileTypes: true }).catch(() => [])) {
      if (!d.isDirectory() || !ID.test(d.name)) continue;
      try { out.push({ id: d.name, name: (JSON.parse(await readFile(`${DIR}/${d.name}/clay.project.json`, 'utf8')) as { name: string }).name, at: (await stat(`${DIR}/${d.name}/world.json`)).mtimeMs }); } catch { /* not a project */ }
    }
    return out.sort((a, b) => b.at - a.at);
  };
  const make = async (name: string, aims?: object): Promise<{ id: string; name: string }> => {
    const base = slug(name) || 'project';
    await mkdir(DIR, { recursive: true });
    for (let n = 1; n < 100; n++) {
      const id = n > 1 ? `${base}-${n}` : base, at = `${DIR}/${id}`;
      // (the folder is taken by making it: one that is there is never written into)
      try { await mkdir(at); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'EEXIST') continue; throw e; }
      try {
        await cp(`${root}/templates/blank`, at, { recursive: true });
        await mkdir(`${at}/assets`, { recursive: true });
        const file = { ...JSON.parse(await readFile(`${at}/clay.project.json`, 'utf8')) as object, name, ...(aims && { targets: aims }) };
        await writeFile(`${at}/clay.project.json`, `${JSON.stringify(file, null, 2)}\n`);
      } catch (e) { await rm(at, { recursive: true, force: true }); throw e; }
      return { id, name };
    }
    throw new Said(409, 'there are a hundred of that name');
  };
  /** every script, and every folder with a stroke at its end (as wasm/clay-host/src/folders.rs) */
  const within = async (dir: string, above = '', deep = 1): Promise<string[]> => (await Promise.all((await readdir(dir, { withFileTypes: true }).catch(() => [])).map(async (e) => {
    const at = above + e.name;
    return e.isDirectory() ? (PATH.test(e.name) && deep < DEEP ? [`${at}/`, ...await within(`${dir}/${e.name}`, `${at}/`, deep + 1)] : []) : SCRIPT.test(e.name) ? [at] : [];
  }))).flat();
  const there = (f: string): Promise<boolean> => lstat(f).then(() => true, () => false);
  const linked = async (dir: string, name: string): Promise<boolean> => { let at = dir; for (const p of name.split('/').slice(0, -1)) { at += `/${p}`; if (await lstat(at).then((s) => s.isSymbolicLink(), () => false)) return true; } return false; };
  const folders = async (dir: string, j: Record<string, unknown>): Promise<void> => {
    const get = (k: string): string | null => (typeof j[k] === 'string' ? j[k] as string : null), NAME = "a folder's name is small letters, figures and dashes", LINK = 'that folder is a link to somewhere else', parts = (s: string): number => s.split('/').length;
    const made = get('folder'), dropped = get('drop'), from = get('move'), to = get('to');
    if (made !== null) {
      if (!PATH.test(made) || parts(made) >= DEEP) throw new Said(400, NAME);
      if (await linked(dir, `${made}/x`)) throw new Said(403, LINK);
      if (await there(`${dir}/${made}`)) throw new Said(409, 'there is one of that name');
      await mkdir(`${dir}/${made}`, { recursive: true }); return;
    }
    if (dropped !== null) {
      if (!PATH.test(dropped)) throw new Said(400, NAME);
      if (await linked(dir, `${dropped}/x`)) throw new Said(403, LINK);
      const l = await readdir(`${dir}/${dropped}`).catch(() => { throw new Said(404, 'no such folder'); });
      if (l.some((n) => n !== '.DS_Store')) throw new Said(409, 'there are files in it');
      await unlink(`${dir}/${dropped}/.DS_Store`).catch(() => {}); await rmdir(`${dir}/${dropped}`); return;
    }
    if (from === null || to === null) throw new Said(400, 'a folder to make, something to move, or a folder to delete');
    const a = SCRIPT.test(from);
    if (a !== SCRIPT.test(to) || (!a && !(PATH.test(from) && PATH.test(to) && parts(to) < DEEP))) throw new Said(400, NAME);
    if (!a && to.startsWith(`${from}/`)) throw new Said(400, 'a folder cannot go into itself');
    if (await linked(dir, `${from}/x`) || await linked(dir, to)) throw new Said(403, LINK);
    if (!a && Math.max(0, ...(await within(`${dir}/${from}`)).map((n) => parts(n.replace(/\/$/, '')))) + parts(to) > DEEP) throw new Said(400, 'that is too many folders in each other');
    if (!(await there(`${dir}/${from}`))) throw new Said(404, 'no such file');
    if (await there(`${dir}/${to}`)) throw new Said(409, 'there is one of that name');
    await mkdir(dirname(`${dir}/${to}`), { recursive: true }); await rename(`${dir}/${from}`, `${dir}/${to}`);
  };
  /** scripts and plugins, in the folder `at`: text, each written onto the version it was read at */
  const code = async (req: IncomingMessage, res: ServerResponse, at: string, rest: string[]): Promise<void> => {
    const what = rest[0], json = (o: unknown): void => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    const scripts = what === 'scripts', dir = `${at}/${what}`, name = rest.slice(1).join('/'), f = `${dir}/${name}`, onto = String(req.headers['x-onto'] ?? '?');
    if (rest.length === 1 && req.method === 'GET') {
      const l = scripts ? (await within(dir)).sort() : (await readdir(dir).catch(() => [])).filter((n) => PLUGIN.test(n)).sort();
      json(scripts ? l : (await Promise.all(l.map((n) => stat(`${dir}/${n}/plugin.json`).then(() => [n], () => [])))).flat());
      return;
    }
    if (scripts && rest.length === 1 && req.method === 'POST') { let j: unknown; try { j = JSON.parse((await body(req, 1e4)).toString('utf8')); } catch (e) { throw new Said(400, String(e)); } await folders(dir, plain(j) ? j : {}); res.end('ok'); return; }
    // (a script's name is its path: what is asked of it can only come after it)
    const how = rest[rest.length - 1], of = rest.slice(1, -1).join('/');
    if (scripts && of && req.method === 'POST' && (how === 'open' || how === 'folder')) {
      const file = `${dir}/${of}`, which = (await body(req, 1e3)).toString('utf8'), [cmd, ...a] = process.env.CLAY_OPENER ? [process.env.CLAY_OPENER] : ['/usr/bin/open'];
      if (!SCRIPT.test(of) || !(await stat(file).catch(() => null))) throw new Said(404, 'no such file');
      if (which) throw new Said(400, `there is no ${which} on this computer`);
      execFile(cmd, [...a, how === 'folder' ? '-R' : '-t', file], () => {});
      res.end('ok'); return;
    }
    if (!scripts && rest.length > 3) throw new Said(404, 'no such file');
    if (scripts ? !SCRIPT.test(name) : !(name === 'allowed.json' || rest.length === 3 && PLUGIN.test(rest[1]) && (rest[2] === 'plugin.json' || rest[2] === 'main.js')))
      throw new Said(400, scripts ? "a script's name, and its folders', is small letters, figures and dashes, and it ends in .js" : "a plugin is who.what/plugin.json and who.what/main.js, in small letters, figures and dashes");
    if (!reads(req) && await linked(dir, name)) throw new Said(403, 'that folder is a link to somewhere else');
    if (req.method === 'POST') {
      const text = (await body(req, 1 << 20)).toString('utf8');
      await mkdir(dirname(f), { recursive: true });
      if (!(await writeOnto(f, onto, text))) throw new Said(409, 'changed by somebody else since');
      res.end('ok');
      return;
    }
    const text = await readFile(f).catch(() => { throw new Said(404, 'no such file'); });
    if (req.method === 'DELETE') {
      if (createHash('sha256').update(text).digest('hex') !== onto) throw new Said(409, 'changed by somebody else since');
      await unlink(f);
      // (a plugin's folder with nothing left in it goes too)
      if (rest.length === 3) await rmdir(dirname(f)).catch(() => {});
      res.end('ok'); return;
    }
    if (req.method !== 'GET') throw new Said(405, '');
    res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'text/javascript; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(text);
    return;
  };
  const city = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const rest = new URL(req.url ?? '/', 'http://x').pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (!reads(req) && req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(String(req.headers['sec-fetch-site']))) throw new Said(403, 'from another site');
    if (rest[0] !== 'scripts') throw new Said(404, 'no such file');
    await code(req, res, `${root}/public/edits`, rest);
  };
  const answer = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const json = (o: unknown): void => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(o)); };
    const [id, ...rest] = new URL(req.url ?? '/', 'http://x').pathname.split('/').filter(Boolean).map(decodeURIComponent), file = rest.join('/');
    // (a page of another site may not write here)
    if (!reads(req) && req.headers['sec-fetch-site'] && !['same-origin', 'none'].includes(String(req.headers['sec-fetch-site']))) throw new Said(403, 'from another site');
    if (!id) {
      if (req.method === 'GET') { json(await list()); return; }
      if (req.method !== 'POST') throw new Said(405, '');
      const { name, targets: aims } = JSON.parse((await body(req, 1e4)).toString('utf8')) as { name?: unknown; targets?: unknown };
      if (typeof name !== 'string' || !name.trim() || name.length > 60) throw new Said(400, 'a name of 1 to 60 letters');
      json(await make(name.trim(), aims === undefined ? undefined : targets(aims)));
      return;
    }
    if (ID.test(id) && (rest[0] === 'scripts' || rest[0] === 'plugins')) {
      await stat(`${DIR}/${id}/clay.project.json`).catch(() => { throw new Said(404, 'no such project'); });
      await code(req, res, `${DIR}/${id}`, rest);
      return;
    }
    if (ID.test(id) && req.method === 'POST' && ['targets', 'packs', 'export'].includes(file)) {
      const at = `${DIR}/${id}`, about = await readFile(`${at}/clay.project.json`, 'utf8').catch(() => { throw new Said(404, 'no such project'); }), j = JSON.parse((await body(req, 1e4)).toString('utf8')) as { target?: unknown; start?: unknown };
      if (file === 'targets') { await writeFile(`${at}/clay.project.json`, `${JSON.stringify({ ...JSON.parse(about) as object, targets: targets(j) }, null, 2)}\n`); res.end('ok'); return; }
      if (file === 'packs') { await writeFile(`${at}/clay.project.json`, `${JSON.stringify({ ...JSON.parse(about) as object, packs: packs(j) }, null, 2)}\n`); res.end('ok'); return; }
      if (!TARGETS.includes(j?.target as string)) throw new Said(400, `targets are ${TARGETS.join(', ')}`);
      if (!['web', 'mac', 'windows'].includes(j.target as string)) throw new Said(501, 'Clay builds for the web, the Mac and Windows, as yet');
      const said = await new Promise<string>((ok, no) => execFile(`${root}/wasm/target/native/clay-host`, [`--root=${root}`, `--export=${at}`, `--target=${j.target as string}`, `--player=${root}/dist-player`, ...(j.start === undefined ? [] : [`--start=${JSON.stringify(j.start)}`])],
        (e, out, err) => (!e ? ok(out) : no((e as NodeJS.ErrnoException).code === 'ENOENT' ? new Said(501, 'clay-host is not built yet: npm run build:host') : new Said(500, err.replace(/^clay-host: /, '').trim())))));
      json(JSON.parse(said));
      return;
    }
    if (ID.test(id) && Object.hasOwn(PICTURES, file)) {
      const f = `${DIR}/${id}/${file}`, [type, begins] = PICTURES[file];
      await stat(`${DIR}/${id}/clay.project.json`).catch(() => { throw new Said(404, 'no such project'); });
      if (req.method === 'GET' || req.method === 'HEAD') {
        const b = await readFile(f).catch(() => null);
        res.setHeader('Cache-Control', 'no-store');
        if (b) { res.setHeader('Content-Type', type); res.end(req.method === 'HEAD' ? undefined : b); } else { res.statusCode = 204; res.end(); }
      } else if (req.method === 'POST') {
        const b = await body(req, 4e6);
        if (!begins.every((v, i) => b[i] === v)) throw new Said(400, `${file} is not such a picture`);
        await writeFile(`${f}.tmp`, b); await rename(`${f}.tmp`, f); res.end('ok');
      } else if (req.method === 'DELETE') { await unlink(f).catch(() => { throw new Said(404, 'no such file'); }); res.end('ok'); } else throw new Said(405, '');
      return;
    }
    const model = rest.length === 2 && rest[0] === 'assets' ? rest[1] : '', at = `${DIR}/${id}`;
    if (!ID.test(id) || !(file === 'clay.project.json' || file === 'world.json' || MODEL.test(model))) throw new Said(404, 'no such file');
    if (req.method === 'GET' || req.method === 'HEAD') {
      const s = await stat(`${at}/${file}`).catch(() => { throw new Said(404, 'no such file'); });
      res.setHeader('Content-Type', TYPE[file.split('.').pop()!]); res.setHeader('Content-Length', s.size); res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'HEAD') res.end(); else createReadStream(`${at}/${file}`).pipe(res);
      return;
    }
    await stat(`${at}/clay.project.json`).catch(() => { throw new Said(404, 'no such project'); });
    if (req.method === 'POST' && file === 'world.json') {
      const text = (await body(req, 16e6)).toString('utf8'), j = JSON.parse(text) as Record<string, unknown>;
      if (j.v !== 1 || ![j.settings, j.blocks, j.landmarks].every((o) => typeof o === 'object' && o !== null && !Array.isArray(o))) throw new Said(400, 'not a world');
      if (!(await writeOnto(`${at}/world.json`, req.headers['x-onto'] ?? '?', text))) throw new Said(409, 'saved by somebody else since');
      res.end('ok');
    } else if (req.method === 'POST' && model) {
      const bytes = await body(req, 64e6);
      await mkdir(`${at}/assets`, { recursive: true });
      await writeFile(`${at}/${file}.tmp`, bytes);
      await rename(`${at}/${file}.tmp`, `${at}/${file}`);
      json({ file: model, bytes: bytes.length });
    } else if (req.method === 'DELETE' && model) {
      const w = JSON.parse(await readFile(`${at}/world.json`, 'utf8')) as { assetFiles?: { file: string }[] };
      if (w.assetFiles?.some((x) => x.file === model)) throw new Said(409, 'the saved world has it');
      await unlink(`${at}/${file}`);
      res.end();
    } else throw new Said(405, '');
  };
  return {
    name: 'clay-projects', apply: 'serve',
    configureServer(server) {
      for (const [at, f] of [['/__projects', answer], ['/__city', city]] as const) server.middlewares.use(at, (req, res) => {
        f(req, res).catch((e: unknown) => { res.statusCode = e instanceof Said ? e.code : e instanceof SyntaxError || e instanceof URIError ? 400 : 500; res.end(e instanceof Error ? e.message : String(e)); });
      });
    },
  };
}
