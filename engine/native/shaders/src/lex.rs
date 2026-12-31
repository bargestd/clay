//! Words out of a shader's text, its # lines done: what is switched off gone, what is short for something written out.
use std::collections::HashMap;
use std::rc::Rc;

#[derive(Clone, Debug, PartialEq)]
pub enum Tok { Id(Rc<str>), Float(f64), Int(i64), Uint(u64), P(&'static str), End }
const SIGNS: [&str; 45] = ["<<=", ">>=", "++", "--", "<<", ">>", "<=", ">=", "==", "!=", "&&", "||", "^^", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "(", ")", "[", "]", "{", "}", ".", ",", ";", ":", "?", "+", "-", "*", "/", "%", "<", ">", "=", "!", "&", "|", "^", "~"];

pub fn words(t: &str) -> Result<Vec<Tok>, String> {
    let (b, mut i, mut l) = (t.as_bytes(), 0, vec![]);
    while i < b.len() {
        let c = b[i];
        if c.is_ascii_whitespace() { i += 1; continue; }
        let s = i;
        if c.is_ascii_alphabetic() || c == b'_' { while i < b.len() && (b[i].is_ascii_alphanumeric() || b[i] == b'_') { i += 1; } l.push(Tok::Id(t[s..i].into())); continue; }
        if c.is_ascii_digit() || (c == b'.' && b.get(i + 1).is_some_and(u8::is_ascii_digit)) {
            if c == b'0' && matches!(b.get(i + 1), Some(b'x' | b'X')) { i += 2; let h = i; while i < b.len() && b[i].is_ascii_hexdigit() { i += 1; } let v = u64::from_str_radix(&t[h..i], 16).map_err(|e| e.to_string())?; if matches!(b.get(i), Some(b'u' | b'U')) { i += 1; l.push(Tok::Uint(v)); } else { l.push(Tok::Int(v as u32 as i32 as i64)); } continue; }
            let mut real = false;
            while i < b.len() && (b[i].is_ascii_digit() || b[i] == b'.') { real |= b[i] == b'.'; i += 1; }
            if matches!(b.get(i), Some(b'e' | b'E')) { real = true; i += 1; if matches!(b.get(i), Some(b'+' | b'-')) { i += 1; } while i < b.len() && b[i].is_ascii_digit() { i += 1; } }
            let n = &t[s..i];
            match b.get(i) { Some(b'u' | b'U') => { i += 1; l.push(Tok::Uint(n.parse().map_err(|_| n.to_string())?)); } Some(b'f' | b'F') => { i += 1; l.push(Tok::Float(n.parse().map_err(|_| n.to_string())?)); }
                _ if real => l.push(Tok::Float(n.parse().map_err(|_| n.to_string())?)), _ => l.push(Tok::Int(n.parse().map_err(|_| n.to_string())?)) }
            continue;
        }
        let p = SIGNS.iter().find(|p| t[i..].starts_with(**p)).ok_or_else(|| format!("what is {:?}", &t[i..].chars().next()))?;
        l.push(Tok::P(p)); i += p.len();
    }
    Ok(l)
}

#[derive(Clone)]
struct Macro { args: Option<Vec<Rc<str>>>, body: Vec<Tok> }
type Macros = HashMap<Rc<str>, Macro>;
fn is(t: Option<&Tok>, p: &str) -> bool { matches!(t, Some(Tok::P(q)) if *q == p) }
fn full(l: &[Tok], m: &Macros, not: &mut Vec<Rc<str>>, out: &mut Vec<Tok>) {
    let mut i = 0;
    while i < l.len() {
        let Tok::Id(n) = &l[i] else { out.push(l[i].clone()); i += 1; continue };
        let Some(d) = m.get(n).filter(|_| !not.contains(n)) else { out.push(l[i].clone()); i += 1; continue };
        i += 1;
        let mut body = d.body.clone();
        if let Some(names) = &d.args {
            if !is(l.get(i), "(") { out.push(l[i - 1].clone()); continue; }
            let (mut args, mut deep) = (vec![vec![]], 0); i += 1;
            while i < l.len() { match &l[i] { Tok::P("(" | "[") => { deep += 1; args.last_mut().unwrap().push(l[i].clone()); } Tok::P(")") if deep == 0 => break, Tok::P(")" | "]") => { deep -= 1; args.last_mut().unwrap().push(l[i].clone()); } Tok::P(",") if deep == 0 => args.push(vec![]), t => args.last_mut().unwrap().push(t.clone()) } i += 1; }
            i += 1;
            let args: Vec<Vec<Tok>> = args.iter().map(|a| { let mut o = vec![]; full(a, m, not, &mut o); o }).collect();
            body = d.body.iter().flat_map(|t| match t { Tok::Id(a) => names.iter().position(|n| n == a).and_then(|k| args.get(k).cloned()).unwrap_or_else(|| vec![t.clone()]), _ => vec![t.clone()] }).collect();
        }
        not.push(n.clone()); full(&body, m, not, out); not.pop();
    }
}
/** the worth of an #if */
fn worth(l: &[Tok], m: &Macros) -> Result<i64, String> {
    let mut a = vec![]; let mut i = 0;
    while i < l.len() { if matches!(&l[i], Tok::Id(n) if &**n == "defined") { let par = is(l.get(i + 1), "("); let at = i + 1 + par as usize; let Some(Tok::Id(n)) = l.get(at) else { return Err("defined what".into()) }; a.push(Tok::Int(m.contains_key(n) as i64)); i = at + 1 + par as usize; } else { a.push(l[i].clone()); i += 1; } }
    let mut b = vec![]; full(&a, m, &mut vec![], &mut b);
    const LEVELS: [&[&str]; 9] = [&["||"], &["&&"], &["|"], &["^"], &["&"], &["==", "!="], &["<", ">", "<=", ">="], &["+", "-"], &["*", "/", "%"]];
    fn at(b: &[Tok], i: &mut usize, lev: usize) -> Result<i64, String> {
        if lev == LEVELS.len() {
            let t = b.get(*i).cloned(); *i += 1;
            return match t { Some(Tok::Int(v)) => Ok(v), Some(Tok::Uint(v)) => Ok(v as i64), Some(Tok::Float(v)) => Ok(v as i64), Some(Tok::Id(_)) => Ok(0), Some(Tok::P("!")) => Ok((at(b, i, lev)? == 0) as i64), Some(Tok::P("-")) => Ok(-at(b, i, lev)?), Some(Tok::P("(")) => { let v = at(b, i, 0)?; *i += 1; Ok(v) } t => Err(format!("#if {t:?}")) };
        }
        let mut x = at(b, i, lev + 1)?;
        while let Some(Tok::P(p)) = b.get(*i).filter(|t| matches!(t, Tok::P(p) if LEVELS[lev].contains(p))) {
            let p = *p; *i += 1; let y = at(b, i, lev + 1)?;
            x = match p { "||" => (x != 0 || y != 0) as i64, "&&" => (x != 0 && y != 0) as i64, "|" => x | y, "^" => x ^ y, "&" => x & y, "==" => (x == y) as i64, "!=" => (x != y) as i64, "<" => (x < y) as i64, ">" => (x > y) as i64, "<=" => (x <= y) as i64, ">=" => (x >= y) as i64, "+" => x + y, "-" => x - y, "*" => x * y, "/" => x.checked_div(y).unwrap_or(0), _ => x.checked_rem(y).unwrap_or(0) };
        }
        Ok(x)
    }
    at(&b, &mut 0, 0)
}

pub fn read(src: &str) -> Result<Vec<Tok>, String> {
    // comments out, their lines kept; a line that goes on made one
    let (mut t, b, mut i) = (String::with_capacity(src.len()), src.as_bytes(), 0);
    let mut from = 0;
    while i < b.len() {
        match (b[i], b.get(i + 1)) {
            (b'/', Some(b'/')) => { t.push_str(&src[from..i]); while i < b.len() && b[i] != b'\n' { i += 1; } from = i; }
            (b'/', Some(b'*')) => { t.push_str(&src[from..i]); t.push(' '); let e = src[i + 2..].find("*/").map_or(b.len(), |e| i + 2 + e + 2); t.extend(src[i..e].chars().filter(|c| *c == '\n')); i = e; from = i; }
            (b'\\', Some(b'\n')) => { t.push_str(&src[from..i]); i += 2; from = i; }
            _ => i += 1,
        }
    }
    t.push_str(&src[from..]);
    let one = |v: i64| Macro { args: None, body: vec![Tok::Int(v)] };
    let mut m: Macros = [("GL_ES", 1), ("__VERSION__", 300), ("GL_FRAGMENT_PRECISION_HIGH", 1)].into_iter().map(|(k, v)| (k.into(), one(v))).collect();
    // of each #if: is this part on, has one been, is what is round it on
    let (mut ifs, mut out, mut plain): (Vec<(bool, bool, bool)>, _, String) = (vec![], vec![], String::new());
    for line in t.lines() {
        let s = line.trim_start();
        let on = ifs.last().is_none_or(|i| i.0);
        let Some(d) = s.strip_prefix('#') else { if on { plain.push_str(line); plain.push('\n'); } continue };
        let d = d.trim_start(); let (what, rest) = d.split_at(d.find(|c: char| !c.is_ascii_alphabetic()).unwrap_or(d.len()));
        if !plain.is_empty() && matches!(what, "define" | "undef") && on { let l = words(&plain)?; full(&l, &m, &mut vec![], &mut out); plain.clear(); }
        let name = || -> Rc<str> { rest.split_whitespace().next().unwrap_or("").into() };
        match what {
            "ifdef" => { let v = on && m.contains_key(&name()); ifs.push((v, v, on)); }
            "ifndef" => { let v = on && !m.contains_key(&name()); ifs.push((v, v, on)); }
            "if" => { let v = on && worth(&words(rest)?, &m)? != 0; ifs.push((v, v, on)); }
            "elif" => { let (_, been, round) = ifs.pop().ok_or("#elif alone")?; let v = round && !been && worth(&words(rest)?, &m)? != 0; ifs.push((v, been || v, round)); }
            "else" => { let (_, been, round) = ifs.pop().ok_or("#else alone")?; ifs.push((round && !been, true, round)); }
            "endif" => { ifs.pop().ok_or("#endif alone")?; }
            "define" if on => {
                let r = rest.trim_start(); let n = r.find(|c: char| !(c.is_ascii_alphanumeric() || c == '_')).unwrap_or(r.len()); let (name, body) = r.split_at(n);
                let (args, body) = if let Some(b) = body.strip_prefix('(') { let e = b.find(')').ok_or("#define (")?; (Some(b[..e].split(',').map(|a| a.trim().into()).filter(|a: &Rc<str>| !a.is_empty()).collect()), &b[e + 1..]) } else { (None, body) };
                m.insert(name.into(), Macro { args, body: words(body)? });
            }
            "undef" if on => { m.remove(&name()); }
            "error" if on => return Err(rest.trim().into()),
            _ => {}
        }
    }
    let l = words(&plain)?; full(&l, &m, &mut vec![], &mut out);
    Ok(out)
}
