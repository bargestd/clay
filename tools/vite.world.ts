// Dev-server endpoint for the world editor (src/editor): POST /__world writes the world edits (sky, ground, water and
// street-life settings, per-block building and plant edits, landmark placements) into public/edits/world.json, so they
// land in the repository. POST /__asset?name=<file> keeps a model imported in the editor's asset library in
// public/edits/assets (a .glb, or a .gltf with its buffers inside), under a name made safe, and answers with it. Dev
// only. The city edits (structures, named areas, road surfaces) keep their own file and endpoint (tools/vite.edits.ts).
// GET /__bake tells, and POST /__bake starts, the bake of the road edits (public/edits/city-edits.json "roads"): the
// pipeline's roads stage and what follows from it, in the background (see bake() below).
// GET /__carpack tells, and POST /__carpack starts, the packing of the traffic's vehicles again (tools/npc/pack_models.py
// --vehicles, about 12 s), which reads the cars' edits saved in public/edits/world.json (the editor's vehicles' viewer);
// ?edits=<hash> is written into vehicles.json (what it was packed with: src/editor/carPack.ts).
// The cars' catalogue from the same viewer (tools/models/catalogue.py): GET /__cars tells how an addition is going and
// which cars were removed; POST /__cars/add?name=&title=&role=&file=... with the model file as the body converts and
// publishes it (a minute or two, watched with GET); POST /__cars/remove?id= and /__cars/restore?id= move a car out of the
// catalogue into models/removed-cars and back (nothing is deleted). The viewer packs the cars after each.
// POST /__blender?landmark=<id> or ?url=<model path> opens one of the editor's custom models in Blender on this machine
// (tools/blender/open.py): a hand-built landmark built by its script with its edits (Ctrl+S in Blender saves new ones
// and exports the game's model); a library model imported.
import { spawn } from 'node:child_process';
import { appendFile, mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

interface BakeState {
  running: boolean; stage: string; steps: string[]; step: number; startedAt: number; finishedAt: number;
  ok: boolean | null; error: string; tail: string[]; again: boolean; estimate: number;
}
const bakeState: BakeState = { running: false, stage: '', steps: [], step: 0, startedAt: 0, finishedAt: 0, ok: null, error: '', tail: [], again: false, estimate: 0 };
/** a step's usual time (s), for the estimate */
const STEP_S: Record<string, number> = { roads: 130, kits: 25, traffic: 130, plots: 560, pack: 110, copy: 5 };

/** a value as JSON with its keys in order (src/editor/bake.ts stable) */
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);
/** a road edit as the roads stage reads it, everything but its id and note (what decides whether it is baked) */
const edKey = (r: Record<string, unknown>) => { const { id: _i, note: _n, ...rest } = r; return stable(rest); };

/**
 * The bake: the roads stage (it reads the edits), the interchange and footbridge kits made again from it, the lane graph
 * (traffic) and the plots and walls (plots, about 9 minutes) when a stretch's width, lanes, line or presence changed,
 * then the packs written into a staging folder and only the road packs (and the wall packs, when the plots ran) copied
 * over the live ones by checksum, each file replaced whole, so pages loading packs meanwhile never see a hole, and their
 * entries in the manifest updated (the rest of the manifest as it was). A reload then shows the edits as the city's own. One at a time: a bake asked for while one runs runs after it.
 */
async function bake(root: string): Promise<void> {
  const pipe = `${root}/pipeline`, stage = `${pipe}/cache/bake`, log = `${stage}/bake.log`;
  await mkdir(stage, { recursive: true });
  const read = async (f: string) => { try { return JSON.parse(await readFile(f, 'utf8')) as Record<string, unknown>; } catch { return {}; } };
  const file = await read(`${root}/public/edits/city-edits.json`), done = await read(`${root}/public/data/v1/ways-baked.json`);
  const edits = (file.roads ?? []) as Record<string, unknown>[];
  const baked = (done.roads ?? []) as Record<string, unknown>[];
  // what changed since the last bake (new, changed and removed edits), and whether any of it moves the carriageways or
  // their sides (the plots and walls give way to them): a node moved, added or taken out does
  const now = new Set(edits.map(edKey)), was = new Set(baked.map(edKey));
  const changed = [...edits.filter((r) => !was.has(edKey(r))), ...baked.filter((r) => !now.has(edKey(r)))];
  const nodesMoved = stable(file.nodes ?? []) !== stable(done.nodes ?? []);
  const geometry = nodesMoved || changed.some((r) => r.width !== undefined || r.lanes !== undefined || r.hidden || r.line || r.sides);
  const steps = ['roads', 'kits', ...(geometry ? ['traffic', 'plots'] : []), 'pack', 'copy'];
  Object.assign(bakeState, { running: true, steps, step: 0, stage: steps[0], startedAt: Date.now(), finishedAt: 0, ok: null, error: '', tail: [], again: false,
    estimate: steps.reduce((a, k) => a + (STEP_S[k] ?? 30), 0) });
  await writeFile(log, `bake ${new Date().toISOString()}: ${changed.length} edits changed, steps ${steps.join(' ')}\n`);
  const run = (cmd: string, args: string[], cwd: string) => new Promise<void>((resolve, reject) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    const take = (b: Buffer) => {
      const t = b.toString('utf8');
      void appendFile(log, t);
      bakeState.tail = [...bakeState.tail, ...t.split('\n').filter(Boolean)].slice(-12);
    };
    p.stdout.on('data', take); p.stderr.on('data', take);
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`${args.slice(-2).join(' ')} exited ${code}`))));
  });
  const py = (...a: string[]) => run('uv', ['run', 'python', ...a], pipe);
  try {
    for (let i = 0; i < steps.length; i++) {
      bakeState.step = i; bakeState.stage = steps[i];
      switch (steps[i]) {
        case 'roads': await py('-m', 'accra_pipeline.run', 'roads'); break;
        case 'kits': await py('../tools/roads/interchanges.py'); await py('../tools/roads/footbridges.py'); break;
        case 'traffic': await py('-m', 'accra_pipeline.traffic'); break;
        case 'plots': await py('-m', 'accra_pipeline.run', 'plots'); break;
        // (the pack writes docs/data-report.md too: kept as it was, the packs this bake copies being only some of them)
        case 'pack': await py('-c', `import accra_pipeline.pack as p; from pathlib import Path; r = p.REPO / 'docs' / 'data-report.md'; t = r.read_text(); p.OUT = Path(${JSON.stringify(stage)}) / 'v1'; p.run(); r.write_text(t)`); break;
        case 'copy': {
          const walls = steps.includes('plots');
          await run('rsync', ['-rc', '--include=packs/', '--include=packs/r_*.bin', ...(walls ? ['--include=packs/w_*.bin'] : []),
            '--exclude=*', `${stage}/v1/`, `${root}/public/data/v1/`], root);
          // the live manifest keeps its entries; only the road (and wall) packs' names and sizes come from the staged one,
          // so packs this bake did not copy keep the sizes of the files that are there
          type Pack = Record<string, unknown> & { i: number; j: number };
          const live = await read(`${root}/public/data/v1/manifest.json`) as { packs?: Pack[] };
          const staged = await read(`${stage}/v1/manifest.json`) as { packs?: Pack[] };
          const by = new Map((staged.packs ?? []).map((p) => [`${p.i},${p.j}`, p]));
          for (const p of live.packs ?? []) {
            const q = by.get(`${p.i},${p.j}`);
            if (!q) continue;
            for (const k of ['roads', 'roadBytes', 'roadRaw', ...(walls ? ['walls', 'wallBytes', 'wallRaw'] : [])]) {
              if (q[k] !== undefined) p[k] = q[k]; else delete p[k];
            }
          }
          await writeFile(`${root}/public/data/v1/manifest.json.tmp`, JSON.stringify(live, null, 1));
          await rename(`${root}/public/data/v1/manifest.json.tmp`, `${root}/public/data/v1/manifest.json`);
          break;
        }
      }
    }
    bakeState.ok = true;
  } catch (e) {
    bakeState.ok = false; bakeState.error = String(e);
  }
  bakeState.running = false; bakeState.finishedAt = Date.now();
  if (bakeState.again) void bake(root);
}

/** the vehicles' packing (one at a time; one asked for while one runs runs after it) */
const carState = { running: false, startedAt: 0, finishedAt: 0, ok: null as boolean | null, error: '', tail: [] as string[], again: false };
let carEdits = '';
function packCars(root: string): void {
  Object.assign(carState, { running: true, startedAt: Date.now(), finishedAt: 0, ok: null, error: '', tail: [], again: false });
  const p = spawn('uv', ['run', 'python', '../tools/npc/pack_models.py', '--vehicles', ...(carEdits ? [`--edits=${carEdits}`] : [])], { cwd: `${root}/pipeline`, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
  const take = (b: Buffer) => { carState.tail = [...carState.tail, ...b.toString('utf8').split('\n').filter(Boolean)].slice(-40); };
  p.stdout.on('data', take); p.stderr.on('data', take);
  const end = (ok: boolean, error = '') => {
    Object.assign(carState, { running: false, finishedAt: Date.now(), ok, error });
    if (carState.again) packCars(root);
  };
  p.on('error', (e) => end(false, String(e)));
  p.on('close', (code) => end(code === 0, code === 0 ? '' : `pack_models.py --vehicles exited ${code}`));
}

/** the catalogue's tool (tools/models/catalogue.py), its lines kept; resolves with its exit code */
function catalogue(root: string, args: string[], take: (line: string) => void): Promise<number> {
  return new Promise((ok) => {
    const p = spawn('uv', ['run', 'python', '../tools/models/catalogue.py', ...args], { cwd: `${root}/pipeline`, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
    const lines = (b: Buffer) => { for (const l of b.toString('utf8').split('\n')) if (l.trim()) take(l); };
    p.stdout.on('data', lines); p.stderr.on('data', lines);
    p.on('error', (e) => { take(String(e)); ok(1); });
    p.on('close', (code) => ok(code ?? 1));
  });
}
/** a car being added (one at a time) */
const addState = { running: false, id: '', startedAt: 0, finishedAt: 0, ok: null as boolean | null, error: '', tail: [] as string[] };
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);

export function worldEdits(root: string): Plugin {
  return {
    name: 'accra-world-edits',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__asset', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
        const m = /^(.+)\.(glb|gltf)$/i.exec(name);
        if (!m) { res.statusCode = 400; res.end('a .glb or .gltf'); return; }
        const file = `${m[1].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'model'}.${m[2].toLowerCase()}`;
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 64e6) req.destroy(); });
        req.on('end', async () => {
          try {
            await mkdir(`${root}/public/edits/assets`, { recursive: true });
            await writeFile(`${root}/public/edits/assets/${file}.tmp`, Buffer.concat(parts));
            await rename(`${root}/public/edits/assets/${file}.tmp`, `${root}/public/edits/assets/${file}`);
            res.setHeader('content-type', 'application/json');
            res.statusCode = 200; res.end(JSON.stringify({ file, bytes: n }));
          } catch (e) {
            res.statusCode = 500; res.end(String(e));
          }
        });
      });
      server.middlewares.use('/__blender', async (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const q = new URL(req.url ?? '', 'http://x').searchParams, lm = q.get('landmark'), url = q.get('url');
        let kind = '', path = '';
        if (lm && /^[a-z0-9-]+$/.test(lm)) { kind = 'landmark'; path = `${root}/blender/landmarks/${lm.replace(/-/g, '_')}.py`; }
        else if (url && /\.(glb|gltf|fbx|obj)$/i.test(url.split(/[?#]/)[0])) {
          // (a model the dev server serves: an imported one under public/, a scanned one of the editor's under src/;
          // nothing else)
          const rel = `.${decodeURIComponent(url.split(/[?#]/)[0])}`;
          for (const dir of [resolve(root, 'public'), resolve(root)]) {
            const file = resolve(dir, rel), inside = dir === resolve(root) ? resolve(root, 'src') + sep : dir + sep;
            if (!file.startsWith(inside)) continue;
            try { await stat(file); kind = 'model'; path = file; break; } catch { /* the next */ }
          }
        }
        if (!kind) { res.statusCode = 400; res.end('a landmark id, or the url of a .glb, .gltf, .fbx or .obj under public/ or src/'); return; }
        const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender';
        try { await stat(path); } catch { res.statusCode = 404; res.end(`no such file: ${path.slice(root.length + 1)}`); return; }
        try { await stat(blender); } catch { res.statusCode = 500; res.end(`Blender not found at ${blender} (set BLENDER)`); return; }
        spawn(blender, ['--factory-startup', '--python', `${root}/tools/blender/open.py`, '--', kind, path], { cwd: root, detached: true, stdio: 'ignore' }).unref();
        res.setHeader('content-type', 'application/json');
        res.statusCode = 200; res.end(JSON.stringify({ kind, file: path.slice(root.length + 1) }));
      });
      server.middlewares.use('/__bake', (req, res) => {
        if (req.method === 'POST') {
          if (bakeState.running) bakeState.again = true;
          else void bake(root);
        } else if (req.method !== 'GET') { res.statusCode = 405; res.end(); return; }
        res.setHeader('content-type', 'application/json');
        res.statusCode = 200; res.end(JSON.stringify(bakeState));
      });
      server.middlewares.use('/__carpack', (req, res) => {
        if (req.method === 'POST') {
          carEdits = (new URL(req.url ?? '', 'http://x').searchParams.get('edits') ?? '').replace(/[^a-z0-9]/gi, '').slice(0, 32);
          if (carState.running) carState.again = true;
          else packCars(root);
        } else if (req.method !== 'GET') { res.statusCode = 405; res.end(); return; }
        res.setHeader('content-type', 'application/json');
        res.statusCode = 200; res.end(JSON.stringify(carState));
      });
      server.middlewares.use('/__cars', (req, res) => {
        const u = new URL(req.url ?? '', 'http://x'), q = u.searchParams, json = (code: number, v: unknown) => {
          res.setHeader('content-type', 'application/json'); res.statusCode = code; res.end(JSON.stringify(v));
        };
        if (req.method === 'GET') {
          void readFile(`${root}/models/removed-cars/removed.json`, 'utf8').then((t) => (JSON.parse(t) as { cars: unknown[] }).cars, () => [])
            .then((removed) => json(200, { add: addState, removed }));
          return;
        }
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const verb = u.pathname.replace(/^\/+/, '');
        if (verb === 'remove' || verb === 'restore') {
          const id = q.get('id') ?? '';
          if (!/^[a-z0-9-]+$/.test(id)) { json(400, { ok: false, error: 'no such car' }); return; }
          const tail: string[] = [];
          void catalogue(root, [verb, id], (l) => tail.push(l)).then((code) => json(code === 0 ? 200 : 500, { ok: code === 0, error: code === 0 ? '' : tail.slice(-3).join(' '), tail }));
          return;
        }
        if (verb !== 'add') { res.statusCode = 404; res.end(); return; }
        if (addState.running) { json(409, { ok: false, error: `${addState.id} is being added` }); return; }
        const id = slugOf(q.get('name') || q.get('title') || ''), title = (q.get('title') ?? '').trim(), role = q.get('role') ?? '';
        const file = (q.get('file') ?? '').replace(/[^\w.\- ]+/g, '').trim();
        if (!id || !title || !role || !/\.(glb|gltf|fbx|obj|dae|blend|zip|kmz|rar)$/i.test(file)) {
          json(400, { ok: false, error: 'a name, a title, a role and a model file (.glb, .gltf, .fbx, .obj, .dae, .blend or a .zip of one)' });
          return;
        }
        const dir = `${root}/models/incoming/${id}`, path = `${dir}/${file}`;
        Object.assign(addState, { running: true, id, startedAt: Date.now(), finishedAt: 0, ok: null, error: '', tail: ['Receiving the file…'] });
        void (async () => {
          try {
            await mkdir(dir, { recursive: true });
            const parts: Buffer[] = [];
            let n = 0;
            await new Promise<void>((ok, bad) => {
              req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 1e9) { req.destroy(); bad(new Error('more than 1 GB')); } });
              req.on('end', () => ok()); req.on('error', bad);
            });
            await writeFile(path, Buffer.concat(parts));
            json(200, { ok: true, id });
            const args = ['add', path, `--name=${id}`, `--title=${title}`, `--role=${role}`];
            for (const k of ['make', 'weight', 'author', 'licence', 'source', 'length', 'turn']) { const v = q.get(k); if (v) args.push(`--${k}=${v}`); }
            const take = (l: string) => { addState.tail = [...addState.tail, l].slice(-40); };
            const code = await catalogue(root, args, take);
            Object.assign(addState, { running: false, finishedAt: Date.now(), ok: code === 0, error: code === 0 ? '' : addState.tail.slice(-2).join(' ') });
          } catch (e) {
            Object.assign(addState, { running: false, finishedAt: Date.now(), ok: false, error: String(e) });
            if (!res.headersSent) json(500, { ok: false, error: String(e) });
          }
        })();
      });
      server.middlewares.use('/__world', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 8e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const j = JSON.parse(body) as { v?: number; settings?: unknown; blocks?: unknown; landmarks?: unknown };
            const obj = (o: unknown) => typeof o === 'object' && o !== null && !Array.isArray(o);
            if (j.v !== 1 || !obj(j.settings) || !obj(j.blocks) || !obj(j.landmarks)) throw new Error('not world edits');
            // written whole and renamed, so a reader never sees half a file
            await writeFile(`${root}/public/edits/world.json.tmp`, JSON.stringify(j, null, 1) + '\n');
            await rename(`${root}/public/edits/world.json.tmp`, `${root}/public/edits/world.json`);
            res.statusCode = 200; res.end('ok');
          } catch (e) {
            res.statusCode = 400; res.end(String(e));
          }
        });
      });
    },
  };
}
