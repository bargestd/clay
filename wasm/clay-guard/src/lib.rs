//! A script in Rust, Zig or C++ is built to a WebAssembly module, and that is what is read here. `guard` puts a count in each of its loops: every 256
//! turns a function of the page's is called, which throws when the page has been held too long. `lined` is for the one that builds: it notes the
//! line of each loop in a section of its own, `clay.loops`, and which line what is done comes from in another, `clay.lines`, and takes out all else the compiler said of lines and folders.
//! A script in JavaScript has the same put in its text (`counted`).
//! What is not known here (a newer instruction) is an error, and the module is then run as it was built.
mod js;
mod lines;
pub use js::counted;

/** what could not be read, and at which byte */
pub type No = (&'static str, usize);
pub(crate) type Yes<T> = Result<T, No>;
const LOOPS: &str = "clay.loops";
const LINES: &str = "clay.lines";
/** the table the page puts its function in */
const TABLE: &str = "clay.loop";

pub(crate) struct Read<'a> { pub b: &'a [u8], pub p: usize }
impl<'a> Read<'a> {
    pub fn no<T>(&self, why: &'static str) -> Yes<T> { Err((why, self.p)) }
    pub fn u8(&mut self) -> Yes<u8> { let Some(&v) = self.b.get(self.p) else { return self.no("it ends too soon") }; self.p += 1; Ok(v) }
    pub fn take(&mut self, n: usize) -> Yes<&'a [u8]> { let Some(v) = self.p.checked_add(n).and_then(|e| self.b.get(self.p..e)) else { return self.no("it ends too soon") }; self.p += n; Ok(v) }
    /** a number of up to 64 bits, seven a byte; one with a sign takes as many bytes */
    pub fn leb(&mut self) -> Yes<u64> {
        let mut v = 0u64;
        for s in (0..70).step_by(7) { let x = self.u8()?; if s < 64 { v |= u64::from(x & 127) << s; } if x < 128 { return Ok(v); } }
        self.no("a number that is too long")
    }
    pub fn n(&mut self) -> Yes<usize> { let v = self.leb()?; usize::try_from(v).or_else(|_| self.no("a number that is too large")) }
    fn text(&mut self) -> Yes<&'a [u8]> { let n = self.n()?; self.take(n) }
    /** a type of one value: those written in one byte, as all that Rust makes are */
    fn kind(&mut self) -> Yes<()> { if matches!(self.u8()?, 0x6f | 0x70 | 0x7b..=0x7f) { Ok(()) } else { self.no("a type that is not known") } }
    fn limits(&mut self) -> Yes<()> { let f = self.u8()?; self.leb()?; if f & 1 != 0 { self.leb()?; } if f > 7 { return self.no("limits that are not known"); } Ok(()) }
    fn place(&mut self) -> Yes<()> { if self.leb()? & 64 != 0 { self.leb()?; } self.leb()?; Ok(()) }

    /** past one instruction: which it was */
    fn instr(&mut self) -> Yes<u8> {
        let op = self.u8()?;
        match op {
            0x00 | 0x01 | 0x05 | 0x0a | 0x0b | 0x0f | 0x19..=0x1b | 0x45..=0xc4 | 0xd1 => {}
            0x02..=0x04 | 0x06..=0x09 | 0x0c | 0x0d | 0x10 | 0x12 | 0x18 | 0x20..=0x26 | 0x3f..=0x42 | 0xd0 | 0xd2 => { self.leb()?; }
            0x0e => { for _ in 0..=self.n()? { self.leb()?; } }
            0x11 | 0x13 => { self.leb()?; self.leb()?; }
            0x1c => { for _ in 0..self.n()? { self.kind()?; } }
            0x28..=0x3e => self.place()?,
            0x43 => { self.take(4)?; }
            0x44 => { self.take(8)?; }
            0xfc => match self.leb()? { 0..=7 => {} 9 | 11 | 13 | 15..=17 => { self.leb()?; } 8 | 10 | 12 | 14 => { self.leb()?; self.leb()?; } _ => return self.no("an instruction that is not known") },
            0xfd => match self.leb()? { 0..=11 | 92 | 93 => self.place()?, 12 | 13 => { self.take(16)?; } 21..=34 => { self.u8()?; } 84..=91 => { self.place()?; self.u8()?; } 14..=20 | 35..=83 | 94..=0x113 => {} _ => return self.no("an instruction that is not known") },
            0xfe => match self.leb()? { 3 => { self.u8()?; } 0..=2 | 16..=78 => self.place()?, _ => return self.no("an instruction that is not known") },
            _ => return self.no("an instruction that is not known"),
        }
        Ok(op)
    }
}
fn leb(out: &mut Vec<u8>, mut v: usize) { while v > 127 { out.push(v as u8 | 128); v >>= 7; } out.push(v as u8); }
/** a number as i32.const has it: with a sign */
fn sleb(out: &mut Vec<u8>, mut v: u32) { while v > 63 { out.push(v as u8 | 128); v >>= 7; } out.push(v as u8); }

struct Section<'a> { id: u8, b: &'a [u8] }
impl<'a> Section<'a> {
    fn read(&self) -> Read<'a> { Read { b: self.b, p: 0 } }
    /** the name of one that is not the language's own, and where its inside begins */
    fn name(&self) -> Option<(&'a [u8], usize)> { if self.id != 0 { return None; } let mut r = self.read(); let n = r.text().ok()?; Some((n, r.p)) }
}
fn sections(b: &[u8]) -> Yes<Vec<Section<'_>>> {
    if b.get(..8) != Some(b"\0asm\x01\0\0\0") { return Err(("it is not a module", 0)); }
    let (mut r, mut out) = (Read { b, p: 8 }, vec![]);
    while r.p < b.len() { let id = r.u8()?; let n = r.n()?; out.push(Section { id, b: r.take(n)? }); }
    Ok(out)
}
fn write(out: &mut Vec<u8>, id: u8, b: &[u8]) { out.push(id); leb(out, b.len()); out.extend(b); }

/** a function's inside: how many kinds of its own values it says it has, where what it does begins, and its loops: from where, past the
 *  word itself, and to where */
struct Body { groups: usize, groups_at: usize, locals: usize, code: usize, loops: Vec<[usize; 3]> }
fn body(r: &mut Read, end: usize) -> Yes<Body> {
    let groups = r.n()?; let (groups_at, mut locals) = (r.p, 0usize);
    for _ in 0..groups { locals = locals.saturating_add(r.n()?); r.kind()?; }
    let (code, mut loops, mut open) = (r.p, vec![], vec![None]);
    while let Some(&top) = open.last() {
        let from = r.p;
        if from >= end { return r.no("a function that does not end"); }
        match r.instr()? {
            0x02 | 0x04 | 0x06 => open.push(None),
            0x03 => { open.push(Some(loops.len())); loops.push([from, r.p, end]); }
            0x0b | 0x18 => { if let Some(i) = top { let l: &mut [usize; 3] = &mut loops[i]; l[2] = r.p; } open.pop(); }
            _ => {}
        }
    }
    if r.p != end { return r.no("a function that ends too soon"); }
    Ok(Body { groups, groups_at, locals, code, loops })
}
/** each loop of a module, from where to where in its code */
pub(crate) fn loops(code: &[u8]) -> Yes<Vec<[usize; 2]>> {
    let (mut r, mut out) = (Read { b: code, p: 0 }, vec![]);
    for _ in 0..r.n()? { let n = r.n()?; let end = r.p.saturating_add(n); out.extend(body(&mut r, end)?.loops.iter().map(|l| [l[0], l[2]])); }
    Ok(out)
}

/** which line of the script each part of the code is, to be read by `line_at`: where the code begins in the module, and then how far on and
 *  the line (0: none of the script's), again and again. What the browser says of a fall is such a place */
fn lines_section(begins: usize, rows: impl Iterator<Item = (usize, usize)>) -> Vec<u8> {
    let (mut t, mut at, mut is) = (vec![], 0, 0); leb(&mut t, LINES.len()); t.extend(LINES.as_bytes()); leb(&mut t, begins);
    for (from, line) in rows { if line != is && from >= at { leb(&mut t, from - at); leb(&mut t, line); (at, is) = (from, line); } }
    t
}
fn read_lines(b: &[u8]) -> Yes<(usize, Vec<(usize, usize)>)> {
    let mut r = Read { b, p: 0 }; let begins = r.n()?; let (mut at, mut l) = (0usize, vec![]);
    while r.p < b.len() { at = at.saturating_add(r.n()?); l.push((at, r.n()?)); }
    Ok((begins, l))
}
/** the script's line at a place in the module, by what its section `clay.lines` has; 0: it cannot be told */
pub fn line_at(section: &[u8], place: usize) -> usize {
    let Ok((begins, l)) = read_lines(section) else { return 0 };
    let Some(at) = place.checked_sub(begins) else { return 0 };
    l[..l.partition_point(|r| r.0 <= at)].last().map_or(0, |r| r.1)
}

/** the module with a count in each loop. The page is to put a function of one number, the loop's line or 0, in the table `clay.loop`.
 *  `told`: with what `line_at` reads, for the editor; a game goes without */
pub fn guard(b: &[u8], told: bool) -> Yes<Vec<u8>> {
    let all = sections(b)?;
    let (mut params, mut of, mut tables, mut lines) = (vec![], vec![], 0usize, vec![]);
    for s in &all {
        let mut r = s.read();
        match s.id {
            0 => if let Some((n, at)) = s.name() { if n == LOOPS.as_bytes() { r.p = at; while r.p < s.b.len() { lines.push(r.leb()? as u32); } } },
            1 => for _ in 0..r.n()? { if r.u8()? != 0x60 { return r.no("a type that is not known"); } let n = r.n()?; for _ in 0..n { r.kind()?; } for _ in 0..r.n()? { r.kind()?; } params.push(n); },
            2 => for _ in 0..r.n()? { r.text()?; r.text()?; match r.u8()? { 0 => { r.leb()?; } 1 => { r.kind()?; r.limits()?; tables += 1; } 2 => r.limits()?, 3 => { r.kind()?; r.u8()?; } _ => return r.no("something taken in that is not known") } },
            3 => for _ in 0..r.n()? { of.push(r.n()?); },
            4 => tables += r.n()?,
            _ => {}
        }
    }
    let (kind, mut out, mut done, mut nth) = (params.len(), b[..8].to_vec(), [false; 4], 0);
    // (what was where in the code, and where it is now)
    let (mut moved, mut begins) = (vec![], 0);
    // (one place, for one function)
    let more = |out: &mut Vec<u8>, old: Option<&Section>| -> Yes<()> { let (mut n, mut rest) = (0, &[][..]); if let Some(s) = old { let mut r = s.read(); n = r.n()?; rest = &s.b[r.p..]; } let mut t = vec![]; leb(&mut t, n + 1); t.extend(rest); t.extend([0x70, 1, 1, 1]); write(out, 4, &t); Ok(()) };
    for s in &all {
        // (the tables come after the functions, and before all else)
        if s.id > 4 && !done[1] { done[1] = true; more(&mut out, None)?; }
        let mut r = s.read();
        match s.id {
            0 if s.name().is_some_and(|(n, _)| n == LOOPS.as_bytes() || n == LINES.as_bytes() || n.starts_with(b".debug")) => {}
            1 => { done[0] = true; let n = r.n()?; let mut t = vec![]; leb(&mut t, n + 1); t.extend(&s.b[r.p..]); t.extend([0x60, 1, 0x7f, 0]); write(&mut out, 1, &t); }
            4 => { done[1] = true; more(&mut out, Some(s))?; }
            7 => { done[2] = true; let n = r.n()?; let mut t = vec![]; leb(&mut t, n + 1); t.extend(&s.b[r.p..]); leb(&mut t, TABLE.len()); t.extend(TABLE.as_bytes()); t.push(1); leb(&mut t, tables); write(&mut out, 7, &t); }
            10 => {
                done[3] = true;
                let n = r.n()?; if n != of.len() { return r.no("as many functions as were said"); }
                let mut t = Vec::with_capacity(s.b.len() * 5 / 4); leb(&mut t, n);
                for f in of.iter() {
                    let size = r.n()?; let (from, end) = (r.p, r.p.saturating_add(size)); let d = body(&mut r, end)?;
                    if d.loops.is_empty() { leb(&mut t, size); moved.push((from, t.len())); t.extend(&s.b[from..end]); continue; }
                    let Some(own) = params.get(*f) else { return r.no("a type that is not there") };
                    let (mut f, count, first) = (vec![], own + d.locals, moved.len());
                    leb(&mut f, d.groups + 1); f.extend(&s.b[d.groups_at..d.code]); f.extend([1, 0x7f]);
                    let mut at = d.code;
                    for l in &d.loops {
                        moved.push((at, f.len())); f.extend(&s.b[at..l[1]]); at = l[1];
                        // count += 1; if count & 255 == 0 { the page's own (line) }
                        f.push(0x20); leb(&mut f, count); f.extend([0x41, 1, 0x6a, 0x22]); leb(&mut f, count); f.extend([0x41, 0xff, 1, 0x71, 0x45, 0x04, 0x40, 0x41]);
                        sleb(&mut f, lines.get(nth).copied().unwrap_or(0)); nth += 1;
                        f.extend([0x41, 0, 0x11]); leb(&mut f, kind); leb(&mut f, tables); f.push(0x0b);
                    }
                    moved.push((at, f.len())); f.extend(&s.b[at..end]); leb(&mut t, f.len()); for m in &mut moved[first..] { m.1 += t.len(); } t.extend(f);
                }
                write(&mut out, 10, &t); begins = out.len() - t.len();
            }
            _ => write(&mut out, s.id, s.b),
        }
    }
    if done != [true; 4] { return Err(("a part it should have", 0)); }
    if let Some(s) = all.iter().find(|s| told && s.name().is_some_and(|(n, _)| n == LINES.as_bytes())) {
        let (_, l) = read_lines(&s.b[s.name().map_or(0, |n| n.1)..])?;
        let to = l.iter().filter_map(|&(from, line)| { let m = moved[..moved.partition_point(|m| m.0 <= from)].last()?; Some((m.1 + (from - m.0), line)) });
        write(&mut out, 0, &lines_section(begins, to));
    }
    Ok(out)
}

/** what a module asks of who runs it: of which part, and what */
pub fn asks(b: &[u8]) -> Yes<Vec<(String, String)>> {
    let mut out = vec![];
    for s in sections(b)?.iter().filter(|s| s.id == 2) {
        let mut r = s.read(); let word = |b: &[u8]| String::from_utf8_lossy(b).into_owned();
        for _ in 0..r.n()? { out.push((word(r.text()?), word(r.text()?))); match r.u8()? { 0 => { r.leb()?; } 1 => { r.kind()?; r.limits()?; } 2 => r.limits()?, 3 => { r.kind()?; r.u8()?; } _ => return r.no("something taken in that is not known") } }
    }
    Ok(out)
}

/** as it is to be kept: each loop's line noted, and nothing else of the compiler's own notes, which name folders. `file`: as the compiler
 *  was told it, `text`: what is in it */
pub fn lined(b: &[u8], file: &str, text: &str) -> Yes<Vec<u8>> {
    let all = sections(b)?;
    let inside = |id: u8, name: &str| all.iter().find(|s| s.id == id && (id != 0 || s.name().is_some_and(|(n, _)| n == name.as_bytes()))).map(|s| &s.b[s.name().map_or(0, |(_, at)| at)..]);
    let (mut out, mut begins) = (b[..8].to_vec(), 0);
    for s in &all { if !s.name().is_some_and(|(n, _)| n.starts_with(b".debug") || n == LOOPS.as_bytes() || n == LINES.as_bytes()) { write(&mut out, s.id, s.b); if s.id == 10 { begins = out.len() - s.b.len(); } } }
    // (lines that cannot be told are no reason not to keep it)
    if let (Some(code), Some(said)) = (inside(10, ""), inside(0, ".debug_line")) {
        if let (Ok(l), Ok(rows)) = (loops(code), lines::rows(said, file, code.len(), None)) {
            let text = lines::bare(text); let mut t = vec![]; leb(&mut t, LOOPS.len()); t.extend(LOOPS.as_bytes());
            for [from, to] in l { leb(&mut t, rows.iter().find(|r| r.to > from && r.from < to).map_or(0, |r| lines::head(&text, r.line))); }
            write(&mut out, 0, &t);
        }
        let calls = match (inside(0, ".debug_info"), inside(0, ".debug_abbrev")) { (Some(i), Some(a)) => lines::calls(i, a, inside(0, ".debug_ranges").unwrap_or(&[])).unwrap_or_default(), _ => vec![] };
        if let Ok(rows) = lines::rows(said, file, code.len(), Some(&calls)) {
            // (each until the next, or to where nothing is known)
            let l: Vec<(usize, usize)> = rows.iter().enumerate().flat_map(|(i, r)| { let next = rows.get(i + 1).map_or(usize::MAX, |n| n.from); [Some((r.from, r.line)), (r.to < next).then_some((r.to, 0))].into_iter().flatten() }).collect();
            write(&mut out, 0, &lines_section(begins, l.into_iter()));
        }
    }
    Ok(out)
}

/** for the page: none, if it is to be run as it was built */
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen(js_name = guard)]
pub fn guard_js(b: &[u8]) -> Option<Vec<u8>> { guard(b, true).ok() }
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen(js_name = counted)]
pub fn counted_js(text: &str) -> Option<String> { counted(text) }

/** of what `clay.lines` has in it, and a place the browser told */
#[cfg(target_arch = "wasm32")]
#[wasm_bindgen::prelude::wasm_bindgen(js_name = lineAt)]
pub fn line_at_js(section: &[u8], place: usize) -> usize { line_at(section, place) }

#[cfg(test)]
mod tests;
