//! JSON as it is written: its numbers and words are kept letter for letter.
pub enum J { Word(String), List(Vec<J>), Map(Vec<(String, J)>) }
struct Read<'a> { b: &'a [u8], at: usize, s: &'a str }
impl Read<'_> {
    fn skip(&mut self) { while self.at < self.b.len() && self.b[self.at].is_ascii_whitespace() { self.at += 1 } }
    fn is(&mut self, c: u8) -> bool { self.skip(); let y = self.b.get(self.at) == Some(&c); if y { self.at += 1 } y }
    fn word(&mut self) -> Result<String, String> {
        self.skip();
        let from = self.at;
        if self.b.get(from) == Some(&b'"') {
            self.at += 1;
            while let Some(c) = self.b.get(self.at) { self.at += if *c == b'\\' { 2 } else { 1 }; if *c == b'"' { return Ok(self.s[from..self.at].into()) } }
            return Err("A text in it has no end".into());
        }
        while self.b.get(self.at).is_some_and(|c| c.is_ascii_alphanumeric() || b"+-.".contains(c)) { self.at += 1 }
        let w = &self.s[from..self.at];
        if matches!(w, "true" | "false" | "null") || (w.starts_with(|c: char| c == '-' || c.is_ascii_digit()) && w.parse::<f64>().is_ok()) { Ok(w.into()) } else { Err(format!("It is not JSON: line {}", self.s[..from].matches('\n').count() + 1)) }
    }
    fn any(&mut self, deep: u32) -> Result<J, String> {
        if deep > 200 { return Err("It is too deep".into()) }
        if self.is(b'[') { let mut l = vec![]; if self.is(b']') { return Ok(J::List(l)) } loop { l.push(self.any(deep + 1)?); if self.is(b']') { return Ok(J::List(l)) } if !self.is(b',') { return Err("A list in it is not ended".into()) } } }
        if self.is(b'{') { let mut l = vec![]; if self.is(b'}') { return Ok(J::Map(l)) } loop { self.skip(); if self.b.get(self.at) != Some(&b'"') { return Err("A name in it has no quotes".into()) } let k = self.word()?; if !self.is(b':') { return Err(format!("There is no : after {k}")) } l.push((k, self.any(deep + 1)?)); if self.is(b'}') { return Ok(J::Map(l)) } if !self.is(b',') { return Err("A { in it is not ended".into()) } } }
        Ok(J::Word(self.word()?))
    }
}
pub fn read(s: &str) -> Result<J, String> { let mut r = Read { b: s.as_bytes(), at: 0, s }; let j = r.any(0)?; r.skip(); if r.at < s.len() { Err("There is more after its end".into()) } else { Ok(j) } }
impl J {
    pub fn sort(&mut self) { match self { J::Map(l) => { l.sort_by(|a, b| a.0.cmp(&b.0)); l.iter_mut().for_each(|x| x.1.sort()) } J::List(l) => l.iter_mut().for_each(J::sort), J::Word(_) => {} } }
    /// `pad`: none, all on one line
    pub fn write(&self, pad: Option<usize>, o: &mut String) {
        let line = |o: &mut String, n: usize| if pad.is_some() { o.push('\n'); o.extend(std::iter::repeat_n(' ', n)) };
        let (at, next) = (pad.unwrap_or(0), pad.map(|p| p + 2));
        match self {
            J::Word(w) => o.push_str(w),
            J::List(l) if l.is_empty() => o.push_str("[]"),
            J::Map(l) if l.is_empty() => o.push_str("{}"),
            J::List(l) => { o.push('['); for (i, x) in l.iter().enumerate() { if i > 0 { o.push(',') } line(o, at + 2); x.write(next, o) } line(o, at); o.push(']') }
            J::Map(l) => { o.push('{'); for (i, (k, x)) in l.iter().enumerate() { if i > 0 { o.push(',') } line(o, at + 2); o.push_str(k); o.push_str(if pad.is_some() { ": " } else { ":" }); x.write(next, o) } line(o, at); o.push('}') }
        }
    }
}
