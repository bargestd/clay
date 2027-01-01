//! Which line of the script a loop is on: from what the compiler notes for a debugger (DWARF 4's line table, as rustc writes it for the web),
//! and from the script's own text.
use crate::{Read, Yes};

/** from here to there in the code, it is this line of the script's */
pub struct Row { pub from: usize, pub to: usize, pub line: usize }

fn word<'a>(r: &mut Read<'a>) -> Yes<&'a [u8]> { let from = r.p; while r.u8()? != 0 {} Ok(&r.b[from..r.p - 1]) }
fn u32_(r: &mut Read) -> Yes<usize> { Ok(r.take(4)?.iter().rev().fold(0, |a, &x| a << 8 | x as usize)) }
fn signed(r: &mut Read) -> Yes<i64> { let from = r.p; let v = r.leb()? as i64; let bits = 7 * (r.p - from) as u32; Ok(if bits < 64 { v << (64 - bits) >> (64 - bits) } else { v }) }

/** the script's own, in the order of the code. Of `file` in the folder it was built in, and of no other of that name */
pub fn rows(b: &[u8], file: &str, size: usize) -> Yes<Vec<Row>> {
    let (mut r, mut out) = (Read { b, p: 0 }, vec![]);
    while r.p < b.len() {
        let n = u32_(&mut r)?; let end = r.p.saturating_add(n);
        if end > b.len() { return r.no("it ends too soon"); }
        if r.take(2)? != [4, 0] { r.p = end; continue; }
        let n = u32_(&mut r)?; let code = r.p.saturating_add(n);
        let (step, _, _) = (r.u8()? as usize, r.u8()?, r.u8()?); let (base, range, first) = (r.u8()? as i8 as i64, r.u8()?.max(1), r.u8()?.max(1));
        let args = r.take(first as usize - 1)?;
        while !word(&mut r)?.is_empty() {}
        let (mut own, mut nth) = (vec![], 1u64);
        loop { let name = word(&mut r)?; if name.is_empty() { break; } let dir = r.leb()?; r.leb()?; r.leb()?; if dir == 0 && name.strip_prefix(b"./").unwrap_or(name) == file.as_bytes() { own.push(nth); } nth += 1; }
        if own.is_empty() { r.p = end; continue; }
        r.p = code;
        let new = (0usize, 1u64, 1i64); let (mut now, mut last) = (new, None::<(usize, u64, i64)>);
        // (a place is a line's until the next is said)
        let mut say = |now: (usize, u64, i64), last: &mut Option<(usize, u64, i64)>, ends: bool| {
            if let Some((from, f, line)) = *last { if from < now.0 && now.0 <= size && line > 0 && own.contains(&f) { out.push(Row { from, to: now.0, line: line as usize }); } }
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
    let says = |t: &str| t.split(|c: char| !c.is_alphanumeric() && c != '_').any(|w| matches!(w, "loop" | "while" | "for"));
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
