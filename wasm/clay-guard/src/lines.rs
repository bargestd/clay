//! Which line of the script a loop is on: from what the compiler notes for a debugger (DWARF 4's line table, as rustc, Zig and clang write it for the web),
//! and from the script's own text.
use crate::{Read, Yes};

/** from here to there in the code, it is this line of the script's */
pub struct Row { pub from: usize, pub to: usize, pub line: usize }

fn word<'a>(r: &mut Read<'a>) -> Yes<&'a [u8]> { let from = r.p; while r.u8()? != 0 {} Ok(&r.b[from..r.p - 1]) }
fn u32_(r: &mut Read) -> Yes<usize> { Ok(r.take(4)?.iter().rev().fold(0, |a, &x| a << 8 | x as usize)) }
fn signed(r: &mut Read) -> Yes<i64> { let from = r.p; let v = r.leb()? as i64; let bits = 7 * (r.p - from) as u32; Ok(if bits < 64 { v << (64 - bits) >> (64 - bits) } else { v }) }

/** code that was put in from a function elsewhere: the line that called for it, in the file of that number in the line table at `unit` */
pub struct Call { unit: usize, from: usize, to: usize, file: u64, line: i64, deep: usize }
#[cfg(test)]
impl Call { pub fn told(&self) -> (usize, usize, usize, u64, i64) { (self.unit, self.from, self.to, self.file, self.line) } }
/** all of them, from the compiler's tree of what is in what. An index past a list's end, in C++, falls in the library's own code, which is
 *  often moved to the end of the function: only this says where in the script it was asked for */
pub fn calls(info: &[u8], abbrev: &[u8], ranges: &[u8]) -> Yes<Vec<Call>> {
    let (mut r, mut out) = (Read { b: info, p: 0 }, vec![]);
    while r.p < info.len() {
        let n = u32_(&mut r)?; let end = r.p.saturating_add(n);
        if end > info.len() { return r.no("it ends too soon"); }
        if r.take(2)? != [4, 0] { r.p = end; continue; }
        let at = u32_(&mut r)?; if r.u8()? != 4 { r.p = end; continue; }
        // (what each kind of entry has in it)
        let (mut a, mut kinds) = (Read { b: abbrev, p: at }, std::collections::HashMap::new());
        loop { let k = a.leb()?; if k == 0 { break; } let tag = a.leb()?; let more = a.u8()? == 1; let mut has = vec![]; loop { let (w, f) = (a.leb()?, a.leb()?); if (w, f) == (0, 0) { break; } has.push((w, f)); } kinds.insert(k, (tag, more, has)); }
        let (mut unit, mut base, mut deep) = (0, 0usize, 0usize);
        while r.p < end {
            let k = r.leb()?; if k == 0 { deep = deep.saturating_sub(1); continue; }
            let Some((tag, more, has)) = kinds.get(&k) else { return r.no("an entry that is not known") };
            let (mut low, mut high, mut list, mut file, mut line) = (None, None, None, 0u64, 0i64);
            for &(w, mut f) in has {
                while f == 0x16 { f = r.leb()?; }
                let mut of = |n: usize| -> Yes<u64> { Ok(r.take(n)?.iter().rev().fold(0, |a, &x| a << 8 | x as u64)) };
                let v = match f {
                    0x0b | 0x0c | 0x11 => of(1)?, 0x05 | 0x12 => of(2)?, 0x01 | 0x06 | 0x0e | 0x10 | 0x13 | 0x17 => of(4)?, 0x07 | 0x14 | 0x20 => of(8)?, 0x0d | 0x0f | 0x15 => r.leb()?, 0x19 => 1,
                    0x08 => { word(&mut r)?; 0 } 0x0a => { let n = of(1)?; r.take(n as usize)?; 0 } 0x03 => { let n = of(2)?; r.take(n as usize)?; 0 } 0x04 => { let n = of(4)?; r.take(n as usize)?; 0 } 0x09 | 0x18 => { let n = r.n()?; r.take(n)?; 0 }
                    _ => return r.no("a form that is not known"),
                };
                match w { 0x11 => low = Some(v as usize), 0x12 => high = Some((v as usize, f == 1)), 0x55 => list = Some(v as usize), 0x10 => unit = v as usize, 0x58 => file = v, 0x59 => line = v as i64, _ => {} }
            }
            if *tag == 0x11 { base = low.unwrap_or(0); }
            if *tag == 0x1d && line > 0 {
                let mut put = |from: usize, to: usize| if from < to { out.push(Call { unit, from, to, file, line, deep }) };
                if let (Some(l), Some((h, whole))) = (low, high) { put(l, if whole { h } else { l.saturating_add(h) }); }
                if let Some(at) = list { let (mut g, mut base) = (Read { b: ranges, p: at }, base); loop { let (x, y) = (u32_(&mut g)?, u32_(&mut g)?); if (x, y) == (0, 0) { break; } if x == 0xffff_ffff { base = y; } else { put(base.saturating_add(x), base.saturating_add(y)); } } }
            }
            if *more { deep += 1; }
        }
        r.p = end;
    }
    Ok(out)
}

/** the script's own, in the order of the code. Of `file` in the folder it was built in, and of no other of that name
 *  (Zig has it in a folder called script, which clay-host makes). `wide`: what was put into it there from elsewhere is its line's too, by
 *  who called for it where that is said */
pub fn rows(b: &[u8], file: &str, size: usize, wide: Option<&[Call]>) -> Yes<Vec<Row>> {
    let (mut r, mut out) = (Read { b, p: 0 }, vec![]);
    while r.p < b.len() {
        let unit = r.p; let n = u32_(&mut r)?; let end = r.p.saturating_add(n);
        if end > b.len() { return r.no("it ends too soon"); }
        if r.take(2)? != [4, 0] { r.p = end; continue; }
        let n = u32_(&mut r)?; let code = r.p.saturating_add(n);
        let (step, _, _) = (r.u8()? as usize, r.u8()?, r.u8()?); let (base, range, first) = (r.u8()? as i8 as i64, r.u8()?.max(1), r.u8()?.max(1));
        let args = r.take(first as usize - 1)?;
        let mut dirs = vec![];
        loop { let d = word(&mut r)?; if d.is_empty() { break; } dirs.push(d); }
        let (mut own, mut nth) = (vec![], 1u64);
        loop { let name = word(&mut r)?; if name.is_empty() { break; } let dir = r.leb()?; r.leb()?; r.leb()?; if (dir == 0 || dirs.get(dir as usize - 1) == Some(&&b"script"[..])) && name.strip_prefix(b"./").unwrap_or(name) == file.as_bytes() { own.push(nth); } nth += 1; }
        if own.is_empty() { r.p = end; continue; }
        r.p = code;
        let new = (0usize, 1u64, 1i64); let (mut now, mut last) = (new, None::<(usize, u64, i64)>);
        // (a place is a line's until the next is said)
        let calls: Vec<&Call> = wide.unwrap_or(&[]).iter().filter(|c| c.unit == unit && own.contains(&c.file)).collect();
        let asked = |at: usize| calls.iter().filter(|c| c.from <= at && at < c.to).max_by_key(|c| c.deep).map(|c| c.line);
        let mut before = 0;
        let mut say = |now: (usize, u64, i64), last: &mut Option<(usize, u64, i64)>, ends: bool| {
            if let Some((from, f, line)) = *last { let mine = line > 0 && own.contains(&f); if mine { before = line; } let is = if mine || wide.is_none() { before } else { asked(from).unwrap_or(before) }; if from < now.0 && now.0 <= size && (mine || wide.is_some() && is > 0) { out.push(Row { from, to: now.0, line: is as usize }); } }
            if ends { before = 0; }
            *last = if ends { None } else { Some(now) };
        };
        while r.p < end {
            let op = r.u8()?;
            if op >= first { let k = op - first; now.0 = now.0.wrapping_add((k / range) as usize * step); now.2 += base + i64::from(k % range); say(now, &mut last, false); continue; }
            match op {
                0 => {
                    let n = r.n()?; let next = r.p.saturating_add(n);
                    match r.u8()? { 1 => { say(now, &mut last, true); now = new; } 2 => now.0 = r.b.get(r.p..next).unwrap_or(&[]).iter().rev().fold(0, |a, &x| a << 8 | x as usize), _ => {} }
                    if next < r.p { return r.no("a step back"); } r.p = next;
                }
                1 => say(now, &mut last, false),
                2 => now.0 = now.0.wrapping_add(r.n()?.wrapping_mul(step)),
                3 => now.2 = now.2.wrapping_add(signed(&mut r)?),
                4 => now.1 = r.leb()?,
                8 => now.0 = now.0.wrapping_add(((255 - first) / range) as usize * step),
                9 => { let v = r.take(2)?; now.0 = now.0.wrapping_add(v[0] as usize | (v[1] as usize) << 8); }
                _ => for _ in 0..args[op as usize - 1] { r.leb()?; },
            }
        }
        r.p = end;
    }
    out.sort_by_key(|r| r.from);
    Ok(out)
}

/** a script's text with blanks for what is said in it: notes, texts and single letters. The lines stay where they are */
pub fn bare(t: &str) -> String {
    let c: Vec<char> = t.chars().collect(); let (mut out, mut i) = (String::with_capacity(t.len()), 0);
    let is = |i: usize, x: char| c.get(i) == Some(&x);
    while i < c.len() {
        let from = i;
        if is(i, '/') && is(i + 1, '/') { while i < c.len() && c[i] != '\n' { i += 1; } }
        else if is(i, '/') && is(i + 1, '*') { let mut n = 0; loop { if is(i, '/') && is(i + 1, '*') { n += 1; i += 2; } else if is(i, '*') && is(i + 1, '/') { n -= 1; i += 2; } else { i += 1; } if n == 0 || i >= c.len() { break; } } }
        // (a text of many lines, in Zig)
        else if is(i, '\\') && is(i + 1, '\\') { while i < c.len() && c[i] != '\n' { i += 1; } }
        else if is(i, 'r') && (i == 0 || !(c[i - 1].is_alphanumeric() && c[i - 1] != 'b') && c[i - 1] != '_') && c[i + 1..].iter().find(|x| **x != '#') == Some(&'"') {
            let n = c[i + 1..].iter().take_while(|x| **x == '#').count(); i += n + 2;
            while i < c.len() && !(c[i] == '"' && c[i + 1..].iter().take(n).filter(|x| **x == '#').count() == n) { i += 1; } i += n + 1;
        }
        else if is(i, '"') { i += 1; while i < c.len() && c[i] != '"' { i += if c[i] == '\\' { 2 } else { 1 }; } i += 1; }
        else if is(i, '\'') && (is(i + 1, '\\') || is(i + 2, '\'')) { i += if is(i + 1, '\\') { 3 } else { 2 }; while i < c.len() && c[i] != '\'' && c[i] != '\n' { i += 1; } i += 1; }
        else { out.push(c[i]); i += 1; continue; }
        out.extend(c[from..i.min(c.len())].iter().map(|x| if *x == '\n' { '\n' } else { ' ' }));
    }
    out
}
/** the line that says the loop a line is in: itself, or the nearest above that is still open there; the line itself if there is none, as in
 *  (0..).for_each(…) */
pub fn head(bare: &str, line: usize) -> usize {
    let l: Vec<&str> = bare.lines().collect();
    let says = |t: &str| t.split(|c: char| !c.is_alphanumeric() && c != '_').any(|w| matches!(w, "loop" | "while" | "for" | "do"));
    let (Some(at), mut shut) = (line.checked_sub(1).filter(|i| *i < l.len()), 0) else { return line };
    if says(l[at]) { return line; }
    for i in (0..at).rev() {
        let mut opens = false;
        for c in l[i].chars().rev() { match c { '}' => shut += 1, '{' if shut > 0 => shut -= 1, '{' => opens = true, _ => {} } }
        if opens && l[i].split(|c: char| !c.is_alphanumeric() && c != '_').any(|w| w == "fn") { break; }
        if opens && says(l[i]) { return i + 1; }
    }
    line
}
