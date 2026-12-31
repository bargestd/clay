//! the trunk's bark v against height, near rung (to find a jump in v)
use accra_trees::{eden, paint::atlas, species::all};
fn main() {
    let sp = all();
    let at = atlas(&sp.iter().map(|s| Some(s.twig)).collect::<Vec<_>>());
    let line = std::fs::read_to_string(std::env::args().nth(1).unwrap()).unwrap();
    let v: Vec<f32> = line.lines().next().unwrap().split_whitespace().map(|x| x.parse().unwrap()).collect();
    let i = v[0] as usize;
    let b = eden::bake(&v[3..], sp[i].height, v[2], &sp[i], &at.cells[i]);
    let mut rows: Vec<(f32, f32, f32, f32)> = (0..b.tn.pos.len()).filter(|&k| b.tn.a[k][1] == 0.0 && b.tn.pos[k].x.hypot(b.tn.pos[k].z) < 0.6)
        .map(|k| (b.tn.pos[k].y, b.tn.uv[k][1], b.tn.uv[k][0], b.tn.a[k][2])).collect();
    rows.sort_by(|a, c| a.0.total_cmp(&c.0));
    let mut last = -1.0;
    for r in rows { if (r.0 - last).abs() > 0.05 { println!("y {:6.2}  v {:7.3}  u {:6.2} wrap {}", r.0, r.1, r.2, r.3); last = r.0; } }
}
