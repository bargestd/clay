//! JSON as strangers send it: read strictly, keys in the order they came, numbers kept as they were written. (clay-doc's own
//! reader takes only what JSON.stringify wrote.)
#[derive(Clone, Debug, PartialEq)]
pub enum J { Null, Bool(bool), Num(String), Str(String), List(Vec<J>), Obj(Vec<(String, J)>) }

const DEEP: usize = 200;
struct R<'a> { t: &'a str, b: &'a [u8], i: usize }

pub fn parse(t: &str) -> Result<J, String> {
    let mut r = R { t, b: t.as_bytes(), i: 0 };
    let v = r.value(0)?;
    r.gap();
    if r.i < r.b.len() { return r.bad(); }
    Ok(v)
}
impl R<'_> {
    fn bad<T>(&self) -> Result<T, String> { Err(format!("not JSON at character {}", self.i)) }
    fn gap(&mut self) { while matches!(self.b.get(self.i), Some(b' ' | b'\n' | b'\r' | b'\t')) { self.i += 1; } }
    fn word(&mut self, w: &str, v: J) -> Result<J, String> { if self.t[self.i..].starts_with(w) { self.i += w.len(); Ok(v) } else { self.bad() } }
    fn value(&mut self, d: usize) -> Result<J, String> {
        if d > DEEP { return Err("too deep".into()); }
        self.gap();
        match self.b.get(self.i) {
            Some(b'{') => {
                self.i += 1;
                let mut o: Vec<(String, J)> = vec![];
                self.gap();
                if self.b.get(self.i) == Some(&b'}') { self.i += 1; return Ok(J::Obj(o)); }
                loop {
                    self.gap();
                    let k = self.string()?;
                    self.gap();
                    if self.b.get(self.i) != Some(&b':') { return self.bad(); }
                    self.i += 1;
                    o.push((k, self.value(d + 1)?));
                    self.gap();
                    match self.b.get(self.i) { Some(b',') => self.i += 1, Some(b'}') => { self.i += 1; return Ok(J::Obj(o)); } _ => return self.bad() }
                }
            }
            Some(b'[') => {
                self.i += 1;
                let mut l = vec![];
                self.gap();
                if self.b.get(self.i) == Some(&b']') { self.i += 1; return Ok(J::List(l)); }
                loop {
                    l.push(self.value(d + 1)?);
                    self.gap();
                    match self.b.get(self.i) { Some(b',') => self.i += 1, Some(b']') => { self.i += 1; return Ok(J::List(l)); } _ => return self.bad() }
                }
            }
            Some(b'"') => self.string().map(J::Str),
            Some(b't') => self.word("true", J::Bool(true)),
            Some(b'f') => self.word("false", J::Bool(false)),
            Some(b'n') => self.word("null", J::Null),
            _ => self.number(),
        }
    }
    fn digits(&mut self) -> usize { let a = self.i; while self.b.get(self.i).is_some_and(|c| c.is_ascii_digit()) { self.i += 1; } self.i - a }
    fn number(&mut self) -> Result<J, String> {
        let a = self.i;
        if self.b.get(self.i) == Some(&b'-') { self.i += 1; }
        let zero = self.b.get(self.i) == Some(&b'0');
        let n = self.digits();
        if n == 0 || (zero && n > 1) { return self.bad(); }
        if self.b.get(self.i) == Some(&b'.') { self.i += 1; if self.digits() == 0 { return self.bad(); } }
        if matches!(self.b.get(self.i), Some(b'e' | b'E')) {
            self.i += 1;
            if matches!(self.b.get(self.i), Some(b'+' | b'-')) { self.i += 1; }
            if self.digits() == 0 { return self.bad(); }
        }
        Ok(J::Num(self.t[a..self.i].into()))
    }
    fn hex4(&mut self) -> Result<u32, String> {
        let h = self.b.get(self.i..self.i + 4).filter(|h| h.iter().all(|c| c.is_ascii_hexdigit()));
        let Some(h) = h else { return self.bad() };
        self.i += 4;
        Ok(h.iter().fold(0, |n, c| n * 16 + (*c as char).to_digit(16).unwrap()))
    }
    fn string(&mut self) -> Result<String, String> {
        if self.b.get(self.i) != Some(&b'"') { return self.bad(); }
        self.i += 1;
        let (mut out, mut from) = (String::new(), self.i);
        loop {
            match self.b.get(self.i) {
                Some(b'"') => { out.push_str(&self.t[from..self.i]); self.i += 1; return Ok(out); }
                Some(b'\\') => {
                    out.push_str(&self.t[from..self.i]);
                    self.i += 2;
                    match self.b.get(self.i - 1) {
                        Some(b'n') => out.push('\n'), Some(b't') => out.push('\t'), Some(b'r') => out.push('\r'), Some(b'b') => out.push('\u{8}'), Some(b'f') => out.push('\u{c}'),
                        Some(c @ (b'"' | b'\\' | b'/')) => out.push(*c as char),
                        Some(b'u') => {
                            let mut c = self.hex4()?;
                            if (0xd800..0xdc00).contains(&c) && self.b.get(self.i..self.i + 2) == Some(b"\\u") {
                                let back = self.i;
                                self.i += 2;
                                let lo = self.hex4()?;
                                if (0xdc00..0xe000).contains(&lo) { c = 0x10000 + ((c - 0xd800) << 10) + (lo - 0xdc00); } else { self.i = back; }
                            }
                            out.push(char::from_u32(c).unwrap_or('\u{fffd}'));
                        }
                        _ => return self.bad(),
                    }
                    from = self.i;
                }
                Some(c) if *c >= 0x20 => self.i += 1,
                _ => return self.bad(),
            }
        }
    }
}

/** a string as JSON.stringify writes it */
pub fn quote(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""), '\\' => o.push_str("\\\\"), '\n' => o.push_str("\\n"), '\r' => o.push_str("\\r"), '\t' => o.push_str("\\t"), '\u{8}' => o.push_str("\\b"), '\u{c}' => o.push_str("\\f"),
            c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}
impl J {
    pub fn get(&self, k: &str) -> Option<&J> { match self { J::Obj(o) => o.iter().rev().find(|e| e.0 == k).map(|e| &e.1), _ => None } }
    pub fn str(&self) -> Option<&str> { match self { J::Str(s) => Some(s), _ => None } }
    pub fn list(&self) -> Option<&[J]> { match self { J::List(l) => Some(l), _ => None } }
    pub fn is_obj(&self) -> bool { matches!(self, J::Obj(_)) }
    pub fn is(&self, n: f64) -> bool { matches!(self, J::Num(t) if t.parse::<f64>() == Ok(n)) }
    /** as JSON.stringify(value) writes it */
    pub fn text(&self) -> String { let mut s = String::new(); self.put(&mut s, None, 0); s }
    /** as JSON.stringify(value, null, 2) writes it */
    pub fn pretty(&self) -> String { let mut s = String::new(); self.put(&mut s, Some(2), 0); s }
    fn put(&self, s: &mut String, by: Option<usize>, d: usize) {
        let line = |s: &mut String, d: usize| if let Some(n) = by { s.push('\n'); for _ in 0..n * d { s.push(' '); } };
        match self {
            J::Null => s.push_str("null"), J::Bool(b) => s.push_str(if *b { "true" } else { "false" }), J::Num(n) => s.push_str(n), J::Str(t) => s.push_str(&quote(t)),
            J::List(l) if l.is_empty() => s.push_str("[]"),
            J::Obj(o) if o.is_empty() => s.push_str("{}"),
            J::List(l) => { s.push('['); for (i, v) in l.iter().enumerate() { if i > 0 { s.push(','); } line(s, d + 1); v.put(s, by, d + 1); } line(s, d); s.push(']'); }
            J::Obj(o) => { s.push('{'); for (i, (k, v)) in o.iter().enumerate() { if i > 0 { s.push(','); } line(s, d + 1); s.push_str(&quote(k)); s.push(':'); if by.is_some() { s.push(' '); } v.put(s, by, d + 1); } line(s, d); s.push('}'); }
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn there_and_back() {
        for t in ["{\"b\":1,\"a\":[1,-2.5e3,true,null,\"x\\n\\\"é\"],\"o\":{},\"l\":[]}", "\"\"", "0", "[[[]]]"] { assert_eq!(parse(t).unwrap().text(), t); }
        assert_eq!(parse(" { \"a\" : [ 1 , 2 ] } ").unwrap().pretty(), "{\n  \"a\": [\n    1,\n    2\n  ]\n}");
        assert_eq!(parse("\"\\ud83d\\ude00\\u00e9\"").unwrap(), J::Str("😀é".into()));
    }
    #[test]
    fn refused() {
        for t in ["", "{", "[1,]", "{\"a\":1,}", "{a:1}", "01", "1.", "-", "\"\n\"", "\"\\x\"", "nul", "1 2", "\"\\u12\"", "\"", "{\"a\" 1}", "é"] { assert!(parse(t).is_err(), "{t}"); }
        assert!(parse(&"[".repeat(100_000)).is_err());
    }
}
