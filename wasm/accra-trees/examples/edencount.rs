//! counts of Eden Tree's game meshes per species and level (cargo run --release --example edencount -- <eden.txt>)
use accra_trees::{eden, paint::atlas, species::all};
fn main() {
    let sp = all();
    let at = atlas(&sp.iter().map(|s| Some(s.twig)).collect::<Vec<_>>());
    for line in std::fs::read_to_string(std::env::args().nth(1).unwrap()).unwrap().lines() {
        let v: Vec<f32> = line.split_whitespace().map(|x| x.parse().unwrap()).collect();
        let i = v[0] as usize;
        let b = eden::bake(&v[3..], sp[i].height, v[2], &sp[i], &at.cells[i]);
        let ex = b.near.a.iter().map(|a| a[0]).sum::<f32>() / b.near.a.len().max(1) as f32;
        println!("{:<11} near exposure mean {:.2}", sp[i].common, ex);
        println!("{:<11} h {:>4.1} (eden {:>5.1}) trunk {:>4.1} | cards near {:>5} mid {:>5} far {:>4} | leaf tris {:>6} / {:>5} / {:>4} | bark tris {:>5} / {:>5} / {:>4} | verts near {}",
            sp[i].common, b.height, b.eden_h, b.trunk_h, b.near.cards, b.mid.cards, b.far.cards, b.near.idx.len() / 3, b.mid.idx.len() / 3, b.far.idx.len() / 3,
            b.tn.idx.len() / 3, b.tm.idx.len() / 3, b.tf.idx.len() / 3, b.near.pos.len());
    }
}
