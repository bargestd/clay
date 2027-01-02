// A folder of approved songs into the car radio's stations (src/sound/radio/stations.ts): each as a 128 kbit/s stereo MP3 at the beach bars' loudness (-16 LUFS, as
// music.mjs), talk as 64 kbit/s mono, and stations.json, the list the game reads. The folder's files are only read. What to add to public/credits.html and ATTRIBUTION.md is
// printed. Songs made earlier and no longer in the list are named, not deleted.
//   node tools/sound/radio.mjs <folder> [--dry] [--out=<folder>]
// <folder>/sources.json:  [{ "file", "title", "artist", "licence", "link", "station", "jingle"? }]   or   { "stations": [...], "songs": [the same] }
//   `station`: the id or the name of one below, or of one given in "stations": { "id"?, "name", "freq", "style", "colour", "talk"?, "every"? }, which goes over ours.
//   `jingle`: a sting of the station's, played after every `every` songs (4). A song without a licence or a link, or whose licence forbids a changed copy or a sale, is refused.
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { ROOT } from '../lib.mjs';

/** the stations of docs/research/car-radio/candidates.md; names, places on the dial and colours are made up (90.5 is what the dashboards are painted with) */
const OURS = [
  { id: 'highlife', name: 'Highlife', freq: '90.5', style: 'Highlife', colour: '#f2b33d' },
  { id: 'afrobeats', name: 'Afrobeats', freq: '93.1', style: 'Afrobeats and Afropop', colour: '#ff7a59' },
  { id: 'hiplife', name: 'Hiplife', freq: '96.1', style: 'Hiplife and African rap', colour: '#b98cff' },
  { id: 'gospel', name: 'Gospel', freq: '99.3', style: 'Gospel', colour: '#7cc4ff' },
  { id: 'reggae', name: 'Reggae', freq: '103.1', style: 'Reggae and dancehall', colour: '#58c98b' },
  { id: 'jazz', name: 'Jazz & Funk', freq: '106.7', style: 'Jazz and Afro-funk', colour: '#f06f9b' },
  { id: 'talk', name: 'Talk', freq: '101.5', style: 'News and talk', colour: '#9fb4c4', talk: true },
];
const args = process.argv.slice(2), dir = args.find((a) => !a.startsWith('--')), dry = args.includes('--dry'), run = promisify(execFile);
const stop = (...why) => { console.error(why.join('\n')); process.exit(1); };
if (!dir) stop('which folder? node tools/sound/radio.mjs <folder> [--dry] [--out=<folder>]');
const list = join(dir, 'sources.json');
if (!existsSync(list)) stop(`${list} is not there`);
const out = resolve(args.find((a) => a.startsWith('--out='))?.slice(6) ?? join(ROOT, 'public/data/v1/sound/music'));
const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const src = JSON.parse(readFileSync(list, 'utf8')), songs = Array.isArray(src) ? src : src.songs ?? [], stations = new Map(OURS.map((s) => [s.id, s]));
for (const s of src.stations ?? []) { const id = s.id ?? plain(s.name); stations.set(id, { ...stations.get(id), ...s, id }); }
const stationOf = (n) => stations.get(n) ?? [...stations.values()].find((s) => s.name.toLowerCase() === String(n).toLowerCase() || s.style?.toLowerCase() === String(n).toLowerCase());

const wrong = [], used = new Set(), todo = [];
for (const [k, s] of songs.entries()) {
  const at = `${k + 1}. ${s.title ?? s.file ?? '?'}`, st = stationOf(s.station), lic = String(s.licence ?? '').trim();
  for (const f of ['file', 'title', 'licence', 'link', 'station']) if (!String(s[f] ?? '').trim()) wrong.push(`${at}: no ${f}`);
  if (s.file && !existsSync(join(dir, s.file))) wrong.push(`${at}: ${s.file} is not in the folder`);
  if (s.station && !st) wrong.push(`${at}: no station "${s.station}"`);
  if (/\b(NC|ND)\b|non.?commercial|no.?deriv/i.test(lic)) wrong.push(`${at}: ${lic} does not allow a sale or a changed copy, and levelling changes it`);
  if (!s.artist && !/CC0|public domain/i.test(lic) && !s.jingle) wrong.push(`${at}: ${lic} asks for the artist's name`);
  if (!st || !s.file) continue;
  let id = `${st.id}-${plain(s.title ?? s.file)}`; while (used.has(id)) id += '-2'; used.add(id);
  todo.push({ ...s, licence: lic, st, from: join(dir, s.file), file: `radio/${id}.mp3` });
}
if (wrong.length) stop('Nothing was made:', ...wrong);
if (!todo.length) stop('there are no songs in the list');

const long = (f) => Math.round(Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString()) * 100) / 100;
if (!dry) {
  mkdirSync(join(out, 'radio'), { recursive: true });
  for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map((t) => run('ffmpeg', ['-v', 'error', '-y', '-i', t.from, '-vn', '-map_metadata', '-1', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', ...(t.st.talk && !t.jingle ? ['-ac', '1', '-b:a', '64k'] : ['-ac', '2', '-b:a', '128k']), join(out, t.file)])));
}
for (const t of todo) t.seconds = long(dry ? t.from : join(out, t.file));
let h = 0; const seed = (id) => { h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const table = { v: 1, stations: [...stations.values()].map((s) => {
  const mine = todo.filter((t) => t.st === s), jingles = mine.filter((t) => t.jingle).map(({ file, seconds }) => ({ file, seconds }));
  return { id: s.id, name: s.name, freq: s.freq, style: s.style ?? '', colour: s.colour ?? '#8fa3b0', ...(s.talk ? { talk: true } : {}), seed: seed(s.id), every: jingles.length ? s.every ?? 4 : 0, tracks: mine.filter((t) => !t.jingle).map(({ file, title, artist, seconds, licence, link }) => ({ file, title, artist: artist ?? '', seconds, licence, link })), jingles };
}).filter((s) => s.tracks.length).sort((a, b) => a.freq - b.freq) };
if (!dry) writeFileSync(join(out, 'stations.json'), JSON.stringify(table, null, 1) + '\n');

let bytes = 0;
for (const s of table.stations) {
  const all = s.tracks.reduce((n, t) => n + t.seconds, 0), rate = s.talk ? 8000 : 16000; bytes += all * rate;
  console.log(`${s.freq.padStart(5)}  ${s.name}: ${s.tracks.length} songs, ${Math.round(all / 60)} min${s.jingles.length ? `, ${s.jingles.length} jingles` : ''}`);
  for (const t of s.tracks) console.log(`         ${t.artist ? `${t.artist}: ` : ''}${t.title}  ${Math.floor(t.seconds / 60)}:${String(Math.round(t.seconds % 60)).padStart(2, '0')}  ${t.licence}`);
}
console.log(`${todo.length} files, about ${(bytes / 1e6).toFixed(1)} MB${dry ? ' (nothing written)' : `, in ${out}`}`);
if (!dry) { const old = readdirSync(join(out, 'radio')).filter((f) => !todo.some((t) => basename(t.file) === f)); if (old.length) console.log(`made earlier, in no station now (delete by hand): ${old.join(', ')}`); }
const share = todo.filter((t) => /BY-SA/i.test(t.licence)); if (share.length) console.log(`CC BY-SA, so our copy stays under it too: ${share.map((t) => t.title).join(', ')}`);
const html = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
console.log('\n---- for public/credits.html\n<h2>Songs on the car radio</h2>\n<ul>');
for (const t of todo) console.log(`<li><a href="${html(t.link)}" rel="noreferrer">${html(t.title)}</a>${t.artist ? ` by ${html(t.artist)}` : ''} <span>${html(t.licence)}</span><br>${html(t.st.name)}; levelled and made smaller</li>`);
console.log('</ul>\n\n---- for ATTRIBUTION.md\n## Songs on the car radio (`public/data/v1/sound/music/radio`)\n\nLevelled to -16 LUFS and re-encoded by `tools/sound/radio.mjs`; otherwise unchanged.\n\n| Song | Artist | Page | Licence, station |\n|---|---|---|---|');
for (const t of todo) console.log(`| "${String(t.title).replace(/\|/g, '/')}" | ${String(t.artist ?? '').replace(/\|/g, '/')} | ${t.link.replace(/^https?:\/\//, '')} | ${t.licence}: ${t.st.name}${t.jingle ? ', jingle' : ''} |`);
