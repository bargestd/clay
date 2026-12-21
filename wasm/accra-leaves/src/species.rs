//! Each plant's leaf: its size, outline, weight and how its colour goes from green to rot.
//! Sizes follow docs/research/trees/04-accra-species.md. `fresh` and `dry` (kg a square metre) are working values, not weighed.
pub const NS: usize = 8;
pub const STAGES: usize = 5;
pub struct Species {
    /// length and width (m) of its two shapes; the second is a whole compound leaf where it has one
    pub size: [(f32, f32); 2],
    pub alt: f32,
    pub compound: u8, // 0 a simple leaf, 1 pinnate, 2 bipinnate
    /// outline: where it is broadest (0 stalk, 1 tip) and how pointed
    pub peak: f32, pub point: f32, pub sickle: f32, pub tooth: f32, pub wave: f32, pub veins: f32,
    pub fresh: f32, pub dry: f32, pub curl: f32, pub gloss: f32,
    /// green, turning, its other turning colour, dry, crisp, rotten (sRGB)
    pub col: [u32; 6],
}
pub const SPECIES: [Species; NS] = [
    // neem
    Species { size: [(0.078, 0.028), (0.27, 0.16)], alt: 0.2, compound: 1, peak: 0.4, point: 1.7, sickle: 0.22, tooth: 0.12, wave: 0.0, veins: 11.0, fresh: 0.16, dry: 0.065, curl: 0.45, gloss: 0.45,
        col: [0x4c7a2c, 0xc8b440, 0x9a9a38, 0xa88a4c, 0x735632, 0x2d2118] },
    // mango
    Species { size: [(0.205, 0.053), (0.16, 0.046)], alt: 0.4, compound: 0, peak: 0.46, point: 1.35, sickle: 0.04, tooth: 0.0, wave: 0.07, veins: 17.0, fresh: 0.28, dry: 0.12, curl: 0.6, gloss: 0.6,
        col: [0x345f27, 0xae9236, 0x9c6a30, 0x8c6543, 0x5c412c, 0x2a1c14] },
    // Indian almond
    Species { size: [(0.225, 0.126), (0.17, 0.102)], alt: 0.4, compound: 0, peak: 0.66, point: 1.2, sickle: 0.02, tooth: 0.0, wave: 0.03, veins: 8.0, fresh: 0.30, dry: 0.12, curl: 0.55, gloss: 0.7,
        col: [0x37612b, 0x98281c, 0xb8752c, 0x743426, 0x573828, 0x291a15] },
    // Senegal mahogany
    Species { size: [(0.10, 0.043), (0.25, 0.21)], alt: 0.16, compound: 1, peak: 0.5, point: 1.05, sickle: 0.03, tooth: 0.0, wave: 0.02, veins: 9.0, fresh: 0.22, dry: 0.09, curl: 0.4, gloss: 0.55,
        col: [0x6a8f45, 0xb7a647, 0xa4783a, 0x99683c, 0x684529, 0x2b1e16] },
    // mast tree
    Species { size: [(0.18, 0.037), (0.15, 0.034)], alt: 0.4, compound: 0, peak: 0.3, point: 1.6, sickle: 0.03, tooth: 0.0, wave: 0.16, veins: 20.0, fresh: 0.20, dry: 0.08, curl: 0.5, gloss: 0.65,
        col: [0x3f7d2e, 0xd2bd48, 0xb0a03c, 0xb1935a, 0x7a5c38, 0x2f2319] },
    // flamboyant
    Species { size: [(0.085, 0.024), (0.34, 0.21)], alt: 0.25, compound: 2, peak: 0.5, point: 0.6, sickle: 0.0, tooth: 0.0, wave: 0.0, veins: 1.0, fresh: 0.12, dry: 0.045, curl: 0.25, gloss: 0.25,
        col: [0x6f9c3f, 0xd9c455, 0xbfb04a, 0xbda468, 0x80663f, 0x33271b] },
    // fig
    Species { size: [(0.105, 0.052), (0.085, 0.045)], alt: 0.4, compound: 0, peak: 0.48, point: 1.1, sickle: 0.02, tooth: 0.0, wave: 0.03, veins: 13.0, fresh: 0.27, dry: 0.11, curl: 0.4, gloss: 0.8,
        col: [0x3b6b2c, 0xd9b630, 0xc7a23a, 0xa67c42, 0x6b4c2c, 0x2c2017] },
    // bougainvillea: the papery bracts
    Species { size: [(0.040, 0.030), (0.046, 0.034)], alt: 0.4, compound: 0, peak: 0.42, point: 1.0, sickle: 0.0, tooth: 0.0, wave: 0.05, veins: 5.0, fresh: 0.05, dry: 0.03, curl: 0.35, gloss: 0.2,
        col: [0xc22f7e, 0xd0579a, 0xb8407f, 0xd9a0ae, 0xb99b7e, 0x3a2a22] },
];
impl Species {
    /// kg a square metre at a stage (0 green .. 4 rotten and sodden)
    pub fn weight(&self, stage: usize) -> f32 {
        match stage { 0 => self.fresh, 1 => self.fresh * 0.62 + self.dry * 0.38, 2 => self.dry, 3 => self.dry * 0.88, _ => self.dry * 2.3 }
    }
    pub fn curl_at(&self, stage: usize) -> f32 {
        match stage { 0 => self.curl * 0.16, 1 => self.curl * 0.4, 2 => self.curl, 3 => self.curl * 1.35, _ => 0.05 }
    }
}
/// The air speed (m/s, at the leaf) that moves a leaf lying on the ground: drag and lift against its weight times the
/// friction, the weight raised by how it sticks when wet. 0.5 rho u^2 C = weight mu
pub fn threshold(weight: f32, curl: f32, wet: f32, stage: usize) -> f32 {
    let c = 0.15 + 0.62 * curl;
    let stick = 1.0 + 5.0 * wet + if stage == 4 { 9.0 } else { 0.0 };
    (2.0 * weight * (1.0 + 0.5 * wet) * 9.81 * 0.55 * stick / (1.2 * c)).sqrt()
}
