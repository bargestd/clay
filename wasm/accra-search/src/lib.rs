//! Fly-to search: some twenty thousand names (bookmarks, landmarks, authored buildings, districts and neighbourhoods,
//! junctions, stops, public places, every named street, the fuel and train stations, the areas named in the editor)
//! ranked against what was typed. Held once, in the search worker (src/workers/search.worker.ts); one call a key typed.
//!
//! A place has one name or several (its forms: what it was called before, "fuel station" for a filling station), and
//! counts by the one that matches best. A form matches in the first of these tiers it reaches, and the tier decides most
//! of its rank:
//!   0 the whole name                     "makola market"
//!   1 the start of the name, or all its initials   "mako"; "gr" -> Graphic Road and Glover Road
//!   2 the start of a word, as typed, or its initials without the small words   "market" in "Makola Market",
//!                                                   "ug" -> University of Ghana
//!   3 every word starts a word, any order, abbreviations allowed   "st oxford", "rd ring"; "stations" for "station"
//!   4 the start of its initials          "gr" -> Gbawe Road Rehoboth
//!   5 every word appears inside it       "kola"
//!   6 every word within a typo or two of the start of a word        "makolla", "osu castel", "achimota mal"
//!   7 the letters in order               "kntmnt" -> Kantamanto
//! Within a tier, closest match first (Kobina, 15 Oct 2026: "sorted by closeness in match"): fewer typos, then how much of
//! the name is typed (the share of its letters, in tenths), then the kind (bookmarks and landmarks first), then nearer
//! the camera, then shorter.
//!
//! Every name comes in lower case with its accents off, words a space apart (src/search/engine.ts `norm`, the browser's
//! own Unicode): the bytes here are a to z, 0 to 9 and single spaces.
use std::collections::{HashMap, HashSet};
use wasm_bindgen::prelude::*;

/// what a typed word may also mean, both ways round: an abbreviation stands for words starting with its full form, a full
/// word for its abbreviation only as a whole word ("street" finds "St", never "Station")
const ALIASES: &[(&str, &[&str])] = &[
    ("st", &["street", "saint"]), ("str", &["street"]), ("rd", &["road"]), ("ave", &["avenue"]), ("av", &["avenue"]),
    ("jn", &["junction"]), ("jct", &["junction"]), ("junc", &["junction"]), ("mkt", &["market"]), ("intl", &["international"]),
    ("int", &["international"]), ("univ", &["university"]), ("uni", &["university"]), ("hosp", &["hospital"]),
    ("sch", &["school"]), ("schl", &["school"]), ("sec", &["secondary"]), ("stn", &["station"]), ("hwy", &["highway"]),
    ("mt", &["mount"]), ("ch", &["church"]), ("pres", &["presbyterian"]), ("meth", &["methodist"]), ("cath", &["catholic"]),
    ("ext", &["extension"]), ("est", &["estate", "estates"]), ("res", &["residential"]), ("nat", &["national"]),
    ("natl", &["national"]), ("govt", &["government"]), ("gov", &["government"]), ("min", &["ministry", "ministries"]),
    ("tma", &["tema"]), ("acc", &["accra"]), ("n1", &["george walker bush"]), ("gwb", &["george walker bush"]),
    ("kia", &["kotoka"]), ("ug", &["legon"]), ("circle", &["kwame nkrumah"]),
];
/// words left out of initials: "ug" is University of Ghana
const MINOR: &[&[u8]] = &[b"of", b"the", b"and", b"de", b"la", b"le", b"at", b"in", b"on", b"for"];
/// how soon each kind comes (src/search/engine.ts GROUPS, in its order): bookmarks and landmarks lead; a street is less
/// often meant than a place with its name, a stop called after a fuel station less than the station
const RANK: [f64; 13] = [0.0, 1.0, 2.0, 3.0, 3.0, 2.0, 4.0, 5.0, 4.0, 5.0, 4.0, 6.0, 3.0];
const BOOKMARK: u8 = 0;
const LANDMARK: u8 = 1;
/// no rank: not a match
const NONE: u8 = 255;

/// a typed word, or another form of it
struct Alt { form: Vec<u8>, exact: bool, mask: u32 }

/// a name, held once however many places go by it ("fuel station"), in the store's bytes
#[derive(Clone, Copy)]
struct Form { at: u32, len: u16, words: u16, ini: u32, ini_len: u16, ini2: u32, ini2_len: u16, mask: u32, letters: u16 }
/// a place: its names are `forms` of `Names::of` from `form` on, its own first
#[derive(Clone, Copy)]
struct Item { form: u32, forms: u16, group: u8, len: u8, x: f64, y: f64, alive: bool }

/// letters and digits there, one bit each (a to z 0 to 25, the digits folded into 26 to 31)
fn mask_of(s: &[u8]) -> u32 {
    s.iter().fold(0, |m, &c| match c { b'a'..=b'z' => m | 1 << (c - b'a'), b'0'..=b'9' => m | 1 << (26 + (c - b'0') % 6), _ => m })
}
fn has(key: &[u8], w: &[u8]) -> bool { w.is_empty() || key.windows(w.len()).any(|k| k == w) }
/// `w` at the start of a word of `key`, run on past its end or not
fn at_word(key: &[u8], w: &[u8]) -> bool {
    key.starts_with(w) || key.windows(w.len() + 1).any(|k| k[0] == b' ' && &k[1..] == w)
}
/// a form in `key`: one word against the words, several against the name as it runs
fn fits(a: &Alt, key: &[u8]) -> bool {
    if !a.form.contains(&b' ') { return key.split(|&c| c == b' ').any(|w| if a.exact { w == a.form } else { w.starts_with(&a.form) }); }
    let n = a.form.len();
    (0..=key.len().saturating_sub(n)).any(|i| key.len() >= i + n && (i == 0 || key[i - 1] == b' ') && key[i..i + n] == a.form[..] && (!a.exact || i + n == key.len() || key[i + n] == b' '))
}

/// optimal string alignment distance between `a` and the whole of `b`, or -1 past `max`
fn osa(a: &[u8], b: &[u8], max: i32) -> i32 {
    let (n, m) = (a.len(), b.len());
    if n >= 63 || m >= 63 { return -1; }
    let (mut prev2, mut prev, mut cur) = ([0i32; 64], [0i32; 64], [0i32; 64]);
    for (j, p) in prev[..=m].iter_mut().enumerate() { *p = j as i32; }
    for i in 1..=n {
        cur[0] = i as i32;
        let mut least = i as i32;
        for j in 1..=m {
            let mut v = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + (a[i - 1] != b[j - 1]) as i32);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] { v = v.min(prev2[j - 2] + 1); }
            cur[j] = v;
            least = least.min(v);
        }
        if least > max { return -1; }
        (prev2, prev, cur) = (prev, cur, prev2);
    }
    if prev[m] <= max { prev[m] } else { -1 }
}
/// the fewest edits taking `w` to the start of a word of `key` (within its allowance), or -1; `lack`: how many of its letters `key` has not got, an edit each at the least
fn word_edits(w: &[u8], lack: i32, key: &[u8]) -> i32 {
    let allow = if w.len() <= 3 { 0 } else if w.len() <= 5 { 1 } else { 2 };
    if lack > allow { return -1; }
    let mut best = -1;
    for iw in key.split(|&c| c == b' ') {
        if allow == 0 { if iw.starts_with(w) { return 0; } continue; }
        // (the word against the target's own start, a letter shorter or longer: typed too little or too much)
        for l in (w.len() - 1).max(1)..=iw.len().min(w.len() + 1) {
            let d = osa(w, &iw[..l], allow);
            if d >= 0 && (best < 0 || d < best) { best = d; if d == 0 { return 0; } }
        }
    }
    best
}
/// letters of `q` found in order in `key`: the letters passed over between the first and the last, or -1
fn gaps(q: &[u8], key: &[u8]) -> i32 {
    let find = |c: u8, from: usize| key[from.min(key.len())..].iter().position(|&k| k == c).map(|i| i + from);
    let Some(start) = find(q[0], 0) else { return -1 };
    let mut at = start;
    for &c in &q[1..] { match find(c, at + 1) { Some(i) => at = i, None => return -1 } }
    (at - start + 1 - q.len()) as i32
}

/// a word of several things, as of one ("stations")
fn singular(w: &[u8]) -> Option<&[u8]> { (w.len() >= 4 && w.ends_with(b"s") && !w.ends_with(b"ss")).then(|| &w[..w.len() - 1]) }
/// what was typed, taken apart once; `one`: with its plurals made singular
struct Query<'a> { q: &'a [u8], one: Vec<u8>, words: Vec<&'a [u8]>, alts: Vec<Vec<Alt>>, flat: Vec<u8>, mask: u32 }
impl<'a> Query<'a> {
    fn new(q: &'a [u8]) -> Query<'a> {
        let words: Vec<&[u8]> = q.split(|&c| c == b' ').collect();
        let alts = words.iter().map(|&w| {
            let alt = |f: &[u8], exact| Alt { form: f.to_vec(), exact, mask: mask_of(f) };
            let mut v = vec![alt(w, false)];
            for (a, full) in ALIASES {
                if a.as_bytes() == w { v.extend(full.iter().map(|f| alt(f.as_bytes(), false))); }
                if full.iter().any(|f| f.as_bytes() == w) { v.push(alt(a.as_bytes(), true)); }
            }
            // ("fuel stations" is every fuel station)
            if let Some(one) = singular(w) { v.push(alt(one, true)); }
            v
        }).collect();
        let flat: Vec<u8> = q.iter().copied().filter(|&c| c != b' ').collect();
        let one = words.iter().map(|w| singular(w).unwrap_or(w)).collect::<Vec<_>>().join(&b' ');
        Query { q, one, words, alts, mask: mask_of(&flat), flat }
    }
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Names { bytes: Vec<u8>, forms: Vec<Form>, known: HashMap<Box<[u8]>, u32>, of: Vec<u32>, items: Vec<Item>, have: HashSet<(u8, u32)> }

#[wasm_bindgen]
impl Names {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Names { Names::default() }

    /// places, each numbered on from the last: their names a line each, a place's forms a tab apart, its own name first;
    /// its kind, where it is (local m), how long its name is as written, and whether it stands whoever else has its name
    /// (1: a fuel station; else a name and kind are there once, and the later ones never match)
    pub fn add(&mut self, text: &str, group: &[u8], x: &[f64], y: &[f64], len: &[u8], own: &[u8]) {
        for (i, line) in text.split('\n').enumerate().take(group.len()) {
            let key = line.split('\t').next().unwrap_or("").as_bytes();
            let form = self.of.len() as u32;
            let alive = !key.is_empty() && { let k = self.form(key); self.have.insert((group[i], k)) || own[i] != 0 };
            if alive { for f in line.split('\t').filter(|f| !f.is_empty()) { let k = self.form(f.as_bytes()); self.of.push(k); } }
            self.items.push(Item { form, forms: (self.of.len() as u32 - form) as u16, group: group[i], len: len[i], x: x[i], y: y[i], alive });
        }
    }

    /// without the places of a kind: the old numbers of those that stay, which are numbered again in that order
    pub fn without(&mut self, group: u8) -> Vec<u32> {
        let old = std::mem::take(self);
        let mut stay = Vec::new();
        for (i, it) in old.items.iter().enumerate().filter(|(_, it)| it.alive && it.group != group) {
            let form = self.of.len() as u32;
            for &k in &old.of[it.form as usize..][..it.forms as usize] { let f = old.forms[k as usize]; let k = self.form(old.part(f.at, f.len)); self.of.push(k); }
            self.have.insert((it.group, self.of[form as usize]));
            self.items.push(Item { form, ..*it });
            stay.push(i as u32);
        }
        stay
    }

    #[wasm_bindgen(getter)]
    pub fn size(&self) -> u32 { self.items.iter().filter(|i| i.alive).count() as u32 }

    /// the best `limit` for `q`, best first: each place's number, the tier it matched in and which of its forms did. `x`, `y`: the
    /// camera (local m). Nothing typed: the bookmarks, then the landmarks nearest the camera
    pub fn search(&self, q: &str, x: f64, y: f64, limit: u32) -> Vec<u32> {
        let far = |i: &Item| ((i.x - x).powi(2) + (i.y - y).powi(2)).sqrt();
        let of = |g: u8| self.items.iter().enumerate().filter(move |(_, i)| i.alive && i.group == g);
        if q.is_empty() {
            let mut near: Vec<(usize, &Item)> = of(LANDMARK).collect();
            near.sort_by(|a, b| far(a.1).total_cmp(&far(b.1)));
            return of(BOOKMARK).chain(near.into_iter().take(8)).flat_map(|(n, _)| [n as u32, 0, 0]).collect();
        }
        let q = Query::new(q.as_bytes());
        // each name once, then each place by the best of its own
        let scores: Vec<(f64, u8)> = self.forms.iter().map(|f| {
            let (tier, edits) = self.tier(&q, f);
            if tier == NONE { return (f64::INFINITY, NONE); }
            // (how much of the name is typed, in tenths: names alike in that go by kind and distance)
            let share = (q.flat.len() as f64 / f.letters.max(1) as f64 * 10.0).floor().min(9.0);
            (tier as f64 * 1e6 + edits * 1e5 + (9.0 - share) * 1e4, tier)
        }).collect();
        let mut hits: Vec<(f64, u32, u8, u16)> = Vec::new();
        for (n, it) in self.items.iter().enumerate().filter(|(_, i)| i.alive) {
            let mut best = (f64::INFINITY, NONE, 0u16);
            for (k, &f) in self.of[it.form as usize..][..it.forms as usize].iter().enumerate() {
                let (s, tier) = scores[f as usize];
                if s < best.0 { best = (s, tier, k as u16); }
            }
            if best.1 == NONE { continue; }
            let km = (far(it) / 1000.0).min(99.0);
            // (by another name than its own, that one's length: "fuel station" lists them by distance alone)
            let len = if best.2 == 0 { it.len as u16 } else { self.forms[self.of[it.form as usize + best.2 as usize] as usize].len };
            hits.push((best.0 + RANK.get(it.group as usize).copied().unwrap_or(6.0) * 1e3 + km * 8.0 + len.min(60) as f64 * 0.1, n as u32, best.1, best.2));
        }
        hits.sort_by(|a, b| a.0.total_cmp(&b.0));
        hits.iter().take(limit as usize).flat_map(|h| [h.1, h.2 as u32, h.3 as u32]).collect()
    }
}

impl Names {
    /// a name's number: the one it has, or the next
    fn form(&mut self, key: &[u8]) -> u32 {
        if let Some(&k) = self.known.get(key) { return k; }
        self.known.insert(key.into(), self.forms.len() as u32);
        let words = || key.split(|&c| c == b' ');
        let at = self.bytes.len() as u32;
        self.bytes.extend_from_slice(key);
        let ini = self.bytes.len() as u32;
        self.bytes.extend(words().map(|w| w[0]));
        let ini2 = self.bytes.len() as u32;
        self.bytes.extend(words().filter(|w| !MINOR.contains(w)).map(|w| w[0]));
        self.forms.push(Form { at, len: key.len() as u16, words: words().count() as u16, ini, ini_len: (ini2 - ini) as u16, ini2, ini2_len: (self.bytes.len() as u32 - ini2) as u16,
            mask: mask_of(key), letters: key.iter().filter(|&&c| c != b' ').count() as u16 });
        self.forms.len() as u32 - 1
    }
    fn part(&self, at: u32, len: u16) -> &[u8] { &self.bytes[at as usize..][..len as usize] }
    /// the tier a form is matched in and its typos (a quarter each for the letters passed over, in the last)
    fn tier(&self, q: &Query, f: &Form) -> (u8, f64) {
        let missing = (q.mask & !f.mask).count_ones();
        let (key, one) = (self.part(f.at, f.len), q.words.len() == 1 && q.q.len() >= 2);
        let (ini, ini2) = (self.part(f.ini, f.ini_len), self.part(f.ini2, f.ini2_len));
        let several = one && f.words >= 2;
        if key == q.q || key == q.one { return (0, 0.0); }
        // (a letter it has not got: no start of it, nor of a word)
        if missing == 0 {
            if key.starts_with(q.q) { return (1, 0.0); }
        }
        if several && ini == q.q { return (1, 0.0); }
        if missing == 0 && at_word(key, q.q) || several && ini2.len() >= 2 && ini2 == q.q { return (2, 0.0); }
        if q.alts.iter().all(|alts| alts.iter().any(|a| a.mask & !f.mask == 0 && fits(a, key))) { return (3, 0.0); }
        if one && (ini.starts_with(q.q) || ini2.len() >= 2 && ini2.starts_with(q.q)) { return (4, 0.0); }
        if missing == 0 && q.words.iter().all(|w| has(key, w)) { return (5, 0.0); }
        // typos: only names holding nearly all of the typed letters are worth an edit distance
        if missing <= 2 && q.q.len() >= 4 {
            let mut edits = 0;
            if q.words.iter().zip(&q.alts).all(|(w, a)| { let e = word_edits(w, (a[0].mask & !f.mask).count_ones() as i32, key); edits += e; e >= 0 }) { return (6, edits as f64); }
        }
        if missing == 0 && q.flat.len() >= 3 {
            let g = gaps(&q.flat, key);
            if g >= 0 && g as usize <= q.flat.len() * 2 + 4 { return (7, g as f64 / 4.0); }
        }
        (NONE, 0.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    /// name, kind, x; its other forms after tabs
    fn of(rows: &[(&str, u8, f64)]) -> Names {
        let mut n = Names::new();
        let col = |f: fn(&(&str, u8, f64)) -> f64| rows.iter().map(f).collect::<Vec<_>>();
        n.add(&rows.iter().map(|r| r.0).collect::<Vec<_>>().join("\n"), &rows.iter().map(|r| r.1).collect::<Vec<_>>(), &col(|r| r.2), &col(|_| 0.0),
            &rows.iter().map(|r| r.0.split('\t').next().unwrap().len() as u8).collect::<Vec<_>>(), &rows.iter().map(|r| (r.1 == 10) as u8).collect::<Vec<_>>());
        n
    }
    fn first(n: &Names, q: &str) -> Vec<(u32, u32, u32)> { n.search(q, 0.0, 0.0, 9).chunks_exact(3).map(|h| (h[0], h[1], h[2])).collect() }

    #[test]
    fn each_tier() {
        let n = of(&[("makola market", 1, 0.0), ("university of ghana", 2, 0.0), ("oxford street", 7, 0.0), ("gbawe road rehoboth", 7, 0.0), ("kantamanto", 8, 0.0)]);
        for (q, item, tier) in [("makola market", 0, 0), ("mako", 0, 1), ("ug", 1, 2), ("market", 0, 2), ("st oxford", 2, 3), ("gr", 3, 4), ("kola", 0, 5), ("makolla", 0, 6), ("kntmnt", 4, 7)] {
            assert_eq!(first(&n, q).first().map(|h| (h.0, h.1)), Some((item, tier)), "{q}");
        }
        assert!(first(&n, "zzz").is_empty());
        // ("street" is St as a whole word, never Station)
        assert!(first(&of(&[("accra station", 8, 0.0)]), "street accra").iter().all(|h| h.1 > 3));
    }
    #[test]
    fn a_place_is_found_by_any_of_its_names_and_says_which() {
        let n = of(&[("chale city mall\taccra mall", 1, 0.0), ("accra mall roundabout", 9, 0.0)]);
        assert_eq!(first(&n, "accra mall"), [(0, 0, 1), (1, 1, 0)]);
        assert_eq!(first(&n, "chale city"), [(0, 1, 0)]);
    }
    #[test]
    fn the_nearest_of_a_kind_come_first_however_long_their_names() {
        let s = |b: &str, a: &str| format!("{b} filling station {a}\t{b}\tfuel station\t{b} fuel station {a}");
        let (far, near, same) = (s("gulp", "odo"), s("petrosorry", "north kaneshie"), s("petrosorry", "north kaneshie"));
        let n = of(&[(&far, 10, 5000.0), (&near, 10, 4950.0), (&same, 10, 4990.0)]);
        for q in ["fuel station", "fuel stations"] { assert_eq!(first(&n, q).iter().map(|h| h.0).collect::<Vec<_>>(), [1, 2, 0], "{q}"); }
        assert!(first(&n, "fuel stations").iter().all(|h| h.1 == 0));
        assert_eq!(first(&n, "petrosorry").iter().map(|h| h.0).collect::<Vec<_>>(), [1, 2]);
        assert_eq!(first(&n, "odo fuel stations").first().map(|h| h.0), Some(0));
        assert_eq!(first(&n, "kaneshie").len(), 2);
    }
    #[test]
    fn a_name_and_kind_once_and_a_kind_taken_out() {
        let mut n = of(&[("labadi", 3, 0.0), ("labadi", 3, 9.0), ("my yard", 5, 0.0), ("labadi beach", 1, 0.0)]);
        assert_eq!((n.size(), first(&n, "labadi").len()), (3, 2));
        assert_eq!(n.without(5), [0, 3]);
        assert_eq!((n.size(), first(&n, "labadi beach")[0].0), (2, 1));
        n.add("my yard\nlabadi", &[5, 3], &[0.0; 2], &[0.0; 2], &[7, 6], &[0; 2]);
        assert_eq!((n.size(), first(&n, "my yard")[0].0), (3, 2));
    }
    #[test]
    fn nothing_typed_is_the_bookmarks_and_the_landmarks_by_distance() {
        assert_eq!(of(&[("far", 1, 900.0), ("near", 1, 10.0), ("home", 0, 99.0), ("street", 7, 0.0)]).search("", 0.0, 0.0, 9), [2, 0, 0, 1, 0, 0, 0, 0, 0]);
    }
}
