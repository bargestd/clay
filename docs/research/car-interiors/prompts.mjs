// Writes cowork-run.md: every picture of the twenty insides (page/designs.js) as a ready prompt, for Kobina to run in
// Claude Cowork, where Higgsfield's free Nano Banana 3 is allowed (it is refused from Claude Code).
//   node docs/research/car-interiors/prompts.mjs
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url)), W = {};
vm.runInNewContext(await readFile(join(HERE, 'page/designs.js'), 'utf8'), { window: W });
const { DESIGNS, VIEWS } = W;
const BIG = new Set(['trotro', 'truck', 'bus']);
// (what looks fake, from reports/real.md section 4: pure black, a dash that stops short of the doors, one gloss for everything)
const NO = 'No words, letters, logos or badges anywhere; screens show only simple glowing shapes.';
const BLANK = 'No words, letters, numbers, symbols, logos or badges anywhere; every screen, dial and button is blank. Black parts are dark grey, never pure black.';
const FLAT = 'Shown flat like a scan for a texture: dead straight on, no perspective, soft even light, no shadows, no bright reflections, no darkening towards the edges, only the true colour of each material, the part filling the picture on a plain light grey background.';
const SAME = (d) => `The same ${d.what} as in the reference picture, with exactly the same materials, colours and shapes.`;
const TEXT = {
  cabin: (d) => `Interior design picture of a modern ${d.what}, an original design that belongs to no real brand. Seen from ${BIG.has(d.type) ? 'just behind the front seats' : 'the middle of the back seat'}, level, looking straight forward: the whole dashboard, the steering wheel on the left, the front seats, the tops of both doors and the front of the roof are all in the picture. Nobody inside. ${d.type === 'bus' ? '' : 'The front seats stand complete, their full backs and headrests seen from behind at the lower left and lower right, nearest to the viewer. '}Every shape is this design\'s own and none is taken from a vehicle on sale. The dashboard: ${d.dash}. The middle of the steering wheel is one smooth plain pad without a ring or plate. The seats: ${d.seats}. The roof: ${d.roof}. Colours: ${d.pal.map(([n, c]) => `${n} ${c}`).join(', ')}. The line of the dashboard runs on into the doors. Real materials with fine grain, small neat stitching and thin panel gaps, cloth, plastic, leather and metal each with their own shine; black parts are dark grey, never pure black; bright soft daylight, plain pale sky outside. ${NO}`,
  saloon: (d) => `${SAME(d)} The passengers' part, seen from just behind the driver, level, looking straight back to the rear window: ${d.saloon}. The roof: ${d.roof}. Nobody inside. Bright soft daylight. ${NO}`,
  dash: (d) => `${SAME(d)} One sheet with three things apart from each other. Across the top, full width: the dashboard alone from the front, with the steering wheel taken off so that nothing covers it: ${d.dash.split('; ')[0]}. Below on the left: the steering wheel alone, straight on. Below on the right: the ${BIG.has(d.type) ? "gear selector and switch panel beside the driver" : 'console between the front seats'}, from straight above. ${FLAT} ${BLANK}`,
  door: (d) => `${SAME(d)} ${['trotro', 'bus'].includes(d.type) ? "The passengers' door, shut, seen from inside, the front of the vehicle to the left" : "The driver's door, shut, seen from inside, the front of the car to the right"}: ${d.door}. The whole door is in the picture, window included. ${FLAT} ${BLANK}`,
  seats: (d) => `${SAME(d)} The seats: ${d.seats}. Four views apart from each other in two rows of two: ${d.type === 'trotro' || d.type === 'bus' ? 'a pair of passenger seats from the front, the same pair from the side, the same pair from the back, and the driver seat from the front' : d.id === 'C1' ? 'the driver seat from the front, from the side and from the back, and the double bench from the front' : d.id === 'C2' ? 'the driver seat from the front, from the side and from the back, and the bunk from the front' : 'one front seat from the front, from the side and from the back, and the rear seats from the front'}. ${FLAT} ${BLANK}`,
  roof: (d) => `${SAME(d)} The whole roof lining, seen from straight below looking up, the front at the top of the picture: ${d.roof}. ${FLAT} ${BLANK}`,
  boot: (d) => `${SAME(d)} ${d.boot[0].toUpperCase()}${d.boot.slice(1)}. ${d.id.startsWith('B') || d.id === 'C2' ? 'Seen straight on.' : 'Everything open, seen from behind at chest height, straight on and looking slightly down.'} Bright soft even light, every surface clear, no hard shadows. ${BLANK}`,
  bonnet: (d) => `${SAME(d)} ${d.bonnet[0].toUpperCase()}${d.bonnet.slice(1)}. ${BIG.has(d.type) && !d.bonnet.includes('van') ? 'Seen straight on.' : 'The bonnet is open and out of the picture; seen from straight above, the front of the vehicle at the bottom of the picture, the whole bay from wing to wing.'} Real, detailed and used with care. Coloured caps and hoses, with dark gaps between the parts. Bright soft even light, no hard shadows. ${BLANK}`,
};
const jobs = [];
const add = (d, v) => jobs.push({ file: `${d.id}-${v}`, ratio: VIEWS.find((x) => x[0] === v)[1], ref: v === 'cabin' ? null : `${d.id}-cabin`, prompt: TEXT[v](d) });
for (const d of DESIGNS) add(d, 'cabin');
for (const d of DESIGNS) for (const [v] of VIEWS) if (v !== 'cabin' && (v !== 'saloon' || d.saloon)) add(d, v);
const md = `# Pictures for the car interiors: what to do

You are running this for the owner of this folder. Make the ${jobs.length} pictures listed below with the **Higgsfield MCP** connector. They have an
unlimited allowance for Nano Banana 3 that works in Claude Cowork and Claude chat. **Nothing here may cost credits.**

## First

1. Make the first picture alone. With \`use_unlim\` it is either free or refused, never charged. If it is refused, stop and tell the owner
   exactly what the message said.
2. Before it and after it call \`balance\`. If the credits went down, stop and say so.
3. If \`jobs.json\` is in this folder, open it: pictures already listed there are done, so skip them.

## Each picture

Call \`generate_image\` (or \`generate_image_batch\` with two requests, never more than two at a time) with:

- \`"model": "nano_banana_3"\`, \`"resolution": "2k"\`, \`"output_format": "png"\`, \`"use_case": "product"\`
- \`"use_unlim": true\`, on every request without exception
- \`"aspect_ratio"\` and \`"prompt"\` exactly as written below: do not shorten or improve the prompt
- where a picture says **Reference**, \`"medias": [{"role": "image_references", "value": "<job id of that picture>"}]\`

Then wait for both with \`jobs_wait\`, write their job ids into \`jobs.json\` in this folder as \`{"H1-cabin": "<job id>", ...}\`, and go on.
There is no need to download the pictures or show them. If you cannot write files here, list the names and job ids in your last message.

## Rules

- **Never use credits.** If a request is refused as not covered, or asks to pay, stop there and say so. Do not send it again without \`use_unlim\`.
- Call \`balance\` again after every twenty pictures. If the credits went down, stop and say so.
- If one picture fails, try it once more; if it fails again, note its name and go on.
- If the service says it is busy, wait and go on. Do not ask between pictures.
- Work in the order below: the ${DESIGNS.length} front views come first, because every other picture uses one of them.
- At the end, say how many were made, which failed, and what \`balance\` says.

## The pictures

${jobs.map((j) => `### ${j.file}\n\nAspect ratio ${j.ratio}${j.ref ? `. **Reference: ${j.ref}**` : ''}\n\n${j.prompt}\n`).join('\n')}`;
await writeFile(join(HERE, 'cowork-run.md'), md);
await writeFile(join(HERE, 'pictures.json'), JSON.stringify(jobs, null, 1));
const n = jobs.map((j) => j.prompt.split(/\s+/).length);
console.log(jobs.length, 'pictures; words a prompt', Math.min(...n), 'to', Math.max(...n), '; all', n.reduce((a, b) => a + b));

// --fix=H3,U2: every view of those designs again, the front view first, as cowork-fix.md
const fix = process.argv.find((a) => a.startsWith('--fix='))?.slice(6).split(',');
if (fix) {
  const again = jobs.filter((j) => fix.includes(j.file.split('-')[0])).sort((a, b) => b.file.endsWith('cabin') - a.file.endsWith('cabin'));
  await writeFile(join(HERE, 'cowork-fix.md'), `# Corrected prompts for ${fix.join(', ')}\n\n${again.length} pictures: every view of these designs again, with new words. Make the front views (cabin) first, then the others with the new front view's job id as\nthe reference. Same rules as before: \`use_unlim\` true on every request, never credits, two at a time, \`balance\` before and after. At the end list every name with its job id.\n\n${again.map((j) => `### ${j.file}\n\nAspect ratio ${j.ratio}${j.ref ? `. **Reference: the new ${j.ref}**` : ''}\n\n${j.prompt}\n`).join('\n')}`);
  console.log('again:', again.map((j) => j.file).join(' '));
}
