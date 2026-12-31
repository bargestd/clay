//! The kiosks down the middle of the walkways, where the real mall has them (docs/research/accra-mall/reports/real-place.md "Kiosks"): chest high on a dark
//! mat, a lit edge under the top, who it is on a beam or a post over it, goods on all sides and room for one to stand in the middle.
use super::*;

/// where each stands (east, north), the way it is long, and how long: make-up, phone cases, African Star, perfume, toys and books, speakers
pub const PLACES: [([f32; 2], f32, f32); 6] = [([34.6, 31.8], -56.3, 3.6), ([20.9, -5.4], 45.0, 3.4), ([27.6, -1.2], 45.0, 4.2), ([17.4, 4.6], 45.0, 3.0), ([-31.1, -34.05], -11.3, 4.2), ([24.0, 48.1], -56.3, 3.2)];
/// their names' boards (src/mall/boards.ts), their number added
pub const NAMES: f32 = 1100.0;
const HALF: f32 = 0.98; const TOP: f32 = 1.02; const DEEP: f32 = 0.46;
struct Look { body: C, fin: u8, top: C, lit: C, beam: bool }
const LOOKS: [Look; 6] = [
    Look { body: [38, 92, 70], fin: SLATS, top: [240, 238, 232], lit: [150, 255, 190], beam: true }, Look { body: [26, 40, 92], fin: SATIN, top: [226, 230, 238], lit: [120, 180, 255], beam: false },
    Look { body: [236, 236, 234], fin: GLOSS, top: [206, 172, 128], lit: [255, 240, 220], beam: true }, Look { body: [24, 22, 26], fin: GLOSS, top: [46, 40, 46], lit: [255, 214, 150], beam: false },
    Look { body: [244, 178, 48], fin: SATIN, top: [250, 240, 214], lit: [255, 236, 190], beam: true }, Look { body: [34, 34, 38], fin: SATIN, top: [58, 58, 62], lit: [255, 130, 60], beam: false }];

pub fn fit(u: &Unit, st: &Stock, k: usize, floor: impl Fn(f32, f32) -> f32) -> Fit {
    let (o, turn, long) = PLACES[k]; let a = turn.to_radians(); let s = Spot { o: [o[0], o[1], floor(o[0], o[1])], d: [a.cos(), a.sin()] }; let back = Spot { o: s.o, d: [-s.d[0], -s.d[1]] };
    let l = &LOOKS[k]; let mut q = Kit::new(u, st, k as u32 * 31 + 5); q.wood = l.body; q.fin = l.fin; q.back = l.top; if k == 0 || k == 3 { q.tints = &SCENTS; }
    let h = long * 0.5;
    // the mat, laid along the floor as it falls, with a thin edge
    {
        let (x, y) = (h + 0.25, HALF + 0.25); let on = |i: usize, j: usize, up: f32| { let p = s.at(x * (i as f32 / 4.0 - 1.0), y * (j as f32 / 3.0 - 1.0), 0.0); [p[0], p[1], floor(p[0], p[1]) + up] }; let c = [44, 43, 46];
        for i in 0..8 { for j in 0..6 { q.m.quad([on(i, j, 0.014), on(i + 1, j, 0.014), on(i + 1, j + 1, 0.014), on(i, j + 1, 0.014)], c, CARPET); } }
        for i in 0..8 { q.m.quad([on(i, 0, -0.01), on(i + 1, 0, -0.01), on(i + 1, 0, 0.014), on(i, 0, 0.014)], c, CARPET); q.m.quad([on(i + 1, 6, -0.01), on(i, 6, -0.01), on(i, 6, 0.014), on(i + 1, 6, 0.014)], c, CARPET); }
        for j in 0..6 { q.m.quad([on(8, j, -0.01), on(8, j + 1, -0.01), on(8, j + 1, 0.014), on(8, j, 0.014)], c, CARPET); q.m.quad([on(0, j + 1, -0.01), on(0, j, -0.01), on(0, j, 0.014), on(0, j + 1, 0.014)], c, CARPET); }
    }
    // a counter round a gap: both long sides, one end; the other end is a flap
    let run = |q: &mut Kit, p: &Spot, x: f32, y: f32, w: f32, d: f32| {
        q.b(p, x, y, -0.12, w - 0.08, d - 0.08, 0.24, DARK, SATIN); q.b(p, x, y, 0.12, w, d, TOP - 0.19, l.body, l.fin); q.b(p, x, y, TOP - 0.07, w - 0.03, d - 0.03, 0.03, l.lit, LAMP); q.b(p, x, y, TOP - 0.04, w + 0.03, d + 0.03, 0.04, l.top, if k == 2 || k == 4 { WOOD } else { GLOSS });
    };
    for p in [s, back] { run(&mut q, &p, 0.0, HALF - DEEP * 0.5, long, DEEP); }
    let gap = (HALF - DEEP) * 2.0; run(&mut q, &s, h - DEEP * 0.5, 0.0, DEEP, gap - 0.04); q.b(&s, -h + 0.16, 0.0, TOP - 0.04, 0.3, gap - 0.04, 0.035, l.top, GLOSS);
    q.f.stop(&s, 0.0, 0.0, long + 0.06, HALF * 2.0 + 0.06);
    // the till at the flap
    st.thing(&mut q.f, &back, stock::MONITOR_OFFICE, h - 0.32, HALF - 0.3, TOP, PI, 0.62, stock::shows(1)); { let p = back.at(h - 0.62, HALF + 0.6, 0.0); q.f.pays.push(p); } q.b(&back, h - 0.62, HALF - 0.16, TOP, 0.08, 0.15, 0.03, [26, 26, 28], SATIN);
    // who it is
    if l.beam {
        let w = (long - 0.5).min(3.0); for e in [-1.0f32, 1.0] { q.b(&s, e * (h - 0.07), 0.0, 0.0, 0.08, 0.08, 2.285, DARK, SATIN); }
        q.b(&s, 0.0, 0.0, 2.3, long - 0.06, 0.3, 0.6, l.body, SATIN); for z in [2.285f32, 2.9] { q.b(&s, 0.0, 0.0, z, long - 0.02, 0.34, 0.02, l.lit, LAMP); }
        for p in [s, back] { let t = w.min(2.08); q.b(&p, 0.0, 0.152, 2.6 - t * 0.125 - 0.02, t + 0.05, 0.02, t * 0.25 + 0.04, DARK, SATIN); q.sign(&p, 0.0, 0.166, 2.6, t, t * 0.25, NAMES + k as f32); }
    } else {
        q.b(&s, 0.0, 0.0, 0.0, 0.62, 0.36, 2.55, l.body, l.fin); q.b(&s, 0.0, 0.0, 2.55, 0.66, 0.4, 0.03, l.lit, LAMP); q.b(&s, 0.0, 0.0, 1.86, 1.76, 0.42, 0.5, DARK, SATIN); q.b(&s, 0.0, 0.0, 1.845, 1.76, 0.42, 0.015, l.lit, LAMP);
        for p in [s, back] { q.sign(&p, 0.0, 0.216, 2.115, 1.68, 0.42, NAMES + k as f32); }
    }
    // the goods: a run along each long side, facing out
    let clear = h - 0.16; let y0 = HALF - 0.1;
    for (side, p) in [s, back].into_iter().enumerate() {
        // (the till has its end of the second side)
        let (x0, x1) = (-clear, if side == 1 { clear - 0.72 } else { clear }); let w = x1 - x0; let n = (w / 0.6) as i32; let each = w / n as f32;
        for i in 0..n {
            let x = x0 + (i as f32 + 0.5) * each;
            match k {
                0 | 3 => { let d = if k == 0 { stock::MAKEUP } else { stock::PERFUME };
                    if i % 3 == 1 { if k == 0 { q.put(TESTER, &p, x, y0 - 0.1, TOP, 0.0, 1.15, OWN_NONE); q.put(TESTER, &p, x, y0 - 0.26, TOP, 0.0, 1.15, OWN_NONE); } else { for j in 0..8 { let c = q.tint(); q.put(SCENT, &p, x + ((j % 4) as f32 - 1.5) * 0.12, y0 - 0.06 - (j / 4) as f32 * 0.15, TOP, 0.0, 1.0, c); } } }
                    // (three steps of glass, each full)
                    else { for j in 0..3 { let (y, z) = (y0 - j as f32 * 0.115, TOP + j as f32 * 0.13); if j > 0 { q.b(&p, x, y - 0.055, TOP, each - 0.06, 0.105, z - TOP, l.top, GLOSS); } let i = st.pick(d, &mut q.r); st.row(&mut q.f, &p, x, y, z, i, [each - 0.1, 0.24, 0.1], 7, 0.0, &mut q.r); } } }
                1 => {
                    // a board of hooks standing on the counter, cases three deep
                    q.b(&p, x, y0 - 0.3, TOP, each - 0.05, 0.03, 0.72, l.top, SATIN); let hooks = ((each - 0.08) / 0.135) as i32;
                    for j in 0..3 { let z = TOP + 0.03 + j as f32 * 0.225; let run = st.pick(stock::HANG, &mut q.r); for c in 0..hooks { let g = if q.r.f() < 0.3 { st.pick(stock::HANG, &mut q.r) } else { run }; let hx = x + (c as f32 - (hooks - 1) as f32 * 0.5) * 0.135; let hh = st.items[g].h.min(0.2); q.b(&p, hx, y0 - 0.2, z + hh - 0.012, 0.004, 0.17, 0.004, STEEL, METAL); st.row(&mut q.f, &p, hx, y0 - 0.14, z, g, [0.05, 0.22, 0.12], 1, 0.0, &mut q.r); } }
                }
                2 => {
                    if i % 2 == 0 { q.b(&p, x, y0 - 0.13, TOP, each - 0.1, 0.24, 0.012, [24, 24, 26], GLOSS); for e in [-0.13f32, 0.13] { let c = q.r.of(&CASES_ON); st.thing(&mut q.f, &p, stock::PHONE, x + e, y0 - 0.1, TOP + 0.012, 0.0, 1.0, c); } }
                    else { let c = [(q.r.f() * 255.0) as u8, (q.r.f() * 255.0) as u8, 128]; st.thing(&mut q.f, &p, stock::LAPTOP, x, y0 - 0.14, TOP, 0.0, 1.0, c); }
                }
                4 => {
                    // toys on the counter's shelves, books and bears on its top
                    let z = TOP; if i % 3 == 2 { let c = q.r.of(&[[176u8, 118, 64], [214, 180, 128], [120, 78, 48]]); let t = (q.r.f() - 0.5) * 0.5; q.put(BEAR, &p, x, y0 - 0.16, z, t, 1.0, c); }
                    else { for j in 0..2 { let (y, zz) = (y0 - j as f32 * 0.16, z + j as f32 * 0.2); if j > 0 { q.b(&p, x, y - 0.07, z, each - 0.05, 0.15, zz - z, l.body, SATIN); } let g = st.pick(if i % 2 == 0 { stock::BOOKS } else { stock::TOYS }, &mut q.r); st.row(&mut q.f, &p, x, y, zz, g, [each - 0.08, 0.3, 0.14], 5, 0.0, &mut q.r); } }
                }
                _ => {
                    // a speaker lying along the counter, or standing; its box behind
                    let c = q.r.of(&[[206u8, 44, 40], [28, 88, 160], [34, 34, 38], [40, 130, 96], [232, 150, 40], [226, 226, 224]]);
                    if i % 2 == 0 { barrel(&mut q.m, &p, x, y0 - 0.14, TOP, 0.105, 0.42, c); } else { stood(&mut q.m, &p, x - 0.13, y0 - 0.12, TOP, 0.062, 0.2, c); stood(&mut q.m, &p, x + 0.1, y0 - 0.14, TOP, 0.095, 0.31, [40, 40, 44]); }
                    let g = st.pick(stock::BOXES, &mut q.r); st.row(&mut q.f, &p, x, y0 - 0.3, TOP, g, [each - 0.06, 0.3, 0.1], 3, 0.0, &mut q.r);
                }
            }
        }
    }
    // the end one comes to: a case, or the biggest thing they have
    let e = Spot { o: s.at(h, 0.0, 0.0), d: [s.d[1], -s.d[0]] };
    match k { 3 => { let c = q.tint(); q.put(SCENT, &e, 0.0, -0.22, TOP, 0.0, 3.2, c); } 4 => { q.put(BEAR, &e, 0.0, -0.24, TOP, 0.0, 1.7, [176, 118, 64]); } 5 => { stood(&mut q.m, &e, 0.0, -0.22, TOP, 0.16, 0.5, [206, 44, 40]); } _ => {} }
    let m = std::mem::take(&mut q.m); q.f.room = m; q.f
}
const OWN_NONE: C = [0, 0, 0]; const CASES_ON: [C; 5] = [[74, 140, 206], [34, 36, 40], [236, 236, 232], [196, 60, 54], [228, 178, 70]];
/// a speaker on its side: the cloth, two rubber ends, a ring of light at each
fn barrel(m: &mut Mesh, s: &Spot, x: f32, y: f32, z: f32, r: f32, long: f32, c: C) {
    let e = long * 0.5; let at = |d: f32| s.at(x + d, y, z + r + 0.012);
    wares::tube(m, &[at(-e), at(e)], &[r], 24, c, CLOTH); for k in [-1.0f32, 1.0] { wares::tube(m, &[at(k * e), at(k * (e + 0.03))], &[r + 0.004], 24, [24, 24, 26], SATIN); wares::tube(m, &[at(k * (e + 0.03)), at(k * (e + 0.034))], &[r * 0.86], 24, [255, 120, 70], LAMP); wares::tube(m, &[at(k * (e + 0.034)), at(k * (e + 0.038))], &[r * 0.78], 24, [30, 30, 32], SATIN); s.boxed(m, x + k * e * 0.6, y, z, 0.05, r * 1.1, 0.03, [24, 24, 26], SATIN); }
}
fn stood(m: &mut Mesh, s: &Spot, x: f32, y: f32, z: f32, r: f32, h: f32, c: C) { let at = |d: f32| s.at(x, y, z + d); wares::tube(m, &[at(0.0), at(0.02)], &[r], 24, [24, 24, 26], SATIN); wares::tube(m, &[at(0.02), at(h - 0.02)], &[r * 0.98], 24, c, CLOTH); wares::tube(m, &[at(h - 0.02), at(h)], &[r], 24, [24, 24, 26], SATIN); wares::tube(m, &[at(h), at(h + 0.003)], &[r * 0.7], 24, [255, 130, 80], LAMP); }
