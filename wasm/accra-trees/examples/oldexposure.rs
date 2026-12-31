//! the old generator's near crowns' mean exposure, for the Eden crowns' to be set beside
use accra_trees::{branch::grow, grow::prune, math::Rng, mesh::{card_sites, twig_cards, Shade}, paint::atlas, species::{all, Arch}};
fn main() {
    let sp = all();
    let at = atlas(&sp.iter().map(|s| Some(s.twig)).collect::<Vec<_>>());
    for (si, s) in sp.iter().enumerate() {
        if s.arch == Arch::Palm { continue; }
        let mut tree = grow(s);
        let mut rng = Rng::new(s.seed * 7 + 1);
        let sites = card_sites(&tree, s, &mut rng);
        let mut keep = vec![false; tree.nodes.len()];
        for &x in &sites { keep[x] = true; }
        let map = prune(&mut tree, &keep);
        let sites: Vec<usize> = sites.iter().map(|&x| map[x] as usize).collect();
        let tips: Vec<_> = sites.iter().map(|&i| tree.nodes[i].p).collect();
        let shade = Shade::new(&tips);
        let (near, _) = twig_cards(&tree, s, &at.cells[si], &sites, &shade, &mut rng);
        println!("{:<11} old near exposure mean {:.2}", s.common, near.a.iter().map(|a| a[0]).sum::<f32>() / near.a.len() as f32);
    }
}
