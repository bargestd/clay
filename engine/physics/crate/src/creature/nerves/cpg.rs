// The spinal rhythm generators (central pattern generators): the rhythms of flailing arms, pedalling legs, kicking and
// writhing come from oscillators in the spinal cord, not from a decision each moment (Reil and Massey's CPGs). Here a
// network of coupled phase oscillators with amplitude dynamics, Ijspeert's (2008) form: each oscillator's phase runs
// at its frequency and is pulled towards its neighbours' phases plus a set lag; its amplitude settles smoothly on the
// one asked, so a rhythm starts, stops or speeds up without a jerk. A little noise in the frequency gives writhing its
// irregularity.
//
// Oscillators: 0 left arm, 1 right arm, 2 left leg, 3 right leg, 4 trunk, 5 neck.
pub const N: usize = 6;

#[derive(Clone)]
pub struct Cpg {
    pub phase: [f32; N],
    pub amp: [f32; N],
    amp_vel: [f32; N],
    /// what each oscillator is asked for: amplitude (0..1) and frequency (Hz)
    pub want_amp: [f32; N],
    pub freq: [f32; N],
    /// the phase each oscillator keeps from oscillator 0 (radians)
    pub lag: [f32; N],
    /// how strongly the phases pull together (1/s), and the noise in frequency (share of it)
    pub coupling: f32,
    pub noise: f32,
    seed: u32,
}

impl Cpg {
    pub fn new(seed: u32) -> Cpg {
        Cpg { phase: [0.0; N], amp: [0.0; N], amp_vel: [0.0; N], want_amp: [0.0; N], freq: [1.0; N], lag: [0.0; N], coupling: 4.0, noise: 0.0, seed: seed | 1 }
    }

    fn rand(&mut self) -> f32 {
        // xorshift: the same creature writhes the same way
        let mut x = self.seed;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.seed = x;
        (x as f32 / u32::MAX as f32) * 2.0 - 1.0
    }

    /// Asks every oscillator for an amplitude and a frequency, with lags from oscillator 0.
    pub fn set(&mut self, amp: [f32; N], freq: f32, lag: [f32; N], noise: f32) {
        self.want_amp = amp;
        self.freq = [freq; N];
        self.lag = lag;
        self.noise = noise;
    }

    pub fn quiet(&mut self) {
        self.want_amp = [0.0; N];
    }

    pub fn step(&mut self, dt: f32) {
        let tau = std::f32::consts::TAU;
        let ph = self.phase;
        for i in 0..N {
            let mut d = tau * self.freq[i] * (1.0 + self.noise * self.rand());
            for j in 0..N {
                if j != i && self.want_amp[j] > 0.0 && self.want_amp[i] > 0.0 {
                    // pulled towards j's phase plus the lag between them
                    let want = (self.lag[i] - self.lag[j]) + ph[j];
                    d += self.coupling * (want - ph[i]).sin() / N as f32;
                }
            }
            self.phase[i] = (ph[i] + d * dt) % tau;
            // amplitude: a critically damped approach (Ijspeert's second-order amplitude dynamics)
            let a = 12.0;
            let acc = a * (a / 4.0 * (self.want_amp[i] - self.amp[i]) - self.amp_vel[i]);
            self.amp_vel[i] += acc * dt;
            self.amp[i] = (self.amp[i] + self.amp_vel[i] * dt).max(0.0);
        }
    }

    #[inline]
    pub fn cos(&self, i: usize) -> f32 {
        self.amp[i] * self.phase[i].cos()
    }
    #[inline]
    pub fn sin(&self, i: usize) -> f32 {
        self.amp[i] * self.phase[i].sin()
    }
    pub fn active(&self) -> bool {
        self.amp.iter().any(|&a| a > 0.01)
    }
}
