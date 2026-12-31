//! A shader's words as a tree.
use crate::lex::Tok;
use std::collections::HashMap;
use std::rc::Rc;
pub type Name = Rc<str>;

#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum S { B, I, U, F }
#[derive(Clone, Copy, PartialEq, Eq, Hash, Debug)]
pub enum Dim { D2, Array, Cube, D3 }
#[derive(Clone, PartialEq, Eq, Hash, Debug)]
pub enum Ty { Void, One(S), Vec(S, u8), Mat(u8, u8), Struct(Name), Array(Box<Ty>, usize), Tex(Dim, S, bool) }
impl Ty {
    pub fn scalar(&self) -> S { match self { Ty::One(s) | Ty::Vec(s, _) => *s, _ => S::F } }
    pub fn n(&self) -> usize { match self { Ty::Vec(_, n) => *n as usize, Ty::Mat(c, r) => *c as usize * *r as usize, _ => 1 } }
    pub fn of(s: S, n: usize) -> Ty { if n == 1 { Ty::One(s) } else { Ty::Vec(s, n as u8) } }
}
pub fn named(n: &str) -> Option<Ty> {
    Some(match n {
        "void" => Ty::Void, "bool" => Ty::One(S::B), "int" => Ty::One(S::I), "uint" => Ty::One(S::U), "float" => Ty::One(S::F),
        "vec2" | "vec3" | "vec4" => Ty::Vec(S::F, n.as_bytes()[3] - 48), "ivec2" | "ivec3" | "ivec4" => Ty::Vec(S::I, n.as_bytes()[4] - 48), "uvec2" | "uvec3" | "uvec4" => Ty::Vec(S::U, n.as_bytes()[4] - 48), "bvec2" | "bvec3" | "bvec4" => Ty::Vec(S::B, n.as_bytes()[4] - 48),
        "mat2" | "mat3" | "mat4" => Ty::Mat(n.as_bytes()[3] - 48, n.as_bytes()[3] - 48),
        _ if n.len() == 6 && n.starts_with("mat") && n.as_bytes()[4] == b'x' => Ty::Mat(n.as_bytes()[3] - 48, n.as_bytes()[5] - 48),
        _ => { let (s, r) = match n.as_bytes()[0] { b'u' => (S::U, &n[1..]), b'i' => (S::I, &n[1..]), _ => (S::F, n) }; match r { "sampler2D" => Ty::Tex(Dim::D2, s, false), "sampler2DArray" => Ty::Tex(Dim::Array, s, false), "samplerCube" => Ty::Tex(Dim::Cube, s, false), "sampler3D" => Ty::Tex(Dim::D3, s, false), "sampler2DShadow" => Ty::Tex(Dim::D2, s, true), "sampler2DArrayShadow" => Ty::Tex(Dim::Array, s, true), "samplerCubeShadow" => Ty::Tex(Dim::Cube, s, true), _ => return None } }
    })
}
#[derive(Clone, Debug)]
pub enum E { F(f64), I(i64), U(u64), B(bool), Var(Name), Call(Name, Vec<E>), Make(Ty, Vec<E>), At(Box<E>, Box<E>), Dot(Box<E>, Name), Un(&'static str, Box<E>), Bin(&'static str, Box<E>, Box<E>), Set(&'static str, Box<E>, Box<E>), If(Box<E>, Box<E>, Box<E>), /** ++ and --: is what comes of it the old value */ Step(&'static str, Box<E>, bool), Both(Box<E>, Box<E>), Len(Box<E>) }
#[derive(Clone, Debug)]
pub enum St { Var { ty: Ty, name: Name, init: Option<E>, fixed: bool }, Do(E), Block(Vec<St>), If(E, Box<St>, Option<Box<St>>), For(Vec<St>, Option<E>, Option<E>, Box<St>), Until(Box<St>, E), Switch(E, Vec<(Vec<Option<E>>, Vec<St>)>), Return(Option<E>), Discard, Break, Continue }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Way { In, Out, Both }
#[derive(Clone, Debug)]
pub struct Param { pub ty: Ty, pub name: Name, pub way: Way }
#[derive(Clone, Debug)]
pub struct Fun { pub name: Name, pub ret: Ty, pub params: Vec<Param>, pub body: Vec<St> }
#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Kind { Plain, Const, Uniform, In, Out }
#[derive(Clone, Debug)]
pub struct Global { pub kind: Kind, pub ty: Ty, pub name: Name, pub init: Option<E>, pub flat: bool, pub at: Option<usize> }
#[derive(Clone, Debug)]
pub struct Block { pub name: Name, pub inst: Option<Name>, pub fields: Vec<(Name, Ty)> }
#[derive(Default, Debug)]
pub struct Tree { pub structs: Vec<(Name, Vec<(Name, Ty)>)>, pub globals: Vec<Global>, pub blocks: Vec<Block>, pub funs: Vec<Fun> }

type R<T> = Result<T, String>;
struct P { l: Vec<Tok>, i: usize, t: Tree, fixed: HashMap<Name, i64> }
const LEVELS: [&[&str]; 11] = [&["||"], &["^^"], &["&&"], &["|"], &["^"], &["&"], &["==", "!="], &["<", ">", "<=", ">="], &["<<", ">>"], &["+", "-"], &["*", "/", "%"]];
impl P {
    fn at(&self) -> &Tok { self.l.get(self.i).unwrap_or(&Tok::End) }
    fn is(&self, p: &str) -> bool { matches!(self.at(), Tok::P(q) if *q == p) }
    fn word(&self, w: &str) -> bool { matches!(self.at(), Tok::Id(q) if &**q == w) }
    fn eat(&mut self, p: &str) -> bool { let y = self.is(p); self.i += y as usize; y }
    fn eat_word(&mut self, w: &str) -> bool { let y = self.word(w); self.i += y as usize; y }
    fn need(&mut self, p: &str) -> R<()> { if self.eat(p) { Ok(()) } else { Err(format!("{p} wanted, at {:?}", &self.l[self.i.saturating_sub(8)..(self.i + 4).min(self.l.len())])) } }
    fn id(&mut self) -> R<Name> { if let Tok::Id(n) = self.at().clone() { self.i += 1; Ok(n) } else { Err(format!("a name wanted, at {:?}", &self.l[self.i.saturating_sub(6)..(self.i + 3).min(self.l.len())])) } }
    fn kind(&self, k: usize) -> Option<Ty> { let Some(Tok::Id(n)) = self.l.get(k) else { return None }; named(n).or_else(|| self.t.structs.iter().any(|s| s.0 == *n).then(|| Ty::Struct(n.clone()))) }
    /** a number known now */
    fn known(&self, e: &E) -> R<i64> { Ok(match e { E::I(v) => *v, E::U(v) => *v as i64, E::Var(n) => *self.fixed.get(n).ok_or(format!("{n} is not known"))?, E::Un("-", a) => -self.known(a)?, E::Make(Ty::One(_), a) if a.len() == 1 => self.known(&a[0])?,
        E::Bin(o, a, b) => { let (a, b) = (self.known(a)?, self.known(b)?); match *o { "+" => a + b, "-" => a - b, "*" => a * b, "/" => a / b, "%" => a % b, "<<" => a << b, ">>" => a >> b, _ => return Err(format!("{o} in a size")) } } _ => return Err(format!("a size: {e:?}")) }) }
    fn sizes(&mut self, mut ty: Ty, init: bool) -> R<Ty> { let mut l = vec![]; while self.eat("[") { l.push(if self.is("]") && init { 0 } else { let e = self.expr()?; self.known(&e)? as usize }); self.need("]")?; } for n in l.into_iter().rev() { ty = Ty::Array(Box::new(ty), n); } Ok(ty) }
    fn ty(&mut self) -> R<Ty> { let t = self.kind(self.i).ok_or_else(|| format!("a type wanted, at {:?}", &self.l[self.i..(self.i + 6).min(self.l.len())]))?; self.i += 1; self.sizes(t, true) }

    fn expr(&mut self) -> R<E> { let mut a = self.set()?; while self.eat(",") { a = E::Both(Box::new(a), Box::new(self.set()?)); } Ok(a) }
    fn set(&mut self) -> R<E> {
        let a = self.level(0)?;
        if self.eat("?") { let b = self.expr()?; self.need(":")?; let c = self.set()?; return Ok(E::If(Box::new(a), Box::new(b), Box::new(c))); }
        if let Tok::P(p @ ("=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>=")) = *self.at() { self.i += 1; let b = self.set()?; return Ok(E::Set(&p[..p.len() - 1], Box::new(a), Box::new(b))); }
        Ok(a)
    }
    fn level(&mut self, k: usize) -> R<E> {
        if k == LEVELS.len() { return self.unary(); }
        let mut a = self.level(k + 1)?;
        while let Tok::P(p) = *self.at() { if !LEVELS[k].contains(&p) { break; } self.i += 1; a = E::Bin(p, Box::new(a), Box::new(self.level(k + 1)?)); }
        Ok(a)
    }
    fn unary(&mut self) -> R<E> {
        if let Tok::P(p @ ("-" | "+" | "!" | "~" | "++" | "--")) = *self.at() { self.i += 1; let a = self.unary()?; return Ok(match (p, a) { ("+", a) => a, ("-", E::F(v)) => E::F(-v), ("-", E::I(v)) => E::I(-v), ("++" | "--", a) => E::Step(&p[1..], Box::new(a), false), (_, a) => E::Un(p, Box::new(a)) }); }
        let mut a = self.first()?;
        loop {
            if self.eat("[") { let i = self.expr()?; self.need("]")?; a = E::At(Box::new(a), Box::new(i)); }
            else if self.eat(".") { let n = self.id()?; if &*n == "length" && self.eat("(") { self.need(")")?; a = E::Len(Box::new(a)); } else { a = E::Dot(Box::new(a), n); } }
            else if self.eat("++") { a = E::Step("+", Box::new(a), true); } else if self.eat("--") { a = E::Step("-", Box::new(a), true); } else { return Ok(a); }
        }
    }
    fn args(&mut self) -> R<Vec<E>> { let mut l = vec![]; self.need("(")?; if self.eat(")") { return Ok(l); } if self.word("void") { self.i += 1; self.need(")")?; return Ok(l); } loop { l.push(self.set()?); if self.eat(")") { return Ok(l); } self.need(",")?; } }
    fn first(&mut self) -> R<E> {
        let t = self.at().clone();
        if self.kind(self.i).is_some() { let ty = self.ty()?; let a = self.args()?; let ty = match ty { Ty::Array(t, 0) => Ty::Array(t, a.len()), t => t }; return Ok(E::Make(ty, a)); }
        self.i += 1;
        Ok(match t { Tok::Float(v) => E::F(v), Tok::Int(v) => E::I(v), Tok::Uint(v) => E::U(v), Tok::P("(") => { let e = self.expr()?; self.need(")")?; e }
            Tok::Id(n) if &*n == "true" => E::B(true), Tok::Id(n) if &*n == "false" => E::B(false), Tok::Id(n) if self.is("(") => E::Call(n, self.args()?), Tok::Id(n) => E::Var(n),
            _ => { self.i -= 1; return Err(format!("what is this, at {:?}", &self.l[self.i.saturating_sub(8)..(self.i + 4).min(self.l.len())])) } })
    }
    fn quiet(&mut self) { while ["highp", "mediump", "lowp", "in", "smooth", "centroid", "invariant"].iter().any(|w| self.eat_word(w)) {} }
    fn decl(&mut self) -> R<Vec<St>> {
        let mut fixed = false; loop { self.quiet(); if self.eat_word("const") { fixed = true; } else { break; } }
        let ty = self.ty()?; let mut l = vec![];
        loop {
            let name = self.id()?; let mut t = self.sizes(ty.clone(), true)?; let init = if self.eat("=") { Some(self.set()?) } else { None };
            if let (Ty::Array(_, n @ 0), Some(E::Make(_, a))) = (&mut t, &init) { *n = a.len(); }
            if fixed { if let Some(v) = init.as_ref().and_then(|e| self.known(e).ok()) { self.fixed.insert(name.clone(), v); } }
            l.push(St::Var { ty: t, name, init, fixed }); if !self.eat(",") { break; }
        }
        self.need(";")?; Ok(l)
    }
    fn is_decl(&self) -> bool { matches!(self.at(), Tok::Id(n) if ["const", "highp", "mediump", "lowp"].contains(&&**n)) || (self.kind(self.i).is_some() && !matches!(self.l.get(self.i + 1), Some(Tok::P("(" | "."))) && !{ let mut k = self.i + 1; let mut arr = false; while matches!(self.l.get(k), Some(Tok::P("["))) { arr = true; while !matches!(self.l.get(k), Some(Tok::P("]")) | None) { k += 1; } k += 1; } arr && matches!(self.l.get(k), Some(Tok::P("("))) }) }
    fn block(&mut self) -> R<Vec<St>> { self.need("{")?; let mut l = vec![]; while !self.eat("}") { self.stmt(&mut l)?; } Ok(l) }
    fn one(&mut self) -> R<Box<St>> { let mut l = vec![]; self.stmt(&mut l)?; Ok(Box::new(if l.len() == 1 && matches!(l[0], St::Block(_)) { l.pop().unwrap() } else { St::Block(l) })) }
    fn stmt(&mut self, l: &mut Vec<St>) -> R<()> {
        if self.eat(";") { return Ok(()); }
        if self.is("{") { l.push(St::Block(self.block()?)); return Ok(()); }
        if self.is_decl() { l.extend(self.decl()?); return Ok(()); }
        if self.eat_word("if") { self.need("(")?; let c = self.expr()?; self.need(")")?; let a = self.one()?; let b = if self.eat_word("else") { Some(self.one()?) } else { None }; l.push(St::If(c, a, b)); return Ok(()); }
        if self.eat_word("for") { self.need("(")?; let init = if self.eat(";") { vec![] } else if self.is_decl() { self.decl()? } else { let e = self.expr()?; self.need(";")?; vec![St::Do(e)] }; let c = if self.is(";") { None } else { Some(self.expr()?) }; self.need(";")?; let s = if self.is(")") { None } else { Some(self.expr()?) }; self.need(")")?; let b = self.one()?; l.push(St::For(init, c, s, b)); return Ok(()); }
        if self.eat_word("while") { self.need("(")?; let c = self.expr()?; self.need(")")?; let b = self.one()?; l.push(St::For(vec![], Some(c), None, b)); return Ok(()); }
        if self.eat_word("do") { let b = self.one()?; if !self.eat_word("while") { return Err("while wanted".into()); } self.need("(")?; let c = self.expr()?; self.need(")")?; self.need(";")?; l.push(St::Until(b, c)); return Ok(()); }
        if self.eat_word("switch") {
            self.need("(")?; let e = self.expr()?; self.need(")")?; self.need("{")?; let mut cs: Vec<(Vec<Option<E>>, Vec<St>)> = vec![];
            while !self.eat("}") {
                if self.word("case") || self.word("default") { let v = if self.eat_word("default") { None } else { self.i += 1; Some(self.expr()?) }; self.need(":")?; match cs.last_mut() { Some(c) if c.1.is_empty() => c.0.push(v), _ => cs.push((vec![v], vec![])) } }
                else { let mut b = vec![]; self.stmt(&mut b)?; cs.last_mut().ok_or("no case")?.1.extend(b); }
            }
            l.push(St::Switch(e, cs)); return Ok(());
        }
        let s = if self.eat_word("return") { St::Return(if self.is(";") { None } else { Some(self.expr()?) }) } else if self.eat_word("discard") { St::Discard } else if self.eat_word("break") { St::Break } else if self.eat_word("continue") { St::Continue } else { St::Do(self.expr()?) };
        self.need(";")?; l.push(s); Ok(())
    }
    fn fields(&mut self) -> R<Vec<(Name, Ty)>> { self.need("{")?; let mut l = vec![]; while !self.eat("}") { self.quiet(); let ty = self.ty()?; loop { let n = self.id()?; l.push((n, self.sizes(ty.clone(), false)?)); if !self.eat(",") { break; } } self.need(";")?; } Ok(l) }
    fn top(&mut self) -> R<()> {
        if self.eat(";") { return Ok(()); }
        if self.eat_word("precision") { while !self.eat(";") { self.i += 1; } return Ok(()); }
        if self.eat_word("struct") { let n = self.id()?; let f = self.fields()?; self.t.structs.push((n, f)); return self.need(";"); }
        let (mut kind, mut flat, mut at) = (Kind::Plain, false, None);
        loop {
            if self.eat_word("layout") { self.need("(")?; while !self.eat(")") { if self.eat_word("location") { self.need("=")?; let e = self.level(0)?; at = Some(self.known(&e)? as usize); } else { self.i += 1; } } }
            else if self.eat_word("uniform") { kind = Kind::Uniform; } else if self.eat_word("in") { kind = Kind::In; } else if self.eat_word("out") { kind = Kind::Out; } else if self.eat_word("const") { kind = Kind::Const; } else if self.eat_word("flat") { flat = true; }
            else if ["highp", "mediump", "lowp", "smooth", "centroid", "invariant"].iter().any(|w| self.eat_word(w)) {} else { break; }
        }
        if self.eat(";") { return Ok(()); }
        if kind == Kind::Uniform && matches!(self.l.get(self.i + 1), Some(Tok::P("{"))) { let name = self.id()?; let fields = self.fields()?; let inst = if self.is(";") { None } else { Some(self.id()?) }; self.t.blocks.push(Block { name, inst, fields }); return self.need(";"); }
        // (invariant gl_Position;)
        if self.kind(self.i).is_none() && matches!(self.l.get(self.i + 1), Some(Tok::P(";"))) { self.i += 2; return Ok(()); }
        let ty = self.ty()?; let name = self.id()?;
        if self.eat("(") {
            let mut params = vec![];
            if self.eat_word("void") { self.need(")")?; } else if !self.eat(")") { loop {
                let mut way = Way::In; loop { if self.eat_word("const") {} else if self.eat_word("inout") { way = Way::Both; } else if self.eat_word("out") { way = Way::Out; } else if ["in", "highp", "mediump", "lowp"].iter().any(|w| self.eat_word(w)) {} else { break; } }
                let t = self.ty()?; let n = if let Tok::Id(_) = self.at() { self.id()? } else { format!("no{}", params.len()).into() }; params.push(Param { ty: self.sizes(t, false)?, name: n, way }); if self.eat(")") { break; } self.need(",")?;
            } }
            if self.eat(";") { return Ok(()); }
            let body = self.block()?; self.t.funs.push(Fun { name, ret: ty, params, body }); return Ok(());
        }
        let mut name = name;
        loop {
            let mut t = self.sizes(ty.clone(), true)?; let init = if self.eat("=") { Some(self.set()?) } else { None };
            if let (Ty::Array(_, n @ 0), Some(E::Make(_, a))) = (&mut t, &init) { *n = a.len(); }
            if kind == Kind::Const { if let Some(v) = init.as_ref().and_then(|e| self.known(e).ok()) { self.fixed.insert(name.clone(), v); } }
            self.t.globals.push(Global { kind, ty: t, name, init, flat, at }); if !self.eat(",") { break; } name = self.id()?;
        }
        self.need(";")
    }
}
pub fn parse(src: &str) -> R<Tree> { let mut p = P { l: crate::lex::read(src)?, i: 0, t: Tree::default(), fixed: HashMap::new() }; while *p.at() != Tok::End { p.top()?; } Ok(p.t) }
