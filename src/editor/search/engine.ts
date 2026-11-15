// Fly-to search: ranks some ten thousand names (bookmarks, landmarks, authored buildings, districts and
// neighbourhoods, junctions, stops, public places, every named street, the areas named in the editor) against what
// was typed. Pure functions, run in a worker (src/workers/search.worker.ts) so typing never costs the frame.
//
// A name matches in the first of these tiers it reaches, and the tier decides most of its rank:
//   0 the whole name                     "makola market"
//   1 the start of the name, or all its initials   "mako"; "gr" -> Graphic Road and Glover Road, "kia" -> Kotoka
//                                                   International Airport
//   2 the start of a word, as typed, or its initials without the small words   "market" in "Makola Market",
//                                                   "ug" -> University of Ghana
//   3 every word starts a word, any order, abbreviations allowed   "st oxford", "rd ring"
//   4 the start of its initials          "gr" -> Gbawe Road Rehoboth
//   5 every word appears inside it       "kola"
//   6 every word within a typo or two of the start of a word        "makolla", "osu castel", "achimota mal"
//   7 the letters in order               "kntmnt" -> Kantamanto
// Within a tier, closest match first (Kobina, 15 Oct 2026: "sorted by closeness in match"): fewer typos, then how
// much of the name is typed (the share of its letters, in tenths: "gr" is nearer Grid than Graphic Road, and Graphic
// Road than the Graduate School of Nuclear and Allied Sciences), then the kind (bookmarks and landmarks first), then
// nearer the camera, then shorter.

export interface SearchItem {
  name: string;
  /** index into GROUPS */
  group: number;
  /** local metres */
  x: number;
  y: number;
  /** a bookmark's id (flies with its own view) */
  bm?: string;
  /** a fuel station's id (src/fuel: the editor selects it) */
  fuel?: string;
  /** a train's index (src/rail/trains.ts: the camera flies to where it will be) */
  train?: number;
}

export const GROUPS = ['Bookmark', 'Landmark', 'Building', 'Area', 'Neighbourhood', 'Named', 'Junction', 'Street', 'Place', 'Stop', 'Fuel station', 'Train'];
export const GROUP = { bookmark: 0, landmark: 1, building: 2, area: 3, neighbourhood: 4, named: 5, junction: 6, street: 7, place: 8, stop: 9, fuel: 10, train: 11 } as const;

export interface SearchHit extends SearchItem { tier: number }

interface Indexed extends SearchItem {
  key: string;
  words: string[];
  initials: string;
  /** initials without the minor words */
  initials2: string;
  /** letters and digits present, one bit each (a-z 0-25, 0-9 folded into 26-31) */
  mask: number;
  /** how many letters and digits the name has */
  letters: number;
}

/** lower case, accents stripped, punctuation as spaces: "Labadí Beach" -> "labadi beach" */
export function norm(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

/** what a typed word may also mean (both ways round: "street" also finds "St") */
const ALIAS_PAIRS: [string, string[]][] = [
  ['st', ['street', 'saint']], ['str', ['street']], ['rd', ['road']], ['ave', ['avenue']], ['av', ['avenue']],
  ['jn', ['junction']], ['jct', ['junction']], ['junc', ['junction']], ['mkt', ['market']], ['intl', ['international']],
  ['int', ['international']], ['univ', ['university']], ['uni', ['university']], ['hosp', ['hospital']],
  ['sch', ['school']], ['schl', ['school']], ['sec', ['secondary']], ['stn', ['station']], ['hwy', ['highway']],
  ['mt', ['mount']], ['ch', ['church']], ['pres', ['presbyterian']], ['meth', ['methodist']], ['cath', ['catholic']],
  ['ext', ['extension']], ['est', ['estate', 'estates']], ['res', ['residential']], ['nat', ['national']],
  ['natl', ['national']], ['govt', ['government']], ['gov', ['government']], ['min', ['ministry', 'ministries']],
  ['tma', ['tema']], ['acc', ['accra']], ['n1', ['george walker bush']], ['gwb', ['george walker bush']],
  ['kia', ['kotoka']], ['ug', ['legon']], ['circle', ['kwame nkrumah']],
];
/** a typed word's other forms: an abbreviation stands for words starting with its full form; a full word stands for
 *  its abbreviation only as a whole word ("street" finds "St", never "Station") */
interface Alt { form: string; exact: boolean }
const ALIASES = new Map<string, Alt[]>();
for (const [a, bs] of ALIAS_PAIRS) {
  ALIASES.set(a, [...(ALIASES.get(a) ?? []), ...bs.map((form) => ({ form, exact: false }))]);
  for (const b of bs) if (!b.includes(' ')) ALIASES.set(b, [...(ALIASES.get(b) ?? []), { form: a, exact: true }]);
}
/** words left out of initials: "ug" is University of Ghana */
const MINOR = new Set(['of', 'the', 'and', 'de', 'la', 'le', 'at', 'in', 'on', 'for']);

function maskOf(s: string): number {
  let m = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 97 && c <= 122) m |= 1 << (c - 97);
    else if (c >= 48 && c <= 57) m |= 1 << (26 + ((c - 48) % 6));
  }
  return m;
}

function popcount(v: number): number {
  v -= (v >>> 1) & 0x55555555;
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

/** the index: built once (a few milliseconds for ten thousand names) and added to as names arrive */
export class SearchIndex {
  private items: Indexed[] = [];

  add(list: SearchItem[], replaceGroup?: number): void {
    if (replaceGroup !== undefined) this.items = this.items.filter((i) => i.group !== replaceGroup);
    // (one entry a name and kind; a fuel station is one entry each, however many share a name)
    const tag = (i: { group: number; fuel?: string }) => '|' + i.group + (i.fuel ? '|' + i.fuel : '');
    const have = new Set(this.items.map((i) => i.key + tag(i)));
    for (const it of list) {
      const key = norm(it.name);
      if (!key || have.has(key + tag(it))) continue;
      have.add(key + tag(it));
      const words = key.split(' ');
      this.items.push({ ...it, key, words, initials: words.map((w) => w[0]).join(''),
        initials2: words.filter((w) => !MINOR.has(w)).map((w) => w[0]).join(''), mask: maskOf(key), letters: key.replace(/ /g, '').length });
    }
  }

  get size(): number { return this.items.length; }

  /** the best `limit` matches for `query`, ranked; `x, y` is the camera (local metres) */
  search(query: string, x: number, y: number, limit = 60): SearchHit[] {
    const q = norm(query);
    if (!q) {
      // nothing typed: the bookmarks, then the landmarks nearest the camera
      const near = (a: Indexed, b: Indexed) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y);
      return [
        ...this.items.filter((i) => i.group === GROUP.bookmark),
        ...this.items.filter((i) => i.group === GROUP.landmark).sort(near).slice(0, 8),
      ].map((i) => ({ name: i.name, group: i.group, x: i.x, y: i.y, bm: i.bm, fuel: i.fuel, train: i.train, tier: 0 }));
    }
    const qWords = q.split(' ');
    const qAlts: Alt[][] = qWords.map((w) => [{ form: w, exact: false }, ...(ALIASES.get(w) ?? [])]);
    const qFlat = q.replace(/ /g, '');
    const qMask = maskOf(qFlat);
    const scored: { i: Indexed; s: number; tier: number }[] = [];
    for (const it of this.items) {
      let tier = -1, edits = 0;
      const key = it.key;
      const one = qWords.length === 1 && q.length >= 2 && it.words.length >= 2;
      if (key === q) tier = 0;
      else if (key.startsWith(q) || (one && it.initials === q)) tier = 1;
      else if ((' ' + key).includes(' ' + q) || (one && it.initials2.length >= 2 && it.initials2 === q)) tier = 2;
      else if (qAlts.every((alts) => alts.some((a) => matchesWord(a, key, it.words)))) tier = 3;
      else if (qWords.length === 1 && q.length >= 2 && (it.initials.startsWith(q) || (it.initials2.length >= 2 && it.initials2.startsWith(q)))) tier = 4;
      else if (qWords.every((w) => key.includes(w))) tier = 5;
      else {
        // typos: only names holding nearly all of the typed letters are worth an edit distance
        const missing = popcount(qMask & ~it.mask);
        if (missing <= 2 && q.length >= 4) {
          let ok = true;
          for (const w of qWords) {
            const best = bestWordEdits(w, it.words);
            if (best < 0) { ok = false; break; }
            edits += best;
          }
          if (ok) tier = 6;
        }
        if (tier < 0 && missing === 0 && qFlat.length >= 3) {
          const gaps = subsequenceGaps(qFlat, key);
          if (gaps >= 0 && gaps <= qFlat.length * 2 + 4) { tier = 7; edits = gaps / 4; }
        }
      }
      if (tier < 0) continue;
      const km = Math.min(99, Math.hypot(it.x - x, it.y - y) / 1000);
      // how much of the name is typed: the share of its letters, in tenths (names alike in that go by kind and distance)
      const share = Math.min(9, Math.floor((qFlat.length / Math.max(1, it.letters)) * 10));
      const s = tier * 1e6 + edits * 1e5 + (9 - share) * 1e4 + groupRank(it.group) * 1e3 + km * 8 + Math.min(it.name.length, 60) * 0.1;
      scored.push({ i: it, s, tier });
    }
    scored.sort((a, b) => a.s - b.s);
    const out: SearchHit[] = [];
    for (let k = 0; k < scored.length && out.length < limit; k++) {
      const { i, tier } = scored[k];
      out.push({ name: i.name, group: i.group, x: i.x, y: i.y, bm: i.bm, fuel: i.fuel, train: i.train, tier });
    }
    return out;
  }
}

function matchesWord(a: Alt, key: string, words: string[]): boolean {
  if (a.form.includes(' ')) return (' ' + key + ' ').includes(' ' + a.form + (a.exact ? ' ' : ''));
  for (const w of words) if (a.exact ? w === a.form : w.startsWith(a.form)) return true;
  return false;
}

/** bookmarks and landmarks lead; a street is less often meant than a place with its name */
function groupRank(g: number): number {
  return [0, 1, 2, 3, 3, 2, 4, 5, 4, 5][g] ?? 6;
}

/** the fewest edits taking `w` to the start of one of `words` (within its allowance), or -1 */
function bestWordEdits(w: string, words: string[]): number {
  const allow = w.length <= 3 ? 0 : w.length <= 5 ? 1 : 2;
  let best = -1;
  for (const iw of words) {
    if (allow === 0) { if (iw.startsWith(w)) return 0; continue; }
    // the word against the target's own start, a letter shorter or longer (typed too little or too much)
    for (let L = Math.max(1, w.length - 1); L <= Math.min(iw.length, w.length + 1); L++) {
      const d = osa(w, iw, L, allow);
      if (d >= 0 && (best < 0 || d < best)) { best = d; if (d === 0) return 0; }
    }
  }
  return best;
}

const ROW0 = new Int32Array(64), ROW1 = new Int32Array(64), ROW2 = new Int32Array(64);

/** optimal string alignment distance between `a` and the first `L` letters of `b`, or -1 beyond `max` */
function osa(a: string, b: string, L: number, max: number): number {
  const n = a.length;
  if (n >= 63 || L >= 63) return -1;
  let prev2 = ROW0, prev = ROW1, cur = ROW2;
  for (let j = 0; j <= L; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= L; j++) {
      const bj = b.charCodeAt(j - 1);
      const cost = ai === bj ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && ai === b.charCodeAt(j - 2) && a.charCodeAt(i - 2) === bj) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return -1;
    const t = prev2; prev2 = prev; prev = cur; cur = t;
  }
  const d = prev[L];
  return d <= max ? d : -1;
}

/** letters of `q` found in order in `key`: the letters skipped between the first and last, or -1 */
function subsequenceGaps(q: string, key: string): number {
  let at = key.indexOf(q[0]);
  if (at < 0) return -1;
  const start = at;
  for (let i = 1; i < q.length; i++) {
    at = key.indexOf(q[i], at + 1);
    if (at < 0) return -1;
  }
  return at - start + 1 - q.length;
}
