//! The signs by the road: the tall one with the mark and the prices, and the small ones at the way in and out.
use crate::brand::{Brand, Pylon, BRANDS};
use crate::frame::*;
use crate::sheet;
use crate::station::*;

impl<T: Out> Lay<'_, T> {
    /// both faces of a cabinet: its field lit from within, a drawing on it
    fn cabinet(&mut self, field: u32, lit: bool, d: Option<(sheet::Drawing, f64)>, u: [f64; 2], v: f64, z: [f64; 2], frame: u32) {
        self.paint(Paint::metal(frame));
        self.block(u, [-v, v], z);
        if !Self::DRAWN { return; }
        let (m, mid) = (0.035, (u[0] + u[1]) / 2.0);
        for o in [-1.0, 1.0] {
            self.paint(if lit { Paint::lit(field) } else { Paint::acp(field) });
            let w = o * (v + 0.006);
            self.face(&[[u[0] + m, w, z[0] + m], [u[1] - m, w, z[0] + m], [u[1] - m, w, z[1] - m], [u[0] + m, w, z[1] - m]], [0.0, o, 0.0]);
            if let Some((d, h)) = d { self.sign(d, field, mid, o * (v + 0.006), o, (z[0] + z[1] - h) / 2.0, h, 0.0); }
        }
    }
    /// the tall sign, its foot at the frame's middle, its faces looking along v both ways
    pub fn totem(&mut self, s: &Station, high: f64) {
        let (b, g): (&Brand, f64) = (&BRANDS[s.c], self.g);
        let high = crate::boxes::totem_high(s, high);
        let (w, v) = (1.0, 0.16);
        let worn = 0.3 + 0.7 * s.wear;
        // its concrete foot
        self.paint(Paint::concrete(0xa3a29b).worn(0.8));
        self.stand([-w - 0.1, w + 0.1], [-0.32, 0.32], [g - 0.4, g + 0.22]);
        let (mark, price, strip) = (1.86, 1.86, 0.46);
        let gap = 0.05;
        let z4 = g + high;
        let z3 = z4 - mark;
        let z2 = z3 - gap - price;
        let z1 = z2 - gap - strip;
        let z0 = z1 - gap - strip;
        match b.pylon {
            Pylon::Slab => {
                self.paint(Paint::acp(b.body).worn(worn));
                self.stand([-w - 0.06, w + 0.06], [-v, v], [g + 0.22, z4 + 0.14]);
                // (a strip of light up its edge towards the cars)
                if Self::FULL { self.paint(Paint::lit(b.glow)); self.some([-w - 0.075, -w - 0.06], [-0.05, 0.05], [g + 0.5, z4], 13); }
            }
            Pylon::Posts => {
                self.paint(Paint::metal(b.body).worn(worn));
                for u in [-0.62, 0.62] { if Self::FULL { self.round([u, 0.0], 0.1, [g + 0.22, z4]); } else { self.stand([u - 0.1, u + 0.1], [-0.1, 0.1], [g + 0.22, z4]); } }
            }
            Pylon::Flag => {
                self.paint(Paint::acp(b.body).worn(worn));
                self.stand([-w - 0.3, -w], [-v - 0.03, v + 0.03], [g + 0.22, z4 + 0.1]);
                self.paint(Paint::metal(0x9da2a5).worn(worn));
                self.stand([w - 0.16, w - 0.06], [-0.05, 0.05], [g + 0.22, z0]);
            }
        }
        let out = v + if b.pylon == Pylon::Slab { 0.05 } else { 0.0 };
        let frame = if b.pylon == Pylon::Slab { b.body } else { 0xc3c7c9 };
        self.cabinet(b.field, true, Some((sheet::mark(s.c), 1.66)), [-w, w], out, [z3, z4], frame);
        self.cabinet(0x101214, false, Some((sheet::PRICES[b.white as usize], price - 0.08)), [-w, w], out, [z2, z3 - gap], 0x2a2d30);
        let shop = s.shop.is_some_and(|k| k.kind != Kind::Shut && k.kind != Kind::Kiosk);
        if shop { self.cabinet(b.strip, true, Some((sheet::shop(s.c), 0.38)), [-w, w], out, [z1, z2 - gap], frame); }
        if s.has(part::AIR) && s.shop.is_some() { self.cabinet(0x1d3f8f, true, Some((sheet::AIR, 0.38)), [-w, w], out, [z0, z1 - gap], frame); }
    }
    /// the small one at the way in or out: the mark over its one word
    pub fn way(&mut self, s: &Station, exit: bool) {
        let (b, g) = (&BRANDS[s.c], self.g);
        self.paint(Paint::concrete(0xa3a29b).worn(0.8));
        self.stand([-0.5, 0.5], [-0.16, 0.16], [g - 0.3, g + 0.1]);
        self.paint(Paint::acp(b.body).worn(0.5 + 0.5 * s.wear));
        self.stand([-0.62, 0.62], [-0.07, 0.07], [g + 0.1, g + 1.55]);
        if !Self::FULL { return; }
        self.near(true);
        self.cabinet(b.field, true, Some((sheet::mark(s.c), 0.7)), [-0.42, 0.42], 0.085, [g + 0.68, g + 1.48], b.body);
        for o in [-1.0, 1.0] { self.sign(if exit { sheet::EXIT } else { sheet::ENTRY }, 0x1d3f8f, 0.0, o * 0.07, o, g + 0.34, 0.265, 0.0); }
        self.near(false);
    }
}
