// The game's slang, pidgin and food names are Ghana's (Kobina, 1 Jan 2027; CLAUDE.md "The words are Ghana's"). Fails on the Nigerian ones we know of in the code, the tools that draw signs and
// labels, the playgrounds and the game's own data files, and says what is said in Ghana. Names of real places and people stay, and research notes are not read.
//   node tools/wordscheck.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
/** what is not said here: what is (empty: plain English) */
const WORDS = [['chin[ -]?chin', 'Achumɔ'], ['suya', 'chichinga'], ['puff[ -]puff', 'bofrot'], ['akara', 'koose'], ['moi[ -]?moi', ''], ['egusi', 'agushie'], ['garri', 'gari'], ['zobo', 'sobolo'], ['ogogoro', 'akpeteshie'],
  ['mama[ -]put', 'chop bar'], ['ofada', ''], ['danfo', 'trotro'], ['molue', 'trotro'], ['agbero', 'mate'], ['tokunbo', 'home used'], ['oyinbo', 'obroni'], ['naija', ''], ['abeg', ''], ['wetin', ''], ['oya', ''], ['oga', ''],
  ['sapa', ''], ['japa', ''], ['gbege', ''], ['shakara', ''], ['ajebo', ''], ['ajebutter', 'dadaba'], ['owambe', ''], ['agbada', 'batakari'], ['aso[ -]?ebi', '']];
// (a word of its own, in any case; `.oga` is a sound file)
const ANY = new RegExp(`(?<![\\p{L}\\p{N}_.|])(?:${WORDS.map((w) => w[0]).join('|')})(?![\\p{L}\\p{N}_])`, 'iu'), IN = WORDS.map(([w, say]) => [new RegExp(`^${w}$`, 'i'), say]);
const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'src', 'wasm', 'tools', 'pipeline', 'playground', 'public/edits'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n')
  .filter((f) => /\.(ts|tsx|js|mjs|py|rs|html|json)$/.test(f) && f !== 'tools/wordscheck.mjs' && !/\/vendor\/|\/wasm\/|\.gen\.ts$|^src\/gen\/fuel\/kit\.ts$/.test(f));
let bad = 0, read = 0;
for (const f of files) {
  let t; try { t = readFileSync(ROOT + f, 'utf8'); } catch { continue; } if (t.length > 4e6) continue; read++;
  if (!ANY.test(t)) continue;
  t.split('\n').forEach((l, i) => { const m = ANY.exec(l); if (m) { bad++; const say = IN.find((w) => w[0].test(m[0]))?.[1]; console.log(`FAIL ${f}:${i + 1}: "${l.slice(Math.max(0, m.index - 24), m.index + 30).trim()}" (${say ? `in Ghana: ${say}` : 'not said in Ghana: plain English'})`); } });
}
console.log(bad ? `${bad} places` : `ok: no Nigerian slang we know of in ${read} files`); process.exit(bad ? 1 : 0);
