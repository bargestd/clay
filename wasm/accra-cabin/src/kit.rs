//! The parts of an interior, each fitted to the body it goes in: door cards, roof, seats, dash, wheel, console, floor, boot, engine bay. A part's shape is a few
//! numbers of its design (`design.rs`); its surface is a place on the design's sheet (its file's `sheet`), cut from the design's own picture.
//! Triangles go where an edge is seen or something stands out by more than about a centimetre; the rest is the sheet's (docs/research/car-interiors, "Depth
//! without triangles").
use crate::design::*;
use crate::fit::*;
use accra_bounce::bvh::Scene;
use crate::mesh::*;
use std::collections::HashMap;

pub struct Kit<'a> { pub m: Mesh, pub b: &'a Body, pub f: &'a Fit, pub d: &'a Design, /** its seats' levels (tools/npc/seats.mjs) */ seats: &'a [u8], pub light: bool, /** the roof lining's front edge, from side to side */ front: Vec<V>, reg: HashMap<String, [f32; 4]>, /** the dash's face, its lip's height, its half width */ dash: (f32, f32, f32), /** the corners laid on a pane, which stay there but for a few centimetres (lib.rs make) */ pub laid: std::ops::Range<usize> }

const X: V = [1.0, 0.0, 0.0];
const Y: V = [0.0, 1.0, 0.0];
const Z: V = [0.0, 0.0, 1.0];
/// `t` along a table of (t, value)
pub fn table(t: &[(f32, f32)], x: f32) -> f32 {
    if x <= t[0].0 { return t[0].1; }
    for w in t.windows(2) { if x <= w[1].0 { return mix(w[0].1, w[1].1, (x - w[0].0) / (w[1].0 - w[0].0)); } }
    t[t.len() - 1].1
}

impl<'a> Kit<'a> {
    pub fn new(b: &'a Body, f: &'a Fit, d: &'a Design, seats: &'a [u8], light: bool) -> Kit<'a> {
        // (3 of 2,048 in from its edges: a smaller level does not bring in its neighbour)
        let reg = d.sheet.iter().map(|(n, r)| (n.clone(), [(r[0] + 3.0) / 2048.0, (r[1] + 3.0) / 2048.0, (r[0] + r[2] - 3.0) / 2048.0, (r[1] + r[3] - 3.0) / 2048.0])).collect();
        // the dash: a hand's width past the wheel, as wide as the doors leave it
        let xf = f.wheel[0] + d.dash.gap;
        let half = f.doors.iter().filter(|d| d.panel == 0).map(|o| b.door_side(o, (o.low(), o.belt), f.half).at(xf, f.belt - 0.1)).fold(f32::MAX, f32::min);
        let half = if half < 5.0 { half - 0.075 } else { f.half };
        Kit { m: Mesh::default(), b, f, d, seats, light, front: vec![], reg, dash: (xf, f.belt + d.dash.lift, half), laid: 0..0 }
    }
    fn r(&self, n: &str) -> [f32; 4] { *self.reg.get(n).unwrap_or(&self.reg["plain"]) }
    fn has(&self, n: &str) -> bool { self.reg.contains_key(n) }
    /// a plain colour of the design's (sheet's `plain`: two across, eight down)
    fn c(&self, k: usize) -> Uv { let r = self.r("plain"); [mix(r[0], r[2], 0.25 + 0.5 * (k % 2) as f32), mix(r[1], r[3], (0.5 + (k / 2) as f32) / 8.0)] }
    fn uv(r: [f32; 4], u: f32, v: f32) -> Uv { [mix(r[0], r[2], u.clamp(0.0, 1.0)), mix(r[1], r[3], v.clamp(0.0, 1.0))] }
    /// the lines a sheet is laid along: every one of them, or every other for the light form
    fn lines(&self, l: &[f32]) -> Vec<f32> { if !self.light || l.len() < 5 { return l.to_vec(); } let n = l.len(); l.iter().enumerate().filter(|(k, _)| *k == 0 || *k == n - 1 || k % 2 == 0 && *k != n - 2).map(|x| *x.1).collect() }
    fn even(&self, n: usize) -> Vec<f32> { let n = if self.light { (n / 2).max(2) } else { n }; (0..=n).map(|k| k as f32 / n as f32).collect() }
    fn plain_box(&mut self, c: V, ax: [V; 3], h: V, r: f32, k: usize, st: St) { let q = self.c(k); self.m.rbox(c, ax, h, r, &|_, _, _| q, st); }

    // ---------------------------------------------------------------- the doors
    pub fn doors(&mut self) {
        for o in self.f.doors.clone() { if o.slides { self.slider(&o); } else { self.card(&o); } }
    }
    /// A door's inner panel: a surface laid inside its path, rounded over at its edge, and that edge plain dark trim going down behind the flange the door's own metal has all
    /// round (mend.rs `open_up`). Along the window's foot a dark strip closes it to the glass; where the path is drawn further in than the flange reaches, one closes it to
    /// the door's edge too. So the path may be drawn anywhere inside the door (Kobina, 31 Dec 2026) and the two never come apart. Its picture is on its face alone: never
    /// drawn out over the edge
    fn board(&mut self, o: &Door, us: &[f32], vs: &[f32], deep: &dyn Fn(f32, f32) -> f32, uv: &dyn Fn(f32, f32) -> Uv, st: St) {
        const EDGE: f32 = 0.009; let seat = crate::mend::DOOR - 0.007;
        let side = o.side; let skin = self.b.door_side(o, (o.low() + 0.035, o.belt), self.f.half); let (nu, nv) = (us.len(), vs.len());
        let c = Patch::corners(&o.path); let (rim, lip, face) = (Patch::new(&o.path, c), Patch::new(&inset(&o.path, if self.light { 0.0 } else { 0.0025 }), c), Patch::new(&inset(&o.path, EDGE), c)); let light = self.light;
        let at = |i: usize, j: usize| (us[(i.max(1) - 1).min(nu - 1)], vs[(j.max(1) - 1).min(nv - 1)]); let edge = |i: usize, j: usize| i == 0 || i == nu + 1 || j == 0 || j == nv + 1;
        let foot = |i: usize, j: usize| -> V { let (u, v) = at(i, j); let q = rim.at(u, v); [q[0], q[1], side * (skin.at(q[0], q[1]) - seat)] };
        let p = |i: usize, j: usize| -> V { let (u, v) = at(i, j); if !edge(i, j) { let q = face.at(u, v); return [q[0], q[1], side * (skin.at(q[0], q[1]) - deep(u, v))]; } if light { return foot(i, j); } let q = lip.at(u, v); [q[0], q[1], side * (skin.at(q[0], q[1]) - (deep(u, v) - 0.006).max(seat))] };
        let (ru, rv) = if light { (0.03, 0.05) } else { (0.008, 0.016) }; let pic = |i: usize, j: usize| uv(if i == 0 { ru } else if i == nu + 1 { 1.0 - ru } else { us[i - 1] }, if j == 0 { rv } else if j == nv + 1 { 1.0 - rv } else { vs[j - 1] });
        let sharp: (Vec<usize>, Vec<usize>) = if light { (vec![1, nu], vec![1, nv]) } else { (vec![], vec![]) }; self.m.sheet(nu + 2, nv + 2, &p, &pic, &sharp.0, &sharp.1, false, side < 0.0, st);
        let dark = self.c(6); let mut round: Vec<(usize, usize)> = (0..=nu + 1).map(|i| (i, 0)).collect(); let corners = [nu + 1, nu + nv + 2, 2 * nu + nv + 3];
        round.extend((1..=nv + 1).map(|j| (nu + 1, j))); round.extend((0..=nu).rev().map(|i| (i, nv + 1))); round.extend((0..=nv).rev().map(|j| (0, j)));
        let low: Vec<V> = round.iter().map(|&(i, j)| foot(i, j)).collect();
        // (its thickness)
        if !light { self.m.sheet(round.len(), 2, &|k, r| if r == 0 { p(round[k].0, round[k].1) } else { low[k] }, &|_, _| dark, &corners, &[], false, side > 0.0, st); }
        // (up to the glass: no further along than the door goes there, and as far out as the nearest place that has glass or skin beside it)
        let b = self.b; let top: Vec<(V, Option<f32>)> = low[..nu + 2].iter().map(|q| { let y = q[1].max(o.sill(q[0]) + 0.010); let (x0, x1) = o.row(y).unwrap_or(o.along()); let x = q[0].clamp(x0 + 0.008, x1 - 0.008);
            let z = b.glass.hit([x, y, 0.0], [1e-4, 1e-4, side], 2.0, 0, false).map(|h| h.t).into_iter().chain(o.out(x, y)).chain(o.out(x, y - 0.02)).filter(|&z| z > q[2].abs() && z < q[2].abs() + 0.09).fold(f32::MAX, f32::min); ([x, y, 0.0], (z < 5.0).then_some(z - 0.002)) }).collect();
        let up: Vec<V> = (0..top.len()).map(|k| { let z = (0..top.len()).flat_map(|d| [k.checked_sub(d), Some(k + d)]).flatten().find_map(|j| top.get(j).and_then(|t| t.1)).unwrap_or(low[k][2].abs()); [top[k].0[0], top[k].0[1], side * z.min(low[k][2].abs() + 0.06)] }).collect();
        self.m.sheet(nu + 2, 2, &|k, r| if r == 0 { low[k] } else { up[k] }, &|_, _| dark, &[], &[], false, side > 0.0, st);
        // (and to the door's edge, where the path keeps further in than the flange)
        if light { return; }
        let to: Vec<Option<V>> = round.iter().zip(&low).map(|(&(_, j), q)| { if j == 0 { return None; } let e = o.edge([q[0], q[1]]); let n = [e[0] - q[0], e[1] - q[1]]; let l = n[0].hypot(n[1]); if l < crate::mend::HEM - 0.006 { return None; }
            let z = o.out(e[0] - n[0] / l * 0.006, e[1] - n[1] / l * 0.006).filter(|z| (z - q[2].abs() - seat).abs() < 0.05).map_or(q[2].abs(), |z| z - seat); Some([e[0], e[1], side * z]) }).collect();
        let mut k = 0; while k < to.len() { if to[k].is_none() { k += 1; continue; } let a = k.saturating_sub(1).max(nu + 1); while k < to.len() && to[k].is_some() { k += 1; } let z = k.min(to.len() - 1); if z > a { self.m.sheet(z - a + 1, 2, &|i, r| if r == 0 { low[a + i] } else { to[a + i].unwrap_or(low[a + i]) }, &|_, _| dark, &[], &[], false, side > 0.0, st); } }
    }
    fn card(&mut self, o: &Door) {
        let from = self.m.tris(); let d = self.d; let (us, vs) = (self.lines(&d.card.us), self.lines(&d.card.vs)); let reg = self.r("door");
        self.board(o, &us, &vs, &|u, v| d.card.thick + relief(&d.card.form, u, v), &|u, v| Self::uv(reg, u, v), TRIM.on(o.panel));
        self.m.count("doors", from);
    }
    /// the side between the last door and the back seat: the card's own surface carried on
    /// how far out from the middle a side may stand between these places and stay in front of whatever the body has there: its wheel arch, its own black ribs
    fn clear(&self, s: f32, x: (f32, f32), y: (f32, f32)) -> f32 { self.clear_but(s, x, y, &|_| false) }
    fn clear_but(&self, s: f32, x: (f32, f32), y: (f32, f32), hid: &dyn Fn(V) -> bool) -> f32 {
        let mut m = 9.0f32;
        for a in 0..13 { for b in 0..11 { let (x, y) = (mix(x.0, x.1, a as f32 / 12.0), mix(y.0, y.1, b as f32 / 10.0)); if let Some(h) = self.b.solid.hit([x, y, 0.0], [1e-4, 1e-4, s], 1.2, 1, false) { if h.t > 0.4 && !hid([x, y, h.t]) { m = m.min(h.t); } } } }
        m - 0.014
    }
    pub fn quarters(&mut self, x0: f32, x1: f32) {
        let from = self.m.tris();
        let d = self.d;
        for s in [-1.0f32, 1.0] {
            let x1 = self.f.doors.iter().filter(|o| o.side == s && !o.slides).map(|o| o.along().0).fold(x1, f32::min) - 0.02;
            let x1 = if s > 0.0 { self.f.doors.iter().filter(|o| o.side == s && o.slides).map(|o| o.along().0 - 0.03).fold(x1, f32::min) } else { x1 };
            if x1 - x0 < 0.12 { continue; }
            let skin = self.b.side(s, (x0, x1), (self.f.floor + 0.1, self.f.belt), self.f.half);
            let (us, mut vs) = (self.even(if self.f.van { 6 } else { 4 }), self.lines(&d.card.vs)); let (top, low) = (self.f.belt - 0.006, self.f.floor + 0.02);
            // (over a wheel's arch it steps in: just over the arch's own top, not at the next of its rows, or the step stood on the seat's end like a shelf)
            if !self.f.van { let mut h = f32::MIN; for i in 0..=8 { for k in 0..=6 { let (x, z) = (mix(x0, x1, i as f32 / 8.0), mix(0.60, self.f.half * 0.92, k as f32 / 6.0)); if let Some(t) = self.b.solid.hit([x, top - 0.03, s * z], [1e-4, -1.0, 1e-4], top - low, 1, false) { h = h.max(top - 0.03 - t.t); } } }
                if h > low + 0.05 && h < top - 0.12 { let v = |y: f32| (top - y) / (top - low); let (a, b) = (v(h + 0.036), v(h + 0.016)); vs.retain(|&q| q <= 0.0 || q >= 1.0 || q < a - 0.03 || q > b + 0.03); vs.extend([a, b]); vs.sort_by(f32::total_cmp); } }
            let reg = self.r(if self.f.van { "sdoor" } else { "door" });
            let (nu, nv) = (us.len(), vs.len());
            let van = self.f.van;
            // (what stands behind the last row's own back is hidden by it: the arch's top there was made room for beside the cushion, and stood on the seat's end like a flap)
            let last = self.f.rows.last().copied(); let (y0, ends) = (self.f.hip[1] - 0.09, 0.95 * (self.f.half - 0.01)); let hid = move |p: V| last.is_some_and(|x| p[2] < ends && p[1] > y0 - 0.05 && p[0] < x - 0.11 - (p[1] - y0) * 0.45 + 0.09);
            // (in front of what the body has inside it there, a step either way)
            let room: Vec<f32> = (0..(nv + 1) * nu).map(|k| { let (i, j) = (k % nu, (k / nu).max(1) - 1); if van { return 9.0; } let at = |i: usize, j: usize| (mix(x0, x1, us[i]), mix(top, low, vs[j])); let (a, b) = (at(i.saturating_sub(1), j.saturating_sub(1)), at((i + 1).min(nu - 1), (j + 1).min(nv - 1))); self.clear_but(s, (a.0, b.0), (b.1, a.1), &hid).max(0.58) }).collect();
            let p = |i: usize, j: usize| -> V { let v = vs[j.max(1) - 1]; let (x, y) = (mix(x0, x1, us[i]), mix(top, low, v)); let t = if j == 0 { 0.01 } else if van { 0.05 } else { d.card.thick + relief(&d.card.form, 0.1, v) }; [x, y + if j == 0 { 0.004 } else { 0.0 }, s * (skin.at(x, y) - t).min(room[j * nu + i])] };
            let card = self.f.doors.iter().find(|o| !o.slides).map_or(1.0, |o| { let a = o.along(); a.1 - a.0 }); let long = ((x1 - x0) / card * 0.5).min(0.335);
            let uv = |i: usize, j: usize| { let v = if j == 0 { vs[0] + 0.05 } else { vs[j - 1] }; if van { Self::uv(reg, mix(0.03, 0.97, us[i]), mix(0.13, 0.565, v)) } else { Self::uv(reg, 0.012 + long * (1.0 - (1.0 - 2.0 * us[i]).abs()), v) } };
            // (over the wheel arch it steps in and out again: a step takes the picture folded back from its inner corner by its own length, or its cloth is drawn out to threads)
            let tall = top - low; let at = |j: usize| if j == 0 { vs[0] } else { vs[j - 1] };
            let far = |i: usize, j: usize| { let (a, b) = (p(i, j), p(i, j + 1)); ((a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt() };
            let step: Vec<bool> = (0..nv).map(|j| j > 0 && !van && { let l = (0..nu).map(|i| far(i, j)).sum::<f32>() / nu as f32; l > 0.05 && l > 2.0 * (at(j + 1) - at(j)) * tall }).collect();
            let mut j = 0;
            while j < nv {
                if step[j] {
                    let out = (0..nu).map(|i| (p(i, j)[2] - p(i, j + 1)[2]) * s).sum::<f32>() > 0.0;
                    self.m.sheet(nu, 2, &|i, k| p(i, j + k), &|i, k| { let l = (far(i, j) / tall).min(0.165); let u = uv(i, j)[0]; let v = match (out, k) { (true, 0) => at(j), (true, _) => at(j) - l, (false, 0) => at(j + 1) + l, _ => at(j + 1) }; [u, Self::uv(reg, 0.0, v)[1]] }, &[], &[], false, s < 0.0, TRIM);
                    j += 1; continue;
                }
                let e = (j..nv).find(|&k| step[k]).unwrap_or(nv);
                self.m.sheet(nu, e - j + 1, &|i, k| p(i, j + k), &|i, k| uv(i, j + k), &[], if j == 0 { &[1] } else { &[] }, false, s < 0.0, TRIM);
                j = e;
            }
        }
        self.m.count("sides", from);
    }
    /// a bus's sides from its back to its front, a panel to a window and none where people get in; the covers over its wheels; the screen behind its driver; what is held on to
    pub fn bus(&mut self) {
        let from = self.m.tris(); let f = self.f; let (x0, x1) = (f.boot + 0.04, f.cowl - 0.04); let (top, low) = (f.belt - 0.006, f.floor); let reg = self.r("sdoor"); let vs = self.lines(&self.d.card.vs.clone()); let nv = vs.len();
        for s in [-1.0f32, 1.0] {
            let mut at = x0; let mut runs = vec![]; for w in f.ways.iter().filter(|w| w.0 == s) { runs.push((at, w.1)); at = w.2; } runs.push((at, x1));
            for (a, b) in runs { if b - a < 0.10 { continue; }
                let n = ((b - a) / 1.55).round().max(1.0) as usize; let skin = self.b.side(s, (a, b), (low + 0.1, f.belt), f.half + 0.08);
                for q in 0..n { let (a, b) = (mix(a, b, q as f32 / n as f32), mix(a, b, (q + 1) as f32 / n as f32));
                    let part = ((b - a) / 1.55).min(1.0); let uv = |i: usize, j: usize| Self::uv(reg, mix(0.03, 0.03 + 0.94 * part, i as f32), mix(0.13, 0.565, if j == 0 { vs[0] + 0.05 } else { vs[j - 1] }));
                    self.m.sheet(2, nv + 1, &|i, j| { let x = [a, b][i]; let y = mix(top, low, vs[j.max(1) - 1]); [x, y + if j == 0 { 0.004 } else { 0.0 }, s * (skin.at(x, y) - if j == 0 { 0.006 } else { 0.045 })] }, &uv, &[], &[1], false, s < 0.0, TRIM);
                }
            }
        }
        // the wheels' covers
        let k = self.c(6);
        for w in f.wheels.clone() { if w[3] < f.floor - 0.03 { continue; } for s in [-1.0f32, 1.0] {
            let (x0, x1, y1, z0, z1) = (w[0] - 0.07, w[1] + 0.07, w[3] + 0.04, w[2] - 0.05, f.half + 0.05);
            self.m.sheet(4, 2, &|i, j| [[x1, x1 - 0.03, x0 + 0.03, x0][i], [f.floor, y1, y1, f.floor][i], s * [z0, z1][j]], &|_, _| k, &[1, 2], &[], false, s > 0.0, TRIM);
            self.m.sheet(2, 2, &|i, j| [if j == 0 { [x0 + 0.03, x1 - 0.03][i] } else { [x0, x1][i] }, [y1, f.floor][j], s * z0], &|_, _| k, &[], &[], false, s < 0.0, TRIM);
        } }
        // what is held on to: a post at each side of a way in and by every third row, a rail along under the ceiling over each side of the aisle
        let (y, n) = (f.belt + 0.88, if self.light { 3 } else { 6 }); let c = self.c(3); let z = f.half - 0.93; let r = 0.017;
        for s in [-1.0f32, 1.0] { let (a, b) = (f.rows.last().copied().unwrap_or(0.0) + 0.45, f.hip[0] - 0.60); self.m.bar(&[[a - 0.10, self.b.up(a - 0.10, f.belt + 0.3, 0.0).map_or(f.roof, |t| f.belt + 0.3 + t) - 0.03, s * z], [a, y, s * z], [b, y, s * z]], r, n, false, &|_, _| c, TRIM); }
        let mut posts: Vec<[f32; 2]> = vec![]; for w in &f.ways { for x in [w.1 - 0.03, w.2 + 0.03] { if x < f.hip[0] - 0.3 { posts.push([x, w.0 * z]); } } }
        for (j, &x) in f.rows.iter().enumerate() { for s in [-1.0f32, 1.0] { if j % 3 == usize::from(s > 0.0) && j + 1 < f.rows.len() && self.sits(x, s) { posts.push([x - 0.28, s * z]); } } }
        for p in posts { let up = self.b.up(p[0], f.belt + 0.3, 0.0).map_or(f.roof, |t| f.belt + 0.3 + t) - 0.03; self.m.bar(&[[p[0], f.floor, p[1]], [p[0], up.min(f.roof - 0.02), p[1]]], r, n, false, &|_, _| c, TRIM); }
        // the driver's screen: a panel up to the windows, and the rail over it
        let (x, z0, z1) = (f.hip[0] - 0.62, -f.half, -z); let up = f.belt + 0.28; let k = self.c(6);
        self.plain_box([x, 0.5 * (f.floor + up), 0.5 * (z0 + z1)], [X, Y, Z], [0.014, 0.5 * (up - f.floor), 0.5 * (z1 - z0)], 0.006, 6, TRIM); let _ = k;
        self.m.bar(&[[x, f.floor, z1], [x, y, z1]], r, n, false, &|_, _| c, TRIM);
        self.m.count("sides", from);
    }
    /// whether two can sit on side `s` with their hips at `x`: not where people get in, nor beside the driver
    fn sits(&self, x: f32, s: f32) -> bool { !self.f.ways.iter().any(|w| w.0 == s && x + 0.62 > w.1 && x - 0.36 < w.2) }
    /// a bus's seats: two and two, five across the back; over a wheel they stand on its cover
    /// (its own form has the first rows whole and those behind them light: fifty seats seen from the door or through a window)
    pub fn rows(&mut self) {
        let f = self.f; const W: f32 = 0.44; let e = f.half - 0.045; let (n, light) = (f.rows.len(), self.light);
        for (j, &x) in f.rows.iter().enumerate() {
            self.light = light || j > 2;
            let over = f.wheels.iter().filter(|w| x + 0.30 > w[0] - 0.07 && x - 0.22 < w[1] + 0.07 && w[3] > f.floor).map(|w| w[3] + 0.04).fold(0.0, f32::max); let hip = (f.floor + 0.44).max(over + 0.235);
            if j + 1 == n { let gap = (2.0 * e / 5.0).min(0.47); for q in 0..5 { self.seat([x, hip, (q as f32 - 2.0) * gap], gap - 0.01, 0.56, 0.2, 1, 1); } continue; }
            for s in [-1.0f32, 1.0] { if !self.sits(x, s) { continue; } for q in 0..2 { self.seat([x, hip, s * (e - W * (q as f32 + 0.5))], W - 0.01, 0.56, 0.2, 1, if over > 0.0 { 2 } else { 1 }); } }
        }
        self.light = light;
    }
    /// the trotro's sliding door: a vinyl panel, a bar to hold, the step's edge
    fn slider(&mut self, o: &Door) {
        let from = self.m.tris();
        let (low, s) = (self.f.floor + 0.01, o.side); let x = o.path.iter().fold((f32::MAX, f32::MIN), |s, p| (s.0.min(p[0]), s.1.max(p[0]))); let (x0, x1) = x;
        let skin = self.b.side(s, o.along(), (low, o.belt), self.f.half);
        let (st, reg) = (TRIM.on(o.panel), self.r("sdoor"));
        let (us, vs) = (self.lines(&[0.0, 0.25, 0.5, 0.75, 1.0]), self.lines(&[0.0, 0.17, 0.19, 0.4, 0.6, 0.7, 0.735, 0.80, 1.0]));
        self.board(o, &us, &vs, &|u, v| 0.047 + 0.012 * span(0.022, 0.978, 0.004, u) * span(0.185, 0.71, 0.01, v), &|u, v| Self::uv(reg, u, v), st);
        let y = mix(o.belt, low, 0.09);
        let bar: Vec<V> = [(0.1, 0.04), (0.115, 0.075), (0.5, 0.078), (0.885, 0.075), (0.9, 0.04)].iter().map(|&(u, t)| { let x = mix(x0, x1, u); [x, y, s * (skin.at(x, y) - t - 0.012)] }).collect();
        let c = self.c(5); self.m.bar(&bar, 0.011, if self.light { 3 } else { 6 }, false, &|_, _| c, st);
        self.m.count("doors", from);
    }

    // ---------------------------------------------------------------- the roof
    /// how far the lining reaches ahead and behind on a line leaning `t` of the way to the windows
    pub fn roof(&mut self) {
        let from = self.m.tris();
        let (f, b) = (self.f, self.b);
        let eye = f.belt + 0.12;
        let (rf, rr) = f.roof_x;
        let xs = { let n = if f.van { 12 } else { 8 }; self.even(n) }; let ts = if self.light { vec![-1.0, -0.72, -0.3, 0.3, 0.72, 1.0] } else { vec![-1.0, -0.94, -0.72, -0.42, 0.0, 0.42, 0.72, 0.94, 1.0] };
        let mid = 0.5 * (rf + rr);
        let base = { let l = b.lean(mid, eye); if l.is_nan() { 1.1 } else { l } };
        let lean = |x: f32| { let x = x.clamp(rr + 0.12, rf - 0.12); let l = b.lean(x, eye); if l.is_nan() { base } else { l.min(base + 0.2) } };
        // (each end from outside in, back from the windscreen and on from the back window: a window in the roof is not taken for one of them, and a beam the skin
        // comes down to is where the lining stops)
        // (what is not much over the eye is no roof: an old dash's top, a seat's, a windscreen's sill. It is looked for from above them)
        let up = |x: f32, a: f32| { let low = 0.45 * (f.roof - eye) / a.cos(); b.up_from([x, eye + low * a.cos(), low * a.sin() + crate::fit::OFF], a).map(|u| u + low) };
        let end = |t: f32, x: f32, way: f32| {
            let a = t * 0.93 * lean(x); let (mut p, mut k) = (x + way * 0.30, 0);
            let shut = |p: f32| b.gap(p, eye, a) || up(p, a).is_none() || way < 0.0 && !f.van && matches!((up(p, a), up(p - way * 0.14, a)), (Some(u), Some(v)) if u < v - 0.04);
            while k < 36 && shut(p) { p -= way * 0.02; k += 1; }
            if k == 36 { x - way * 0.05 } else { p - way * 0.004 }
        };
        let mut ends: Vec<(f32, f32)> = ts.iter().map(|&t| (end(t, rf, 1.0), end(t, rr, -1.0))).collect();
        // (a lane alone that runs on or falls short, at a mirror's foot or a lamp, is not followed: the middle one of three)
        { let was = ends.clone(); let med = |a: f32, b: f32, c: f32| a.max(b).min(a.min(b).max(c)); for i in 1..was.len() - 1 { ends[i] = (med(was[i - 1].0, was[i].0, was[i + 1].0), med(was[i - 1].1, was[i].1, was[i + 1].1)); } }
        // (over a windscreen the edge is furthest ahead in the middle: a lane that finds the post and runs down it hung two boards in the police van's corners)
        { let most = ends.iter().zip(&ts).filter(|e| e.1.abs() < 0.5).map(|e| e.0.0).fold(f32::MIN, f32::max) + 0.05; for e in &mut ends { e.0 = e.0.min(most); } }
        // (an even edge, and short of the skin's own: evened by drawing back alone, for what runs on past it stands out over the windscreen)
        for _ in 0..3 { for i in 1..ends.len() - 1 { let (p, q) = (ends[i - 1], ends[i + 1]); ends[i] = (ends[i].0.min(0.5 * (p.0 + q.0) + 0.012), ends[i].1.max(0.5 * (p.1 + q.1) - 0.012)); } }
        for e in &mut ends { e.0 -= 0.022; e.1 += 0.012; if f.cab { e.1 = e.1.max(f.boot + 0.03); } }
        let reg = self.r("roof");
        let (nu, nv) = (ts.len(), xs.len());
        let van = f.van;
        // how far up the skin is over each place, the lowest of what is round it; under a window in the roof, on from what is ahead of it and behind (a blind drawn)
        let place = |i: usize, j: usize| { let x = mix(ends[i].0, ends[i].1, xs[j]); (x, ts[i] * lean(x) * 0.985) };
        let mut h = vec![f32::NAN; nu * nv];
        for j in 0..nv { for i in 0..nu {
            let (x, a) = place(i, j); if b.gap(x, eye, a) { continue; }
            let rim = i == 0 || i == nu - 1 || j == 0 || j == nv - 1; let mid = up(x, a).unwrap_or(f32::NAN);
            let near = if rim { mid } else { [(0.07, 0.0), (-0.07, 0.0), (0.0, 0.06), (0.0, -0.06), (0.04, 0.03), (-0.04, -0.03)].iter().filter(|q| !b.gap(x + q.0, eye, a + q.1)).filter_map(|q| up(x + q.0, a + q.1)).fold(mid, f32::min).max(mid - 0.045) };
            h[j * nu + i] = near;
        } }
        // (at its two ends one ray a place: where that met a mirror's foot or a visor, well under both its neighbours, it is brought up to them)
        for j in [0, nv - 1] { for i in 1..nu - 1 { let y = |k: usize| h[j * nu + k] * place(k, j).1.cos(); let (a, c, b) = (y(i - 1), y(i), y(i + 1)); if c < a.min(b) - 0.03 { h[j * nu + i] = 0.5 * (a + b) / place(i, j).1.cos(); } } }
        // (a cab's lining runs level to its back wall: a lane that found the wall's own top there hung down in the corner like a flap)
        if f.cab { for i in 0..nu { for j in nv - 2..nv { let was = h[(j - 1) * nu + i]; if h[j * nu + i] < was - 0.05 { h[j * nu + i] = was - 0.05; } } } }
        for i in 0..nu {
            let ok: Vec<usize> = (0..nv).filter(|&j| h[j * nu + i].is_finite()).collect();
            for j in 0..nv { if ok.contains(&j) { continue; }
                let (p, q) = (ok.iter().rev().find(|&&k| k < j), ok.iter().find(|&&k| k > j));
                h[j * nu + i] = match (p, q) { (Some(&p), Some(&q)) => mix(h[p * nu + i], h[q * nu + i], (xs[j] - xs[p]) / (xs[q] - xs[p])), (Some(&k), None) | (None, Some(&k)) => h[k * nu + i], _ => f.roof - eye };
                // (and under that window's own glass, which lies lower than the skin round it on some)
                let (x, a) = place(i, j); if let Some(g) = b.glass.hit([x, eye, crate::fit::OFF], [1e-4, a.cos(), a.sin()], 3.0, 0, false) { if j > 0 && (j < nv - 1 || h[j * nu + i] > g.t) { h[j * nu + i] = h[j * nu + i].min(g.t - 0.02); } }
            }
        }
        let overhead = |r: &crate::fit::Rim| r.shut && r.panel == 0 && r.out[1].abs() > 0.97 && r.at.iter().map(|p| p[1]).fold(f32::MAX, f32::min) > f.belt + 0.7 * (f.roof - f.belt) && !van; let glazed = b.rims().iter().any(|r| overhead(r));
        // (its ribs and dents are the picture's: the sheet itself is even. Round a window in the roof more so: beside one the skin over the lining is a hand higher, and the opening's edge had a peak there)
        for _ in 0..if glazed { 14 } else { 3 } { let was = h.clone(); for j in 1..nv - 1 { for i in 1..nu - 1 { let m = 0.25 * (was[(j - 1) * nu + i] + was[(j + 1) * nu + i] + was[j * nu + i - 1] + was[j * nu + i + 1]); h[j * nu + i] = was[j * nu + i].clamp(m - 0.05, m + if glazed { 0.005 } else { 0.012 }); } } }
        // (and across: the lane under that window stood a hand over the two beside it, all its length)
        if glazed { for _ in 0..6 { for j in 0..nv { for i in 1..nu - 1 { let y = |k: usize| h[j * nu + k] * place(k, j).1.cos(); let most = 0.5 * (y(i - 1) + y(i + 1)) + 0.010; if y(i) > most { h[j * nu + i] = most / place(i, j).1.cos(); } } } } }
        // (something small may hang from the skin between its corners, an aerial's foot: the lining goes down under it. Looked for all over each cell)
        let off = |i: usize, j: usize| if ts[i].abs() > 0.97 || j == 0 || j + 1 == nv { 0.004 } else { 0.024 };
        const FINE: usize = 11; let bi = |f: [f32; 4], q: usize| { let (u, v) = ((q % FINE) as f32 / (FINE - 1) as f32, (q / FINE) as f32 / (FINE - 1) as f32); mix(mix(f[0], f[1], u), mix(f[2], f[3], u), v) };
        let corners = |i: usize, j: usize| [(i, j), (i + 1, j), (i, j + 1), (i + 1, j + 1)];
        let skin: Vec<f32> = (0..(nv - 1) * (nu - 1)).flat_map(|k| { let c = corners(k % (nu - 1), k / (nu - 1)).map(|(i, j)| place(i, j)); (0..FINE * FINE).map(|q| { let (x, a) = (bi(c.map(|p| p.0), q), bi(c.map(|p| p.1), q)); if b.gap(x, eye, a) { b.glass.hit([x, eye, crate::fit::OFF], [1e-4, a.cos(), a.sin()], 3.0, 0, false).map_or(9.0, |g| g.t) } else { up(x, a).unwrap_or(9.0) } }).collect::<Vec<_>>() }).collect();
        // (and what hangs there on edge, a hatch's rim, a roof lamp's housing: a ray going up passes beside it, so its corners are asked)
        let mut skin = skin; let spot: Vec<(f32, f32)> = (0..(nv - 1) * (nu - 1)).flat_map(|k| { let c = corners(k % (nu - 1), k / (nu - 1)).map(|(i, j)| place(i, j)); (0..FINE * FINE).map(|q| (bi(c.map(|p| p.0), q), bi(c.map(|p| p.1), q))).collect::<Vec<_>>() }).collect();
        for p in &b.at { let (r, a) = ((p[1] - eye).hypot(p[2]), p[2].atan2(p[1] - eye)); if p[1] < eye + 0.1 || p[0] > rf || p[0] < rr { continue; }
            for (q, s) in spot.iter().enumerate() { if (s.0 - p[0]).abs() < 0.03 && (s.1 - a).abs() < 0.03 && r < skin[q] && r > skin[q] - 0.16 { skin[q] = r; } } }
        // (in the middle as far as it takes, along a car's side rails a little, at the two ends not at all: there the skin's own beam comes down, and lamp, blinds and handles hang)
        let was = h.clone();
        for _ in 0..4 { for k in 0..(nv - 1) * (nu - 1) {
            let (i, j) = (k % (nu - 1), k / (nu - 1)); if j == 0 || j == nv - 2 { continue; }
            let most = if (i == 0 || i == nu - 2) && !van { 0.010 } else if van { 0.035 } else { 0.060 };
            let c = corners(i, j); let now = c.map(|(i, j)| h[j * nu + i] - off(i, j));
            let low = (0..FINE * FINE).map(|q| bi(now, q) + 0.003 - skin[k * FINE * FINE + q]).fold(0.0, f32::max);
            if low > 0.0 && low < if van { 0.05 } else { 0.075 } { for (i, j) in c { let most = if i > 0 && i < nu - 1 { most } else if van { 0.016 } else { 0.0 }; let q = j * nu + i; h[q] = (h[q] - low).max(was[q] - most); } }
        } }
        let pts: Vec<V> = (0..nu * nv).map(|k| { let (i, j) = (k % nu, k / nu); let (x, a) = place(i, j); mad([x, eye, 0.0], [0.0, a.cos(), a.sin()], h[k] - off(i, j)) }).collect();
        self.front = pts[..nu].to_vec(); self.front.sort_by(|p, q| p[2].total_cmp(&q[2]));
        let long = (ends[nu / 2].0 - ends[nu / 2].1).abs();
        let at = |i: usize, j: usize| pts[j * nu + i];
        // (the picture is laid by the lining's own length across: it turns down at its sides. A van's ceiling is longer than its picture, which goes back over itself
        // from where it ends: a second hatch over the back seats, as the long ones have)
        let across: Vec<f32> = (0..nv).flat_map(|j| { let mut l = vec![0.0f32]; for i in 1..nu { let d = sub(at(i, j), at(i - 1, j)); l.push(l[i - 1] + dot(d, d).sqrt()); } let t = l[nu - 1].max(1e-3); l.into_iter().map(move |q| 1.0 - q / t) }).collect();
        let reach = if van { let step = long / (nv - 1) as f32; (1.95 / step).round() * step } else { long }; let down = |j: usize| { let q = xs[j] * long / reach; 1.0 - (1.0 - q.rem_euclid(2.0)).abs() };
        // (what hangs from it hangs from the lining itself, not from the skin over it)
        let lin = { let mut t: Vec<f32> = vec![]; for j in 0..nv - 1 { for i in 0..nu - 1 { let q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; for k in [0, 1, 2, 0, 2, 3] { t.extend(q[k]); } } } let n = t.len() / 9; Scene::new(&t, &vec![0.0; n * 3], &vec![0; n]) };
        let under = |q: [f32; 2]| lin.hit([q[0] + 1e-5, eye, q[1] + 1e-5], [1e-4, 1.0, 1e-4], 3.0, 0, false).map(|h| eye + h.t); let over = |q: [f32; 2]| b.glass.hit([q[0] + 1e-5, eye, q[1] + 1e-5], [1e-4, 1.0, 1e-4], 3.0, 0, false).map(|h| eye + h.t);
        // (a pane in the roof is a window: the lining is cut open under it, a black edge round the opening and up to the glass. A roof that is painted metal has the
        // design's own drawn as it is with its blind shut, which is the picture's; beside a real one that would be in the wrong place, and the lining there is its cloth alone)
        let panes: Vec<Vec<[f32; 2]>> = b.rims().iter().filter(|r| overhead(r)).filter_map(|r| {
            let mut p = thin(&r.at.iter().map(|p| [p[0], p[2]]).collect::<Vec<_>>(), 0.012); if p.len() < 3 { return None; } p = inset(&p, 0.008);
            // (no wider than the lining itself, and short of its edges)
            let side = pts.chunks(nu).map(|r| r[nu - 2][2].abs().min(r[1][2].abs())).fold(f32::MAX, f32::min) - 0.01; let (x0, x1) = (ends[nu / 2].1 + 0.06, ends[nu / 2].0 - 0.23); for q in &mut p { q[0] = q[0].clamp(x0, x1); q[1] = q[1].clamp(-side, side); }
            // (and not where the lining already falls away to the back or the sides: the walls of the opening hung there like boards. Drawn in along the car alone, all of that end together)
            for way in [-1.0f32, 1.0] { for _ in 0..30 { let end = p.iter().map(|q| q[0] * way).fold(f32::MIN, f32::max) * way; let zs = p.iter().fold((f32::MAX, f32::MIN), |s, q| (s.0.min(q[1]), s.1.max(q[1])));
                let deep = (0..=8).filter_map(|k| { let q = [end - way * 0.004, mix(zs.0, zs.1, 0.03 + 0.94 * k as f32 / 8.0)]; Some(over(q)? - under(q)?) }).fold(0.0, f32::max); if deep < 0.14 { break; }
                let to = end - way * 0.02; for q in &mut p { q[0] = if way > 0.0 { q[0].min(to) } else { q[0].max(to) }; } } }
            p = thin(&p, 0.004); if p.len() < 3 { return None; }
            let (lo, hi) = p.iter().fold((f32::MAX, f32::MIN), |s, q| (s.0.min(q[0]), s.1.max(q[0]))); (hi - lo > 0.12).then_some(p) }).collect();
        let (cloth, line) = (Self::uv(reg, 0.07, 0.04), self.m.i[0].len());
        self.m.sheet(nu, nv, &at, &|i, j| if panes.is_empty() { Self::uv(reg, across[j * nu + i], down(j)) } else { cloth }, &[], &[], false, false, TRIM);
        self.m.pierce(line, &|p| [p[0], p[2]], &panes);
        let y = |x: f32, z: f32| -> f32 { if let Some(h) = lin.hit([x, eye, z + crate::fit::OFF], [1e-4, 1.0, 1e-4], 3.0, 0, false) { return eye + h.t - 0.002; } let mut a = 0.0; for _ in 0..4 { let u = b.up(x, eye, a).unwrap_or(f.roof - eye); a = (z / u).clamp(-0.9, 0.9).asin(); } eye + b.up(x, eye, a).unwrap_or(f.roof - eye) * a.cos() - 0.026 };
        for p in &panes {
            // (each stretch of it in short pieces, to follow the lining's curve)
            let step = if self.light { 0.5 } else { 0.10 }; let n = p.len(); let ring: Vec<[f32; 2]> = (0..n).flat_map(|k| { let (a, c) = (p[k], p[(k + 1) % n]); let m = ((c[0] - a[0]).hypot(c[1] - a[1]) / step).ceil().max(1.0) as usize; (0..m).map(move |q| { let t = q as f32 / m as f32; [mix(a[0], c[0], t), mix(a[1], c[1], t)] }).collect::<Vec<_>>() }).collect();
            let wide = inset(&ring, -0.020); let k = self.c(4); let raw: Vec<f32> = ring.iter().map(|&q| under(q).unwrap_or(f.roof - 0.03)).collect();
            // (an even frame: the lining under it is of flat pieces, whose bends stood out along the edge. Never over the lining itself)
            let along = |a: usize, b: usize| (ring[a][0] - ring[b][0]).hypot(ring[a][1] - ring[b][1]); let near = |v: &[f32], i: usize, least: bool| { let m = v.len(); let (mut s, mut w, mut lo) = (0.0, 0.0, f32::MAX); for j in 0..m { let d = along(i, j); if d < 0.17 { lo = lo.min(v[j]); let q = 1.0 - d / 0.2; s += q * v[j]; w += q; } } if least { lo } else { s / w } };
            let low: Vec<f32> = (0..raw.len()).map(|i| near(&raw, i, true)).collect(); let y0: Vec<f32> = (0..raw.len()).map(|i| near(&low, i, false).min(raw[i])).collect(); let c = ring.iter().fold([0.0f32; 2], |s, q| [s[0] + q[0] / ring.len() as f32, s[1] + q[1] / ring.len() as f32]);
            let y1: Vec<f32> = ring.iter().zip(&y0).map(|(q, y)| over([mix(q[0], c[0], 0.03), mix(q[1], c[1], 0.03)]).unwrap_or(y + 0.03).max(y + 0.004) - 0.002).collect();
            let foot: Vec<V> = ring.iter().zip(&y0).map(|(q, y)| [q[0], y - 0.005, q[1]]).collect(); let top: Vec<V> = ring.iter().zip(&y1).map(|(q, y)| [q[0], *y, q[1]]).collect(); let brim: Vec<V> = wide.iter().zip(&y0).map(|(q, y)| [q[0], under(*q).unwrap_or(*y) + 0.002, q[1]]).collect();
            self.m.sides(&foot, &top, &|_, _| k, TRIM);
            let m = ring.len(); let down = (0..m).map(|i| cross(sub(foot[(i + 1) % m], foot[i]), sub(brim[i], foot[i]))[1]).sum::<f32>(); self.m.sheet(m + 1, 2, &|i, j| if j == 0 { foot[i % m] } else { brim[i % m] }, &|_, _| k, &[], &[], true, down > 0.0, TRIM);
        }
        let n = if self.light { 3 } else { 6 };
        // sun visors, folded up under the front edge
        let hz = f.hip[2].abs();
        for s in [-1.0f32, 1.0] {
            let z = s * hz * 0.92; let x = table(&pts[..nu].iter().map(|p| (p[2], p[0])).collect::<Vec<_>>(), z) - 0.115;
            let (p, q) = ([x + 0.08, y(x + 0.08, z) - 0.014, z], [x - 0.08, y(x - 0.08, z) - 0.014, z]);
            let ax = unit(sub(p, q)); let slope = unit([0.0, y(x, z + 0.1) - y(x, z - 0.1), 0.2]); let up = unit(cross(slope, ax));
            let rg = if self.has("visor") && self.reg["visor"] != self.reg["plain"] { self.r("visor") } else { let c = self.c(2); [c[0], c[1], c[0], c[1]] };
            self.m.rbox(lerp(p, q, 0.5), [ax, up, slope], [0.085, 0.008, 0.19], 0.006, &|_, a, b| { let (u, v) = (0.5 + 0.5 * a, 0.5 - 0.5 * b); Self::uv(rg, if s < 0.0 { v } else { 1.0 - v }, 1.0 - u) }, TRIM);
        }
        if !van {
            // the lamps' console and the mirror on its stalk
            let x = ends[nu / 2].0 - 0.1; let c = [x, y(x, 0.0) - 0.008, 0.0]; let rg = self.r("lamp"); let pl = self.c(2);
            // (its face a plate of its own: drawn on the box, the bevels ran from the lamp's picture across the sheet to the plain cell, a stripe along each edge)
            self.m.rbox(c, [X, Y, Z], [0.055, 0.016, 0.1], 0.012, &|_, _, _| pl, TRIM);
            let ids: Vec<u32> = [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].iter().map(|&(p, q)| self.m.v([c[0] + p * 0.0445, c[1] - 0.0165, c[2] + q * 0.0895], [0.0, -1.0, 0.0], Self::uv(rg, 0.5 + 0.5 * p, 0.5 - 0.5 * q), TRIM)).collect(); self.m.tri(ids[0], ids[1], ids[2]); self.m.tri(ids[0], ids[2], ids[3]);
            // handles over the doors
            for (xh, s) in [(f.hip[0] - 0.02, 1.0f32), (f.hip[0] - 0.85, 1.0), (f.hip[0] - 0.85, -1.0)] {
                let a = lean(xh) * 0.93 * s; let up = b.up(xh, eye, a).unwrap_or(0.5) - 0.03; let d = [0.0, a.cos(), a.sin()]; let q = self.c(2);
                let p = |dx: f32, out: f32| mad([xh + dx, eye, 0.0], d, up - out);
                self.m.bar(&[p(0.095, -0.004), p(0.085, 0.03), p(0.05, 0.04), p(-0.05, 0.04), p(-0.085, 0.03), p(-0.095, -0.004)], 0.0095, n, false, &|_, _| q, TRIM);
            }
        } else if !self.light {
            // two steel rails to hold, on brackets
            let c = self.c(5);
            for s in [-1.0f32, 1.0] { let z = s * 0.3; let (a, e) = (rf - 0.55, rr + 0.35);
                let line: Vec<V> = (0..=8).map(|k| { let x = mix(a, e, k as f32 / 8.0); [x, y(x, z) - if k == 0 || k == 8 { 0.0 } else { 0.055 }, z] }).collect();
                self.m.bar(&line, 0.011, n, false, &|_, _| c, TRIM);
                for k in [2, 4, 6] { let p = line[k]; self.m.bar(&[p, [p[0], p[1] + 0.055, p[2]]], 0.007, 3, false, &|_, _| c, TRIM); }
            }
        }
        // the mirror (behind the lining's edge: ahead of it is the box round the old one's foot, which hid it in the C63 and the GT86)
        let x = ends[nu / 2].0 - 0.045; let c = [x, y(ends[nu / 2].0 - 0.02, 0.0) - 0.085, 0.0]; let ax = unit([-0.96, -0.12, -0.25]); let side = unit(cross(Y, ax)); let up = cross(ax, side); let k = self.c(4);
        self.m.rbox(c, [ax, up, side], [0.012, 0.033, 0.12], 0.01, &|_, _, _| k, DASH);
        let face = mad(c, ax, 0.0125); let g = St { part: 9, ..TRIM };
        let ids: Vec<u32> = [(-1.0f32, -1.0f32), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].iter().map(|&(p, q)| self.m.v(mad(mad(face, side, p * 0.108), up, q * 0.026), ax, [0.0, 0.0], g)).collect();
        self.m.tri(ids[0], ids[1], ids[2]); self.m.tri(ids[0], ids[2], ids[3]);
        // (its stalk goes up into the lining, not through the skin over it)
        let foot = ends[nu / 2].0 - 0.055; let top = y(foot, 0.0) + 0.002;
        self.m.bar(&[[c[0], c[1] + 0.022, 0.0], [mix(c[0], foot, 0.35), mix(c[1] + 0.022, top, 0.5), 0.0], [foot, top, 0.0]], 0.007, 4, false, &|_, _| k, DASH);
        // the strip of cloth across the top of the windscreen
        if self.d.fringe {
            let rg = self.r("cloth"); let nn = if self.light { 10usize } else { 24 };
            // (hung from the lining's own front edge)
            let (ex, ey): (Vec<(f32, f32)>, Vec<(f32, f32)>) = pts[..nu].iter().map(|p| ((p[2], p[0]), (p[2], p[1]))).unzip(); let zw = (pts[nu - 1][2] - 0.10).min(0.74);
            let p = |i: usize, j: usize| -> V { let z = mix(-zw, zw, i as f32 / nn as f32); [table(&ex, z) - 0.03 - 0.03 * j as f32 + if i % 2 == 0 { 0.008 } else { -0.008 }, table(&ey, z) - 0.02 - 0.10 * j as f32, z] };
            self.m.sheet(nn + 1, 2, &p, &|i, j| Self::uv(rg, i as f32 / nn as f32, j as f32 * 0.9), &[], &[], false, true, TRIM);
        }
        self.m.count("roof", from);
    }

    // ---------------------------------------------------------------- seats
    /// One piece of a seat as tools/npc/seats.mjs left it (0 back, 1 cushion, 2 head rest), `level` 0 any other vehicle's, 1 a minibus' passengers', 2 the front seats of the
    /// vehicle you are in: from `o` along `ax`, stretched by `by`. Its corners face where the full shape does there
    fn piece(&mut self, piece: usize, level: usize, o: V, ax: [V; 3], by: V) {
        let k = piece * 3 + level;
        let two = |b: &[u8], at: usize| u16::from_le_bytes([b[at], b[at + 1]]); let mut b = self.seats;
        for _ in 0..k { b = &b[4 + two(b, 0) as usize * 14 + two(b, 2) as usize * 6..]; }
        let (nv, nt) = (two(b, 0) as usize, two(b, 2) as usize); let (vs, ts) = (&b[4..4 + nv * 14], &b[4 + nv * 14..4 + nv * 14 + nt * 6]);
        let on = ["seat", "back", "side", "pad", "padside", "head", "head"].map(|n| self.r(n)); let crown = self.d.seat.crown; let first = self.m.p.len() as u32;
        for v in vs.chunks_exact(14) {
            let p = |a: usize| two(v, a * 2) as i16 as f32 / 20000.0 * by[a]; let n = |a: usize| v[6 + a] as i8 as f32 / by[a]; let uv = |a: usize| two(v, 10 + a * 2) as f32 / 65535.0;
            self.m.v(mad(mad(mad(o, ax[0], p(0)), ax[1], p(1)), ax[2], p(2)), unit(add(add(mul(ax[0], n(0)), mul(ax[1], n(1))), mul(ax[2], n(2)))), match crown { Some(c) if v[9] == 5 => Self::uv(on[0], mix(c[0], c[2], 2.0 * uv(0)), mix(c[1], c[3], uv(1))), _ => Self::uv(on[v[9] as usize], uv(0), uv(1)) }, SEAT);
        }
        let from = self.m.i[0].len();
        for t in ts.chunks_exact(6) { self.m.tri(first + two(t, 0) as u32, first + two(t, 2) as u32, first + two(t, 4) as u32); }
        // (where a sports seat's belts go through: right through its back, as its front's picture has them)
        if piece > 0 || level == 0 || self.d.seat.holes.is_empty() { return; }
        let own = |k: usize| { let v = &vs[k * 14..]; let p = |a: usize| two(v, a * 2) as i16 as f32 / 20000.0; ([p(0), p(1), p(2)], v[9], [two(v, 10) as f32 / 65535.0, two(v, 12) as f32 / 65535.0]) };
        let face: Vec<[(V, u8, Uv); 3]> = ts.chunks_exact(6).map(|t| [own(two(t, 0) as usize), own(two(t, 2) as usize), own(two(t, 4) as usize)]).collect();
        // (from a place on the picture to the place on the seat)
        let find = |q: [f32; 2]| face.iter().filter(|f| f.iter().all(|c| c.1 == 0)).find_map(|f| { let (a, b, c) = (f[0].2, f[1].2, f[2].2); let d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if d.abs() < 1e-9 { return None; }
            let s = ((q[0] - a[0]) * (c[1] - a[1]) - (q[1] - a[1]) * (c[0] - a[0])) / d; let r = ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / d; (s >= -1e-4 && r >= -1e-4 && s + r <= 1.0002).then(|| mad(mad(f[0].0, sub(f[1].0, f[0].0), s), sub(f[2].0, f[0].0), r)) });
        let holes: Vec<Vec<[f32; 2]>> = self.d.seat.holes.iter().filter_map(|h| h.iter().map(|&q| find(q).map(|p| [p[2], p[1]])).collect::<Option<Vec<_>>>()).collect();
        let tri: Vec<f32> = face.iter().flat_map(|f| f.iter().flat_map(|c| c.0)).collect(); let n = tri.len() / 9; let full = Scene::new(&tri, &vec![0.0; n * 3], &vec![0; n]);
        let to = |p: V| mad(mad(mad(o, ax[0], p[0] * by[0]), ax[1], p[1] * by[1]), ax[2], p[2] * by[2]); let k = self.c(4);
        let len = [dot(ax[0], ax[0]), dot(ax[1], ax[1]), dot(ax[2], ax[2])]; self.m.pierce(from, &|p| { let e = sub(p, o); [dot(e, ax[2]) / len[2] / by[2], dot(e, ax[1]) / len[1] / by[1]] }, &holes);
        for h in &holes { let hit = |q: [f32; 2], s: f32| full.hit([s, q[1] + 1e-5, q[0] + 1e-5], [-s, 1e-5, 1e-5], 2.0, 0, false).map_or(0.0, |h| s - s * h.t);
            // (its rim rolled in a little from the leather's face on both sides, then through)
            let (a, b): (Vec<V>, Vec<V>) = h.iter().map(|&q| (to([hit(q, 1.0) + 0.001, q[1], q[0]]), to([hit(q, -1.0) - 0.001, q[1], q[0]]))).unzip(); self.m.sides(&a, &b, &|_, _| k, SEAT); }
    }
    /// One place to sit: its hip at `h`, `w` wide, its back `tall` and leaning `lean` radians. `fine`: the level (`piece`)
    pub fn seat(&mut self, h: V, w: f32, tall: f32, lean: f32, fine: u8, legs: u8) {
        let from = self.m.tris();
        let d = &self.d.seat; let fine = if self.light { 0 } else { fine as usize }; let long = d.long;
        let (up, fw) = ([-lean.sin(), lean.cos(), 0.0], [lean.cos(), lean.sin(), 0.0]);
        let foot = [h[0] - 0.105, h[1] - 0.10, h[2]]; let half = w * 0.5 - 0.004; let top = h[1] - 0.095; const DEEP: f32 = 0.125; const Z: V = [0.0, 0.0, 1.0];
        self.piece(0, fine, foot, [fw, up, Z], [1.0, tall / 0.60, 2.0 * half / 0.50]);
        self.piece(1, fine, [h[0], top, h[2]], [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], Z], [1.0, 1.0, 2.0 * half / 0.50]);
        self.head(mad(foot, up, tall), up, fw, d.head, fine);
        match legs {
            // on rails, a plastic cover down each side, its back end up round the hinge the back turns on
            0 => {
                let rv = self.r("valance"); let k = self.c(4); let y = self.f.floor;
                let us: &[f32] = if fine > 1 { &[0.0, 0.05, 0.13, 0.25, 0.42, 0.68, 0.9, 1.0] } else { &[0.0, 0.13, 0.4, 1.0] };
                let (over, under) = (|u: f32| table(&[(0.0, -0.075), (0.05, -0.028), (0.13, -0.018), (0.25, -0.03), (0.42, -0.085), (0.68, -0.085), (0.9, -0.10), (1.0, -0.115)], u), |u: f32| table(&[(0.0, -0.09), (0.05, -0.14), (0.13, -0.175), (0.25, -0.19), (0.9, -0.185), (1.0, -0.15)], u));
                for s in [-1.0f32, 1.0] {
                    let first = self.m.p.len();
                    self.m.sheet(us.len(), 4, &|i, j| { let u = us[i]; let (a, b) = (over(u), under(u)); let edge = j == 0 || j == 3; [h[0] + mix(-0.185, long - 0.06, u), top + [a, a - 0.008, b + 0.008, b][j], h[2] + s * (half + if edge || i == 0 || i == us.len() - 1 { -0.012 } else { 0.022 })] }, &|i, j| Self::uv(rv, 0.02 + 0.96 * if i == 0 { us[1] + 0.06 } else if i == us.len() - 1 { us[i - 1] - 0.06 } else { us[i] }, [0.24, 0.0, 1.0, 0.76][j]), &[], &[], false, s > 0.0, SEAT);
                    self.m.soften(first);
                    // (its rail, in the dark under it: four plain sides)
                    if fine > 0 { let hi = (top - 0.17).max(y + 0.024); let z = h[2] + s * (half - 0.06); let q = [[-0.14f32, -0.022f32], [0.34, -0.022], [0.34, 0.022], [-0.14, 0.022]]; self.m.sheet(5, 2, &|i, j| [h[0] + q[i % 4][0], if j == 0 { hi } else { y }, z + q[i % 4][1]], &|_, _| k, &[1, 2, 3], &[], false, false, SEAT); }
                }
            }
            // on a steel frame
            1 => {
                let c = self.c(15); let y0 = self.f.floor; let hi = top - DEEP - 0.004;
                if fine == 0 { for s in if self.f.rows.len() > 6 { &[0.0f32][..] } else { &[-1.0, 1.0] } { let z = h[2] + s * (half - 0.05); self.m.bar(&[[h[0] + 0.2, y0, z], [h[0] + 0.1, hi, z]], 0.016, 3, false, &|_, _| c, SEAT); } }
                else { for s in [-1.0f32, 1.0] { let z = h[2] + s * (half - 0.05); self.m.bar(&[[h[0] + 0.26, y0, z], [h[0] + 0.24, hi, z], [h[0] - 0.12, hi, z], [h[0] - 0.2, y0, z]], 0.014, if fine > 1 { 6 } else { 3 }, false, &|_, _| c, SEAT); } }
            }
            _ => {}
        }
        self.m.count("seats", from);
    }
    /// a head rest on its two posts, `size` across, up and deep
    fn head(&mut self, foot: V, up: V, fw: V, size: [f32; 3], fine: usize) {
        let own = self.d.seat.head; self.piece(2, fine, mad(foot, up, if fine == 0 { 0.012 } else { 0.035 }), [fw, up, [0.0, 0.0, 1.0]], [size[2] / own[2], size[1] / own[1], size[0] / own[0]]);
        if fine == 0 { return; }
        let c = self.c(5);
        for s in [-1.0f32, 1.0] { let a = [foot[0], foot[1], foot[2] + s * size[0] * 0.26]; self.m.bar(&[mad(a, up, -0.03), mad(a, up, 0.05)], 0.006, if fine > 1 { 6 } else { 3 }, false, &|_, _| c, SEAT); }
    }
    /// the back seat: one piece from side to side, its two places puffed up round their middles and the arm rest between them, its top and its ends rounded over
    pub fn bench(&mut self, h: V, w: f32) {
        let from = self.m.tris(); let first = self.m.p.len(); let fine = if self.light { 0 } else { 2 };
        let lean = 0.42f32; let (up, fw) = ([-lean.sin(), lean.cos(), 0.0], [lean.cos(), lean.sin(), 0.0]);
        let foot = [h[0] - 0.11, h[1] - 0.10, 0.0]; let half = w * 0.5; let tall = 0.55;
        let both = |a: &[f32]| -> Vec<f32> { a.iter().rev().filter(|x| **x > 0.0).map(|x| -x).chain(a.iter().copied()).collect() };
        let zs = both(if fine > 0 { &[0.0, 0.178, 0.205, 0.235, 0.29, 0.36, 0.42, 0.59, 0.76, 0.82, 0.89, 0.955, 1.0] } else { &[0.19, 0.29, 0.89, 1.0] });
        let hs: &[f32] = if fine > 0 { &[0.0, 0.14, 0.34, 0.56, 0.72, 0.84, 0.92, 0.97, 1.0] } else { &[0.0, 0.6, 0.9, 1.0] };
        // (how far a place is from the middle of the seat it is in; the arm rest between them is a flat piece of its own)
        let place = |z: f32| (z.abs() - 0.59).abs();
        let mid = |z: f32| 1.0 - smooth(0.18, 0.205, z.abs());
        let swell = |z: f32| smooth(0.17, 0.3, place(z)) * (1.0 - smooth(0.33, 0.41, place(z))) ;
        let front = |z: f32, v: f32| 0.07 + (0.044 * swell(z) * smooth(-0.1, 0.15, v) * (1.0 - smooth(0.55, 0.9, v)) - 0.006 * (1.0 - (place(z) / 0.17).min(1.0).powi(2))) * (1.0 - mid(z)) + 0.014 * mid(z) - 0.06 * smooth(0.93, 1.0, z.abs()).powi(2) - 0.045 * smooth(0.86, 1.0, v).powi(2);
        let (rf, rp) = (self.r("bench"), self.r("benchpad"));
        let at = |z: f32, v: f32, dep: f32| mad(mad([foot[0], foot[1], z * half * (1.0 - 0.02 * smooth(0.85, 1.0, v))], up, v * tall), fw, dep);
        self.m.sheet(zs.len(), hs.len(), &|i, j| at(zs[i], hs[j], front(zs[i], hs[j])), &|i, j| Self::uv(rf, 0.5 - 0.485 * zs[i], 1.0 - hs[j]), &[], &[], false, true, SEAT);
        // (over its top to where the shelf or the boot's side of it begins)
        let over: &[f32] = if fine > 0 { &[0.0, 0.5, 1.0] } else { &[0.0, 1.0] };
        self.m.sheet(zs.len(), over.len(), &|i, j| mad(at(zs[i], 1.0, mix(front(zs[i], 1.0), -0.07, over[j])), up, 0.012 * (std::f32::consts::PI * over[j]).sin()), &|i, j| Self::uv(rf, 0.5 - 0.485 * zs[i], 0.004 + 0.16 * over[j]), &[], &[], false, true, SEAT);
        let xs: &[f32] = if fine > 0 { &[0.0, 0.2, 0.42, 0.58, 0.66, 0.75, 0.86, 1.0] } else { &[0.0, 0.58, 0.8, 1.0] }; let top = h[1] - 0.095;
        let roll = |v: f32| ((v - 0.58) / 0.42).max(0.0) * 1.62;
        self.m.sheet(zs.len(), xs.len(), &|i, j| { let (z, v) = (zs[i], xs[j]); let flat = v.min(0.58) / 0.58; let x = mix(-0.16, 0.29, flat) + 0.06 * roll(v).sin();
            let y = 0.02 * flat - 0.06 * (1.0 - roll(v).cos()) - 0.075 * smooth(0.8, 1.0, v).powi(2) + (0.030 * swell(z) - 0.005 * (1.0 - (place(z) / 0.17).min(1.0).powi(2))) * (1.0 - mid(z)) * (1.0 - smooth(0.45, 0.75, v)) - 0.02 * smooth(0.93, 1.0, z.abs()).powi(2); [h[0] + x, top + y, z * half] },
            &|i, j| Self::uv(rp, 0.5 + 0.485 * zs[i], xs[j]), &[], &[], false, false, SEAT);
        self.m.soften(first);
        // from its ends to the car's sides, a little behind its face and under its edge: the bodies are open there, and their own ribs were seen
        let c = self.c(6);
        for s in [-1.0f32, 1.0] {
            let wall = |p: V| [p[0], p[1], s * self.b.out(p[0], p[1], s).map_or(half + 0.05, |t| (t - 0.006).max(half * 0.95)).min(self.clear(s, (p[0] - 0.08, p[0] + 0.08), (p[1] - 0.08, p[1] + 0.08))).max(half * 0.95)];
            let vs = if fine > 0 { &[0.0f32, 0.3, 0.6, 0.85, 1.0][..] } else { &[0.0, 1.0] };
            let near: Vec<V> = vs.iter().map(|&v| at(s * 0.95, v, -0.015)).chain([-0.16f32, 0.12, 0.30].iter().map(|x| [h[0] + x, top - 0.035, s * half * 0.95])).collect();
            let far: Vec<V> = near.iter().map(|&p| wall(p)).collect(); let n = vs.len();
            self.m.sheet(2, n, &|i, j| if i == 0 { near[j] } else { far[j] }, &|_, _| c, &[], &[], false, s > 0.0, SEAT);
            self.m.sheet(2, 3, &|i, j| if i == 0 { near[n + j] } else { far[n + j] }, &|_, _| c, &[], &[], false, s < 0.0, SEAT);
        }
        for (z, s) in [(-0.59f32, [0.25, 0.13, 0.10]), (0.0, [0.21, 0.1, 0.09]), (0.59, [0.25, 0.13, 0.10])] { let p = at(z, 1.0, -0.02); self.head(mad(p, up, -0.02), up, fw, s, if fine > 0 { 2 } else { 0 }); }
        self.m.count("bench", from);
    }

    // ---------------------------------------------------------------- the dash, the wheel, the console
    /// across the dash's picture to across the dash (-1 to 1): the picture's column brought to where this vehicle's is
    fn under(&self, t: f32) -> f32 { under(self.d.dash.column, (self.f.wheel[2] / self.dash.2).clamp(-0.9, 0.0), t) }
    /// what gives light of its own, a screen or dials: the corners made since `from` that are of it say how much (`k`) in the second byte of their colour, which is 255
    /// everywhere else; the shader does the rest (cabinShader.ts)
    fn lit(&mut self, from: usize, k: f32, of: &dyn Fn(Uv) -> bool) { for i in from..self.m.p.len() { if of(self.m.uv[i]) { self.m.c[i][1] = 255 - (k * 255.0) as u8; } } }
    pub fn dash(&mut self) {
        let from = self.m.tris(); let from_v = self.m.p.len();
        let (xf, yt, half) = self.dash; let d = &self.d.dash; let f = self.f;
        let row: Vec<(f32, f32, f32)> = if self.light { d.rows.iter().enumerate().filter(|(k, _)| *k == 0 || *k == d.rows.len() - 1 || k % 2 == 0).map(|x| *x.1).collect() } else { d.rows.to_vec() };
        let ts: Vec<f32> = self.lines(&d.cols).iter().map(|u| 2.0 * u - 1.0).collect(); let zs: Vec<f32> = ts.iter().map(|&t| self.under(t)).collect();
        let b = self.b;
        let over = |x: f32, z: f32| b.glass.hit([x, f.belt - 0.35, z], [1e-4, 1.0, 1e-4], 1.0, 0, false).map(|h| f.belt - 0.35 + h.t);
        // (past the bonnet's hinge it stays under the bay's flat top: it would stand up through it with the bonnet open)
        let lid = Self::opening(self.b, f.belt - 0.5); let sunk = |p: V| -> V {
            let Some((_, r)) = &lid else { return p }; if p[0] < r[0][0] - 0.012 { return p; }
            let k = r.iter().position(|q| q[0] > p[0]).unwrap_or(r.len() - 1).max(1); let (a, b) = (r[k - 1], r[k]);
            [p[0], p[1].min(mix(a[2], b[2], ((p[0] - a[0]) / (b[0] - a[0])).clamp(0.0, 1.0)) - Self::SINK - 0.01), p[2]]
        };
        // Up to the windscreen: a place on the glass's foot and, below it, on the end of the strip of bare body it stands on, both brought in from them: the strip hides
        // them from outside, the bonnet open or not
        let pane = |z: f32| -> (V, V) {
            let q = z * 0.98; let mut g = None; let mut x = xf + 0.05; while x < f.cowl + 0.45 { if let Some(h) = over(x, q) { g = Some((x, h)); } x += 0.01; }
            let Some((mut gx, mut gy)) = g else { return ([f.cowl - 0.03, yt, z], [f.cowl - 0.03, yt, z]) };
            // (to the very foot: under an upright windscreen a centimetre along is a hand's breadth up it, and the Ural's dash went up to it in spikes)
            let mut by = 0.005; while by > 2e-5 { if let Some(h) = over(gx + by, q) { gx += by; gy = h; } by *= 0.5; }
            let up = unit([-0.04, over(gx - 0.04, q).map_or(0.04, |h| h - gy), 0.0]); let inn = [-up[1], up[0], 0.0];
            // (the strip goes on where the glass ends, in its own slope: followed down for as long as there is some)
            let g = [gx, gy, q]; let mut e = g;
            for k in 1..=12 { let p = mad(g, up, -0.007 * k as f32); match b.solid.hit(mad(p, inn, 0.08), mul(inn, -1.0), 0.11, 0, false) { Some(h) if h.t > 0.06 => e = p, _ if k > 3 => break, _ => {} } }
            (mad([e[0], e[1], z], inn, 0.014), mad(mad([gx, gy, z], up, 0.017), inn, 0.010))
        };
        // (and no higher to the sides than the glass's foot runs up: at the corners it ends higher, and the Escalade's dash stood up there in a fin)
        let level = |p: &mut [V]| { let m = p.len() / 2; for (from, by) in [(m, 1i32), (m, -1)] { let mut i = from as i32 + by; while i >= 0 && (i as usize) < p.len() { let a = p[(i - by) as usize]; let c = &mut p[i as usize]; c[1] = c[1].min(a[1] + 0.12 * (c[2] - a[2]).abs() + 0.002); i += by; } } };
        let wide = b.out(f.cowl - 0.05, f.belt - 0.03, 1.0).filter(|t| *t > half * 0.7).unwrap_or(half + 0.02);
        let mut edge: Vec<V> = zs.iter().map(|&z| { let z = z * half * table(&d.ends, row[0].0); pane(z.signum() * z.abs().min(wide - 0.012)).0 }).collect(); level(&mut edge); let edge = edge;
        let at = |i: usize, j: usize| -> V {
            if j == 0 { return edge[i]; }
            let (v, x, y) = row[j]; let z = zs[i]; let lip = edge[i];
            // (its top goes up to the glass)
            let (x, y) = if x > 0.2 { (x * (lip[0] - xf), mix(y, lip[1] - yt, ((x - 0.25) / 0.75).max(0.0).powf(1.4))) } else { (x + d.bow * z * z * z * z, y) };
            let x = x + d.form.iter().map(|q| q.4 * span(q.0, q.2, q.5, ts[i] * 0.5 + 0.5) * span(q.1, q.3, 0.008, v)).sum::<f32>();
            let mut p = [xf + x, yt + y, z * half * table(&d.ends, v)];
            // (under the windscreen)
            if v < 0.3 { if let Some(h) = over(p[0], p[2] * 0.96) { p[1] = p[1].min(h - 0.025); } }
            // (and its top inside the skin, which draws in towards the front)
            if v < 0.3 && z.abs() > 0.8 { if let Some(t) = b.out(p[0], p[1].min(f.belt - 0.03), z.signum()) { if t > half * 0.7 { p[2] = z.signum() * p[2].abs().min(t - 0.012); } } }
            sunk(p)
        };
        let cut = row.iter().position(|r| r.0 >= d.face).unwrap_or(0);
        // Each line of its top lies behind the one before it, from the glass's foot on. At the corners the foot sweeps back, and the lines kept their own way from the driver: they came out ahead of
        // it, and the top lay folded on itself there in loose dark and light pieces (2 Jan 2027: the BMW 4, the C63, the Mini, the Cayenne). The face stays where it is: pressed back with them, its
        // vents were wrung round the corner
        let (n, m) = (zs.len(), row.len()); let mut grid: Vec<V> = (0..n * m).map(|k| at(k / m, k % m)).collect();
        for c in grid.chunks_exact_mut(m) { let least = |j: usize| (cut - j) as f32 * 0.004; let x = c[cut][0]; c[0][0] = c[0][0].max(x + least(0)); for j in 1..cut { c[j][0] = c[j][0].min(c[j - 1][0] - 0.004).max(x + least(j)); } }
        let at = |i: usize, j: usize| grid[i * m + j];
        let reg = self.r("dash");
        let uv = |i: usize, j: usize| Self::uv(reg, 0.5 + 0.5 * ts[i] * table(&d.sil, row[j].0), (row[j].0 - d.face) / (1.0 - d.face));
        // its face is the picture's, its top one of its own (the picture saw it edge on); the black band along the windscreen's foot lies over the body's bare strip
        let top = self.r("top"); let lie = |i: usize, j: usize| Self::uv(top, 0.5 + 0.5 * ts[i], (1.0 - row[j].1) / (1.0 - row[cut].1));
        let hard: Vec<usize> = row.iter().enumerate().filter(|(_, r)| d.hard.contains(&r.0)).map(|x| x.0).collect();
        if !self.light {
            // (as far to each side as the glass comes down to it)
            let q = self.c(10); let far = (0..40).map(|k| wide + 0.10 - 0.01 * k as f32).find(|&z| over(f.cowl - 0.22, z * 0.98).is_some()).unwrap_or(half);
            let (mut foot, mut head): (Vec<V>, Vec<V>) = (0..19).map(|k| pane(far * (k as f32 / 9.0 - 1.0))).unzip(); level(&mut foot); level(&mut head); let line: Vec<(V, V)> = foot.into_iter().zip(head).collect();
            let v = self.m.p.len();
            self.m.sheet(line.len(), 2, &|i, j| if j == 0 { line[i].1 } else { line[i].0 }, &|_, _| q, &[], &[], false, true, TRIM);   // (laid on the pane, where it stays but for a few centimetres: with one corner held in from a van's guard outside, it hung across the dash as a black spike)
            self.laid = v..self.m.p.len();
        }
        self.m.sheet(zs.len(), cut + 1, &|i, j| at(i, j), &|i, j| lie(i, j), &[], &[], false, true, DASH);
        let face: Vec<usize> = hard.iter().filter(|&&h| h > cut).map(|h| h - cut).collect();
        self.m.sheet(zs.len(), row.len() - cut, &|i, j| at(i, j + cut), &|i, j| uv(i, j + cut), &[], &face, false, true, DASH);
        // (its dials are lit from behind: Kit::lit)
        if let Some(q) = d.dials {
            self.lit(from_v, 0.5, &|p| { let v = d.face + (1.0 - d.face) * (p[1] - reg[1]) / (reg[3] - reg[1]); let u = 0.5 + ((p[0] - reg[0]) / (reg[2] - reg[0]) - 0.5) / table(&d.sil, v); u > q[0] - 2e-3 && u < q[2] + 2e-3 && v > q[1] - 2e-3 && v < q[3] + 2e-3 });
        }
        // Its two ends, seen with a door open: every line of it goes out to one upright side, just inside the door and the skin, and that is closed flat, its top down to its own
        // face's top and its face forward to the foot well's front. (From one point in its middle, with each line ending at its own depth, it was a folded fan with holes round it)
        for e in [0usize, zs.len() - 1] {
            let s = if e == 0 { -1.0f32 } else { 1.0 }; let k = self.c(11); let ring: Vec<V> = (0..row.len()).map(|j| at(e, j)).collect(); let n = [0.0, 0.0, s];
            let wide = ring.iter().map(|p| p[2].abs()).fold(0.0, f32::max); let side = |x: f32, y: f32| [x, y, s * b.out(x, y.min(f.belt - 0.03), s).filter(|t| *t > half * 0.7).map_or(wide, |t| wide.min(t - 0.012))];
            let on: Vec<V> = ring.iter().map(|p| side(p[0], p[1])).collect(); let (fore, low) = (ring[0][0], ring[cut][1] - 0.004);
            // (from the shape's edge out to it)
            self.m.sheet(2, ring.len(), &|i, j| if i == 0 { ring[j] } else { on[j] }, &|_, _| k, &[], &[], false, e == 0, DASH);
            let mut lay = |a: &[V], b: &[V]| for j in 0..a.len() - 1 { let q = [a[j], a[j + 1], b[j + 1], b[j]].map(|p| self.m.v(p, n, k, DASH)); let up = |x: [u32; 3], m: &Mesh| cross(sub(m.p[x[1] as usize], m.p[x[0] as usize]), sub(m.p[x[2] as usize], m.p[x[0] as usize]))[2] * s > 0.0; for t in [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] { if up(t, &self.m) { self.m.tri(t[0], t[1], t[2]); } else { self.m.tri(t[0], t[2], t[1]); } } };
            lay(&on[..=cut], &on[..=cut].iter().map(|p| side(p[0], low.min(p[1]))).collect::<Vec<_>>()); lay(&on[cut..], &on[cut..].iter().map(|p| side(fore.max(p[0]), p[1])).collect::<Vec<_>>());
        }
        // what stands on it or out of it
        let at0 = (f.wheel[2] / half).clamp(-0.9, 0.0); let zu = |u: f32| half * under(d.column, at0, 2.0 * u - 1.0);
        for q in &d.slabs {
            let (z0, z1) = (zu(q.u.0), zu(q.u.1)); let rg = self.r(&q.sheet); let (fc, sc) = (q.part, self.c(q.side)); let tilt = q.tilt; let ax = [tilt.cos(), tilt.sin(), 0.0]; let up = [-tilt.sin(), tilt.cos(), 0.0];
            let c = [xf + q.at.0, yt + q.at.1, 0.5 * (z0 + z1)]; let at_v = self.m.p.len();
            self.m.rbox(c, [ax, up, Z], [q.deep * 0.5, q.tall * 0.5, 0.5 * (z1 - z0)], q.round, &|k, a, b| if k == 0 { Self::uv([mix(rg[0], rg[2], fc[0]), mix(rg[1], rg[3], fc[1]), mix(rg[0], rg[2], fc[2]), mix(rg[1], rg[3], fc[3])], 0.5 + 0.5 * b, 0.5 - 0.5 * a) } else { sc }, DASH);
            if q.sheet == "screens" || q.sheet == "panel" { self.lit(at_v, 1.0, &|p| p[0] >= rg[0] - 1e-5 && p[0] <= rg[2] + 1e-5 && p[1] >= rg[1] - 1e-5 && p[1] <= rg[3] + 1e-5); }
        }
        // the column's shroud, from the dash to the wheel
        let w = f.wheel; let k = self.c(6); let ax = f.face; let up = unit(mad(Y, ax, -ax[1]));
        self.m.rbox(mad(w, ax, -0.15), [ax, up, cross(ax, up)], [0.105, 0.045, 0.055], 0.02, &|_, _, _| k, DASH);
        for s in [-1.0f32, 1.0] { let side = cross(ax, up); let a = mad(mad(w, ax, -0.075), side, s * 0.04); let e = mad(mad(a, side, s * 0.12), up, 0.02); self.m.bar(&[a, e], 0.007, 4, false, &|_, _| k, DASH); }
        self.m.count("dash", from);
    }
    pub fn wheel(&mut self) {
        let from = self.m.tris();
        let d = &self.d.wheel; let f = self.f; let st = DASH.wheel();
        let ax = f.face; let up = unit(mad(Y, ax, -ax[1])); let rt = cross(ax, up);    // (seen from the seat: rt is to its left)
        let (reg, hub) = (self.r("rim"), self.r("hub"));
        let n = if self.light { 20 } else if f.van { 56 } else { 64 }; let sides = if self.light { 4 } else if f.van { 7 } else { 8 };
        let (a, b, e) = d.rim; let k = f.rim / a.max(b);
        let sq = |t: f32| { let (s, c) = t.sin_cos(); let r = (c.abs().powf(e) + s.abs().powf(e)).powf(-1.0 / e); (r * c * a, r * s * b) };
        // (its leather is one half of the picture's rim laid out along: from the top round to the foot, and back up the other side in its mirror; across it from
        // the outer edge over the side that is seen to the inner one)
        let tube = d.tube * k; let turn = |i: usize| std::f32::consts::TAU * (i % n) as f32 / n as f32;
        let at = |s: usize, i: usize| -> V { let t = turn(i); let (x, y) = sq(t); let ((x0, y0), (x1, y1)) = (sq(t - 0.02), sq(t + 0.02)); let l = ((x1 - x0).powi(2) + (y1 - y0).powi(2)).sqrt(); let (nx, ny) = ((y1 - y0) / l, -(x1 - x0) / l);
            let (sn, cs) = (std::f32::consts::TAU * (s % sides) as f32 / sides as f32).sin_cos(); mad(mad(mad(f.wheel, rt, -(x * k + nx * tube * cs)), up, y * k + ny * tube * cs), ax, tube * sn) };
        let long = |i: usize| { let q = (i as f32 / n as f32 - 0.25).rem_euclid(1.0); 1.0 - (1.0 - 2.0 * q).abs() };
        self.m.sheet(sides + 1, n + 1, &at, &|s, i| Self::uv(reg, long(i), 1.0 - (1.0 - 2.0 * s as f32 / sides as f32).abs()), &[], &[], true, true, st);
        // the hub: a cushion as round as it is drawn, closed behind into the column, on a plate that is its spokes. Both follow their own outline on the picture, and a
        // side takes the picture folded back from its edge: the cloth goes over the edge, a bright trim round its own
        let (pw, ph) = d.plate; let on = |u: f32, v: f32, out: f32| mad(mad(mad(f.wheel, rt, -u * pw * k), up, (mix(1.0, -1.0, v) * ph + d.drop) * k), ax, out);
        let vs = self.lines(&d.hub_v); let nv = vs.len(); let c = self.c(6);
        let us: &[f32] = if self.light { &[-1.0, 1.0] } else { &[-1.0, -0.5, 0.5, 1.0] }; let nu = us.len();
        let bow = |u: f32| -0.012 * smooth(0.45, 1.0, u.abs());
        // (what shows of the plate beside the cushion takes the picture beside the cushion, never the cushion's own cloth)
        let cushion: Vec<(f32, f32)> = d.line.iter().map(|&(u, v)| (v, u)).collect();
        let beside = |u: f32, v: f32| { let w = table(&cushion, v); if v > cushion[0].0 && v < cushion[cushion.len() - 1].0 && u.abs() < w + 0.035 { (w + 0.035).copysign(u) } else { u } };
        let plate = self.m.i[0].len(); self.m.sheet(nu, nv, &|i, j| { let u = us[i] * table(&d.hub, vs[j]); on(u, vs[j], bow(u)) }, &|i, j| { let u = us[i] * table(&d.hub, vs[j]); Self::uv(hub, 0.5 + 0.5 * if us[i].abs() > 0.9 { beside(u, vs[j]) } else { u }, vs[j]) }, &[], &[], false, true, st);
        // (what is open between its spokes is cut through it, its sides the spoke's own stuff, turned in; the light form's are dark on the sheet)
        let holes: &[Vec<[f32; 2]>] = if self.light { &[] } else { &d.holes }; let last = vs[nv - 1];
        self.m.pierce(plate, &|p| { let e = sub(p, f.wheel); [-dot(e, rt) / (pw * k), 0.5 - 0.5 * (dot(e, up) / k - d.drop) / ph] }, holes);
        for h in holes { let n = h.len(); let c = h.iter().fold([0.0f32; 2], |s, p| [s[0] + p[0] / n as f32, s[1] + p[1] / n as f32]);
            // (its colour from a little outside: the picture is dark in it)
            let out = |p: [f32; 2], by: f32| { let e = [(p[0] - c[0]) * pw, (p[1] - c[1]) * 2.0 * ph]; let l = e[0].hypot(e[1]).max(1e-6); [p[0] + e[0] / l * by / pw, p[1] + e[1] / l * by / (2.0 * ph)] };
            // (open at the plate's foot: up one side of it, over and down the other)
            let open = h.iter().any(|p| p[1] > last); let line: Vec<[f32; 2]> = if open { let i = (0..n).find(|&i| h[i][1] > last && h[(i + 1) % n][1] <= last).unwrap_or(0); let r: Vec<[f32; 2]> = (0..n).map(|q| h[(i + 1 + q) % n]).filter(|p| p[1] <= last).collect(); let (p, q) = (r[0], r[r.len() - 1]); std::iter::once([p[0], last]).chain(r).chain(std::iter::once([q[0], last])).collect() } else { h.clone() };
            let (a, b): (Vec<V>, Vec<V>) = (line.iter().map(|p| on(p[0], p[1], bow(p[0]))).collect(), line.iter().map(|p| on(p[0], p[1], bow(p[0]) - 0.014)).collect());
            let uv = |i: usize, j: usize| { let q = out(line[i], if j == 0 { 1.6 } else { 3.4 }); Self::uv(hub, 0.5 + 0.5 * q[0], q[1]) };
            if open { let m = line.len(); let mid = on(c[0], c[1].min(last), 0.0); let face = (0..m - 1).map(|i| dot(cross(sub(a[i + 1], a[i]), sub(b[i], a[i])), sub(mid, a[i]))).sum::<f32>(); self.m.sheet(m, 2, &|i, j| if j == 0 { a[i] } else { b[i] }, &uv, &[], &[], false, face < 0.0, st); } else { self.m.sides(&a, &b, &uv, st); }
        }
        let rim: Vec<(f32, f32)> = vs.iter().map(|&v| (table(&d.hub, v), v)).chain(vs.iter().rev().map(|&v| (-table(&d.hub, v), v))).collect(); let nr = rim.len();
        let gap = holes.iter().filter(|h| h.iter().any(|p| p[1] > last)).flatten().filter(|p| p[1] > last).fold(0.0f32, |s, p| s.max(p[0].abs()));
        let edge = |i: usize, j: usize, rim: &[(f32, f32)]| { let (u, v) = rim[i % rim.len()]; on(u, v, bow(u) - if j == 0 { 0.018 } else { 0.0 }) };
        let look = |i: usize, j: usize, rim: &[(f32, f32)]| { let (u, v) = rim[i % rim.len()]; let t = if j == 0 { 0.10 } else { 0.01 }; let v = mix(v, 0.42, t); Self::uv(hub, 0.5 + 0.5 * beside(u * (1.0 - 0.4 * t * smooth(0.7, 0.9, u.abs())), v), v) };
        if gap > 0.0 { let rim: Vec<(f32, f32)> = std::iter::once((-gap, last)).chain((0..nr).map(|k| rim[(k + nv) % nr])).chain(std::iter::once((gap, last))).collect(); self.m.sheet(nr + 2, 2, &|i, j| edge(i, j, &rim), &|i, j| look(i, j, &rim), &[], &[], false, true, st); }
        else { self.m.sheet(nr + 1, 2, &|i, j| edge(i, j, &rim), &|i, j| look(i, j, &rim), &[], &[], true, true, st); }
        // the cushion's outline all the way round, its corners cut once more where they are seen near
        let mut line: Vec<(f32, f32)> = d.line.iter().copied().chain(d.line.iter().rev().skip(1).take(d.line.len() - 2).map(|&(u, v)| (-u, v))).collect();
        if self.light { line = line.into_iter().step_by(2).collect(); } else { let n = line.len(); line = (0..n).flat_map(|i| { let (a, b) = (line[i], line[(i + 1) % n]); [(mix(a.0, b.0, 0.25), mix(a.1, b.1, 0.25)), (mix(a.0, b.0, 0.75), mix(a.1, b.1, 0.75))] }).collect(); }
        let n = line.len(); let mid = 0.5 * (d.line[0].1 + d.line[d.line.len() - 1].1);
        // (each ring: how much of the outline, how far out, and how much of it on the picture: laid by the surface's own length, and back over itself past the edge)
        let rings: &[(f32, f32, f32)] = if self.light { &[(0.90, -0.012, 0.55), (1.0, 0.25 * d.pad, 0.985), (0.88, d.pad, 0.76), (0.0, d.pad * 1.05, 0.0)] }
            else { &[(0.50, -0.034, 0.10), (0.93, -0.018, 0.42), (1.0, 0.004, 0.78), (0.985, 0.55 * d.pad, 0.985), (0.94, 0.88 * d.pad, 0.84), (0.86, d.pad, 0.74), (0.4, d.pad * 1.08, 0.34), (0.0, d.pad * 1.08, 0.0)] };
        let to = |p: (f32, f32), q: f32| (p.0 * q, mix(mid, p.1, q));
        self.m.sheet(n + 1, rings.len(), &|i, j| { let (u, v) = to(line[i % n], rings[j].0); on(u, v, rings[j].1) }, &|i, j| { let (u, v) = to(line[i % n], rings[j].2); Self::uv(hub, 0.5 + 0.5 * u, v) }, &[], &[], true, true, st);
        self.m.turned(mad(f.wheel, ax, -0.02), mul(ax, -1.0), up, &[(0.055, 0.0, 0), (0.04, 0.05, 0)], if self.light { 6 } else { 10 }, c, None, st);
        self.m.count("wheel", from);
    }
    pub fn console(&mut self) {
        let from = self.m.tris();
        let Some(c) = &self.d.console else { return }; let f = self.f; let (xf, yt, _) = self.dash;
        let (x0, x1) = (xf + 0.03, f.hip[0] - 0.30); let r = self.r("console"); let fl = f.floor;
        let seat = f.hip[1] - 0.095;
        let us: [f32; 8] = [-1.0, -0.86, -0.78, -0.06, 0.02, 0.78, 0.86, 1.0];
        let vs = self.lines(&c.vs); let _ = yt;
        let on = |u: f32, v: f32| -> V { let a = u.abs(); [mix(x0, x1, v), seat + table(&c.top, v) - if a < 0.8 { relief(&c.sink, 0.5 + 0.5 * u, v) } else { 0.0 } - 0.008 * smooth(0.86, 1.0, a), u * c.half] };
        self.m.sheet(us.len(), vs.len(), &|i, j| on(us[i], vs[j]), &|i, j| Self::uv(r, 0.5 + 0.485 * us[i], vs[j]), &[], &[], false, true, DASH);
        let q = self.c(6);
        for s in [-1.0f32, 1.0] { self.m.sheet(2, vs.len(), &|i, j| { let p = on(s, vs[j]); if i == 0 { p } else { [p[0], fl, p[2] - s * 0.012] } }, &|_, _| q, &[], &[], false, s < 0.0, DASH); }
        // its two ends
        for (x, s) in [(x1, -1.0f32)] { let k = self.c(6); let h = seat + table(&c.top, 1.0) - 0.004; let n = [s, 0.0, 0.0]; let q: Vec<u32> = [[x, fl, -c.half + 0.012], [x, fl, c.half - 0.012], [x, h, c.half], [x, h, -c.half]].iter().map(|&p| self.m.v(p, n, k, DASH)).collect(); self.m.tri(q[0], q[2], q[1]); self.m.tri(q[0], q[3], q[2]); }
        self.m.count("console", from);
    }
    /// the trotro's middle: the knobs' stack under the dash, the gear lever's box standing out of it
    pub fn stack(&mut self) {
        let from = self.m.tris(); let (xf, yt, half) = self.dash; let r = self.r("stack"); let f = self.f;
        let w0 = self.under(2.0 * 0.337 - 1.0) * half; let w1 = self.under(2.0 * 0.682 - 1.0) * half; let z = |u: f32| mix(w0, w1, u); let _ = f;
        let us = self.lines(&[0.0, 0.03, 0.1, 0.115, 0.27, 0.42, 0.435, 0.6, 0.8, 0.9, 1.0]); let vs = self.lines(&[0.0, 0.1, 0.24, 0.38, 0.4, 0.5, 0.62, 0.72, 0.86, 1.0]);
        let (y0, y1) = (yt - 0.27, yt - 0.60);
        let form = |u: f32, v: f32| 0.13 * span(0.105, 0.43, 0.008, u) * smooth(0.385, 0.4, v) + 0.02 * span(0.03, 0.96, 0.03, u) - 0.05 * smooth(0.6, 1.0, v) * (1.0 - span(0.105, 0.43, 0.02, u));
        // (the top of the lever's box is plain: the picture sees it edge on)
        let ledge = vs.iter().position(|&v| v >= 0.399).unwrap(); let q = self.c(6);
        for (a, e, plain) in [(0, ledge - 1, false), (ledge - 1, ledge, true), (ledge, vs.len() - 1, false)] { let vs = &vs[a..=e];
        self.m.sheet(us.len(), vs.len(), &|i, j| { let (u, v) = (us[i], vs[j]); let w = if v > 0.62 { mix(1.0, 0.75, (v - 0.62) / 0.38) } else { 1.0 }; let m = 0.5 * (z(0.0) + z(1.0)); [xf + 0.015 - form(u, v), mix(y0, y1, v), m + (z(u) - m) * w] }, &|i, j| if plain { q } else { Self::uv(r, 0.5 + (us[i] - 0.5) * 0.94, vs[j]) }, &[], &[], false, true, DASH); }
        // the lever
        let zc = z(0.225); let k = self.c(4); let a = [xf - 0.10, yt - 0.45, zc]; let e = [xf - 0.155, yt - 0.33, zc];
        let n = if self.light { 4 } else { 8 };
        self.m.bar(&[a, e], 0.007, 5, false, &|_, _| k, DASH);
        self.m.turned(lerp(a, e, 0.86), sub(e, a), Z, &[(0.010, 0.0, 0), (0.021, 0.014, 0), (0.024, 0.032, 0), (0.017, 0.05, 0), (0.006, 0.055, 0)], n, k, None, DASH);
        self.m.count("dash", from);
    }

    // ---------------------------------------------------------------- floor, foot well, pillars
    pub fn floor(&mut self, back: f32) {
        let from = self.m.tris(); let f = self.f; let (xf, yt, half) = self.dash; let r = self.r("floor");
        let front = f.cowl - if f.van { 0.05 } else { 0.12 };
        let w = half + 0.03; let tun = if f.van { 0.0 } else { 0.10 };
        let us = [-1.0, -0.89, -0.87, -0.25, -0.16, 0.16, 0.25, 0.87, 0.89, 1.0];
        let xs = self.even(if f.van { 6 } else { 4 });
        let lie = |u: f32| (f.floor + if u.abs() > 0.88 { 0.07 } else if u.abs() < 0.2 { tun } else { 0.0 }, u * w); let mut run = vec![0.0f32]; for q in us.windows(2) { let (a, b) = (lie(q[0]), lie(q[1])); run.push(run[run.len() - 1] + (a.0 - b.0).hypot(a.1 - b.1)); } let all = run[run.len() - 1];
        // (a bus's is laid in lengths, the picture there and back again; flat to its walls)
        let n = if f.bus() { ((front - back) / 3.0).round().max(1.0) as usize } else { 1 }; let xs = if n > 1 { self.even(2) } else { xs };
        for q in 0..n { let (a, b) = (mix(front, back, q as f32 / n as f32), mix(front, back, (q + 1) as f32 / n as f32)); if n > 1 { self.m.sheet(2, 2, &|i, j| [[a, b][j], f.floor, [-w, w][i]], &|i, j| Self::uv(r, i as f32, if q % 2 == 0 { j as f32 } else { 1.0 - j as f32 }), &[], &[], false, true, TRIM); continue; }
        self.m.sheet(us.len(), xs.len(), &|i, j| { let (y, z) = lie(us[i]); [mix(a, b, xs[j]), y, z] }, &|i, j| Self::uv(r, run[i] / all, xs[j]), &[1, 2, 7, 8], &[], false, true, TRIM); }
        // a cab that sits on its engine: what stands up through the floor behind the seats and between them (felt for from the seats' height) goes under its cover, high there and low
        // under the cushions. (A cab with a second row has its people's feet there, and nothing that shows)
        if f.cab && f.rows.is_empty() {
            let y = f.hip[1] - 0.04; let (mut top, mut x1) = (f.floor, -9.0f32); let (behind, e) = (f.hip[0] - 0.30, f.hip[2].abs() - 0.25);
            for i in 0..28 { for j in 0..19 {
                let p = [mix(back + 0.03, f.hip[0] + 0.5, i as f32 / 27.0), y, mix(0.1 - w, w - 0.1, j as f32 / 18.0)]; if p[0] > behind && p[2].abs() > e { continue; }
                if let Some(h) = self.b.solid.hit(p, [1e-4, -1.0, 1e-4], y - f.floor - 0.03, 1, false) { top = top.max(y - h.t); x1 = x1.max(p[0]); }
            } }
            if top > f.floor {
                let top = top + 0.012; let low = top.min(f.hip[1] - 0.24); let front = (x1 + 0.05).max(f.hip[0] + 0.22); let uv = |i: usize, j: usize, n: usize| Self::uv(r, i as f32, j as f32 / n as f32);
                let across = |i: usize| if i == 0 { -w } else { w };
                self.m.sheet(2, 4, &|i, j| [[front + 0.02, front, behind, behind][j], [f.floor, low, low, top][j], across(i)], &|i, j| uv(i, j, 3), &[], &[1, 2], false, true, TRIM);
                self.m.sheet(2, 2, &|i, j| [[behind, back][j], top, across(i)], &|i, j| uv(i, j, 1), &[], &[], false, true, TRIM);
                if e > 0.06 && top > low + 0.02 {
                    self.m.sheet(4, 2, &|i, j| [[front - 0.03, behind][j], [low, top, top, low][i], [-e, 0.02 - e, e - 0.02, e][i]], &|i, j| Self::uv(r, [0.3, 0.35, 0.65, 0.7][i], j as f32), &[1, 2], &[], false, true, TRIM);
                    self.m.sheet(2, 2, &|i, j| [[front - 0.01, front - 0.03][j], [low, top][j], [-e, e][i]], &|i, j| Self::uv(r, 0.35 + 0.3 * i as f32, 0.1 * j as f32), &[], &[], false, true, TRIM);
                }
            }
        }
        // up behind the dash, out of sight: the foot well's front
        let k = self.c(11); let ys = [0.0f32, 0.35, 1.0]; // (no higher than the dash's top is there: the light behind it is kept out by the band at the windscreen's foot, and it came up through the trotro's tray)
        let top = (yt - 0.04).min(f.belt - 0.08);
        self.m.sheet(2, 3, &|i, j| [mix(front + 0.0, front + 0.02, ys[j]) - 0.14 * (1.0 - ys[j]), mix(f.floor, top, ys[j]), if i == 0 { -w } else { w }], &|_, _| k, &[], &[1], false, false, TRIM);
        // and its two sides, from the doors to it, just inside the skin: the bodies have nothing there, and the road was seen through
        // (a door is cut away over the wheel: the panel follows its edge at each height)
        for s in [-1.0f32, 1.0] {
            let Some(door) = self.f.doors.iter().filter(|o| !o.slides && o.side == s).max_by(|a, b| a.along().1.total_cmp(&b.along().1)) else { continue };
            if door.along().1 > front + 0.3 { continue; }
            // (as many lines in the light form: with two, each took the arch's worst for its whole half, and the panel stood before the dash)
            let ys: Vec<f32> = (0..5).map(|j| mix(f.floor - 0.01, top, j as f32 / 4.0)).collect(); let (lo, hi) = (door.low() + 0.01, f.belt);
            let from: Vec<f32> = ys.iter().map(|&y| door.row(y.clamp(lo, hi)).map_or(door.along().1, |r| r.1).min(front) - 0.03).collect();
            // (and in front of the wheel's arch where the body brings it into the cabin, a step either way)
            let step = 0.5 * (top - f.floor) / (ys.len() - 1) as f32;
            // (how far out the wheel's arch leaves free ahead: it comes back into the foot well at its corner, with no side of its own to be met from the middle)
            // (and where along the car it begins: the panel turns in there)
            let past = |y: f32| -> (f32, f32) { let (mut z, mut free, mut near) = (0.40f32, 9.0f32, 9.0f32); while z < w { if let Some(h) = self.b.solid.hit([front - 0.75, y, s * z], [1.0, 1e-4, 1e-4], 0.73, 1, false) { free = free.min(z - 0.012); near = near.min(front - 0.75 + h.t); } z += 0.01; } (free, near) };
            let free: Vec<(f32, f32)> = ys.iter().map(|&y| (0..5).map(|q| past((y + (q as f32 / 2.0 - 1.0) * step).max(f.floor + 0.02))).fold((9.0f32, 9.0f32), |a, b| (a.0.min(b.0), a.1.min(b.1)))).collect();
            let at: Vec<V> = (0..3 * ys.len()).map(|q| { let (i, j) = (q % 3, q / 3); let x = [from[j], (0.5 * (from[j] + front + 0.02)).min(free[j].1 - 0.02).max(from[j] + 0.03), front + 0.02][i]; let z = self.b.out(x, ys[j].max(f.floor + 0.12), s).map_or(w, |t| (t - 0.012).min(w + 0.06)); [x, ys[j], s * z.min(if i > 0 { free[j].0 } else { 9.0 }).min(self.clear(s, (x - 0.09, x + 0.09), ((ys[j] - step).max(f.floor + 0.05), (ys[j] + step).max(f.floor + 0.06))))] }).collect();
            self.m.sheet(3, ys.len(), &|i, j| at[j * 3 + i], &|_, _| k, &[], &[], false, s < 0.0, TRIM);
        }
        // the pedals
        let k = self.c(4);
        if !self.light { for (z, w, h) in self.d.pedals.iter().copied() { let c = [front - 0.17, f.floor + 0.13, f.wheel[2] + z]; self.m.rbox(c, [unit([0.8, 0.6, 0.0]), unit([-0.6, 0.8, 0.0]), Z], [0.008, h, w], 0.004, &|_, _, _| k, TRIM); self.m.bar(&[[c[0] + 0.01, c[1], c[2]], [c[0] + 0.12, yt - 0.25, c[2]]], 0.008, 4, false, &|_, _| k, TRIM); } }
        let _ = xf;
        self.m.count("floor", from);
    }
    /// what covers a door's posts on the inside, ahead of it and behind, as wide as the next window leaves
    pub fn posts(&mut self) {
        if self.light { return; }
        let from = self.m.tris(); let b = self.b; let (up, low) = (self.c(self.d.pillar), self.c(6));
        for o in self.f.doors.clone() { for way in [1.0f32, -1.0] {
            // (ahead of a front door the foot well's side is behind it already, and over the dash there is the windscreen's own post: a strip here stood through the dash, from under it to over it)
            if way > 0.0 && o.panel == 0 && !o.slides { continue; }
            // (up to where it turns along the roof: from there it is the rail over the door, not a post)
            let n = 9usize; let y0 = o.low().max(self.f.floor + 0.02); let edge = |y: f32| { let e = o.row(y).unwrap_or(o.along()); if way > 0.0 { e.1 } else { e.0 } };
            let mut y1 = o.belt; while y1 < o.top() - 0.05 { let e = edge(y1 + 0.02); if way > 0.0 && e < self.f.roof_x.0 + 0.04 || (e - edge(y1)).abs() > 0.05 { break; } y1 += 0.02; }
            // (a line at the window's foot, where its colour changes)
            let mut ys: Vec<f32> = (0..n).map(|k| mix(y0, y1, k as f32 / (n - 1) as f32)).collect(); let near = (0..n).min_by(|&i, &j| (ys[i] - o.belt).abs().total_cmp(&(ys[j] - o.belt).abs())).unwrap(); if near > 0 && near < n - 1 { ys[near] = o.belt; }
            // (behind the opening's own turned edge and its rubber, which the body has: so nothing of it is seen through the gap from outside, nor out through the skin where that steps
            // in at the window's foot: as far in as the skin is anywhere up to the next line)
            const IN: f32 = crate::mend::DOOR + 0.012; let step = 0.5 * (ys[1] - ys[0]);
            let line: Vec<(f32, f32, f32, f32)> = ys.iter().map(|&y| {
                let e = o.row(y).unwrap_or(o.along()); let e = if way > 0.0 { e.1 } else { e.0 }; // (only where there is skin at the line itself: the next window is left free)
                // (looked for from beside the door's own skin: from the middle of the car an old seat was met first, and the post hung across the new one)
                let z0 = (o.out(e - way * 0.05, y).unwrap_or(self.f.half) - 0.16).max(0.0); let out = |x: f32, y: f32| b.out_from(x, y, o.side, z0);
                let deep = |x: f32| if out(x, y).is_none() { f32::NAN } else { (-3..=3).filter_map(|k| out(x, y + step * k as f32 / 3.0)).fold(f32::NAN, f32::min) };
                let mut w = 0.0; let mut z = deep(e + way * 0.03);
                for k in 1..=8 { let q = 0.0125 * k as f32; let t = deep(e + way * (q + 0.012)); if !t.is_nan() && (z.is_nan() || (t - z).abs() < 0.08) { w = q; z = if z.is_nan() { t } else { z.min(t) }; } else { break; } }
                (e, y, w, z) }).collect();
            // (nor past where it would lean in faster than any car's side: the ray met the roof's own bar there, and the post's top hung over the window like a flap)
            let leans = |k: usize| line[k].1 > o.belt && line[k - 1].3 - line[k].3 > 0.8 * (line[k].1 - line[k - 1].1) + 0.015;
            // (no post where there is no skin: the glass leans in there, and it stood out through it)
            let (a, z) = { let (mut best, mut k) = ((0, 0), 0); while k < n { let i = k; while k < n && line[k].3.is_finite() && line[k].2 > 0.012 && !(k > i && leans(k)) { k += 1; } if k - i > best.1 - best.0 { best = (i, k); } k += 1; } best }; if z < a + 2 { continue; }
            let at = |i: usize, j: usize| -> V { let (e, y, w, z) = line[a + j]; [e + way * (0.004 + (w - 0.006).max(0.0) * [0.0, 0.8, 1.0][i]), y, o.side * (z - [IN, IN, 0.034][i])] };
            self.m.sheet(3, z - a, &at, &|_, j| if ys[a + j] > o.belt + 0.01 { up } else { low }, &[1], &[], false, (o.side > 0.0) != (way > 0.0), TRIM);
        } }
        self.m.count("posts", from);
    }
    /// the depth of the pillars: a strip in from every window's edge
    pub fn reveals(&mut self) {
        let from = self.m.tris();
        if self.light { return; }
        let up = self.c(self.d.pillar); let low = self.c(0); let black = self.c(10);
        let belt = self.f.belt;
        let b = self.b;
        for r in b.rims() {
            // (the lamps' glass is no window)
            let n = r.at.len(); let mid = r.at.iter().map(|p| p[1]).sum::<f32>() / n as f32; if mid < belt - 0.05 { continue; }
            // (nor is one in the roof, which the lining goes under)
            if r.at.iter().all(|p| p[1] > self.f.roof - 0.14 && p[2].abs() < self.f.half * 0.72) { continue; }
            let c = mul(r.at.iter().fold([0.0; 3], |s, &p| add(s, p)), 1.0 / n as f32); let st = if r.panel > 0 { TRIM.on(r.panel - 1) } else { TRIM };
            let m = if r.shut { n + 1 } else { n };
            let at = |i: usize, j: usize| { let p = r.at[i % n]; let q = sub(c, p); let flat = unit(mad(q, r.out, -dot(q, r.out))); mad(mad(p, r.out, if j == 0 { -0.004 } else { -0.035 }), flat, if j == 0 { -0.004 } else { -0.010 }) };
            let (p, q) = (at(0, 0), at(1, 0)); let flip = dot(cross(sub(q, p), mul(r.out, -1.0)), sub(c, p)) < 0.0;
// (its colour by the stretch: dark along the foot of the windscreen, the pillar's above the doors' tops)
            let foot = if r.panel == 0 && r.at.iter().any(|q| q[0] > self.f.cowl - 0.12) { r.at.iter().map(|q| q[1]).fold(f32::MAX, f32::min) + 0.09 } else { f32::MIN };
            // (and round the mirror's old housing, where the windscreen's head comes down in the middle: in the ceiling's colour its outline hung there as pale scraps)
            let head = if r.panel == 0 && r.at.iter().any(|q| q[0] > self.f.hip[0] + 0.2) { r.at.iter().map(|q| q[1]).fold(f32::MIN, f32::max) - 0.025 } else { f32::MIN };
            // (which on some is an outline of its own: the Urus's)
            let alone = r.panel == 0 && r.at.iter().all(|p| p[2].abs() < 0.30 && p[0] > self.f.hip[0] && p[1] > belt + 0.15);
            let tone = |i: usize| { let (p, q) = (r.at[i % n], r.at[(i + 1) % n]); let y = 0.5 * (p[1] + q[1]); if alone || y < foot || y < head && 0.5 * (p[2] + q[2]).abs() < 0.30 { black } else if y > belt + 0.02 { up } else { low } };
            let mut a = 0; while a < m - 1 { let mut e = a + 1; while e < m - 1 && tone(e) == tone(a) { e += 1; } let k = tone(a); self.m.sheet(e - a + 1, 2, &|i, j| at(i + a, j), &|_, _| k, &[], &[], false, flip, st); a = e; }
            // The head of the windscreen: from the strip along the glass back to the lining's front edge. Nothing stood there (1 Jan 2027, from the driver's own eyes: a black gap with the
            // strip hanging before it, and round the mirror's old housing its outline alone, as spikes); round that housing it is the black box a real one has
            if head > f32::MIN && !alone && self.front.len() > 1 {
                let (fx, fy): (Vec<(f32, f32)>, Vec<(f32, f32)>) = self.front.iter().map(|p| ((p[2], p[0]), (p[2], p[1]))).unzip(); let wide = self.front.iter().map(|p| p[2].abs()).fold(0.0, f32::max) + 0.10;
                let edge = |z: f32| [table(&fx, z) - 0.012, table(&fy, z) + 0.004, z.clamp(fx[0].0, fx[fx.len() - 1].0)];
                let near = |i: usize| { let p = at(i, 1); p[2].abs() < wide && p[1] > table(&fy, p[2]) - 0.24 && p[0] > table(&fx, p[2]) - 0.03 };
                for i in 0..m - 1 {
                    if !(near(i) && near(i + 1)) { continue; }
                    let (p, q) = (at(i, 1), at(i + 1, 1)); let (u, v) = (edge(p[2]), edge(q[2])); let face = add(cross(sub(q, p), sub(v, p)), cross(sub(v, p), sub(u, p)));
                    let k = tone(i); let inward = dot(face, sub([self.f.hip[0], belt, 0.0], p)) > 0.0;
                    self.m.sheet(2, 2, &|a, b| [[p, q], [u, v]][b][a], &|_, _| k, &[], &[], false, !inward, st);
                }
            }
        }
        self.m.count("pillars", from);
    }

    // ---------------------------------------------------------------- the boot, the bay
    /// what a panel is lined with: a net of rays to its skin, brought in by `off`
    fn lined(&self, o: &dyn Fn(f32, f32) -> (V, V), us: &[f32], vs: &[f32], off: f32) -> Vec<V> {
        let mut p: Vec<V> = vec![]; let mut t: Vec<f32> = vec![];
        for &v in vs { for &u in us { let (a, d) = o(u, v); t.push(self.b.solid.hit([a[0], a[1], a[2] + crate::fit::OFF], d, 2.5, 0, false).map_or(f32::NAN, |h| h.t)); let _ = (a, d); } }
        let mut ok: Vec<f32> = t.iter().copied().filter(|x| x.is_finite()).collect(); ok.sort_by(f32::total_cmp); let mid = ok.get(ok.len() / 2).copied().unwrap_or(0.5);
        for (j, &v) in vs.iter().enumerate() { for (i, &u) in us.iter().enumerate() { let (a, d) = o(u, v); let k = t[j * us.len() + i]; let k = if k.is_finite() && (k - mid).abs() < 0.09 { k } else { mid }; p.push(mad(a, d, k - off)); } }
        p
    }
    /// what closes a cab behind its seats, from side to side and up to its back window
    pub fn wall(&mut self) {
        let from = self.m.tris(); let f = self.f; let w = self.dash.2 + 0.03; let k = self.c(6);
        // (a hair before what is behind it, at each place, up to the roof: it stopped at the windows' foot, and over it stood the body's bare back with its livery showing through)
        let back = |y: f32, z: f32| self.b.solid.hit([f.hip[0] - 0.3, y, z], [-1.0, 1e-4, 1e-4], 2.5, 0, false).map(|h| f.hip[0] - 0.3 - h.t).filter(|x| *x > f.boot - 0.15);
        // (flat across, before three quarters of what is behind it on each side of the middle: following each place it dipped between its corners and the old skin stood out of it
        // in dark wedges; before all of it, it stood a hand into the cab for one old belt's foot)
        let row = |y: f32, side: f32| { let mut x: Vec<f32> = (0..40).filter_map(|k| back((y + (k / 10) as f32 * 0.05 - 0.075).max(f.floor + 0.05), side * w * (0.05 + 0.09 * (k % 10) as f32))).filter(|x| *x < f.boot + 0.40).collect(); if x.len() < 8 { return f.boot - 0.02; } x.sort_by(f32::total_cmp); x[x.len() * 3 / 4].max(f.boot - 0.10) };
        let zs = if self.light { vec![-1.0, -0.4, 0.4, 1.0] } else { vec![-1.0, -0.75, -0.4, 0.0, 0.4, 0.75, 1.0] }; let nu = zs.len(); let foot = f.belt - 0.05;
        let head = |z: f32| self.b.solid.hit([f.boot + 0.05, f.belt, z], [1e-4, 1.0, 1e-4], 2.0, 0, false).map_or(f.roof, |h| f.belt + h.t) - 0.012; let ups = [0.0f32, 0.35, 0.7, 0.9, 1.0]; let nv = 2 + ups.len();
        let ys: Vec<f32> = (0..nv).map(|j| match j { 0 => f.floor + 0.1, 1 => mix(f.floor, foot, 0.5), _ => mix(foot, head(0.0), ups[j - 2]) }).collect();
        let mut rows: Vec<(f32, f32)> = ys.iter().map(|&y| { let (a, b) = (row(y, -1.0), row(y, 1.0)); let m = 0.5 * (a + b); (m + 1.8 * (a - m).clamp(-0.05, 0.05), m + 1.8 * (b - m).clamp(-0.05, 0.05)) }).collect();
        // (one upright from the windows' foot to the roof: where the roof's own edge lies further back, it leant away and let the old back through)
        let up = rows[2..].iter().fold((f32::MIN, f32::MIN), |s, r| (s.0.max(r.0), s.1.max(r.1))); for r in &mut rows[2..] { *r = up; }
        let at = |i: usize, j: usize| -> V { let t = zs[i]; let s = if t < 0.0 { -1.0 } else { 1.0 };
            let y = match j { 0 => f.floor, 1 => mix(f.floor, foot, 0.5), _ => mix(foot, head(t * w * 0.9), ups[j - 2]) }; let q = rows[j]; let r = mix(q.0, q.1, 0.5 + 0.5 * t) + 0.012;
            let wide = self.b.out(r, y.max(f.floor + 0.1), s).map_or(w, |o| (o - 0.006).max(if j < 3 { w * 0.8 } else { 0.3 })); let z = if t.abs() == 1.0 { s * wide } else { t * w.min(wide) };
            [r + 0.012, y, z] };
        let pts: Vec<V> = (0..nu * nv).map(|k| at(k % nu, k / nu)).collect(); let line = self.m.i[0].len();
        self.m.sheet(nu, nv, &|i, j| pts[j * nu + i], &|_, _| k, &[], &[], false, false, TRIM);
        // (its window: cut out of it, a finger wider than the glass)
        let holes: Vec<Vec<[f32; 2]>> = self.b.rims().iter().filter(|r| r.shut && r.out[0].abs() > 0.8 && r.at.iter().all(|p| (p[0] - f.boot).abs() < 0.35)).map(|r| inset(&thin(&r.at.iter().map(|p| [p[2], p[1]]).collect::<Vec<_>>(), 0.012), -0.012)).filter(|p| p.len() > 2).collect();
        self.m.pierce(line, &|p| [p[2], p[1]], &holes);
        self.m.count("wall", from);
    }
    pub fn boot(&mut self, seat_x: f32) {
        let from = self.m.tris(); let f = self.f; let half = self.dash.2; let van = f.van;
        let open = TRIM.when(1);
        let end = f.boot;
        let w = if van { half } else { half - 0.08 };
        // its floor and sides
        let r = self.r("floor"); let y0 = f.floor + if van { 0.0 } else { 0.16 }; let k = self.c(if van { 6 } else { 11 });
        let st = if van { TRIM } else { open };
        if !van {
            // as far back as the lid leaves at each height, its floor to the sill; the sides in over the back wheels and out above them, and inside whatever the body
            // has standing there
            // (and never past the body's own back at its height)
            let last = [0.02f32, 0.3, -0.3].iter().filter_map(|&z| self.b.solid.hit([seat_x - 0.05, y0 + 0.05, z], [-1.0, 1e-4, 1e-4], 3.0, 0, false)).map(|h| seat_x - 0.05 - h.t).fold(end - 0.4, f32::max).min(end);
            let sill = { let mut x = end; while x > last && self.b.solid.hit([x - 0.02, y0 + 0.35, 0.02], [1e-4, -1.0, 1e-4], 0.4, 1, false).map_or(true, |h| h.t > 0.30) { x -= 0.02; } x + 0.015 };
            let lid = self.b.panel(4); let rear = |y: f32| lid.as_ref().and_then(|l| l.0.hit([seat_x - 0.2, y, 0.25], [-1.0, 1e-4, 1e-4], 1.5, 0, false)).map_or(end, |h| seat_x - 0.2 - h.t + 0.03).clamp(sill, end.max(sill));
            // (no wider anywhere than the body is there: its corners stood out under the bumper)
            let xs = [seat_x, mix(seat_x, sill, 0.6), mix(seat_x, sill, 0.85), sill]; let wide: Vec<f32> = xs.iter().map(|&x| { let mut z = w + 0.03; for s in [-1.0f32, 1.0] { for k in 0..4 { if let Some(o) = self.b.out(x + 0.02 * k as f32 - 0.03, y0 + 0.03, s) { z = z.min(o); } } } z - 0.03 }).collect();
            self.m.sheet(2, 4, &|i, j| [xs[j], y0, if i == 0 { -wide[j] } else { wide[j] }], &|i, j| Self::uv(r, 0.5 + (i as f32 - 0.5) * wide[j] / w, (xs[j] - seat_x) / (sill - seat_x)), &[], &[], false, true, st);
            let (tz, ty) = self.b.tyre.map_or((w, y0 + 0.2), |t| (t.0 - 0.025, t.1 + 0.05)); let top = f.belt - 0.055; let ty = ty.clamp(y0 + 0.05, top - 0.05);
            let q = self.c(11); let ys = [y0, ty - 0.03, ty, top]; let us = [0.0f32, 0.18, 0.36, 0.54, 0.75, 1.0];
            for s in [-1.0f32, 1.0] {
                let clear = |x0: f32, x1: f32, y0: f32, y1: f32| self.clear(s, (x0, x1), (y0, y1));
                let side: Vec<V> = (0..ys.len()).flat_map(|j| us.iter().enumerate().map(move |(i, _)| (i, j)).collect::<Vec<_>>()).map(|(i, j)| {
                    let at = |i: usize| mix(seat_x, rear(ys[j]), us[i]); let (a, b) = (at(i.saturating_sub(1)), at((i + 1).min(us.len() - 1)));
                    let z = if j < 2 { w.min(tz).min(clear(a, b, y0 + 0.01, ty - 0.03)) } else { (w + 0.05).min(clear(a, b, ty, top)) }; [at(i), ys[j], s * z] }).collect();
                self.m.sheet(us.len(), ys.len(), &|i, j| side[j * us.len() + i], &|_, _| q, &[], &[1, 2], false, s < 0.0, open);
                // (closed at the back, out to the skin: the lamps' own insides are behind it)
                let n = us.len(); self.m.sheet(2, ys.len(), &|i, j| { let p = side[j * n + n - 1]; if i == 0 { p } else { [p[0], p[1], s * self.b.out(p[0], p[1], s).map_or(p[2].abs() + 0.1, |t| (t - 0.004).max(p[2].abs()))] } }, &|_, _| q, &[], &[], false, s > 0.0, open);
            }
            // the back of the back seat, a parcel shelf over it all
            let rr = self.r("rear");
            let (a, b) = ([seat_x, y0], [f.rows[f.rows.len() - 1] - 0.40, f.hip[1] - 0.10 + 0.50]);
            self.m.sheet(5, 3, &|i, j| [mix(a[0], b[0], j as f32 * 0.5), mix(a[1], b[1], j as f32 * 0.5), mix(-w, w, i as f32 * 0.25)], &|i, j| Self::uv(rr, i as f32 * 0.25, 1.0 - j as f32 * 0.5), &[], &[], false, false, open);
            let sh = self.c(11); let y = f.belt - 0.05;
            // (a hatch lifts its window with it, and the shelf reaches it; behind a saloon's window the shelf ends, and the boot's lid is over what is beyond)
            let hatch = self.b.rims().iter().any(|r| r.panel == 4); let back = if hatch { end + 0.06 } else { let mut x = b[0]; let mut e = end + 0.06; while x > end + 0.06 { x -= 0.02; if self.b.glass.hit([x, y, 0.12], [1e-4, 1.0, 1e-4], 0.8, 0, false).is_some() { e = x; } } e };
            self.plain_box([0.5 * (b[0] - 0.03 + back), y, 0.0], [X, Y, Z], [0.5 * (b[0] - 0.03 - back), 0.012, w + 0.02], 0.008, 11, TRIM); let _ = sh;
            // (the lid has a back of its own: mend.rs `back`)
        } else {
            // two leaves, each with its card: the walls' own, where the design's door is a driver's (with its handle and its pocket)
            let r = self.d.leaf.map_or(self.r("door"), |l| { let r = self.r("sdoor"); [mix(r[0], r[2], l[0]), mix(r[1], r[3], l[1]), mix(r[0], r[2], l[2]), mix(r[1], r[3], l[3])] }); let _ = k;
            for s in [-1.0f32, 1.0] {
                let us = self.lines(&[0.0, 0.05, 0.35, 0.65, 0.95, 1.0]); let vs = self.lines(&[0.0, 0.05, 0.3, 0.6, 0.9, 1.0]); let n = us.len(); let nv = vs.len();
                let (yb, yt) = (f.floor + 0.06, f.belt + 0.0);
                let p = self.lined(&|u, v| ([end + 0.5, mix(yt, yb, v), s * mix(0.05, half - 0.04, u)], [-1.0, 1e-4, 1e-4]), &us, &vs, 0.045);
                self.m.sheet(n, nv, &|i, j| { let q = p[j * n + i]; if i == 0 || i == n - 1 || j == 0 || j == nv - 1 { [q[0] - 0.035, q[1], q[2]] } else { q } }, &|i, j| Self::uv(r, 1.0 - us[i], vs[j]), &[1, n - 2], &[1, nv - 2], false, s < 0.0, TRIM.on(3));
            }
        }
        self.m.count("boot", from);
    }
    /// how far under the bonnet's skin the bay's flat top lies
    const SINK: f32 = 0.022;
    fn lid_at(foot: f32, lid: &Scene, x: f32, z: f32) -> Option<f32> { lid.hit([x, foot, z], [1e-4, 1.0, 1e-4], 1.3, 0, false).map(|h| foot + h.t) }
    /// the bonnet at one place along it: there, how wide it is, how high its edge
    fn lid_row(foot: f32, lid: &Scene, x: f32) -> Option<V> {
        let under = |z: f32| Self::lid_at(foot, lid, x, z); let z = (0..190).map(|k| 0.95 - 0.005 * k as f32).find(|&z| under(z).is_some() || under(-z).is_some())?;
        let e = (z - 0.012).max(0.004); Some([x, z, under(e).unwrap_or(f32::MAX).min(under(-e).unwrap_or(f32::MAX))])
    }
    /// the bonnet alone, and the opening it leaves: rows from its hinge to its nose, no more than its shape needs
    fn opening(b: &Body, foot: f32) -> Option<(Scene, Vec<V>)> {
        let (lid, (lo, hi)) = b.panel(3)?;
        let all: Vec<V> = (0..=28).filter_map(|k| Self::lid_row(foot, &lid, mix(lo + 0.004, hi - 0.004, k as f32 / 28.0))).filter(|r| r[2] < 9.0).collect();
        if all.len() < 3 { return None; }
        let mut rows = vec![all[0]]; simplify(&all, 0.012, &mut rows); Some((lid, rows))
    }
    /// Under the bonnet, drawn only while it is open: one flat sheet across the opening the bonnet leaves, and one behind the bonnet itself. What stands under the
    /// first and out of the second is the relief's, marched through by the pixel (src/npc/cabinShader.ts, the bay's program), so here is only what it is told by:
    /// each corner's place across and along (0 to 1), the way up out of it, and in its colour how far it lies under the bay's flat top (thirds of a metre; 255:
    /// this is the bonnet's back), the half width and the length (cm).
    pub fn bay(&mut self) {
        let from = self.m.tris(); let f = self.f; let foot = f.belt - 0.5; let Some((lid, rows)) = Self::opening(self.b, foot) else { return };
        let under = |x: f32, z: f32| Self::lid_at(foot, &lid, x, z); let row = |x: f32| Self::lid_row(foot, &lid, x);
        let (a, b) = (rows[0], rows[rows.len() - 1]);
        let along = unit([b[0] - a[0], b[2] - a[2], 0.0]); let up = [-along[1], along[0], 0.0];
        const LIP: f32 = 0.04; let sink = Self::SINK;
        let of = |p: V| { let d = sub(p, [a[0], a[2] - sink, 0.0]); (dot(d, along), dot(d, up)) };
        let top = rows.iter().map(|r| of([r[0], r[2] - sink, 0.0]).1).fold(0.0f32, f32::max);
        let half = rows.iter().map(|r| r[1]).fold(0.0f32, f32::max) + LIP + 0.005;
        let long = (of([f.bonnet[1], b[2] - sink, 0.0]).0).max(of([b[0], b[2] - sink, 0.0]).0) + 2.0 * LIP;
        let cm = |x: f32| (x * 100.0).round().clamp(0.0, 255.0) as u8;
        // (it goes on under the skin round the opening as far as there is skin over it, so its own edge is never seen)
        let covered = |p: V| self.b.solid.hit(p, [1e-4, 1.0, 1e-4], 0.35, 1, false).is_some();
        let n = rows.len(); let st = TRIM.when(2); let mut at = vec![];
        for (j, r) in rows.iter().enumerate() {
            let dx = if j == 0 { -LIP } else if j == n - 1 { LIP } else { 0.0 };
            let y = r[2] - sink + dx * along[1] / along[0];
            for s in [-1.0f32, 1.0] {
                let p = [LIP, 0.02, 0.008].into_iter().map(|e| [r[0] + dx * e / LIP, y, s * (r[1] + e)]).find(|&p| covered(p)).unwrap_or([r[0], y, s * (r[1] + 0.004)]);
                let (l, h) = of(p);
                at.push(self.m.v(p, up, [0.5 - p[2] / (2.0 * half), ((l + LIP) / long).clamp(0.001, 0.999)], st));
                let k = self.m.c.len() - 1; self.m.c[k] = [((top - h) / 0.3 * 255.0).round().clamp(0.0, 253.0) as u8, cm(half), cm(long)];
            }
        }
        for j in 0..n - 1 { let q = [at[2 * j], at[2 * j + 1], at[2 * j + 3], at[2 * j + 2]]; self.m.tri(q[0], q[1], q[2]); self.m.tri(q[0], q[2], q[3]); }
        self.m.count("engine", from);
        // the bonnet's back: the same rows a finger's width behind its skin, its hem turned up to it
        let from = self.m.tris(); let st = TRIM.on(2).when(2); let down = mul(up, -1.0);
        let mut line = vec![0.0f32, 0.028]; let l = b[0] - a[0]; line.extend(rows[1..n - 1].iter().map(|r| r[0] - a[0]).filter(|&x| x > 0.06 && x < l - 0.06)); line.extend([l - 0.028, l]);
        let (nv, half) = (line.len(), half - LIP); let long = of([b[0], b[2] - sink, 0.0]).0;
        // (a bonnet in its livery's own colours has no paint to take: its back is in primer, dark. 254 says so to the shader)
        let tone = if self.b.painted() { 255 } else { 254 };
        let mut at = vec![]; let mut ps: Vec<V> = vec![];
        for (j, x) in line.iter().enumerate() {
            let x = a[0] + x; let h = row(x).map_or(a[1], |r| r[1]) - 0.004; let hem = j == 0 || j == nv - 1;
            for z in [-h, -(h - 0.028).max(0.0), 0.0, (h - 0.028).max(0.0), h] {
                let edge = hem || z.abs() == h; let y = under(x, z).or(under(x, z * 0.985)).unwrap_or(row(x).map_or(a[2], |r| r[2]));
                ps.push([x, y - if edge { 0.0015 } else { 0.013 }, z]);
            }
        }
        // (let down wherever the skin dips under it between its places: the Mini's came through in the middle)
        for _ in 0..3 { for j in 0..nv - 1 { for i in 0..4 {
            let q = [5 * j + i, 5 * j + i + 1, 5 * j + i + 6, 5 * j + i + 5]; let c = q.map(|k| ps[k]); let mut over = 0.0f32;
            for u in 1..8 { for v in 1..8 { let (u, v) = (u as f32 / 8.0, v as f32 / 8.0); let p = lerp(lerp(c[0], c[1], u), lerp(c[3], c[2], u), v); if let Some(y) = under(p[0], p[2]) { over = over.max(p[1] - y + 0.004); } } }
            if over > 0.0 { for k in q { let (j, i) = (k / 5, k % 5); if j > 0 && j < nv - 1 && i > 0 && i < 4 { ps[k][1] -= over; } } }
        } } }
        for p in ps {
            let l = of(p).0; at.push(self.m.v(p, down, [0.5 - p[2] / (2.0 * half), (1.0 - l / long).clamp(0.001, 0.999)], st));
            let k = self.m.c.len() - 1; self.m.c[k] = [tone, cm(half), cm(long)];
        }
        for j in 0..nv - 1 { for i in 0..4 { let q = [at[5 * j + i], at[5 * j + i + 1], at[5 * j + i + 6], at[5 * j + i + 5]]; self.m.tri(q[0], q[2], q[1]); self.m.tri(q[0], q[3], q[2]); } }
        self.m.count("bonnet", from);
    }
}
/// a place `t` across the dash's picture (-1 to 1), on a dash whose column is at `a` where the picture's is at `c`
fn under(c: f32, a: f32, t: f32) -> f32 { if t < c { mix(-1.0, a, (t + 1.0) / (c + 1.0)) } else { mix(a, 1.0, (t - c) / (1.0 - c)) } }
/// a surface's form: rectangles (left, top, right, bottom, how far out, how soft their edges), added up
pub fn relief(f: &[(f32, f32, f32, f32, f32, f32)], u: f32, v: f32) -> f32 { f.iter().map(|q| q.4 * span(q.0, q.2, q.5, u) * span(q.1, q.3, q.5, v)).sum() }
