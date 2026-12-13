//! The `HumanDNA` schema (PROMPT.md §3), as one table. The validator, the canonical form, the binary form
//! (`dna.rs`) and the generated TypeScript types (`src/human/dna.gen.ts`, `cargo run --example dna_ts`) all read
//! it, so they cannot disagree: `cargo test` fails when the generated file and this table differ.
//!
//! The validator never refuses a DNA of the current version: it clamps every number to its range, replaces what is
//! missing or of the wrong type with the default, drops unknown fields, sorts record keys and truncates long lists,
//! and reports each change. Its output is canonical (numbers on a fixed decimal step, `canon`): validating it again
//! changes nothing, so it can be hashed for the bake's cache key. Older versions are migrated first, in TypeScript (`src/human/migrate.ts`), where saved DNAs are
//! read.

use crate::json::Json;

pub const SCHEMA_VERSION: u32 = 1;
/// a DNA document longer than this is refused before parsing (a DNA is meant to be under 4 KB)
pub const MAX_DNA_BYTES: usize = 64 * 1024;
/// extra fields kept on a reference owned by another system (hair, wardrobe)
pub const MAX_REF_EXTRA: usize = 16;

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Pat {
    /// letters, digits and `_ . / : -` (ids, control names, preset ids)
    Id,
    /// any text without control characters
    Text,
}

pub enum Key {
    Id,
    Enum { ts: &'static str, values: &'static [&'static str] },
}

pub enum Kind {
    Num { min: f64, max: f64, def: f64, unit: &'static str },
    Int { min: f64, max: f64, def: f64 },
    Bool { def: bool },
    Str { max: usize, def: &'static str, pat: Pat },
    /// three numbers, each clamped to min..max
    Triple { ts: &'static str, def: [f64; 3], min: f64, max: f64 },
    Enum { ts: &'static str, values: &'static [&'static str], def: &'static str },
    Obj { ts: &'static str, fields: &'static [Field] },
    Rec { key: Key, val: &'static Kind, max: usize },
    List { item: &'static Kind, max: usize },
    /// an object owned by another system: its declared fields are checked, up to MAX_REF_EXTRA others kept as they are
    Ref { ts: &'static str, fields: &'static [Field] },
}

pub struct Field {
    pub name: &'static str,
    pub kind: &'static Kind,
    pub opt: bool,
    pub doc: &'static str,
}

const fn f(name: &'static str, kind: &'static Kind, doc: &'static str) -> Field {
    Field { name, kind, opt: false, doc }
}
const fn o(name: &'static str, kind: &'static Kind, doc: &'static str) -> Field {
    Field { name, kind, opt: true, doc }
}

// ---- leaves
static UNIT: Kind = Kind::Num { min: 0.0, max: 1.0, def: 0.5, unit: "" };
static UNIT0: Kind = Kind::Num { min: 0.0, max: 1.0, def: 0.0, unit: "" };
static SIGNED: Kind = Kind::Num { min: -1.0, max: 1.0, def: 0.0, unit: "" };
static AGE: Kind = Kind::Num { min: 0.0, max: 100.0, def: 30.0, unit: "years" };
static SEED: Kind = Kind::Int { min: 0.0, max: 4_294_967_295.0, def: 0.0 };
static VERSION: Kind = Kind::Int { min: SCHEMA_VERSION as f64, max: SCHEMA_VERSION as f64, def: SCHEMA_VERSION as f64 };
static BOOL_TRUE: Kind = Kind::Bool { def: true };
static ID: Kind = Kind::Str { max: 64, def: "", pat: Pat::Id };
static ID_DEFAULT: Kind = Kind::Str { max: 64, def: "default", pat: Pat::Id };
static BUNDLE: Kind = Kind::Str { max: 64, def: "", pat: Pat::Text };
static COLOR: Kind = Kind::Triple { ts: "Color", def: [0.5, 0.5, 0.5], min: 0.0, max: 1.0 };
static IRIS: Kind = Kind::Triple { ts: "Color", def: [0.36, 0.25, 0.16], min: 0.0, max: 1.0 };
static HAIR_COLOUR: Kind = Kind::Triple { ts: "HairColour", def: [0.8, 0.2, 0.0], min: 0.0, max: 1.0 };
static OFFSET: Kind = Kind::Triple { ts: "Vec3", def: [0.0, 0.0, 0.0], min: -0.03, max: 0.03 };

pub const FACE_REGIONS: &[&str] = &["brow", "eyes", "nose", "cheeks", "mouth", "jaw", "chin", "ears"];
/// body hair's regions (src/human/hair/body.ts: each a set of the rig's bones on the universal topology; `arms` the
/// upper arms, `forearms` from the elbow to the wrist)
pub const BODY_HAIR_REGIONS: &[&str] = &["chest", "abdomen", "back", "shoulders", "arms", "forearms", "legs", "hands", "feet"];
pub const MAKEUP_LAYERS: &[&str] = &["foundation", "blush", "eyeshadow", "eyeliner", "lips"];

// ---- body
static MEASURE_FIELDS: [Field; 11] = [
    o("height", &Kind::Num { min: 40.0, max: 230.0, def: 170.0, unit: "cm" }, "stature, floor to crown"),
    o("chest", &Kind::Num { min: 30.0, max: 200.0, def: 95.0, unit: "cm" }, "chest or bust girth"),
    o("waist", &Kind::Num { min: 30.0, max: 200.0, def: 80.0, unit: "cm" }, "waist girth"),
    o("hips", &Kind::Num { min: 30.0, max: 200.0, def: 98.0, unit: "cm" }, "hip girth"),
    o("inseam", &Kind::Num { min: 15.0, max: 110.0, def: 78.0, unit: "cm" }, "crotch to floor"),
    o("armLength", &Kind::Num { min: 15.0, max: 90.0, def: 60.0, unit: "cm" }, "shoulder point to wrist"),
    o("shoulderWidth", &Kind::Num { min: 10.0, max: 70.0, def: 40.0, unit: "cm" }, "shoulder point to shoulder point"),
    o("neck", &Kind::Num { min: 15.0, max: 70.0, def: 37.0, unit: "cm" }, "neck girth"),
    o("headCircumference", &Kind::Num { min: 30.0, max: 70.0, def: 56.0, unit: "cm" }, "head girth over the brow"),
    o("handLength", &Kind::Num { min: 5.0, max: 25.0, def: 19.0, unit: "cm" }, "wrist to middle fingertip"),
    o("footLength", &Kind::Num { min: 6.0, max: 35.0, def: 26.0, unit: "cm" }, "heel to longest toe"),
];
static MEASURES: Kind = Kind::Obj { ts: "MeasurementPins", fields: &MEASURE_FIELDS };
/// a control's value: -1..1, a few (morph.rs CUP_RANGE, FIRMNESS_RANGE, EXTENDED) further, within -2..2; the bake keeps each
/// to its own range (the step is 0.001 as for -1..1, so a DNA's values are as they were)
static CONTROL_VALUE: Kind = Kind::Num { min: -2.0, max: 2.0, def: 0.0, unit: "" };
static CONTROLS: Kind = Kind::Rec { key: Key::Id, val: &CONTROL_VALUE, max: 128 };

static BODY_FIELDS: [Field; 10] = [
    f("age", &AGE, "years, continuous"),
    f("sex", &UNIT, "0 female .. 1 male, a continuous blend"),
    f("height", &UNIT, "normalised; the editor shows cm"),
    f("weight", &UNIT, "normalised mass for the height"),
    f("muscle", &UNIT, ""),
    f("bodyFat", &UNIT, "independent of weight where plausible"),
    o("definition", &UNIT0, "how far the muscles show through the skin: 0 as the mesh makes them .. 1 ripped (ADR-0044)"),
    f("proportions", &CONTROLS, "proportion controls by name (limb lengths, torso, shoulders, hips, neck, hands, feet), -1..1"),
    f("regionalShape", &CONTROLS, "regional controls by name (chest, abdomen, glutes...), -1..1 (the bust's and the seat's fuller ones to 2)"),
    o("measurementsLocked", &MEASURES, "measurements pinned in the measurement UI"),
];
static BODY: Kind = Kind::Obj { ts: "HumanBody", fields: &BODY_FIELDS };

// ---- face
static PRESET_WEIGHT_FIELDS: [Field; 2] = [f("presetId", &ID, ""), f("weight", &UNIT0, "")];
static PRESET_WEIGHT: Kind = Kind::Obj { ts: "PresetWeight", fields: &PRESET_WEIGHT_FIELDS };
static PRESET_BLEND: Kind = Kind::List { item: &PRESET_WEIGHT, max: 8 };
static REGION_BLEND: Kind = Kind::List { item: &PRESET_WEIGHT, max: 4 };
static REGION_BLENDS: Kind = Kind::Rec { key: Key::Enum { ts: "FaceRegion", values: FACE_REGIONS }, val: &REGION_BLEND, max: 8 };
static SCULPT: Kind = Kind::Rec { key: Key::Id, val: &OFFSET, max: 64 };
/// the lips' own shape over the presets' (Kobina, 20 Nov 2026: "each of them is not separately customisable"):
/// MakeHuman's lip targets and the jaw's, each -1..1 about a normal bite (0; the bake's morph.rs NORMAL_BITE)
static LIPS_FIELDS: [Field; 7] = [
    o("upperVolume", &SIGNED, "the upper lip's fullness: -1 thin .. 1 full"),
    o("upperHeight", &SIGNED, "the upper lip's height: -1 short .. 1 tall"),
    o("lowerVolume", &SIGNED, "the lower lip's fullness: -1 thin .. 1 full"),
    o("lowerHeight", &SIGNED, "the lower lip's height: -1 short .. 1 tall"),
    o("bite", &SIGNED, "the jaw: -1 an overbite (the lower lip and chin back) .. 0 a normal bite .. 1 an underbite"),
    o("philtrum", &SIGNED, "the philtrum's groove between its columns: -1 filled, flat .. 1 deep"),
    o("bow", &SIGNED, "the cupid's bow: -1 flat .. 1 marked, its peaks high under the philtrum's columns"),
];
static LIPS: Kind = Kind::Obj { ts: "HumanLips", fields: &LIPS_FIELDS };
/// the face's shapes no landmark reaches, over the presets' (Kobina, 21 Nov 2026: "in the nose area, I want settings for
/// top width and hump just like in clay ... check fat ... and general facial fat settings, because body fat settings
/// don't affect the face ... let's add forehead width and height settings"): MakeHuman's face targets, each -1..1 about
/// the face as the presets make it (morph.rs SHAPE_CONTROLS)
static SHAPE_FIELDS: [Field; 6] = [
    o("noseTop", &SIGNED, "the nose's width at its root, between the eyes: -1 narrow .. 1 broad"),
    o("hump", &SIGNED, "a hump halfway down the nose's bridge: -1 a dip .. 1 a hump"),
    o("foreheadWidth", &SIGNED, "the forehead's width at the temples: -1 narrow .. 1 wide"),
    o("foreheadHeight", &SIGNED, "the forehead's height above the brows: -1 low .. 1 high"),
    o("fat", &SIGNED, "the face's own fat over the body's: -1 lean .. 1 full, the lower face and the jaw"),
    o("cheekFat", &SIGNED, "the cheeks' fat between the cheekbone and the jaw: -1 hollow .. 1 full"),
];
static SHAPE: Kind = Kind::Obj { ts: "HumanFaceShape", fields: &SHAPE_FIELDS };
/// an eye's own shape and place, over the presets' (Kobina, 24 Nov 2026: the eye's settings "strictly to change only
/// eyes, nothing else"): MakeHuman's eye targets on that side alone, and the eye's height, width, tilt and depth as a
/// warp about its eyeball (morph.rs EYE_CONTROLS, face.rs shape_eyes), so nothing outside the eye's own region moves.
/// The millimetres are at the base head's size, as the sculpt's are
static EYE_SIDE_FIELDS: [Field; 9] = [
    o("open", &SIGNED, "how open the eye is, its lids parted at the middle: -1 narrowed .. 1 wide open"),
    o("height", &SIGNED, "the eye's height, the lids and the skin round them about the eyeball: -1 0.7× .. 1 1.35×"),
    o("width", &SIGNED, "the eye's width, corner to corner about the eyeball: -1 0.75× .. 1 1.25×"),
    o("up", &Kind::Num { min: -5.0, max: 6.0, def: 0.0, unit: "mm" }, "the eye raised (lowered below 0), its eyeball with it"),
    o("apart", &Kind::Num { min: -4.0, max: 5.0, def: 0.0, unit: "mm" }, "the eye moved out from the midline (in, toward the nose, below 0)"),
    o("depth", &Kind::Num { min: -3.0, max: 3.0, def: 0.0, unit: "mm" }, "the eye forward, protruding (set back, deep-set, below 0), its eyeball with it"),
    o("tilt", &Kind::Num { min: -105.0, max: 105.0, def: 0.0, unit: "°" }, "the eye turned about its centre, clockwise as the face is looked at"),
    o("fold", &SIGNED, "the upper lid's fold: -1 low, hooding the lid .. 1 high, a deep crease"),
    o("epicanthus", &SIGNED, "the inner corner's fold: -1 none, the corner open .. 1 a full epicanthic fold"),
];
static EYE_SIDE: Kind = Kind::Obj { ts: "HumanEyeSide", fields: &EYE_SIDE_FIELDS };
static EYE_SIDES: [Field; 2] = [o("l", &EYE_SIDE, "the left eye (the face's own left)"), o("r", &EYE_SIDE, "the right eye")];
static EYE_SHAPE: Kind = Kind::Obj { ts: "HumanEyeShape", fields: &EYE_SIDES };
/// an ear's own shape and place, over the presets': MakeHuman's ear targets on that side alone (morph.rs EAR_CONTROLS);
/// the upper outwardness is the ear's flare weighted up the ear, its lobe still (Kobina, 24 Nov 2026: the forehead's
/// dots flared the ear's top; that is the ear's own setting now)
static EAR_SIDE_FIELDS: [Field; 7] = [
    o("size", &SIGNED, "the ear's size: -1 small .. 1 large"),
    o("out", &SIGNED, "how far the ear stands out from the head, all of it: -1 flat to the head .. 1 out"),
    o("outTop", &SIGNED, "how far the ear's upper part stands out, the lobe still: -1 in .. 1 out"),
    o("up", &SIGNED, "the ear raised (lowered below 0): ±1 about 20 mm"),
    o("forward", &SIGNED, "the ear forward (back below 0): 1 about 12 mm, -1 about 10 mm"),
    o("turn", &SIGNED, "the ear turned, its top back (forward below 0)"),
    o("lobe", &SIGNED, "the lobe: -1 short .. 1 long"),
];
static EAR_SIDE: Kind = Kind::Obj { ts: "HumanEarSide", fields: &EAR_SIDE_FIELDS };
static EAR_SIDES: [Field; 2] = [o("l", &EAR_SIDE, "the left ear (the face's own left)"), o("r", &EAR_SIDE, "the right ear")];
static EAR_SHAPE: Kind = Kind::Obj { ts: "HumanEarShape", fields: &EAR_SIDES };
static FACE_FIELDS: [Field; 8] = [
    f("presetBlend", &PRESET_BLEND, "the global blend of head presets"),
    f("regionBlends", &REGION_BLENDS, "local blends by face region"),
    f("sculpt", &SCULPT, "landmark offsets in metres, solved into the face space (Phase 5)"),
    f("asymmetry", &UNIT0, ""),
    o("lips", &LIPS, "the lips' fullness and height, the bite, the philtrum's groove and the cupid's bow, over the presets'"),
    o("shape", &SHAPE, "the nose's top width and hump, the forehead's width and height, the face's and the cheeks' fat, over the presets'"),
    o("eyeShape", &EYE_SHAPE, "each eye's opening, size, place, tilt, depth and folds, over the presets'"),
    o("earShape", &EAR_SHAPE, "each ear's size, outwardness, place, turn and lobe, over the presets'"),
];
static FACE: Kind = Kind::Obj { ts: "HumanFace", fields: &FACE_FIELDS };

// ---- skin
static SEEDED_FIELDS: [Field; 2] = [f("seed", &SEED, ""), f("density", &UNIT0, "")];
static SEEDED: Kind = Kind::Obj { ts: "SeededLayer", fields: &SEEDED_FIELDS };
static MAKEUP_FIELDS: [Field; 2] = [f("color", &COLOR, ""), f("amount", &UNIT0, "")];
static MAKEUP: Kind = Kind::Obj { ts: "MakeupLayer", fields: &MAKEUP_FIELDS };
static MAKEUPS: Kind = Kind::Rec { key: Key::Enum { ts: "MakeupLayerName", values: MAKEUP_LAYERS }, val: &MAKEUP, max: 5 };
static SKIN_FIELDS: [Field; 22] = [
    f("melanin", &UNIT, ""),
    f("pheomelaninRatio", &UNIT, ""),
    f("hemoglobin", &UNIT, ""),
    f("roughness", &UNIT, ""),
    f("ageDetail", &UNIT, ""),
    f("freckles", &UNIT0, ""),
    f("moles", &SEEDED, ""),
    f("blemishes", &SEEDED, ""),
    o("makeup", &MAKEUPS, ""),
    f("detailMapSet", &ID_DEFAULT, ""),
    o("pores", &Kind::Num { min: 0.0, max: 2.0, def: 1.0, unit: "" }, "the pores' depth over the age's, 1 as the age gives"),
    o("poreSize", &Kind::Num { min: 0.25, max: 4.0, def: 1.0, unit: "" }, "the detail tile's size (pores and fine furrows), 1 a life-size pore"),
    o("detail", &Kind::Num { min: 0.0, max: 2.0, def: 1.0, unit: "" }, "the fine furrows' and pores' relief over the age's"),
    o("detailBrightness", &SIGNED, "the pores' and furrows' tone: -1 darker .. 1 lighter than the skin round them"),
    o("subsurface", &Kind::Num { min: 0.0, max: 3.0, def: 1.0, unit: "" }, "the light's reach under the skin over the age's"),
    o("lipColor", &SIGNED, "the lips' own colour against the skin's: -1 pale pink, -0.5 rosy, 0 as the skin gives, 1 deep brown"),
    o("lipOpacity", &Kind::Num { min: 0.0, max: 1.0, def: 1.0, unit: "" }, "how much the lips' own colour shows over the skin round them: 0 none (the skin's tone), 1 all of it"),
    o("lipGloss", &Kind::Num { min: 0.0, max: 1.0, def: 0.25, unit: "" }, "how glossy the lips are: 0 dry and matte, 0.25 as lips are, 1 wet, a high-shine gloss (over lipstick too)"),
    o("lipGlossSharpness", &UNIT, "the gloss's highlight above the lips' own: 0 a soft satin sheen spread wide .. 1 a crisp, mirror-like highlight"),
    // (Kobina, 27 Nov 2026: "setting something to 0 should mean zero"; "there isn't a way to increase wrinkles"; the
    //  lighter patches "we should be able to toggle off")
    o("ageSpots", &UNIT0, "the age spots where the sun falls: 0 none .. 1 many; when absent, as the age gives (from 45, more with age detail)"),
    o("wrinkles", &UNIT0, "the face's lines at rest (forehead, frown, crow's feet, under the eyes, nasolabial and marionette folds, round the lips): 0 none .. 1 deeply lined; when absent, as the age gives (from 35)"),
    o("unevenTone", &BOOL_TRUE, "the patches of lighter and redder skin across the body (the shared template's mottling); false an even tone, the lips, nipples, palms, soles and the face's own shading kept"),
];
static SKIN: Kind = Kind::Obj { ts: "HumanSkin", fields: &SKIN_FIELDS };

static EYES_FIELDS: [Field; 5] = [
    f("irisColor", &IRIS, ""),
    f("irisPattern", &ID_DEFAULT, ""),
    f("scleraTint", &UNIT0, ""),
    f("pupil", &UNIT, ""),
    f("limbalRing", &UNIT, ""),
];
static EYES: Kind = Kind::Obj { ts: "HumanEyes", fields: &EYES_FIELDS };
static MOUTH_FIELDS: [Field; 4] = [
    f("teethSet", &ID_DEFAULT, ""),
    f("teethColor", &UNIT, ""),
    f("teethAlignment", &UNIT, ""),
    f("tongue", &ID_DEFAULT, ""),
];
static MOUTH: Kind = Kind::Obj { ts: "HumanMouth", fields: &MOUTH_FIELDS };
static NAILS_FIELDS: [Field; 2] = [f("length", &UNIT0, ""), o("color", &COLOR, "")];
static NAILS: Kind = Kind::Obj { ts: "HumanNails", fields: &NAILS_FIELDS };

// ---- references owned by other systems
static HAIR_FIELDS: [Field; 2] = [
    f("slot", &ID, "the hair library's slot key (src/hair/slots.ts); empty for none"),
    o("colour", &HAIR_COLOUR, "[melanin, redness, grey], as the hair library's colours"),
];
static HAIR: Kind = Kind::Ref { ts: "HairLibraryRef", fields: &HAIR_FIELDS };
static WARDROBE_FIELDS: [Field; 1] = [f("id", &ID, "the clothing library's id")];
static WARDROBE_REF: Kind = Kind::Ref { ts: "WardrobeRef", fields: &WARDROBE_FIELDS };
static WARDROBE: Kind = Kind::List { item: &WARDROBE_REF, max: 32 };
static BODY_HAIR_FIELDS: [Field; 3] = [
    f("density", &UNIT0, "how much terminal hair grows (the fine vellus is the age's)"),
    f("length", &UNIT0, "its length, 0 short .. 1 the region's longest"),
    o("direction", &SIGNED, "a turn of the region's natural flow about the skin: -1 a quarter turn one way .. 1 the other"),
];
static BODY_HAIR_ONE: Kind = Kind::Obj { ts: "BodyHair", fields: &BODY_HAIR_FIELDS };
static BODY_HAIR: Kind = Kind::Rec { key: Key::Enum { ts: "BodyHairRegion", values: BODY_HAIR_REGIONS }, val: &BODY_HAIR_ONE, max: 9 };
static PINS: Kind = Kind::List { item: &ID, max: 32 };

static DNA_FIELDS: [Field; 19] = [
    f("schemaVersion", &VERSION, ""),
    f("assetBundleVersion", &BUNDLE, "the targets and meshes this DNA was authored against"),
    o("seed", &SEED, "for procedurally generated people"),
    f("body", &BODY, ""),
    f("face", &FACE, ""),
    f("skin", &SKIN, ""),
    f("eyes", &EYES, ""),
    f("mouth", &MOUTH, ""),
    f("nails", &NAILS, ""),
    f("hair", &HAIR, "owned by the hair system"),
    o("facialHair", &HAIR, ""),
    f("eyebrows", &HAIR, ""),
    f("eyelashes", &HAIR, ""),
    f("bodyHair", &BODY_HAIR, ""),
    f("colorFromHair", &BOOL_TRUE, "body hair takes the head hair's colour"),
    o("wardrobe", &WARDROBE, "owned by the clothing library"),
    f("pins", &PINS, "parameter groups locked against randomise and blend"),
    o("name", &Kind::Str { max: 64, def: "", pat: Pat::Text }, "a designer's label (never shown as a person's identity)"),
    o("tags", &Kind::List { item: &ID, max: 16 }, "designer-editable tags"),
];
pub static DNA: Kind = Kind::Obj { ts: "HumanDNA", fields: &DNA_FIELDS };

// ---- validation

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Issue {
    pub path: String,
    pub what: &'static str,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Refusal {
    TooLong,
    NotJson,
    NotAnObject,
    /// an older (or newer) schemaVersion: migrate first (src/human/migrate.ts)
    Version,
}

/// parse, check the version, validate: the canonical DNA and what was changed
pub fn validate_text(text: &str) -> Result<(Json, Vec<Issue>), Refusal> {
    if text.len() > MAX_DNA_BYTES {
        return Err(Refusal::TooLong);
    }
    let v = crate::json::parse(text).map_err(|_| Refusal::NotJson)?;
    validate(&v)
}

pub fn validate(v: &Json) -> Result<(Json, Vec<Issue>), Refusal> {
    if v.obj().is_none() {
        return Err(Refusal::NotAnObject);
    }
    if v.get("schemaVersion").and_then(Json::num) != Some(SCHEMA_VERSION as f64) {
        return Err(Refusal::Version);
    }
    let mut issues = Vec::new();
    let mut path = String::new();
    let out = check(v, &DNA, &mut path, &mut issues);
    Ok((out, issues))
}

/// the default of a kind (an object holds its required fields only)
pub fn default_of(kind: &Kind) -> Json {
    match kind {
        Kind::Num { def, .. } | Kind::Int { def, .. } => Json::Num(*def),
        Kind::Bool { def } => Json::Bool(*def),
        Kind::Str { def, .. } => Json::Str((*def).to_string()),
        Kind::Triple { def, .. } => Json::Arr(def.iter().map(|x| Json::Num(*x)).collect()),
        Kind::Enum { def, .. } => Json::Str((*def).to_string()),
        Kind::Obj { fields, .. } | Kind::Ref { fields, .. } => {
            Json::Obj(fields.iter().filter(|f| !f.opt).map(|f| (f.name.to_string(), default_of(f.kind))).collect())
        }
        Kind::Rec { .. } => Json::Obj(Vec::new()),
        Kind::List { .. } => Json::Arr(Vec::new()),
    }
}

/// the digits of its range a canonical number keeps
pub const CANON_DIGITS: i32 = 3;

/// a number's canonical value: rounded to 1e-3 of its range's order of magnitude (0.001 on a 0..1 or -1..1 control,
/// 0.1 years, 0.1 cm, 0.01 mm of sculpt). The step is always more than twice the binary form's u16 error (at worst
/// range / 10,000 against range / 131,070), so a binary trip rounds back to the very same canonical DNA. It also keeps
/// float noise (0.30000001192092896) out of the JSON, and the JSON short. Rounding is not reported.
pub fn canon(x: f64, min: f64, max: f64) -> f64 {
    if max <= min {
        return min;
    }
    let s = 10f64.powi(CANON_DIGITS - (max - min).log10().floor() as i32);
    ((x.clamp(min, max) * s).round() / s).clamp(min, max)
}

fn note(issues: &mut Vec<Issue>, path: &str, what: &'static str) {
    issues.push(Issue { path: path.to_string(), what });
}

fn clean(s: &str, pat: Pat, max: usize) -> (String, bool) {
    let keep = |c: char| match pat {
        Pat::Id => c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '/' | ':' | '-'),
        Pat::Text => !c.is_control(),
    };
    let mut out = String::new();
    let mut changed = false;
    for c in s.chars() {
        if !keep(c) {
            changed = true;
            continue;
        }
        if out.chars().count() >= max {
            changed = true;
            break;
        }
        out.push(c);
    }
    (out, changed)
}

fn push_path(path: &mut String, seg: &str) -> usize {
    let len = path.len();
    if !path.is_empty() {
        path.push('.');
    }
    path.push_str(seg);
    len
}

fn check_fields(v: &Json, fields: &[Field], keep_extra: bool, path: &mut String, issues: &mut Vec<Issue>) -> Json {
    let Some(kv) = v.obj() else {
        note(issues, path, "not an object: default used");
        return Json::Obj(fields.iter().filter(|f| !f.opt).map(|f| (f.name.to_string(), default_of(f.kind))).collect());
    };
    let mut out = Vec::with_capacity(fields.len());
    for fd in fields {
        let got = v.get(fd.name).filter(|x| **x != Json::Null);
        let len = push_path(path, fd.name);
        match got {
            None if fd.opt => {}
            None => {
                note(issues, path, "missing: default used");
                out.push((fd.name.to_string(), default_of(fd.kind)));
            }
            Some(x) => out.push((fd.name.to_string(), check(x, fd.kind, path, issues))),
        }
        path.truncate(len);
    }
    let mut extra = 0;
    for (k, x) in kv {
        if fields.iter().any(|fd| fd.name == k) || out.iter().any(|(ok, _)| ok == k) {
            continue;
        }
        if keep_extra && extra < MAX_REF_EXTRA && !k.is_empty() && k.len() <= 64 {
            out.push((k.clone(), x.clone()));
            extra += 1;
        } else {
            let len = push_path(path, k);
            note(issues, path, "unknown field dropped");
            path.truncate(len);
        }
    }
    Json::Obj(out)
}

pub fn check(v: &Json, kind: &Kind, path: &mut String, issues: &mut Vec<Issue>) -> Json {
    match kind {
        Kind::Num { min, max, def, .. } => match v.num() {
            Some(x) => {
                if x.clamp(*min, *max) != x {
                    note(issues, path, "out of range: clamped");
                }
                Json::Num(canon(x, *min, *max))
            }
            None => {
                note(issues, path, "not a number: default used");
                Json::Num(*def)
            }
        },
        Kind::Int { min, max, def } => match v.num() {
            Some(x) => {
                let c = x.round().clamp(*min, *max);
                if c != x {
                    note(issues, path, "not an integer in range: rounded and clamped");
                }
                Json::Num(c)
            }
            None => {
                note(issues, path, "not a number: default used");
                Json::Num(*def)
            }
        },
        Kind::Bool { def } => match v {
            Json::Bool(b) => Json::Bool(*b),
            _ => {
                note(issues, path, "not a boolean: default used");
                Json::Bool(*def)
            }
        },
        Kind::Str { max, def, pat } => match v.str() {
            Some(s) => {
                let (c, changed) = clean(s, *pat, *max);
                if changed {
                    note(issues, path, "characters removed or truncated");
                }
                Json::Str(c)
            }
            None => {
                note(issues, path, "not a string: default used");
                Json::Str((*def).to_string())
            }
        },
        Kind::Triple { def, min, max, .. } => match v.arr() {
            Some(a) if a.len() == 3 && a.iter().all(|x| x.num().is_some()) => {
                let mut changed = false;
                let out = a
                    .iter()
                    .map(|x| {
                        let x = x.num().unwrap_or(0.0);
                        changed |= x.clamp(*min, *max) != x;
                        Json::Num(canon(x, *min, *max))
                    })
                    .collect();
                if changed {
                    note(issues, path, "out of range: clamped");
                }
                Json::Arr(out)
            }
            _ => {
                note(issues, path, "not three numbers: default used");
                Json::Arr(def.iter().map(|x| Json::Num(*x)).collect())
            }
        },
        Kind::Enum { values, def, .. } => match v.str() {
            Some(s) if values.contains(&s) => Json::Str(s.to_string()),
            _ => {
                note(issues, path, "not one of the values: default used");
                Json::Str((*def).to_string())
            }
        },
        Kind::Obj { fields, .. } => check_fields(v, fields, false, path, issues),
        Kind::Ref { fields, .. } => check_fields(v, fields, true, path, issues),
        Kind::Rec { key, val, max } => {
            let Some(kv) = v.obj() else {
                note(issues, path, "not an object: emptied");
                return Json::Obj(Vec::new());
            };
            let mut out: Vec<(String, Json)> = Vec::new();
            for (k, x) in kv {
                let ok = match key {
                    Key::Id => !k.is_empty() && clean(k, Pat::Id, 64) == (k.clone(), false),
                    Key::Enum { values, .. } => values.contains(&k.as_str()),
                };
                let len = push_path(path, k);
                if !ok {
                    note(issues, path, "bad key: dropped");
                } else if out.iter().any(|(ok, _)| ok == k) {
                    note(issues, path, "repeated key: dropped");
                } else if *x == Json::Null {
                    note(issues, path, "null: dropped");
                } else {
                    out.push((k.clone(), check(x, val, path, issues)));
                }
                path.truncate(len);
            }
            out.sort_by(|a, b| a.0.cmp(&b.0));
            if out.len() > *max {
                note(issues, path, "too many entries: truncated");
                out.truncate(*max);
            }
            Json::Obj(out)
        }
        Kind::List { item, max } => {
            let Some(a) = v.arr() else {
                note(issues, path, "not a list: emptied");
                return Json::Arr(Vec::new());
            };
            if a.len() > *max {
                note(issues, path, "too many items: truncated");
            }
            let mut out = Vec::with_capacity(a.len().min(*max));
            for (i, x) in a.iter().take(*max).enumerate() {
                let len = path.len();
                path.push_str(&format!("[{i}]"));
                out.push(check(x, item, path, issues));
                path.truncate(len);
            }
            Json::Arr(out)
        }
    }
}

// ---- TypeScript

/// the TypeScript module generated from the schema (src/human/dna.gen.ts)
pub fn typescript() -> String {
    let mut named: Vec<(&'static str, &'static Kind)> = Vec::new();
    collect(&DNA, &mut named);
    let mut ts = String::new();
    ts.push_str(
        "// Generated from wasm/accra-human/src/schema.rs by `cargo run --example dna_ts --locked -- --write`.\n\
         // Do not edit: `cargo test` fails when this file and the schema differ.\n\n",
    );
    ts.push_str(&format!("export const DNA_SCHEMA_VERSION = {SCHEMA_VERSION};\n\n"));
    ts.push_str("export type Color = [r: number, g: number, b: number];\n");
    ts.push_str("export type HairColour = [melanin: number, redness: number, grey: number];\n");
    ts.push_str("export type Vec3 = [x: number, y: number, z: number];\n\n");
    for (name, values) in [("FaceRegion", FACE_REGIONS), ("BodyHairRegion", BODY_HAIR_REGIONS), ("MakeupLayerName", MAKEUP_LAYERS)] {
        let list: Vec<String> = values.iter().map(|v| format!("'{v}'")).collect();
        ts.push_str(&format!("export type {name} = {};\n", list.join(" | ")));
        ts.push_str(&format!("export const {} = [{}] as const;\n\n", const_name(name), list.join(", ")));
    }
    for (name, kind) in &named {
        let (fields, extra) = match kind {
            Kind::Obj { fields, .. } => (fields, false),
            Kind::Ref { fields, .. } => (fields, true),
            _ => continue,
        };
        ts.push_str(&format!("export interface {name} {{\n"));
        for fd in fields.iter() {
            let doc = field_doc(fd);
            if !doc.is_empty() {
                ts.push_str(&format!("  /** {doc} */\n"));
            }
            ts.push_str(&format!("  {}{}: {};\n", fd.name, if fd.opt { "?" } else { "" }, ts_type(fd.kind)));
        }
        if extra {
            ts.push_str("  /** owned by another system: other fields are kept as they are */\n  [extra: string]: unknown;\n");
        }
        ts.push_str("}\n\n");
    }
    ts.push_str("/** every number's [min, max, default] by path; a record's values under `*`, a list's items under `[]` */\n");
    ts.push_str("export const DNA_RANGES: Readonly<Record<string, readonly [number, number, number]>> = {\n");
    let mut ranges = Vec::new();
    range_rows(&DNA, "", &mut ranges);
    for (p, a, b, d) in ranges {
        ts.push_str(&format!("  '{p}': [{}, {}, {}],\n", num(a), num(b), num(d)));
    }
    ts.push_str("};\n\n");
    ts.push_str("/** the default DNA (assetBundleVersion is filled from the pack) */\n");
    ts.push_str(&format!("export const DNA_DEFAULT: HumanDNA = {};\n", default_of(&DNA).to_string()));
    ts
}

fn num(x: f64) -> String {
    let mut s = String::new();
    crate::json::write_num(x, &mut s);
    s
}

fn const_name(ts: &str) -> String {
    let mut s = String::new();
    for (i, c) in ts.chars().enumerate() {
        if c.is_ascii_uppercase() && i > 0 {
            s.push('_');
        }
        s.push(c.to_ascii_uppercase());
    }
    s + "S"
}

fn field_doc(fd: &Field) -> String {
    let range = match fd.kind {
        Kind::Num { min, max, def, unit } => {
            format!("{}–{}{}, default {}", num(*min), num(*max), if unit.is_empty() { String::new() } else { format!(" {unit}") }, num(*def))
        }
        _ => String::new(),
    };
    match (fd.doc.is_empty(), range.is_empty()) {
        (true, true) => String::new(),
        (true, false) => range,
        (false, true) => fd.doc.to_string(),
        (false, false) => format!("{} ({range})", fd.doc),
    }
}

fn collect(kind: &'static Kind, named: &mut Vec<(&'static str, &'static Kind)>) {
    match kind {
        Kind::Obj { ts, fields } | Kind::Ref { ts, fields } => {
            if named.iter().any(|(n, _)| n == ts) {
                return;
            }
            named.push((ts, kind));
            for fd in fields.iter() {
                collect(fd.kind, named);
            }
        }
        Kind::Rec { val, .. } => collect(val, named),
        Kind::List { item, .. } => collect(item, named),
        _ => {}
    }
}

fn ts_type(kind: &Kind) -> String {
    match kind {
        Kind::Num { .. } | Kind::Int { .. } => "number".into(),
        Kind::Bool { .. } => "boolean".into(),
        Kind::Str { .. } => "string".into(),
        Kind::Triple { ts, .. } | Kind::Enum { ts, .. } | Kind::Obj { ts, .. } | Kind::Ref { ts, .. } => (*ts).into(),
        Kind::Rec { key: Key::Id, val, .. } => format!("Record<string, {}>", ts_type(val)),
        Kind::Rec { key: Key::Enum { ts, .. }, val, .. } => format!("Partial<Record<{ts}, {}>>", ts_type(val)),
        Kind::List { item, .. } => format!("{}[]", ts_type(item)),
    }
}

fn range_rows(kind: &Kind, path: &str, out: &mut Vec<(String, f64, f64, f64)>) {
    let join = |seg: &str| if path.is_empty() { seg.to_string() } else { format!("{path}.{seg}") };
    match kind {
        Kind::Num { min, max, def, .. } | Kind::Int { min, max, def } => out.push((path.to_string(), *min, *max, *def)),
        Kind::Triple { min, max, def, .. } => out.push((path.to_string(), *min, *max, def[0])),
        Kind::Obj { fields, .. } | Kind::Ref { fields, .. } => {
            for fd in fields.iter() {
                range_rows(fd.kind, &join(fd.name), out);
            }
        }
        Kind::Rec { val, .. } => range_rows(val, &join("*"), out),
        Kind::List { item, .. } => range_rows(item, &format!("{path}[]"), out),
        _ => {}
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::json::parse;

    fn dna(body: &str) -> String {
        format!(r#"{{"schemaVersion":1,"assetBundleVersion":"t","body":{body}}}"#)
    }

    #[test]
    fn clamps_and_defaults() {
        let (v, issues) = validate_text(&dna(r#"{"age":130,"sex":"x","proportions":{"b":3,"a":-0.5,"bad key":1}}"#)).unwrap();
        let body = v.get("body").unwrap();
        assert_eq!(body.get("age").and_then(Json::num), Some(100.0));
        assert_eq!(body.get("sex").and_then(Json::num), Some(0.5));
        let p = body.get("proportions").unwrap().obj().unwrap();
        assert_eq!(p.iter().map(|(k, _)| k.as_str()).collect::<Vec<_>>(), ["a", "b"]);
        assert_eq!(p[1].1, Json::Num(2.0));
        assert!(issues.iter().any(|i| i.path == "body.proportions.bad key" && i.what == "bad key: dropped"));
        assert!(issues.iter().any(|i| i.path == "skin" && i.what.starts_with("missing")));
    }

    #[test]
    fn canonical_is_a_fixed_point() {
        let (v, _) = validate_text(&dna(r#"{"age":7.5,"regionalShape":{"z":0.1,"a":0.2}}"#)).unwrap();
        let (again, issues) = validate(&v).unwrap();
        assert_eq!(v, again);
        assert!(issues.is_empty(), "{issues:?}");
    }

    #[test]
    fn refuses_other_versions_and_non_objects() {
        assert_eq!(validate_text(r#"{"schemaVersion":0}"#).unwrap_err(), Refusal::Version);
        assert_eq!(validate_text("[1]").unwrap_err(), Refusal::NotAnObject);
        assert_eq!(validate_text("{").unwrap_err(), Refusal::NotJson);
    }

    #[test]
    fn refs_keep_their_owners_fields() {
        let (v, _) = validate_text(r#"{"schemaVersion":1,"hair":{"slot":"afro-3","colour":[0.9,2,0],"style":{"k":1}}}"#).unwrap();
        let hair = v.get("hair").unwrap();
        assert_eq!(hair.get("colour").unwrap().to_string(), "[0.9,1,0]");
        assert_eq!(hair.get("style").unwrap().to_string(), r#"{"k":1}"#);
    }

    #[test]
    fn default_validates_clean() {
        let d = default_of(&DNA);
        let (v, issues) = validate(&d).unwrap();
        assert_eq!(v, d);
        assert!(issues.is_empty(), "{issues:?}");
        assert!(parse(&d.to_string()).is_ok());
    }

    /// src/human/dna.gen.ts is what this schema generates (regenerate: cargo run --example dna_ts --locked -- --write)
    #[test]
    fn typescript_matches_the_schema() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../src/human/dna.gen.ts");
        let on_disk = std::fs::read_to_string(path).unwrap_or_default();
        assert!(on_disk == typescript(), "src/human/dna.gen.ts differs from the schema: cargo run --example dna_ts --locked -- --write");
    }
}
