//! A species: its architecture (Hallé and Oldeman's models, reduced to numbers), its crown, its twig and its bark.
//! Sizes are metres at scale 1; the placement scales the whole tree (pipeline/accra_pipeline/vegetation.py BASE_R is
//! each model's crown radius at scale 1, so a species keeps the crown radius of the model it replaces).

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Arch {
    /** decurrent: the trunk forks into a few limbs that fork again (neem, mahogany, mango) */
    Fork,
    /** a short trunk, limbs arching out to a wide flat crown (flamboyant, rain tree) */
    Umbrella,
    /** one leader to the top, short drooping side branches all the way up (casuarina) */
    Leader,
    /** one leader, branches out level in tiers that fork again into flat sprays (Indian almond, ceiba) */
    Tiers,
    /** a palm: one unbranched stem and a crown of fronds (palm.rs). `limbs` the fronds, `limb_len` their length,
     *  `card` a leaflet's length (the frond's half width), `droop` how far a frond arches over, `trunk_h` the stem */
    Palm,
}

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Twig { Neem, Khaya, Flamboyant, Mango, Casuarina, Almond, Ceiba, RainTree, Orange, Masquerade, Coconut, RoyalPalm }

#[derive(Clone, Copy, Debug)]
pub struct Species {
    /** the model's name in the game (src/veg/species.ts VEG_MODELS) */
    pub key: &'static str,
    /** the tree it is */
    pub common: &'static str,
    pub seed: u64,
    pub arch: Arch,
    pub height: f32,
    /** clear trunk to the first fork or the crown's base */
    pub trunk_h: f32,
    /** the trunk's radius at breast height */
    pub trunk_r: f32,
    pub lean: f32,
    /** limbs at the fork, their angle from upright (rad) and length */
    pub limbs: usize,
    pub limb_angle: f32,
    pub limb_len: f32,
    /** how many times limbs fork again, and into how many */
    pub forks: usize,
    pub fork_n: usize,
    pub fork_angle: f32,
    pub gnarl: f32,
    /** the crown: its radius (x z), half height, the height of its centre */
    pub crown_r: f32,
    pub crown_hh: f32,
    pub crown_y: f32,
    /** pull upward (+) or down (-) of the fine shoots (a leader's side branches hang where it is under 0) */
    pub tropism: f32,
    /** twig card: its kind, size (m), how much its shoot hangs */
    pub twig: Twig,
    pub card: f32,
    pub droop: f32,
    /** most twig cards */
    pub cards: usize,
    /** the root flare: how much wider at the ground, over what height; lobes round the foot */
    pub flare: f32,
    pub flare_h: f32,
    pub foot_lobes: u32,
    pub foot_amp: f32,
    /** bark layer (in the order the bark painter writes them) */
    pub bark: u32,
}

pub fn all() -> Vec<Species> {
    use std::f32::consts::PI;
    let d = |a: f32| a * PI / 180.0;
    vec![
        // neem (Azadirachta indica): Accra's commonest street tree; a short trunk forking into a few ascending limbs,
        // a rounded open crown of lobes, its pinnate leaves crowded at the shoot tips
        Species { key: "street", common: "neem", seed: 11, arch: Arch::Fork, height: 10.6, trunk_h: 2.6, trunk_r: 0.2, lean: 0.06,
            limbs: 3, limb_angle: d(34.0), limb_len: 3.0, forks: 2, fork_n: 2, fork_angle: d(30.0), gnarl: 0.28,
            crown_r: 4.4, crown_hh: 3.4, crown_y: 6.9, tropism: 0.25,
            twig: Twig::Neem, card: 1.05, droop: 0.15, cards: 300, flare: 0.5, flare_h: 0.5, foot_lobes: 5, foot_amp: 0.12, bark: 0 },
        // African mahogany (Khaya senegalensis): the big shade tree of the avenues and campuses; a tall clear trunk,
        // heavy spreading limbs, a broad dark crown
        Species { key: "park", common: "khaya", seed: 23, arch: Arch::Fork, height: 16.2, trunk_h: 4.4, trunk_r: 0.42, lean: 0.04,
            limbs: 4, limb_angle: d(42.0), limb_len: 4.6, forks: 2, fork_n: 2, fork_angle: d(32.0), gnarl: 0.24,
            crown_r: 6.6, crown_hh: 4.6, crown_y: 10.6, tropism: 0.15,
            twig: Twig::Khaya, card: 1.45, droop: 0.1, cards: 340, flare: 0.9, flare_h: 0.8, foot_lobes: 6, foot_amp: 0.22, bark: 1 },
        // flamboyant (Delonix regia): an umbrella; a short trunk, limbs arching out level, a wide flat crown of fern-like
        // bipinnate leaves
        Species { key: "elm", common: "flamboyant", seed: 37, arch: Arch::Umbrella, height: 12.5, trunk_h: 3.0, trunk_r: 0.36, lean: 0.05,
            limbs: 5, limb_angle: d(55.0), limb_len: 3.4, forks: 2, fork_n: 2, fork_angle: d(28.0), gnarl: 0.22,
            crown_r: 7.2, crown_hh: 2.8, crown_y: 8.8, tropism: 0.05,
            twig: Twig::Flamboyant, card: 1.5, droop: 0.05, cards: 340, flare: 1.0, flare_h: 0.7, foot_lobes: 5, foot_amp: 0.3, bark: 2 },
        // mango (Mangifera indica): the compound tree; a short thick trunk, many limbs, a dense dark dome down low
        Species { key: "small", common: "mango", seed: 41, arch: Arch::Fork, height: 7.6, trunk_h: 1.4, trunk_r: 0.22, lean: 0.05,
            limbs: 4, limb_angle: d(44.0), limb_len: 2.0, forks: 2, fork_n: 2, fork_angle: d(34.0), gnarl: 0.32,
            crown_r: 3.8, crown_hh: 2.7, crown_y: 4.75, tropism: 0.1,
            twig: Twig::Mango, card: 0.85, droop: 0.3, cards: 300, flare: 0.6, flare_h: 0.45, foot_lobes: 4, foot_amp: 0.14, bark: 3 },
        // casuarina (Casuarina equisetifolia): by the sea; one leader, short side branches all the way up, grey-green
        // hanging strands
        Species { key: "conifer", common: "casuarina", seed: 53, arch: Arch::Leader, height: 14.3, trunk_h: 2.2, trunk_r: 0.22, lean: 0.08,
            limbs: 26, limb_angle: d(68.0), limb_len: 3.6, forks: 1, fork_n: 2, fork_angle: d(30.0), gnarl: 0.2,
            crown_r: 4.2, crown_hh: 6.0, crown_y: 8.2, tropism: -0.12,
            twig: Twig::Casuarina, card: 1.1, droop: 0.55, cards: 300, flare: 0.4, flare_h: 0.5, foot_lobes: 4, foot_amp: 0.1, bark: 4 },
        // --- the second tree of each slot (src/veg/species.ts VEG_MODELS street2 ... conifer2), dealt by place
        // Indian almond (Terminalia catappa): the compound and roadside shade tree; one leader, branches out level in
        // tiers (a pagoda), big leaves in rosettes at the branch ends, a few red
        Species { key: "street2", common: "Indian almond", seed: 61, arch: Arch::Tiers, height: 10.8, trunk_h: 2.0, trunk_r: 0.21, lean: 0.05,
            limbs: 8, limb_angle: d(82.0), limb_len: 3.6, forks: 1, fork_n: 2, fork_angle: d(30.0), gnarl: 0.2,
            crown_r: 5.2, crown_hh: 4.3, crown_y: 6.4, tropism: 0.08,
            twig: Twig::Almond, card: 1.2, droop: 0.05, cards: 260, flare: 0.5, flare_h: 0.5, foot_lobes: 5, foot_amp: 0.12, bark: 5 },
        // ceiba (Ceiba pentandra, onyina): a tall straight grey trunk, branches out in whorls, hand-shaped leaves; its
        // buttresses come with the bases (phase 8)
        Species { key: "park2", common: "ceiba", seed: 67, arch: Arch::Tiers, height: 16.8, trunk_h: 6.0, trunk_r: 0.45, lean: 0.03,
            limbs: 9, limb_angle: d(80.0), limb_len: 5.2, forks: 1, fork_n: 2, fork_angle: d(30.0), gnarl: 0.18,
            crown_r: 6.4, crown_hh: 5.0, crown_y: 11.2, tropism: 0.06,
            twig: Twig::Ceiba, card: 1.4, droop: 0.08, cards: 320, flare: 1.2, flare_h: 1.0, foot_lobes: 5, foot_amp: 0.3, bark: 6 },
        // rain tree (Samanea saman): a wider, lower umbrella than the flamboyant's, heavy crooked limbs, bigger leaflets
        Species { key: "elm2", common: "rain tree", seed: 71, arch: Arch::Umbrella, height: 12.0, trunk_h: 2.6, trunk_r: 0.4, lean: 0.06,
            limbs: 4, limb_angle: d(52.0), limb_len: 4.0, forks: 2, fork_n: 2, fork_angle: d(30.0), gnarl: 0.34,
            crown_r: 7.6, crown_hh: 3.0, crown_y: 8.4, tropism: 0.04,
            twig: Twig::RainTree, card: 1.5, droop: 0.06, cards: 340, flare: 1.0, flare_h: 0.7, foot_lobes: 5, foot_amp: 0.28, bark: 7 },
        // orange (Citrus sinensis): a small compound tree; a short trunk, many thin limbs, a dense round crown of small
        // glossy leaves
        Species { key: "small2", common: "orange", seed: 73, arch: Arch::Fork, height: 5.6, trunk_h: 0.9, trunk_r: 0.12, lean: 0.06,
            limbs: 5, limb_angle: d(38.0), limb_len: 1.5, forks: 2, fork_n: 2, fork_angle: d(34.0), gnarl: 0.3,
            crown_r: 3.0, crown_hh: 2.2, crown_y: 3.3, tropism: 0.1,
            twig: Twig::Orange, card: 0.95, droop: 0.15, cards: 380, flare: 0.4, flare_h: 0.35, foot_lobes: 4, foot_amp: 0.1, bark: 8 },
        // masquerade (Polyalthia longifolia 'pendula'): the narrow dark column of Accra's gates and drives; one leader,
        // short branches hanging all the way up, long wavy leaves hanging from them
        Species { key: "conifer2", common: "masquerade", seed: 79, arch: Arch::Leader, height: 12.8, trunk_h: 0.8, trunk_r: 0.15, lean: 0.02,
            limbs: 34, limb_angle: d(62.0), limb_len: 1.3, forks: 1, fork_n: 2, fork_angle: d(30.0), gnarl: 0.14,
            crown_r: 1.9, crown_hh: 6.2, crown_y: 6.9, tropism: -0.25,
            twig: Twig::Masquerade, card: 0.9, droop: 0.6, cards: 300, flare: 0.3, flare_h: 0.4, foot_lobes: 4, foot_amp: 0.08, bark: 9 },
        // --- the palms (src/veg/species.ts VEG_MODELS palm, royal), made here since 11 Dec 2026 (until then
        // tools/veg/palms.mjs, whose middle-distance crowns of folded blades Kobina found toy-ish)
        // coconut palm (Cocos nucifera): a slender grey ringed stem on a swollen foot of roots, some 26 fronds on the
        // golden angle, the young upright, the old hanging, the last two dead; nuts in bunches under the crown
        Species { key: "palm", common: "coconut palm", seed: 83, arch: Arch::Palm, height: 15.0, trunk_h: 12.6, trunk_r: 0.15, lean: 0.0,
            limbs: 26, limb_angle: d(0.0), limb_len: 4.9, forks: 0, fork_n: 0, fork_angle: 0.0, gnarl: 0.05,
            crown_r: 4.6, crown_hh: 3.0, crown_y: 12.6, tropism: 0.0,
            twig: Twig::Coconut, card: 0.76, droop: 0.75, cards: 10, flare: 1.0, flare_h: 0.7, foot_lobes: 16, foot_amp: 0.12, bark: 10 },
        // royal palm (Roystonea regia): a smooth pale grey column swelling in its middle, a glossy green crownshaft,
        // some 16 fronds arching hard, their leaflets in two ranks for the feathery look; it sheds its old fronds whole
        Species { key: "royal", common: "royal palm", seed: 89, arch: Arch::Palm, height: 17.3, trunk_h: 12.8, trunk_r: 0.27, lean: 0.0,
            limbs: 16, limb_angle: d(0.0), limb_len: 4.4, forks: 0, fork_n: 0, fork_angle: 0.0, gnarl: 0.02,
            crown_r: 4.2, crown_hh: 3.4, crown_y: 15.0, tropism: 0.0,
            twig: Twig::RoyalPalm, card: 0.7, droop: 1.35, cards: 10, flare: 0.35, flare_h: 0.6, foot_lobes: 0, foot_amp: 0.0, bark: 11 },
    ]
}
