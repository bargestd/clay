// The folders' icons for the editor's trees (src/editor/code/icons/folders.json), out of Atom Material Icons (MIT; src/editor/code/icons/README.md): each folder shut and
// open, and the names each is for. Run once, when that set is taken anew:
//   node tools/editor/foldericons.mjs <the unpacked a-file-icon-idea jar>
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const from = process.argv[2], out = new URL('../../src/editor/code/icons/folders.json', import.meta.url);
if (!from) throw new Error('say where the set is unpacked');
/** what is drawn inside the svg, and its box */
const inside = (s) => { const m = /<svg([^>]*)>([\s\S]*)<\/svg>/.exec(s); if (!m) return null; const at = (k) => new RegExp(` ${k}="([^"]+)"`).exec(m[1])?.[1]; return { box: at('viewBox') ?? '0 0 24 24', rule: at('fill-rule'), fill: at('fill'), in: m[2].replace(/ data-[\w-]+="[^"]*"/g, '').replace(/>\s+</g, '><').trim() }; };
const read = async (dir) => Object.fromEntries((await Promise.all((await readdir(join(from, 'assets/icons', dir))).filter((f) => f.endsWith('.svg')).map(async (f) => [f.slice(0, -4), inside(await readFile(join(from, 'assets/icons', dir, f), 'utf8'))]))).filter((x) => x[1]?.in));
const shut = await read('folders'), open = await read('foldersOpen'), xml = await readFile(join(from, 'iconGenerator/folder_associations.xml'), 'utf8');
const names = {}, bad = [];
// (the names it lists, and not its patterns: a project's folders are small letters, figures and dashes)
const l = [...xml.matchAll(/<regex([\s\S]*?)\/?>/g)].map((m) => { const at = (k) => new RegExp(`\\b${k}="([^"]*)"`).exec(m[1])?.[1] ?? ''; return { icon: at('icon').split('/').pop().replace(/\.svg$/, ''), names: at('folderNames').split(','), first: Number(at('priority')) || 0 }; }).sort((a, b) => b.first - a.first);
for (const r of l) { if (!shut[r.icon] || !open[r.icon]) { bad.push(r.icon); continue; } for (const n of r.names) { const k = n.trim().toLowerCase().replace(/^[._]+/, '').replace(/[_\s]+/g, '-'); if (/^[a-z0-9][a-z0-9-]*$/.test(k)) names[k] ??= r.icon; } }
const used = new Set([...Object.values(names), 'folder']), icons = {};
for (const k of [...used].sort()) icons[k] = [shut[k], open[k]].map((s) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${s.box}"${s.rule ? ` fill-rule="${s.rule}"` : ''}${s.fill ? ` fill="${s.fill}"` : ''}>${s.in}</svg>`);
await writeFile(out, `${JSON.stringify({ names: Object.fromEntries(Object.entries(names).sort()), icons })}\n`);
console.log(`${Object.keys(icons).length} folders for ${Object.keys(names).length} names${bad.length ? `; none drawn for ${bad.join(', ')}` : ''}`);
