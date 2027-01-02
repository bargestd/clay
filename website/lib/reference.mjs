// The Reference pages, as Markdown, made from the files Clay itself reads: public/clay/script.d.ts, plugin.d.ts, clay.rs, clay.zig, clay.hpp,
// wasm/clay-host/src/main.rs and the editor's table of keys. Only the lines that lead into a part are written here. Each of them stops the
// build when the code has something it does not know, so a page can be wrong only where the code's own words are.
import { calls, fields, typescript } from './declared.mjs';
import { CITY_ACTIONS, DOC_ACTIONS, EVERYWHERE, FIXED } from '../../src/editor/frame/keyTable.ts';

const cap = (s) => s.replace(/^[a-z](?=[a-z]*[ ,:'])/, (c) => c.toUpperCase()), stop = (s) => (!s || /[.:!?]$/.test(s) ? s : `${s}.`), code = (s) => `\`${s}\``;
const cell = (s) => s.replace(/\|/g, '\\|'), fence = (l, s) => `\`\`\`${l}\n${s}\n\`\`\``;
/** a note's own words, ready to read: what it needs and how settled it is taken out and said apart */
function told(doc) {
  const how = /\((stable|trial)\)/.exec(doc)?.[1], needs = [...doc.matchAll(/Needs (\w+:\w+)/g)].map((m) => m[1]), colon = doc.replace(/\s*\((stable|trial)\)\.?/g, '').replace(/\.?\s*Needs \w+:\w+\.?/g, '.').replace(/(?<!\.)\.\s+\.(?!\.)/g, '.').replace(/([^.])\.\.(?!\.)/g, '$1.').trim();
  const t = stop(cap(colon.replace(/^\./, ''))).replace(/(^|[\s(,])('#rrggbb'|'[a-z]+'|"\d+,\d+"|\.glb)(?=[\s,.:;)]|$)/g, (_, a, b) => `${a}${code(b)}`).replace(/\b(plugin\.json)\b/g, code('$1'));
  return [t, needs.length ? `Needs ${needs.map(code).join(' and ')}.` : '', how === 'trial' ? '*On trial: it may still change.*' : how ? '*Stable through every version 1.*' : ''].filter(Boolean).join(' ');
}
/** what is said once for two that stand one after the other in the file */
const WITH = { load: 'save', lights: 'light', thing: 'things', pick: 'picked' };
const undent = (s) => { const l = s.split('\n'), n = Math.min(...l.slice(1).filter((x) => x.trim()).map((x) => x.length - x.trimStart().length), 99); return l.map((x, i) => (i && n < 99 ? x.slice(Math.max(0, n - (/^[)}\]]/.test(x.trim()) ? 0 : 0))) : x)).join('\n'); };

function members(list, name) {
  const plain = [], called = [], out = [];
  for (const m of list) {
    if (m.members) { called.push([m]); continue; }
    if (m.call) { const b = called.at(-1), last = b?.at(-1); if (last && !last.members && (last.name === m.name || (!m.doc && WITH[m.name] === last.name))) b.push(m); else called.push([m]); continue; }
    const b = plain.at(-1); if (b && !m.doc && b[0].type === m.type && / and |, /.test(b[0].doc)) b.push(m); else plain.push([m]);
  }
  if (plain.length) out.push(`| ${name === 'Happens' ? 'Event' : 'Name'} | ${name === 'Happens' ? 'What it is told' : 'Holds'} | |\n|---|---|---|\n${plain.map((b) => `| ${b.map((m) => code(m.name + (m.maybe ? '?' : ''))).join(', ')} | ${cell(code(b[0].type.replace(/\breadonly /g, '')))} | ${cell([told(b[0].doc), b[0].still ? 'Written with `static`.' : '', b[0].fixed && name === 'Thing' ? 'Read only.' : ''].filter(Boolean).join(' '))} |`).join('\n')}`);
  const pre = { Script: 'this.', World: 'world.', Thing: 'thing.', Light: 'light.', Block: 'block.', Area: 'area.', prop: 'prop.', Clay: 'clay.', Edit: 'w.' }[name] ?? '';
  for (const b of called) {
    if (b[0].members) { const g = b[0]; out.push(...(g.doc ? [`### clay.${g.name}\n\n${told(g.doc)}`] : [])); for (const x of bunch(g.members)) out.push(entry(x, `clay.${g.name}.`)); } else out.push(entry(b, pre));
  }
  return out.join('\n\n');
}
const bunch = (l) => l.reduce((o, m) => { const last = o.at(-1)?.at(-1); if (last && !m.doc && (last.name === m.name || WITH[m.name] === last.name)) o.at(-1).push(m); else o.push([m]); return o; }, []);
const entry = (b, pre) => `### ${[...new Set(b.map((m) => `${pre}${m.name}`))].join(', ')}\n\n${fence('ts', b.map((m) => undent(m.text)).join('\n'))}${b.some((m) => m.doc) ? `\n\n${b.filter((m) => m.doc).map((m) => told(m.doc)).join(' ')}` : ''}`;

function declared(file, titles, lead) {
  const all = typescript(file), out = [], fold = new Set(Object.keys(lead.folded ?? {}));
  for (const k of [...Object.keys(titles), ...fold]) if (!all.some((d) => d.name === k)) throw new Error(`${k} is no longer in the file: website/lib/reference.mjs`);
  for (const d of all) {
    if (fold.has(d.name)) continue;
    const t = titles[d.name] ?? d.name, extra = lead.extra?.[d.name];
    out.push(`## ${t}`); if (d.doc) out.push(told(d.doc)); if (extra) out.push(extra);
    if (d.members) out.push(members(d.members, d.name)); else if (d.kind !== 'const' || !d.members) out.push(fence('ts', d.text.replace(/^export /, '')));
  }
  for (const [k, where] of Object.entries(lead.folded ?? {})) { const d = all.find((x) => x.name === k), i = out.indexOf(`## ${titles[where] ?? where}`); out.splice(i + 2, 0, `Each takes these as well:\n\n${members(d.members, k)}`); }
  return out.join('\n\n');
}

export const scriptCalls = (read) => `# Script calls

Everything a script in JavaScript can use. This page is made from the same file Clay's own code editor reads, so it says what this version does. To learn how scripts work, start with the [guide](/docs/scripts/). For Rust, Zig and C++ there is [a page of their own](/docs/native-calls/).

A script begins by asking for what it uses:

\`\`\`js
import { Script, onBlock, onGame, onArea, prop } from 'clay/script';
\`\`\`

${declared(read('public/clay/script.d.ts'), { Happens: 'Events' }, { folded: { About: 'prop' }, extra: {
    World: 'A script has it as `this.world`.', Thing: '', Light: 'One of a thing\'s `lights`, or found with `world.light`.', Block: 'What a script made with `onBlock` is given.', Prop: 'What each of the calls below gives. There is no need to write one by hand.' } })}
`;

export const pluginCalls = (read) => `# Plugin calls

Everything a plugin can use. Its \`main.js\` gives one function, and is handed all of this as \`clay\`. This page is made from the same file Clay shows beside your code. To learn how plugins work, start with the [guide](/docs/plugins/).

Calls that give a \`Promise\` can be waited for with \`await\`. In places, x is metres east of the middle of the world, y metres north, and z metres above the ground. A call that needs a permission is refused until \`plugin.json\` asks for it and somebody in the project allows it.

${declared(read('public/clay/plugin.d.ts'), {}, { extra: { Clay: '', Point: 'A place on the ground.', Importer: 'What `clay.importers.add` takes.', Edit: 'What `clay.world.edit` hands you as `w`.' } })}
`;

/** the same calls in three languages, side by side */
export function nativeCalls(read) {
  const rs = read('public/clay/clay.rs'), zig = read('public/clay/clay.zig'), cpp = read('public/clay/clay.hpp'), L = ['Rust', 'Zig', 'C++'];
  const three = (a, b, c) => [calls(rs, 'rust', a), calls(zig, 'zig', b), calls(cpp, 'cpp', c)];
  const rows = (x, pre, same = {}, notes = {}) => [...x[0].keys()].filter((k) => same[k] !== null).map((k) => {
    const names = [k, ...(same[k] ?? [k, k])], got = names.map((n, i) => x[i].get(n)); if (got.some((g) => !g)) throw new Error(`${k} is not in every language: ${L.filter((_, i) => !got[i]).join(', ')}`);
    const doc = got.map((g) => g.doc).find(Boolean) ?? notes[k] ?? ''; if (!doc && !(k in notes)) throw new Error(`nothing says what ${k} is`);
    return `### ${pre}${k}\n\n${told(doc)}\n\n| | |\n|---|---|\n${got.map((g, i) => `| ${L[i]} | ${cell(code(g.text))} |`).join('\n')}`;
  }).join('\n\n');
  const me = three('impl Me {', 'pub const Me = struct {', 'class Me {'), things = three('impl Things {', 'pub const Things = struct {', 'struct Things {'), prop = three('impl Prop {', 'pub const Prop = struct {', 'struct Prop {');
  for (const [i, l] of L.entries()) for (const k of me[i].keys()) if (!me[0].has(k)) throw new Error(`${l} has ${k}, which Rust has not`);
  const script = calls(rs, 'rust', 'pub trait Script'), made = calls(cpp, 'cpp', 'struct Script {'), zigs = [...(/^\/\/\/ at the end of the file[\s\S]*?(?=^pub fn script)/m.exec(zig)?.[0] ?? '').matchAll(/^\/\/\/ {5}(pub (?:fn|const) (\w+).*?)\s{2,}\/\/|^\/\/\/ {5}(pub (?:fn|const) (\w+).*)$/gm)].map((m) => [m[2] ?? m[4], m[1] ?? m[3]]), inZig = new Map(zigs);
  const life = [...script].map(([k, r]) => { const z = inZig.get(k), c = made.get(k); if (!z || !c) throw new Error(`${k} is not in every language's script`); return `### ${k}\n\n${told(r.doc.replace(/,$/, ''))}\n\n| | |\n|---|---|\n| Rust | ${cell(code(r.text))} |\n| Zig | ${cell(code(z.trim()))} |\n| C++ | ${cell(code(c.text))} |`; }).join('\n\n');
  const free = (k) => { const r = new RegExp(`^pub (fn ${k}\\(.*?\\) -> Prop)`, 'm').exec(rs)?.[1], z = new RegExp(`^pub (fn ${k}\\(.*?\\) Prop)`, 'm').exec(zig)?.[1], c = new RegExp(`^inline (Prop ${k}\\(.*?\\)) \\{`, 'm').exec(cpp)?.[1]; if (!r || !z || !c) throw new Error(`prop ${k} is not in every language`); return [r, z, c]; };
  const kinds = [...rs.matchAll(/^pub fn (\w+)\(.*?\) -> Prop/gm)].map((m) => m[1]), say = { number: 'A number, with a slider where it has a range', text: 'Words', yes: 'A switch', color: 'A colour, written `#rrggbb`', choice: 'One of a list' };
  const wide = fields(rs, 'pub struct Place');
  return `# Rust, Zig and C++ calls

Scripts in these three languages have the same calls, written each language's own way. This page is made from the files a script uses: \`clay.rs\`, \`clay.zig\` and \`clay.hpp\`. Whole scripts to start from are in the [guide](/docs/scripts/#in-rust-zig-or-c-for-heavy-work).

| | A script begins with | and ends with |
|---|---|---|
| Rust | \`use clay::*;\` | \`script!(Spin);\` |
| Zig | \`const clay = @import("clay");\` | \`comptime { clay.script(Spin); }\` |
| C++ | \`#include "clay.hpp"\` | \`CLAY_SCRIPT(Spin);\` |

For a block, an area or the whole game the last line says so instead: \`block!\`, \`area!\` or \`game!\` in Rust, \`clay.block\`, \`clay.area\` or \`clay.game\` in Zig, \`CLAY_BLOCK\`, \`CLAY_AREA\` or \`CLAY_GAME\` in C++.

## The script itself

Write those that are wanted. Only \`start\` has to be there.

${life}

## Me

What a script is given each time: the thing it is on (\`thing\`, a Place), the block or area it is on (\`block\`), what was set for it, and the world.

${rows(me, 'me.', {}, { yes: 'A switch set under Properties' })}

## Place

Where something is, and how. Change the one in \`me.thing\` and the thing moves.

| Name | What it is |
|---|---|
${wide.map((f) => `| ${f.names.map(code).join(', ')} | ${told(f.doc)} |`).join('\n')}

${rows(three('impl Place {', 'pub const Place = extern struct {', 'struct Place {'), 'place.', { distance_to: ['distanceTo', 'distance_to'] })}

## Things

Many things at once. Read them, work on the places in \`at\`, and write them back.

${rows(things, 'things.', { len: ['len', 'size'], is_empty: null }, { len: 'How many there are', read: 'Brings \`at\` up to date with the world', write: 'Puts what is in \`at\` into the world' })}

## What can be set

${kinds.map((k) => { if (!say[k]) throw new Error(`no words for prop ${k}`); const f = free(k); return `### ${k}\n\n${stop(say[k])}\n\n| | |\n|---|---|\n${f.map((t, i) => `| ${L[i]} | ${cell(code(t))} |`).join('\n')}`; }).join('\n\n')}

### More about one

Each of these is added after it with a dot, as in \`number("speed", 2.0).range(0.0, 9.0).unit("m")\`: ${[...prop[0].keys()].map((k) => { if (!prop[1].has(k) || !prop[2].has(k)) throw new Error(`prop's ${k} is not in every language`); return code(k); }).join(', ')}.

## Console and stopping

| | A line in the Console | Stop, and say why |
|---|---|---|
| Rust | \`log!("{} birds", n)\` | \`panic!("no birds")\` |
| Zig | \`clay.log("{d} birds", .{n})\` | \`clay.stop("no birds", .{})\` |
| C++ | \`clay::print(n, " birds")\` | \`clay::fail("no birds")\` |
`; }

/** clay-host's options. What each is for is said here; which there are is read from the code, and the two have to agree */
const HOST = {
  root: ['<folder>', 'Where Clay\'s own files are: the code you built it from. The folder you start it in, if you say nothing.'],
  projects: ['<folder>', 'Where projects are kept. `projects` in the root, if you say nothing.'],
  port: ['<number>', 'The port on this machine. {port} if you say nothing.'],
  page: ['<folder>', 'The built editor. `dist-editor` in the root, if you say nothing.'],
  player: ['<folder>', 'The built player, which exported games are made with. `dist-player` in the root, if you say nothing.'],
  key: ['<letters and figures>', 'The key in the address it prints, 16 letters and figures or more. A new one each start, if you say nothing.'],
  home: ['<folder>', 'Where this machine\'s own things are kept, such as who was invited. `~/.clay` if you say nothing.'],
  share: ['', 'Other machines can reach it from the start, encrypted, for those who were invited. The same as the switch under **Share**.'],
  far: ['<address:port>', 'At which address other machines reach it. `0.0.0.0:{far}` if you say nothing.'],
  cert: ['<file>', 'A certificate of your own, so that people can come in with their browser. With `--cert-key` and `--name`.'],
  'cert-key': ['<file>', 'The key that goes with the certificate.'],
  name: ['<name>', 'The name the certificate is for, such as `clay.example.com`.'],
  export: ['<a project\'s folder>', 'Makes that project into a game, in its `builds` folder, and does nothing else.'],
  target: ['web, mac or windows', 'What the game is made for. `web` if you say nothing.'],
  start: ['<json>', 'Where the game is looked at from as it opens: `{"x":0,"y":20,"z":60,"yaw":0,"pitch":-0.2}`.'],
  electron: ['<Electron.app>', 'What a Mac game runs in. The one Clay itself was built with, if you say nothing.'],
  shell: ['', 'For the desktop app, which starts it this way: it ends when the app does.'],
  app: ['<Clay.app>', 'For the desktop app: which app to bring up to date.'],
  kind: ['electron or tauri', 'For the desktop app: which of the two it is.'],
};
export function hostCommands(read) {
  const src = read('wasm/clay-host/src/main.rs'), known = /!\[((?:"[\w-]+",? ?)+)\]/.exec(src)?.[1].match(/[\w-]+/g), flags = [...src.matchAll(/\*a != "--(\w+)"/g)].map((m) => m[1]), all = [...known, ...flags], port = /arg\("port"\)\.map_or\(Some\((\d+)\)/.exec(src)?.[1], far = /pub const PORT: u16 = (\d+)/.exec(read('wasm/clay-host/src/far.rs'))?.[1];
  const odd = [...all.filter((k) => !HOST[k]), ...Object.keys(HOST).filter((k) => !all.includes(k))]; if (odd.length || !port || !far) throw new Error(`clay-host and website/lib/reference.mjs do not agree on: ${odd.join(', ') || 'its ports'}`);
  const table = (ks) => `| Option | |\n|---|---|\n${ks.map((k) => `| ${code(`--${k}${HOST[k][0] ? `=${HOST[k][0].startsWith('<') ? HOST[k][0] : `<${HOST[k][0]}>`}` : ''}`)} | ${HOST[k][1].replace('{port}', port).replace('{far}', far)} |`).join('\n')}`;
  const parts = [['Running it', ['root', 'projects', 'page', 'player', 'port', 'key', 'home']], ['Letting others in', ['share', 'far', 'cert', 'cert-key', 'name']], ['Making a game without the editor', ['export', 'target', 'start', 'electron']], ['What the app uses', ['shell', 'app', 'kind']]];
  if (parts.flatMap((p) => p[1]).length !== all.length) throw new Error('an option of clay-host is in no part of its page');
  const lead = { 'Running it': 'Started with nothing, it serves the editor to this machine alone, and prints the address to open.', 'Letting others in': 'How a team uses this is in [A company\'s own server](/docs/own-server/).', 'Making a game without the editor': 'For a machine that builds your game by itself. It prints what it made, or what is wrong:\n\n```bash\nclay-host --export=projects/my-game --target=web\n```', 'What the app uses': 'You never need these. They are here so that the list is whole.' };
  return `# clay-host commands

\`clay-host\` is the part of Clay that keeps projects and serves the editor. The Mac app has it inside and starts it for you. You start it yourself only to run Clay from its code, on a server of your own, or to export games from a script.

It is built from [the code](https://github.com/bargestd/clay) with \`npm run host\`, which also starts it. The program is then at \`wasm/target/native/clay-host\`.

${parts.map(([t, ks]) => `## ${t}\n\n${lead[t]}\n\n${table(ks)}`).join('\n\n')}

An option it does not know stops it, with the list of those it does.
`;
}

const TOOLS = ['select', 'move', 'rotate', 'scale'];
export function everyKey(read) {
  const src = read('src/editor/gizmo.ts'), tools = [...src.matchAll(/\{ id: '(\w+)', label: '([^'(]+) \((\w)\)', key: '\w' \}/g)].filter((m) => TOOLS.includes(m[1])).map((m) => [m[2], m[3], m[1] === 'move' ? 'G' : '']);
  if (tools.length !== 4) throw new Error('the tools are not where they were in gizmo.ts');
  const key = (k) => (k ? k.split(/ (?=.)/).map((x) => `<kbd>${x}</kbd>`).join(' ') : ''), skip = new Set(['sounds', 'soundview', 'smaller', 'bigger']);
  const table = (rows) => `| | Clay | Blender's set |\n|---|---|---|\n${rows.map(([n, k, b]) => `| ${n} | ${key(k) || 'none'} | ${b === undefined || b === k ? '' : key(b) || 'none'} |`).join('\n')}`;
  const acts = (l) => l.filter((a) => !skip.has(a.id)).map((a) => [a.name, a.k, a.b]), fixed = (l) => `| | |\n|---|---|\n${l.filter(([, k]) => k.length).map(([n, k]) => `| ${n} | ${k.map(key).join(' ')} |`).join('\n')}`;
  const groups = (l) => { const g = new Map(); for (const a of l) g.set(a.group, [...(g.get(a.group) ?? []).filter((x) => x.id !== a.id), a]); return [...g].map(([t, a]) => `### ${t}\n\n${table(acts(a))}`).join('\n\n'); };
  return `# Every key

Every key Clay's editor comes with. Change any of them in **Settings ▸ Keymap** (<kbd>⌘,</kbd>). There you can also pick Blender's set, and save your keys to a file to take to another machine. This page is made from the editor's own table.

On Windows and Linux, press <kbd>Ctrl</kbd> where it says ⌘. <kbd>⇧</kbd> is Shift and <kbd>⌥</kbd> is Option, or Alt.

## Everywhere

${table([...acts(EVERYWHERE), ...FIXED.all.map(([n, k]) => [n, k.join(' ')])])}

## In the world

${table([...tools, ...acts(CITY_ACTIONS)])}

These stay as they are:

${fixed(FIXED.world)}

## In the model editor

${groups(DOC_ACTIONS.model)}

These stay as they are:

${fixed(FIXED.model)}

## In Blocks

${table(acts(DOC_ACTIONS.blocks))}
`;
}
