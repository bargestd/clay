// The Wardrobe's importer (Phase H, PROMPT §10; ADR-0024): a garment file in, a packed garment out.
//   node tools/human/wardrobe/import.mjs <file.glb|.gltf|.obj|.zip> --category top.shortSleeve --bands adult[,teen]
//     --layer inner --template regular --licence <spdx|text> --author <name> [--source <name>] [--url <url>]
//     [--id <id>] [--name <name>] [--member <path in the zip>] [--unit <metres a file unit>] [--align auto|check|none]
//     [--part <name>] [--pick <n>: the n-th of a pack's garments lying apart, from the left]
//     [--up +y|-y|+z|-z|+x|-x] [--yaw <degrees>: the file's frame as given, no search]
//     [--push-out auto|none: settle cloth that starts deep inside the reference (auto) or leave it to the fit]
//     [--tucked] [--toe-stiffness 0..1] [--force-with-report] [--out <dir>] [--pictures <dir>] [--no-pack]
// The steps (src/human/wardrobe/import/pipeline.ts): read and validate (H1), align (H2), classify and detect (H3),
// compute every level (H4–H5), then the QA try-on (H6, import_qa.mjs) and the package (H7, import_pack.mjs).
// The file is data: parsed, never run. Nothing is written to Clay; the package goes to Adam's
// public/data/v1/npc/garments/ unless --out names another folder (then ATTRIBUTION.md is left alone).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { context, P, RD } from './import_ctx.mjs';
import { qa } from './import_qa.mjs';
import { pack, GARMENTS } from './import_pack.mjs';

const BAND_ORDER = ['infant', 'child', 'teen', 'adult'];

/** the arguments: { file, flags } */
export function parseArgs(argv) {
  const flags = {}, rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { rest.push(a); continue; }
    const k = a.slice(2);
    if (['force-with-report', 'tucked', 'no-pack', 'quiet'].includes(k)) flags[k] = true;
    else flags[k] = argv[++i];
  }
  return { file: rest[0], flags };
}

/** the files beside a model the readers may want (its .mtl, textures, a .mhclo), by name */
function beside(file) {
  const dir = dirname(file), out = {};
  for (const f of readdirSync(dir)) {
    // the file itself, and macOS's AppleDouble sidecars (._name: resource forks, not the files)
    if (f === basename(file) || f.startsWith('._')) continue;
    const e = extname(f).toLowerCase();
    if (['.mtl', '.mhmat', '.png', '.jpg', '.jpeg', '.webp', '.mhclo', '.bin', '.ktx2'].includes(e)) out[f] = new Uint8Array(readFileSync(`${dir}/${f}`));
  }
  return out;
}

/** a garment file imported, QA'd and (unless `noPack`) packed. Returns { imported, report, packed } */
export function importFile(file, o, { progress, pictures, root, noPack, noQa, known } = {}) {
  const bytes = new Uint8Array(readFileSync(file));
  const isZip = extname(file).toLowerCase() === '.zip';
  const read = RD.readModel(basename(file), bytes, isZip ? {} : beside(file), o.member);
  const model = o.part || o.pick !== undefined ? RD.pick(read.model, { part: o.part, pick: o.pick, gap: o.gap }) : read.model;
  const bands = o.bands;
  // authored on the youngest band it is for unless it says: the reference it was made on
  const band = o.band ?? [...bands].sort((a, b) => BAND_ORDER.indexOf(b) - BAND_ORDER.indexOf(a))[0];
  const ctx = context(band, progress);
  // a MakeHuman asset (a .mhclo beside it) is in MakeHuman's own frame: decimetres, lifted (ADR-0024)
  const mhclo = Object.keys(isZip ? {} : beside(file)).find((f) => f.toLowerCase().endsWith('.mhclo'));
  const opts = { ...o, frame: o.frame ?? (read.files.some((f) => f.toLowerCase().endsWith('.mhclo')) ? 'makehuman' : undefined),
    mhclo: o.mhclo ?? (mhclo ? readFileSync(`${dirname(file)}/${mhclo}`, 'utf8') : undefined) };
  const imported = P.importGarment(model, opts, ctx);
  // (`noQa`: the library's quick pack, the QA's status as last measured (`known`) or unchecked: library.mjs)
  const report = noQa ? { id: imported.manifest.id, name: imported.manifest.name, status: known ?? 'unchecked', issues: imported.report.issues, import: imported.report, note: 'not tried on here: the status is the last QA run\'s (docs/adam/wardrobe/phase-h/check.json), or unchecked' } : qa(imported, { pictures, band });
  const packed = noPack ? null : pack(imported, report, { root: root ?? GARMENTS, force: o.force || noQa, attribution: !root });
  return { imported, report, packed };
}

const slug = (s) => s.toLowerCase().replace(/\.[a-z0-9]+$/, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function main() {
  const { file, flags } = parseArgs(process.argv.slice(2));
  if (!file || !existsSync(file)) { console.error('usage: node tools/human/wardrobe/import.mjs <file> --category <c> --bands <b,...> --template <t> --licence <l> --author <a> [...]'); process.exit(2); }
  const name = flags.name ?? basename(file).replace(/\.[^.]+$/, '');
  const o = {
    category: flags.category, bands: (flags.bands ?? 'adult').split(','), layer: flags.layer, template: flags.template ?? 'regular',
    id: flags.id ?? `imported/${slug(name)}`, name, licence: flags.licence ?? '', author: flags.author ?? '', source: flags.source ?? basename(file), url: flags.url,
    align: flags.align ?? 'auto', unit: flags.unit ? +flags.unit : undefined, member: flags.member, defaultTucked: !!flags.tucked,
    toeStiffness: flags['toe-stiffness'] ? +flags['toe-stiffness'] : undefined, force: !!flags['force-with-report'],
    part: flags.part, pick: flags.pick !== undefined ? +flags.pick : undefined, gap: flags.gap !== undefined ? +flags.gap : undefined,
    up: flags.up, yawDeg: flags.yaw !== undefined ? +flags.yaw : undefined, pushOut: flags['push-out'],
  };
  if (o.pushOut && !['auto', 'none'].includes(o.pushOut)) { console.error('--push-out auto|none'); process.exit(2); }
  let last = '';
  const progress = flags.quiet ? undefined : (p) => { const s = `${p.stage}${p.note ? ` (${p.note})` : ''}`; if (s !== last) { last = s; console.log(`  ${p.stage.padEnd(11)} ${p.note ?? ''}`); } };
  const out = flags.out ? resolve(flags.out) : undefined;
  const pictures = flags.pictures ? resolve(flags.pictures) : out ? `${out}/${o.id}` : undefined;
  try {
    const { report, packed } = importFile(resolve(file), o, { progress, pictures, root: out, noPack: !!flags['no-pack'] });
    console.log(`\n${report.status.toUpperCase()}: ${report.name} (${report.category})`);
    for (const i of report.issues) console.log(`  ${i.level}: ${i.message}`);
    if (packed) console.log(`packed into ${packed.dir}: ${packed.files.join(', ')}`);
    if (pictures) console.log(`the report and pictures: ${pictures}`);
    process.exit(report.status === 'fail' && !o.force ? 1 : 0);
  } catch (e) {
    console.error(`refused: ${e.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
