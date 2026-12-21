//! Ten minutes of wind and traffic, then gales: nothing may run away, and the leaf count stays under its cap.
use accra_leaves::sim::*;
fn main() { let mut s = Sim::new(); s.pr.fall = 12.0; s.pr.wind = 2.5; s.seed(3); let m = |s: &Sim| (s.core.iter().sum::<f32>() * 2.5, s.lit.iter().sum::<f32>() * 2.5, s.core.iter().zip(&s.lit).map(|(a, b)| a + b).fold(0.0f32, f32::max));
    println!("start litres core {:.0} loose {:.0} deepest {:.2} m", m(&s).0, m(&s).1, m(&s).2); let mut mx = 0.0f64;
    for t in 0..36000 { if t % 420 == 0 { s.send(t / 420 % 4, 55.0 / 3.6, if t % 840 == 0 { 1.0 } else { -1.0 }, 14.0); } if t % 900 == 450 { s.focus(-(((t / 900) % 14) as f32) * 10.0); } if t == 30000 { s.pr.wind = 9.0; } let c = std::time::Instant::now(); s.step(1.0 / 60.0); mx = mx.max(c.elapsed().as_secs_f64());
        if t % 6000 == 5999 { let q = m(&s); let bad = s.l.iter().filter(|l| l.st != St::Free && !(l.p.x.is_finite() && l.p.y.is_finite() && l.q.0.is_finite() && l.p.y > -0.05 && l.p.y < 9.1)).count(); println!("{} min: rest {} air {} core {:.0} loose {:.0} deepest {:.2} bad {} worst step {:.1} ms", (t + 1) / 3600, s.nrest, s.nair, q.0, q.1, q.2, bad, mx * 1000.0); } } }
