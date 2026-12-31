//! Every NN.v.glsl and NN.f.glsl of a folder written again, and held to by the compiler wgpu has: cargo run --example wgsl -- <folder> [<where to>]
use clay_shaders::{translate, tree::{parse, Kind, S}, Attr};
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect(); let mut l: Vec<_> = std::fs::read_dir(&a[0]).unwrap().filter_map(|f| f.ok()?.file_name().into_string().ok()?.strip_suffix(".v.glsl").map(String::from)).collect(); l.sort(); let (mut ok, mut from, mut to, t0) = (0, 0, 0, std::time::Instant::now());
    for n in &l {
        let r = |k| std::fs::read_to_string(format!("{}/{n}.{k}.glsl", a[0])).unwrap(); let (vs, fs) = (r("v"), r("f"));
        let attrs: Vec<Attr> = parse(&vs).unwrap().globals.iter().filter(|g| g.kind == Kind::In).enumerate().map(|(i, g)| Attr { name: g.name.to_string(), at: 4 * i as u32, from: if g.ty.scalar() == S::F { S::F } else { g.ty.scalar() } }).collect();
        let p = match translate(&vs, &fs, &attrs, false) { Ok(p) => p, Err(e) => { println!("{n} not written: {}", &e[..e.len().min(400)]); continue; } }; let mut good = true; from += vs.len() + fs.len(); to += p.vertex.len() + p.fragment.len();
        for (k, s) in [("vs", &p.vertex), ("fs", &p.fragment)] {
            if let Some(d) = a.get(1) { std::fs::write(format!("{d}/{n}.{k}.wgsl"), s).unwrap(); }
            match naga::front::wgsl::parse_str(s) { Err(e) => { good = false; println!("{n}.{k} not read: {}", e.emit_to_string(s).chars().take(700).collect::<String>()); } Ok(m) => if let Err(e) = naga::valid::Validator::new(naga::valid::ValidationFlags::all(), naga::valid::Capabilities::all()).validate(&m) { good = false; println!("{n}.{k} not right: {}", e.emit_to_string(s).chars().take(700).collect::<String>()); } }
        }
        ok += good as usize;
    }
    println!("{ok} of {} programs, {from} characters to {to}, {:.0} ms", l.len(), t0.elapsed().as_secs_f64() * 1e3);
}
