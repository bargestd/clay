// Kobina's own songs into the game, for the beach bars (src/sound/barMusic.ts): every audio file in a folder as a 128 kbit/s
// stereo MP3 at one loudness (-16 LUFS), and the list of them. The folder's files are only read. The list is made anew each time.
//   node tools/sound/music.mjs <folder> [--dry]
// A song's name and artist are its file's own tags, or "Artist - Title" from the file's name.
import { execFile, execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { promisify } from 'node:util';
import { ROOT } from '../lib.mjs';

const [dir, ...flags] = process.argv.slice(2), run = promisify(execFile);
if (!dir) { console.error('which folder?'); process.exit(1); }
const out = join(ROOT, 'public/data/v1/sound/music'), files = readdirSync(dir).filter((f) => /\.(mp3|wav|m4a|aac|flac|ogg|aiff?)$/i.test(f)).sort();
const used = new Set();
const tracks = files.map((f) => {
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:format_tags=title,artist', '-of', 'json', join(dir, f)]).toString()).format;
  const tags = Object.fromEntries(Object.entries(p.tags ?? {}).map(([k, v]) => [k.toLowerCase(), v])), name = basename(f, extname(f)), [a, ...b] = name.split(' - ');
  let id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'song';
  while (used.has(id)) id += '-2';
  used.add(id);
  return { from: join(dir, f), file: `${id}.mp3`, title: tags.title ?? (b.join(' - ') || name), artist: tags.artist ?? (b.length ? a : ''), seconds: Math.round(Number(p.duration)) };
});
for (const t of tracks) console.log(`${t.file}  ${t.artist ? `${t.artist}: ` : ''}${t.title}  ${t.seconds} s`);
if (!flags.includes('--dry')) {
  mkdirSync(out, { recursive: true });
  for (let i = 0; i < tracks.length; i += 4) await Promise.all(tracks.slice(i, i + 4).map((t) => run('ffmpeg', ['-v', 'error', '-y', '-i', t.from, '-vn', '-map_metadata', '-1', '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '44100', '-ac', '2', '-b:a', '128k', join(out, t.file)])));
  writeFileSync(join(out, 'index.json'), JSON.stringify({ v: 1, tracks: tracks.map(({ from: _, ...t }) => t) }, null, 1) + '\n');
}
console.log(`${tracks.length} songs${flags.includes('--dry') ? ' (nothing written)' : ''}`);
