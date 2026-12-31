// Dev-server endpoint for the world editor (src/editor): POST /__world writes the world edits (sky, ground, water and
// street-life settings, per-block building and plant edits, landmark placements) into public/edits/world.json, so they
// land in the repository, and only onto the version the page read (tools/guard.mjs). POST /__asset?name=<file> keeps a model imported in the editor's asset library in
// public/edits/assets (a .glb, or a .gltf with its buffers inside), under a name made safe, and answers with it. Dev
// only. The city edits (structures, named areas, road surfaces) keep their own file and endpoint (tools/vite.edits.ts).
// GET /__bake tells, and POST /__bake starts, the bake of the road edits (public/edits/city-edits.json "roads"): the
// pipeline's roads stage, its road packs swapped live, and what follows from them, in the background (see bake() below).
// POST /__bake?packs=1 (when none runs) leaves the roads stage out the first time round: the road packs swapped from
// the stage's roads.pkl as it is (after a roads stage run by hand; tools/editor/carrycheck.mjs); with &walls=1 the
// wall packs too, from walls.pkl as it is.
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
// POST /__sitegrass lays a hand-built site's grass deleted in the editor in bare earth and builds the site again.
// POST /__grass clears grass areas deleted in the editor from the city's data (pipeline/accra_pipeline/grassclear.py).
// POST /__model?kind=landmark&id=<id>[&root=<data root, v1>] keeps the hand edits made to a hand-built model in the
// game's model editor (src/editor/model) and lays them over the model the game loads; GET tells them, or with
// &pristine=1 gives the model as its Blender script made it (see the endpoint below; tools/models/glbmerge.mjs), or with
// &full=1 the whole of a model whose near parts ship apart (tools/hero/nearpack.mjs).
import { execFile, spawn } from 'node:child_process';
import { appendFile, mkdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
import { bakedEdit } from '../src/roads/cityLook';
import { writeOnto } from './guard.mjs';
import { handEditsOf, mergeOverlay, objectsOf, printOf } from './models/glbmerge.mjs';

/** the edits a swap carried to the new packs' numbering (keyed by index in them: world.json blocks[k].kerbs, surfaces
 *  and furniture for road packs, walls and gates for wall packs): each carried block's parts before and after, and how
 *  many edits were left for a look by hand */
interface EditsCarried { blocks: Record<string, { before: Record<string, unknown>; after: Record<string, unknown> }>; byHand: number }
interface BakeSwap { seq: number; kind: 'roads' | 'walls'; packs: [number, number][]; at: number; edits?: EditsCarried }
interface BakeState {
  running: boolean; stage: string; steps: string[]; step: number; startedAt: number; finishedAt: number;
  ok: boolean | null; error: string; tail: string[]; again: boolean; estimate: number;
  /** 'roads' until this round's road packs are live, then 'follow' (what follows from them); '' when no bake runs */
  phase: '' | 'roads' | 'follow';
  /** when the roads should be live (ms since 1970; 0 once they are) */
  roadsBy: number;
  /** the last few swaps of packs into public/data/v1, which the open editors load again (seq counts them since this
   *  server started, at `boot`) */
  swaps: BakeSwap[]; seq: number; boot: number;
  /** what still has to follow the roads that are live (pipeline/cache/bake/owed.json, so a restart keeps it) */
  owed: string[];
}
// (kept on the process, not this module: a change to these files restarts the dev server, and a bake running then
// carries on in the old module; the new one must see it and not start a second)
const shared = ((globalThis as Record<string, unknown>).__accraBake ??= {
  state: { running: false, stage: '', steps: [], step: 0, startedAt: 0, finishedAt: 0, ok: null, error: '', tail: [], again: false, estimate: 0,
    phase: '', roadsBy: 0, swaps: [], seq: 0, boot: Date.now(), owed: [] } satisfies BakeState,
  stoppable: null, held: null,
}) as { state: BakeState; stoppable: { pid: number; stopped: boolean } | null; held: Buffer | null };
const bakeState = shared.state;
/** a step's usual time (s), for the estimates (measured 30 Oct 2026 with other sessions' work on the machine) */
const STEP_S: Record<string, number> = { roads: 220, roadpacks: 15, kits: 20, plots: 700, walls: 35, traffic: 170 };
/** what follows the roads, in order: the interchanges' decks, the plots and their walls (they give way to the
 *  carriageways), the lane graph (it reads the walls for where cars park) */
const FOLLOW = ['kits', 'plots', 'walls', 'traffic'];
// shared.stoppable: a step a new save may stop (it stays owed, and runs again after the new roads are live)
// shared.held: ways-baked.json as the live packs have it, served in place of the file while the roads stage (which
// writes it as it starts) runs
class Stopped extends Error {}

/** a value as JSON with its keys in order (src/editor/bake.ts stable) */
const stable = (v: unknown): string => Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(',')}}`
    : JSON.stringify(v ?? null);
/** a road edit as the roads stage reads it, everything but its id and note (what decides whether it is baked) */
const edKey = (r: Record<string, unknown>) => { const { id: _i, note: _n, ...rest } = r; return stable(rest); };

/**
 * The bake, in rounds (Kobina, 30 Oct 2026: "when a road is edited and the editor save button is pressed, the edit is
 * saved and applied and the ghost goes away"). A round puts the roads in first: the roads stage (it reads the edits,
 * minutes), then only the road packs written again and those that changed swapped live (tools/editor/bakepacks.py,
 * seconds; each file replaced whole, so a page loading packs meanwhile never sees a hole), with ways-baked.json, which
 * the stage writes as it starts, held back until then so it always says what the live packs hold. The open editors
 * load those packs again by themselves (src/editor/bake.ts): the edits show and their ghosts go. What follows from the
 * roads then runs, owed until it has: the interchange kits (src/roads/interchanges.gen.ts, written only when it
 * changed, as a write reloads the pages), and when a carriageway's width, lanes, line, sides or presence changed or a
 * node moved, the plots (about 12 minutes) and their wall packs swapped the same way; and the lane graph (traffic.bin)
 * when the carriageways, one ways, signals, stops, bumps or roadside trade changed. A save while a round runs starts a
 * new one at the next step, and stops the plots or the lane graph to do so (they stay owed, and traffic.bin is put back
 * as it was). One bake at a time.
 */
async function bake(root: string, packsOnly = false, wallsToo = false): Promise<void> {
  // (said before anything is awaited, so the answer to the POST that started it says it runs)
  const t = Date.now();
  Object.assign(bakeState, { running: true, ok: null, error: '', tail: [], finishedAt: 0, phase: 'roads', steps: ['roads', 'roadpacks'], step: 0, stage: 'roads',
    startedAt: t, estimate: STEP_S.roads + STEP_S.roadpacks, roadsBy: t + (STEP_S.roads + STEP_S.roadpacks) * 1000 });
  const pipe = `${root}/pipeline`, stage = `${pipe}/cache/bake`, log = `${stage}/bake.log`, v1 = `${root}/public/data/v1`;
  const read = async (f: string) => { try { return JSON.parse(await readFile(f, 'utf8')) as Record<string, unknown>; } catch { return {}; } };
  let owed = new Set<string>();
  const keepOwed = async () => {
    bakeState.owed = FOLLOW.filter((k) => owed.has(k));
    await writeFile(`${stage}/owed.json`, JSON.stringify({ owed: bakeState.owed }) + '\n');
  };
  /** a command's stdout, once it ends well (its output also in the log and the tail) */
  const run = (cmd: string, args: string[], cwd: string, stop = false) => new Promise<string>((resolve, reject) => {
    // (its own process group, so a stop reaches the workers it starts)
    const p = spawn(cmd, args, { cwd, env: { ...process.env, PYTHONUNBUFFERED: '1' }, detached: true });
    const me = stop && p.pid ? { pid: p.pid, stopped: false } : null;
    if (me) shared.stoppable = me;
    let out = '';
    const take = (b: Buffer, stdout: boolean) => {
      const t = b.toString('utf8');
      if (stdout) out += t;
      void appendFile(log, t);
      bakeState.tail = [...bakeState.tail, ...t.split('\n').filter(Boolean)].slice(-12);
    };
    p.stdout.on('data', (b: Buffer) => take(b, true)); p.stderr.on('data', (b: Buffer) => take(b, false));
    p.on('error', reject);
    p.on('close', (code, signal) => {
      if (me && shared.stoppable === me) shared.stoppable = null;
      if (me?.stopped) reject(new Stopped(`${args.slice(-2).join(' ')} stopped for a new save`));
      else if (code === 0) resolve(out);
      else reject(new Error(`${args.slice(-2).join(' ')} exited ${code ?? signal}`));
    });
  });
  const py = (...a: string[]) => run('uv', ['run', 'python', ...a], pipe);
  /** what a bakepacks.py run says it did (its last line) */
  const told = (out: string) => {
    const m = [...out.matchAll(/^bakepacks (\{.*\})$/gm)].pop();
    return (m ? JSON.parse(m[1]) : { changed: [], edits: null }) as
      { changed: [number, number][]; edits: { plan: string | null; before: Record<string, Record<string, unknown>>; byHand: number } | null };
  };
  /** the edits it carried, written into world.json as the packs go live (tools/editor/carryapply.mjs), with each
   *  carried block's parts before and after for the open editors */
  const carried = async (out: string): Promise<EditsCarried | undefined> => {
    const k = told(out).edits;
    if (!k) return undefined;
    if (k.plan) try {
      await run(process.execPath, ['tools/editor/carryapply.mjs', k.plan, 'public/edits/world.json'], root);
    } catch (e) {
      // (the packs are live already: the bake goes on; the plan can be applied by hand)
      await appendFile(log, `the edits were not carried (${String(e)}): node tools/editor/carryapply.mjs ${k.plan}\n`);
      return undefined;
    }
    const w = (await read(`${root}/public/edits/world.json`)) as { blocks?: Record<string, Record<string, unknown>> };
    return {
      blocks: Object.fromEntries(Object.entries(k.before).map(([key, b]) => [key, { before: b, after: Object.fromEntries(Object.keys(b).map((f) => [f, w.blocks?.[key]?.[f] ?? null])) }])),
      byHand: k.byHand,
    };
  };
  /** the packs a bakepacks.py run swapped, told to the pages (a roads swap is told even when no pack changed: the
   *  baked list and the road index are new) */
  const swapped = (kind: 'roads' | 'walls', out: string, edits?: EditsCarried) => {
    const packs = told(out).changed;
    if (!packs.length && kind === 'walls') return;
    bakeState.seq++;
    bakeState.swaps = [...bakeState.swaps, { seq: bakeState.seq, kind, packs, at: Date.now(), ...(edits ? { edits } : {}) }].slice(-8);
  };
  /** a file replaced whole */
  const put = async (path: string, data: Buffer) => { await writeFile(`${path}.tmp`, data); await rename(`${path}.tmp`, path); };

  try {
    await mkdir(stage, { recursive: true });
    await writeFile(log, '');
    owed = new Set(((await read(`${stage}/owed.json`)).owed ?? []) as string[]);
    do {
      bakeState.again = false;
      // what changed since the live packs (new, changed and removed edits, nodes, signals), and so what follows
      const file = await read(`${root}/public/edits/city-edits.json`), done = await read(`${v1}/ways-baked.json`);
      // (as the stage reads them: a road's look is read at run time, nothing is baked for it)
      const staged = (rows: unknown): Record<string, unknown>[] => ((rows ?? []) as Record<string, unknown>[]).map(bakedEdit).filter((r) => r !== null);
      const edits = staged(file.roads), baked = staged(done.roads);
      const now = new Set(edits.map(edKey)), was = new Set(baked.map(edKey));
      const changed = [...edits.filter((r) => !was.has(edKey(r))), ...baked.filter((r) => !now.has(edKey(r)))];
      const nodesMoved = stable(file.nodes ?? []) !== stable(done.nodes ?? []);
      const signals = stable(file.signals ?? []) !== stable(done.signals ?? []);
      // (the bridges drawn in the editor, world.json `bridges` not made from the city's decks: the roads they carry are
      // lifted by the roads stage, pipeline bridgepaths.py; ways-baked.json says which it lifted, as stable JSON)
      const world = await read(`${root}/public/edits/world.json`);
      const drawnNow: Record<string, string> = {};
      for (const b of ((world.bridges ?? []) as Record<string, unknown>[])) {
        if (!b.hidden && typeof b.id === 'string' && !b.id.startsWith('city-')) drawnNow[b.id] = stable(b);
      }
      const bridgesMoved = stable(drawnNow) !== stable(done.bridges ?? {});
      const shape = nodesMoved || bridgesMoved || changed.some((r) => r.width !== undefined || r.lanes !== undefined || r.hidden || r.line || r.sides);
      const fresh = packsOnly || changed.length > 0 || nodesMoved || signals || bridgesMoved || !owed.size;
      if (fresh) owed.add('kits');
      if (shape) { owed.add('plots'); owed.add('walls'); }
      if (wallsToo) owed.add('walls');
      if (shape || signals || changed.some((r) => r.oneway !== undefined || r.stops || r.bumps || r.trade !== undefined)) owed.add('traffic');
      await keepOwed();
      const steps = [...(fresh ? [...(packsOnly ? [] : ['roads']), 'roadpacks'] : []), ...bakeState.owed];
      const t0 = Date.now();
      Object.assign(bakeState, { steps, step: 0, stage: steps[0], phase: fresh ? 'roads' : 'follow', startedAt: t0,
        estimate: steps.reduce((a, k) => a + (STEP_S[k] ?? 30), 0), roadsBy: fresh ? t0 + (STEP_S.roads + STEP_S.roadpacks) * 1000 : 0 });
      await appendFile(log, `bake ${new Date(t0).toISOString()}: ${changed.length} edits changed${nodesMoved ? ', nodes moved' : ''}${signals ? ', signals' : ''}${bridgesMoved ? ', drawn bridges' : ''}, steps ${steps.join(' ')}\n`);
      if (fresh) {
        const wb = `${v1}/ways-baked.json`, next = `${stage}/ways-baked.next.json`, held = await readFile(wb).catch(() => null);
        shared.held = held;
        try {
          if (!packsOnly) {
            await py('-m', 'accra_pipeline.run', 'roads');
            await rename(wb, next);
            if (held) await put(wb, held);
          }
          bakeState.step = steps.indexOf('roadpacks'); bakeState.stage = 'roadpacks';
          const out = await py('../tools/editor/bakepacks.py', 'roads');
          const edits = await carried(out);
          if (!packsOnly) await rename(next, wb);
          shared.held = null;
          swapped('roads', out, edits);
        } catch (e) {
          if (held) await put(wb, held);
          shared.held = null;
          throw e;
        }
      }
      bakeState.phase = 'follow'; bakeState.roadsBy = 0; packsOnly = false; wallsToo = false;
      for (const k of [...bakeState.owed]) {
        if (bakeState.again) break;
        bakeState.step = steps.indexOf(k); bakeState.stage = k;
        try {
          switch (k) {
            case 'kits': {
              const out = `${stage}/interchanges.gen.ts`, live = `${root}/src/roads/interchanges.gen.ts`;
              await py('../tools/roads/interchanges.py', `--out=${out}`);
              const a = await readFile(out), b = await readFile(live).catch(() => null);
              if (!b || !a.equals(b)) await put(live, a);
              break;
            }
            case 'plots': await run('uv', ['run', 'python', '-m', 'accra_pipeline.run', 'plots'], pipe, true); break;
            case 'walls': { const out = await py('../tools/editor/bakepacks.py', 'walls'); swapped('walls', out, await carried(out)); break; }
            case 'traffic': {
              // (it writes traffic.bin as it ends: kept, and put back if a save stops it then)
              const tb = `${v1}/traffic.bin`, keep = await readFile(tb).catch(() => null);
              try {
                await run('uv', ['run', 'python', '-m', 'accra_pipeline.traffic'], pipe, true);
              } catch (e) {
                if (keep && e instanceof Stopped) await put(tb, keep);
                throw e;
              }
              break;
            }
          }
          owed.delete(k);
          await keepOwed();
        } catch (e) {
          if (e instanceof Stopped) { await appendFile(log, `${k} stopped for a new save: it runs again after the new roads\n`); break; }
          throw e;
        }
      }
    } while (bakeState.again);
    bakeState.ok = true;
  } catch (e) {
    bakeState.ok = false; bakeState.error = String(e);
  }
  bakeState.running = false; bakeState.phase = ''; bakeState.roadsBy = 0; bakeState.finishedAt = Date.now();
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
        if (req.method === 'DELETE') {
          // (the copy of a file taken out of the project, once a Save has gone through without it: never one the saved world still has)
          const f = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
          void (async () => {
            const w = JSON.parse(await readFile(`${root}/public/edits/world.json`, 'utf8')) as { assetFiles?: { file: string }[] };
            const ok = /^[a-z0-9-]+\.(glb|gltf)$/.test(f) && !w.assetFiles?.some((x) => x.file === f);
            if (ok) await unlink(`${root}/public/edits/assets/${f}`);
            res.statusCode = ok ? 200 : 409; res.end();
          })().catch(() => { res.statusCode = 404; res.end(); });
          return;
        }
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
      // The model editor's hand edits of a hand-built model (src/editor/model). POST /__model?kind=landmark&id=<id>
      // [&root=<data root folder, v1>] with the edited objects as a GLB (src/editor/model/glb.ts writeOverlay) and, in
      // the `x-model-meta` header, URI-encoded JSON { deleted: [names], objects: [names] } (objects: the names of the
      // GLB's objects, which the editor reads back to know what was edited). The edits are kept beside the
      // Blender scripts (blender/landmarks/edits/<id>.web.glb and <id>.web.json, which blender/lib/accra.py write_glb
      // lays over the model each time its script writes it) and laid over the script's own output into the file the
      // game loads (tools/models/glbmerge.mjs mergeOverlay). The script's own output is the live file until something
      // is laid over it (the merge marks what it writes, with a print of what it was made from), and is kept then in
      // models/model-source/<root>/landmarks/<id>.glb. With no objects and no deleted names the edits are removed and
      // the script's own output put back. GET /__model?kind=landmark&id=<id>: the saved meta ({} when none); with
      // &pristine=1 the model as the script made it (`x-model-pristine` says which file that was: live, kept, or
      // stale when the copy kept is not what the live file was made from).
      // A model whose near parts ship apart, a file a bar (the beaches: tools/hero/nearpack.mjs, which lists it in
      // landmarks/near/index.json), is edited whole: its complete file, never shipped, is
      // models/model-full/<root>/landmarks/<id>.glb. The header `x-model-full` of the plain GET says a model has one,
      // &full=1 gives it, and a save lays the edits over that one and has the packer make from it what the game loads
      // (`packed` in the answer). A file kept zipped (a packed model's, its far version, its collision) is read unzipped
      // and written zipped.
      server.middlewares.use('/__model', (req, res) => {
        const q = new URL(req.url ?? '', 'http://x').searchParams, id = q.get('id') ?? '', data = q.get('root') ?? 'v1';
        const json = (code: number, v: unknown) => {
          res.setHeader('content-type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.statusCode = code; res.end(JSON.stringify(v));
        };
        if (req.method !== 'GET' && req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        if (q.get('kind') !== 'landmark' || !/^[a-z0-9-]+$/.test(id) || !/^[A-Za-z0-9_-]+$/.test(data)) { json(400, { ok: false, error: 'kind=landmark, an id, and a data root' }); return; }
        const live = `${root}/public/data/${data}/landmarks/${id}.glb`, pristine = `${root}/models/model-source/${data}/landmarks/${id}.glb`;
        // (the hand edits of the city's own models are kept beside their Blender scripts; those of a scratch copy of
        // the data, ?data=<folder>, with that copy's kept files, so trying the editor there leaves the city's alone)
        const kept = data === 'v1' ? `${root}/blender/landmarks/edits` : `${root}/models/model-source/${data}/landmarks`;
        const web = `${kept}/${id}.web.glb`, meta = `${kept}/${id}.web.json`;
        const gone = (path: string) => json(404, { ok: false, error: `no such model: ${path.slice(root.length).replace(/^\/+/, '')}` });
        const lms = `${root}/public/data/${data}/landmarks`, full = `${root}/models/model-full/${data}/landmarks/${id}.glb`;
        /** the packed models' bars, by model */
        const bars = async () => JSON.parse(await readFile(`${lms}/near/index.json`, 'utf8').catch(() => '{}')) as Record<string, { bytes: number }[]>;
        /** the model as it is edited, whole and unzipped, and how the game's file of it is kept: `packed` with its near
         *  parts apart, `zip` zipped. (A packed model's live file that is not zipped is a whole one its script wrote
         *  there since: that one is taken, and packed at the next save) */
        const current = async (): Promise<{ now: Buffer; packed: boolean; zip: boolean } | null> => {
          const raw = await readFile(live).catch(() => null);
          if (!raw) return null;
          const zip = raw.length > 1 && raw[0] === 0x1f && raw[1] === 0x8b;
          const packed = !!(await bars())[id];
          if (!packed || !zip) return { now: zip ? gunzipSync(raw) : raw, packed, zip };
          const now = await readFile(full).catch(() => null);
          if (!now) throw new Error(`the whole of ${id} is not on this machine (${full.slice(root.length + 1)}): run its Blender script, then node tools/hero/nearpack.mjs ${id.replace(/-beach$/, '')} --live`);
          return { now, packed, zip };
        };
        // written whole and renamed, so a reader never sees half a file
        const put = async (path: string, bytes: Buffer | string) => { await mkdir(dirname(path), { recursive: true }); await writeFile(`${path}.tmp`, bytes); await rename(`${path}.tmp`, path); };
        /** the model where the game loads it, as it is kept there: what it comes to, in bytes */
        const publish = async (bytes: Buffer, how: { packed: boolean; zip: boolean }): Promise<number> => {
          if (!how.packed) {
            const out = how.zip ? gzipSync(bytes, { level: 9 }) : bytes;
            await put(live, out);
            return out.length;
          }
          // (the packer puts the whole one in its place too, once all of it has been packed)
          const next = `${full}.next`;
          await put(next, bytes);
          try {
            await new Promise<void>((done, fail) => execFile(process.execPath, ['tools/hero/nearpack.mjs', id.replace(/-beach$/, ''), `--from=${next}`, `--root=${data}`, '--live', '--quiet'],
              { cwd: root, maxBuffer: 1 << 26 }, (e, _out, err) => (e ? fail(new Error(`its near parts could not be packed: ${err.trim().split('\n').pop() || e.message}`)) : done())));
          } finally { await rm(next, { force: true }); }
          return (await stat(live)).size + ((await bars())[id] ?? []).reduce((n, k) => n + k.bytes, 0);
        };
        /** the model as its script made it: the live file while nothing is laid over it, else the copy kept, if it is
         *  what the live file was made from (`stale` otherwise: the script wrote the model since, where this did not see) */
        const scripts = async (now: Buffer) => {
          const mark = handEditsOf(now);
          if (!mark) return { own: now, stale: null, from: 'live' };
          const kept = await readFile(pristine).catch(() => null);
          return kept && (!mark.source || printOf(kept) === mark.source) ? { own: kept, stale: null, from: 'kept' } : { own: null, stale: kept, from: kept ? 'stale' : 'live' };
        };
        if (req.method === 'GET') {
          void (async () => {
            if (q.get('full') === '1') {
              const m = await current();
              if (!m) { gone(live); return; }
              res.setHeader('content-type', 'model/gltf-binary'); res.setHeader('Cache-Control', 'no-store'); res.statusCode = 200; res.end(m.now);
              return;
            }
            if (q.get('pristine') !== '1') {
              let saved: unknown = {};
              try { saved = JSON.parse(await readFile(meta, 'utf8')); } catch { /* none saved */ }
              if ((await bars())[id]) res.setHeader('x-model-full', '1');
              json(200, saved);
              return;
            }
            const now = (await current())?.now;
            if (!now) { gone(live); return; }
            const { own, stale, from } = await scripts(now);
            res.setHeader('content-type', 'model/gltf-binary'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('x-model-pristine', from);
            res.statusCode = 200; res.end(own ?? stale ?? now);
          })().catch((e) => json(500, { ok: false, error: e instanceof Error ? e.message : String(e) }));
          return;
        }
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 96e6) req.destroy(); });
        req.on('end', async () => {
          try {
            // (asked for, and checked against the overlay: a save that said nothing would take the edits away)
            const head = req.headers['x-model-meta'];
            if (typeof head !== 'string' || !head) { json(400, { ok: false, error: 'no x-model-meta header: { deleted: [names], objects: [names] }' }); return; }
            const said = JSON.parse(decodeURIComponent(head)) as { deleted?: unknown; objects?: unknown };
            const names = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
            const deleted = names(said.deleted), objects = names(said.objects);
            const had = await current();
            if (!had) { gone(live); return; }
            const { now } = had, edited = !!handEditsOf(now), { own } = await scripts(now);
            if (!objects.length && !deleted.length) {
              // no edits left: their files go, and the model is the script's own again
              await Promise.all([rm(web, { force: true }), rm(meta, { force: true })]);
              if (!own) { json(409, { ok: false, error: `the edits are removed, but ${id} as its script made it is not kept (models/model-source): run its Blender script to have it back` }); return; }
              const bytes = edited ? await publish(own, had) : own.length;
              json(200, { ok: true, bytes, objects: 0, deleted: 0, packed: had.packed });
              return;
            }
            // (laid over before anything is written: an overlay that cannot be laid over is not kept. Without the
            // script's own output, over the live file as it is: right but for an edit taken back since, which stays
            // until the script runs again)
            const body = Buffer.concat(parts), held = objectsOf(body);
            if (held.length !== objects.length || held.some((name) => !objects.includes(name))) { json(400, { ok: false, error: `x-model-meta lists ${objects.length} objects, the overlay holds ${held.length}: ${held.join(', ')}` }); return; }
            const merged = mergeOverlay(own ?? now, body, deleted);
            if (!edited) await put(pristine, now);
            // (before the edits are kept beside the scripts: edits that could not be packed are not kept)
            const bytes = await publish(merged, had);
            await put(web, body);
            await put(meta, JSON.stringify({ deleted, objects, savedAt: new Date().toISOString() }, null, 1) + '\n');
            json(200, { ok: true, bytes, objects: objects.length, deleted: deleted.length, packed: had.packed });
          } catch (e) {
            json(500, { ok: false, error: e instanceof Error ? e.message : String(e) });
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
      // ways-baked.json while the roads stage runs: as the live packs have it
      server.middlewares.use((req, res, next) => {
        if (!shared.held || (req.url ?? '').split('?')[0] !== '/data/v1/ways-baked.json') { next(); return; }
        res.setHeader('content-type', 'application/json'); res.setHeader('Cache-Control', 'no-store');
        res.statusCode = 200; res.end(shared.held);
      });
      // (what an earlier server left owed)
      void readFile(`${root}/pipeline/cache/bake/owed.json`, 'utf8').then((t) => { if (!bakeState.running) bakeState.owed = (JSON.parse(t) as { owed: string[] }).owed; }, () => {});
      server.middlewares.use('/__bake', (req, res) => {
        if (req.method === 'POST') {
          if (bakeState.running) {
            bakeState.again = true;
            // (the plots or the lane graph give way: the new edits' roads come first)
            const st = shared.stoppable;
            if (st && bakeState.phase === 'follow') {
              st.stopped = true;
              try { process.kill(-st.pid, 'SIGTERM'); } catch { /* it has ended */ }
            }
          } else { const q = new URL(req.url ?? '', 'http://x').searchParams; void bake(root, q.get('packs') === '1', q.get('walls') === '1'); }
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
      // POST /__carpreview?id=<car> with the cars' edits as the editor holds them (JSON): that car packed alone by the
      // packer itself (tools/npc/carpreview.py, about 2 s) into a file the game never reads, sent back as its near
      // level's bytes, how to read them in the `x-lod` header (Kobina, 12 Nov 2026: the door trim seen before packing)
      server.middlewares.use('/__carpreview', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const sp = new URL(req.url ?? '', 'http://x').searchParams, id = sp.get('id') ?? '', nobox = sp.get('box') === '0';
        const fail = (code: number, e: string) => { res.statusCode = code; res.setHeader('content-type', 'text/plain'); res.end(e); };
        if (!/^[a-z0-9-]+$/.test(id)) { fail(400, 'no such car'); return; }
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 32e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const dir = `${tmpdir()}/accra-carpreview`, edits = `${dir}/${id}.edits.json`, out = `${dir}/${id}.bin`;
            await mkdir(dir, { recursive: true });
            JSON.parse(Buffer.concat(parts).toString('utf8'));
            await writeFile(edits, Buffer.concat(parts));
            const tail: string[] = [];
            const code = await new Promise<number>((ok) => {
              const p = spawn('uv', ['run', 'python', '../tools/npc/carpreview.py', id, edits, out, ...(nobox ? ['--nobox'] : [])], { cwd: `${root}/pipeline`, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
              const take = (b: Buffer) => { for (const l of b.toString('utf8').split('\n')) if (l.trim()) tail.push(l); };
              p.stdout.on('data', take); p.stderr.on('data', take);
              p.on('error', (e) => { tail.push(String(e)); ok(1); });
              p.on('close', (c) => ok(c ?? 1));
            });
            if (code !== 0) { fail(500, tail.slice(-4).join('\n')); return; }
            const [bin, lod] = await Promise.all([readFile(out), readFile(`${out}.json`, 'utf8')]);
            res.setHeader('content-type', 'application/octet-stream');
            res.setHeader('x-lod', lod.replace(/\s+/g, ''));
            res.statusCode = 200; res.end(bin);
          } catch (e) { fail(500, String(e)); }
        });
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
      // POST /__grass: grass areas deleted in the editor cleared from the city's data (pipeline/accra_pipeline/
      // grassclear.py: the stage's ground classes, ground.bin and the patches' file), the body {"runs": [[row, first,
      // past the last], ...]} of the ground classes' grid; answers with the tool's output (its last line `grassclear
      // {json}`). One at a time.
      let grassChain: Promise<unknown> = Promise.resolve();
      server.middlewares.use('/__grass', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 64e6) req.destroy(); });
        req.on('end', () => {
          grassChain = grassChain.then(() => new Promise<void>((done) => {
            let out = '', err = '';
            const p = spawn('uv', ['run', 'python', '-m', 'accra_pipeline.grassclear'], { cwd: `${root}/pipeline`, env: { ...process.env, PYTHONUNBUFFERED: '1' } });
            p.stdout.on('data', (b: Buffer) => { out += b.toString('utf8'); });
            p.stderr.on('data', (b: Buffer) => { err += b.toString('utf8'); });
            p.on('error', (e) => { res.statusCode = 500; res.end(String(e)); done(); });
            p.on('close', (code) => {
              res.statusCode = code === 0 ? 200 : 500;
              res.end(code === 0 ? out : `${err.split('\n').filter(Boolean).slice(-3).join(' ')} (exit ${code})`);
              done();
            });
            p.stdin.end(body);
          }));
        });
      });
      // POST /__sitegrass {lid, add: [[x, y, z, wx, wy]], remove: [[x, y, z]]}: a site's grass deleted in the editor
      // (bare earth) or a delete undone: the points (the site's frame; wx, wy where it is in the city, for the colour
      // of the ground beside it: pipeline siteground.py) kept in blender/landmarks/edits/<lid>.bare.json as
      // [x, y, z, "#rrggbb"] (none: no file), then the
      // site built again headless by its script (blender/lib/accra.py bare_grass lays them while it writes the model).
      // Answers {ok, points, ms, said} once the model is written. One site at a time.
      let siteChain: Promise<unknown> = Promise.resolve();
      server.middlewares.use('/__sitegrass', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        let body = '';
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 1e6) req.destroy(); });
        req.on('end', () => {
          siteChain = siteChain.then(async () => {
            const json = (code: number, o: unknown) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
            try {
              const q = JSON.parse(body) as { lid?: string; add?: number[][]; remove?: number[][] };
              const lid = String(q.lid ?? '');
              if (!/^[a-z0-9-]+$/.test(lid)) throw new Error('no site');
              // the site's script: the one that writes this model
              const dir = `${root}/blender/landmarks`, { readdir } = await import('node:fs/promises');
              let script = '';
              for (const f of (await readdir(dir)).filter((n) => n.endsWith('.py'))) {
                const t = await readFile(`${dir}/${f}`, 'utf8');
                if (t.includes(`export("${lid}"`) || t.includes(`write_glb("${lid}"`) || new RegExp(`^LID\\s*=\\s*["']${lid}["']`, 'm').test(t)) { script = `${dir}/${f}`; break; }
              }
              if (!script) throw new Error(`no script writes ${lid}`);
              // its points, as asked (a point is the same as another within a centimetre)
              const file = `${dir}/edits/${lid}.bare.json`, key = (p: number[]) => p.slice(0, 2).map((v) => Math.round(v * 100)).join(',');
              let pts: number[][] = [];
              try { pts = (JSON.parse(await readFile(file, 'utf8')) as { points?: number[][] }).points ?? []; } catch { /* none yet */ }
              const gone = new Set((q.remove ?? []).map(key));
              pts = pts.filter((p) => !gone.has(key(p)));
              const add = (q.add ?? []).filter((p) => p.length >= 5 && !pts.some((o) => key(o) === key(p)));
              if (add.length) {
                const said = await new Promise<string>((ok, bad) => {
                  let out = '', err = '';
                  const p = spawn('uv', ['run', 'python', '-m', 'accra_pipeline.siteground'], { cwd: `${root}/pipeline` });
                  p.stdout.on('data', (b: Buffer) => { out += b.toString('utf8'); });
                  p.stderr.on('data', (b: Buffer) => { err += b.toString('utf8'); });
                  p.on('error', bad);
                  p.on('close', (code) => (code === 0 ? ok(out) : bad(new Error(err.split('\n').filter(Boolean).slice(-3).join(' ')))));
                  p.stdin.end(JSON.stringify({ points: add.map((a) => [a[3], a[4]]) }));
                });
                const line = said.split('\n').find((l) => l.startsWith('siteground '));
                const cols = line ? (JSON.parse(line.slice(11)) as { colours: string[] }).colours : [];
                add.forEach((a, k) => pts.push([+a[0].toFixed(2), +a[1].toFixed(2), +a[2].toFixed(2), cols[k] ?? '#84745f'] as unknown as number[]));
              }
              await mkdir(`${dir}/edits`, { recursive: true });
              if (pts.length) await writeFile(file, JSON.stringify({ points: pts }) + '\n'); else await rm(file, { force: true });
              const blender = process.env.BLENDER ?? '/Applications/Blender.app/Contents/MacOS/Blender', t0 = Date.now();
              const said = await new Promise<string>((ok, bad) => {
                let out = '';
                const p = spawn(blender, ['-b', '--factory-startup', '--python', script], { cwd: root });
                p.stdout.on('data', (b: Buffer) => { out += b.toString('utf8'); });
                p.stderr.on('data', (b: Buffer) => { out += b.toString('utf8'); });
                p.on('error', bad);
                p.on('close', (code) => (code === 0 && !/Traceback/.test(out) ? ok(out) : bad(new Error(out.split('\n').filter(Boolean).slice(-4).join(' ') || `Blender exited ${code}`))));
              });
              json(200, { ok: true, points: pts.length, ms: Date.now() - t0, said: said.split('\n').filter((l) => /bare earth|wrote |grass deleted/.test(l)) });
            } catch (e) {
              json(500, { ok: false, error: String(e instanceof Error ? e.message : e) });
            }
          });
        });
      });
      server.middlewares.use('/__world', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const parts: Buffer[] = [];
        let n = 0;
        req.on('data', (c: Buffer) => { parts.push(c); n += c.length; if (n > 16e6) req.destroy(); });
        req.on('end', async () => {
          try {
            const body = Buffer.concat(parts).toString('utf8');
            const j = JSON.parse(body) as { v?: number; settings?: unknown; blocks?: unknown; landmarks?: unknown };
            const obj = (o: unknown) => typeof o === 'object' && o !== null && !Array.isArray(o);
            if (j.v !== 1 || !obj(j.settings) || !obj(j.blocks) || !obj(j.landmarks)) throw new Error('not world edits');
            // (a page that says nothing of the version it read is an old one)
            if (!(await writeOnto(`${root}/public/edits/world.json`, req.headers['x-onto'] ?? '?', body))) { res.statusCode = 409; res.end('saved by somebody else since'); return; }
            res.statusCode = 200; res.end('ok');
          } catch (e) {
            res.statusCode = 400; res.end(String(e));
          }
        });
      });
    },
  };
}
