//! The tree written as WGSL. What GLSL lets a line do that WGSL does not (a value set inside another line, a part of a vector handed over to be changed,
//! x ? y : z that must not work out both) is put on lines of its own before it. Only what main() comes to is written.
use crate::tree::*;
use std::collections::{HashMap, HashSet};
use std::fmt::Write as _;

pub type R<T> = Result<T, String>;
#[derive(Clone, Debug)]
pub struct V { pub s: String, pub t: Ty, /** in a uniform block: small things in a list lie 16 bytes apart, each in a vec4 */ pub wide: bool, pub still: bool }
fn v(s: impl Into<String>, t: Ty) -> V { V { s: s.into(), t, wide: false, still: false } }
#[derive(Clone)]
struct Local { s: String, t: Ty, /** 0 a let, 1 a var, 2 a pointer */ how: u8 }
/** An attribute: where it comes in, and as what (whole numbers that the shader wants as floats) */
#[derive(Clone, Debug)]
pub struct Attr { pub name: String, pub at: u32, pub from: S }

pub fn wt(t: &Ty) -> String {
    let s = |s: S| match s { S::B => "bool", S::I => "i32", S::U => "u32", S::F => "f32" };
    match t { Ty::Void => String::new(), Ty::One(k) => s(*k).into(), Ty::Vec(k, n) => format!("vec{n}<{}>", s(*k)), Ty::Mat(c, r) => format!("mat{c}x{r}<f32>"), Ty::Struct(n) => format!("S_{n}"), Ty::Array(t, n) => format!("array<{}, {n}>", wt(t)),
        Ty::Tex(d, k, cmp) => { let d = match d { Dim::D2 => "2d", Dim::Array => "2d_array", Dim::Cube => "cube", Dim::D3 => "3d" }; if *cmp { format!("texture_depth_{d}") } else { format!("texture_{d}<{}>", s(*k)) } } }
}
fn code(t: &Ty) -> String { let s = |s: S| match s { S::B => "b", S::I => "i", S::U => "u", S::F => "f" }; match t { Ty::Void => "v".into(), Ty::One(k) => s(*k).into(), Ty::Vec(k, n) => format!("{}{n}", s(*k)), Ty::Mat(c, r) => format!("m{c}{r}"), Ty::Struct(n) => format!("S{n}"), Ty::Array(t, n) => format!("A{n}{}", code(t)), Ty::Tex(d, k, c) => format!("t{}{}{}", *d as u8, s(*k), *c as u8) } }
const F: Ty = Ty::One(S::F); const I: Ty = Ty::One(S::I); const B: Ty = Ty::One(S::B); const U: Ty = Ty::One(S::U);
const XYZW: [&str; 4] = ["x", "y", "z", "w"];
fn parts(n: &str) -> R<Vec<usize>> { n.chars().map(|c| "xyzw".find(c).or_else(|| "rgba".find(c)).or_else(|| "stpq".find(c)).ok_or(format!(".{n}"))).collect() }
fn dots(p: &[usize]) -> String { p.iter().map(|i| XYZW[*i]).collect() }
/** made anew at every use: is it dear, so that only the side that is wanted should be worked out */
fn dear(e: &E, t: &Tree) -> bool { let mut y = false; walk(e, &mut |e| if let E::Call(n, _) = e { y |= n.starts_with("tex") || t.funs.iter().any(|f| f.name == *n); }); y }
fn walk(e: &E, f: &mut dyn FnMut(&E)) {
    f(e);
    match e { E::Call(_, l) | E::Make(_, l) => l.iter().for_each(|e| walk(e, f)), E::At(a, b) | E::Bin(_, a, b) | E::Set(_, a, b) | E::Both(a, b) => { walk(a, f); walk(b, f); } E::Dot(a, _) | E::Un(_, a) | E::Step(_, a, _) | E::Len(a) => walk(a, f), E::If(a, b, c) => { walk(a, f); walk(b, f); walk(c, f); } _ => {} }
}
fn walk_st(l: &[St], f: &mut dyn FnMut(&E)) { for s in l { match s { St::Var { init: Some(e), .. } | St::Do(e) | St::Return(Some(e)) => walk(e, f), St::Block(b) => walk_st(b, f), St::If(c, a, b) => { walk(c, f); walk_st(std::slice::from_ref(a), f); if let Some(b) = b { walk_st(std::slice::from_ref(b), f); } }
    St::For(i, c, s, b) => { walk_st(i, f); if let Some(e) = c { walk(e, f); } if let Some(e) = s { walk(e, f); } walk_st(std::slice::from_ref(b), f); } St::Until(b, c) => { walk_st(std::slice::from_ref(b), f); walk(c, f); } St::Switch(e, cs) => { walk(e, f); for c in cs { walk_st(&c.1, f); } } _ => {} } } }
fn root(e: &E) -> Option<&Name> { match e { E::Var(n) => Some(n), E::At(a, _) | E::Dot(a, _) => root(a), _ => None } }

pub struct Writer<'a> { pub t: &'a Tree, pub frag: bool, out: Vec<String>, scopes: Vec<HashMap<Name, Local>>, n: usize, want: Vec<usize>, wanted: HashSet<usize>, pub used: Vec<Name>, helpers: Vec<(String, String)>, flat: bool, ret: Ty }
impl<'a> Writer<'a> {
    pub fn new(t: &'a Tree, frag: bool) -> Self { Writer { t, frag, out: vec![], scopes: vec![], n: 0, want: vec![], wanted: HashSet::new(), used: vec![], helpers: vec![], flat: false, ret: Ty::Void } }
    fn tmp(&mut self) -> String { self.n += 1; format!("t{}", self.n) }
    fn say(&mut self, s: String) { self.out.push(s); }
    /** put by, so that what comes after cannot change it */
    fn keep(&mut self, a: V) -> V { if a.still || matches!(a.t, Ty::Tex(..)) { return a; } let n = self.tmp(); self.say(format!("let {n} = {};", a.s)); V { s: n, still: true, ..a } }
    fn list(&mut self, l: &[E]) -> R<Vec<V>> {
        let mut o: Vec<V> = vec![];
        for e in l { let at = self.out.len(); let b = self.e(e)?; if self.out.len() > at { let later = self.out.split_off(at); for a in &mut o { *a = self.keep(a.clone()); } self.out.extend(later); } o.push(b); }
        Ok(o)
    }
    fn var(&mut self, n: &Name) -> R<V> {
        if let Some(l) = self.scopes.iter().rev().find_map(|s| s.get(n)) { return Ok(V { s: if l.how == 2 { format!("(*{})", l.s) } else { l.s.clone() }, t: l.t.clone(), wide: false, still: l.how == 0 }); }
        let mine = |t| Ok(v(format!("{n}_"), t));
        match &**n { "gl_Position" => { return mine(Ty::Vec(S::F, 4)); } "gl_FragCoord" => { self.mark(n); return mine(Ty::Vec(S::F, 4)); } "gl_PointCoord" => { self.mark(n); return mine(Ty::Vec(S::F, 2)); } "gl_FragDepth" | "gl_PointSize" => { self.mark(n); return mine(F); } "gl_FrontFacing" => { self.mark(n); return mine(B); } "gl_VertexID" | "gl_InstanceID" => { self.mark(n); return mine(I); } _ => {} }
        if let Some(g) = self.t.globals.iter().find(|g| g.name == *n) {
            self.mark(n);
            return Ok(if g.kind == Kind::Uniform && !matches!(g.ty, Ty::Tex(..)) && !matches!(&g.ty, Ty::Array(t, _) if matches!(**t, Ty::Tex(..))) { from_block(format!("U.{n}_"), g.ty.clone()) } else { v(format!("{n}_"), g.ty.clone()) });
        }
        for b in &self.t.blocks { if b.inst.is_none() { if let Some((_, t)) = b.fields.iter().find(|f| f.0 == *n) { self.mark(&b.name); return Ok(from_block(format!("B_{}.{n}_", b.name), t.clone())); } } }
        Err(format!("what is {n}"))
    }
    fn mark(&mut self, n: &Name) { if !self.used.contains(n) { self.used.push(n.clone()); } }
    /** where something is kept, and which parts of it are meant */
    fn place(&mut self, e: &E) -> R<(String, Ty, Vec<usize>)> {
        Ok(match e {
            E::Var(n) => { let a = self.var(n)?; (a.s, a.t, vec![]) }
            E::At(a, i) => { let (s, t, p) = self.place(a)?; if !p.is_empty() { return Err("a part of parts".into()); } let i = self.e(i)?; let i = if i.s.len() > 12 { self.keep(i) } else { i }; (format!("{s}[{}]", i.s), inner(&t)?, vec![]) }
            E::Dot(a, n) => { let (s, t, p) = self.place(a)?; if let Ty::Struct(k) = &t { return Ok((format!("{s}.{n}_"), self.field(k, n)?, vec![])); } let mut q = parts(n)?; if !p.is_empty() { q = q.iter().map(|i| p[*i]).collect(); } if q.len() == 1 { (format!("{s}.{}", XYZW[q[0]]), Ty::One(t.scalar()), vec![]) } else { let ty = Ty::Vec(t.scalar(), q.len() as u8); (s, ty, q) } }
            _ => return Err(format!("set what? {e:?}")),
        })
    }
    fn put(&mut self, p: &(String, Ty, Vec<usize>), a: String) { if p.2.is_empty() { self.say(format!("{} = {a};", p.0)); } else { let n = self.tmp(); self.say(format!("let {n} = {a};")); for (i, q) in p.2.iter().enumerate() { self.say(format!("{}.{} = {n}.{};", p.0, XYZW[*q], XYZW[i])); } } }
    fn seen(p: &(String, Ty, Vec<usize>)) -> V { v(if p.2.is_empty() { p.0.clone() } else { format!("{}.{}", p.0, dots(&p.2)) }, p.1.clone()) }
    fn field(&self, k: &Name, n: &Name) -> R<Ty> { self.t.structs.iter().find(|s| s.0 == *k).and_then(|s| s.1.iter().find(|f| f.0 == *n)).map(|f| f.1.clone()).ok_or(format!("{k}.{n}")) }

    pub fn e(&mut self, e: &E) -> R<V> {
        let still = |s: String, t| V { s, t, wide: false, still: true };
        Ok(match e {
            E::F(x) => still(float(*x), F), E::I(x) => still(if *x == i32::MIN as i64 { "(-2147483647i - 1i)".into() } else if *x < 0 { format!("({x}i)") } else { format!("{x}i") }, I), E::U(x) => still(format!("{x}u"), U), E::B(x) => still(x.to_string(), B),
            E::Var(n) => self.var(n)?,
            E::Dot(a, n) => {
                if let E::Var(i) = &**a { if let Some(b) = self.t.blocks.iter().find(|b| b.inst.as_ref() == Some(i)) { let t = b.fields.iter().find(|f| f.0 == *n).ok_or(format!("{i}.{n}"))?.1.clone(); self.mark(&b.name); return Ok(from_block(format!("B_{}.{n}_", b.name), t)); } }
                let a = self.e(a)?; if let Ty::Struct(k) = &a.t { let t = self.field(k, n)?; return Ok(V { s: format!("{}.{n}_", a.s), t, wide: a.wide, still: a.still }); }
                let p = parts(n)?; if let Ty::One(k) = a.t { return Ok(v(if p.len() == 1 { a.s } else { format!("vec{}<{}>({})", p.len(), wt(&a.t), a.s) }, Ty::of(k, p.len()))); }
                V { s: format!("{}.{}", a.s, dots(&p)), t: Ty::of(a.t.scalar(), p.len()), wide: false, still: a.still }
            }
            E::At(a, i) => {
                if let (E::Var(n), E::I(k)) = (&**a, &**i) { if let Some(g) = self.t.globals.iter().find(|g| g.name == *n) { if let Ty::Array(t, _) = &g.ty { if matches!(**t, Ty::Tex(..)) && self.scopes.iter().all(|s| !s.contains_key(n)) { let t = (**t).clone(); self.mark(n); return Ok(v(format!("{n}_{k}_"), t)); } } } }
                let l = self.list(&[(**a).clone(), (**i).clone()])?; let t = inner(&l[0].t)?;
                let (s, w) = (format!("{}[{}]", l[0].s, l[1].s), l[0].wide); let narrow = w && matches!(l[0].t, Ty::Array(..)) && matches!(t, Ty::One(_) | Ty::Vec(_, 2));
                let s = if narrow { format!("{s}.{}", if t.n() == 1 { "x" } else { "xy" }) } else { s };
                V { s: if w && t == B { format!("({s} != 0u)") } else { s }, t, wide: w, still: false }
            }
            E::Len(a) => { let a = self.e(a)?; let Ty::Array(_, n) = a.t else { return Err("length of what".into()) }; still(format!("{n}i"), I) }
            E::Un(o, a) => { let a = self.e(a)?; v(format!("({o}{})", a.s), a.t) }
            E::Both(a, b) => { let x = self.e(a)?; self.alone(a, x); self.e(b)? }
            E::Bin(o @ ("&&" | "||"), a, b) => {
                let a = self.e(a)?; let at = self.out.len(); let b = self.e(b)?;
                if self.out.len() == at { return Ok(v(format!("({} {o} {})", a.s, b.s), B)); }
                let later = self.out.split_off(at); let n = self.tmp(); self.say(format!("var {n} = {};", a.s)); self.say(format!("if ({}{n}) {{", if *o == "||" { "!" } else { "" })); self.out.extend(later); self.say(format!("{n} = {}; }}", b.s)); v(n, B)
            }
            E::Bin(o, a, b) => { let l = self.list(&[(**a).clone(), (**b).clone()])?; self.bin(o, &l[0], &l[1])? }
            E::If(c, a, b) => {
                let c = self.e(c)?; let c = if self.flat { c } else { self.keep(c) }; let d = !self.flat && (dear(a, self.t) || dear(b, self.t)); let at = self.out.len();
                let x = self.e(a)?; let mid = self.out.split_off(at); let y = self.e(b)?; let end = self.out.split_off(at);
                if !d && mid.is_empty() && end.is_empty() && matches!(x.t, Ty::One(_) | Ty::Vec(..)) { return Ok(v(format!("select({}, {}, {})", y.s, x.s, c.s), x.t)); }
                let n = self.tmp(); self.say(format!("var {n}: {};", wt(&x.t))); self.say(format!("if ({}) {{", c.s)); self.out.extend(mid); self.say(format!("{n} = {}; }} else {{", x.s)); self.out.extend(end); self.say(format!("{n} = {}; }}", y.s)); v(n, x.t)
            }
            E::Set(o, a, b) => {
                let b = self.e(b)?; let p = self.place(a)?; let x = if o.is_empty() { b.s } else { let s = Self::seen(&p); self.bin(o, &s, &b)?.s }; self.put(&p, x); Self::seen(&p)
            }
            E::Step(o, a, old) => { let p = self.place(a)?; let was = Self::seen(&p); let was = if *old { self.keep(was) } else { was }; let one = v(match p.1.scalar() { S::I => "1i", S::U => "1u", _ => "1.0f" }, Ty::One(p.1.scalar())); let x = self.bin(o, &was, &one)?; self.put(&p, x.s); if *old { was } else { Self::seen(&p) } }
            E::Make(t, l) => { let l = self.list(l)?; self.make(t, l)? }
            E::Call(n, l) => self.call(n, l)?,
        })
    }
    /** a line of its own: only what does something is left of it */
    fn alone(&mut self, e: &E, a: V) { if let E::Call(n, _) = e { if self.t.funs.iter().any(|f| f.name == *n) && a.s.contains('(') { self.say(if a.t == Ty::Void { format!("{};", a.s) } else { format!("_ = {};", a.s) }); } } else if let E::If(..) = e {} }
    fn wide(&self, a: &V, n: usize) -> String { if a.t.n() == n || n == 1 { a.s.clone() } else { format!("vec{n}<{}>({})", wt(&Ty::One(a.t.scalar())), a.s) } }
    fn bin(&mut self, o: &str, a: &V, b: &V) -> R<V> {
        let n = a.t.n().max(b.t.n()); let mat = |t: &Ty| matches!(t, Ty::Mat(..));
        if mat(&a.t) || mat(&b.t) {
            let t = match (&a.t, &b.t) { (Ty::Mat(_, r), Ty::Vec(..)) if o == "*" => Ty::Vec(S::F, *r), (Ty::Vec(..), Ty::Mat(c, _)) if o == "*" => Ty::Vec(S::F, *c), (Ty::Mat(_, r), Ty::Mat(c, _)) if o == "*" => Ty::Mat(*c, *r), (Ty::Mat(..), _) => a.t.clone(), _ => b.t.clone() };
            if o == "/" && b.t == F { return Ok(v(format!("({} * (1.0f / {}))", a.s, b.s), t)); }
            if !["*", "+", "-"].contains(&o) || (o != "*" && a.t != b.t) { return Err(format!("{o} of a matrix")); }
            return Ok(v(format!("({} {o} {})", a.s, b.s), t));
        }
        if a.t.scalar() != b.t.scalar() && !matches!(o, "<<" | ">>") { return Err(format!("{} {o} {}: {} and {}", a.s, b.s, wt(&a.t), wt(&b.t))); }
        if let Ty::Struct(_) | Ty::Array(..) = a.t { return Err(format!("{o} of a struct")); }
        let t = Ty::of(a.t.scalar(), n);
        Ok(match o {
            "==" | "!=" => { let s = format!("({} {o} {})", a.s, b.s); v(if n == 1 { s } else { format!("{}{s}", if o == "==" { "all" } else { "any" }) }, B) }
            "<" | ">" | "<=" | ">=" => v(format!("({} {o} {})", a.s, b.s), B), "^^" => v(format!("({} != {})", a.s, b.s), B),
            "<<" | ">>" => { let k = self.wide(b, a.t.n()); let k = if b.t.scalar() == S::U { k } else { format!("{}({k})", wt(&Ty::of(S::U, a.t.n()))) }; v(format!("({} {o} {k})", a.s), a.t.clone()) }
            "&" | "|" | "^" => v(format!("({} {o} {})", self.wide(a, n), self.wide(b, n)), t),
            _ => v(format!("({} {o} {})", a.s, b.s), t),
        })
    }
    fn turned(a: &V, s: S) -> String { if a.t.scalar() == s { a.s.clone() } else { format!("{}({})", wt(&Ty::of(s, a.t.n())), a.s) } }
    fn make(&mut self, t: &Ty, l: Vec<V>) -> R<V> {
        let still = l.iter().all(|a| a.still && !a.s.starts_with('t')); let done = |s: String| Ok(V { s, t: t.clone(), wide: false, still });
        match t {
            Ty::Struct(_) | Ty::Array(..) => done(format!("{}({})", wt(t), l.iter().map(|a| a.s.as_str()).collect::<Vec<_>>().join(", "))),
            Ty::One(s) => { let a = &l[0]; let one = match a.t { Ty::One(_) => a.clone(), Ty::Mat(..) => v(format!("{}[0].x", a.s), F), _ => v(format!("{}.x", a.s), Ty::One(a.t.scalar())) }; done(Self::turned(&one, *s)) }
            Ty::Vec(s, n) => {
                let n = *n as usize;
                if l.len() == 1 { let a = &l[0]; if let Ty::Mat(..) = a.t { let a = self.keep(a.clone()); let b = self.bits(&a); return done(format!("{}({})", wt(t), b[..n].join(", "))); } if a.t.n() == 1 { return done(format!("{}({})", wt(t), Self::turned(a, *s))); } let a = if a.t.n() > n { v(format!("{}.{}", a.s, &"xyzw"[..n]), Ty::Vec(a.t.scalar(), n as u8)) } else { a.clone() }; return done(Self::turned(&a, *s)); }
                let (mut left, mut o) = (n, vec![]);
                for a in &l { if left == 0 { break; } let k = a.t.n().min(left); let a = if k < a.t.n() { v(format!("{}.{}", a.s, &"xyzw"[..k]), Ty::of(a.t.scalar(), k)) } else { a.clone() }; o.push(Self::turned(&a, *s)); left -= k; }
                if left > 0 { return Err(format!("{} from too little", wt(t))); }
                done(format!("{}({})", wt(t), o.join(", ")))
            }
            Ty::Mat(c, r) => {
                let (c, r) = (*c as usize, *r as usize);
                if l.len() == 1 && l[0].t.n() == 1 { let a = self.maybe(l[0].clone()); let s = Self::turned(&a, S::F); return done(format!("{}({})", wt(t), (0..c * r).map(|i| if i / r == i % r { s.clone() } else { "0.0f".into() }).collect::<Vec<_>>().join(", "))); }
                if let (1, Ty::Mat(c2, r2)) = (l.len(), &l[0].t) {
                    if l[0].t == *t { return Ok(l[0].clone()); } let (c2, r2) = (*c2 as usize, *r2 as usize); let a = self.maybe(l[0].clone());
                    return done(format!("{}({})", wt(t), (0..c).map(|i| { let col = |k: usize| if k == i { "1.0f" } else { "0.0f" }; if i < c2 { let m = r.min(r2); let mut s = format!("vec{r}<f32>({}[{i}].{}", a.s, &"xyzw"[..m]); for k in m..r { let _ = write!(s, ", {}", col(k)); } s + ")" } else { format!("vec{r}<f32>({})", (0..r).map(col).collect::<Vec<_>>().join(", ")) } }).collect::<Vec<_>>().join(", ")));
                }
                if l.len() == c && l.iter().all(|a| a.t == Ty::Vec(S::F, r as u8)) || l.len() == c * r && l.iter().all(|a| a.t == F) { return done(format!("{}({})", wt(t), l.iter().map(|a| a.s.as_str()).collect::<Vec<_>>().join(", "))); }
                let mut b = vec![]; for a in l { let a = self.maybe(a); b.extend(self.bits(&a)); } if b.len() < c * r { return Err("a matrix from too little".into()); }
                done(format!("{}({})", wt(t), b[..c * r].join(", ")))
            }
            _ => Err(format!("make {t:?}")),
        }
    }
    fn maybe(&mut self, a: V) -> V { if self.flat || !a.s.contains('(') { a } else { self.keep(a) } }
    fn bits(&self, a: &V) -> Vec<String> { match &a.t { Ty::Mat(c, r) => (0..*c as usize).flat_map(|i| (0..*r as usize).map(move |k| (i, k))).map(|(i, k)| format!("{}[{i}].{}", a.s, XYZW[k])).collect(), Ty::Vec(..) => (0..a.t.n()).map(|k| Self::turned(&v(format!("{}.{}", a.s, XYZW[k]), Ty::One(a.t.scalar())), S::F)).collect(), _ => vec![Self::turned(a, S::F)] } }

    fn call(&mut self, n: &Name, l: &[E]) -> R<V> {
        let t = self.t;
        if t.funs.iter().any(|f| f.name == *n) {
            // what is to be changed is changed in a place of its own and put back after
            let may: Vec<usize> = (0..t.funs.len()).filter(|i| t.funs[*i].name == *n && t.funs[*i].params.len() == l.len()).collect();
            let out = |i: usize| may.iter().any(|f| t.funs[*f].params[i].way != Way::In);
            let (mut s, mut back, mut tys): (Vec<V>, Vec<((String, Ty, Vec<usize>), String)>, Vec<Ty>) = (vec![], vec![], vec![]);
            for (i, e) in l.iter().enumerate() {
                let at = self.out.len();
                if out(i) {
                    if let E::Var(k) = e { if let Some(x) = self.scopes.iter().rev().find_map(|s| s.get(k)).cloned() { if x.how > 0 { s.push(V { s: if x.how == 2 { x.s } else { format!("&{}", x.s) }, t: x.t.clone(), wide: false, still: true }); tys.push(x.t); continue; } } }
                    let p = self.place(e)?; let k = self.tmp(); let was = Self::seen(&p).s; self.say(format!("var {k} = {was};")); tys.push(p.1.clone()); s.push(V { s: format!("&{k}"), t: p.1.clone(), wide: false, still: true }); back.push((p, k));
                } else { let a = self.e(e)?; if a.wide && matches!(&a.t, Ty::Array(t, _) if matches!(**t, Ty::One(_) | Ty::Vec(_, 2))) { return Err(format!("{n}: a whole list of a uniform")); } tys.push(a.t.clone()); s.push(a); }
                if self.out.len() > at { let later = self.out.split_off(at); for a in &mut s[..i] { *a = self.keep(a.clone()); } self.out.extend(later); }
            }
            let Some(i) = may.into_iter().find(|i| t.funs[*i].params.iter().map(|p| &p.ty).eq(tys.iter())) else { return Err(format!("no {n}({})", tys.iter().map(wt).collect::<Vec<_>>().join(", "))) };
            if self.wanted.insert(i) { self.want.push(i); }
            let args = s.iter().map(|a| match &a.t { Ty::Tex(_, S::F, _) => format!("{}t, {}s", a.s, a.s), Ty::Tex(..) => format!("{}t", a.s), _ => a.s.clone() }).collect::<Vec<_>>().join(", ");
            let f = &t.funs[i]; let c = format!("{}({args})", called(f)); let changes = f.params.iter().any(|p| p.way != Way::In);
            if f.ret == Ty::Void { self.say(format!("{c};")); for (p, k) in back { self.put(&p, k); } return Ok(V { s: String::new(), t: Ty::Void, wide: false, still: true }); }
            if !changes { return Ok(v(c, f.ret.clone())); }
            let r = self.tmp(); self.say(format!("let {r} = {c};")); for (p, k) in back { self.put(&p, k); }
            return Ok(V { s: r, t: f.ret.clone(), wide: false, still: true });
        }
        if &**n == "modf" { let a = self.e(&l[0])?; let a = self.keep(a); let p = self.place(&l[1])?; let whole = V { s: format!("trunc({})", a.s), still: false, ..a.clone() }; let whole = self.keep(whole); self.put(&p, whole.s.clone()); return Ok(v(format!("({} - {})", a.s, whole.s), a.t)); }
        let a = self.list(l)?; self.builtin(n, a)
    }
    fn helper(&mut self, n: String, body: impl FnOnce() -> String) -> String { if !self.helpers.iter().any(|h| h.0 == n) { let b = body(); self.helpers.push((n.clone(), b)); } n }
    fn builtin(&mut self, n: &str, a: Vec<V>) -> R<V> {
        if matches!(a.first(), Some(V { t: Ty::Tex(..), .. })) { return self.texture(n, a); }
        let k = a.iter().map(|a| a.t.n()).max().unwrap_or(1); let t0 = a.first().map_or(Ty::Void, |a| a.t.clone()); let big = Ty::of(t0.scalar(), k); let w = wt(&big);
        let all = |s: &Self| a.iter().map(|x| s.wide(x, k)).collect::<Vec<_>>().join(", "); let raw = a.iter().map(|a| a.s.as_str()).collect::<Vec<_>>().join(", ");
        let cmp = |o: &str| Ok(v(format!("({} {o} {})", a[0].s, a[1].s), Ty::of(S::B, k)));
        let as_ = |n: &str, t: Ty| Ok(v(format!("{n}({raw})"), t));
        match n {
            "radians" | "degrees" | "sin" | "cos" | "tan" | "asin" | "acos" | "sinh" | "cosh" | "tanh" | "asinh" | "acosh" | "atanh" | "exp" | "log" | "exp2" | "log2" | "sqrt" | "abs" | "sign" | "floor" | "ceil" | "trunc" | "round" | "fract" | "fwidth" => as_(n, t0),
            "pow" | "min" | "max" | "clamp" | "smoothstep" | "step" => Ok(v(format!("{n}({})", all(self)), Ty::of(a.last().unwrap().t.scalar(), k))),
            "atan" => as_(if a.len() == 2 { "atan2" } else { "atan" }, t0), "inversesqrt" => as_("inverseSqrt", t0), "roundEven" => as_("round", t0), "dFdx" => as_("dpdx", t0), "dFdy" => as_("dpdy", t0),
            "mix" => { if a[2].t.scalar() == S::B { return Ok(v(format!("select({}, {}, {})", a[0].s, a[1].s, a[2].s), t0)); } as_("mix", t0) }
            "mod" => { let f = self.helper(format!("mod{k}"), || format!("fn mod{k}(a: {w}, b: {w}) -> {w} {{ return a - b * floor(a / b); }}")); Ok(v(format!("{f}({})", all(self)), big)) }
            "length" | "distance" => as_(n, F), "dot" => if k == 1 { Ok(v(format!("({} * {})", a[0].s, a[1].s), F)) } else { as_("dot", F) },
            "cross" | "reflect" | "refract" => as_(n, t0), "normalize" => if k == 1 { as_("sign", t0) } else { as_(n, t0) }, "faceforward" => as_("faceForward", t0),
            "lessThan" => cmp("<"), "greaterThan" => cmp(">"), "lessThanEqual" => cmp("<="), "greaterThanEqual" => cmp(">="), "equal" => cmp("=="), "notEqual" => cmp("!="), "any" | "all" => as_(n, B), "not" => Ok(v(format!("(!{raw})"), t0)),
            // (told by their bits: a compiler may take it that there are none)
            "isnan" | "isinf" => { let u = wt(&Ty::of(S::U, k)); let o = if n == "isnan" { ">" } else { "==" }; Ok(v(format!("((bitcast<{u}>({raw}) & {u}(0x7fffffffu)) {o} {u}(0x7f800000u))"), Ty::of(S::B, k))) }
            "floatBitsToInt" => as_(&format!("bitcast<{}>", wt(&Ty::of(S::I, k))), Ty::of(S::I, k)), "floatBitsToUint" => as_(&format!("bitcast<{}>", wt(&Ty::of(S::U, k))), Ty::of(S::U, k)), "intBitsToFloat" | "uintBitsToFloat" => as_(&format!("bitcast<{}>", wt(&Ty::of(S::F, k))), Ty::of(S::F, k)),
            "packHalf2x16" => as_("pack2x16float", U), "packUnorm2x16" => as_("pack2x16unorm", U), "packSnorm2x16" => as_("pack2x16snorm", U), "unpackHalf2x16" => as_("unpack2x16float", Ty::Vec(S::F, 2)), "unpackUnorm2x16" => as_("unpack2x16unorm", Ty::Vec(S::F, 2)), "unpackSnorm2x16" => as_("unpack2x16snorm", Ty::Vec(S::F, 2)),
            "transpose" => { let Ty::Mat(c, r) = t0 else { return Err("transpose".into()) }; as_(n, Ty::Mat(r, c)) } "determinant" => as_(n, F),
            "outerProduct" => { let (r, c) = (a[0].t.n(), a[1].t.n()); let b = self.keep(a[1].clone()); let x = self.keep(a[0].clone()); Ok(v(format!("mat{c}x{r}<f32>({})", (0..c).map(|i| format!("{} * {}.{}", x.s, b.s, XYZW[i])).collect::<Vec<_>>().join(", ")), Ty::Mat(c as u8, r as u8))) }
            "matrixCompMult" => { let Ty::Mat(c, _) = t0 else { return Err(n.into()) }; let x = self.keep(a[0].clone()); let y = self.keep(a[1].clone()); Ok(v(format!("{}({})", wt(&t0), (0..c).map(|i| format!("{}[{i}] * {}[{i}]", x.s, y.s)).collect::<Vec<_>>().join(", ")), t0)) }
            "inverse" => { let f = match t0 {
                Ty::Mat(2, 2) => self.helper("inverse2".into(), || "fn inverse2(m: mat2x2<f32>) -> mat2x2<f32> { return mat2x2<f32>(m[1].y, -m[0].y, -m[1].x, m[0].x) * (1.0 / determinant(m)); }".into()),
                Ty::Mat(3, 3) => self.helper("inverse3".into(), || "fn inverse3(m: mat3x3<f32>) -> mat3x3<f32> { let a = cross(m[1], m[2]); let b = cross(m[2], m[0]); let c = cross(m[0], m[1]); return transpose(mat3x3<f32>(a, b, c)) * (1.0 / dot(m[0], a)); }".into()),
                Ty::Mat(4, 4) => self.helper("inverse4".into(), || "fn inverse4(m: mat4x4<f32>) -> mat4x4<f32> {\n let a = m[0].xyz; let b = m[1].xyz; let c = m[2].xyz; let d = m[3].xyz; let x = m[0].w; let y = m[1].w; let z = m[2].w; let w = m[3].w;\n var s = cross(a, b); var t = cross(c, d); var u = a * y - b * x; var v = c * w - d * z; let k = 1.0 / (dot(s, v) + dot(t, u)); s *= k; t *= k; u *= k; v *= k;\n let p = cross(b, v) + t * y; let q = cross(v, a) - t * x; let r = cross(d, u) + s * w; let o = cross(u, c) - s * z;\n return mat4x4<f32>(vec4<f32>(p.x, q.x, r.x, o.x), vec4<f32>(p.y, q.y, r.y, o.y), vec4<f32>(p.z, q.z, r.z, o.z), vec4<f32>(-dot(b, t), dot(a, t), -dot(d, s), dot(c, s)));\n}".into()),
                _ => return Err("inverse".into()) }; Ok(v(format!("{f}({raw})"), t0)) }
            _ => Err(format!("what is {n}({})", a.iter().map(|a| wt(&a.t)).collect::<Vec<_>>().join(", "))),
        }
    }
    fn texture(&mut self, n: &str, mut a: Vec<V>) -> R<V> {
        let Ty::Tex(d, k, shadow) = a[0].t.clone() else { unreachable!() }; let (t, s) = (format!("{}t", a[0].s), format!("{}s", a[0].s)); let four = if shadow { F } else { Ty::Vec(k, 4) };
        if n == "textureSize" { let l = format!("textureDimensions({t}, {})", a[1].s); return Ok(match d { Dim::Array => v(format!("vec3<i32>(vec2<i32>({l}), i32(textureNumLayers({t})))"), Ty::Vec(S::I, 3)), Dim::D3 => v(format!("vec3<i32>({l})"), Ty::Vec(S::I, 3)), _ => v(format!("vec2<i32>({l})"), Ty::Vec(S::I, 2)) }); }
        if !self.flat && a[1].s.contains('(') { a[1] = self.keep(a[1].clone()); } let p = a[1].s.clone();
        if n == "texelFetch" || n == "texelFetchOffset" { let c = match d { Dim::Array => format!("{p}.xy, {p}.z"), _ => p }; return Ok(v(format!("textureLoad({t}, {c}, {})", a[2].s), Ty::Vec(k, 4))); }
        if k != S::F { // whole numbers are not sampled: the texel there, wrapped round
            if d != Dim::D2 { return Err("whole numbers sampled".into()); } let w = wt(&Ty::Vec(k, 4)); let tt = wt(&a[0].t); let h = format!("near_{}", code(&Ty::One(k)));
            let f = self.helper(h.clone(), || format!("fn {h}(t: {tt}, p: vec2<f32>) -> {w} {{ let n = vec2<f32>(textureDimensions(t, 0)); return textureLoad(t, clamp(vec2<i32>(floor(p * n)), vec2<i32>(0), vec2<i32>(n) - 1), 0); }}")); return Ok(v(format!("{f}({t}, {p})"), four)); }
        let proj = n.contains("Proj"); let base = n.replace("Proj", ""); let q = a[1].t.n();
        let (c, last) = match d { _ if proj => (format!("{p}.xy / {p}.{}", XYZW[q - 1]), format!("{p}.z / {p}.w")), Dim::Array => (format!("{p}.xy, i32(floor({p}.z + 0.5f))"), format!("{p}.w")), Dim::D2 => (if shadow { format!("{p}.xy") } else { p.clone() }, format!("{p}.z")), _ => (if shadow { format!("{p}.xyz") } else { p.clone() }, format!("{p}.w")) };
        // (our shadow maps have one level)
        if shadow { return Ok(v(format!("textureSampleCompareLevel({t}, {s}, {c}, {last})"), F)); }
        Ok(v(match (&*base, a.len()) {
            ("texture", 2) if self.frag => format!("textureSample({t}, {s}, {c})"), ("texture", 3) if self.frag => format!("textureSampleBias({t}, {s}, {c}, {})", a[2].s), ("texture", _) => format!("textureSampleLevel({t}, {s}, {c}, 0.0f)"),
            ("textureLod", _) => format!("textureSampleLevel({t}, {s}, {c}, {})", a[2].s), ("textureGrad", _) => format!("textureSampleGrad({t}, {s}, {c}, {}, {})", a[2].s, a[3].s), _ => return Err(format!("what is {n}")),
        }, four))
    }

    fn scope<T>(&mut self, f: impl FnOnce(&mut Self) -> R<T>) -> R<T> { self.scopes.push(HashMap::new()); let r = f(self); self.scopes.pop(); r }
    fn block(&mut self, l: &[St]) -> R<()> { self.scope(|w| w.sts(l)) }
    fn sts(&mut self, l: &[St]) -> R<()> { for s in l { self.st(s)?; if matches!(s, St::Return(_) | St::Break | St::Continue) { break; } } Ok(()) }
    fn st(&mut self, s: &St) -> R<()> {
        match s {
            St::Var { ty, name, init, .. } => {
                let x = match init { Some(e) => Some(self.e(e)?), None => None }; let s = format!("{name}_");
                self.say(match &x { Some(x) => format!("var {s}: {} = {};", wt(ty), x.s), None => format!("var {s}: {};", wt(ty)) });
                self.scopes.last_mut().unwrap().insert(name.clone(), Local { s, t: ty.clone(), how: 1 });
            }
            St::Do(e) => { let a = self.e(e)?; self.alone(e, a); }
            St::Block(l) => { self.say("{".into()); self.block(l)?; self.say("}".into()); }
            St::If(c, a, b) => { let c = self.e(c)?; self.say(format!("if ({}) {{", c.s)); self.block(inside(a))?; if let Some(b) = b { self.say("} else {".into()); self.block(inside(b))?; } self.say("}".into()); }
            St::For(i, c, s, b) => {
                self.say("{".into());
                self.scope(|w| {
                    w.sts(i)?; w.say("loop {".into()); if let Some(c) = c { let c = w.e(c)?; w.say(format!("if (!({})) {{ break; }}", c.s)); }
                    w.say("{".into()); w.block(inside(b))?; w.say("}".into()); if let Some(s) = s { w.say("continuing {".into()); let a = w.e(s)?; w.alone(s, a); w.say("}".into()); } w.say("}".into()); Ok(())
                })?; self.say("}".into());
            }
            St::Until(b, c) => { self.say("loop { {".into()); self.block(inside(b))?; self.say("} continuing {".into()); let c = self.e(c)?; self.say(format!("break if !({}); }} }}", c.s)); }
            St::Switch(e, cs) => {
                let e = self.e(e)?; self.say(format!("switch ({}) {{", e.s)); let mut other = false;
                for (i, c) in cs.iter().enumerate() {
                    let mut l = vec![]; for x in &c.0 { l.push(match x { None => { other = true; "default".into() } Some(x) => self.e(x)?.s }); }
                    // (one that runs on into the next has the next's lines too)
                    let mut body = vec![]; for c in &cs[i..] { body.extend(c.1.iter().cloned()); if ends(&c.1) { break; } }
                    self.say(format!("case {}: {{", l.join(", "))); self.block(&body)?; self.say("}".into());
                }
                if !other { self.say("default: {}".into()); } self.say("}".into());
            }
            St::Return(None) => self.say("return;".into()), St::Return(Some(e)) => { let a = self.e(e)?; self.say(if self.ret == Ty::Void { "return;".into() } else { format!("return {};", a.s) }); }
            St::Discard => self.say("discard;".into()), St::Break => self.say("break;".into()), St::Continue => self.say("continue;".into()),
        }
        Ok(())
    }
    fn fun(&mut self, i: usize) -> R<String> {
        let f = &self.t.funs[i]; self.n = 0; self.ret = f.ret.clone(); let t = self.t;
        let mut set: HashSet<Name> = HashSet::new();
        walk_st(&f.body, &mut |e| match e { E::Set(_, a, _) | E::Step(_, a, _) => { set.extend(root(a).cloned()); } E::Call(n, l) => for g in t.funs.iter().filter(|g| g.name == *n && g.params.len() == l.len()) { for (p, e) in g.params.iter().zip(l) { if p.way != Way::In { set.extend(root(e).cloned()); } } }, _ => {} });
        let (mut args, mut m) = (vec![], HashMap::new());
        for p in &f.params {
            let s = format!("{}_", p.name); let how = match (&p.ty, p.way) { (Ty::Tex(..), _) => 0, (_, Way::In) => set.contains(&p.name) as u8, _ => 2 };
            match (&p.ty, how) {
                (Ty::Tex(_, S::F, c), _) => { args.push(format!("{s}t: {}", wt(&p.ty))); args.push(format!("{s}s: sampler{}", if *c { "_comparison" } else { "" })); } (Ty::Tex(..), _) => args.push(format!("{s}t: {}", wt(&p.ty))),
                (_, 1) => { args.push(format!("{s}in: {}", wt(&p.ty))); self.say(format!("var {s} = {s}in;")); } (_, 2) => { args.push(format!("{s}: ptr<function, {}>", wt(&p.ty))); if p.way == Way::Out { self.say(format!("*{s} = {}();", wt(&p.ty))); } } _ => args.push(format!("{s}: {}", wt(&p.ty))),
            }
            m.insert(p.name.clone(), Local { s, t: p.ty.clone(), how });
        }
        self.scopes = vec![m]; self.block(&f.body)?;
        if f.ret != Ty::Void && !matches!(f.body.last(), Some(St::Return(_))) { self.say(format!("return {}();", wt(&f.ret))); }
        let b = std::mem::take(&mut self.out); Ok(format!("fn {}({}){} {{\n{}\n}}\n", called(f), args.join(", "), if f.ret == Ty::Void { String::new() } else { format!(" -> {}", wt(&f.ret)) }, b.join("\n")))
    }
    /** main and all it comes to; then what stands outside: structs, constants, the shader's own variables. The second is what main must do first. */
    pub fn all(&mut self) -> R<(String, String)> {
        let m = self.t.funs.iter().position(|f| &*f.name == "main").ok_or("no main")?; self.wanted.insert(m); self.want.push(m); let mut o = String::new();
        while let Some(i) = self.want.pop() { o += &self.fun(i).map_err(|e| format!("{}: {e}", self.t.funs[i].name))?; }
        let (mut first, mut i, mut heads) = (vec![], 0, vec![]);
        while i < self.used.len() {
            let n = self.used[i].clone(); i += 1; let Some(g) = self.t.globals.iter().find(|g| g.name == n) else { continue };
            match g.kind {
                Kind::Const => { self.scopes.clear(); self.flat = true; let x = self.e(g.init.as_ref().ok_or("a constant of nothing")?); self.flat = false; heads.push(format!("const {n}_: {} = {};\n", wt(&g.ty), x?.s)); if !self.out.is_empty() { return Err(format!("{n}: too much for a constant")); } }
                Kind::Plain | Kind::In | Kind::Out => { heads.push(format!("var<private> {n}_: {};\n", wt(&g.ty))); if let Some(e) = &g.init { self.scopes.clear(); self.scopes.push(HashMap::new()); let x = self.e(e)?; let l = std::mem::take(&mut self.out); first.extend(l); first.push(format!("{n}_ = {};", x.s)); } }
                Kind::Uniform => {}
            }
        }
        while let Some(i) = self.want.pop() { o += &self.fun(i)?; }
        heads.reverse(); let mut s = String::new(); for h in &heads { s += h; } for h in &self.helpers { s += &h.1; s.push('\n'); }
        Ok((s + &o, first.join("\n")))
    }
}
fn from_block(s: String, t: Ty) -> V { V { s: if t == B { format!("({s} != 0u)") } else { s }, t, wide: true, still: false } }
fn inner(t: &Ty) -> R<Ty> { match t { Ty::Array(t, _) => Ok((**t).clone()), Ty::Vec(s, _) => Ok(Ty::One(*s)), Ty::Mat(_, r) => Ok(Ty::Vec(S::F, *r)), _ => Err(format!("a part of {t:?}")) } }
fn inside(s: &St) -> &[St] { if let St::Block(l) = s { l } else { std::slice::from_ref(s) } }
fn ends(l: &[St]) -> bool { match l.last() { Some(St::Break | St::Return(_) | St::Continue) => true, Some(St::Block(l)) => ends(l), _ => false } }
fn called(f: &Fun) -> String { let mut s = format!("f_{}", f.name); for p in &f.params { s.push('_'); s += &code(&p.ty); } s }
pub fn float(x: f64) -> String { let f = x as f32; let s = format!("{f:?}f"); if f < 0.0 || (f == 0.0 && f.is_sign_negative()) { format!("({s})") } else { s } }
