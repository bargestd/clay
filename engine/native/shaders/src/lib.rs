//! A program of ours, as the browser gets it (two GLSL ES 3.00 sources with three.js's chunks put in), written again in WGSL.
//! Group 0: binding 0 the loose uniforms, then the uniform blocks. Group 1: the textures, each with its sampler beside it.
//! The picture lies in memory as WebGL has it, its bottom row first: y is turned over, so front faces go the other way round.
pub mod lex; pub mod tree; pub mod write;
use std::fmt::Write as _;
use tree::*;
pub use write::Attr;
use write::{wt, Writer, R};

/** A loose uniform: its name as WebGL says it, where it goes, how far apart if it is a list */
#[derive(Clone, Debug)]
pub struct Slot { pub name: String, pub ty: Ty, pub at: usize, pub count: usize, pub step: usize }
#[derive(Clone, Debug)]
pub struct Texture { pub name: String, pub dim: Dim, pub scalar: S, pub shadow: bool, pub vertex: bool, pub fragment: bool }
#[derive(Clone, Debug)]
pub struct BlockUse { pub name: String, pub vertex: bool, pub fragment: bool }
#[derive(Default, Debug)]
pub struct Program { pub vertex: String, pub fragment: String, pub uniforms: Vec<Slot>, pub size: usize, pub blocks: Vec<BlockUse>, pub textures: Vec<Texture>, /** the places its attributes come in by, one a column */ pub attributes: Vec<u32>, pub varyings: usize }

fn room(t: &Ty, s: &[(Name, Vec<(Name, Ty)>)]) -> R<(usize, usize)> { Ok(match t {
    Ty::One(_) => (4, 4), Ty::Vec(_, 2) => (8, 8), Ty::Vec(_, 3) => (12, 16), Ty::Vec(..) => (16, 16), Ty::Mat(c, 2) => (*c as usize * 8, 8), Ty::Mat(c, _) => (*c as usize * 16, 16),
    Ty::Array(t, n) => (step(t, s)? * n, 16), Ty::Struct(n) => { let mut at = 0; for f in fields(n, s)? { let (z, a) = room(&f.1, s)?; at = up(at, a) + z; } (up(at, 16), 16) } _ => return Err(format!("{t:?} in a block")) }) }
fn step(t: &Ty, s: &[(Name, Vec<(Name, Ty)>)]) -> R<usize> { let (z, a) = room(t, s)?; Ok(up(up(z, a), 16)) }
fn up(a: usize, b: usize) -> usize { a.div_ceil(b) * b }
fn fields<'a>(n: &Name, s: &'a [(Name, Vec<(Name, Ty)>)]) -> R<&'a Vec<(Name, Ty)>> { s.iter().find(|x| x.0 == *n).map(|x| &x.1).ok_or(format!("struct {n}")) }
fn leaves(name: String, t: &Ty, at: usize, s: &[(Name, Vec<(Name, Ty)>)], out: &mut Vec<Slot>) -> R<()> {
    match t {
        Ty::Struct(n) => { let mut o = at; for f in fields(n, s)? { let (z, a) = room(&f.1, s)?; o = up(o, a); leaves(format!("{name}.{}", f.0), &f.1, o, s, out)?; o += z; } }
        Ty::Array(e, n) if matches!(**e, Ty::Struct(_) | Ty::Array(..)) => { let k = step(e, s)?; for i in 0..*n { leaves(format!("{name}[{i}]"), e, at + i * k, s, out)?; } }
        Ty::Array(e, n) => out.push(Slot { name, ty: (**e).clone(), at, count: *n, step: step(e, s)? }), t => out.push(Slot { name, ty: t.clone(), at, count: 1, step: 0 }),
    } Ok(())
}
fn in_block(t: &Ty) -> String { match t { Ty::One(S::B) => "u32".into(), Ty::Array(e, n) => match &**e { Ty::One(_) | Ty::Vec(_, 2) => format!("array<vec4<{}>, {n}>", if e.scalar() == S::B { "u32".into() } else { wt(&Ty::One(e.scalar())) }), e => format!("array<{}, {n}>", in_block(e)) }, t => wt(t) } }
fn block(name: &str, l: &[(Name, Ty)]) -> String { let mut s = format!("struct {name} {{\n"); for (i, (n, t)) in l.iter().enumerate() { let _ = writeln!(s, "  {}{n}_: {},", if i == 0 || matches!(t, Ty::Struct(_) | Ty::Array(..)) { "@align(16) " } else { "" }, in_block(t)); } s + "}\n" }
fn need(t: &Ty, l: &[(Name, Vec<(Name, Ty)>)], out: &mut Vec<Name>) { match t { Ty::Struct(n) if !out.contains(n) => { out.push(n.clone()); if let Ok(f) = fields(n, l) { for f in f { need(&f.1, l, out); } } } Ty::Array(t, _) => need(t, l, out), _ => {} } }

/** `attrs`: where each attribute was put, and what its numbers are. `z01`: the depth it gives is 0 to 1 already. */
pub fn translate(vs: &str, fs: &str, attrs: &[Attr], z01: bool) -> R<Program> {
    let (vt, ft) = (parse(vs).map_err(|e| format!("vertex: {e}"))?, parse(fs).map_err(|e| format!("fragment: {e}"))?); let mut p = Program::default();
    let (mut vw, mut fw) = (Writer::new(&vt, false), Writer::new(&ft, true));
    let (vb, v0) = vw.all().map_err(|e| format!("vertex: {e}"))?; let (fb, f0) = fw.all().map_err(|e| format!("fragment: {e}"))?;
    // the uniforms of both, one block; each texture with its sampler
    let mut loose: Vec<(Name, Ty)> = vec![]; let mut structs: Vec<(Name, Vec<(Name, Ty)>)> = vt.structs.clone(); for s in &ft.structs { if !structs.iter().any(|x| x.0 == s.0) { structs.push(s.clone()); } }
    for (t, used, frag) in [(&vt, &vw.used, false), (&ft, &fw.used, true)] { for g in t.globals.iter().filter(|g| g.kind == Kind::Uniform && used.contains(&g.name)) {
        let (e, n) = match &g.ty { Ty::Array(e, n) if matches!(**e, Ty::Tex(..)) => (&**e, Some(*n)), t => (t, None) };
        if let Ty::Tex(d, s, c) = e { for i in 0..n.unwrap_or(1) { let name = if n.is_some() { format!("{}[{i}]", g.name) } else { g.name.to_string() }; let k = p.textures.iter().position(|t| t.name == name).unwrap_or_else(|| { p.textures.push(Texture { name, dim: *d, scalar: *s, shadow: *c, vertex: false, fragment: false }); p.textures.len() - 1 }); if frag { p.textures[k].fragment = true; } else { p.textures[k].vertex = true; } } }
        else if let Some(x) = loose.iter().find(|x| x.0 == g.name) { if x.1 != g.ty { return Err(format!("{} is two things", g.name)); } } else { loose.push((g.name.clone(), g.ty.clone())); }
    } for b in t.blocks.iter().filter(|b| used.contains(&b.name)) { let k = p.blocks.iter().position(|x| x.name == *b.name).unwrap_or_else(|| { p.blocks.push(BlockUse { name: b.name.to_string(), vertex: false, fragment: false }); p.blocks.len() - 1 }); if frag { p.blocks[k].fragment = true; } else { p.blocks[k].vertex = true; } } }
    let mut at = 0; for (n, t) in &loose { let (z, a) = room(t, &structs)?; at = up(at, if at == 0 { 16 } else { a }); leaves(n.to_string(), t, at, &structs, &mut p.uniforms)?; at += z; } p.size = up(at, 16);
    let binds = |t: &Tree, used: &[Name], frag: bool, body: &str| -> R<String> {
        let mut s = String::new(); let mut st = vec![]; if !loose.is_empty() { for l in &loose { need(&l.1, &structs, &mut st); } }
        for (n, _) in &t.structs { if body.contains(&format!("S_{n}")) { need(&Ty::Struct(n.clone()), &structs, &mut st); } } for b in t.blocks.iter().filter(|b| used.contains(&b.name)) { for f in &b.fields { need(&f.1, &structs, &mut st); } }
        for n in &st { let f = fields(n, if t.structs.iter().any(|x| x.0 == *n) { &t.structs } else { &structs })?; let shared = loose.iter().any(|l| { let mut o = vec![]; need(&l.1, &structs, &mut o); o.contains(n) }) || t.blocks.iter().any(|b| b.fields.iter().any(|f| { let mut o = vec![]; need(&f.1, &structs, &mut o); o.contains(n) }));
            if shared { s += &block(&format!("S_{n}"), f); } else { let _ = writeln!(s, "struct S_{n} {{ {} }}", f.iter().map(|f| format!("{}_: {}", f.0, wt(&f.1))).collect::<Vec<_>>().join(", ")); } }
        if !loose.is_empty() { s += &block("Loose", &loose); s += "@group(0) @binding(0) var<uniform> U: Loose;\n"; }
        for b in t.blocks.iter().filter(|b| used.contains(&b.name)) { let i = p.blocks.iter().position(|x| x.name == *b.name).unwrap(); s += &block(&format!("K_{}", b.name), &b.fields); let _ = writeln!(s, "@group(0) @binding({}) var<uniform> B_{}: K_{};", i + 1, b.name, b.name); }
        for (i, x) in p.textures.iter().enumerate().filter(|x| if frag { x.1.fragment } else { x.1.vertex }) { let n = x.name.replace('[', "_").replace(']', ""); let _ = writeln!(s, "@group(1) @binding({}) var {n}_t: {};", 2 * i, wt(&Ty::Tex(x.dim, x.scalar, x.shadow))); if x.scalar == S::F { let _ = writeln!(s, "@group(1) @binding({}) var {n}_s: sampler{};", 2 * i + 1, if x.shadow { "_comparison" } else { "" }); } }
        Ok(s)
    };
    // what goes from corner to pixel: as many places as it has columns
    let cols = |t: &Ty| -> Vec<(String, Ty)> { match t { Ty::Mat(c, r) => (0..*c).map(|i| (format!("[{i}]"), Ty::Vec(S::F, *r))).collect(), Ty::Array(e, n) => (0..*n).map(|i| (format!("[{i}]"), (**e).clone())).collect(), t => vec![(String::new(), t.clone())] } };
    let (mut vo, mut vset, mut fset, mut place) = (String::new(), String::new(), String::new(), 0);
    for g in ft.globals.iter().filter(|g| g.kind == Kind::In && fw.used.contains(&g.name)) {
        let from = vt.globals.iter().find(|x| x.kind == Kind::Out && x.name == g.name); let written = vw.used.contains(&g.name);
        for (part, t) in cols(&g.ty) { let _ = writeln!(vo, "  @location({place}) {}v{place}: {},", if g.flat || t.scalar() != S::F { "@interpolate(flat) " } else { "" }, wt(&t)); if from.is_some() && written { let _ = writeln!(vset, "o.v{place} = {}_{part};", g.name); } let _ = writeln!(fset, "{}_{part} = i.v{place};", g.name); place += 1; }
    }
    p.varyings = place;
    let gl = |used: &[Name]| -> String { let mut s = String::new(); for (n, t) in [("gl_FragCoord", "vec4<f32>"), ("gl_PointCoord", "vec2<f32>"), ("gl_FragDepth", "f32"), ("gl_PointSize", "f32"), ("gl_FrontFacing", "bool"), ("gl_VertexID", "i32"), ("gl_InstanceID", "i32")] { if used.iter().any(|u| &**u == n) { let _ = writeln!(s, "var<private> {n}_: {t};"); } } s };
    let has = |l: &[Name], n: &str| l.iter().any(|x| &**x == n);
    let (mut args, mut set) = (String::new(), String::new());
    if has(&vw.used, "gl_VertexID") { args += "@builtin(vertex_index) vi: u32, "; set += "gl_VertexID_ = i32(vi);\n"; } if has(&vw.used, "gl_InstanceID") { args += "@builtin(instance_index) ii: u32, "; set += "gl_InstanceID_ = i32(ii);\n"; }
    for g in vt.globals.iter().filter(|g| g.kind == Kind::In && vw.used.contains(&g.name)) {
        let a = attrs.iter().find(|a| a.name == *g.name).ok_or_else(|| format!("no attribute {}", g.name))?; 
        for (i, (part, t)) in cols(&g.ty).into_iter().enumerate() { let from = Ty::of(a.from, t.n()); p.attributes.push(a.at + i as u32); let _ = write!(args, "@location({}) a{}_{i}: {}, ", a.at + i as u32, a.at, wt(&from)); let _ = writeln!(set, "{}_{part} = {}(a{}_{i});", g.name, wt(&t), a.at); }
    }
    const OFF: &str = "diagnostic(off, derivative_uniformity);\n"; let outs = format!("struct Corner {{\n  @builtin(position) at: vec4<f32>,\n{vo}}}\n");
    p.vertex = format!("{OFF}{}{outs}var<private> gl_Position_: vec4<f32>;\n{}{vb}@vertex fn vs({args}) -> Corner {{\n{set}{v0}\nf_main();\nvar o: Corner;\no.at = vec4<f32>(gl_Position_.x, -gl_Position_.y, {}, gl_Position_.w);\n{vset}return o;\n}}\n", binds(&vt, &vw.used, false, &vb)?, gl(&vw.used), if z01 { "gl_Position_.z" } else { "(gl_Position_.z + gl_Position_.w) * 0.5f" });
    let (mut args, mut set) = ("i: Corner, ".to_string(), fset); if has(&fw.used, "gl_FragCoord") { set += "gl_FragCoord_ = i.at;\n"; } if has(&fw.used, "gl_FrontFacing") { args += "@builtin(front_facing) ff: bool, "; set += "gl_FrontFacing_ = ff;\n"; }
    let (mut fo, mut fend) = (String::new(), String::new()); for g in ft.globals.iter().filter(|g| g.kind == Kind::Out && fw.used.contains(&g.name)) { let at = g.at.unwrap_or(0); let _ = writeln!(fo, "  @location({at}) o{at}: {},", wt(&g.ty)); let _ = writeln!(fend, "o.o{at} = {}_;", g.name); }
    if has(&fw.used, "gl_FragDepth") { fo += "  @builtin(frag_depth) depth: f32,\n"; fend += "o.depth = gl_FragDepth_;\n"; }
    p.fragment = if fo.is_empty() { format!("{OFF}{}{outs}{}{fb}@fragment fn fs({args}) {{\n{set}{f0}\nf_main();\n}}\n", binds(&ft, &fw.used, true, &fb)?, gl(&fw.used)) } else { format!("{OFF}{}{outs}struct Pixel {{\n{fo}}}\n{}{fb}@fragment fn fs({args}) -> Pixel {{\n{set}{f0}\nf_main();\nvar o: Pixel;\n{fend}return o;\n}}\n", binds(&ft, &fw.used, true, &fb)?, gl(&fw.used)) };
    Ok(p)
}
