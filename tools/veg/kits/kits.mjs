// The palms' kits (tools/veg/kits/palmkit.py: each one's pictures and numbers, taken from a downloaded model) as the
// tree bake reads them: wasm/accra-trees treebake's `<in dir>/kits/<name>/` of raw bytes and kit.txt.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
/** each kept palm's kit (tools/veg/plants/kinds.json keep: its id) */
export const PALM_KITS = { palm: 'coconut', royal: 'royal' };

/** the kits named put into `<dir>/kits/<name>/`: block_col/nrm.rgba (512 px tall, 1024 or more wide: `kitBlocks`),
 *  bark_col/nrm.rgba (512 x 512), bark2_col/nrm.rgba where the kit has a second bark (`kitBark2`), kit.txt */
export function prepareKits(dir, names) {
  for (const name of names) {
    const src = join(HERE, name);
    if (!existsSync(join(src, 'kit.txt'))) throw new Error(`no kit ${name}: uv run --no-project --with numpy --with pillow python -I tools/veg/kits/palmkit.py ${name}`);
    mkdirSync(join(dir, 'kits', name), { recursive: true });
    copyFileSync(join(src, 'kit.txt'), join(dir, 'kits', name, 'kit.txt'));
  }
  const py = `
import sys, os
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
for name in sys.argv[3:]:
    for f in ('block_col', 'block_nrm', 'bark_col', 'bark_nrm', 'bark2_col', 'bark2_nrm'):
        if f.startswith('bark2') and not os.path.exists(os.path.join(src, name, f + '.png')): continue
        open(os.path.join(dst, 'kits', name, f + '.rgba'), 'wb').write(Image.open(os.path.join(src, name, f + '.png')).convert('RGBA').tobytes())
`;
  execFileSync('uv', ['run', '--no-project', '--with', 'pillow>=11.3', 'python', '-I', '-c', py, HERE, dir, ...names], { stdio: 'inherit' });
}

/** how many atlas blocks of 512 px a kit's picture spans side by side (its PNG's width over 512: the IHDR's) */
export const kitBlocks = (name) => readFileSync(join(HERE, name, 'block_col.png')).readUInt32BE(16) / 512;

/** a kit's second bark (Kobina, 12 Dec 2026: "use the coconut palm pack's bark as a bark variation our coconut so we have
 *  2 kinds of barks"): null where it has none, else the scale its picture is read at up the stem (kit.txt \`bark2\`: its
 *  picture covers more of the stem up than round it, palmkit.py) */
export function kitBark2(name) {
  const m = readFileSync(join(HERE, name, 'kit.txt'), 'utf8').match(/^bark2 (\S+)/m);
  return m && existsSync(join(HERE, name, 'bark2_col.png')) ? { vscale: +m[1] } : null;
}

/** a kit's leaves' mean colour (linear), over its live fronds */
export const kitLeaf = (name) => readFileSync(join(HERE, name, 'kit.txt'), 'utf8').match(/^leaf (.+)$/m)[1].trim().split(/\s+/).map(Number);

/** a palm's options for the bake's models.txt line after `palm` (wasm/accra-trees palm.rs `O_*`): its playground preset
 *  (tools/veg/plants/palms/<kit>.json, tools/veg/palmopts.ts), none where it has none (the palm as grown before it had
 *  options, the same bytes as its preset at its defaults) */
export async function palmOpts(id) {
  const file = join(HERE, '../plants/palms', `${PALM_KITS[id]}.json`);
  if (!existsSync(file)) return [];
  const { palmFlat } = await import('../palmopts.ts');
  return Array.from(palmFlat(JSON.parse(readFileSync(file, 'utf8'))));
}
