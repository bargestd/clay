// The plant playground's server side for the palms (tools/vite.veg.config.ts, :5184; palms session, 12 Dec 2026):
//  - POST /plants-save-palm/<kit>: a palm's preset (tools/veg/palmopts.ts) written to tools/veg/plants/palms/<kit>.json,
//    and src/veg/palms.gen.ts written again from both palms' presets (their wind and bark tint, the game shader's);
//  - GET /palm-sources: the palm models the palms were studied in and dressed from, and the others found on Kobina's
//    drive (Kobina, 12 Dec 2026: "i want to be able to view all the palm models models you got"), with what each gave
//    and its credit (a GLB's own asset.extras; a zip's none: it has no licence file);
//  - GET /palm-source/<id>: that model's file, as it is (the page draws it: tools/veg/sources.ts). Only these files;
//    nothing is copied or written.
import { closeSync, createReadStream, existsSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { palmLookSource, type PalmPreset } from './palmopts.ts';

const HERE = new URL('.', import.meta.url).pathname;
const ROOT = join(HERE, '../..');
const PALMS_DIR = join(HERE, 'plants/palms');
const FLIGHT = join(homedir(), 'WebstormProjects/flight-sim/src/sculptor/model-assets/beach');

/** the palm models: id, its file, what it is, what the game took from it. For a zip that lost its material files, the
 *  pictures each OBJ is drawn with where they are known (`maps`: "colour|normal|cut-out", names without their extension;
 *  a colour picture alone takes the _Normal, _Roughness and _alpha named after it), else the page guesses; `paired`
 *  how they were known; `up` the axis it stands along where it is not y */
const W = 'Washingtonia_robusta_HD_V2_';
const fur = (c: string, k: 1 | 2) => `${W}Wash_fur_${c}|${W}Wash_fur_${k}b_Palm_fiber_${k}_n_LOD0_N|${W}Wash_fur_${k}b_Palm_fiber_${k}_a_LOD0_T`;
// (the cut stalks' colour pictures are 02 to 04, 01 their normal map; the fans' are leaf 02 and 03, leaf 01 their normal
// map: told apart by their mean colour, a normal map's near 128, 128, 255)
const cut = (k: number) => `${W}Wash_cut_stalk_0${k}_Palm_cut_stalk_|${W}Wash_cut_stalk_01_Palm_cut_stalk_`;
const fan = (k: 2 | 3) => `${W}Wash_leaf_0${k}_Palm_leaflet_type_1${k === 2 ? 'b' : 'c'}|${W}Wash_leaf_01_Palm_leaflet_type_1a`;
export const SOURCES: { id: string; file: string; label: string; used: string; maps?: Record<string, string>; paired?: string; up?: 'z' }[] = [
  { id: 'coconut_palm', file: join(FLIGHT, 'coconut_palm.glb'), label: 'Coconut Palm',
    used: 'The coconut\'s dress: its frond (and the same dried for the dead ones), the knob\'s leaf bases, the leaf stalk, the ripe nut\'s skin and the ringed bark (tools/veg/kits/coconut). The knob\'s shape was studied in it.' },
  { id: 'green_coconut', file: join(FLIGHT, 'green_coconut.glb'), label: 'Green coconut (kelapa ijo)',
    used: 'The green nuts\' skin (a crop of its texture, darkened).' },
  { id: 'royal_1925', file: join(ROOT, 'models/realistic_hd_royal_palm_1925.glb'), label: 'Royal palm 19 m (19/25)',
    used: 'The royal palm\'s dress: its fronds\' leaflets laid flat in four ranks, the crownshaft, the leaf stalk and the bark (tools/veg/kits/royal). Its shape was measured: stem, crownshaft, where the stalks leave it, the root mound.' },
  { id: 'royal_1625', file: join(ROOT, 'models/realistic_hd_royal_palm_1625.glb'), label: 'Royal palm 16 m (16/25)', used: 'Not used: the same palm younger.' },
  { id: 'royal_1125', file: join(ROOT, 'models/realistic_hd_royal_palm_1125.glb'), label: 'Royal palm 11 m (11/25)', used: 'Its yellowing and dead fronds, baked flat into the royal palm\'s kit (12 Dec 2026).' },
  { id: 'royal_625', file: join(ROOT, 'models/realistic_hd_royal_palm_625.glb'), label: 'Royal palm 6 m (6/25)', used: 'Not used.' },
  { id: 'date_1378', file: join(ROOT, 'models/realistic_hd_date_palm_1378.glb'), label: 'Date palm (13/78)',
    used: 'Studied, not used: its knob of leaf bases closing over the stem\'s top and its skirt of roots.' },
  { id: 'mexican_fan', file: join(ROOT, 'models/Realistic HD Mexican fan palm (8_10).zip'), label: 'Mexican fan palm (8/10), zip of OBJs',
    used: 'Not used. The zip holds OBJ files and pictures but no material files and no licence file.', up: 'z',
    paired: 'by the parts\' shapes and the pictures\' names (trunk, fans, leaf stalks, the fibre skirt, cut stalks, spines): a guess',
    maps: {
      'model_1.obj': `${W}Wash_trunk_Washingtonia_trunk_b_L|${W}Wash_trunk_Washingtonia_trunk_n_L`,
      'model_6.obj': fan(2), 'model_7.obj': fan(3), 'model_8.obj': fan(2),
      'model_0.obj': `${W}Wash_leaf_stalk_01_Palm_leaf_stal`, 'model_22.obj': `${W}Wash_leaf_stalk_02_Palm_leaf_stal`, 'model_5.obj': `${W}Wash_leaf_stalk_03_Palm_leaf_stal`,
      'model_2.obj': `${W}Wahs_crownshaft_Washingtonia_crow`, 'model_13.obj': `${W}Wash_cut_stalk_02_Palm_cut_stalk_|${W}Wash_cut_stalk_cap_Washingtonia_c`,
      'model_3.obj': fur('1a_Palm_fiber_1a_LOD0_Co', 1), 'model_4.obj': fur('1b_Palm_fiber_1b_LOD0_Co', 1),
      'model_9.obj': fur('2a_Pal_fiber_2a_LOD0_Col', 2), 'model_10.obj': fur('2b_Pal_fiber_2b_LOD0_Col', 2),
      'model_11.obj': `${W}Wash_rob_spines_Palm_spines_02_LO|${W}Wash_rob_spines_Palm_spines_02_n_|${W}Wash_rob_spines_Palm_spines_02_a_`,
      'model_12.obj': `${W}Wash_rob_spines_Palm_spines_02_LO|${W}Wash_rob_spines_Palm_spines_02_n_|${W}Wash_rob_spines_Palm_spines_02_a_`,
      'model_14.obj': cut(2), 'model_15.obj': cut(2), 'model_16.obj': cut(3), 'model_17.obj': cut(3),
      'model_18.obj': cut(4), 'model_19.obj': cut(4), 'model_20.obj': cut(2), 'model_21.obj': cut(3),
    } },
  { id: 'florida_royal', file: join(ROOT, 'models/Florida Royal Palm Tree.zip'), label: 'Florida royal palm, zip of OBJs',
    used: 'Not used: no licence file, its source unknown (it has a real royal palm bark). Its material files are missing, and with them what cut its fronds\' leaflets out: its frond picture has none of its own, so the fronds show as solid ribbons.', up: 'z',
    paired: 'by the parts\' shapes: the stem, two fronds, the green crownshaft pieces',
    maps: {
      'model_0.obj': 'Palm_Bark_Palm_bark_01_Base_Color|Palm_Bark_Palm_bark_01_Normal',
      'model_1.obj': 'Coconut_palm_trees-01_Palm_Leaf_Green_BigL|Palm_Leaf_Green_BigLeaf_1_Palm_Arcea_Leaf_',
      'model_3.obj': 'Coconut_palm_trees-01_Palm_Leaf_Green_BigL|Palm_Leaf_Green_BigLeaf_1_Palm_Arcea_Leaf_',
      'model_2.obj': 'Stem_Remade(1)_Twig_Palm_2_TR', 'model_4.obj': 'Stem_Remade(1)_Twig_Palm_2_TR',
    } },
  { id: 'coconut_pack', file: '/Volumes/Arx 1T/Coconut Palm Pack.zip', label: 'Coconut Palm Pack (a grove), zip of OBJs',
    used: 'Not used yet (on the drive 12 Dec 2026). A grove of coconut palms: five tall trunks to about 9 m, short ones, cut stumps and green nuts in one OBJ (the wood), every frond in the other. 2048 px colour, normal and roughness pictures, the fronds\' cut-out and transmission. Its bark is the real coconut\'s, grey with lens-shaped leaf scars in rings. No material files and no licence file: its source is not known.',
    paired: 'by the parts\' pictures: the wood on coconutpalm1, the fronds on coconutpalm2 (its uv laid on each)',
    maps: { 'model_0.obj': 'coconutpalm1', 'model_1.obj': 'coconutpalm2' } },
  { id: 'tender_coconut', file: '/Volumes/Arx 1T/trees/Day 252_ Tender Coconut.zip', label: 'Tender coconut (a nut), zip of an OBJ',
    used: 'Not used: no licence file.' },
];

/** a GLB's credit (its asset.extras: Sketchfab's author, licence, source, title) */
function credit(file: string): Record<string, string> | null {
  if (!file.endsWith('.glb')) return null;
  try {
    // (its header only: the JSON chunk's length, then the chunk)
    const fd = openSync(file, 'r'), head = Buffer.alloc(20);
    readSync(fd, head, 0, 20, 0);
    const n = head.readUInt32LE(12), j = Buffer.alloc(n);
    readSync(fd, j, 0, n, 20);
    closeSync(fd);
    return (JSON.parse(j.toString('utf8')).asset?.extras ?? null) as Record<string, string> | null;
  } catch { return null; }
}

type Req = { url?: string; method?: string; on: (e: string, f: (c?: Buffer) => void) => void };
type Res = { statusCode: number; statusMessage?: string; setHeader: (k: string, v: string) => void; end: (s?: string) => void };

export function palmServe() {
  return {
    name: 'palm-serve',
    configureServer(server: { middlewares: { use: (f: (req: Req, res: Res, next: () => void) => void) => void } }) {
      server.middlewares.use((req, res, next) => {
        const url = decodeURIComponent((req.url ?? '').split('?')[0]);
        const fail = (code: number, why: string) => { res.statusCode = code; res.statusMessage = why; res.end(); };
        const save = /^\/plants-save-palm\/(coconut|royal)$/.exec(url);
        if (save && req.method === 'POST') {
          const parts: Buffer[] = [];
          req.on('data', (c) => { if (c) parts.push(c); });
          req.on('end', () => {
            const body = Buffer.concat(parts).toString('utf8');
            let p: PalmPreset;
            try { p = JSON.parse(body) as PalmPreset; } catch { return fail(400, 'not JSON'); }
            if (!p.stem || !p.crown || !p.wind || p.kind !== save[1]) return fail(400, 'not this palm\'s preset');
            writeFileSync(join(PALMS_DIR, `${save[1]}.json`), body.endsWith('\n') ? body : body + '\n');
            // (the shader's settings of both palms, into the game)
            const read = (k: string) => { const f = join(PALMS_DIR, `${k}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as PalmPreset : undefined; };
            writeFileSync(join(ROOT, 'src/veg/palms.gen.ts'), palmLookSource({ coconut: read('coconut'), royal: read('royal') }));
            res.setHeader('Content-Type', 'application/json');
            res.end('{"ok":true}');
          });
          return;
        }
        if (url === '/palm-sources' && req.method === 'GET') {
          const list = SOURCES.map((s) => ({ id: s.id, label: s.label, used: s.used, maps: s.maps, paired: s.paired, up: s.up, kind: s.file.endsWith('.zip') ? 'zip' : 'glb',
            bytes: existsSync(s.file) ? statSync(s.file).size : 0, credit: credit(s.file) }));
          res.setHeader('Content-Type', 'application/json');
          return res.end(JSON.stringify(list));
        }
        const one = /^\/palm-source\/([a-z0-9_]+)$/.exec(url);
        if (one && req.method === 'GET') {
          const s = SOURCES.find((x) => x.id === one[1]);
          if (!s || !existsSync(s.file)) return fail(404, 'no such model here');
          res.setHeader('Content-Type', s.file.endsWith('.zip') ? 'application/zip' : 'model/gltf-binary');
          res.setHeader('Cache-Control', 'max-age=3600');
          createReadStream(s.file).pipe(res as unknown as NodeJS.WritableStream);
          return;
        }
        next();
      });
    },
  };
}
