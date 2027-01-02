// What is in the site, in the order of its list. A page's text comes from one of these: `from`, a file (for what the app shows too it is the
// app's own, in public/clay, so the two cannot disagree); or `make`, which reads the code (lib/reference.mjs, lib/news.mjs).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { everyKey, hostCommands, nativeCalls, pluginCalls, scriptCalls } from './lib/reference.mjs';

export const SITE = { name: 'Clay', address: 'https://clay.bargestudios.com', code: 'https://github.com/bargestd/clay' };
const own = (id, title, about) => ({ id, title, about, from: `website/pages/docs/${id}.md` });
/** the editor's help is a list of its own, which the app's Help reads too */
const ALL = JSON.parse(readFileSync(join(import.meta.dirname, '../public/clay/help/index.json'), 'utf8')).map((h) => ({ ...h, from: `public/clay/help/${h.id}.md` })), HELP = ALL.filter((h) => h.id !== 'together');
export const DOCS = [
  { title: 'Start', pages: [own('first-project', 'Your first project'), own('install', 'Install Clay'), own('words', 'Words used here')] },
  { title: 'The editor', pages: [...HELP, { id: 'every-key', title: 'Every key', make: everyKey }] },
  { title: 'Make it do things', pages: [{ id: 'scripts', title: 'Scripts', from: 'public/clay/scripts.md' }, { id: 'plugins', title: 'Plugins', from: 'public/clay/plugins.md' }] },
  { title: 'Work together', pages: [ALL.find((h) => h.id === 'together'), own('one-machine', 'A team on one machine'), own('own-server', 'A company’s own server')] },
  { title: 'Reference', pages: [{ id: 'script-calls', title: 'Script calls', make: scriptCalls }, { id: 'native-calls', title: 'Rust, Zig and C++ calls', make: nativeCalls }, { id: 'plugin-calls', title: 'Plugin calls', make: pluginCalls }, { id: 'clay-host', title: 'clay-host commands', make: hostCommands }] },
];
