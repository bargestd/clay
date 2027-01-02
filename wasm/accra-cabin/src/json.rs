//! As much of JSON as a design's file is (src/npc/cabins/<id>.json): read once when an inside is made. What is asked for and is not there is noted by name.
use std::cell::RefCell;
pub enum J { Nil, Flag(bool), Num(f32), Text(String), List(Vec<J>), Map(Vec<(String, J)>) }
struct Read<'a> { b: &'a [u8], at: usize }
impl Read<'_> {
    fn next(&mut self) -> u8 { while self.at < self.b.len() && self.b[self.at] <= b' ' { self.at += 1; } self.b.get(self.at).copied().unwrap_or(0) }
    fn eat(&mut self, c: u8) -> bool { let y = self.next() == c; if y { self.at += 1; } y }
    fn bad<T>(&self, what: &str) -> Result<T, String> { Err(format!("{what} at {}", self.at)) }
    fn text(&mut self) -> Result<String, String> {
        if !self.eat(b'"') { return self.bad("a name wanted"); }
        let from = self.at; while self.at < self.b.len() && self.b[self.at] != b'"' { self.at += if self.b[self.at] == b'\\' { 2 } else { 1 }; }
        let s = String::from_utf8_lossy(self.b.get(from..self.at).unwrap_or(&[])).into_owned(); if self.eat(b'"') { Ok(s) } else { self.bad("a name without its end") }
    }
    fn value(&mut self) -> Result<J, String> {
        match self.next() {
            b'{' => { self.at += 1; let mut m = vec![]; if self.eat(b'}') { return Ok(J::Map(m)); } loop { let k = self.text()?; if !self.eat(b':') { return self.bad(": wanted"); } m.push((k, self.value()?)); if self.eat(b'}') { return Ok(J::Map(m)); } if !self.eat(b',') { return self.bad(", or } wanted"); } } }
            b'[' => { self.at += 1; let mut l = vec![]; if self.eat(b']') { return Ok(J::List(l)); } loop { l.push(self.value()?); if self.eat(b']') { return Ok(J::List(l)); } if !self.eat(b',') { return self.bad(", or ] wanted"); } } }
            b'"' => Ok(J::Text(self.text()?)),
            _ => {
                let from = self.at; while self.at < self.b.len() && !matches!(self.b[self.at], b',' | b']' | b'}' | 0..=b' ') { self.at += 1; }
                match std::str::from_utf8(&self.b[from..self.at]).unwrap_or("") { "null" => Ok(J::Nil), "true" => Ok(J::Flag(true)), "false" => Ok(J::Flag(false)), n => n.parse().map(J::Num).or_else(|_| self.bad("a number wanted")) }
            }
        }
    }
}
pub fn read(text: &str) -> Result<J, String> { let mut r = Read { b: text.as_bytes(), at: 0 }; let v = r.value()?; if r.next() != 0 { return r.bad("more than one thing"); } Ok(v) }

/// a value with the way to it, for what is missing to be told by name
pub struct At<'a> { pub v: &'a J, pub way: String, pub lost: &'a RefCell<Vec<String>> }
impl<'a> At<'a> {
    pub fn get(&self, k: &str) -> At<'a> { let v = if let J::Map(m) = self.v { m.iter().find(|x| x.0 == k).map(|x| &x.1) } else { None }; At { v: v.unwrap_or(&J::Nil), way: if self.way.is_empty() { k.into() } else { format!("{}.{k}", self.way) }, lost: self.lost } }
    fn none<T: Default>(&self, what: &str) -> T { self.lost.borrow_mut().push(format!("{}: {what}", self.way)); T::default() }
    pub fn nil(&self) -> bool { matches!(self.v, J::Nil) }
    pub fn yes(&self) -> bool { if let J::Flag(x) = self.v { *x } else { self.none("true or false wanted") } }
    pub fn n(&self) -> f32 { if let J::Num(x) = self.v { *x } else { self.none("a number wanted") } }
    pub fn text(&self) -> String { if let J::Text(x) = self.v { x.clone() } else { self.none("a name wanted") } }
    pub fn all(&self) -> Vec<At<'a>> { if let J::List(l) = self.v { l.iter().enumerate().map(|(k, v)| At { v, way: format!("{}[{k}]", self.way), lost: self.lost }).collect() } else { self.none("a list wanted") } }
    pub fn list(&self) -> Vec<f32> { self.all().iter().map(|x| x.n()).collect() }
    pub fn some<const N: usize>(&self) -> [f32; N] { self.list().try_into().unwrap_or_else(|_| { self.none::<()>(&format!("{N} numbers wanted")); [0.0; N] }) }
    pub fn pairs(&self) -> Vec<(f32, f32)> { let l: Vec<(f32, f32)> = self.all().iter().map(|x| x.some::<2>().into()).collect(); if l.is_empty() || l.windows(2).any(|w| w[1].0 < w[0].0) { self.none::<()>("a line wanted: one place or more, in order"); } l }
}
