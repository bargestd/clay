//! People and stray dogs. A walker is on one side of one road section, some way along it; at a corner it follows
//! the sidewalk round, crosses the arm it has just turned into (with the lights where there are any, in a gap where
//! there are none), or turns back. Some cross mid-block, at a marked crossing or, a few of them, anywhere and against
//! the lights. People stand at stalls, kiosks and stops. A crossing person is put on the crossed edge's list, which is
//! what makes vehicles brake.

use crate::game::OB_REC;
use crate::graph::{F_DECK, F_KERB_L, F_KERB_R, NO_SIG, SCELL, SIDEWALK_UP};
use crate::util::{hash32, pack_hex, pack_rgb, turn, unit, NONE};
use crate::{Sim, STEP};

pub const PF_JAY: u8 = 1;
pub const PF_DOG: u8 = 2;
pub const PF_RUN: u8 = 4;
pub const PF_VENDOR: u8 = 8;
/// out for a run
pub const PF_JOG: u8 = 16;
/// a vehicle beside or ahead on the carriageway reaches further out than there is room to step: waits for it to go
pub(crate) const PF_BLOCKED: u8 = 32;
/// knocked down by the game's player and held by the game (game.rs): neither moved nor drawn until it hands them back
pub const PF_GAME: u8 = 64;
/// crossing with a vehicle coming that will stop for them in time, or is far: they quicken their pace to be over ahead of
/// it (Kobina's list, 7 Nov 2026: gap acceptance and pacing)
pub(crate) const PF_HURRY: u8 = 128;
/// how far beyond the carriageway's edge someone walking on it steps out of a vehicle's way (into the verge)
const ASIDE_MAX: f32 = 1.4;
/// how near a walker's middle comes to a roof or a compound wall beside the road (m: half a body and a little;
/// graph.rs room, pipeline walkroom.py)
pub(crate) const BODY_ROOM: f32 = 0.32;
/// What someone crossing does about a vehicle coming that will not stop short of them (Kobina, 7 Nov 2026: "they should
/// either walk backwards, turn around and walk or run to safety (which may mean the side walk they were walking on.).
/// sometime they can choose to run fast and cross the road"): nothing yet; a startled step or two back, facing it; back
/// to the kerb they left, walking or running; over at a sprint
const R_NONE: u8 = 0;
const R_STEP_BACK: u8 = 1;
const R_BACK: u8 = 2;
const R_SPRINT: u8 = 3;
/// seen it, and not yet reacted: each their own moment (react_t), then they choose with what they see then
const R_SEEN: u8 = 4;
/// seen it and frozen where they stand, a moment (Kobina's list, 7 Nov 2026: "The Startle Freeze ... visual looming ...
/// delaying their physical movement by critical fractions of a second"): the nearer and faster it comes, the likelier
const R_FREEZE: u8 = 5;
/// how long the startled steps back last (s), and their pace (m/s)
const STEP_BACK_T: f32 = 0.55;
const STEP_BACK_PACE: f32 = 0.9;
/// with Mixamo's backing away (C_WALK_BACK): its pace (m/s) and how long a step back lasts at the most (s)
const BACK_AWAY_PACE: f32 = 0.6;
const BACK_AWAY_T: f32 = 1.4;
/// a vehicle is a danger to someone crossing when it would reach them within this (s) and could not stop short of them
/// braking this hard (m/s2; the player's car is not taken to stop at all)
const DANGER_T: f32 = 3.2;
const STOP_DECEL: f32 = 4.0;
/// a hit closer than this (s) they cannot escape: they brace for it (turned away, the arms up before the face), this
/// long at least (s) (Kobina's list, 7 Nov 2026: "Bracing and Shielding")
const BRACE_T: f32 = 0.55;
const BRACE_HOLD: f32 = 0.8;
/// how far off a vehicle coming is watched (m), and the head's most turn from their facing (rad) and its speed (rad a step)
const WATCH_R: f32 = 45.0;
const HEAD_MOST: f32 = 1.25;
const HEAD_STEP: f32 = 0.12;
/// steps in a row with no way round what is in their way before they give up this way (crowd.rs stuck)
const STUCK_STEPS: u8 = 8;

// what a person is, decided when dressed: carries a load on the head, is old
/// how much faster people walk crossing a road than along it (faster in every age and sex: Montufar et al. 2007; the
/// crossing means of 1.46 to 1.56 m/s against 1.34 to 1.36 on the footway)
const CROSS_PACE: f32 = 1.12;
/// The kerb's height walked up (or down) over a stride across it, from KERB_FROM m short of its face (the road's half
/// width) to the kerb stone's back (0.2 m past it), not in a hop (Kobina, 1 Nov 2026: "NPC also jump to curbs"; crossing,
/// it came all at once past the kerb line). 0 on the road .. 1 on the pavement, eased, `q` across the road.
const KERB_FROM: f32 = 0.25;
/// a walker's height changes no faster than this, and this more a m/s of their pace (m/s): a kerb's 16 cm over about
/// a third of a second at a walk (slopes are followed: 40 % at a walk)
const Z_RATE: f32 = 0.4;
const Z_RATE_PACE: f32 = 0.1;
pub(crate) fn kerb_up(q: f32, hw: f32) -> f32 {
    let u = ((q.abs() - hw + KERB_FROM) / (KERB_FROM + 0.2)).clamp(0.0, 1.0);
    u * u * (3.0 - 2.0 * u)
}
pub(crate) const T_LOAD: u8 = 1;
pub(crate) const T_OLD: u8 = 2;
pub(crate) const T_CHILD: u8 = 4;
/// in a school's colours
const T_UNIFORM: u8 = 8;

/// who dress() may make: grown people only, anyone (about one in eight a child, none after dark), a child
pub const D_ADULT: u8 = 0;
pub const D_ANY: u8 = 1;
pub const D_CHILD: u8 = 2;
/// anyone, at the beach: where the beach's own clothes are worn
pub const D_BEACH: u8 = 3;
/// someone who sells or carries (hawk.rs): grown, in clothes a head load goes with
pub const D_TRADE: u8 = 4;

// what a variant wears (tools/npc/pack_models.py; src/npc/assets.ts packs the bits): the top is a dress, the bottom a
// skirt, top and bottom of one cloth (kaba and slit), office wear, sports wear, may carry a head load, often in print,
// the beach's, a body of its own
pub const VK_DRESS: u16 = 1;
pub const VK_SKIRT: u16 = 2;
pub const VK_SUIT: u16 = 4;
pub const VK_FORMAL: u16 = 8;
pub const VK_SPORT: u16 = 16;
pub const VK_LOAD: u16 = 32;
pub const VK_PRINT: u16 = 64;
/// worn at the beach only (Kobina, 18 Oct 2026: "show the lady in bikini at the beach only")
pub const VK_BEACH: u16 = 128;
/// a body of its own (his Sketchfab people): no child is made of it and no build is put on it
pub const VK_OWN: u16 = 256;
/// it has a close level (drawn within Cfg.ped_close)
pub const VK_CLOSE: u16 = 512;

/// An Adam slot (src/npc/outfits.ts; Kobina, 6 Dec 2026: "all NPCs and characters should now come from [Adam]",
/// "clothing MUST be [Adam] clothing", "streaming and optimistic windowing"): one outfit of one body, in memory and
/// drawn while it is in the page's window. `live`: new people may be dressed in it (a slot being emptied for its next
/// outfit is not); `age`: its body's (0 a child, 1 a teen, 2 grown, 3 older); its body's sex, walk clip, stride
/// against the rig's and first clip row; the shoe's kind (0 trainers, 1 leather, 2 flats); `flags` SF_*; how common it
/// is; the palettes (P_*) its top, bottom, shoes and outer take, and colours of its own in their place (a uniform's;
/// below 0: the palette's)
#[derive(Clone, Copy, Default)]
pub struct Slot {
    pub live: bool,
    pub age: u8,
    pub female: bool,
    pub walk: u8,
    pub stride: f32,
    pub row: f32,
    pub shoe: u8,
    pub flags: u8,
    pub w: f32,
    pub pal: [u8; 4],
    pub fixed: [i32; 4],
    /// how far its shoes lift the wearer (m): put under them where they are drawn (out.rs), as the outfit's vertices are
    /// not lifted (tools/npc/people/adam.py), so what is fitted to the skeleton goes up with them
    pub lift: f32,
}
/// numbers a slot in set_slots' table: live, age, female, walk, stride, row, shoe, flags, weight, 4 palettes, 4 colours,
/// the lift
pub const SLOT_F: usize = 18;
pub const SF_POLICE: u8 = 1;
pub const SF_BEACH: u8 = 2;
pub const SF_HAT: u8 = 4;
pub const SF_LOAD: u8 = 8;
pub const SF_DRESSY: u8 = 16;
pub const SF_SPORT: u8 = 32;
/// a skirt or a dress: they sit with their knees together (sit.rs)
pub const SF_SKIRT: u8 = 64;
impl Slot {
    pub fn from(t: &[f32]) -> Slot {
        Slot { live: t[0] > 0.5, age: (t[1] as u8).min(3), female: t[2] > 0.5, walk: t[3] as u8, stride: t[4], row: t[5], shoe: (t[6] as u8).min(2), flags: t[7] as u8,
            w: t[8].max(0.0), pal: [0, 1, 2, 3].map(|k| (t[9 + k].max(0.0) as usize).min(N_PAL - 1) as u8), fixed: [0, 1, 2, 3].map(|k| t[13 + k] as i32),
            lift: t[17].clamp(0.0, 0.1) }
    }
    /// the variant's bits the rest of the street reads (a head load, the beach's, office or sports wear)
    pub fn kind_bits(&self) -> u16 {
        (if self.flags & SF_LOAD != 0 { VK_LOAD } else { 0 }) | (if self.flags & SF_BEACH != 0 { VK_BEACH } else { 0 })
            | (if self.flags & SF_DRESSY != 0 { VK_FORMAL } else { 0 }) | (if self.flags & SF_SPORT != 0 { VK_SPORT } else { 0 })
            | (if self.flags & SF_SKIRT != 0 { VK_SKIRT } else { 0 })
    }
}

// the palettes, in the order the editor's clothing library sends them (src/npc/clothing.ts PALETTES)
pub const P_TOPS: usize = 0;
pub const P_BOTTOMS: usize = 1;
pub const P_DRESSES: usize = 2;
pub const P_SHIRTS: usize = 3;
pub const P_SUITS: usize = 4;
pub const P_BAGS: usize = 5;
pub const P_TRAINERS: usize = 6;
pub const P_LEATHER: usize = 7;
pub const P_FLATS: usize = 8;
pub const P_SLIDES: usize = 9;
/// jeans, chinos and khakis, kaftans' cloth (the outfits': OUTFITS)
pub const P_JEANS: usize = 10;
pub const P_CHINOS: usize = 11;
pub const P_KAFTANS: usize = 12;
pub const N_PAL: usize = 13;

/// the palettes as built
pub fn palettes() -> [Vec<u32>; N_PAL] {
    [TOPS.to_vec(), BOTTOMS.to_vec(), DRESSES.to_vec(), SHIRTS.to_vec(), SUITS.to_vec(), BAGS.to_vec(), TRAINERS.to_vec(), LEATHER.to_vec(),
        FLATS.to_vec(), SLIDES.to_vec(), JEANS.to_vec(), CHINOS.to_vec(), KAFTANS.to_vec()]
}

// ---- outfits (Kobina, 31 Oct 2026: "In Accra most men wear t shirts and jeans, khakis of different colors. some wear
// shorts, beach shirt and shorts, suits, kaftan. rarely the funny African prints. that for women. even the women like to
// wear casual, non African print clothing too"). A person's sex first (Sim::men_share), then what they wear from their
// sex's outfits by how common each is (OUTFITS; the editor's Clothing tab: set_wardrobe), more suits and office shirts
// where offices are and fewer at the markets, then a body of the preset's that can wear it: one of Kobina's Sketchfab
// people with the garments it needs (tools/npc/people/lowpoly.py G_*, a variant's kind from bit 10), or one built here
// of the shape it needs (VK_*). A pack without the garments (before version 7) has its Sketchfab people in what they
// came in: the outfits that need none.

/// garment switches: a person's (look2 from bit 10) and what a body has (its variant's kind from bit 10)
pub const G_SHORTS: u32 = 1;
pub const G_SLEEVES: u32 = 2;
pub const G_COLLAR: u32 = 4;
pub const G_TUNIC: u32 = 8;
pub const G_JACKET: u32 = 16;
/// a skirt to the ankle (her legs under it are not drawn)
pub const G_LONG: u32 = 32;
// the patterns (src/npc/clothLook.ts PAT): look's three print bits and look2's bits 18 and 19
const PAT_GRAPHIC: u32 = 1;
const PAT_STRIPES: u32 = 2;
const PAT_CHECKS: u32 = 3;
const PAT_JERSEY: u32 = 4;
const PAT_BEACH: u32 = 5;
const PAT_SMOCK: u32 = 6;
const PAT_KENTE: u32 = 7;
const PAT_ADINKRA: u32 = 11;
const PAT_KAFTAN: u32 = 13;
const PAT_TIE: u32 = 14;
/// the wax prints: ripples, fronds, beads, a tortoise's shell
const PAT_WAX: [u32; 4] = [8, 9, 10, 12];
// a bottom's finish (look2's bits 20 and 21; bit 22: one of Adam's in a skirt, laid on the lap when they sit)
const FIN_JEANS: u32 = 1;
const FIN_CHINO: u32 = 2;
/// the shapes of a body (VK_*) an outfit asks for
const SHAPES: u16 = VK_DRESS | VK_SKIRT | VK_SUIT | VK_FORMAL | VK_SPORT | VK_PRINT;
/// no body built here can wear it
const NO_BUILT: u16 = u16::MAX;

/// an outfit (src/npc/clothing.ts OUTFIT_KINDS has them in this order, by the names beside them): a woman's, how common as built (percent of its
/// sex), the garments a Sketchfab body needs for it and the shape it is (VK_*), and the shape of a body built here that
/// can wear it
pub struct Outfit { pub female: bool, pub w: f32, needs: u32, own: u16, built: u16 }
pub const N_OUTFIT: usize = 17;
const O_TEE_JEANS: usize = 0;
const O_TEE_CHINOS: usize = 1;
const O_POLO: usize = 2;
const O_TEE_SHORTS: usize = 3;
const O_OFFICE: usize = 4;
const O_KAFTAN: usize = 5;
const O_BEACH: usize = 6;
const O_SUIT: usize = 7;
const O_PRINT_SHIRT: usize = 8;
const O_SMOCK: usize = 9;
const O_TOP_JEANS: usize = 10;
const O_TOP_TROUSERS: usize = 11;
const O_TOP_SKIRT: usize = 12;
const O_DRESS: usize = 13;
const O_PRINT_DRESS: usize = 14;
const O_KABA: usize = 15;
const O_PRINT_TOP: usize = 16;
pub const OUTFITS: [Outfit; N_OUTFIT] = [
    Outfit { female: false, w: 31.0, needs: 0, own: 0, built: 0 },                   // tee_jeans
    Outfit { female: false, w: 25.0, needs: 0, own: 0, built: 0 },                   // tee_chinos
    Outfit { female: false, w: 8.0, needs: G_COLLAR, own: 0, built: 0 },                   // polo
    Outfit { female: false, w: 8.0, needs: G_SHORTS, own: 0, built: VK_SPORT },                   // tee_shorts
    Outfit { female: false, w: 8.0, needs: G_COLLAR | G_SLEEVES, own: 0, built: VK_FORMAL },                   // office
    Outfit { female: false, w: 6.0, needs: G_SLEEVES | G_TUNIC, own: 0, built: VK_PRINT },                   // kaftan
    Outfit { female: false, w: 5.0, needs: G_COLLAR | G_TUNIC | G_SHORTS, own: 0, built: VK_PRINT },                   // beach_shirt
    Outfit { female: false, w: 4.0, needs: G_COLLAR | G_SLEEVES | G_JACKET, own: 0, built: VK_FORMAL },                   // suit
    Outfit { female: false, w: 3.0, needs: G_TUNIC, own: 0, built: VK_PRINT },                   // print_shirt
    Outfit { female: false, w: 2.0, needs: G_TUNIC, own: 0, built: VK_PRINT },                   // smock
    Outfit { female: true, w: 24.0, needs: 0, own: 0, built: 0 },                   // top_jeans
    Outfit { female: true, w: 14.0, needs: 0, own: 0, built: 0 },                   // top_trousers
    Outfit { female: true, w: 16.0, needs: G_SLEEVES, own: VK_DRESS, built: VK_SKIRT },                   // top_skirt
    Outfit { female: true, w: 24.0, needs: 0, own: VK_DRESS, built: VK_DRESS },                   // dress
    Outfit { female: true, w: 8.0, needs: 0, own: VK_DRESS, built: VK_DRESS },                   // print_dress
    Outfit { female: true, w: 7.0, needs: G_SLEEVES | G_LONG, own: VK_DRESS, built: VK_SKIRT | VK_SUIT },                   // kaba
    Outfit { female: true, w: 4.0, needs: 0, own: 0, built: NO_BUILT },                   // print_top
];
/// the share of the grown people who are men, as built
pub const MEN_SHARE: f32 = 0.5;

/// what a person wears: the colours of the top, the bottom and the outer garment (a jacket's), the pattern and where
/// (1 the top, 2 the bottom, 3 both in one cloth), the garments, the length (a tunic's or a skirt's), the bottom's
/// finish, and the shoes (0 the body's own closed ones, 1 leather), and how often open ones (percent)
/// (`bot_is`: 0 its own colour, 1 the top's, 2 the jacket's)
struct Wear { top: u32, bot: u32, out: u32, bot_is: u8, pat: u32, worn: u32, garm: u32, len: u32, fin: u32, leather: bool, open: u32 }

// optional parts (tools/npc/people/rig.py O_*)
pub(crate) const O_CAP: u32 = 4;
const O_JEWEL: u32 = 8;
pub(crate) const O_OPEN: u32 = 16;
const O_CLOSED: u32 = 32;
pub(crate) const O_LOAD: u32 = 64;

pub const K_WALK: u8 = 0;
pub const K_STAND: u8 = 1;
pub const K_STRAY: u8 = 2;
/// on foot away from the roads: between the wander points of a market, a beach, a park, a yard
pub const K_AREA: u8 = 3;
/// how deep somebody on a beach stands in the sea at the most (m under its still level: a wave brings as much again). Without it the points by
/// the old waterline had clothed people to their waists at high tide (25 Dec 2026)
const WADE: f32 = 0.3;
/// selling along the queue at a red light; at one of the stands the page places (hawk.rs)
pub const K_HAWK: u8 = 4;
pub const K_STALL: u8 = 5;
/// a train's passenger (board.rs)
pub const K_BOARD: u8 = 6;

pub(crate) const S_WALK: u8 = 0;
pub(crate) const S_WAIT: u8 = 1;
pub(crate) const S_CROSS: u8 = 2;
pub(crate) const S_STAND: u8 = 3;
pub(crate) const S_PAUSE: u8 = 4;

/// why someone is waiting at the road's edge
const W_GAP: u8 = 0;
const W_NODE: u8 = 1;
const W_ZEBRA: u8 = 2;

// clips (src/npc/assets.ts CLIPS)
pub const C_WALK: u8 = 0;
pub const C_WALK_F: u8 = 1;
pub const C_WALK_CARRY: u8 = 2;
pub const C_WALK_BRISK: u8 = 3;
pub const C_WALK_STROLL: u8 = 4;
pub const C_WALK_OLD: u8 = 5;
pub const C_WALK_PHONE: u8 = 6;
pub const C_RUN: u8 = 7;
pub const C_IDLE: u8 = 8;
pub const C_TALK: u8 = 13;
pub const C_PHONE: u8 = 16;
pub const C_JOG: u8 = 18;
pub const C_WALK_LOAD: u8 = 19;
// Mixamo's motion capture (tools/npc/mixamo_bake.mjs): from standing to a walk and back, a man's and a woman's; turns
// while walking (round, and about 35 degrees left and right); a woman's texting walk, quick short steps, brisk walk;
// runs; a man's hurried walk (quick short steps)
pub const C_WALK_START: u8 = 20;
pub const C_WALK_STOP: u8 = 21;
pub const C_WALK_START_F: u8 = 22;
pub const C_WALK_STOP_F: u8 = 23;
pub const C_TURN_ROUND: u8 = 24;
pub const C_TURN_L: u8 = 25;
pub const C_TURN_R: u8 = 26;
pub const C_WALK_PHONE_F: u8 = 27;
pub const C_WALK_F_QUICK: u8 = 28;
pub const C_WALK_F_BRISK: u8 = 29;
pub const C_RUN_FAST: u8 = 30;
pub const C_SPRINT: u8 = 31;
pub const C_RUN_F: u8 = 32;
pub const C_RUN_PLAY: u8 = 33;
pub const C_WALK_HURRY: u8 = 34;
/// Mixamo's for the street's manners (7 Nov 2026; tools/npc/mixamo_bake.mjs): backing away facing what comes, startled
/// with a look right (and its mirror, left), cowering before a hit. A pack without them: the walk played backwards, the
/// idle, the pose's brace (out.rs)
pub const C_WALK_BACK: u8 = 35;
pub const C_REACT: u8 = 36;
pub const C_REACT_L: u8 = 37;
pub const C_COWER: u8 = 38;
/// the bars' (Quality.barLife 2): standing with a drink; dancing. After them those who sit, picked by what the pack says of
/// each and not by number (sit.rs)
pub const C_DRINK: u8 = 39;
pub const C_DRINK_F: u8 = 40;
pub const C_DANCE: u8 = 41;
pub const C_DANCE_F: u8 = 42;
// the phone (tools/npc/hands_bake.mjs; after the seated ones): on a call, standing (a man, a woman, in the left hand), typing (a man with both, a woman with
// one), and walking: on a call the same three, the phone only held
pub const C_CALL: u8 = 78;
pub const C_CALL_F: u8 = 79;
pub const C_CALL_L: u8 = 80;
pub const C_TEXT: u8 = 81;
pub const C_TEXT_F: u8 = 82;
pub const C_WALK_CALL: u8 = 83;
pub const C_WALK_HOLD: u8 = 86;

/// someone standing with their phone: which way, of a man's, a woman's, by their seed. The old look at theirs as they did
pub(crate) fn phone_clip(clip: &[[f32; 3]; crate::N_CLIP], female: bool, seed: u32) -> u8 {
    let k = match hash32(seed ^ 0xF04E) % 10 { 0..=2 => if female { C_CALL_F } else { C_CALL }, 3 | 4 => C_CALL_L, 5..=7 => if female { C_TEXT_F } else { C_TEXT }, _ => C_PHONE };
    if clip[k as usize][0] > 0.5 { k } else { C_PHONE }
}
fn on_phone(clip: u8) -> bool { clip == C_PHONE || (C_CALL..=C_TEXT_F).contains(&clip) }

// a clip played once from its first frame, and what it is for
const ONCE_START: u8 = 1;
const ONCE_STOP: u8 = 2;
const ONCE_TURN: u8 = 3;
/// walking on to a waiting spot, the stop to come over the last of the way
const ONCE_ARRIVE: u8 = 4;
/// a reaction played once: startled, cowering
const ONCE_REACT: u8 = 5;

pub struct Peds {
    pub cap: usize,
    pub hi: usize,
    pub n: usize,
    pub n_stray: usize,
    pub free: Vec<u32>,
    pub alive: Vec<bool>,
    pub kind: Vec<u8>,
    pub e: Vec<u32>,
    pub side: Vec<i8>,
    pub dir: Vec<i8>,
    pub s: Vec<f32>,
    pub off: Vec<f32>,
    pub raise: Vec<f32>,
    pub speed: Vec<f32>,
    pub state: Vec<u8>,
    pub timer: Vec<f32>,
    pub wait_kind: Vec<u8>,
    pub wait_d: Vec<u8>,
    /// crossing: distance along the crossed edge, signed offset left of its centre line, its rate, where it ends
    pub cs: Vec<f32>,
    pub cq: Vec<f32>,
    pub cvq: Vec<f32>,
    pub cq_to: Vec<f32>,
    /// crossing: where across the road they stepped off from (the kerb they go back to), and what they do about a
    /// vehicle coming that will not stop for them (R_*), and how long the first of it lasts (s)
    pub cq0: Vec<f32>,
    pub react: Vec<u8>,
    pub react_t: Vec<f32>,
    pub cnext: Vec<u32>,
    pub variant: Vec<u8>,
    pub c_top: Vec<f32>,
    pub c_bot: Vec<f32>,
    pub c_out: Vec<f32>,
    pub c_acc: Vec<f32>,
    /// face (5 bits), hairstyle (4: its own sex's eight, women's from 8), the optional parts' mask (8), print (3) and
    /// where it is worn (2), hair colour (2)
    pub look: Vec<f32>,
    /// skin and footwear as packed colours; the sole (2 bits), the jaw and the chin (3 each), a child (1), a girl
    /// (1: the woman's model she wears is drawn flat-chested); build (-0.12 slight .. 0.3 heavy)
    pub skin: Vec<f32>,
    pub shoe: Vec<f32>,
    pub look2: Vec<f32>,
    pub build: Vec<f32>,
    pub traits: Vec<u8>,
    /// what they carry on their head, a piece of its own laid on it (hawk.rs L_*; 0 nothing)
    pub load: Vec<u8>,
    pub scale: Vec<f32>,
    pub seed: Vec<u32>,
    pub flags: Vec<u8>,
    pub dog_col: Vec<f32>,
    pub clip: Vec<u8>,
    pub clip_t0: Vec<f32>,
    pub clip_rate: Vec<f32>,
    /// the pose being left (an absolute frame row) and when the change began
    pub clipb: Vec<f32>,
    /// the legs of one who sits: their row (accra-clips seat.rs), read only while the clip is one of those
    pub legs: Vec<u16>,
    pub clipb_t: Vec<f32>,
    pub x: Vec<f32>,
    pub y: Vec<f32>,
    pub z: Vec<f32>,
    pub h: Vec<f32>,
    pub ox: Vec<f32>,
    pub oy: Vec<f32>,
    pub oz: Vec<f32>,
    pub oh: Vec<f32>,
    pub spot: Vec<u32>,
    /// away from the roads: the wander point that is theirs, and the one they are walking to
    pub home: Vec<u32>,
    pub goal: Vec<u32>,
    /// a child at play: seconds left of a run (above 0) or of walking before the next (below 0), and the numbers its
    /// runs are drawn from (a pair of children share them, and so run together), and how many it has had
    pub play: Vec<f32>,
    pub play_key: Vec<u32>,
    pub play_n: Vec<u32>,
    /// walking on a carriageway: metres stepped out from the walking line for a vehicle going by, and how far it wants
    pub aside: Vec<f32>,
    pub aside_to: Vec<f32>,
    /// the step out of a vehicle's way they have seen they must make, and how long before they make it (their own
    /// moment to react: not everyone at once), or before they step back once it has gone by
    pub aside_pend: Vec<f32>,
    pub aside_t: Vec<f32>,
    /// the pose laid under their clip (out.rs POSE_*; src/npc/materials.ts POSE_GLSL): the head's yaw from their facing
    /// (rad, left plus, eased), its pitch (0 level, 1 up a little, 2 down, 3 down far), the lean forward now and wanted
    /// (POSE_LEAN steps), and how long they still brace (s, above 0: the arms up before the face, turned away)
    pub hyaw: Vec<f32>,
    pub hpitch: Vec<u8>,
    pub lean: Vec<u8>,
    pub lean_to: Vec<u8>,
    pub brace: Vec<f32>,
    /// the head of one who sits, turned to whoever they look at (gaze.rs)
    pub gaze: Vec<crate::gaze::Gaze>,
    /// their look round at the kerb (s since it began), what they watch (a vehicle coming: where, east and north, and
    /// until when it counts), and when they last let something they carried drop (the game picks it up: game.rs)
    pub look_t: Vec<f32>,
    pub watch_x: Vec<f32>,
    pub watch_y: Vec<f32>,
    pub watch_t: Vec<f32>,
    pub drop_t: Vec<f32>,
    /// a clip playing once (ONCE_*: a start, a stop, a turn; 0 none), when it began and when it ends
    pub once: Vec<u8>,
    pub once_t0: Vec<f32>,
    pub once_end: Vec<f32>,
}

impl Peds {
    pub fn new(cap: usize) -> Peds {
        let f = || vec![0.0f32; cap];
        let b = || vec![0u8; cap];
        Peds {
            cap, hi: 0, n: 0, n_stray: 0, free: Vec::with_capacity(cap), alive: vec![false; cap], kind: b(), e: vec![0; cap],
            side: vec![1; cap], dir: vec![1; cap], s: f(), off: f(), raise: f(), speed: f(), state: b(), timer: f(),
            wait_kind: b(), wait_d: b(), cs: f(), cq: f(), cvq: f(), cq_to: f(), cq0: f(), react: b(), react_t: f(), cnext: vec![NONE; cap], variant: b(),
            c_top: f(), c_bot: f(), c_out: f(), c_acc: f(), look: f(), skin: f(), shoe: f(), look2: f(), build: f(), traits: b(), load: b(), scale: f(), seed: vec![0; cap], flags: b(), dog_col: f(),
            clip: b(), clip_t0: f(), clip_rate: f(), clipb: f(), legs: vec![0; cap], clipb_t: vec![-10.0; cap], x: f(), y: f(), z: f(), h: f(),
            ox: f(), oy: f(), oz: f(), oh: f(), spot: vec![NONE; cap], home: vec![NONE; cap], goal: vec![NONE; cap],
            play: f(), play_key: vec![0; cap], play_n: vec![0; cap], aside: f(), aside_to: f(), aside_pend: f(), aside_t: f(), hyaw: f(), hpitch: b(), lean: b(), lean_to: b(), brace: f(), gaze: vec![Default::default(); cap], look_t: f(),
            watch_x: f(), watch_y: f(), watch_t: vec![-1.0; cap], drop_t: vec![-100.0; cap], once: b(), once_t0: f(), once_end: f(),
        }
    }
    pub(crate) fn alloc(&mut self) -> Option<usize> {
        if let Some(i) = self.free.pop() {
            return Some(i as usize);
        }
        if self.hi < self.cap {
            self.hi += 1;
            return Some(self.hi - 1);
        }
        None
    }
}

// What Accra wears: white and bright shirts, prints, football colours; jeans, khaki and dark trousers; bright dresses
pub const TOPS: [u32; 20] = [0xf2f0ea, 0xe9e6dc, 0xf6f4ee, 0xd9382e, 0xe8b820, 0x2f6fc0, 0x1f8a55, 0xf08a24, 0xe06a8c, 0x7a3fa0, 0x15161a,
    0x3a3d44, 0x9aa4ae, 0x84c8e8, 0xf4d95a, 0xc4302a, 0x2a8a8a, 0xb5651d, 0x6fbf73, 0xe9e2c8];
pub const BOTTOMS: [u32; 12] = [0x23324e, 0x2d4266, 0x4a6591, 0x16171a, 0x2a2c30, 0x8c7a56, 0xb8a888, 0x55585e, 0x5a3a26, 0xd8d2c2, 0x3c4a34, 0x1c2438];
pub const DRESSES: [u32; 12] = [0xd9382e, 0xe8b820, 0x1f8a55, 0x2f6fc0, 0xf08a24, 0x7a3fa0, 0xe06a8c, 0xf2f0ea, 0x15161a, 0x2a8a8a, 0xc45a1e, 0x8a1c3a];
pub const BAGS: [u32; 8] = [0x16171a, 0x3a2416, 0x6a3f22, 0x9a2a24, 0x1d2b45, 0xb89a72, 0x2e7a4e, 0xd8cfc0];
pub const SUITS: [u32; 6] = [0x1c1d21, 0x2d3036, 0x1d2536, 0x4b4e53, 0x3e4a5e, 0x6b5a48];
pub const SHIRTS: [u32; 8] = [0xf4f3ee, 0xf4f3ee, 0xdfe8f2, 0xbcd0e6, 0xf0e2d4, 0xe7dcee, 0xd9e6d6, 0xf3ecc6];
pub const TRAINERS: [u32; 8] = [0xf2f2ee, 0xf2f2ee, 0x17181b, 0x17181b, 0xc8281e, 0x2456a8, 0x7a7d82, 0x1f7a4a];
pub const LEATHER: [u32; 4] = [0x121214, 0x121214, 0x2e1b10, 0x6b4426];
pub const FLATS: [u32; 8] = [0x121214, 0x121214, 0x8a1f24, 0xa57a4c, 0x1d2b45, 0xc9a23a, 0xe9e6dc, 0x5a2a3a];
pub const SLIDES: [u32; 8] = [0x121214, 0x121214, 0x3a2416, 0x1f4f9a, 0xb4322a, 0x1f7a4a, 0xd85a8a, 0xe9e6dc];
// jeans: deep to pale indigo, black and greys; chinos and khakis in the colours they come in; kaftans' cloth (plain,
// from white and cream to black, with the blues, wines, browns and greens Friday wear comes in)
pub const JEANS: [u32; 10] = [0x1c2a4a, 0x22335a, 0x2d4266, 0x3d5680, 0x5b7aa6, 0x7f98bb, 0x18191d, 0x2e3036, 0x4f535b, 0x14203a];
pub const CHINOS: [u32; 16] = [0xb59f74, 0xcdb991, 0xd8c9a8, 0xa89e8a, 0x5d6340, 0x4a5233, 0x1f2a44, 0x6b4a2e, 0x9c7650, 0x7a7b7e,
    0x3c3e44, 0x5e1f2a, 0x8a4524, 0xe6dcc4, 0x18191c, 0x8fa9c4];
pub const KAFTANS: [u32; 14] = [0xf2f0ea, 0xf2f0ea, 0xe8dcc0, 0x9cc0e0, 0x1f2c4f, 0x151618, 0x5a1b2a, 0x5e4030, 0x8a8d92, 0x5a6142,
    0xb8913c, 0x24438f, 0x1d5e62, 0xc9b79a];
// skin, deep to light (linear), warm: most people are in the middle three
// (their warmth is the reference pictures': red to green near 3 to 1, measured with the model laid over them)
/// a cloth's colour (0xRRGGBB) that would be taken for this skin (linear): of its hue, and not twice as light or half as dark
fn like_skin(c: u32, skin: [f32; 3]) -> bool {
    let (r, g, b) = crate::util::hex(c);
    let red = |r: f32, g: f32, b: f32| r / (r + g + b).max(1e-4);
    let light = |r: f32, g: f32, b: f32| 0.2126 * r + 0.7152 * g + 0.0722 * b;
    let k = light(r, g, b) / light(skin[0], skin[1], skin[2]).max(1e-4);
    (red(r, g, b) - red(skin[0], skin[1], skin[2])).abs() < 0.11 && (0.45..2.2).contains(&k)
}

#[cfg(test)]
mod cloth_tests {
    #[test]
    fn brown_on_brown_is_skin_and_khaki_is_not() {
        let (deep, light) = (super::SKIN[0], super::SKIN[4]);
        assert!(super::like_skin(0x5a3a26, deep) && super::like_skin(0x5a3a26, super::SKIN[2]));
        for c in [0x8c7a56, 0xb8a888, 0x23324e, 0x16171a, 0x4a6591, 0xd9382e, 0xf2f0ea] {
            assert!(!super::like_skin(c, deep) && !super::like_skin(c, light), "{c:06x}");
        }
    }
}

const SKIN: [[f32; 3]; 5] = [[0.100, 0.034, 0.016], [0.150, 0.051, 0.024], [0.200, 0.068, 0.031], [0.245, 0.082, 0.038], [0.300, 0.104, 0.050]];
// hairstyles and how common each is (tools/npc/people/build.py STYLES_M, STYLES_F, in their order)
pub const HAIR_M: [u32; 8] = [10, 28, 24, 10, 12, 4, 6, 6];
pub const HAIR_F: [u32; 8] = [14, 12, 12, 22, 12, 12, 6, 10];
// which of them a load can sit on, and which a cap goes over
const FLAT_M: u32 = 0b0000_1111;
const FLAT_F: u32 = 0b0011_1110;
// faces (tools/npc/people/faces.py): eight men's then eight women's; the older ones of each
const OLD_M: [u32; 2] = [5, 7];
const OLD_F: u32 = 5;
// and after the sixteen grown faces two boys' and two girls'
const FACE_BOY: u32 = 16;
const FACE_GIRL: u32 = 18;
// a public basic school's colours: a mustard shirt or dress, brown shorts or skirt
const SCHOOL_TOP: u32 = 0xd8a224;
const SCHOOL_BOTTOM: u32 = 0x5b3b20;
const DOGS: [u32; 6] = [0xb88a4a, 0x9a6e44, 0xc9a26a, 0x4a2e1e, 0x2a211a, 0xd8cdb8];

impl Sim {
    /// Where someone walks beside (or at the edge of) a road section: metres from the centre line, and how far above
    /// the road. None where nobody walks: motorways and decks without a sidewalk, the median side of a carriageway.
    pub(crate) fn walk_off(&self, e: usize, side: i8, seed: u32) -> Option<(f32, f32)> {
        self.walk_off_u(e, side, unit(hash32(seed ^ 0xBEEF)))
    }

    /// The walking band of one side (`side` 1 left of the first-to-last way, -1 right): the nearest and farthest a walker
    /// there keeps from the centre line, and how far up the sidewalk lifts them at each (walk_off over all walkers).
    /// What the editor draws (pathgeom.rs)
    pub(crate) fn walk_band(&self, e: usize, side: i8) -> Option<([f32; 2], [f32; 2])> {
        let (a, b) = (self.walk_off_u(e, side, 0.0)?, self.walk_off_u(e, side, 1.0)?);
        Some(if a.0 <= b.0 { ([a.0, b.0], [a.1, b.1]) } else { ([b.0, a.0], [b.1, a.1]) })
    }

    /// walk_off for a walker `s` metres along the section: None too where a bridge has no footway (nofoot.rs)
    pub(crate) fn walk_off_at(&self, e: usize, side: i8, seed: u32, s: f32) -> Option<(f32, f32)> {
        if self.g.nofoot.at(e, side, s) { None } else { self.walk_off(e, side, seed) }
    }

    /// walk_off for a walker at `u` (0..1) across their side's band
    pub(crate) fn walk_off_u(&self, e: usize, side: i8, u: f32) -> Option<(f32, f32)> {
        let g = &self.g;
        let (cls, fl, hw) = (g.ecls[e], g.eflags[e], g.ehw[e]);
        if cls > 13 {
            return None;
        }
        let k = if side > 0 { 0 } else { 1 };
        // (nobody on a side whose walking line lies on another road's carriageway: two ways mapped closer than their widths)
        // (nor on the side of a bridge that has no footway there: nofoot.rs)
        if g.enowalk[e] & (1 << k) != 0 || g.nofoot.closed(e, side) {
            return None;
        }
        let sw = g.esw[e][k];
        let kerb = fl & if side > 0 { F_KERB_L } else { F_KERB_R } != 0;
        // (the band as set in the editor (Kobina, 9 Dec 2026: people "walk on roads where they usually wouldn't ... as a
        // result of the boundary they have"): across it as set, up on the sidewalk where it lies past the kerb)
        if let Some([lo, hi]) = g.band_edited(e, k) {
            let off = lo + (hi - lo) * u;
            let up = if sw > 0.3 && off >= hw + if kerb { 0.2 } else { 0.0 } { SIDEWALK_UP } else { 0.0 };
            return Some((off, up));
        }
        // (every sidewalk is drawn raised, its top SIDEWALK_UP over the road, kerbed or not: src/gen/roadKinds.ts; the
        // road lies on the ground as drawn, and its profile is that ground: sim.worker.ts)
        // (their middle no nearer the roofs and compound walls beside the road than a body's room (walkroom.bin). Kobina,
        // 7 Nov 2026: "they walk through buildings, which shouldn't even happen": the plots stage stands a wall 0.5 m past
        // the road's edge and a house may stand at it, and this line was 0.45 to 0.95 m past it on a road without a
        // sidewalk: through walls on about a third of the city's road sides)
        let most = hw + g.room(e, k) - BODY_ROOM;
        if sw > 0.3 {
            let inner = hw + if kerb { 0.2 } else { 0.0 } + 0.25;
            let off = hw + if kerb { 0.2 } else { 0.0 } + sw * (0.25 + 0.5 * u);
            if off <= most || inner <= most {
                // (the sidewalk narrowed by what stands on it: its part that is clear)
                return Some((off.min(most), SIDEWALK_UP));
            }
            if cls <= 1 {
                return None;
            }
            return Some(((hw - 0.3 - 0.45 * u).max(0.7), 0.0));
        }
        let one_way = g.elb[e] == 0;
        if cls <= 1 || fl & F_DECK != 0 || (one_way && cls <= 9 && side > 0) {
            return None;
        }
        // (beside the carriageway, unless an open drain or a ditch runs there: the roads stage lays it 5 cm past the
        // kerb, where this line would be (Kobina, 4 Nov 2026: "NPCs walk on these too"); then on the carriageway's edge;
        // and on its edge too where a wall or a house stands close beside it)
        let drain = g.enowalk[e] & (4 << k) != 0;
        if !drain && (cls <= 3 || (5..=9).contains(&cls)) {
            let off = hw + 0.45 + 0.5 * u;
            if off <= most || most >= hw + 0.15 {
                return Some((off.min(most), 0.0));
            }
        }
        Some(((hw - 0.3 - 0.45 * u).max(0.7), 0.0))
    }

    pub(crate) fn set_clip(&mut self, i: usize, clip: u8, rate: f32) {
        let p = &mut self.p;
        if p.clip[i] != clip {
            let c = self.clip[p.clip[i] as usize];
            let fr = ((self.t - p.clip_t0[i]) * p.clip_rate[i] * 30.0).rem_euclid(c[1]);
            let (n, k) = (self.clip_rows[p.clip[i] as usize][0], self.clip_rows[p.clip[i] as usize][1]);
            p.clipb[i] = c[0] + (fr * k).min(n - 0.01);
            p.clipb_t[i] = self.t;
            p.clip[i] = clip;
            p.clip_t0[i] = self.t - unit(hash32(p.seed[i] ^ self.step_no)) * 3.0;
        } else if (p.clip_rate[i] - rate).abs() > 0.02 && rate > 0.01 {
            // the same clip at a new pace: keep the frame it is on
            let since = self.t - p.clip_t0[i];
            p.clip_t0[i] = self.t - since * p.clip_rate[i] / rate;
        }
        p.clip_rate[i] = rate;
    }

    /// whether the pack has clip `c` (a pack from before Mixamo's clips has only the first twenty)
    #[inline]
    pub(crate) fn has_clip(&self, c: u8) -> bool {
        self.clip[c as usize][0] > 0.5
    }

    /// a clip played once from its first frame at its own pace: a start, a stop, a turn (`what`). Until it ends nothing
    /// else is put on, and the person's pace follows it (ONCE_*)
    fn play_once(&mut self, i: usize, clip: u8, what: u8, rate: f32) {
        self.set_clip(i, clip, rate);
        let len = self.clip[clip as usize][1];
        let p = &mut self.p;
        p.clip_t0[i] = self.t;
        p.clip_rate[i] = rate;
        p.once[i] = what;
        p.once_t0[i] = self.t;
        p.once_end[i] = self.t + len / 30.0 / rate.max(0.1);
    }

    /// how far a person's stride carries them against the rig's: their size, and their body's legs (the Sketchfab people's)
    #[inline]
    fn stride_of(&self, i: usize) -> f32 {
        self.p.scale[i].max(0.5) * self.var_stride[self.p.variant[i] as usize]
    }

    /// metres a one-off clip of `c` carries this person, and its seconds at `rate`
    #[inline]
    fn once_reach(&self, i: usize, c: u8, rate: f32) -> (f32, f32) {
        let k = self.clip[c as usize];
        (k[2] * self.stride_of(i), k[1] / 30.0 / rate.max(0.1))
    }

    /// metres a second the clip playing once carries the person `u` of the way through it, so the feet keep to the
    /// ground: a start up from nothing (to twice its mean), a stop down to nothing, a turn at its mean
    pub(crate) fn once_speed(&self, i: usize, u: f32) -> f32 {
        let (st, t) = self.once_reach(i, self.p.clip[i], self.p.clip_rate[i]);
        match self.p.once[i] { ONCE_START => 2.0 * st / t * u, ONCE_STOP => 2.0 * st / t * (1.0 - u), ONCE_TURN => st / t, _ => 0.0 }
    }

    /// how far through the clip playing once (0 .. 1), or None if none is
    #[inline]
    pub(crate) fn once_u(&self, i: usize) -> Option<f32> {
        let p = &self.p;
        if p.once[i] == 0 || self.t >= p.once_end[i] {
            return None;
        }
        Some(((self.t - p.once_t0[i]) / (p.once_end[i] - p.once_t0[i]).max(0.05)).clamp(0.0, 1.0))
    }

    /// who walks Mixamo's starts, stops and turns: someone walking along with nothing on the head, not out for a run
    #[inline]
    fn plain_walker(&self, i: usize) -> bool {
        let p = &self.p;
        p.kind[i] == K_WALK && p.traits[i] & T_LOAD == 0 && p.flags[i] & (PF_JOG | PF_RUN) == 0 && self.has_clip(C_WALK_START)
    }

    /// the walk clip for this person at this speed, played so the feet keep up with the ground. Of the clips a person
    /// may walk, the one whose own pace is nearest theirs, so that a step is taken about as often as in the clip
    /// (Kobina, 22 Oct 2026: walking looked "slow and unnatural": the clip was drawn at random, and a person walking
    /// 1.0 m/s in the 1.3 m/s walk moved their legs in slow motion, one walking 1.45 m/s in the 0.9 m/s stroll scurried)
    pub(crate) fn walk_clip(&mut self, i: usize, speed: f32) {
        let p = &self.p;
        let (fl, tr, sd) = (p.flags[i], p.traits[i], p.seed[i]);
        let stride = p.scale[i].max(0.5) * self.var_stride[p.variant[i] as usize];
        // (a clip's own pace for this person: the metres a cycle covers, their size's, over its seconds)
        let pace = |c: u8| { let c = self.clip[c as usize]; if c[2] > 0.0 { c[2] * 30.0 / c[1] * stride } else { 1.1 } };
        let nearest = |cs: &[u8]| -> u8 {
            let mut best = (cs[0], f32::MAX);
            for &c in cs {
                let d = (speed / pace(c)).ln().abs();
                if d < best.1 { best = (c, d) }
            }
            best.0
        };
        let own = self.var_walk[p.variant[i] as usize];
        let female = self.var_f[p.variant[i] as usize] != 0;
        let mocap = self.has_clip(C_WALK_START);
        // The walk whose steps come nearest this person's cadence at this speed, of those that keep the feet on the
        // ground without playing far from their own pace. Measured: men 107 a minute at 1.36 m/s, women 115 at 1.26
        // (Mobbs et al. 2025), past seventy 104 and 112 at 1.12 (Hollman et al. 2011), children 140 at 1.27 (Smith et al.
        // 2016); the steps rising with the square root of the speed (a constant walk ratio). Chosen by speed alone, the
        // long-legged Sketchfab men took Mixamo's long steps 93 times a minute at 1.36 m/s: walking in slow motion
        // (Kobina, 23 Oct 2026: "people are moving slowly")
        let (cad0, v0) = if tr & T_CHILD != 0 { (140.0, 1.27) } else if tr & T_OLD != 0 { if female { (112.0, 1.12) } else { (104.0, 1.12) } }
            else if female { (115.0, 1.26) } else { (107.0, 1.36) };
        // (in ratios, not logarithms: the same order, at a division each. A walking person keeps their walk between the
        // fourth steps it is chosen on, and only its pace follows their speed: chosen every step for everyone it cost
        // 0.25 ms a step)
        let cur = p.clip[i];
        if (self.step_no.wrapping_add(i as u32)) & 3 != 0 && fl & (PF_JOG | PF_RUN) == 0 && speed <= 2.0 && tr & T_LOAD == 0
            && matches!(cur, C_WALK | C_WALK_F | C_WALK_BRISK | C_WALK_STROLL | C_WALK_F_QUICK | C_WALK_F_BRISK | C_WALK_HURRY)
        {
            let rate = speed / pace(cur);
            self.set_clip(i, cur, rate);
            return;
        }
        let want = cad0 * (speed.max(0.3) / v0).sqrt();
        let cadence = |cs: &[u8]| -> u8 {
            let mut best = (cs[0], f32::MAX);
            for &c in cs {
                if !self.has_clip(c) && c != cs[0] { continue }
                let rate = speed / pace(c);
                // (a loop is one cycle, two steps: tools/npc/mixamo_bake.mjs keeps one)
                let r = rate * 3600.0 / self.clip[c as usize][1] / want;
                let slow = (0.8 / rate).max(1.0);
                let quick = (rate / 1.3).max(1.0);
                let d = r.max(1.0 / r) * slow * slow * quick * quick;
                if d < best.1 { best = (c, d) }
            }
            best.0
        };
        let clip = if p.kind[i] == K_STRAY { C_WALK }
            // a jogger jogs, someone hurrying over a road breaks into the same easy run, a child at play runs (Mixamo's
            // happy run); a woman runs a woman's run past a jog; a man from a slow run to a fast one by speed
            else if fl & (PF_JOG | PF_RUN) != 0 || speed > 2.0 {
                if !mocap { nearest(&[C_JOG, C_RUN]) }
                else if tr & T_CHILD != 0 && fl & PF_JOG == 0 { C_RUN_PLAY }
                else if female { nearest(&[C_JOG, C_RUN_F]) }
                else { nearest(&[C_JOG, C_SPRINT, C_RUN, C_RUN_FAST]) }
            }
            else if tr & T_LOAD != 0 { if (sd >> 25) & 3 == 0 { C_WALK_LOAD } else { C_WALK_CARRY } }
            // the shuffle of an old man, the slowest of them; the others their age walk their own pace
            else if tr & T_OLD != 0 && self.var_f[p.variant[i] as usize] == 0 && speed < 0.98 { C_WALK_OLD }
            // reading a phone, not in a hurry
            else if tr & T_CHILD == 0 && sd >> 28 == 3 && fl & PF_DOG == 0 && speed < 1.25 { if female && mocap { C_WALK_PHONE_F } else { C_WALK_PHONE } }
            // on a call (in the right hand or the left), or the phone in the hand as they go
            else if tr & T_CHILD == 0 && sd >> 28 == 5 && fl & PF_DOG == 0 && speed < 1.7 && self.has_clip(C_WALK_HOLD) {
                match sd >> 24 & 15 { 0..=5 => C_WALK_CALL + female as u8, 6..=8 => C_WALK_CALL + 2, _ => C_WALK_HOLD }
            }
            // (the plain walk of their sex as well as their own: a person whose own walk is the brisk one, at a plain
            // walking pace, played it in slow motion). A woman has her own quick-stepping and brisk walks, a man his hurried one
            else if female && mocap { cadence(&[own, C_WALK_F, C_WALK_F_QUICK, C_WALK_F_BRISK]) }
            else if mocap { cadence(&[own, C_WALK_STROLL, C_WALK, C_WALK_BRISK, C_WALK_HURRY]) }
            else { nearest(&[C_WALK_STROLL, own, if female { C_WALK_F } else { C_WALK }, C_WALK_BRISK]) };
        let rate = speed / pace(clip);
        self.set_clip(i, clip, rate);
    }

    /// Who this is: which of the preset's people, in what colours and print, with which face, skin, hair, footwear
    /// and build. `jog`: out for a run, and dressed for it where the preset has such a person. `who`: D_*.
    /// A child is one of the same models drawn small, with a child's head for its body (the shader's), a child's
    /// face, cropped hair, and as often as not a school's colours.
    pub(crate) fn dress(&mut self, i: usize, seed: u32, jog: bool, who: u8) {
        if self.hum {
            return self.dress_human(i, seed, jog, who);
        }
        let nv = self.cfg.n_variant;
        let h = |k: u32| hash32(seed ^ k.wrapping_mul(0x9E37_79B9));
        // (the beach's own clothes only at the beach; a body to start from, which the outfit below replaces)
        let anywhere = |v: usize| self.var_kind[v] & VK_BEACH == 0;
        let n_any = (0..nv).filter(|&v| anywhere(v)).count().max(1);
        let mut variant = (0..nv).filter(|&v| anywhere(v)).nth(h(1) as usize % n_any).unwrap_or(0);
        let mut child = who == D_CHILD || ((who == D_ANY || who == D_BEACH) && !jog && self.cam.night < 0.5 && h(50) % 100 < 13);
        if who == D_BEACH && !child && (h(56) % 1000) as f32 <= self.beach_share * 1000.0 - 0.5 {
            let n_b = (0..nv).filter(|&v| !anywhere(v)).count();
            if n_b > 0 { variant = (0..nv).filter(|&v| !anywhere(v)).nth(h(57) as usize % n_b).unwrap_or(variant) }
        }
        if child {
            // a boy in one of the men's clothes, a girl in one of the women's: nothing formal, and where the preset has
            // them the shirt and shorts more often than not
            let girl = h(51) & 1 == 0;
            let fits = |v: usize| (self.var_f[v] != 0) == girl && self.var_kind[v] & (VK_FORMAL | VK_SUIT | VK_BEACH | VK_OWN) == 0;
            let n = (0..nv).filter(|&v| fits(v)).count();
            if n > 0 {
                variant = (0..nv).filter(|&v| fits(v)).nth(h(52) as usize % n).unwrap_or(variant);
                if let Some(v) = (0..nv).find(|&v| fits(v) && self.var_kind[v] & VK_SPORT != 0) {
                    if h(53) % 3 != 0 { variant = v }
                }
            } else {
                // no body a child is drawn on (High and Ultra: his Sketchfab people alone, Quality.peopleBuilt 0): a grown one
                child = false;
            }
        }
        if jog {
            if let Some(v) = (0..nv).find(|&v| self.var_kind[v] & VK_SPORT != 0) {
                if h(40) % 3 != 0 { variant = v }
            }
            // (the first outfit one runs in: the tee where the built people are, his Sketchfab man's tee where they are not)
            let plain = |v: usize| self.var_kind[v] & (VK_FORMAL | VK_DRESS | VK_SKIRT | VK_BEACH) == 0;
            if !plain(variant) { variant = (0..nv).find(|&v| plain(v)).unwrap_or(0) }
        }
        // Their sex, then what they wear, then a body that can wear it; a child keeps the body picked above and wears what
        // goes with it (the beach's own clothes are the beach's)
        let mut outfit = None;
        if self.var_kind[variant] & VK_BEACH == 0 {
            let o = if child {
                let (k, girl) = (self.var_kind[variant], self.var_f[variant] != 0);
                Some(if girl { if k & VK_DRESS != 0 { O_DRESS } else if k & VK_SKIRT != 0 { O_TOP_SKIRT } else { O_TOP_JEANS } }
                    else if k & VK_SPORT != 0 { O_TEE_SHORTS } else if h(58) & 1 == 0 { O_TEE_JEANS } else { O_TEE_CHINOS })
            } else {
                let woman = (h(60) % 1000) as f32 >= self.men_share * 1000.0;
                let o = if jog { Some(if woman { O_TOP_TROUSERS } else { O_TEE_SHORTS }) } else { self.pick_outfit(woman, unit(h(61)), who == D_BEACH) };
                // (a body of the preset's that can wear it, one of them at random)
                match o.and_then(|o| self.body_for(o, h(62)).map(|v| (o, v))) {
                    Some((o, v)) => { variant = v; Some(o) }
                    None => None,
                }
            };
            outfit = o.map(|o| (o, self.wear(o, seed, jog, child)));
        }
        let kind = self.var_kind[variant];
        let female = self.var_f[variant] != 0;
        let pick = |pal: &[u32], k: u32| pal[(h(k) >> 4) as usize % pal.len()];
        // per-person dye and wear
        let dye = |c: u32, k: u32| {
            let (r, g, b) = crate::util::hex(c);
            let m = 0.82 + 0.3 * unit(h(k));
            pack_rgb(r * m, g * m, b * m)
        };
        // (the palettes as the editor's clothing library has them: Sim::pal, P_*)
        let pal = &self.pal;
        let top = dye(if let Some((_, w)) = &outfit { w.top } else if kind & VK_DRESS != 0 { pick(&pal[P_DRESSES], 2) } else if kind & VK_FORMAL != 0 { pick(&pal[P_SHIRTS], 2) } else if kind & VK_SUIT != 0 { pick(&pal[P_DRESSES], 2) } else { pick(&pal[P_TOPS], 2) }, 3);
        let bottom = dye(if let Some((_, w)) = &outfit { w.bot } else if kind & VK_FORMAL != 0 { pick(&pal[P_SUITS], 4) } else if kind & VK_SKIRT != 0 { pick(&pal[P_DRESSES], 4) } else { pick(&pal[P_BOTTOMS], 4) }, 5);
        // A head load: about one woman in seven and one man in thirty carries a basin of goods, a tray, a tied bundle or a
        // sack (tools/npc/pack_models.py LOADS, optional-part bit 64). The goods take the outer colour, the basin or tray the bag's.
        const GOODS: [u32; 10] = [0xe8862a, 0xc22a1e, 0x8aa23a, 0xe0c040, 0xc99a5c, 0x8a6a48, 0xdfe9ef, 0xd8cf9a, 0xb08050, 0x2a2826];
        const BASINS: [u32; 8] = [0xe9e8e2, 0x8fb4d6, 0xb9bcc0, 0xa3a7ab, 0x3f8a5e, 0x2f62a8, 0xb4322a, 0xe0b838];
        // (nobody out and about carries one now: hawkers and porters do, as pieces of their own: hawk.rs. Kobina, 19 Dec 2026)
        let load = false;
        let uniform = child && h(54) % 100 < 55;
        // The face: one of its sex's eight, the two older men's and the older woman's less often
        let r = h(10) % 100;
        let (face, old) = if child { (if female { FACE_GIRL } else { FACE_BOY } + (h(31) & 1), false) } else if female {
            if r < 9 { (8 + OLD_F, true) } else { let k = h(31) % 7; (8 + if k >= OLD_F { k + 1 } else { k }, false) }
        } else if r < 12 { (OLD_M[(h(31) & 1) as usize], true) } else {
            let k = h(31) % 6;
            ([0, 1, 2, 3, 4, 6][k as usize], false)
        };
        let old = old && !jog;
        // Skin: a place on the scale from deep to light, most people in the middle of it, and a little of its own warmth
        let u = unit(h(30));
        let x = if u < 0.14 { u / 0.14 * 0.6 } else if u < 0.46 { 0.6 + (u - 0.14) / 0.32 * 0.9 } else if u < 0.80 { 1.5 + (u - 0.46) / 0.34 } else if u < 0.95 { 2.5 + (u - 0.80) / 0.15 * 0.9 }
            else { 3.4 + (u - 0.95) / 0.05 * 0.6 };
        let (k, t) = ((x as usize).min(3), x - (x as usize).min(3) as f32);
        let warm = 0.07 * (unit(h(32)) - 0.5);
        let skin = pack_rgb((SKIN[k][0] + (SKIN[k + 1][0] - SKIN[k][0]) * t) * (1.0 + warm), SKIN[k][1] + (SKIN[k + 1][1] - SKIN[k][1]) * t,
            (SKIN[k][2] + (SKIN[k + 1][2] - SKIN[k][2]) * t) * (1.0 - warm));
        // Hair: one of eight styles by how common each is; under a load or a cap only those that lie flat
        let (weights, flat) = if female { (self.hair_w[1], FLAT_F) } else { (self.hair_w[0], FLAT_M) };
        let cap = !load && !female && !old && h(15) % 100 < if child { 4 } else { 13 };
        let total: u32 = (0..8).filter(|&s| !(load || cap) || flat >> s & 1 != 0).map(|s| weights[s]).sum();
        let mut roll = h(13) % total.max(1);
        let mut style = 1u32;
        for s in 0..8 {
            if (load || cap) && flat >> s & 1 == 0 {
                continue;
            }
            if roll < weights[s] {
                style = s as u32;
                break;
            }
            roll -= weights[s];
        }
        if child {
            // schools keep hair short: a boy's shaved, low or faded; a girl's in plaited rows with a bun, a bun, or a puff
            let r = h(13) % 100;
            style = if female { if r < 45 { 4 } else if r < 75 { 1 } else { 0 } } else if r < 30 { 0 } else if r < 90 { 1 } else { 2 };
        }
        // black, a softer black, brown, grey
        let hair_col = if old && h(11) % 5 != 0 { 3 } else { match h(11) % 20 { 0..=13 => 0, 14..=18 => 1, _ => 2 } };
        let mut mask = 0u32;
        if cap { mask |= O_CAP }
        if female && !child && h(16) % 100 < 55 { mask |= O_JEWEL }
        if load { mask |= O_LOAD }
        // Footwear: a sandal, or the variant's closed shoe; the office and a run are no place for sandals
        let open = kind & VK_FORMAL == 0 && !jog && h(12) % 100 < match &outfit { Some((_, w)) => w.open, None => if female { 56 } else { 44 } };
        mask |= if open { O_OPEN } else { O_CLOSED };
        // (leather with a suit, an office shirt, a kaftan often: whatever the body's own closed shoe)
        let shoe_kind = if matches!(&outfit, Some((_, w)) if w.leather) { 1 } else { self.var_shoe[variant] };
        let shoe = if open { pick(&self.pal[P_SLIDES], 33) } else if uniform { 0x121214 } else { match shoe_kind { 1 => pick(&self.pal[P_LEATHER], 33), 2 => pick(&self.pal[P_FLATS], 33), _ => pick(&self.pal[P_TRAINERS], 33) } };
        // the sole: white under a trainer more often than not, dark under leather, the sandal's own
        let sole = if open { 1 + h(34) % 2 } else { match shoe_kind { 1 => 1, 2 => 1 + h(34) % 2, _ => if h(34) % 4 == 0 { 1 } else { 0 } } };
        // The outfit's pattern (src/npc/clothLook.ts PAT) and where (`worn`: 1 the top, a dress's bodice; 2 the bottom; 3
        // both in the one cloth), the garments, a tunic's or a skirt's length, the bottom's finish; the beach's own clothes
        // and a school's plain
        let (pattern, worn, garm, len, fin) = match &outfit {
            Some((_, w)) if uniform => (0, 0, w.garm & !(G_COLLAR | G_TUNIC | G_JACKET), 0, 0),
            Some((_, w)) => (w.pat, w.worn, w.garm, w.len, w.fin),
            None => (0, 0, 0, 0, 0),
        };
        let p = &mut self.p;
        p.variant[i] = variant as u8;
        // a school's colours are the same on every child of it, give or take the wash
        let wash = |c: u32, k: u32| {
            let (r, g, b) = crate::util::hex(c);
            let m = 0.94 + 0.1 * unit(h(k));
            pack_rgb(r * m, g * m, b * m)
        };
        p.c_top[i] = if uniform { wash(SCHOOL_TOP, 3) } else { top };
        // one cloth: the skirt is the top's
        p.c_bot[i] = if uniform { wash(SCHOOL_BOTTOM, 5) } else if let Some((_, w)) = &outfit { match w.bot_is { 1 => top, 2 => dye(w.out, 7), _ => bottom } }
            else if kind & VK_SUIT != 0 || worn == 3 { top } else { bottom };
        p.c_out[i] = if load { dye(pick(&GOODS, 21), 7) } else if let Some((_, w)) = &outfit { dye(w.out, 7) } else { dye(pick(&self.pal[P_SUITS], 6), 7) };
        p.c_acc[i] = if load { dye(pick(&BASINS, 22), 9) } else { dye(pick(&self.pal[P_BAGS], 8), 9) };
        // exact in a float: 24 bits
        p.look[i] = (face | (style + if female { 8 } else { 0 }) << 5 | mask << 9 | (pattern & 7) << 17 | worn << 20 | hair_col << 22) as f32;
        p.skin[i] = skin;
        p.shoe[i] = pack_hex(shoe);
        // (a child's head is its own shape, the vertices' aChild: its jaw and chin stay near the middle of the range)
        // (and what the outfits add: whether a woman, the garments, the length, the pattern's high bits, the finish)
        let worn_by = (female as u32) << 9 | garm << 10 | len << 16 | (pattern >> 3) << 18 | fin << 20;
        p.look2[i] = if child { sole | (3 + h(35) % 2) << 2 | (3 + h(36) % 2) << 5 | 1 << 8 | worn_by } else { sole | (h(35) % 8) << 2 | (h(36) % 8) << 5 | worn_by } as f32;
        // build: most people near the middle, some slight, some heavy; nobody out running is heavy (a body of its own
        // keeps its shape)
        let b = unit(h(37));
        p.build[i] = if kind & VK_OWN != 0 { 0.0 } else {
            (if child { -0.12 + 0.08 * b } else if jog { -0.08 + 0.1 * b } else if b < 0.16 { -0.12 + 0.06 * unit(h(38)) } else if b < 0.80 { -0.05 + 0.12 * unit(h(38)) } else { 0.08 + 0.2 * unit(h(38)) })
                + if female { 0.02 } else { 0.0 }
        };
        p.load[i] = 0;
        p.traits[i] = if load { T_LOAD } else { 0 } | if old { T_OLD } else { 0 } | if child { T_CHILD } else { 0 } | if uniform { T_UNIFORM } else { 0 };
        // a grown person's height; a child's, from about five years old to twelve (1.05 to 1.4 m)
        p.scale[i] = if child { 0.60 + 0.20 * unit(h(18)) } else { (if female { 0.93 } else { 0.99 }) + 0.09 * unit(h(18)) };
        p.seed[i] = seed;
        p.dog_col[i] = pack_hex(DOGS[(h(19) >> 4) as usize % DOGS.len()]);
    }

    /// Who this is, as Adam's people are (Sim::hum): an age group and a sex, then one of the live slots of that group
    /// by how common its outfit is (more of the office's where the vehicles outweigh the people on foot, of the beach's
    /// at the beach, of the sports' on a run), the slot's body and outfit as they are (no child is made of a grown body:
    /// the children and teens are bodies of their own); the colours from the palettes the outfit names, or its own (a
    /// police uniform's); the face, skin, hair and build as everyone's. About one in eighty of the grown people out and
    /// about is a police officer on foot where a police slot is live; nobody else wears a police slot's outfit.
    fn dress_human(&mut self, i: usize, seed: u32, jog: bool, who: u8) {
        let nv = self.cfg.n_variant;
        let h = |k: u32| hash32(seed ^ k.wrapping_mul(0x9E37_79B9));
        let woman = (h(60) % 1000) as f32 >= self.men_share * 1000.0;
        // the age group: a child with a parent is a child (now and then a teen); out and about by day about 13 in 100
        // are under 18, about 10 in 100 older; nobody old runs
        let r = h(50) % 1000;
        let want_age: u8 = if who == D_CHILD { if h(51) % 4 == 0 { 1 } else { 0 } }
            else if (who == D_ANY || who == D_BEACH) && !jog && self.cam.night < 0.5 && r < 130 { if r < 70 { 0 } else { 1 } }
            else if !jog && r >= 130 && r < (if who == D_TRADE { 430 } else { 230 }) { 3 } else { 2 };
        let want_police = who == D_ANY && !jog && want_age == 2 && h(63) % 80 == 0;
        let beach = who == D_BEACH;
        let (ped, veh) = self.g.activity(self.cam.x, self.cam.y);
        let office = (veh / ped.max(0.3) - 1.0).clamp(0.0, 2.0);
        let weight = |v: usize| -> f32 {
            let s = &self.slot[v];
            s.w * if s.flags & SF_DRESSY != 0 { if beach || jog { 0.1 } else { 1.0 + 0.8 * office } } else { 1.0 }
                * if s.flags & SF_BEACH != 0 { if beach { 4.0 } else { 0.0 } } else { 1.0 }
                * if jog && s.flags & SF_SPORT != 0 { 6.0 } else { 1.0 }
                // (a trader in any everyday outfit, those made for a load on the head first; hardly ever dressed up. Only a few
                // outfits are in the window at a time: those for loads alone put a whole market in one skirt, 19 Dec 2026)
                * if who != D_TRADE { 1.0 } else if s.flags & SF_DRESSY != 0 { 0.04 } else if s.flags & SF_LOAD == 0 { 0.7 } else { 1.0 }
        };
        let fits = |v: usize, age: u8, female: bool, police: bool| -> bool {
            let s = &self.slot[v];
            v < nv && s.live && s.age == age && s.female == female && (s.flags & SF_POLICE != 0) == police
        };
        // (the group wanted; then the grown people of that sex, then the other sex's: a slot of every group is not
        // always in the window)
        let tries: [(u8, bool, bool); 5] = [(want_age, woman, want_police), (want_age, woman, false), (2, woman, false), (want_age, !woman, false), (2, !woman, false)];
        let mut variant = usize::MAX;
        for (t, &(age, female, police)) in tries.iter().enumerate() {
            let tot: f32 = (0..nv).filter(|&v| fits(v, age, female, police)).map(weight).sum();
            if tot <= 0.0 {
                continue;
            }
            let mut roll = unit(h(52 + t as u32)) * tot;
            for v in (0..nv).filter(|&v| fits(v, age, female, police)) {
                variant = v;
                if roll < weight(v) { break; }
                roll -= weight(v);
            }
            break;
        }
        if variant == usize::MAX {
            // (nothing live of either sex: any live civilian slot, or the first)
            variant = (0..nv).find(|&v| self.slot[v].live && self.slot[v].flags & SF_POLICE == 0).unwrap_or(0);
        }
        let s = self.slot[variant];
        let female = s.female;
        let child = s.age == 0;
        let police = s.flags & SF_POLICE != 0;
        let old = s.age == 3;
        let pick = |pal: &[u32], k: u32| pal[(h(k) >> 4) as usize % pal.len()];
        let dye = |c: u32, k: u32| {
            let (r, g, b) = crate::util::hex(c);
            let m = 0.82 + 0.3 * unit(h(k));
            pack_rgb(r * m, g * m, b * m)
        };
        // a uniform's colours are the uniform's, washed a little; the rest from their palettes, dyed. (None in the wearer's
        // own skin's colour: tight brown trousers on a deep brown skin read as no trousers at all, 22 Dec 2026)
        let colour = |slot: usize, k: u32, skin: [f32; 3]| -> f32 {
            if s.fixed[slot] >= 0 {
                let (r, g, b) = crate::util::hex(s.fixed[slot] as u32);
                let m = 0.94 + 0.1 * unit(h(k));
                pack_rgb(r * m, g * m, b * m)
            } else {
                let (pal, at) = (&self.pal[s.pal[slot] as usize], (h(k) >> 4) as usize);
                let c = (0..pal.len()).map(|n| pal[(at + n) % pal.len()]).find(|&c| !like_skin(c, skin)).unwrap_or(pal[at % pal.len()]);
                dye(c, k + 1)
            }
        };
        // (nobody out and about carries one now: hawkers and porters do, as pieces of their own: hawk.rs. Kobina, 19 Dec 2026)
        let load = false;
        let uniform = child && !jog && h(54) % 100 < 55;
        // skin: as everyone's
        let u = unit(h(30));
        let x = if u < 0.14 { u / 0.14 * 0.6 } else if u < 0.46 { 0.6 + (u - 0.14) / 0.32 * 0.9 } else if u < 0.80 { 1.5 + (u - 0.46) / 0.34 } else if u < 0.95 { 2.5 + (u - 0.80) / 0.15 * 0.9 }
            else { 3.4 + (u - 0.95) / 0.05 * 0.6 };
        let (k, t) = ((x as usize).min(3), x - (x as usize).min(3) as f32);
        let warm = 0.07 * (unit(h(32)) - 0.5);
        let sk = [(SKIN[k][0] + (SKIN[k + 1][0] - SKIN[k][0]) * t) * (1.0 + warm), SKIN[k][1] + (SKIN[k + 1][1] - SKIN[k][1]) * t,
            (SKIN[k][2] + (SKIN[k + 1][2] - SKIN[k][2]) * t) * (1.0 - warm)];
        let skin = pack_rgb(sk[0], sk[1], sk[2]);
        // hair: one of the sex's eight by how common (the men's are the buzz cut, waves, the braids and the locs:
        // src/hair/slots.ts); under a load or a cap only those that lie flat; a schoolchild's short
        let (weights, flat) = if female { (self.hair_w[1], FLAT_F) } else { (self.hair_w[0], FLAT_M) };
        let cap = !load && !female && !old && s.flags & SF_HAT != 0 && h(15) % 100 < if police { 60 } else { 33 };
        let total: u32 = (0..8).filter(|&st| !(load || cap) || flat >> st & 1 != 0).map(|st| weights[st]).sum();
        let mut roll = h(13) % total.max(1);
        let mut style = 1u32;
        for st in 0..8 {
            if (load || cap) && flat >> st & 1 == 0 {
                continue;
            }
            if roll < weights[st] {
                style = st as u32;
                break;
            }
            roll -= weights[st];
        }
        if child {
            let r = h(13) % 100;
            style = if female { if r < 45 { 4 } else if r < 75 { 1 } else { 0 } } else if r < 30 { 0 } else if r < 90 { 1 } else { 2 };
        }
        let hair_col = if old && h(11) % 5 != 0 { 3 } else { match h(11) % 20 { 0..=13 => 0, 14..=18 => 1, _ => 2 } };
        let mut mask = O_CLOSED;
        if cap { mask |= O_CAP }
        if female && !child && !police && h(16) % 100 < 55 { mask |= O_JEWEL }
        if load { mask |= O_LOAD }
        let shoe = if s.fixed[2] >= 0 { colour(2, 33, sk) } else if uniform { pack_hex(0x121214) } else {
            pack_hex(pick(&self.pal[s.pal[2] as usize], 33))
        };
        let sole = match s.shoe { 1 => 1, 2 => 1 + h(34) % 2, _ => if h(34) % 4 == 0 { 1 } else { 0 } };
        let wash = |c: u32, k: u32| {
            let (r, g, b) = crate::util::hex(c);
            let m = 0.94 + 0.1 * unit(h(k));
            pack_rgb(r * m, g * m, b * m)
        };
        let top = if uniform { wash(SCHOOL_TOP, 3) } else { colour(0, 2, sk) };
        let bot = if uniform { wash(SCHOOL_BOTTOM, 5) } else { colour(1, 4, sk) };
        const GOODS: [u32; 10] = [0xe8862a, 0xc22a1e, 0x8aa23a, 0xe0c040, 0xc99a5c, 0x8a6a48, 0xdfe9ef, 0xd8cf9a, 0xb08050, 0x2a2826];
        const BASINS: [u32; 8] = [0xe9e8e2, 0x8fb4d6, 0xb9bcc0, 0xa3a7ab, 0x3f8a5e, 0x2f62a8, 0xb4322a, 0xe0b838];
        let out = if load { dye(pick(&GOODS, 21), 7) } else { colour(3, 6, sk) };
        // (the cap the top's palette's, a uniform's beret its own; a load's basin)
        let acc = if load { dye(pick(&BASINS, 22), 9) } else if police { colour(3, 8, sk) } else { dye(pick(&self.pal[P_TOPS], 8), 9) };
        let p = &mut self.p;
        p.variant[i] = variant as u8;
        p.c_top[i] = top;
        p.c_bot[i] = bot;
        p.c_out[i] = out;
        p.c_acc[i] = acc;
        // (no print, no garments of the built people's to switch, no face of theirs: Adam's are its own)
        p.look[i] = ((style + if female { 8 } else { 0 }) << 5 | mask << 9 | hair_col << 22) as f32;
        p.skin[i] = skin;
        p.shoe[i] = shoe;
        p.look2[i] = (sole | (h(35) % 8) << 2 | (h(36) % 8) << 5 | (female as u32) << 9 | ((s.flags & SF_SKIRT != 0) as u32) << 22) as f32;
        // build: Adam's bodies are their own shapes; a little either way
        let b = unit(h(37));
        p.build[i] = if child { -0.02 + 0.04 * b } else if jog { -0.04 + 0.05 * b } else if b < 0.16 { -0.06 + 0.03 * unit(h(38)) } else if b < 0.80 { -0.03 + 0.06 * unit(h(38)) } else { 0.04 + 0.1 * unit(h(38)) };
        p.load[i] = 0;
        p.traits[i] = if load { T_LOAD } else { 0 } | if old { T_OLD } else { 0 } | if child { T_CHILD } else { 0 } | if uniform { T_UNIFORM } else { 0 };
        // their heights are their bodies': a few per cent either way
        p.scale[i] = 0.97 + 0.06 * unit(h(18));
        p.seed[i] = seed;
        p.dog_col[i] = pack_hex(DOGS[(h(19) >> 4) as usize % DOGS.len()]);
    }

    /// whether variant `v` can wear outfit `o`: a Sketchfab body of its shape with the garments it needs, or a body built
    /// here of the shape it needs; of its sex, and not the beach's
    fn fits(&self, o: usize, v: usize) -> bool {
        let (k, of) = (self.var_kind[v], &OUTFITS[o]);
        if (self.var_f[v] != 0) != of.female || k & VK_BEACH != 0 {
            return false;
        }
        if k & VK_OWN != 0 { k & SHAPES == of.own && (k as u32 >> 10) & of.needs == of.needs } else { of.built != NO_BUILT && k & SHAPES == of.built }
    }

    /// one of the preset's bodies that can wear outfit `o` (by `h`), if any
    fn body_for(&self, o: usize, h: u32) -> Option<usize> {
        let nv = self.cfg.n_variant;
        let n = (0..nv).filter(|&v| self.fits(o, v)).count();
        if n == 0 { None } else { (0..nv).filter(|&v| self.fits(o, v)).nth(h as usize % n) }
    }

    /// what a man (or a woman) wears, by how common each outfit is (the editor's Clothing tab: out_w) among those a body
    /// of the preset's can wear; more suits and office shirts where the vehicles outweigh the people on foot (offices,
    /// not homes or markets: the activity map round the camera), shorts and beach shirts at the beach. None: nothing fits
    fn pick_outfit(&self, woman: bool, roll: f32, beach: bool) -> Option<usize> {
        let (ped, veh) = self.g.activity(self.cam.x, self.cam.y);
        let office = (veh / ped.max(0.3) - 1.0).clamp(0.0, 2.0);
        let w = |o: usize| -> f32 {
            let k = match o { O_SUIT => 1.0 + 1.5 * office, O_OFFICE => 1.0 + 0.8 * office, _ => 1.0 }
                * if beach { match o { O_TEE_SHORTS | O_BEACH => 3.0, O_SUIT | O_OFFICE => 0.1, _ => 1.0 } } else { 1.0 };
            self.out_w[o].max(0.0) * k
        };
        let nv = self.cfg.n_variant;
        for sex in [woman, !woman] {
            let can = |o: usize| OUTFITS[o].female == sex && (0..nv).any(|v| self.fits(o, v));
            let tot: f32 = (0..N_OUTFIT).filter(|&o| can(o)).map(w).sum();
            if tot <= 0.0 {
                continue;
            }
            let mut r = roll * tot;
            let mut got = None;
            for o in (0..N_OUTFIT).filter(|&o| can(o)) {
                got = Some(o);
                if r < w(o) { break; }
                r -= w(o);
            }
            return got;
        }
        None
    }

    /// The colours, pattern, garments, length and shoes of outfit `o` on someone (`seed`): out for a run (plain or a
    /// football shirt), a child (nothing formal, no print)
    fn wear(&self, o: usize, seed: u32, jog: bool, child: bool) -> Wear {
        let h = |k: u32| hash32(seed ^ (k + 101).wrapping_mul(0x85EB_CA6B));
        let pal = &self.pal;
        let pick = |p: usize, k: u32| { let v = &pal[p]; v[(h(k) >> 4) as usize % v.len()] };
        // a pattern from (pattern, how often) pairs
        let choose = |opts: &[(u32, u32)], k: u32| -> u32 {
            let tot: u32 = opts.iter().map(|o| o.1).sum();
            let mut r = h(k) % tot.max(1);
            for &(p, n) in opts {
                if r < n { return p; }
                r -= n;
            }
            0
        };
        let wax = || PAT_WAX[(h(9) >> 3) as usize % PAT_WAX.len()];
        let african = |k: u32| { let r = h(k) % 100; if r < 70 { wax() } else if r < 85 { PAT_KENTE } else { PAT_ADINKRA } };
        // trousers for a shirt worn out, a smock, a print shirt: dark ones, chinos or jeans
        let trousers = |k: u32| -> (u32, u32) { let r = h(k) % 100; if r < 45 { (pick(P_SUITS, k + 1), FIN_CHINO) } else if r < 75 { (pick(P_CHINOS, k + 1), FIN_CHINO) } else { (pick(P_JEANS, k + 1), FIN_JEANS) } };
        let mut w = Wear { top: pick(P_TOPS, 1), bot: pick(P_BOTTOMS, 2), out: pick(P_SUITS, 3), bot_is: 0, pat: 0, worn: 0, garm: 0, len: 0, fin: 0, leather: false, open: 44 };
        let tee = |w: &mut Wear, opts: &[(u32, u32)]| { w.pat = if jog { choose(&[(0, 70), (PAT_JERSEY, 30)], 4) } else { choose(opts, 4) }; };
        match o {
            O_TEE_JEANS => { tee(&mut w, &[(0, 58), (PAT_GRAPHIC, 24), (PAT_STRIPES, 10), (PAT_JERSEY, 8)]); w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS; }
            O_TEE_CHINOS => { tee(&mut w, &[(0, 62), (PAT_GRAPHIC, 22), (PAT_STRIPES, 10), (PAT_JERSEY, 6)]); w.bot = pick(P_CHINOS, 2); w.fin = FIN_CHINO; }
            O_POLO => {
                w.garm = G_COLLAR;
                w.pat = choose(&[(0, 80), (PAT_STRIPES, 20)], 4);
                if h(5) & 1 == 0 { w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS } else { w.bot = pick(P_CHINOS, 2); w.fin = FIN_CHINO }
            }
            O_TEE_SHORTS => {
                w.garm = G_SHORTS;
                tee(&mut w, &[(0, 45), (PAT_GRAPHIC, 25), (PAT_JERSEY, 22), (PAT_STRIPES, 8)]);
                let r = h(5) % 100;
                if jog || r < 15 { w.bot = pick(P_BOTTOMS, 2) } else if r < 75 { w.bot = pick(P_CHINOS, 2); w.fin = FIN_CHINO } else { w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS }
                w.open = 60;
            }
            O_OFFICE => {
                w.garm = G_COLLAR | G_SLEEVES;
                w.top = pick(P_SHIRTS, 1);
                w.pat = choose(&[(0, 55), (PAT_CHECKS, 22), (PAT_STRIPES, 8), (PAT_TIE, 15)], 4);
                w.bot = if h(5) % 100 < 60 { pick(P_SUITS, 2) } else { pick(P_CHINOS, 2) };
                w.fin = FIN_CHINO;
                w.leather = true;
                w.open = 0;
            }
            O_KAFTAN => {
                w.garm = G_SLEEVES | G_TUNIC;
                w.len = if h(6) % 100 < 65 { 2 } else { 3 };
                w.top = pick(P_KAFTANS, 1);
                // (matching trousers; one in ten in a print, worn over plain trousers)
                if h(7) % 100 < 10 { w.pat = african(8); w.bot = pick(P_SUITS, 2); } else { w.pat = if h(7) % 100 < 94 { PAT_KAFTAN } else { 0 }; w.bot_is = 1; }
                w.leather = h(5) & 1 == 0;
                w.open = 50;
            }
            O_BEACH => {
                w.garm = G_COLLAR | G_TUNIC | G_SHORTS;
                w.pat = if h(7) % 100 < 88 { PAT_BEACH } else { wax() };
                if h(5) % 100 < 70 { w.bot = pick(P_CHINOS, 2); w.fin = FIN_CHINO } else { w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS }
                w.open = 65;
            }
            O_SUIT => {
                w.garm = G_COLLAR | G_SLEEVES | G_JACKET;
                // (a white shirt mostly)
                w.top = if h(5) % 100 < 60 { 0xf4f3ee } else { pick(P_SHIRTS, 1) };
                w.out = pick(P_SUITS, 3);
                w.bot_is = 2;
                w.pat = if h(7) % 100 < 80 { PAT_TIE } else { 0 };
                w.fin = FIN_CHINO;
                w.leather = true;
                w.open = 0;
            }
            O_PRINT_SHIRT => {
                w.garm = G_TUNIC | if h(5) % 100 < 40 { G_COLLAR } else { 0 };
                w.pat = african(8);
                (w.bot, w.fin) = trousers(10);
            }
            O_SMOCK => {
                w.garm = G_TUNIC;
                w.len = 1;
                w.pat = PAT_SMOCK;
                (w.bot, w.fin) = trousers(10);
                w.leather = h(5) & 1 == 0;
            }
            O_TOP_JEANS | O_TOP_TROUSERS | O_PRINT_TOP => {
                w.pat = if o == O_PRINT_TOP { african(8) } else { choose(&[(0, 70), (PAT_STRIPES, 12), (PAT_GRAPHIC, 13), (PAT_CHECKS, 5)], 4) };
                if o == O_TOP_TROUSERS || (o == O_PRINT_TOP && h(5) % 100 < 40) {
                    if jog || h(6) & 1 == 0 { w.bot = pick(P_BOTTOMS, 2) } else { w.bot = pick(P_CHINOS, 2); w.fin = FIN_CHINO }
                } else { w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS }
                w.open = 56;
            }
            O_TOP_SKIRT => {
                w.garm = if h(5) % 100 < 80 { G_SLEEVES } else { 0 };
                w.len = [0, 0, 1, 1, 1, 2, 2, 0][(h(6) % 8) as usize];
                w.pat = choose(&[(0, 82), (PAT_STRIPES, 12), (PAT_GRAPHIC, 6)], 4);
                let r = h(7) % 100;
                if r < 50 { w.bot = pick(P_DRESSES, 2) } else if r < 80 { w.bot = pick(P_BOTTOMS, 2) } else { w.bot = pick(P_JEANS, 2); w.fin = FIN_JEANS }
                w.open = 56;
            }
            O_DRESS | O_PRINT_DRESS => {
                w.garm = if h(5) % 100 < if o == O_DRESS { 40 } else { 60 } { G_SLEEVES } else { 0 };
                w.len = if o == O_DRESS { [0, 0, 1, 1, 2][(h(6) % 5) as usize] } else { 1 + h(6) % 2 };
                w.top = pick(P_DRESSES, 1);
                w.bot_is = 1;
                w.pat = if o == O_PRINT_DRESS { african(8) } else { choose(&[(0, 80), (PAT_STRIPES, 8), (PAT_BEACH, 12)], 4) };
                w.open = 56;
            }
            O_KABA => {
                w.garm = G_SLEEVES | G_LONG;
                w.len = 3;
                w.top = pick(P_DRESSES, 1);
                w.bot_is = 1;
                w.pat = african(8);
                w.open = 56;
            }
            _ => {}
        }
        if child {
            // (a child: nothing formal, no print, no long skirt)
            if w.pat >= PAT_SMOCK { w.pat = 0 }
            w.garm &= G_SHORTS | G_SLEEVES;
            w.len = w.len.min(1);
        }
        // where the pattern is: the top (a dress's skirt is its bottom), both in one cloth
        w.worn = if w.pat == 0 { 0 } else if w.bot_is == 1 && w.pat != PAT_KAFTAN { 3 } else { 1 };
        w
    }

    pub(crate) fn remove_ped(&mut self, i: usize) {
        let p = &mut self.p;
        // (the slot's next one starts with no pose of this one's)
        p.hyaw[i] = 0.0;
        p.hpitch[i] = 0;
        p.lean[i] = 0;
        p.lean_to[i] = 0;
        p.brace[i] = 0.0;
        p.gaze[i] = Default::default();
        p.watch_t[i] = -1.0;
        p.drop_t[i] = -100.0;
        p.look_t[i] = 0.0;
        if p.kind[i] == K_STAND {
            let s = p.spot[i] as usize;
            if s != NONE as usize {
                self.spot_live[s >> 5] &= !(1 << (s & 31));
            }
        } else if p.kind[i] == K_AREA {
            let s = p.home[i] as usize;
            self.w_live[s >> 5] &= !(1 << (s & 31));
        } else if p.kind[i] >= K_HAWK {
            self.hawk_gone(i);
        } else {
            let k = p.e[i] as usize * 2 + if p.side[i] > 0 { 0 } else { 1 };
            self.eside_n[k] = self.eside_n[k].saturating_sub(1);
            if p.kind[i] == K_STRAY {
                p.n_stray -= 1;
            }
        }
        let p = &mut self.p;
        if p.load[i] != 0 && p.kind[i] < K_HAWK {
            self.hk.walking -= 1;
        }
        p.load[i] = 0;
        p.alive[i] = false;
        p.free.push(i as u32);
        p.n -= 1;
    }

    pub(crate) fn clear_peds(&mut self) {
        for i in 0..self.p.hi {
            if self.p.alive[i] {
                self.remove_ped(i);
            }
        }
        for k in 0..self.cross_edges.len() {
            self.e_cross[self.cross_edges[k] as usize] = NONE;
        }
        self.cross_edges.clear();
    }

    fn spawn_walker(&mut self, e: usize, side: i8, s: f32, seed: u32, kind: u8) -> bool {
        let Some(i) = self.spawn_walker_as(e, side, s, seed, kind, None) else { return false };
        // children go about in twos more often than alone: a second one beside the first, the same way at the same pace
        if self.p.traits[i] & T_CHILD != 0 && hash32(seed ^ 0xC41D) % 100 < 55 {
            self.spawn_walker_as(e, side, (s - 0.75).max(0.5), hash32(seed ^ 0x2C41D), kind, Some(i));
        }
        true
    }

    /// `lead`: the child this one walks with
    fn spawn_walker_as(&mut self, e: usize, side: i8, s: f32, seed: u32, kind: u8, lead: Option<usize>) -> Option<usize> {
        let (off, raise) = self.walk_off_at(e, side, seed, s)?;
        let i = self.p.alloc()?;
        let h = hash32(seed ^ 0x7777);
        // about one in fifty is out for a run
        let jog = kind == K_WALK && lead.is_none() && (h >> 20) % 50 == 0;
        // (a hawker walking a busy pavement, a porter near a station: hawk.rs)
        let load = if kind == K_WALK && lead.is_none() && !jog && self.cfg.hawkers > 0 {
            let a = self.g.at(e, s);
            self.load_for(a.x, a.y, seed, matches!(self.g.ecls[e], 2 | 3 | 4 | 9), false)
        } else { 0 };
        if load != 0 {
            self.dress_trader(i, seed, load);
            self.hk.walking += 1;
        } else {
            self.dress(i, seed, jog, if lead.is_some() { D_CHILD } else if kind == K_WALK { D_ANY } else { D_ADULT });
        }
        let p = &mut self.p;
        p.alive[i] = true;
        p.n += 1;
        p.kind[i] = kind;
        p.e[i] = e as u32;
        p.side[i] = side;
        p.dir[i] = if h & 1 == 0 { 1 } else { -1 };
        p.s[i] = s;
        p.off[i] = off;
        p.raise[i] = raise;
        p.state[i] = S_WALK;
        p.spot[i] = NONE;
        p.cnext[i] = NONE;
        p.clipb_t[i] = -10.0;
        p.flags[i] = 0;
        p.aside[i] = 0.0;
        p.aside_to[i] = 0.0;
        p.once[i] = 0;
        if kind == K_STRAY {
            p.speed[i] = 1.5 + 0.9 * unit(h.rotate_right(3));
            p.timer[i] = 6.0 + 14.0 * unit(h.rotate_right(5));
            p.flags[i] = PF_JAY;
            p.scale[i] = 0.8 + 0.25 * unit(h.rotate_right(7));
            p.dog_col[i] = pack_hex(DOGS[(h >> 9) as usize % 4]);
            p.n_stray += 1;
        } else {
            // Free walking speeds as measured (docs/research/walking.md): a near-normal spread about each group's mean
            // (z: three of the seed's numbers, mean 0, sd 1). Men 1.36 m/s, women 1.26 (the Kumasi street survey's
            // 1.34 and 1.19, Bohannon & Andrews' 1.36 to 1.43 and 1.31 to 1.39 for 20 to 59); past seventy men 1.10,
            // women 1.02; under a head load 0.95 (Lloyd et al.: 0.83 to 0.88 with heavy loads), a load in the hands
            // 1.10; one in seven grown people strolls (recreation and shopping 1.16 to 1.19 in New York)
            let z = (unit(h.rotate_right(3)) + unit(h.rotate_right(11)) + unit(h.rotate_right(19)) - 1.5) * 2.0;
            let female = self.var_f[p.variant[i] as usize] != 0;
            let tr = p.traits[i];
            let v = if tr & T_LOAD != 0 {
                if (seed >> 25) & 3 == 0 { 0.95 + 0.08 * z } else { 1.10 + 0.10 * z }
            } else if tr & T_OLD != 0 {
                // (a third of the old men frail and slow, 85 and over: 0.97 m/s and less, shorter steps; their shuffle)
                if female { 1.02 + 0.12 * z } else if (h >> 9) % 3 == 0 { 0.74 + 0.06 * z } else { 1.12 + 0.12 * z }
            } else if (h >> 24) % 7 == 0 {
                1.12 + 0.08 * z
            } else if female { 1.26 + 0.13 * z } else { 1.36 + 0.14 * z };
            p.speed[i] = v.clamp(0.8, 1.85);
            // one in nine crosses where and when it suits; one in sixteen is out with the dog
            if (h >> 12) % 9 == 0 { p.flags[i] |= PF_JAY }
            if jog {
                p.speed[i] = 2.5 + 0.8 * unit(h.rotate_right(3));
                p.flags[i] |= PF_JOG;
            } else if p.traits[i] & T_CHILD != 0 {
                // a child of six to twelve walks about as fast as a grown person on shorter legs, at more steps a minute
                // (1.2 to 1.35 m/s, 131 to 140 steps: Smith, Louw & Brink, Cape Town), and now and then runs (play)
                p.speed[i] = (1.27 + 0.12 * z).clamp(0.95, 1.6);
                p.play_key[i] = hash32(seed ^ 0x9A1);
                p.play_n[i] = 0;
                p.play[i] = -(2.0 + 18.0 * unit(hash32(seed ^ 0x9A2)));
            } else if (h >> 16) % 16 == 0 && self.cfg.dog_cap > 0 && p.load[i] == 0 { p.flags[i] |= PF_DOG }
            if let Some(l) = lead {
                // with the first: its way, its pace, its play, and its school's colours if it wears them
                p.dir[i] = p.dir[l];
                p.speed[i] = p.speed[l];
                p.play[i] = p.play[l];
                p.play_key[i] = p.play_key[l];
                p.play_n[i] = p.play_n[l];
                p.flags[i] = p.flags[l] & (PF_JAY | PF_JOG);
                if p.traits[l] & T_UNIFORM != 0 {
                    p.c_top[i] = p.c_top[l];
                    p.c_bot[i] = p.c_bot[l];
                    p.traits[i] |= T_UNIFORM;
                    p.look[i] = (p.look[i] as u32 & !(0x1F << 17)) as f32;
                }
            }
        }
        let k = e * 2 + if side > 0 { 0 } else { 1 };
        self.eside_n[k] = self.eside_n[k].saturating_add(1);
        let a = self.g.at(e, s);
        let z = self.g.z_at(e, s, side as f32 * off).0;
        let p = &mut self.p;
        p.x[i] = a.x - a.ty * side as f32 * off;
        p.y[i] = a.y + a.tx * side as f32 * off;
        p.z[i] = z + raise;
        self.ft.anew(i);
        p.h[i] = (a.tx * p.dir[i] as f32).atan2(-a.ty * p.dir[i] as f32);
        p.ox[i] = p.x[i];
        p.oy[i] = p.y[i];
        p.oz[i] = p.z[i];
        p.oh[i] = p.h[i];
        p.clip[i] = C_IDLE;
        p.clip_t0[i] = self.t;
        p.clip_rate[i] = 1.0;
        let sp = self.p.speed[i];
        self.walk_clip(i, sp);
        self.p.clipb_t[i] = -10.0;
        Some(i)
    }

    fn spawn_stander(&mut self, spot: usize, k: u32) -> bool {
        let g = &self.g;
        let (sx, sy, sz, hd, kind) = (g.sx[spot], g.sy[spot], g.sz[spot], g.shd[spot], g.skind[spot]);
        if sz.is_nan() {
            return false;
        }
        let Some(i) = self.p.alloc() else { return false };
        let seed = hash32(spot as u32 * 4 + k + 0x5107);
        self.dress(i, seed, false, D_ADULT);
        // the way the stall or the stop faces (clockwise from north), and across it
        let (fx, fy) = (hd.sin(), hd.cos());
        let (rx, ry) = (fy, -fx);
        let u = unit(hash32(seed ^ 1)) - 0.5;
        // k 0: the vendor behind the stall, or the first person waiting; k 1: the customer in front, or the next one
        // (a stop's pole and a stall stand at the kerb, facing the road: people keep to the side away from it)
        // Where they stand, in the furniture's own frame (src/render/props.ts: its front is the way it faces):
        // under a shelter in front of the bench; beside a stop's pole along the kerb; at a kiosk's counter; a stall's
        // vendor behind the table and a customer at its side. `face`: 0 the way it faces, 1 back at it, 2 across to it
        let (ahead, across, face, vendor) = match (kind, k) {
            (3, _) => (0.15 + 0.2 * u, (k as f32 - 1.0) * 0.85 + 0.2 * u, 0, false),
            (2, _) => (0.1 + 0.2 * u, (0.75 + k as f32 * 0.95) * if seed & 64 == 0 { 1.0 } else { -1.0 }, 0, false),
            (1, _) => (1.55 + 0.3 * u, k as f32 * 0.8 - 0.2 + 0.3 * u, 1, false),
            (_, 0) => (-0.8, 0.15 * u, 0, true),
            _ => (0.2 * u, 1.3 + 0.3 * u, 2, false),
        };
        let p = &mut self.p;
        p.alive[i] = true;
        p.n += 1;
        p.kind[i] = K_STAND;
        p.state[i] = S_STAND;
        p.spot[i] = spot as u32;
        p.flags[i] = if vendor { PF_VENDOR } else { 0 };
        p.cnext[i] = NONE;
        p.x[i] = sx + fx * ahead + rx * across;
        p.y[i] = sy + fy * ahead + ry * across;
        // (on the sidewalk's top where they stand on one: a stop's pole and its shelter stand on it, src/gen/roads.ts)
        p.z[i] = sz + 0.02 + self.g.walk_raise(p.x[i], p.y[i]);
        self.ft.stands(i, sz);
        let (dx, dy) = match face { 1 => (-fx, -fy), 2 => (-rx, -ry), _ => (fx, fy) };
        p.h[i] = dx.atan2(-dy) + u * 0.5;
        p.ox[i] = p.x[i];
        p.oy[i] = p.y[i];
        p.oz[i] = p.z[i];
        p.oh[i] = p.h[i];
        p.speed[i] = 0.0;
        let pick = hash32(seed ^ 2) % 10;
        let clip = if kind >= 2 { [C_IDLE, C_IDLE + 1, C_PHONE, C_IDLE + 3, C_IDLE + 2][(pick % 5) as usize] }
            else if vendor { [C_IDLE + 4, C_IDLE + 2, C_IDLE + 1, C_TALK + 1][(pick % 4) as usize] }
            else { [C_TALK, C_TALK + 2, C_IDLE + 1, C_PHONE][(pick % 4) as usize] };
        p.clip[i] = if clip == C_PHONE { phone_clip(&self.clip, self.var_f[p.variant[i] as usize] != 0, seed) } else { clip };
        p.clip_t0[i] = -unit(hash32(seed ^ 3)) * 8.0;
        p.clip_rate[i] = 0.9 + 0.2 * unit(hash32(seed ^ 4));
        p.clipb_t[i] = -10.0;
        true
    }

    /// Stock the sidewalks and the stalls within the radius, out of sight or far enough not to be seen arriving.
    pub(crate) fn spawn_peds(&mut self) {
        let r = self.cfg.ped_radius;
        let (cx, cy) = (self.cam.x + self.cam.vx, self.cam.y + self.cam.vy);
        let warm = self.warm > 0.0;
        let night = self.cam.night > 0.5;
        // ---- the hawkers at the lights every two seconds, and the people of the page's stands (hawk.rs)
        if self.cfg.hawkers > 0 && (warm || self.step_no % 40 < 8) {
            self.spawn_hawkers(cx, cy, r.min(220.0), warm, night);
        }
        if !self.hk.stands.is_empty() {
            self.spawn_stands(cx, cy, r, warm, night);
        }
        // (the stands' people are on top of the street's: a market neither empties the pavements nor is emptied by them;
        // and room kept for the hawkers at the lights: in a busy place the walkers would take every place there is)
        let street = self.cfg.street_cap();
        let walkers_cap = street - self.cfg.hawkers.min(street) + self.hk.n + self.hk.at_stands + self.bd.count();
        // ---- people at stalls, kiosks and stops (the same ones each time a place comes back into range)
        {
            let sg = &self.g.sgrid;
            let (i0, i1, j0, j1) = (sg.col(cx - r), sg.col(cx + r), sg.row(cy - r), sg.row(cy + r));
            let _ = SCELL;
            'spots: for j in j0..=j1 {
                for i in i0..=i1 {
                    let (c0, c1) = (self.g.sgrid.start[j * self.g.sgrid.w + i] as usize, self.g.sgrid.start[j * self.g.sgrid.w + i + 1] as usize);
                    for q in c0..c1 {
                        let s = self.g.sgrid.items[q] as usize;
                        // (a stall or a kiosk of traffic.bin: not where the page says where the stands are)
                        if self.spot_live[s >> 5] & (1 << (s & 31)) != 0 || (self.hk.on && self.g.skind[s] < 2) {
                            continue;
                        }
                        let (x, y) = (self.g.sx[s], self.g.sy[s]);
                        let d2 = (x - cx).powi(2) + (y - cy).powi(2);
                        if d2 > r * r {
                            continue;
                        }
                        let hsh = hash32(s as u32 ^ 0x51A7);
                        let kind = self.g.skind[s];
                        // a stall has its vendor more often than not, and sometimes a customer; a stop one to three waiting;
                        // more of both where the city is busy on foot, fewer where it is quiet
                        let busy = self.g.activity(x, y).0.clamp(0.3, 1.4);
                        let odds = |day: f32, dark: f32| (hsh % 100) as f32 * 0.1 < (if night { dark } else { day }) * busy;
                        let n = match kind {
                            2 | 3 => (((if night { hsh % 2 } else { hsh % 4 }) as f32 * busy.max(0.5) + 0.5) as u32).min(3),
                            0 => if odds(7.0, 3.0) { 1 + (hsh >> 8) % 4 / 3 } else { 0 },
                            _ => if odds(5.0, 2.0) { 1 + (hsh >> 8) % 5 / 4 } else { 0 },
                        };
                        if n == 0 || (!warm && d2 < 70.0 * 70.0 && self.cam.sees(x, y, self.g.sz[s] + 1.0, 2.0)) {
                            continue;
                        }
                        if self.p.n + n as usize > walkers_cap {
                            break 'spots;
                        }
                        self.spot_live[s >> 5] |= 1 << (s & 31);
                        for k in 0..n {
                            self.spawn_stander(s, k);
                        }
                    }
                }
            }
        }
        // ---- people away from the roads: in the markets, on the beaches and pitches, in yards (the same ones each time)
        {
            let wg = &self.g.wgrid;
            let (i0, i1, j0, j1) = (wg.col(cx - r), wg.col(cx + r), wg.row(cy - r), wg.row(cy + r));
            'area: for j in j0..=j1 {
                for i in i0..=i1 {
                    let (c0, c1) = (self.g.wgrid.start[j * self.g.wgrid.w + i] as usize, self.g.wgrid.start[j * self.g.wgrid.w + i + 1] as usize);
                    for q in c0..c1 {
                        let k = self.g.wgrid.items[q] as usize;
                        if self.w_live[k >> 5] & (1 << (k & 31)) != 0 {
                            continue;
                        }
                        let hsh = hash32(k as u32 ^ 0xA2EA_0077);
                        let kind = self.g.wkind[k];
                        // how many of a place's points have someone: a market is crowded, a yard has one or two
                        let (x, y, z) = (self.g.wx[k], self.g.wy[k], self.g.wz[k]);
                        let share = (match kind { 2 => 55, 1 => 22, 0 => 16, 3 => 14, _ => 30 } * if night { if kind == 4 { 6 } else { 3 } } else { 10 } / 10) as f32
                            * if kind == 4 { 1.0 } else { self.g.activity(x, y).0.clamp(0.4, 1.7) };
                        let share = share as u32;
                        let d2 = (x - cx).powi(2) + (y - cy).powi(2);
                        if hsh % 100 >= share || d2 > r * r || z.is_nan() || self.too_deep(k) || (!warm && d2 < 70.0 * 70.0 && self.cam.sees(x, y, z + 1.0, 2.0)) {
                            continue;
                        }
                        if self.p.n >= walkers_cap {
                            break 'area;
                        }
                        let Some(i) = self.p.alloc() else { break 'area };
                        let load = if self.cfg.hawkers > 0 && kind != 4 { self.load_for(x, y, hsh, false, kind == 2) } else { 0 };
                        if load != 0 {
                            self.dress_trader(i, hsh, load);
                            self.hk.walking += 1;
                        } else {
                            self.dress(i, hsh, false, if kind == 1 { D_BEACH } else { D_ANY });
                        }
                        self.w_live[k >> 5] |= 1 << (k & 31);
                        let p = &mut self.p;
                        p.alive[i] = true;
                        p.n += 1;
                        p.kind[i] = K_AREA;
                        p.state[i] = S_PAUSE;
                        p.timer[i] = unit(hsh.rotate_right(9)) * 9.0;
                        p.home[i] = k as u32;
                        p.e[i] = k as u32;
                        p.goal[i] = NONE;
                        p.spot[i] = NONE;
                        p.cnext[i] = NONE;
                        p.flags[i] = 0;
                        p.once[i] = 0;
                        p.speed[i] = 0.8 + 0.5 * unit(hsh.rotate_right(4));
                        p.x[i] = x;
                        p.y[i] = y;
                        p.z[i] = z + 0.02;
                        self.ft.anew(i);
                        p.h[i] = unit(hsh.rotate_right(12)) * core::f32::consts::TAU;
                        p.ox[i] = x;
                        p.oy[i] = y;
                        p.oz[i] = p.z[i];
                        p.oh[i] = p.h[i];
                        p.clip[i] = [C_IDLE, C_IDLE + 1, C_PHONE, C_TALK, C_IDLE + 3, C_TALK + 2][(hsh >> 20) as usize % 6];
                        if p.clip[i] == C_PHONE { p.clip[i] = phone_clip(&self.clip, self.var_f[p.variant[i] as usize] != 0, hsh) }
                        p.clip_t0[i] = -unit(hsh.rotate_right(6)) * 8.0;
                        p.clip_rate[i] = 0.9 + 0.2 * unit(hsh.rotate_right(14));
                        p.clipb_t[i] = -10.0;
                    }
                }
            }
        }
        // ---- walkers, by road section and side
        if self.p.n >= walkers_cap {
            return;
        }
        self.scan = self.scan.wrapping_add(1);
        let scan = self.scan;
        let mut budget = if warm { 60 } else { 8 };
        let time_f = if night { 0.3 } else { 1.0 };
        let (i0, i1, j0, j1) = (self.g.grid.col(cx - r), self.g.grid.col(cx + r), self.g.grid.row(cy - r), self.g.grid.row(cy + r));
        for j in j0..=j1 {
            for i in i0..=i1 {
                let (c0, c1) = (self.g.grid.start[j * self.g.grid.w + i] as usize, self.g.grid.start[j * self.g.grid.w + i + 1] as usize);
                for q in c0..c1 {
                    let e = self.g.grid.items[q] as usize;
                    if self.e_stamp[e] == scan {
                        continue;
                    }
                    self.e_stamp[e] = scan;
                    let cls = self.g.ecls[e];
                    let len = self.g.elen[e];
                    if cls > 13 {
                        continue;
                    }
                    if !self.g.has_profile(e) {
                        self.g.want(e);
                        continue;
                    }
                    if len < 6.0 {
                        continue;
                    }
                    let hs = hash32(e as u32 ^ scan.wrapping_mul(0xC2B2_AE35));
                    let mut inside = 0u32;
                    let mut at_u = -1.0f32;
                    for k in 0..4u32 {
                        let u = (k as f32 + unit(hash32(hs ^ k))) * 0.25 * len;
                        let a = self.g.at(e, u);
                        let d2 = (a.x - cx).powi(2) + (a.y - cy).powi(2);
                        if d2 < r * r {
                            inside += 1;
                            if (warm || d2 > 85.0 * 85.0 || !self.cam.sees(a.x, a.y, a.z + 1.0, 2.0)) && (at_u < 0.0 || hash32(hs ^ k) & 1 == 0) {
                                at_u = u;
                            }
                        }
                    }
                    if inside == 0 || at_u < 0.0 {
                        continue;
                    }
                    // people per 100 m of one side: more where it is built up, most on the shopping streets
                    let built = self.g.ebuilt[e] as f32 / 255.0;
                    // (and by how busy this part of the city is on foot: the activity map)
                    let u = at_u.clamp(1.5, len - 1.5);
                    let here = self.g.at(e, u);
                    // (0.6: so that the cap is met only in the busiest places and a quiet district is quiet)
                    let per100 = (0.35 + 4.2 * built) * match cls { 2 | 3 => 1.5, 4 | 9 => 1.3, 10 | 11 | 12 => 0.8, 13 => 0.5, _ => 0.6 } * time_f
                        * self.g.activity(here.x, here.y).0 * 0.6;
                    for (si, side) in [(0usize, 1i8), (1, -1)] {
                        // (over the part of it that is walked: a bridge may have no footway, nofoot.rs)
                        let want = per100 * len * 0.01 * inside as f32 * 0.25 * self.g.nofoot.open(e, side, len);
                        let target = (want + unit(hash32(e as u32 * 2 + si as u32 ^ 0x1234_5678))) as u8;
                        if self.eside_n[e * 2 + si] >= target {
                            continue;
                        }
                        if self.spawn_walker(e, side, u, hash32(hs ^ si as u32 ^ 0xFACE), K_WALK) {
                            budget -= 1;
                            if budget == 0 || self.p.n >= walkers_cap {
                                return;
                            }
                        }
                    }
                    // a stray dog, very rarely: one or two in the whole radius, on the back streets
                    if cls >= 10 && cls <= 12 && self.p.n_stray < 2 && self.cfg.dog_cap > 0 && hash32(hs ^ 0xD06) % 2600 == 0
                        && self.spawn_walker(e, 1, u, hash32(hs ^ 0xD06D), K_STRAY)
                    {
                        budget -= 1;
                    }
                }
            }
        }
    }

    /// a vehicle on road section `e` whose body is within `r` metres along it of `s` (from its first point) and across
    /// it within reach of `q` (right of its centre line, as people's places are)
    /// Vehicles on `e` within `r` of `s` along it (beyond their own half length) and near `q` across it: how far from the
    /// road's middle, on the side of `q`, someone must stand to be clear of them all (0: none near); and the same for
    /// those not wholly behind someone walking in direction `dir`
    fn vehicle_reach(&self, e: usize, s: f32, q: f32, r: f32, dir: i8) -> (f32, f32) {
        let len = self.g.elen[e];
        let sg = if q < 0.0 { -1.0 } else { 1.0 };
        let (mut need, mut need_ahead) = (0.0f32, 0.0f32);
        for d in 0..2u32 {
            let de = e as u32 * 2 + d;
            let (mut j, mut guard) = (self.de_tail[de as usize], 0);
            while j != NONE && guard < 24 {
                let ju = j as usize;
                // (not one standing still: it waits for them, and they go round it as round anything standing in their way
                // (crowd.rs). Waiting for it where the walls left no room to step aside, they and it stood for good)
                if self.v.v[ju] < 0.3 {
                    j = self.v.ahead[ju];
                    guard += 1;
                    continue;
                }
                let u = if d == 0 { self.v.s[ju] } else { len - self.v.s[ju] };
                let hl = self.v.len[ju] * 0.5;
                // (one coming towards them is seen a second and a half of its speed further off: stepping aside at a
                // walk takes that long)
                let coming = if d == 0 { s - u } else { u - s };
                if (u - s).abs() < hl + r + if coming > 0.0 { self.v.v[ju] * 1.5 } else { 0.0 } {
                    // (its middle across the road, in people's sense: left of the first-to-last direction is plus)
                    let right = self.g.lane_right_at(de, self.v.lane[ju], self.v.s[ju]) + self.v.shift[ju] + self.v.pull[ju] + self.v.dodge[ju];
                    let qv = if d == 0 { -right } else { right };
                    let hw = self.v.wid[ju] * 0.5;
                    if (qv - q).abs() < hw + 0.7 {
                        let clear = sg * qv + hw + 0.4;
                        need = need.max(clear);
                        if dir as f32 * (u - s) > -hl {
                            need_ahead = need_ahead.max(clear);
                        }
                    }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        // (and the game's player, its vehicles and whoever it has knocked down: game.rs)
        if self.gm.n > 0 {
            self.game_reach(e, s, q, r, dir, &mut need, &mut need_ahead);
        }
        (need, need_ahead)
    }

    /// is there a gap in the traffic on `e` at `s` (from its first point) long enough to cross in
    fn gap_ok(&self, e: usize, s: f32, need: f32) -> bool {
        let len = self.g.elen[e];
        for d in 0..2u32 {
            let de = e as u32 * 2 + d;
            if self.g.lanes(de) == 0 {
                continue;
            }
            let sd = if d == 0 { s } else { len - s };
            let mut j = self.de_tail[de as usize];
            let mut guard = 0;
            while j != NONE && guard < 24 {
                let ju = j as usize;
                let front = self.v.s[ju] + self.v.len[ju] * 0.5;
                let back = front - self.v.len[ju];
                if back < sd + 1.0 {
                    let dist = sd - front;
                    if dist < 1.5 {
                        return false; // on the crossing
                    }
                    let v = self.v.v[ju];
                    if v > 0.4 && dist / v < need {
                        return false;
                    }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        // (and the game's vehicles coming: the player's car does not stop for anyone)
        if self.gm.n > 0 {
            let a = self.g.at(e, s);
            let hw = self.g.ehw[e] + 1.0;
            for k in 0..self.gm.n {
                let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
                if o[9] != 1.0 {
                    continue;
                }
                let (dx, dy) = (o[0] - a.x, o[1] - a.y);
                let (u, vu, qv) = (dx * a.tx + dy * a.ty, o[7] * a.tx + o[8] * a.ty, -dx * a.ty + dy * a.tx);
                if qv.abs() > hw + o[5] {
                    continue;
                }
                if u.abs() < o[5] + 1.5 || (u * vu < 0.0 && vu.abs() > 0.4 && (u.abs() - o[5]) / vu.abs() < need + 1.0) {
                    return false;
                }
            }
        }
        true
    }

    /// whether person `i` stands within something of the game's that stands still (a car, a pole or a palm knocked
    /// down), body and all
    fn under_game_thing(&self, i: usize) -> bool {
        let (x, y) = (self.p.x[i], self.p.y[i]);
        (0..self.gm.n).any(|k| {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            if o[9] == crate::game::OK_PERSON || o[7].abs() + o[8].abs() > 0.7 {
                return false;
            }
            let (dx, dy) = (x - o[0], y - o[1]);
            (dx * o[3] + dy * o[4]).abs() < o[5] + 0.3 && (-dx * o[4] + dy * o[3]).abs() < o[6] + 0.3
        })
    }

    /// The most pressing vehicle that would run into someone crossing road section `e` at `s`, `q` left of its centre
    /// line on their way to `to`: one coming along it either way whose body will be over the rest of their way (or where
    /// they are) within DANGER_T and that could not stop short of them braking at STOP_DECEL (the game's vehicles, the
    /// player's car among them, are not taken to stop at all). How soon it is there (s), and the span across the road it
    /// takes (people's sense: left of the centre line is plus), its body and some room.
    fn cross_danger(&self, e: usize, s: f32, q: f32, to: f32) -> Option<(f32, f32, f32, f32, f32)> {
        let len = self.g.elen[e];
        let (lo, hi) = (q.min(to) - 0.3, q.max(to) + 0.3);
        let mut best: Option<(f32, f32, f32, f32, f32)> = None;
        for d in 0..2u32 {
            let de = e as u32 * 2 + d;
            let (mut j, mut guard) = (self.de_tail[de as usize], 0);
            while j != NONE && guard < 24 {
                let ju = j as usize;
                // (its middle along the road from the first point, and its front's distance from them, coming)
                let u = if d == 0 { self.v.s[ju] } else { len - self.v.s[ju] };
                let gap = if d == 0 { s - u } else { u - s } - self.v.len[ju] * 0.5;
                let vel = self.v.v[ju];
                if gap > -0.3 && vel > 2.0 {
                    let t = gap.max(0.0) / vel;
                    if t < DANGER_T && vel * vel / (2.0 * STOP_DECEL) > gap - 1.0 {
                        let right = self.g.lane_right_at(de, self.v.lane[ju], self.v.s[ju]) + self.v.shift[ju] + self.v.pull[ju] + self.v.dodge[ju];
                        let qv = if d == 0 { -right } else { right };
                        let w = self.v.wid[ju] * 0.5 + 0.35;
                        if qv + w > lo && qv - w < hi && best.is_none_or(|b| t < b.0) {
                            best = Some((t, qv - w, qv + w, self.v.x[ju], self.v.y[ju]));
                        }
                    }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        if self.gm.n > 0 {
            let a = self.g.at(e, s);
            for k in 0..self.gm.n {
                let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
                if o[9] != 1.0 {
                    continue;
                }
                let (dx, dy) = (o[0] - a.x, o[1] - a.y);
                let (u, vu) = (dx * a.tx + dy * a.ty, o[7] * a.tx + o[8] * a.ty);
                if u * vu >= 0.0 || vu.abs() < 2.0 {
                    continue;
                }
                let (c, sn) = (o[3] * a.tx + o[4] * a.ty, o[3] * a.ty - o[4] * a.tx);
                let (along, across) = (c.abs() * o[5] + sn.abs() * o[6], sn.abs() * o[5] + c.abs() * o[6]);
                let gap = u.abs() - along;
                let t = gap.max(0.0) / vu.abs();
                if gap < -0.3 || t >= DANGER_T {
                    continue;
                }
                // (where it is across the road, and where its drift across takes it by then)
                let qv = -dx * a.ty + dy * a.tx;
                let qv2 = qv + (-o[7] * a.ty + o[8] * a.tx) * t;
                let w = across + 0.35;
                let (vlo, vhi) = (qv.min(qv2) - w, qv.max(qv2) + w);
                if vhi > lo && vlo < hi && best.is_none_or(|b| t < b.0) {
                    best = Some((t, vlo, vhi, o[0], o[1]));
                }
            }
        }
        best
    }

    /// Whether a vehicle comes along road section `e` towards someone crossing it at `s` (`q` on their way to `to`) that
    /// will be over the rest of their way within five seconds, though it is no danger (it can stop): they quicken
    fn cross_coming(&self, e: usize, s: f32, q: f32, to: f32) -> bool {
        let len = self.g.elen[e];
        let (lo, hi) = (q.min(to) - 0.3, q.max(to) + 0.3);
        for d in 0..2u32 {
            let de = e as u32 * 2 + d;
            let (mut j, mut guard) = (self.de_tail[de as usize], 0);
            while j != NONE && guard < 24 {
                let ju = j as usize;
                let u = if d == 0 { self.v.s[ju] } else { len - self.v.s[ju] };
                let gap = if d == 0 { s - u } else { u - s } - self.v.len[ju] * 0.5;
                let vel = self.v.v[ju];
                if gap > 0.0 && vel > 1.5 && gap / vel < 5.0 {
                    let right = self.g.lane_right_at(de, self.v.lane[ju], self.v.s[ju]) + self.v.shift[ju] + self.v.pull[ju] + self.v.dodge[ju];
                    let qv = if d == 0 { -right } else { right };
                    let w = self.v.wid[ju] * 0.5 + 0.35;
                    if qv + w > lo && qv - w < hi {
                        return true;
                    }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        false
    }

    /// Someone crossing sees vehicle danger coming (cross_danger: it is there in `t_arr` s, over `vlo..vhi` across the
    /// road): in its way already, out of it the quicker way (the bold onwards); not yet, back to the kerb they left, a
    /// startled step or two back first when it is not on them, running when it is near; a bold few (not the old, not
    /// children) dart across when they can be past it in time
    fn react_crossing(&mut self, i: usize, t_arr: f32, vlo: f32, vhi: f32) {
        let p = &self.p;
        let (q, to, q0) = (p.cq[i], p.cq_to[i], p.cq0[i]);
        let sg = if to > q { 1.0 } else { -1.0 };
        let inside = q > vlo && q < vhi;
        // (past it, going on; and back out of it)
        let on = (if sg > 0.0 { vhi - q } else { q - vlo }).max(0.0);
        let back = if inside { if sg > 0.0 { q - vlo } else { vhi - q } } else { 0.0 };
        let sprint = (p.speed[i] * 2.9).max(3.8);
        let run = (p.speed[i] * 2.3).max(2.8);
        let bold = unit(hash32(p.seed[i] ^ 0xB01D)) * if p.traits[i] & (T_OLD | T_CHILD) != 0 { 0.3 } else { 1.0 };
        let r = if inside {
            if on / sprint < back / run || (bold > 0.6 && on / sprint < t_arr * 0.8) { R_SPRINT } else { R_BACK }
        } else if bold > 0.72 && on / sprint < t_arr - 0.4 {
            R_SPRINT
        } else if (q - q0).abs() < 0.6 || t_arr < 1.2 {
            R_BACK
        } else {
            R_STEP_BACK
        };
        // (backing away a while, facing it, each their own, where Mixamo's clip carries it)
        let back_t = if self.clip[C_WALK_BACK as usize][0] > 0.5 { STEP_BACK_T + (BACK_AWAY_T - STEP_BACK_T) * unit(hash32(self.p.seed[i] ^ 0xBAC5)) } else { STEP_BACK_T };
        let p = &mut self.p;
        p.react[i] = r;
        p.once[i] = 0;
        if r == R_SPRINT {
            p.flags[i] |= PF_RUN;
        } else {
            p.cq_to[i] = q0;
            p.react_t[i] = if r == R_STEP_BACK { back_t } else { STEP_BACK_T };
            if t_arr < 2.0 { p.flags[i] |= PF_RUN } else { p.flags[i] &= !PF_RUN }
        }
        // (running for it with something heavy on their head: it goes; Kobina's list, 7 Nov 2026: "Drop and Discard")
        if self.p.flags[i] & PF_RUN != 0 {
            self.drop_load(i);
        }
    }

    /// Someone braces for vehicle at (x, y) about to hit them (BRACE_T): turned away from it, the arms up before the face,
    /// the chin down, a little hunched, standing (the loop's top), and what they carry on their head let go
    fn begin_brace(&mut self, i: usize, x: f32, y: f32) {
        let p = &mut self.p;
        p.brace[i] = BRACE_HOLD;
        p.watch_x[i] = x;
        p.watch_y[i] = y;
        p.watch_t[i] = self.t + BRACE_HOLD;
        self.drop_load(i);
    }

    /// What person `i` carries on their head let go (in the game only: the game picks it up as a loose body where their
    /// head is, game.rs game_near; without the game nothing would show it falling, so they keep it)
    fn drop_load(&mut self, i: usize) {
        // (a hawker keeps theirs: the loose body the game makes is drawn from the people's pack, which has no such piece)
        if self.gm.n == 0 || self.p.traits[i] & T_LOAD == 0 || self.p.load[i] != 0 || self.street_off & 4 != 0 {
            return;
        }
        let p = &mut self.p;
        p.look[i] = (p.look[i] as u32 & !(O_LOAD << 9)) as f32;
        p.traits[i] &= !T_LOAD;
        p.drop_t[i] = self.t;
    }

    /// A vehicle of the game's about to hit someone walking or waiting by the road (within BRACE_T, its body over where
    /// they stand by then): where it is. Only those within 40 m of the player (the first obstacle): the game's vehicles
    /// are near them
    fn game_hit_soon(&self, i: usize) -> Option<(f32, f32)> {
        let (x, y) = (self.p.x[i], self.p.y[i]);
        let o0 = &self.gm.obs[4..4 + OB_REC];
        if (o0[0] - x).powi(2) + (o0[1] - y).powi(2) > 40.0 * 40.0 {
            return None;
        }
        for k in 0..self.gm.n {
            let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
            let sp2 = o[7] * o[7] + o[8] * o[8];
            if o[9] != 1.0 || sp2 < 9.0 || (o[2] - self.p.z[i]).abs() > 2.5 {
                continue;
            }
            // (where it will be in BRACE_T, against where they stand: its box, a body's room added)
            let (dx, dy) = (x - (o[0] + o[7] * BRACE_T), y - (o[1] + o[8] * BRACE_T));
            let (a, b) = (dx * o[3] + dy * o[4], -dx * o[4] + dy * o[3]);
            let (rx, ry) = (x - o[0], y - o[1]);
            let coming = rx * o[7] + ry * o[8] > 0.0;
            if coming && a.abs() < o[5] + 0.4 && b.abs() < o[6] + 0.4 {
                return Some((o[0], o[1]));
            }
        }
        None
    }

    /// The vehicle coming nearest in time along road section `e` towards someone at `s` (`q` across it), within WATCH_R
    /// and moving: where it is (east, north). For their head to follow it
    fn watch_vehicle(&self, e: usize, s: f32) -> Option<(f32, f32)> {
        let len = self.g.elen[e];
        let mut best: Option<(f32, f32, f32)> = None;
        for d in 0..2u32 {
            let de = e as u32 * 2 + d;
            let (mut j, mut guard) = (self.de_tail[de as usize], 0);
            while j != NONE && guard < 24 {
                let ju = j as usize;
                let u = if d == 0 { self.v.s[ju] } else { len - self.v.s[ju] };
                let gap = if d == 0 { s - u } else { u - s } - self.v.len[ju] * 0.5;
                let vel = self.v.v[ju];
                if gap > -1.0 && gap < WATCH_R && vel > 1.0 {
                    let t = gap.max(0.0) / vel;
                    if best.is_none_or(|b| t < b.0) {
                        best = Some((t, self.v.x[ju], self.v.y[ju]));
                    }
                }
                j = self.v.ahead[ju];
                guard += 1;
            }
        }
        if self.gm.n > 0 {
            let a = self.g.at(e, s);
            for k in 0..self.gm.n {
                let o = &self.gm.obs[4 + k * OB_REC..4 + (k + 1) * OB_REC];
                if o[9] != 1.0 {
                    continue;
                }
                let (dx, dy) = (o[0] - a.x, o[1] - a.y);
                let (u, vu) = (dx * a.tx + dy * a.ty, o[7] * a.tx + o[8] * a.ty);
                if u * vu >= 0.0 || vu.abs() < 1.0 || u.abs() > WATCH_R {
                    continue;
                }
                let t = (u.abs() - o[5]).max(0.0) / vu.abs();
                if best.is_none_or(|b| t < b.0) {
                    best = Some((t, o[0], o[1]));
                }
            }
        }
        best.map(|b| (b.1, b.2))
    }

    /// Where someone's head looks and how far they lean, each step (the pose: out.rs POSE_*): at the kerb the look round
    /// (the way the near lane's traffic comes from, the other way, the near way again, then now and again once more),
    /// following a vehicle that comes; crossing, the traffic of the half they are in, or what comes; walking on the
    /// carriageway, a look back at a vehicle coming up behind. Each their own pace (the old slower, children shorter and
    /// less careful). Kobina's list, 7 Nov 2026: "look right, look left, look right again", "visually track oncoming cars"
    fn pose_step(&mut self, i: usize) {
        let dt = STEP;
        let (st, e) = (self.p.state[i], self.p.e[i] as usize);
        if self.p.kind[i] != K_WALK || self.street_off & 4 != 0 {
            return;
        }
        let u = hash32(self.p.seed[i] ^ 0x10C4);
        let tr = self.p.traits[i];
        let (old, child) = (tr & T_OLD != 0, tr & T_CHILD != 0);
        let on_road = st == S_WAIT || st == S_CROSS || (st == S_WALK && self.p.off[i] + self.p.aside[i] < self.g.ehw[e] + 0.6);
        if on_road && (self.step_no.wrapping_add(i as u32)) & 3 == 0 && self.p.watch_t[i] < self.t + 0.3 {
            if let Some((x, y)) = self.watch_vehicle(e, self.p.s[i]) {
                self.p.watch_x[i] = x;
                self.p.watch_y[i] = y;
                self.p.watch_t[i] = self.t + 0.6;
            }
        }
        let p = &self.p;
        let (px, py, h) = (p.x[i], p.y[i], p.h[i]);
        let watching = p.watch_t[i] > self.t;
        let toward = |dx: f32, dy: f32| turn(h, dx.atan2(-dy)).clamp(-HEAD_MOST, HEAD_MOST);
        let mut yaw_to = 0.0f32;
        match st {
            S_WAIT => {
                let a = self.g.at(e, p.s[i]);
                let sg = if p.cq[i] < 0.0 { -1.0 } else { 1.0 };
                let (nx, ny) = (a.tx * sg, a.ty * sg);
                let k = if old { 1.4 } else { 1.0 };
                let (t1, t2, t3) = ((0.8 + 0.5 * unit(u)) * k, (0.7 + 0.5 * unit(u.rotate_right(7))) * k, (0.5 + 0.4 * unit(u.rotate_right(13))) * k);
                let lt = p.look_t[i];
                let careless = child && unit(u.rotate_right(3)) < 0.5;
                if watching && !careless && lt > t1 * 0.5 {
                    yaw_to = toward(p.watch_x[i] - px, p.watch_y[i] - py);
                } else if lt < t1 {
                    yaw_to = toward(nx, ny);
                } else if lt < t1 + t2 && !careless {
                    yaw_to = toward(-nx, -ny);
                } else if lt < t1 + t2 + t3 && !careless {
                    yaw_to = toward(nx, ny);
                }
                let again = t1 + t2 + t3 + 4.0 + 5.0 * unit(u.rotate_right(21));
                self.p.look_t[i] = if lt > again { 0.0 } else { lt + dt };
            }
            S_CROSS => {
                if watching {
                    yaw_to = toward(p.watch_x[i] - px, p.watch_y[i] - py);
                } else if !child || unit(u.rotate_right(5)) < 0.5 {
                    // (the way the traffic of the half they are in comes from)
                    let a = self.g.at(e, p.s[i]);
                    let sg = if p.cq[i] < 0.0 { -1.0 } else { 1.0 };
                    yaw_to = toward(a.tx * sg, a.ty * sg) * 0.8;
                }
            }
            S_WALK => {
                if watching && on_road && (p.aside_to[i] > 0.0 || p.aside_t[i] > 0.0 || p.flags[i] & PF_BLOCKED != 0) {
                    yaw_to = toward(p.watch_x[i] - px, p.watch_y[i] - py);
                }
            }
            _ => {}
        }
        let p = &mut self.p;
        p.hyaw[i] += (yaw_to - p.hyaw[i]).clamp(-HEAD_STEP, HEAD_STEP);
        if (self.step_no.wrapping_add(i as u32)) & 1 == 0 {
            if p.lean[i] < p.lean_to[i] { p.lean[i] += 1 } else if p.lean[i] > p.lean_to[i] { p.lean[i] -= 1 }
        }
        if p.brace[i] <= 0.0 {
            p.hpitch[i] = 0;
        }
    }

    fn begin_wait(&mut self, i: usize, why: u8, toward: u8) {
        let e = self.p.e[i] as usize;
        let Some((off2, _)) = self.walk_off_at(e, -self.p.side[i], self.p.seed[i], self.p.s[i]) else { return };
        let walking = self.p.state[i] == S_WALK && self.plain_walker(i);
        let p = &mut self.p;
        p.state[i] = S_WAIT;
        p.timer[i] = 0.0;
        p.wait_kind[i] = why;
        p.wait_d[i] = toward;
        p.cq[i] = p.side[i] as f32 * (p.off[i] + p.aside[i]);
        p.cq_to[i] = -(p.side[i] as f32) * off2;
        p.cvq[i] = 0.0;
        p.aside[i] = 0.0;
        p.aside_to[i] = 0.0;
        p.look_t[i] = 0.0;
        p.lean_to[i] = 0;
        p.flags[i] &= !PF_BLOCKED;
        // coming to a stop from a walk: on to a spot as far on as Mixamo's stop carries them, the stop played over the
        // last of the way (S_WAIT); else standing at once
        if walking {
            let c = if self.var_f[self.p.variant[i] as usize] != 0 { C_WALK_STOP_F } else { C_WALK_STOP };
            let (st, _) = self.once_reach(i, c, 1.0);
            let len = self.g.elen[e];
            let p = &mut self.p;
            p.s[i] = (p.s[i] + p.dir[i] as f32 * st).clamp(0.0, len);
            p.once[i] = ONCE_ARRIVE;
            return;
        }
        let rate = 0.9 + 0.2 * unit(hash32(p.seed[i] ^ 0x1D1E));
        self.set_clip(i, C_IDLE + (self.p.seed[i] >> 20 & 1) as u8, rate);
    }

    /// at the corner of node `n`: round it, back, or round it and across the arm just joined
    fn corner(&mut self, i: usize) {
        let g = &self.g;
        let e = self.p.e[i] as usize;
        let (dir, side) = (self.p.dir[i], self.p.side[i]);
        // walking towards the last point: the node is the section's end, and the way out of it is the reverse direction
        let (n, de_out) = if dir > 0 { (g.eb[e] as usize, e as u32 * 2 + 1) } else { (g.ea[e] as usize, e as u32 * 2) };
        let (a, b) = (g.noff[n] as usize, g.noff[n + 1] as usize);
        let deg = b - a;
        let Some(k) = (a..b).find(|&k| g.nadj[k] == de_out) else { self.p.dir[i] = -dir; return };
        if deg <= 1 {
            self.p.dir[i] = -dir;
            return;
        }
        // which side of the road, seen leaving the node along it: left = the next road anticlockwise
        let sigma = if dir < 0 { side } else { -side };
        let k2 = if sigma > 0 { if k + 1 == b { a } else { k + 1 } } else if k == a { b - 1 } else { k - 1 };
        let o = g.nadj[k2];
        let e2 = (o >> 1) as usize;
        let side2 = if o & 1 == 0 { -sigma } else { sigma };
        let r = self.rng.f();
        let len2 = self.g.elen[e2];
        let cr2 = self.g.nrad[n].min(0.45 * len2);
        let s2 = if o & 1 == 0 { cr2 } else { len2 - cr2 };
        let Some((off2, raise2)) = self.walk_off_at(e2, side2, self.p.seed[i], s2) else { self.p.dir[i] = -dir; return };
        if r < if deg == 2 { 0.03 } else { 0.08 } {
            self.p.dir[i] = -dir;
            return;
        }
        let k0 = e * 2 + if side > 0 { 0 } else { 1 };
        self.eside_n[k0] = self.eside_n[k0].saturating_sub(1);
        let k1 = e2 * 2 + if side2 > 0 { 0 } else { 1 };
        self.eside_n[k1] = self.eside_n[k1].saturating_add(1);
        self.g.want(e2);
        let p = &mut self.p;
        p.e[i] = e2 as u32;
        p.side[i] = side2;
        p.off[i] = off2;
        p.raise[i] = raise2;
        p.s[i] = s2;
        p.dir[i] = if o & 1 == 0 { 1 } else { -1 };
        // across the arm just joined (never at a plain bend of one road). The traffic to wait for runs into the node
        if deg >= 3 && r > 0.6 && self.g.ecls[e2] <= 12 && self.g.nocross_of(e2) & if o & 1 == 0 { 1 } else { 2 } == 0 {
            let stray = self.p.kind[i] == K_STRAY;
            if !stray || r > 0.85 {
                self.begin_wait(i, W_NODE, if o & 1 == 0 { 1 } else { 0 });
            }
        }
    }

    /// a trotro has pulled in at stop `k` of edge `e`: someone waiting there gets on, someone gets off and walks away
    pub(crate) fn stop_exchange(&mut self, e: usize, k: usize) {
        let spot = self.g.stop_spot[k];
        if self.rng.f() < 0.7 {
            // (the last one waiting stays: the spot is theirs to give back when it goes out of range)
            let (mut first, mut count) = (NONE, 0);
            for i in 0..self.p.hi {
                if self.p.alive[i] && self.p.kind[i] == K_STAND && self.p.spot[i] == spot {
                    count += 1;
                    first = i as u32;
                }
            }
            if count >= 2 {
                self.p.spot[first as usize] = NONE;
                self.remove_ped(first as usize);
            }
        }
        if self.rng.f() < 0.6 && self.p.n < self.cfg.street_cap() + self.hk.at_stands && self.g.has_profile(e) {
            let seed = self.rng.next();
            self.spawn_walker(e, self.g.stop_side[k], self.g.stop_u[k], seed, K_WALK);
        }
    }

    /// someone away from the roads: stands a while at a point, walks to one it is linked to, stands again
    fn step_area(&mut self, i: usize) {
        let dt = STEP;
        if self.p.state[i] == S_PAUSE {
            // (two pausing at one wander point stand apart, and step out of the way of anyone walking: crowd.rs)
            let w = self.p.e[i] as usize;
            let (ox, oy) = self.crowd_offset(i, false, None);
            self.p.x[i] = self.g.wx[w] + ox;
            self.p.y[i] = self.g.wy[w] + oy;
            self.p.timer[i] -= dt;
            let c = self.p.e[i] as usize;
            // (the tide has come up round them: they wait no longer. Asked every three seconds)
            let deep = self.step_no.wrapping_add(i as u32) & 63 == 0 && self.too_deep(c);
            if self.p.timer[i] <= 0.0 || deep {
                let (a, b) = (self.g.woff[c], self.g.woff[c + 1]);
                // one of the places a way leads to, by chance; the next that is not under the sea, where that one is; for one who stands in it
                // with every way as deep, straight up the sand to the nearest that is dry
                let mut to = NONE;
                if b > a {
                    let r = self.rng.below(b - a);
                    to = (0..b - a).map(|q| self.g.wadj[(a + (r + q) % (b - a)) as usize]).find(|&g| !self.too_deep(g as usize)).unwrap_or(NONE);
                }
                if to == NONE && self.too_deep(c) {
                    to = self.nearest_dry(c);
                }
                if to != NONE {
                    self.p.goal[i] = to;
                    self.p.state[i] = S_WALK;
                    let sp = self.p.speed[i];
                    self.walk_clip(i, sp);
                } else {
                    self.p.timer[i] = 6.0 + 24.0 * self.rng.f();
                }
            }
            return;
        }
        let gk = self.p.goal[i] as usize;
        let (gx, gy, gz) = (self.g.wx[gk], self.g.wy[gk], self.g.wz[gk] + 0.02);
        // (round whoever and whatever is in the way: crowd.rs; with no way round, back to the point they came from, to
        // choose again there)
        let (ox, oy) = self.crowd_offset(i, true, None);
        if self.cw.stuck[i] >= STUCK_STEPS {
            self.cw.stuck[i] = 0;
            if self.p.goal[i] != self.p.e[i] {
                self.p.goal[i] = self.p.e[i];
                return;
            }
        }
        let (dx, dy) = (gx + ox - self.p.x[i], gy + oy - self.p.y[i]);
        let d = (dx * dx + dy * dy).sqrt();
        let step = self.p.speed[i] * dt;
        if d <= step || gz.is_nan() || (gx - self.p.x[i]).hypot(gy - self.p.y[i]) <= step {
            let kind = self.g.wkind[gk];
            let wait = match kind { 2 => 0.5 + 6.0 * self.rng.f(), 4 => 8.0 + 40.0 * self.rng.f(), _ => 3.0 + 18.0 * self.rng.f() };
            let clip = [C_IDLE, C_IDLE + 1, C_PHONE, C_TALK, C_IDLE + 3, C_IDLE + 2][self.rng.below(6) as usize];
            let clip = if clip == C_PHONE { phone_clip(&self.clip, self.var_f[self.p.variant[i] as usize] != 0, self.p.seed[i]) } else { clip };
            let p = &mut self.p;
            p.x[i] = gx + ox;
            p.y[i] = gy + oy;
            p.e[i] = gk as u32;
            p.state[i] = S_PAUSE;
            p.timer[i] = wait;
            self.set_clip(i, clip, 1.0);
        } else {
            let p = &mut self.p;
            p.x[i] += dx / d * step;
            p.y[i] += dy / d * step;
            p.z[i] += (gz - p.z[i]) * (step / d).min(1.0);
            p.h[i] += turn(p.h[i], dx.atan2(-dy)) * 0.3;
        }
    }

    /// whether a wander point on a beach stands deeper in the sea than anyone wades in their clothes
    #[inline]
    fn too_deep(&self, k: usize) -> bool { self.g.wkind[k] == 1 && self.g.wz[k] < self.sea - WADE }

    /// the nearest wander point of a beach, within 60 m of this one, that is not too deep in the sea (NONE: there is none)
    fn nearest_dry(&self, c: usize) -> u32 {
        const FAR: f32 = 60.0;
        let (g, x, y) = (&self.g, self.g.wx[c], self.g.wy[c]);
        let w = &g.wgrid;
        let (mut best, mut to) = (FAR * FAR, NONE);
        for j in w.row(y - FAR)..=w.row(y + FAR) {
            for i in w.col(x - FAR)..=w.col(x + FAR) {
                for q in w.start[j * w.w + i] as usize..w.start[j * w.w + i + 1] as usize {
                    let k = w.items[q] as usize;
                    let d = (g.wx[k] - x).powi(2) + (g.wy[k] - y).powi(2);
                    if d < best && g.wkind[k] == 1 && !g.wz[k].is_nan() && !self.too_deep(k) {
                        (best, to) = (d, k as u32);
                    }
                }
            }
        }
        to
    }

    pub(crate) fn step_peds(&mut self) {
        let dt = STEP;
        // (everyone where they are, for keeping out of each other's way: crowd.rs)
        self.crowd_build();
        for k in 0..self.cross_edges.len() {
            self.e_cross[self.cross_edges[k] as usize] = NONE;
        }
        self.cross_edges.clear();
        let far2 = (self.cfg.ped_radius * 1.25).powi(2);
        let (cx, cy) = (self.cam.x + self.cam.vx, self.cam.y + self.cam.vy);
        for i in 0..self.p.hi {
            if !self.p.alive[i] {
                continue;
            }
            if (self.p.x[i] - cx).powi(2) + (self.p.y[i] - cy).powi(2) > far2 {
                self.remove_ped(i);
                continue;
            }
            // (down in the game: held where they were until it hands them back, game.rs)
            if self.p.flags[i] & PF_GAME != 0 {
                continue;
            }
            if self.p.kind[i] == K_AREA {
                self.step_area(i);
                continue;
            }
            if self.p.kind[i] == K_STALL {
                self.step_seated(i);
            }
            // (they have a step of their own, after everybody's: board.rs)
            if self.p.kind[i] == K_BOARD {
                continue;
            }
            if self.p.kind[i] == K_HAWK {
                self.step_hawk(i);
                continue;
            }
            // bracing for a hit they cannot escape: standing, turned away from it, the arms up before the face, the chin
            // down (the pose: out.rs), until it has passed
            if self.p.kind[i] == K_WALK && self.p.state[i] != S_STAND && self.street_off & 4 == 0 && self.gm.n > 0
                && (self.step_no.wrapping_add(i as u32)) & 1 == 0 && self.p.brace[i] <= 0.0
            {
                if let Some((x, y)) = self.game_hit_soon(i) {
                    self.begin_brace(i, x, y);
                }
            }
            if self.p.brace[i] > 0.0 {
                self.p.brace[i] -= dt;
                let p = &mut self.p;
                let away = (p.x[i] - p.watch_x[i]).atan2(-(p.y[i] - p.watch_y[i]));
                p.h[i] += turn(p.h[i], away) * 0.35;
                p.hyaw[i] *= 0.7;
                let cower = self.clip[C_COWER as usize][0] > 0.5;
                if cower {
                    // (Mixamo's cower, once, from its start: hunched, the hands before the face; the pose adds nothing)
                    let p = &mut self.p;
                    p.hpitch[i] = 0;
                    p.lean_to[i] = 0;
                    if p.lean[i] > 0 { p.lean[i] -= 1 }
                    if !(self.p.clip[i] == C_COWER && self.p.once[i] == ONCE_REACT) {
                        self.play_once(i, C_COWER, ONCE_REACT, 1.1);
                    }
                    if self.p.brace[i] <= 0.0 {
                        self.p.once[i] = 0;
                    }
                    continue;
                }
                p.hpitch[i] = if p.brace[i] > 0.0 { 2 } else { 0 };
                p.lean_to[i] = 2;
                if p.lean[i] < 2 { p.lean[i] += 1 }
                p.once[i] = 0;
                if p.brace[i] <= 0.0 {
                    p.lean_to[i] = 0;
                }
                self.set_clip(i, C_IDLE, 1.0);
                continue;
            }
            let state = self.p.state[i];
            if state == S_STAND {
                continue;
            }
            let e = self.p.e[i] as usize;
            let len = self.g.elen[e];
            // (`up`: how far over the road's own height, a sidewalk's)
            let (tx, ty, tz, up): (f32, f32, f32, f32);
            // whether they move the way they face, and for one walking along a road its way out across it and how far over
            // it may go (crowd.rs)
            let crowd: (bool, Option<(f32, f32, f32, f32)>);
            let mut face = f32::NAN;
            let mut pace = self.p.speed[i];
            // how much faster than its pace a person may close on where they should be (a corner cut, a change of side),
            // and the least pace it closes at
            let (mut catch, mut floor) = (1.7f32, 0.6f32);
            match state {
                S_WALK | S_PAUSE => {
                    if self.p.kind[i] == K_STRAY {
                        self.p.timer[i] -= dt;
                        if self.p.timer[i] <= 0.0 {
                            let pause = state == S_WALK;
                            self.p.state[i] = if pause { S_PAUSE } else { S_WALK };
                            self.p.timer[i] = if pause { 2.0 + 5.0 * self.rng.f() } else { 7.0 + 16.0 * self.rng.f() };
                        }
                    }
                    // (no way round what stands ahead of them: they stand while they choose another way (below), not walk into it)
                    let stuck = self.cw.stuck[i] > 0;
                    if self.p.state[i] == S_WALK && stuck && self.p.flags[i] & PF_BLOCKED == 0 {
                        pace = 0.0;
                        self.p.once[i] = 0;
                        self.set_clip(i, C_IDLE, 1.0);
                    } else if self.p.state[i] == S_WALK && self.p.flags[i] & PF_BLOCKED != 0 {
                        pace = 0.0;
                        self.p.once[i] = 0;
                        // (standing once their step aside is made: while it is being made, they walk it, below)
                        if (self.p.aside_to[i] - self.p.aside[i]).abs() < 0.05 {
                            self.set_clip(i, C_IDLE, 1.0);
                        }
                    } else if self.p.state[i] == S_WALK {
                        // a child at play: every so often a run of a few seconds (in free play children's bursts last 3 s
                        // at the median, 95% under 15: Bailey et al. 1995), on the sidewalk, not on the road; two who
                        // walk together run together
                        if self.p.traits[i] & T_CHILD != 0 && self.p.flags[i] & PF_JOG == 0 && self.p.kind[i] == K_WALK {
                            let on_road = self.p.off[i] < self.g.ehw[e] + 0.35;
                            let pl = &mut self.p.play[i];
                            if *pl > 0.0 {
                                *pl -= dt;
                                if *pl <= 0.0 || on_road {
                                    let k = hash32(self.p.play_key[i] ^ self.p.play_n[i].wrapping_mul(0x9E37));
                                    self.p.play[i] = -(8.0 + 25.0 * unit(k));
                                    self.p.play_n[i] += 1;
                                }
                            } else {
                                *pl += dt;
                                if *pl >= 0.0 && !on_road {
                                    let k = hash32(self.p.play_key[i] ^ self.p.play_n[i].wrapping_mul(0x9E37) ^ 0x51);
                                    self.p.play[i] = 1.5 + 3.0 * unit(k);
                                    self.p.play_n[i] += 1;
                                }
                            }
                            if self.p.play[i] > 0.0 {
                                pace = 2.4 + 0.9 * unit(self.p.play_key[i]);
                            }
                        }
                        // shots heard: away from them, at a run, back the way they came if they were going to them
                        if self.alarm[3] > self.t {
                            let (dx, dy) = (self.p.x[i] - self.alarm[0], self.p.y[i] - self.alarm[1]);
                            if dx * dx + dy * dy < self.alarm[2] * self.alarm[2] {
                                pace = 3.1 + 1.3 * unit(hash32(self.p.seed[i] ^ 0xA1A));
                                let (a, d) = (self.g.at(e, self.p.s[i]), self.p.dir[i] as f32);
                                if self.p.once[i] == 0 && (dx * a.tx + dy * a.ty) * d < -2.0 { self.p.dir[i] = -self.p.dir[i]; }
                            }
                        }
                        // in a turn: round, as far as its steps carry them (nearly on the spot); left or right, a little
                        // slower, its clip played at their pace; not hurried round a corner cut
                        if let Some(u) = self.once_u(i) {
                            if self.p.once[i] == ONCE_TURN {
                                pace = if self.p.clip[i] == C_TURN_ROUND { self.once_speed(i, u) } else { pace * 0.85 };
                                catch = 1.15;
                                floor = 0.1;
                            } else if self.p.once[i] == ONCE_START {
                                // (a start not over by the far kerb of a narrow road goes on carrying them at its speed)
                                pace = self.once_speed(i, u).min(pace);
                                catch = 1.15;
                                floor = 0.1;
                            }
                        }
                        let step = self.p.dir[i] as f32 * pace * dt;
                        let s0 = self.p.s[i];
                        self.p.s[i] = (s0 + step).clamp(0.0, len);
                        // (a level crossing shut for a train: they wait at the edge of its track, not walk on over it)
                        let mut rail_held = false;
                        if let Some(w) = self.g.rail_wait(e, s0, self.p.s[i], self.p.side[i] as f32 * self.p.off[i]) {
                            self.p.s[i] = w;
                            pace = 0.0;
                            rail_held = true;
                        }
                        // (a bridge with no footway: back the way they came, nofoot.rs)
                        if let Some(w) = self.g.nofoot.stop(e, self.p.side[i], s0, self.p.s[i]) {
                            self.p.s[i] = w;
                            self.p.dir[i] = -self.p.dir[i];
                        }
                        let cls = self.g.ecls[e];
                        // mid-block: a marked crossing as it is passed, or (the few who do) anywhere at all
                        let mut waiting = false;
                        if self.g.ecrossn[e] > 0 {
                            let c0 = self.g.ecross[e] as usize;
                            for c in c0..c0 + self.g.ecrossn[e] as usize {
                                let cs = self.g.cross_s[c];
                                if (s0 - cs) * (self.p.s[i] - cs) <= 0.0 && hash32(self.p.seed[i] ^ c as u32 ^ (self.t as u32 / 30)) % 10 < 4 {
                                    self.p.s[i] = cs;
                                    self.begin_wait(i, W_ZEBRA, 0);
                                    waiting = self.p.state[i] == S_WAIT;
                                }
                            }
                        }
                        if !waiting && self.p.flags[i] & PF_JAY != 0 && (2..=12).contains(&cls) && self.rng.f() < dt * 0.035
                            && self.p.s[i] > 6.0 && self.p.s[i] < len - 6.0 && self.g.nocross_of(e) & 4 == 0
                        {
                            self.begin_wait(i, W_GAP, 0);
                            waiting = self.p.state[i] == S_WAIT;
                        }
                        if !waiting {
                            let (to_node, n) = if self.p.dir[i] > 0 { (len - self.p.s[i], self.g.eb[e]) } else { (self.p.s[i], self.g.ea[e]) };
                            if to_node <= self.g.nrad[n as usize].min(0.45 * len) {
                                self.corner(i);
                            }
                        }
                        if rail_held {
                            self.p.once[i] = 0;
                            self.set_clip(i, C_IDLE, 1.0);
                        } else if self.once_u(i).is_none() {
                            self.p.once[i] = 0;
                            self.walk_clip(i, pace);
                        }
                    } else {
                        pace = 0.0;
                        self.set_clip(i, C_IDLE, 1.0);
                    }
                    let e = self.p.e[i] as usize;
                    let a = self.g.at(e, self.p.s[i]);
                    let mut q = self.p.side[i] as f32 * self.p.off[i];
                    // on the carriageway with a vehicle near (ahead, or coming up behind): out of its way, to the road's
                    // edge and as far past it as the vehicle's side reaches (a lorry pulled over to pass another), until it
                    // has gone by; and where the verge is not room enough, waiting for it. Stepped across at a walk, not
                    // in a jump (they used to walk on into it, and through the back of a lorry crawling beside them)
                    let hw = self.g.ehw[e];
                    let off = self.p.off[i];
                    if off < hw + 0.35 || self.p.aside[i] > 0.0 || self.p.aside_t[i] > 0.0 {
                        // each their own (Kobina, 7 Nov 2026: "they all take the dodging action, do the same thing at the
                        // same time, which looks unnatural"): how soon they react (the old slower, children quicker), how
                        // much further over than they must they go, how quickly they step, and how: walking on slower,
                        // stopping to step over, or hurrying over
                        let u = hash32(self.p.seed[i] ^ 0xA51D_E5);
                        let tr = self.p.traits[i];
                        let (old, child) = (tr & T_OLD != 0, tr & T_CHILD != 0);
                        let react = 0.15 + 0.75 * unit(u) + if old { 0.35 } else { 0.0 } - if child { 0.1 } else { 0.0 };
                        let extra = 0.45 * unit(u.rotate_right(8));
                        let rate = (0.8 + 0.9 * unit(u.rotate_right(16))) * if old { 0.7 } else { 1.0 };
                        if (self.step_no.wrapping_add(i as u32)) % 3 == 0 {
                            let (need, ahead) = if off < hw + 0.35 { self.vehicle_reach(e, self.p.s[i], q, 6.0 + pace.max(1.0) * 2.0, self.p.dir[i]) } else { (0.0, 0.0) };
                            // (no further out than the verge has room before a roof or a wall: walkroom.bin)
                            let out = (hw + ASIDE_MAX).min(hw + self.step_room(e, if self.p.side[i] > 0 { 0 } else { 1 }) - BODY_ROOM);
                            let want = if need > 0.0 { (need.max(hw + 0.3) + extra - off).clamp(0.0, (out - off).max(0.0)) } else { 0.0 };
                            if (want - self.p.aside_pend[i]).abs() > 0.05 {
                                // (a step out: after their moment to see it; back in: after a while once it has gone by)
                                self.p.aside_t[i] = if want > self.p.aside_to[i] { react } else { 0.3 + 0.9 * unit(u.rotate_right(4)) };
                                self.p.aside_pend[i] = want;
                            }
                            if ahead > out || ahead > off + self.p.aside[i] + 0.2 {
                                self.p.flags[i] |= PF_BLOCKED;
                            } else {
                                self.p.flags[i] &= !PF_BLOCKED;
                            }
                        }
                        if self.p.aside_t[i] > 0.0 {
                            self.p.aside_t[i] -= dt;
                            if self.p.aside_t[i] <= 0.0 {
                                self.p.aside_to[i] = self.p.aside_pend[i];
                            }
                        }
                        let da = self.p.aside_to[i] - self.p.aside[i];
                        // (quicker with the vehicle on them)
                        let hurry = if self.p.flags[i] & PF_BLOCKED != 0 { 1.4 } else { 1.0 };
                        self.p.aside[i] += da.clamp(-0.8 * rate * dt, rate * hurry * dt);
                        if da > 0.1 && pace > 0.3 {
                            let style = (u >> 24) % 20;
                            pace *= if style < 12 { 0.7 } else if style < 17 { 0.0 } else { 1.3 };
                        }
                        q = self.p.side[i] as f32 * (off + self.p.aside[i]);
                        // waiting for a vehicle to go by with a wall or a house at their back: most turn their back to it
                        // and face the road (Kobina, 7 Nov 2026: "sometime when close to walls they should turn their back
                        // against the wall"); the rest keep facing their way
                        if self.p.flags[i] & PF_BLOCKED != 0 && (self.p.aside_to[i] - self.p.aside[i]).abs() < 0.05
                            && off + self.p.aside[i] > hw + self.step_room(e, if self.p.side[i] > 0 { 0 } else { 1 }) - BODY_ROOM - 0.3
                            && unit(hash32(self.p.seed[i] ^ 0xBAC7)) < 0.65
                        {
                            let sg = self.p.side[i] as f32;
                            face = (a.ty * sg).atan2(a.tx * sg);
                        }
                    }
                    tx = a.x - a.ty * q;
                    ty = a.y + a.tx * q;
                    // (stepped aside off the pavement for a vehicle: down the kerb, as crossing; none over a railway
                    // crossing's track, where the sidewalk stops: Graph::kerb_keep)
                    tz = self.g.z_at(e, self.p.s[i], q).0;
                    up = self.p.raise[i] * kerb_up(q, hw) * self.g.kerb_keep(e, tx, ty);
                    // (passing whoever is ahead, over across the road no further than its sidewalk lets them: crowd.rs)
                    {
                        let k = if self.p.side[i] > 0 { 0 } else { 1 };
                        let sw = self.g.esw[e][k];
                        let kerb = if self.g.eflags[e] & if self.p.side[i] > 0 { F_KERB_L } else { F_KERB_R } != 0 { 0.2 } else { 0.0 };
                        let now = q.abs();
                        // (on a road without a sidewalk: no further out into it, over onto the verge if need be)
                        let (lo, hi) = if sw > 0.3 { (hw + kerb + 0.2, hw + kerb + sw - 0.2) } else if now < hw { (now, now + 0.9) } else { ((now - 0.6).max(hw + 0.2), now + 0.6) };
                        // (and no nearer a roof or a wall than a body's room: walkroom.bin)
                        let hi = hi.min(hw + self.step_room(e, k) - BODY_ROOM);
                        let sg = self.p.side[i] as f32;
                        // (moving: walking, or standing only because they found no way round: still looking for one)
                        crowd = (pace > 0.05 || (stuck && self.p.state[i] == S_WALK), Some((-a.ty * sg, a.tx * sg, (lo - now).min(0.0), (hi - now).max(0.0))));
                    }
                    // walking on the carriageway itself (a road with no sidewalk) or its verge, on its list for the drivers
                    // with those crossing it, going nowhere across it (Kobina, 22 Oct 2026: people "moving through the
                    // car"; a driver pulling over for someone coming the other way must see who is on the verge)
                    if q.abs() < self.g.ehw[e] + 1.3 {
                        let p = &mut self.p;
                        p.cs[i] = p.s[i];
                        p.cq[i] = q;
                        p.cvq[i] = 0.0;
                        if self.e_cross[e] == NONE {
                            self.cross_edges.push(e as u32);
                        }
                        self.p.cnext[i] = self.e_cross[e];
                        self.e_cross[e] = i as u32;
                    }
                }
                S_WAIT => {
                    self.p.timer[i] += dt;
                    // (something knocked down where they wait, a car of the game's left over the kerb: they give up waiting
                    // there and walk on, round it)
                    if (self.step_no.wrapping_add(i as u32)) % 10 == 0 && self.under_game_thing(i) {
                        self.p.state[i] = S_WALK;
                        self.p.dir[i] = -self.p.dir[i];
                    }
                    let a = self.g.at(e, self.p.s[i]);
                    // (stepped back from the kerb while a vehicle comes, by some: they show it they are waiting (Kobina's list,
                    // 7 Nov 2026: body language), no nearer a wall than a body's room)
                    let q0 = self.p.cq[i];
                    let back_room = (self.g.ehw[e] + self.step_room(e, if q0 < 0.0 { 1 } else { 0 }) - BODY_ROOM - q0.abs()).max(0.0);
                    let da = self.p.aside_to[i] - self.p.aside[i];
                    self.p.aside[i] += da.clamp(-0.6 * dt, 0.8 * dt);
                    let q = q0 + q0.signum() * self.p.aside[i].min(back_room);
                    tx = a.x - a.ty * q;
                    ty = a.y + a.tx * q;
                    tz = self.g.z_at(e, self.p.s[i], q).0;
                    up = self.p.raise[i] * self.g.kerb_keep(e, tx, ty);
                    pace = self.p.speed[i];
                    // (several waiting at one place stand apart, back from the road rather than out into it: crowd.rs)
                    let sg = if q < 0.0 { -1.0 } else { 1.0 };
                    // (back no nearer a roof or a wall than a body's room: walkroom.bin)
                    let back = (self.g.ehw[e] + self.step_room(e, if q < 0.0 { 1 } else { 0 }) - BODY_ROOM - q.abs()).clamp(0.0, 1.3);
                    crowd = (false, Some((-a.ty * sg, a.tx * sg, -0.05, back)));
                    // coming to the spot from a walk: walking on to it at their pace (not sprinting the corner cut), Mixamo's
                    // stop over the last of the way, its steps carrying them in at its speed, slowing to nothing; then
                    // standing, facing the road (Kobina, 23 Oct 2026: "people are moving slowly": the stop played while
                    // they slid up to 2.5 m/s to the spot)
                    let mut stopping = false;
                    if self.p.once[i] == ONCE_ARRIVE {
                        stopping = true;
                        let c = if self.var_f[self.p.variant[i] as usize] != 0 { C_WALK_STOP_F } else { C_WALK_STOP };
                        let (st, t) = self.once_reach(i, c, 1.0);
                        let d = (tx - self.p.x[i]).hypot(ty - self.p.y[i]);
                        if d <= st + pace * dt {
                            // (played as quick as starts it near their pace, up to twice its own)
                            let r = (pace / (2.0 * st / t).max(0.05)).clamp(1.0, 2.0);
                            self.play_once(i, c, ONCE_STOP, r);
                        } else {
                            self.walk_clip(i, pace);
                        }
                        catch = 1.0;
                    }
                    if self.p.once[i] == ONCE_STOP {
                        if let Some(u) = self.once_u(i) {
                            stopping = true;
                            pace = self.once_speed(i, u);
                            catch = 1.0;
                            floor = 0.05;
                        } else {
                            self.p.once[i] = 0;
                            let rate = 0.9 + 0.2 * unit(hash32(self.p.seed[i] ^ 0x1D1E));
                            self.set_clip(i, C_IDLE + (self.p.seed[i] >> 20 & 1) as u8, rate);
                        }
                    }
                    // facing the road once there (on the way, the way they go)
                    if !stopping {
                        let sg = -q.signum();
                        face = (-a.ty * sg).atan2(-a.tx * sg);
                    }
                    if (self.step_no.wrapping_add(i as u32)) % 5 == 0 && !stopping {
                        let jay = self.p.flags[i] & PF_JAY != 0;
                        let waited = self.p.timer[i];
                        let width = (q - self.p.cq_to[i]).abs();
                        let mut ok = true;
                        if self.p.wait_kind[i] == W_NODE && !jay {
                            let sig = self.g.esig[e][self.p.wait_d[i] as usize];
                            if sig != NO_SIG {
                                let (asp, left) = self.g.aspect(sig, self.sig_t);
                                ok = asp == 0 && left > width / 1.4 * 0.6;
                            }
                        }
                        let need = if jay { (2.3 - waited * 0.12).max(1.1) } else if self.p.wait_kind[i] == W_ZEBRA { (3.2 - waited * 0.35).max(1.5) } else { (4.6 - waited * 0.15).max(2.4) };
                        let go = ok && self.gap_ok(e, self.p.s[i], need);
                        // (a gap nearly there: some lean in and step to the kerb's edge, showing they are about to go)
                        let lean_in = !go && ok && unit(hash32(self.p.seed[i] ^ 0x1EA4)) < 0.6 && self.street_off & 4 == 0 && self.gap_ok(e, self.p.s[i], need * 0.55);
                        self.p.lean_to[i] = if lean_in { 3 + (self.p.seed[i] >> 9 & 1) as u8 } else { 0 };
                        // (the way they wait: some step back while it is not clear, some look at their phone after a while)
                        let style = unit(hash32(self.p.seed[i] ^ 0x5714));
                        self.p.aside_to[i] = if lean_in { -0.12 } else if !go && style < 0.35 && self.street_off & 4 == 0 { 0.3 + 0.25 * style } else { 0.0 };
                        if !go && waited > 8.0 && style > 0.75 && self.has_clip(C_PHONE) && !on_phone(self.p.clip[i]) && self.street_off & 4 == 0 {
                            self.set_clip(i, phone_clip(&self.clip, self.var_f[self.p.variant[i] as usize] != 0, self.p.seed[i]), 1.0);
                        }
                        if go {
                            self.p.state[i] = S_CROSS;
                            self.p.lean_to[i] = 0;
                            self.p.cq0[i] = q0;
                            self.p.react[i] = R_NONE;
                            self.p.aside[i] = 0.0;
                            self.p.aside_to[i] = 0.0;
                            if jay && self.rng.f() < 0.35 {
                                self.p.flags[i] |= PF_RUN;
                            }
                            let sp = self.p.speed[i] * if self.p.flags[i] & PF_JOG != 0 { 1.05 } else if self.p.flags[i] & PF_RUN != 0 { 2.3 } else { CROSS_PACE };
                            // stepping off from standing: Mixamo's start, then the walk
                            if self.plain_walker(i) && waited > 1.0 {
                                // (played as quick as ends it near their pace, up to 1.6 times its own: Mixamo's start
                                // reaches only a slow walk)
                                let c = if self.var_f[self.p.variant[i] as usize] != 0 { C_WALK_START_F } else { C_WALK_START };
                                let (st, t) = self.once_reach(i, c, 1.0);
                                let r = (sp / (2.0 * st / t).max(0.05)).clamp(1.0, 1.6);
                                self.play_once(i, c, ONCE_START, r);
                            } else {
                                self.walk_clip(i, sp);
                            }
                        } else if waited > 45.0 {
                            self.p.state[i] = S_WALK;
                        }
                    }
                }
                _ => {
                    // crossing: straight over, on the crossed edge's list for the drivers
                    let run = self.p.flags[i] & PF_RUN != 0;
                    pace = self.p.speed[i] * if self.p.flags[i] & PF_JOG != 0 { 1.05 } else if run { 2.3 } else { CROSS_PACE };
                    if self.p.once[i] == ONCE_START {
                        if let Some(u) = self.once_u(i) {
                            // (the start's steps carry them off at its speed)
                            pace = self.once_speed(i, u).min(pace);
                        } else {
                            self.p.once[i] = 0;
                            self.walk_clip(i, pace);
                        }
                    }
                    // ---- a vehicle coming that will not stop short of them: looked for every other step; then back to the
                    // kerb they left (a startled step or two back first, facing it, when it is not on them yet), or over at
                    // a sprint
                    let danger = if self.p.react[i] == R_NONE && (self.step_no.wrapping_add(i as u32)) & 1 == 0 && self.street_off & 4 == 0 {
                        self.cross_danger(e, self.p.s[i], self.p.cq[i], self.p.cq_to[i])
                    } else {
                        None
                    };
                    if let Some((t_arr, vlo, vhi, vx, vy)) = danger.filter(|d| d.0 < BRACE_T && self.p.cq[i] > d.1 && self.p.cq[i] < d.2) {
                        // (it is on them: no way out of its way in time)
                        let _ = (t_arr, vlo, vhi);
                        self.begin_brace(i, vx, vy);
                    } else if let Some((t_arr, _, _, vx, vy)) = danger {
                        self.p.watch_x[i] = vx;
                        self.p.watch_y[i] = vy;
                        self.p.watch_t[i] = self.t + 2.0;
                        // (not everyone at once: a moment to take it in, the old longer, children shorter; and some freeze
                        // where they stand, more of them the nearer it looms)
                        let u = unit(hash32(self.p.seed[i] ^ 0x5EE5 ^ self.step_no));
                        let tr = self.p.traits[i];
                        let fz = unit(hash32(self.p.seed[i] ^ 0xF4EE));
                        let freeze = fz < 0.18 || (t_arr < 1.6 && fz < 0.5) || (tr & T_OLD != 0 && fz < 0.4);
                        self.p.react[i] = if freeze { R_FREEZE } else { R_SEEN };
                        self.p.react_t[i] = if freeze { 0.35 + 0.5 * u } else { 0.12 + 0.5 * u + if tr & T_OLD != 0 { 0.3 } else if tr & T_CHILD != 0 { -0.05 } else { 0.0 } };
                        if freeze && self.has_clip(C_REACT) {
                            // (Mixamo's startle, once: a jolt, the hands up, the head round to it, right or left of them)
                            let h = self.p.h[i];
                            let left = (vx - self.p.x[i]) * h.cos() + (vy - self.p.y[i]) * h.sin() > 0.0;
                            self.play_once(i, if left { C_REACT_L } else { C_REACT }, ONCE_REACT, 1.15);
                            self.p.react_t[i] = 0.7 + 0.5 * u;
                        }
                    }
                    if self.p.react[i] == R_FREEZE {
                        pace = 0.0;
                        if self.p.once[i] != ONCE_REACT {
                            self.p.once[i] = 0;
                            self.set_clip(i, C_IDLE, 1.0);
                        }
                    }
                    if self.p.react[i] == R_SEEN || self.p.react[i] == R_FREEZE {
                        self.p.react_t[i] -= dt;
                        if self.p.react_t[i] <= 0.0 {
                            match self.cross_danger(e, self.p.s[i], self.p.cq[i], self.p.cq_to[i]) {
                                Some((t_arr, vlo, vhi, vx, vy)) => {
                                    self.p.watch_x[i] = vx;
                                    self.p.watch_y[i] = vy;
                                    self.p.watch_t[i] = self.t + 2.0;
                                    self.react_crossing(i, t_arr, vlo, vhi);
                                }
                                None => self.p.react[i] = R_NONE,
                            }
                        }
                    }
                    // (a vehicle coming that will stop for them or is still far: a quicker pace to be over ahead of it, each
                    // their own; looked at every fourth step)
                    if self.p.react[i] == R_NONE && (self.step_no.wrapping_add(i as u32)) & 3 == 0 && self.street_off & 4 == 0 {
                        if self.cross_coming(e, self.p.s[i], self.p.cq[i], self.p.cq_to[i]) {
                            if self.p.flags[i] & PF_HURRY == 0 {
                                self.p.flags[i] |= PF_HURRY;
                                let sp = pace * (1.25 + 0.3 * unit(hash32(self.p.seed[i] ^ 0x4077)));
                                self.walk_clip(i, sp);
                            }
                        }
                    }
                    if self.p.react[i] == R_NONE && self.p.flags[i] & PF_HURRY != 0 {
                        pace *= 1.25 + 0.3 * unit(hash32(self.p.seed[i] ^ 0x4077));
                    }
                    match self.p.react[i] {
                        R_STEP_BACK => {
                            pace = STEP_BACK_PACE;
                            self.p.react_t[i] -= dt;
                            // (facing the way they were going: Mixamo's backing away, at their pace; else the walk played
                            // backwards)
                            let sg = (self.p.cq0[i] - self.p.cq[i]).signum();
                            let a = self.g.at(e, self.p.s[i]);
                            face = (a.ty * sg).atan2(a.tx * sg);
                            if self.has_clip(C_WALK_BACK) {
                                pace = BACK_AWAY_PACE;
                                let c = self.clip[C_WALK_BACK as usize];
                                let cp = if c[2] > 0.0 { c[2] * 30.0 / c[1] * self.stride_of(i) } else { 0.41 };
                                self.set_clip(i, C_WALK_BACK, (pace / cp.max(0.1)).clamp(0.6, 2.2));
                            } else {
                                self.set_clip(i, C_WALK, -0.7);
                            }
                            self.p.once[i] = 0;
                            if self.p.react_t[i] <= 0.0 {
                                self.p.react[i] = R_BACK;
                                let sp = pace.max(self.p.speed[i] * if run { 2.3 } else { 1.3 });
                                self.walk_clip(i, sp);
                            }
                        }
                        R_BACK => {
                            let u = unit(hash32(self.p.seed[i] ^ 0xBAC4));
                            pace = self.p.speed[i] * if run { 2.0 + 0.6 * u } else { 1.15 + 0.35 * u };
                            if (self.step_no.wrapping_add(i as u32)) & 7 == 0 {
                                self.walk_clip(i, pace);
                            }
                        }
                        R_SPRINT => {
                            pace = (self.p.speed[i] * (2.5 + 0.7 * unit(hash32(self.p.seed[i] ^ 0x5B71)))).max(3.5);
                            if (self.step_no.wrapping_add(i as u32)) & 7 == 0 {
                                self.walk_clip(i, pace);
                            }
                        }
                        _ => {}
                    }
                    let (q, to) = (self.p.cq[i], self.p.cq_to[i]);
                    let dq = to - q;
                    let a = self.g.at(e, self.p.s[i]);
                    let hw = self.g.ehw[e];
                    if dq.abs() <= pace * dt {
                        let k0 = e * 2 + if self.p.side[i] > 0 { 0 } else { 1 };
                        self.eside_n[k0] = self.eside_n[k0].saturating_sub(1);
                        let side = if to > 0.0 { 1 } else { -1 };
                        let (off, raise) = self.walk_off(e, side, self.p.seed[i]).unwrap_or((to.abs(), 0.0));
                        let k1 = e * 2 + if side > 0 { 0 } else { 1 };
                        self.eside_n[k1] = self.eside_n[k1].saturating_add(1);
                        let turn_back = self.rng.f() < 0.5;
                        let p = &mut self.p;
                        p.side[i] = side;
                        p.off[i] = off;
                        p.raise[i] = raise;
                        p.cq[i] = to;
                        p.state[i] = S_WALK;
                        p.flags[i] &= !(PF_RUN | PF_HURRY);
                        p.react[i] = R_NONE;
                        if turn_back {
                            p.dir[i] = -p.dir[i];
                        }
                    } else {
                        let sg = dq.signum();
                        self.p.cq[i] = q + sg * pace * dt;
                        self.p.cvq[i] = sg * pace;
                        self.p.cs[i] = self.p.s[i];
                        if self.e_cross[e] == NONE {
                            self.cross_edges.push(e as u32);
                        }
                        self.p.cnext[i] = self.e_cross[e];
                        self.e_cross[e] = i as u32;
                    }
                    let q = self.p.cq[i];
                    tx = a.x - a.ty * q;
                    ty = a.y + a.tx * q;
                    tz = self.g.z_at(e, self.p.s[i], q).0;
                    up = self.p.raise[i] * kerb_up(q, hw) * self.g.kerb_keep(e, tx, ty);
                    crowd = (true, None);
                }
            }
            // (and kept out of each other's way, and round what stands in their way: crowd.rs)
            let (tx, ty) = {
                let (ox, oy) = self.crowd_offset(i, crowd.0, crowd.1);
                (tx + ox, ty + oy)
            };
            // no way round what stands in their way along this side (a car parked across the pavement and the verge, a
            // pole down across it): across the road, where it is a road people cross, for most; else back the way they came
            if self.cw.stuck[i] >= STUCK_STEPS && self.p.state[i] == S_WALK {
                self.cw.stuck[i] = 0;
                let e = self.p.e[i] as usize;
                let across = (2..=12).contains(&self.g.ecls[e]) && self.g.nocross_of(e) & 4 == 0 && unit(hash32(self.p.seed[i] ^ self.step_no)) < 0.6
                    && self.walk_off_at(e, -self.p.side[i], self.p.seed[i], self.p.s[i]).is_some();
                if across {
                    self.begin_wait(i, W_GAP, 0);
                } else {
                    self.p.dir[i] = -self.p.dir[i];
                }
            }
            // ---- move towards the target (never a jump: a corner cut or a change of side is walked)
            let p = &mut self.p;
            let (x0, y0) = (p.x[i], p.y[i]);
            let (dx, dy) = (tx - p.x[i], ty - p.y[i]);
            let d = (dx * dx + dy * dy).sqrt();
            let reach = pace.max(floor) * dt * catch;
            if d > 25.0 || d <= reach {
                p.x[i] = tx;
                p.y[i] = ty;
            } else {
                p.x[i] += dx / d * reach;
                p.y[i] += dy / d * reach;
            }
            if !tz.is_nan() {
                // (on the ground right under them as the worker gives it, foot.rs: its rise and fall simply walked)
                let (gz, went) = self.ft.under(i, p.x[i], p.y[i], tz, (p.x[i] - x0).hypot(p.y[i] - y0), self.step_no);
                p.z[i] += went;
                let tz = gz + up;
                // (eased, and no faster up or down than a step's rise at their pace: where a pavement with a kerb meets
                // one without, at a corner, its height changed at once; a long way off, placed anew, it is taken at once)
                let dz = (tz - p.z[i]) * 0.35;
                let most = (Z_RATE + Z_RATE_PACE * pace) * dt;
                p.z[i] += if (tz - p.z[i]).abs() > 1.0 { tz - p.z[i] } else { dz.clamp(-most, most) };
            }
            if face.is_nan() && d > 0.004 && pace > 0.0 {
                face = dx.atan2(-dy);
            }
            // moved more than a slow step's worth while standing (stepping out of a vehicle's way, pushed out of a crowd or
            // out of a vehicle's body): walked there, facing the way they go, not slid (Kobina, 7 Nov 2026: "NPCs dodge
            // oncoming vehicle is done b gliding, they need to walk")
            let (mx, my) = (self.p.x[i] - x0, self.p.y[i] - y0);
            let moved = (mx * mx + my * my).sqrt() / dt;
            if self.p.state[i] == S_WALK && pace < 0.3 && moved > 0.3 && moved < 4.0 && self.once_u(i).is_none() {
                face = mx.atan2(-my);
                self.walk_clip(i, moved);
            }
            let p = &mut self.p;
            if !face.is_nan() {
                let gap = turn(p.h[i], face);
                // turning while walking: back the way they came, or a corner of 35 to 80 degrees: Mixamo's turn played
                // once, the facing coming round over it rather than at once
                if self.p.state[i] == S_WALK && pace > 0.5 && self.once_u(i).is_none() && self.plain_walker(i) {
                    let ag = gap.abs();
                    if ag > 2.4 {
                        self.play_once(i, C_TURN_ROUND, ONCE_TURN, 1.0);
                    } else if ag > 0.6 && ag < 1.4 {
                        // (played at their pace, as a walk is)
                        let c = if gap > 0.0 { C_TURN_L } else { C_TURN_R };
                        let (st, t) = self.once_reach(i, c, 1.0);
                        let r = (pace * 0.85 / (st / t).max(0.05)).clamp(0.7, 1.6);
                        self.play_once(i, c, ONCE_TURN, r);
                    }
                }
                let k = if self.p.once[i] == ONCE_TURN && self.once_u(i).is_some() { if self.p.clip[i] == C_TURN_ROUND { 0.09 } else { 0.15 } } else { 0.3 };
                self.p.h[i] += gap * k;
            }
            self.pose_step(i);
        }
    }
}
