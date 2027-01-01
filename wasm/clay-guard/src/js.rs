//! A count in each loop of a script in JavaScript. What is put in stands on the lines that are there, so that a mistake is still said at its own:
//! in `while (…)` and `for (…; …; …)` before what is asked each turn, in `for (… of …)` before what is done. The text is read word by word, only
//! as far as it takes to know a loop from what looks like one: a text, a note, an expression /for (;;)/, a method called `while`.
//! What cannot be read to its end is none, and the file is then run as it was written. Held against a whole parser in tools/editor/guardcheck.mjs.

#[derive(Clone, Copy, PartialEq)]
enum Of { /** statements */ Block, /** { a: 1 } */ Object, Class, /** ${…} in a text */ Within, /** [ or ( */ List, /** if (…), with (…) */ Head, /** for (…): where its first ; was */ For(bool), While }
struct Open { of: Of, /** a ? whose : is to come */ ask: u32, /** `class` was said, its { is to come */ class: bool }
impl Open { fn new(of: Of) -> Self { Self { of, ask: 0, class: false } } }

fn letter(c: u8) -> bool { c.is_ascii_alphanumeric() || matches!(c, b'_' | b'$' | b'#' | b'\\') || c > 127 }
/** to past a text in `…`, or past the ${ where something is put in it, and which */
fn within(b: &[u8], mut i: usize) -> Option<(usize, bool)> {
    loop { match b.get(i)? { b'\\' => i += 2, b'`' => return Some((i + 1, false)), b'$' if b.get(i + 1) == Some(&b'{') => return Some((i + 2, true)), _ => i += 1 } }
}

/** where to put what: a place in the text, and 0: before what is asked; 1: the same where nothing is; 2: before what is done */
fn places(b: &[u8]) -> Option<Vec<(usize, u8)>> {
    let (mut i, mut out, mut open) = (0, vec![], vec![Open::new(Of::Block)]);
    // may a value begin here (or is it an operator's place); a statement; the name of a member; was it a dot; which loop or other word waits for its (
    let (mut value, mut statement, mut member, mut dot, mut head) = (true, true, false, false, None::<Of>);
    // a for's first ; was just before
    let mut empty = None::<usize>;
    while i < b.len() {
        let (c, at, next) = (b[i], i, b.get(i + 1).copied().unwrap_or(0));
        match c {
            b' ' | b'\t'..=b'\r' => { i += 1; continue; }
            0xc2 if next == 0xa0 => { i += 2; continue; }
            0xe2 if next == 0x80 && matches!(b.get(i + 2), Some(0xa8 | 0xa9)) => { i += 3; continue; }
            0xef if b[i..].starts_with(b"\xef\xbb\xbf") => { i += 3; continue; }
            b'/' if next == b'/' => { while i < b.len() && b[i] != b'\n' { i += 1; } continue; }
            b'/' if next == b'*' => { i += 2; while !b.get(i..)?.starts_with(b"*/") { i += 1; if i >= b.len() { return None; } } i += 2; continue; }
            _ => {}
        }
        if let Some(p) = empty.take() { out.push((p, u8::from(c == b';'))); }
        let waits = head.take();
        let last = open.last_mut()?;
        if letter(c) || (c == b'.' && next.is_ascii_digit()) {
            let number = c.is_ascii_digit() || c == b'.'; let mut dots = 0;
            while i < b.len() && (letter(b[i]) || (number && b[i] == b'.' && dots == 0)) { dots += u8::from(b[i] == b'.'); i += 1; }
            let name = last.of == Of::Class && !value || member;
            if number || dot || name {
                member = name && !dot && matches!(&b[at..i], b"get" | b"set" | b"async" | b"static" | b"accessor"); (value, statement, dot) = (false, false, false); continue;
            }
            (value, statement) = match &b[at..i] {
                b"else" | b"do" => (true, true),
                b"return" | b"typeof" | b"instanceof" | b"in" | b"new" | b"delete" | b"void" | b"throw" | b"case" | b"await" | b"yield" | b"default" | b"extends" => (true, false),
                b"of" => (matches!(last.of, Of::For(_)) && !value, false),
                _ => (false, false),
            };
            match &b[at..i] { b"for" => head = Some(Of::For(false)), b"while" => head = Some(Of::While), b"if" | b"with" => head = Some(Of::Head), b"await" if matches!(waits, Some(Of::For(_))) => head = waits, b"class" => last.class = true, _ => {} }
            continue;
        }
        let (was, was_member) = (value, member); (dot, member) = (false, false); i += 1;
        match c {
            b'"' | b'\'' => { loop { match b.get(i)? { b'\\' if b.get(i + 1) == Some(&b'\r') && b.get(i + 2) == Some(&b'\n') => i += 3, b'\\' => i += 2, b'\n' | b'\r' => return None, x => { i += 1; if *x == c { break; } } } } (value, statement) = (false, false); }
            b'`' => { let (to, more) = within(b, i)?; i = to; if more { open.push(Open::new(Of::Within)); } (value, statement) = (more, false); }
            b'/' if was => {
                let mut set = false;
                loop { match b.get(i)? { b'\\' => i += 1, b'\n' | b'\r' => return None, b'[' => set = true, b']' => set = false, b'/' if !set => break, _ => {} } i += 1; }
                i += 1; while i < b.len() && letter(b[i]) { i += 1; } (value, statement) = (false, false);
            }
            b'(' => { let of = waits.unwrap_or(Of::List); if of == Of::While { out.push((i, 0)); } open.push(Open::new(of)); (value, statement) = (true, false); }
            b'[' => { open.push(Open::new(Of::List)); (value, statement) = (true, false); }
            b'{' => {
                let of = if std::mem::take(&mut last.class) { Of::Class } else if !was || statement { Of::Block } else { Of::Object };
                open.push(Open::new(of)); (value, statement, member) = (true, of == Of::Block, matches!(of, Of::Object | Of::Class));
            }
            b')' | b']' => {
                let of = open.pop()?.of; if matches!(of, Of::Block | Of::Object | Of::Class | Of::Within) || (c == b']' && of != Of::List) { return None; }
                if of == Of::For(false) { out.push((i, 2)); }
                value = of != Of::List; statement = value;
            }
            b'}' => match open.pop()?.of {
                Of::Within => { let (to, more) = within(b, i)?; i = to; if more { open.push(Open::new(Of::Within)); } (value, statement) = (more, false); }
                Of::Object => (value, statement) = (false, false),
                Of::Block | Of::Class => { (value, statement) = (true, true); member = open.last()?.of == Of::Class; }
                _ => return None,
            },
            b';' => { if last.of == Of::For(false) { last.of = Of::For(true); empty = Some(i); } statement = last.of == Of::Block; value = true; member = last.of == Of::Class; }
            b',' => { (value, statement) = (true, false); member = last.of == Of::Object; }
            b':' => { let answers = last.ask > 0; if answers { last.ask -= 1; } (value, statement) = (true, !answers && last.of == Of::Block); }
            b'?' if next == b'.' && !b.get(i + 1).is_some_and(u8::is_ascii_digit) => { i += 1; dot = true; value = false; }
            b'?' if next == b'?' => { i += 1; (value, statement) = (true, false); }
            b'?' => { last.ask += 1; (value, statement) = (true, false); }
            b'.' if next == b'.' => { i += 2; (value, statement) = (true, false); }
            b'.' => dot = true,
            // (a++ / 2, and ++a)
            b'+' | b'-' if next == c => { i += 1; statement = false; }
            b'=' if next == b'>' => { i += 1; (value, statement) = (true, true); }
            b'*' if was_member => member = true,
            b'@' => {}
            b'!' | b'%' | b'&' | b'*' | b'+' | b'-' | b'/' | b'<' | b'=' | b'>' | b'^' | b'|' | b'~' => (value, statement) = (true, false),
            _ => return None,
        }
    }
    (open.len() == 1 && empty.is_none()).then_some(out)
}

/** the script with a count in each loop: every 256 turns, of whichever, the page is asked if it has gone on for too long
 *  (src/script/limit.ts). As it is if there is no loop in it */
pub fn counted(text: &str) -> Option<String> {
    let l = places(text.as_bytes())?;
    if l.is_empty() { return Some(text.into()); }
    // (a name that is nowhere in it)
    let mut ask = String::from("$clay"); while text.contains(&ask) { ask.push('_'); }
    // (never more than 255: a number that stays small is a quick one. Thrown out of, the next turn of any loop asks again at once: so one round
    // a try {} that catches it is left too. Both are there before anything of the file has run)
    let turn = format!("({ask}n={ask}n+1&255)||{ask}()");
    let mut out = format!("var {ask}n=0;function {ask}(){{{ask}n=255;globalThis[Symbol.for('clay.loop')]?.();{ask}n=0}}"); let mut from = 0;
    for (at, how) in l { out += &text[from..at]; from = at; out += &match how { 0 => format!("{turn},"), 1 => format!("({turn},true)"), _ => format!("if({turn},false);else ") }; }
    Some(out + &text[from..])
}
