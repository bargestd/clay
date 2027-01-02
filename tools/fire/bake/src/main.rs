//! The fire and smoke flipbooks (docs/research/vehicle-fire): `firebake <ball|puff|flame> <out folder> [--n=128] [--seed=1] [--px=192] [--from=] [--to=]`.
//! Writes <book>_a.png, <book>_b.png (the six lights, how thick, how hot), <book>_v.png (how it moves), <book>.json (what each frame shows of the box) and <book>_look.png (lit, to look at).
mod fft; mod par; mod shoot; mod sim;
mod books; mod sheet;
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    let (kind, out) = (a.first().cloned().unwrap_or_default(), a.get(1).cloned().unwrap_or_else(|| ".".into()));
    if kind == "pack" { sheet::pack(&out, a.iter().any(|s| s == "--half")); return; }
    let num = |k: &str, d: f32| a.iter().find_map(|s| s.strip_prefix(&format!("--{k}=")).and_then(|v| v.parse().ok())).unwrap_or(d);
    books::make(&kind, &out, &num);
}
