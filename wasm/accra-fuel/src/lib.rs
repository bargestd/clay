//! A fuel station from its row (Kobina, 1 Jan 2027: "all the stations are good first models but not realistic and not very editable"; what was found and
//! decided: docs/research/fuel-stations/README.md). One layout, and everything that draws it, stands on it or serves at it asks this: the authored buildings'
//! faces (wasm/accra-gen fuelfaces.rs), Low and Medium's near mesh (shells.rs), the collision (solids.rs), and the page for the pumps and the small things
//! that stand about (wasm/accra-yard). The ground under it is a drawn surface like any other (src/fuel/ground.ts).
pub mod boxes;
pub mod brand;
pub mod canopy;
pub mod frame;
pub mod inside;
pub mod sheet;
pub mod shop;
pub mod signs;
pub mod station;
use frame::{Frame, Lay, Out};
use station::{Kind, Station};

/// the stations' faces into `to`; `height`: the ground at a place
pub fn lay<T: Out>(list: &[Station], height: &dyn Fn(f64, f64) -> f64, to: &mut T) { for s in list { one(s, height, to); } }
/// a shop's frame and the ground it stands on: the highest under it, so that no ground comes up through its floor and nobody steps down into it (a kiosk: its middle's)
pub fn shop_at(k: &station::Shop, height: &dyn Fn(f64, f64) -> f64) -> (Frame, f64) {
    let f = Frame::new(k.x, k.y, k.h - 90.0); let (w, d) = (k.w / 2.0, k.d / 2.0);
    if k.kind == Kind::Kiosk { return (f, height(k.x, k.y)); }
    let (p, q) = ((k.w / 2.0).ceil() as i32, (k.d / 2.0).ceil() as i32); let mut g = f64::MIN;
    for i in 0..=p { for j in 0..=q { let a = f.at(-w + k.w * i as f64 / p as f64, -d + k.d * j as f64 / q as f64); g = g.max(height(a[0], a[1])); } }
    (f, g)
}
/// how far the ground falls away under a shop on a slope: the lowest at its corners, and in front of its way in
fn falls(k: &station::Shop, f: &Frame, height: &dyn Fn(f64, f64) -> f64) -> shop::Falls {
    let (w, d) = (k.w / 2.0, k.d / 2.0); let at = |u: f64, v: f64| { let p = f.at(u, v); height(p[0], p[1]) };
    shop::Falls { low: [[-w, -d], [w, -d], [-w, d], [w, d]].iter().fold(f64::MAX, |m, q| m.min(at(q[0], q[1]))), door: at(shop::door_at(k.w), d + 0.7) }
}
pub fn one<T: Out>(s: &Station, height: &dyn Fn(f64, f64) -> f64, to: &mut T) {
    let g = height(s.x, s.y);
    to.begin();
    to.ground(g);
    let mut l = Lay { to, f: s.frame(), g };
    if s.l > 0.0 { l.canopy(s); }
    l.islands(s, height);
    let mut at = |x: f64, y: f64, h: f64| { let g = height(x, y); l.to.ground(g); (Frame::new(x, y, h - 90.0), g) };
    let totem = s.totem.map(|t| (at(t[0], t[1], t[2]), t[3]));
    let signs: Vec<_> = s.signs.iter().map(|q| (at(q[0], q[1], q[2]), q[3] != 0.0)).collect();
    let shop = s.shop.map(|k| { let (f, g) = shop_at(&k, height); let l = falls(&k, &f, height); (f, g, k, l) });
    if let Some(((f, g), high)) = totem { l.to.ground(g); l.within(f, g).totem(s, high); }
    for ((f, g), exit) in signs { l.to.ground(g); l.within(f, g).way(s, exit); }
    if let Some((f, g, k, q)) = shop { l.to.ground(g); l.within(f, g).shop(s, k, q); }
}

#[cfg(test)]
mod tests {
    use super::*;
    use frame::{normal, P3};
    use station::*;
    #[derive(Default)]
    struct Count<const L: u8> { faces: Vec<Vec<P3>>, near: usize, on: bool, panes: usize, lo: f64, hi: f64 }
    impl<const L: u8> Out for Count<L> {
        const LEVEL: u8 = L;
        fn near(&mut self, on: bool) { self.on = on; }
        fn face(&mut self, c: &[P3], uv: [f64; 4]) {
            assert!(c.iter().flatten().chain(&uv).all(|v| v.is_finite()));
            assert!(normal(c).iter().map(|v| v * v).sum::<f64>().sqrt() > 1e-9, "a face with no area: {c:?}");
            if self.on { self.near += c.len() - 2; }
            for p in c { self.lo = self.lo.min(p[2]); self.hi = self.hi.max(p[2]); }
            self.faces.push(c.to_vec());
        }
        fn pane(&mut self, c: &[P3; 4], _: [f64; 4], _: frame::Pane) { assert!(normal(c).iter().any(|v| v.abs() > 1e-6)); self.panes += 1; }
    }
    pub fn row(c: f64, form: f64) -> Vec<f64> {
        vec![100.0, 200.0, 30.0, 22.0, 9.0, 5.2, c, form, 1.0, 2.0, 0.0, 0.0, 4711.0, 0.4, 1.0, 110.0, 182.0, 0.0, 11.0, 7.0, 90.0, 220.0, 15.0, 0.0, 0.0, 1.0, 80.0, 221.0, 15.0, 0.0]
    }
    fn tris<const L: u8>(c: &Count<L>) -> usize { c.faces.iter().map(|f| f.len() - 2).sum() }
    #[test]
    fn every_company_in_both_forms() {
        for c in 0..12 { for form in [0.0, 1.0] {
            let list = read(&row(c as f64, form));
            assert_eq!((list.len(), list[0].signs.len()), (1, 1));
            let (mut full, mut lean, mut solid) = (Count::<2> { lo: 99.0, ..Default::default() }, Count::<1>::default(), Count::<0>::default());
            lay(&list, &|_, _| 3.0, &mut full); lay(&list, &|_, _| 3.0, &mut lean); lay(&list, &|_, _| 3.0, &mut solid);
            let (f, l, s) = (tris(&full), tris(&lean), tris(&solid));
            if c < 2 { println!("company {c}, form {form}: {f} triangles ({} of them near only), lean {l}, solid {s}", full.near); }
            // (this one's shop is walked into: the room and its racks are some 80 of the plain ones and 70 of the solid)
            assert!(f - full.near < 1400 && full.near < 2600 && l < 850 && s < 520, "{f} {} {l} {s}", full.near);
            assert!(full.hi < 3.0 + 9.0 && full.lo >= 3.0 - 0.51 && full.panes == 1);
        } }
    }
    /// every face of a closed part looks out of it: the signed volume under all of a canopy's faces is positive
    #[test]
    fn faces_look_outward() {
        let mut r = row(1.0, 0.0); r.truncate(HEAD); r[14] = 0.0; r[20] = f64::NAN; r[25] = 0.0; r[8] = 1.0; r[9] = 1.0;
        for form in [0.0, 1.0] {
            r[7] = form;
            let mut c = Count::<0>::default();
            lay(&read(&r), &|_, _| 0.0, &mut c);
            let v: f64 = c.faces.iter().flat_map(|f| (1..f.len() - 1).map(|k| { let (a, b, d) = (f[0], f[k], f[k + 1]); let n = frame::cross([b[0] - 100.0, b[1] - 200.0, b[2]], [d[0] - 100.0, d[1] - 200.0, d[2]]); ((a[0] - 100.0) * n[0] + (a[1] - 200.0) * n[1] + a[2] * n[2]) / 6.0 })).sum();
            assert!(v > 120.0, "form {form}: {v}");
        }
    }
    #[test]
    fn a_car_passes_between_the_islands() {
        let s = &read(&row(0.0, 0.0))[0];
        let i = s.islands();
        assert_eq!(i.len(), 2);
        for k in &i { assert!(k.pumps[0] + PUMP[0] / 2.0 <= k.len / 2.0 && k.pumps[0] - PUMP[0] / 2.0 >= s.column(), "{k:?}"); }
        assert!(s.places().iter().filter(|p| p.what == Thing::Pump).count() == 4);
    }
}
