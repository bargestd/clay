//! The tree's skeleton as the generator keeps it: nodes (parents before children), lobes (where each limb's shoots
//! are, for the cards' clumping) and the crown's ellipsoid; and pruning the shoots that carry no card. The skeleton is
//! grown in branch.rs (EZ-Tree's branching by levels, 11 Dec 2026; until then, space colonisation into lobes here,
//! whose zig-zag shoots and stubs Kobina found "funny").
use crate::math::V3;

#[derive(Clone, Copy, Debug)]
pub struct Node {
    pub p: V3,
    pub parent: i32,
    /** the direction it grew in */
    pub dir: V3,
    pub r: f32,
    /** 0 the trunk, 1 a limb, 2 its forks; 3 and up the colonised shoots */
    pub order: u8,
    pub limb: u8,
    pub scaffold: bool,
}

#[derive(Clone, Copy, Debug)]
pub struct Lobe { pub c: V3, pub r: V3 }

pub struct Tree {
    pub nodes: Vec<Node>,
    pub kids: Vec<Vec<u32>>,
    pub lobes: Vec<Lobe>,
    /** the crown's ellipsoid the lobes are cut to */
    pub crown_c: V3,
    pub crown_r: V3,
    pub limbs: u8,
}

impl Tree {
    /** the lobe nearest to p (by its own radii) */
    pub fn lobe_of(&self, p: V3) -> Lobe {
        let mut best = self.lobes[0];
        let mut bd = f32::MAX;
        for l in &self.lobes {
            let d = (p - l.c).divv(l.r).len();
            if d < bd { bd = d; best = *l; }
        }
        best
    }
}

/** take off every shoot that ends without a card: `keep` marks the nodes that carry one. Returns the tree with its
 *  nodes renumbered (parents still before children) and the kept nodes' new numbers */
pub fn prune(t: &mut Tree, keep: &[bool]) -> Vec<u32> {
    let n = t.nodes.len();
    let mut live = vec![false; n];
    for i in (0..n).rev() {
        let nd = &t.nodes[i];
        let k = keep[i] || nd.scaffold && nd.order <= 1 || t.kids[i].iter().any(|&c| live[c as usize]);
        live[i] = k;
    }
    let mut map = vec![u32::MAX; n];
    let mut nodes = Vec::with_capacity(n);
    for i in 0..n {
        if !live[i] { continue; }
        let mut nd = t.nodes[i];
        if nd.parent >= 0 { nd.parent = map[nd.parent as usize] as i32; }
        map[i] = nodes.len() as u32;
        nodes.push(nd);
    }
    let mut kids: Vec<Vec<u32>> = vec![Vec::new(); nodes.len()];
    for i in 1..nodes.len() { kids[nodes[i].parent as usize].push(i as u32); }
    t.nodes = nodes;
    t.kids = kids;
    map
}

