//! What stands over the cars: the two canopies, their columns, lights and names; and the pump islands under them.
use crate::brand::{Brand, BRANDS};
use crate::frame::*;
use crate::sheet::{self, Drawing};
use crate::station::*;

const LAMP: u32 = 0xfdf8ea;
const SOFFIT: u32 = 0xe9e9e4;
impl<T: Out> Lay<'_, T> {
    /// a drawing on an upright face that looks along `out` (1 or -1) of v at `v`, its middle at `u`, its foot at `z`, `h` high; `thick`: raised letters,
    /// their sides the drawing again behind it, darker (only from near)
    pub fn sign(&mut self, d: Drawing, back: u32, u: f64, v: f64, out: f64, z: f64, h: f64, thick: f64) {
        if !Self::FULL { return; }
        // (a notice is a sticker, with no lamp behind it)
        let plain = d.cell == sheet::NOTICES.cell;
        let w = h * d.wide / 2.0 * out;
        let at = |l: &mut Self, v: f64, e: [u8; 4]| {
            l.paint(Paint { rgb: back, fin: fin::SIGN + d.cell, e });
            l.face_uv(&[[u - w, v, z], [u + w, v, z], [u + w, v, z + h], [u - w, v, z + h]], [0.0, out, 0.0], d.uv);
        };
        if thick > 0.0 {
            self.near(true);
            let n = (thick / 0.016).ceil();
            for k in 0..n as usize { at(self, v + out * (0.004 + (thick - 0.006) * k as f64 / n), [150, 0, 255, 200]); }
            self.near(false);
        }
        at(self, v + out * (thick + 0.004), [70, 0, 255, if plain { 200 } else { 0 }]);
    }
    /// a level band round a rectangle, `w` wide, outward from it
    fn rim(&mut self, hu: f64, hv: f64, w: f64, z: f64, up: f64) {
        let (a, b) = ([hu, hv], [hu + w, hv + w]);
        for s in [1.0, -1.0] {
            self.face(&[[-a[0], s * a[1], z], [a[0], s * a[1], z], [b[0], s * b[1], z], [-b[0], s * b[1], z]], [0.0, 0.0, up]);
            self.face(&[[s * a[0], -a[1], z], [s * a[0], a[1], z], [s * b[0], b[1], z], [s * b[0], -b[1], z]], [0.0, 0.0, up]);
        }
    }
    fn round_rect(&mut self, hu: f64, hv: f64, z: [f64; 2]) { self.sides([-hu, hu], [-hv, hv], z); }

    pub fn canopy(&mut self, s: &Station) {
        let b = &BRANDS[s.c];
        if s.form == Form::Arch { self.arch(s, b); } else { self.flat_canopy(s, b); }
    }
    fn flat_canopy(&mut self, s: &Station, b: &Brand) {
        let (hu, hv, z0) = (s.l / 2.0, s.d / 2.0, self.g + s.up);
        // (a small canopy has a shallower edge)
        let deep = b.fascia * (s.d / 7.0).clamp(0.62, 1.0);
        let z1 = z0 + deep;
        if !Self::DRAWN { self.block([-hu, hu], [-hv, hv], [z0, z1]); return; }
        let wear = 0.25 + 0.6 * s.wear;
        let mut top = z1;
        let mut on = [z0, z1, 0.0];
        for (k, x) in b.bands.iter().enumerate() {
            let low = if k + 1 == b.bands.len() { z0 } else { top - x.k * deep };
            self.paint(Paint::acp(x.c).worn(wear));
            self.round_rect(hu + x.out, hv + x.out, [low, top]);
            if x.out > 0.0 && Self::FULL { self.rim(hu, hv, x.out, top, 1.0); self.rim(hu, hv, x.out, low, -1.0); }
            if k == b.on { on = [low, top, x.out]; }
            top = low;
        }
        // the capping, the deck let down behind the fascia, its sheets running across
        if Self::FULL {
            self.paint(Paint::metal(0xa9adb0).worn(wear));
            self.round_rect(hu + 0.05, hv + 0.05, [z1 - 0.07, z1 + 0.02]);
            self.rim(hu - 0.12, hv - 0.12, 0.17, z1 + 0.02, 1.0);
            self.paint(Paint::sheet(0x9a9c9a).worn(wear));
            for d in [-1.0, 1.0] {
                let (u, v) = (hu - 0.12, hv - 0.12);
                self.face(&[[-u, d * v, z1 - 0.4], [u, d * v, z1 - 0.4], [u, d * v, z1 + 0.02], [-u, d * v, z1 + 0.02]], [0.0, -d, 0.0]);
                self.face(&[[d * u, -v, z1 - 0.4], [d * u, v, z1 - 0.4], [d * u, v, z1 + 0.02], [d * u, -v, z1 + 0.02]], [-d, 0.0, 0.0]);
            }
        }
        self.paint(Paint::sheet(0xa3a5a2).worn(0.3 + 0.7 * s.wear));
        let deck = if Self::FULL { z1 - 0.4 } else { z1 };
        self.flat([-hu + 0.12 * (z1 - deck) / 0.4, hu - 0.12 * (z1 - deck) / 0.4], [-hv + 0.12 * (z1 - deck) / 0.4, hv - 0.12 * (z1 - deck) / 0.4], deck, 1.0);
        // the soffit, a hand above the fascia's edge, and the light that runs along inside it
        self.soffit(s, hu, hv, z0);
        if Self::FULL {
            self.paint(Paint::lit(b.glow));
            self.round_rect(hu + 0.012, hv + 0.012, [z0, z0 + 0.045]);
            self.near(true);
            self.paint(Paint::acp(SOFFIT));
            self.rim(hu - 0.1, hv - 0.1, 0.112, z0, -1.0);
            self.near(false);
            self.names(s, b, hu, hv, on);
        }
        self.hung(s, hu, hv, z0);
    }
    /// the company's name on the long sides and its mark on the short ones, in raised letters
    fn names(&mut self, s: &Station, b: &Brand, hu: f64, hv: f64, on: [f64; 3]) {
        if !s.has(part::NAME) { return; }
        let (d, m, tall) = (sheet::name(s.c), sheet::mark(s.c), on[1] - on[0]);
        let h = (tall * 0.84).min((s.l - 0.6) / d.wide);
        let (w, back) = (h * d.wide, b.bands[b.on].c);
        let at: &[f64] = if b.ends && s.l > 2.0 * w + 5.0 { &[-1.0, 1.0] } else { &[0.0] };
        for out in [1.0, -1.0] {
            for e in at { self.sign(d, back, e * (hu - 0.7 - w / 2.0), out * (hv + on[2]), out, on[0] + (tall - h) / 2.0, h, 0.07); }
            // (the end's own frame: its v is this one's u)
            let (g, f) = (self.g, Frame { o: self.f.o, u: [-self.f.v[0] * out, -self.f.v[1] * out], v: [self.f.u[0] * out, self.f.u[1] * out] });
            let wide = s.d > w + 2.5 && !b.ends;
            self.within(f, g).sign(if wide { d } else { m }, back, 0.0, hu + on[2], 1.0, on[0] + (tall - h) / 2.0, h, 0.07);
        }
    }
    fn soffit(&mut self, s: &Station, hu: f64, hv: f64, z0: f64) {
        let z = if Self::FULL { z0 + 0.06 } else { z0 };
        self.paint(Paint::soffit(SOFFIT, s.has(part::LIGHTS)).worn(0.15 + 0.5 * s.wear).dark(0.82));
        self.flat([-hu, hu], [-hv, hv], z, -1.0);
        if !Self::FULL || !s.has(part::LIGHTS) { return; }
        // flat lamps in the planks, in rows along the lanes' sides
        let (nu, nv) = ((s.l / 4.2).round().max(1.0) as usize, if s.d > 6.0 { (s.d / 4.2).round().max(2.0) } else { 1.0 } as usize);
        for i in 0..nu { for j in 0..nv {
            let (u, v) = (-hu + s.l * (i as f64 + 0.5) / nu as f64, -hv + s.d * (j as f64 + 0.5) / nv as f64);
            // (some have gone, where nobody sees to them)
            let gone = rand01(s.seed, 500 + (i * 16 + j) as u32) < 0.3 * s.wear;
            self.near(true);
            self.paint(Paint::metal(0xc9cbca));
            self.some([u - 0.37, u + 0.37], [v - 0.37, v + 0.37], [z - 0.03, z], 47);
            self.near(false);
            self.paint(if gone { Paint::acp(0x8f918c) } else { Paint::lamp(LAMP) });
            self.flat([u - 0.3, u + 0.3], [v - 0.3, v + 0.3], z - 0.034, -1.0);
        } }
    }
    /// the mark on a round board under the soffit over each island's end
    fn hung(&mut self, s: &Station, hu: f64, hv: f64, z0: f64) {
        if !Self::FULL || !s.has(part::HUNG) || s.up < 4.5 { return; }
        let (g, b) = (self.g, &BRANDS[s.c]);
        self.near(true);
        for i in s.islands() {
            // (across the lane, so that whoever drives in sees them)
            let mut l = self.within(Frame::new(i.f.o[0], i.f.o[1], i.f.bearing() - 90.0), g);
            for e in [-1.0, 1.0] {
                let v = e * (i.len / 2.0 - 0.15);
                if v.abs() > if s.across { hv } else { hu } { continue; }
                l.paint(Paint::metal(0xb4b8ba));
                for u in [-0.22, 0.22] { l.bar([u, v, z0 - 0.17], [u, v, z0 + 0.06], 0.012, 4); }
                l.paint(Paint::lit(b.field));
                l.block([-0.34, 0.34], [v - 0.05, v + 0.05], [z0 - 0.85, z0 - 0.17]);
                for o in [-1.0, 1.0] { l.sign(sheet::mark(s.c), b.field, 0.0, v + o * 0.05, o, z0 - 0.82, 0.62, 0.0); }
            }
        }
        self.near(false);
    }

    /// BoilMax's curved one: a barrel roof, its long edges a straight fascia, each end a deep band that follows the curve, closed under it
    fn arch(&mut self, s: &Station, b: &Brand) {
        let (hu, hv, z0, deep) = (s.l / 2.0, s.d / 2.0, self.g + s.up, 0.75);
        let rise = 0.09 * s.d.clamp(5.0, 16.0);
        let n = if Self::FULL { 12 } else if Self::DRAWN { 6 } else { 4 };
        let (red, yellow, wear) = (b.bands[0].c, b.bands[1].c, 0.25 + 0.6 * s.wear);
        let v = |k: usize| -hv + s.d * k as f64 / n as f64;
        let z = |k: usize| { let t = v(k) / hv; z0 + rise * (1.0 - t * t) };
        for k in 0..n {
            let (a, c, za, zc) = (v(k), v(k + 1), z(k), z(k + 1));
            self.paint(Paint::sheet(0x8f6a68).worn(0.3 + 0.7 * s.wear));
            self.face(&[[-hu, a, za + deep], [hu, a, za + deep], [hu, c, zc + deep], [-hu, c, zc + deep]], [0.0, 0.0, 1.0]);
            for e in [-1.0, 1.0] {
                self.paint(Paint::acp(red).worn(wear));
                self.face(&[[e * hu, a, za], [e * hu, c, zc], [e * hu, c, zc + deep], [e * hu, a, za + deep]], [e, 0.0, 0.0]);
                if !Self::DRAWN { continue; }
                // the yellow tube along its lower edge, and the slate panel under the curve, set back
                if Self::FULL {
                    let (p, q) = (e * (hu + 0.05), [za + 0.1, zc + 0.1]);
                    self.paint(Paint::acp(yellow).worn(wear));
                    self.face(&[[p, a, q[0]], [p, c, q[1]], [p, c, q[1] + 0.13], [p, a, q[0] + 0.13]], [e, 0.0, 0.0]);
                    self.face(&[[e * hu, a, q[0] + 0.13], [e * hu, c, q[1] + 0.13], [p, c, q[1] + 0.13], [p, a, q[0] + 0.13]], [0.0, 0.0, 1.0]);
                    self.face(&[[e * hu, a, q[0]], [e * hu, c, q[1]], [p, c, q[1]], [p, a, q[0]]], [0.0, 0.0, -1.0]);
                }
                self.paint(Paint::acp(red));
                self.face(&[[e * hu, a, za], [e * hu, c, zc], [e * (hu - 0.3), c, zc], [e * (hu - 0.3), a, za]], [0.0, 0.0, -1.0]);
                let (ya, yc) = (za.max(z0 + 0.02), zc.max(z0 + 0.02));
                self.paint(Paint::acp(0x4a5064).worn(wear));
                self.face(&[[e * (hu - 0.3), a, z0 + 0.02], [e * (hu - 0.3), c, z0 + 0.02], [e * (hu - 0.3), c, yc], [e * (hu - 0.3), a, ya]], [e, 0.0, 0.0]);
            }
        }
        for o in [-1.0, 1.0] {
            self.paint(Paint::acp(red).worn(wear));
            self.face(&[[-hu, o * hv, z0], [hu, o * hv, z0], [hu, o * hv, z0 + deep], [-hu, o * hv, z0 + deep]], [0.0, o, 0.0]);
            if Self::FULL { self.paint(Paint::acp(yellow).worn(wear)); self.some([-hu - 0.05, hu + 0.05], if o > 0.0 { [hv, hv + 0.05] } else { [-hv - 0.05, -hv] }, [z0 + 0.1, z0 + 0.23], 63); }
        }
        if !Self::DRAWN { self.flat([-hu, hu], [-hv, hv], z0, -1.0); return; }
        self.soffit(s, hu - 0.3, hv, z0);
        if Self::FULL && s.has(part::NAME) {
            let d = sheet::name(s.c); let h = 0.46f64.min((s.l - 0.6) / d.wide); let w = h * d.wide;
            let at: &[f64] = if s.l > 2.0 * w + 5.0 { &[-1.0, 1.0] } else { &[0.0] };
            for o in [-1.0, 1.0] { for e in at { self.sign(d, red, e * (hu - 0.7 - w / 2.0), o * hv, o, z0 + 0.255, h, 0.07); } }
        }
    }

    /// the islands: a concrete kerb with its paint, the column, the guards at its ends, and under the curved canopy its portal
    pub fn islands(&mut self, s: &Station, height: &dyn Fn(f64, f64) -> f64) {
        let (b, top) = (&BRANDS[s.c], self.g + s.up + if s.form == Form::Arch { 0.05 } else { 0.08 });
        for (k, i) in s.islands().iter().enumerate() {
            let g = height(i.f.o[0], i.f.o[1]);
            self.to.ground(g);
            let (e, w, t) = (i.len / 2.0, ISLAND_W / 2.0, g + ISLAND_H);
            let mut l = self.within(i.f, g);
            // the base: its corners cut, standing a little into the ground
            let c = 0.22;
            let ring = [[-e + c, -w], [e - c, -w], [e, -w + c], [e, w - c], [e - c, w], [-e + c, w], [-e, w - c], [-e, -w + c]];
            l.paint(Paint::concrete(0xa9a8a1).worn(0.5 + 0.5 * s.wear));
            for j in 0..8 { let (p, q) = (ring[j], ring[(j + 1) % 8]); l.face(&[[p[0], p[1], g - 0.3], [q[0], q[1], g - 0.3], [q[0], q[1], t], [p[0], p[1], t]], [p[0] + q[0], (p[1] + q[1]) * 4.0, 0.0]); }
            l.face(&ring.map(|p| [p[0], p[1], t]), [0.0, 0.0, 1.0]);
            if Self::FULL {
                // the kerb's paint in turns of 0.5 m, on its sides and a hand's width of its top
                l.near(true);
                let n = ((2.0 * (e - c)) / 0.5).round().max(2.0) as usize;
                let one = b.kerb[0] == b.kerb[1];
                for j in 0..if one { 1 } else { n } {
                    let m = if one { 1 } else { n } as f64;
                    let (u0, u1) = (-e + c + 2.0 * (e - c) * j as f64 / m, -e + c + 2.0 * (e - c) * (j as f64 + 1.0) / m);
                    l.paint(Paint::render(b.kerb[j & 1]).worn(0.5 + 0.5 * s.wear));
                    for o in [-1.0, 1.0] {
                        l.face(&[[u0, o * (w + 0.004), g - 0.02], [u1, o * (w + 0.004), g - 0.02], [u1, o * (w + 0.004), t + 0.003], [u0, o * (w + 0.004), t + 0.003]], [0.0, o, 0.0]);
                        l.face(&[[u0, o * (w - 0.1), t + 0.003], [u1, o * (w - 0.1), t + 0.003], [u1, o * (w + 0.004), t + 0.003], [u0, o * (w + 0.004), t + 0.003]], [0.0, 0.0, 1.0]);
                    }
                }
                l.near(false);
            }
            if s.l > 0.0 { l.column(s, b, t, top, k); }
            if s.form == Form::Arch { l.portal(b, i.len - 2.0 * c + 0.2, 2.35f64.min(top - t - 0.9), t, s.wear); }
            if !Self::DRAWN {
                for &u in &i.pumps[..i.n] { l.block([u - PUMP[0] / 2.0, u + PUMP[0] / 2.0], [-PUMP[1] / 2.0, PUMP[1] / 2.0], [t, t + PUMP[2]]); }
            }
            if s.has(part::GUARDS) { l.guards(b, e, w, g); }
        }
        self.to.ground(self.g);
    }
    /// a U of steel tube round each end of an island, its feet in the ground
    fn guards(&mut self, b: &Brand, e: f64, w: f64, g: f64) {
        if !Self::DRAWN { for o in [-1.0, 1.0] { let u = o * (e + 0.28); self.block([u - 0.05, u + 0.05], [-w, w], [g, g + 0.85]); } return; }
        if !Self::FULL { return; }
        self.near(true);
        for o in [-1.0, 1.0] {
            let (u, r) = (o * (e + 0.28), 0.12);
            self.paint(Paint::metal(b.guard).worn(0.6));
            self.pipe(&[[u, -w, g - 0.1], [u, -w, g + 0.85 - r], [u, -w + 0.3 * r, g + 0.85 - 0.3 * r], [u, -w + r, g + 0.85], [u, w - r, g + 0.85], [u, w - 0.3 * r, g + 0.85 - 0.3 * r], [u, w, g + 0.85 - r], [u, w, g - 0.1]], 0.045, 7);
            self.paint(Paint::render(0x26282a));
            for v in [-w, w] { self.bar([u, v, g + 0.42], [u, v, g + 0.58], 0.0475, 7); }
        }
        self.near(false);
    }
    fn column(&mut self, s: &Station, b: &Brand, t: f64, top: f64, k: usize) {
        let r = s.column();
        let skin = Paint::acp(b.column).worn(0.35 + 0.6 * s.wear);
        self.paint(skin);
        if b.round { self.round([0.0, 0.0], r, [t, top]); } else { self.sides([-r, r], [-r, r], [t, top]); }
        if !Self::DRAWN { return; }
        // its foot in the company's colour, where knees and hoses rub, and a plate at its head
        self.paint(Paint::acp(b.foot).worn(0.6 + 0.4 * s.wear));
        let o = r + 0.02;
        if b.round { self.round([0.0, 0.0], o, [t, t + 1.05]); } else { self.sides([-o, o], [-o, o], [t, t + 1.05]); }
        if !Self::FULL { return; }
        self.near(true);
        if !b.round { self.flat([-o, o], [-o, o], t + 1.05, 1.0); }
        self.paint(Paint::metal(0x8f9496).worn(0.7));
        // the rain pipe down one face, its brackets
        let u = if k & 1 == 0 { r + 0.05 } else { -r - 0.05 };
        self.bar([u, 0.0, t], [u, 0.0, top], 0.045, 7);
        for z in [1.4, 2.9] { self.some([u - 0.06, u + 0.06], [-0.07, 0.07], [t + z, t + z + 0.04], 63); }
        // what one may not do here, on both sides the cars pass
        for o in [-1.0, 1.0] {
            let v = o * (r + 0.012);
            self.paint(Paint::metal(0xd4d6d5));
            self.some([-0.24, 0.24], if o > 0.0 { [r, v] } else { [v, -r] }, [t + 1.3, t + 1.78], 63);
            self.sign(sheet::NOTICES, 0xffffff, 0.0, v, o, t + 1.31, 0.46, 0.0);
        }
        self.near(false);
    }
    /// the plate that stands over a curved canopy's island: a flat top on two legs that curve out and down to its ends
    fn portal(&mut self, b: &Brand, len: f64, h: f64, t: f64, wear: f64) {
        let (vo, hw, thick) = (len / 2.0 - 0.15, 0.35, 0.16);
        let vt = 0.5 * vo;
        let vi = (vo - 0.5).max(vt * 0.5 + 0.3);
        let vti = (vt - 0.36).min(vi - 0.2);
        let n = if Self::FULL { 8 } else { 3 };
        let bez = |p: [[f64; 2]; 4], s: f64| { let r = 1.0 - s; let w = [r * r * r, 3.0 * s * r * r, 3.0 * s * s * r, s * s * s]; [0, 1].map(|i| (0..4).map(|k| w[k] * p[k][i]).sum::<f64>()) };
        let (mut outer, mut inner) = (vec![[0.0, h]], vec![[0.0, h - thick]]);
        for k in 0..=n {
            let s = k as f64 / n as f64;
            outer.push(bez([[vt, h], [vt + 0.53 * (vo - vt), h], [vo - 0.05, 0.57 * h], [vo, 0.0]], s));
            inner.push(bez([[vti, h - thick], [vti + 0.5 * (vi - vti), h - thick], [vi - 0.03, 0.53 * (h - thick)], [vi, 0.0]], s));
        }
        let skin = Paint::acp(b.bands[0].c).worn(0.35 + 0.6 * wear);
        for e in [-1.0, 1.0] { for k in 0..outer.len() - 1 {
            let (a, c, p, q) = (outer[k], outer[k + 1], inner[k], inner[k + 1]);
            self.paint(skin);
            for o in [-hw, hw] { self.face(&[[e * a[0], o, t + a[1]], [e * c[0], o, t + c[1]], [e * q[0], o, t + q[1]], [e * p[0], o, t + p[1]]], [0.0, o, 0.0]); }
            self.face(&[[e * a[0], -hw, t + a[1]], [e * c[0], -hw, t + c[1]], [e * c[0], hw, t + c[1]], [e * a[0], hw, t + a[1]]], [e * (a[1] - c[1]), 0.0, c[0] - a[0] + 1e-6]);
            self.face(&[[e * p[0], -hw, t + p[1]], [e * q[0], -hw, t + q[1]], [e * q[0], hw, t + q[1]], [e * p[0], hw, t + p[1]]], [-e * (p[1] - q[1]), 0.0, -(q[0] - p[0]) - 1e-6]);
        } }
    }
}
