// The fish kit's swimming shader copied out of its own file, to the byte, as the page loads it: src/render/seaLife/vendor/fishKitSwim.ts
// (its two texts, with the few numbers its file writes into them put in). What we need round it is in src/render/seaLife/kitFish.ts; the
// copy is not edited, it is made again:
//   node tools/fish/swim.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { ROOT } from './mesh.mjs';

const kit = readFileSync(`${ROOT}models/fish-kit/fish-kit.js`, 'utf8'), out = `${ROOT}src/render/seaLife/vendor/fishKitSwim.ts`;
/** a `var NAME = ...;` of the kit's file that begins a line and ends one */
const text = (name, end) => { const a = kit.indexOf(`\nvar ${name} = `) + 1; if (!a) throw new Error(name); const b = kit.indexOf(end, a); if (b < 0) throw new Error(`${name}'s end`); return kit.slice(a, b + end.length); };
const parts = [text('LEG', '\n};'), text('glf', ';\n'), text('glv3', ';\n'), text('SWIM_HEAD', '\n`;'), text('SWIM_BODY', '\n`;')];
// (numbers, two one-line functions and two texts: looked at before it is run)
if (/\b(import|require|process|fetch|eval|Function|globalThis|window|document)\b/.test(parts.join('\n'))) throw new Error('more than numbers and texts in it');
const { head, body } = new Function(`"use strict";${parts.join('\n')}\nreturn { head: SWIM_HEAD, body: SWIM_BODY };`)();
if (/[`\\]|\$\{/.test(head + body)) throw new Error('a character that would need care');
const file = `// The swimming of the fish kit's fish (fish-kit.js SWIM_HEAD and SWIM_BODY; CC0 1.0), to the byte: tools/fish/swim.mjs copies it.\n// Not to be edited: what the game adds round it is in ../kitFish.ts\nexport const SWIM_HEAD = \`${head}\`;\nexport const SWIM_BODY = \`${body}\`;\n`;
if (process.argv.includes('--check')) { const same = readFileSync(out, 'utf8') === file; console.log(same ? 'the copy is the kit\'s, to the byte' : 'THE COPY DIFFERS'); process.exit(same ? 0 : 1); }
writeFileSync(out, file);
console.log(`${out.slice(ROOT.length)}: ${head.length} + ${body.length} characters`);
