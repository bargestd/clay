//! What is heard of the jets, and how loud (src/airport/jetSounds.ts plays it): five recordings that go on for as long as the jet does, each with how loud, how fast it is played and what is cut off above (Hz). Worked out a
//! frame from the flight's own numbers; nothing while no engine runs near. By ear and by these: a jet's roar goes with about the sixth power of its thrust's speed, so 50 dB from idle to full at the nozzle, which
//! no loudspeaker has: 18 dB here. Half as loud twice as far off, and the air takes the high part away first (about 5 dB a kilometre at 1 kHz, 40 at 8).
pub const GOING: usize = 5; /* hum: the flight deck's air and fans; turbine: the fans' whine from outside; roar: behind them; wheels: the runway under them; push: the roar as the cabin has it */
pub const EACH: usize = 3;
pub struct Now { pub inside: bool, /** the engines, 0 idle to 1 full; below 0: not turning */ pub engine: f32, /** m/s */ pub speed: f32, pub rolls: bool, /** from the ear to the engines (m) */ pub far: f32, /** of the way from the engines to the ear, how much lies to the front: 1 ahead of the nose, -1 behind */ pub ahead: f32, /** how fast they come nearer (m/s) */ pub nears: f32 }
pub fn mix(n: &Now) -> [f32; GOING * EACH] {
    let mut o = [0.0f32; GOING * EACH]; let mut put = |k: usize, loud: f32, fast: f32, cut: f32| { o[k * EACH] = loud.clamp(0.0, 1.0); o[k * EACH + 1] = fast.clamp(0.4, 2.0); o[k * EACH + 2] = cut.clamp(200.0, 16_000.0); };
    let runs = n.engine >= 0.0; let e = n.engine.clamp(0.0, 1.0); let air = (n.speed / 120.0).clamp(0.0, 1.4);
    let roll = if n.rolls { (n.speed / 70.0).clamp(0.0, 1.0) } else { 0.0 };
    if n.inside {
        put(0, if runs { 0.34 + 0.30 * air * air + 0.16 * e } else { 0.0 }, 0.94 + 0.10 * e + 0.05 * air, 16_000.0);
        put(1, if runs { 0.05 + 0.06 * e } else { 0.0 }, 0.78 + 0.55 * e, 1_400.0);
        put(4, if runs { 0.9 * e * e } else { 0.0 }, 0.85 + 0.2 * e, 16_000.0);
        put(3, 0.75 * roll.powf(0.8), 0.7 + 0.5 * roll, 1_800.0);
    } else if runs {
        let near = 30.0 / n.far.max(30.0); let cut = 16_000.0 / (1.0 + n.far / 260.0); let pitch = 343.0 / (343.0 - n.nears.clamp(-200.0, 200.0));
        let (front, back) = (0.55 + 0.45 * n.ahead, 0.62 - 0.38 * n.ahead); let strong = 10f32.powf((e - 1.0) * 18.0 / 20.0);
        put(1, near * front * (0.35 + 0.45 * e), (0.78 + 0.55 * e) * pitch, cut);
        put(2, near.sqrt() * near.sqrt().sqrt() * back * strong, (0.85 + 0.2 * e) * pitch, cut);
        put(3, near * 0.3 * roll, (0.7 + 0.5 * roll) * pitch, cut);
    }
    o
}
/// what it remembers between two frames: how far the engines have run up (0 off, 1 running), how far off they were
#[derive(Default)]
pub struct Ear { pub up: f32, far: f32, pub o: [f32; GOING * EACH + 2] }
impl Ear {
    /// `m`: the jet as three has it; `ear`: where it is heard from, and the way to its right. Written: the five, then how far to the right the engines are (-1 to 1) and how far off (m)
    pub fn hear(&mut self, m: &[f32; 16], ear: [f32; 3], right: [f32; 3], inside: bool, runs: bool, out: &[f32], dt: f32) {
        // (up in about 8 s, as the recording of their starting is; down in 5)
        self.up = if runs { (self.up + dt / 8.0).min(1.0) } else { (self.up - dt / 5.0).max(0.0) };
        let at = [0, 1, 2].map(|k| m[8 + k] * -29.0 + m[4 + k] * 2.6 + m[12 + k]); let d = [0, 1, 2].map(|k| ear[k] - at[k]); let far = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt().max(0.1);
        // (a cut from one view to another is no movement)
        let nears = if dt > 1e-4 && (self.far - far).abs() < 400.0 * dt { (self.far - far) / dt } else { 0.0 }; self.far = far;
        let n = Now { inside, engine: if self.up > 0.0 { ((out[crate::fly::out::ENGINE] - 0.22) / 0.78).max(0.0) } else { -1.0 }, speed: out[crate::fly::out::SPEED], rolls: out[crate::fly::out::WHEELS] > 0.5, far, ahead: (d[0] * m[8] + d[1] * m[9] + d[2] * m[10]) / far, nears };
        let mut o = mix(&n); for k in [0, 1, 2, 4] { o[k * EACH] *= self.up * self.up; o[k * EACH + 1] *= 0.55 + 0.45 * self.up; }
        // (its own small engine feeds the cabin's air on the stand)
        if inside { o[0] = o[0].max(0.16); o[1] = o[1].max(0.9); o[2] = 16_000.0; }
        self.o[..GOING * EACH].copy_from_slice(&o); self.o[GOING * EACH] = if inside { 0.0 } else { -(d[0] * right[0] + d[1] * right[1] + d[2] * right[2]) / far }; self.o[GOING * EACH + 1] = far;
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn at(inside: bool, engine: f32, far: f32, ahead: f32, nears: f32) -> [f32; GOING * EACH] { mix(&Now { inside, engine, speed: 60.0, rolls: true, far, ahead, nears }) }
    #[test]
    fn heard_as_it_should_be() {
        assert!(at(false, -1.0, 40.0, 1.0, 0.0).iter().step_by(EACH).all(|g| *g == 0.0), "a cold jet is silent");
        let (near, off) = (at(false, 1.0, 50.0, -1.0, 0.0), at(false, 1.0, 1500.0, -1.0, 0.0)); assert!(near[6] > 5.0 * off[6] && off[6] > 0.01 && off[8] < 3000.0 && near[8] > 12_000.0);
        assert!(at(false, 0.0, 50.0, 1.0, 0.0)[3] > at(false, 0.0, 50.0, -1.0, 0.0)[3], "the whine is ahead"); assert!(at(false, 1.0, 50.0, -1.0, 0.0)[6] > at(false, 1.0, 50.0, 1.0, 0.0)[6], "the roar behind");
        assert!(at(false, 1.0, 50.0, 0.0, 80.0)[4] > at(false, 1.0, 50.0, 0.0, -80.0)[4], "higher coming than going");
        for i in [false, true] { for e in [-1.0, 0.0, 0.5, 1.0] { for f in [0.0, 30.0, 9000.0] { let m = at(i, e, f, 0.3, 300.0); assert!(m.iter().all(|v| v.is_finite()) && m.iter().step_by(EACH).all(|g| (0.0..=1.0).contains(g))); } } }
    }
    #[test]
    fn runs_up_and_down() {
        let mut e = Ear::default(); let mut m = [0.0f32; 16]; m[0] = 1.0; m[5] = 1.0; m[10] = 1.0; m[15] = 1.0; let mut out = [0.0f32; crate::fly::out::N]; out[crate::fly::out::ENGINE] = 0.22;
        e.hear(&m, [40.0, 2.0, -29.0], [1.0, 0.0, 0.0], false, false, &out, 0.1); assert!(e.o[3] == 0.0 && e.o[15] < -0.9, "to the left of who looks along with it on its left");
        for _ in 0..100 { e.hear(&m, [40.0, 2.0, -29.0], [1.0, 0.0, 0.0], false, true, &out, 0.1); } assert!(e.up == 1.0 && e.o[3] > 0.1);
        for _ in 0..60 { e.hear(&m, [0.0, 3.0, -2.0], [1.0, 0.0, 0.0], true, false, &out, 0.1); } assert!(e.o[3] == 0.0 && e.o[0] == 0.16);
    }
}
