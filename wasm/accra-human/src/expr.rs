//! Expressions (Phase 6, ADR-0010): the ARKit 52 and idle life's internal shapes, made once on hm08's head at rest
//! (tools/human/expressions.py) and carried onto each character here, for the GPU to blend.
//!
//! Files: `expressions.json` (the shapes' names and kinds, the looks) and `expressions.htgt` (one target per shape
//! over the body's vertices then the face's helper slots, face.json's slots' order).
//!
//! **The carry.** A shape's move d, authored on the pack's base, becomes s·d on the character, s the face's size
//! against the base's (the RMS spread of the face's landmarks about their centre). A child's smile is a child's size.
//! A part's vertex moves by its references' moves, weighted as the fit weighs them (face.rs); a helper slot's move is
//! the shape's own. The normals' change is computed per shape, on the character, round each moved vertex.
//! - Per-vertex deformation transfer was tried (each move turned by its vertex's frame, base to character, and
//!   scaled by its ring's edge lengths). On a man of 30 the normals turn a median 11° from the base (p90 27°, up to
//!   80°) and the ring ratio spreads 0.55 to 2 (p10 0.86, p90 1.23): neighbours' moves were scaled apart, and jawOpen
//!   reached 67 mm against the 41 mm authored. The local turn waits for faces far from the base (the face library,
//!   Phase 4b); ADR-0010.
//!
//! **The GPU's lists.** Per render vertex, a list of (shape, move, normal change) entries, 8 floats each
//! ([dx, dy, dz, shape], [nx, ny, nz, shape]), grouped by render vertex; the vertex reads its (start, count) and sums
//! w[shape]·move. Expressions apply at rest, before any skinning. A normal's change is measured between the sealed rest
//! and the shape at 1 sealed; a held vertex's in the frame that rolls with it round the eyeball (see the seal).
//!
//! **The looks.** No shape moves the eyeballs: a look turns each eyeball whole about its centre (a sphere fitted to
//! the character's eyeball), by the yaw and pitch the manifest gives each look shape at weight 1.
//!
//! **The seal** (PROMPT §9: the socket, lids and caruncle seal against the eyeball at any face and expression; the
//! check is examples/seal_check.rs). Shapes are straight lines, and an eyeball is round: a lid carried on a straight
//! line dips into it half way through a blink (0.8 mm on an adult's), a look sinks it in or lifts it off, and one
//! blink shuts eyes of one size. So, per character:
//! - *lid contact*: each lid vertex near the eyeball (its rest gap g to the eyeball's outer surface, along the ray
//!   from the eyeball's centre, under 3 mm, held fully under 1 mm) is put back at g from that surface after the
//!   shapes and the looks, along the same ray. The surface is a table of the eyeball's outer radius by direction in its
//!   own frame (4° by 10°, ray-cast on the character's eyeball; the front within 32° filled to the ring there, where a
//!   cornea would be: MakeHuman's iris sits 2 mm inside the white), turned with the eyeball. A lash takes its nearest
//!   lid vertex's hold. The GPU does the same (src/editor/human/stage.ts, EXPR_POSITION);
//! - *the blink's reach*: each eyeBlink's moves are scaled, column by column across the eye, so its upper lid's rim
//!   comes down to its lower lid's (and 0.3 mm past), measured as angles about the eyeball's centre: an eye taller or
//!   otherwise shaped than hm08's shuts. A rim is the lid's vertex nearest the aperture among those touching the
//!   eyeball (the lid-upper and lid-lower landmarks sit higher on the lids, and move about half as far).
//!
//! **The lips' seal.** hm08's lips rest apart (1.3 mm at the middle, more toward the corners), where ICT's, whose moves
//! the shapes carry, rest shut. The internal `lipSeal` (always on: the editor weighs it 1) lifts the lower lip till the
//! slit is shut on hm08, at rest and at the Neutral preset. A character's lips rest apart by their own measure, so the
//! carry scales the seal column by column across the slit (expressions.json `lips`): the gain on the seal that shuts the
//! column as seen (the lower lip's band risen past the upper's by the margin, from the front and from below and above:
//! `lip_open`, the wrap's slit_open) at each of the manifest's weights it must be shut at; the median of each column and
//! its neighbours (but never under the column's own least that keeps a fifth of the margin), within LIP_GAIN, linear in x between
//! the columns.
//!
//! Deterministic like the bake: fixed orders, no fused multiply-add.

use crate::htgt::Store;
use crate::json::{self, Json};
use crate::pack::Pack;

/// a look shape: which eye (0 left, 1 right), its yaw (toward +x, the person's left) and pitch (up), degrees at 1
#[derive(Clone, Copy, Debug)]
pub struct Look {
    pub shape: usize,
    pub eye: u8,
    pub yaw: f32,
    pub pitch: f32,
}

#[derive(Clone)]
pub struct Expressions {
    pub names: Vec<String>,
    /// per shape: "arkit" or "internal"
    pub kinds: Vec<String>,
    pub looks: Vec<Look>,
    store: Store,
    n_body: usize,
    /// the landmarks' vertices, and their spread on the base (RMS about their centre, m)
    lm: Vec<u32>,
    spread0: f32,
    /// per morphed vertex (the body's, then the parts'): its triangles (CSR over the render triangles) and its render
    /// vertices (CSR)
    vt_off: Vec<u32>,
    vt: Vec<u32>,
    rv_off: Vec<u32>,
    rv: Vec<u32>,
    /// per extended vertex (body, then slots): the part vertices that hang from it (CSR, morphed indices)
    hang_off: Vec<u32>,
    hang: Vec<u32>,
    /// the eyes' part: its morphed range
    eyes: Option<(usize, usize)>,
    /// per side: the eyeBlink shape, and the eye-inner and eye-outer landmarks' vertices
    blink: [Option<usize>; 2],
    corners: [Option<(u32, u32)>; 2],
    /// the lashes' parts: their morphed ranges
    lashes: Vec<(usize, usize)>,
    /// the blinks' correctives: (the corrective, its side, the other shape)
    blink_pairs: Vec<(usize, usize, usize)>,
    lips: Option<Lips>,
}

/// the seal's table (per side, rows by columns): the eyeball's outer radius along θ from its rest gaze (+z) by
/// SEAL_STEP_T degrees, φ = atan2(y, x) by SEAL_STEP_P
pub const SEAL_ROWS: usize = 32;
pub const SEAL_COLS: usize = 36;
pub const SEAL_STEP_T: f32 = 4.0;
pub const SEAL_STEP_P: f32 = 10.0;
/// the front within this row (32°) is filled to the ring's mean radius there: the cornea's place
const SEAL_DOME_ROW: usize = 8;
/// a lid vertex this near the eyeball's surface is held fully, this far not at all; one further inside it at rest
/// than SEAL_IN_M is the socket's, and so is one further than SEAL_BACK_DEG from the gaze
const SEAL_FULL_M: f32 = 0.001;
const SEAL_FREE_M: f32 = 0.003;
const SEAL_IN_M: f32 = -0.001;
const SEAL_BACK_DEG: f32 = 100.0;
/// the lid's skin stands off the eyeball at least this; the lining faces the eyeball's centre within 60°
const SEAL_SKIN_M: f32 = 0.0001;
/// the margin (the lining, and the skin that meets it) this near the eyeball rests on it
const SEAL_CONTACT_M: f32 = 0.002;
/// floats a render vertex in the seal's list
pub const SEAL_STRIDE: usize = 3;
/// the cornea's place: within SEAL_DOME_IN of the gaze no lid lies inside the eyeball's surface, past SEAL_DOME_OUT it
/// may (degrees; the table's dome ends at 32°)
pub const SEAL_DOME_IN: f32 = 28.0;
pub const SEAL_DOME_OUT: f32 = 34.0;
const LINING_FACING: f32 = 0.5;
/// a blink shuts this far past the lower lid's edge
const BLINK_OVERLAP_M: f32 = 0.0003;
/// a shut eye is shut from the front and from this far above and below (degrees)
const BLINK_VIEW_DEG: f32 = 20.0;
/// the blink's scale, within (an eye whose corner opens wider than hm08's, a region blend's, needs up to 4 there)
const BLINK_GAIN: (f32, f32) = (0.5, 6.0);
/// a blink's gain at a pair, at most
const PAIR_GAIN_MAX: f32 = 4.0;
/// the gain is the upper lid's: it fades out across this band (degrees about the eyeball's centre) either side of the
/// aperture's middle, and the lower lid keeps its own move (scaled with the upper, a corner's gain of 3.9 rolled the
/// lower lid over: its normals turned 160°)
const BLINK_SPLIT_DEG: f32 = 3.0;
/// a rim: within this of the eyeball's surface; the columns across an eye
const RIM_M: f32 = 0.004;
const BLINK_COLS: usize = 12;
/// a column whose upper rim the blink moves less than this is left out (a corner's)
const BLINK_MIN_M: f32 = 0.0008;
/// the lips' seal's scale on a face, within (a baby's lips rest further apart for its size than hm08's)
const LIP_GAIN: (f32, f32) = (0.0, 4.0);
/// the part of the margin every column of the lips keeps whatever its neighbours' gains (the median smooths the rest)
const LIP_LEAST: f32 = 0.2;
/// the slit is shut seen from the front and from below and above (pitch, degrees; the wrap's SEAL_VIEWS_DEG)
pub const LIP_VIEWS_DEG: [f32; 3] = [-20.0, 0.0, 15.0];

/// the lips' seal (expressions.json `lips`, made by tools/human/expressions.py)
#[derive(Clone)]
struct Lips {
    /// the seal's shape
    seal: usize,
    /// per column across the slit, by x: the lower lip's band (the slit's row and the next two in), body vertices
    cols: Vec<[u32; 3]>,
    /// the upper lip's band, as triangles of body vertices
    upper: Vec<[u32; 3]>,
    /// the weights (shape, weight) the slit is shut at; the margin it shuts by (m on hm08, scaled with the face)
    closed_at: Vec<Vec<(usize, f32)>>,
    margin: f32,
    /// per column: a corner's (its vertices the upper band's too, where the lips meet by the mesh)
    corner: Vec<bool>,
}

/// a carry's result, its buffers reused
#[derive(Default, Clone)]
pub struct Carried {
    /// per render vertex: first entry, entry count
    pub offsets: Vec<f32>,
    /// 8 floats an entry: dx, dy, dz, shape, nx, ny, nz, shape
    pub entries: Vec<f32>,
    /// per render vertex: 0 none, 1 the left eyeball, 2 the right
    pub eye_flag: Vec<u8>,
    /// per eye (left, right): centre x, y, z and radius
    pub eyes: [f32; 8],
    /// the most entries a render vertex has
    pub most: u32,
    /// the face's size against the base's
    pub scale: f32,
    /// per render vertex (SEAL_STRIDE): the seal's hold (0..1), the rest gap to the eyeball's surface (m), the side (0
    /// left, 1 right)
    pub seal: Vec<f32>,
    /// per side, left then right: SEAL_ROWS × SEAL_COLS outer radii (m), the front filled where a cornea would be
    pub seal_table: Vec<f32>,
    /// the render vertices held
    pub sealed: u32,
    /// per side: the blink's scale (its columns' mean), and per column across the eye (its angle about the eyeball's
    /// centre, radians, its gain)
    pub blink_gain: [f32; 2],
    pub blink_cols: [Vec<(f32, f32)>; 2],
    /// per side: the first and the last column's median gain, which the blink fades back to past its ends
    pub blink_ends: [[f32; 2]; 2],
    /// per side, per column: (its angle, the aperture's middle: the rims' mean elevation about the eyeball's centre,
    /// radians)
    pub blink_mids: [Vec<(f32, f32)>; 2],
    /// per blink corrective: (the corrective, its side, per column (angle, the blink's gain added at the pair))
    pub pair_cols: Vec<(usize, usize, Vec<(f32, f32)>)>,
    /// the lips' seal: per column across the slit (its x at rest, m; the seal's gain), by x
    pub lip_cols: Vec<(f32, f32)>,
    // scratch
    blink_dm: [Vec<(u32, [f32; 3])>; 2],
    dx: Vec<f32>,
    dm: Vec<f32>,
    mark: Vec<u32>,
    moved: Vec<u32>,
    touched: Vec<u32>,
    raw: Vec<(u32, u32, [f32; 6])>,
}

fn cross(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
}
fn sub(a: [f32; 3], b: [f32; 3]) -> [f32; 3] {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}
fn dot(a: [f32; 3], b: [f32; 3]) -> f32 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}
fn unit(a: [f32; 3]) -> [f32; 3] {
    let l = dot(a, a).sqrt();
    if l > 0.0 {
        [a[0] / l, a[1] / l, a[2] / l]
    } else {
        [0.0, 0.0, 0.0]
    }
}
fn p3(p: &[f32], v: usize) -> [f32; 3] {
    [p[3 * v], p[3 * v + 1], p[3 * v + 2]]
}

/// CSR from (key, value) pairs pushed in order, keys < n
fn csr(n: usize, pairs: &[(u32, u32)]) -> (Vec<u32>, Vec<u32>) {
    let mut off = vec![0u32; n + 1];
    for &(k, _) in pairs {
        off[k as usize + 1] += 1;
    }
    for i in 0..n {
        off[i + 1] += off[i];
    }
    let mut fill = off.clone();
    let mut out = vec![0u32; pairs.len()];
    for &(k, v) in pairs {
        out[fill[k as usize] as usize] = v;
        fill[k as usize] += 1;
    }
    (off, out)
}

impl Expressions {
    /// expressions.json and expressions.htgt, for a pack with its face loaded; `src` and `tris` are the bake's
    /// render topology (bake.rs: render vertex → morphed vertex, three render vertices a triangle)
    pub fn load(pack: &Pack, json_text: &str, htgt: Vec<u8>, src: &[u32], tris: &[u32]) -> Result<Expressions, String> {
        let face = pack.face.as_ref().ok_or("expressions: load the face first")?;
        let j = json::parse(json_text).map_err(|e| format!("expressions.json: {e:?}"))?;
        let n_body = pack.base.n;
        let n_slots = face.slot_count();
        let store = Store::new(htgt).map_err(|e| format!("expressions.htgt: {e:?}"))?;
        if store.base_count as usize != n_body + n_slots || store.base_check != pack.base.check {
            return Err("expressions.htgt: made for another base or other slots".into());
        }
        let (mut names, mut kinds) = (Vec::new(), Vec::new());
        for s in j.get("shapes").and_then(Json::arr).ok_or("expressions.json: no shapes")? {
            names.push(s.get("name").and_then(Json::str).ok_or("expressions.json: a shape's name")?.to_string());
            kinds.push(s.get("kind").and_then(Json::str).unwrap_or("arkit").to_string());
        }
        if names.len() != store.len() {
            return Err(format!("expressions: {} shapes named, {} in the bundle", names.len(), store.len()));
        }
        let mut looks = Vec::new();
        if let Some(lj) = j.get("looks").and_then(Json::obj) {
            for (name, l) in lj {
                let shape = names.iter().position(|n| n == name).ok_or_else(|| format!("expressions.json: look {name} is no shape"))?;
                let eye = if l.get("eye").and_then(Json::str) == Some("r") { 1 } else { 0 };
                let deg = |k: &str| l.get(k).and_then(Json::num).unwrap_or(0.0) as f32;
                looks.push(Look { shape, eye, yaw: deg("yawDeg"), pitch: deg("pitchDeg") });
            }
        }
        looks.sort_by_key(|l| l.shape);

        // ---- the morphed vertices' triangles and render vertices
        let n_morph = n_body + face.n_parts;
        let mut pairs: Vec<(u32, u32)> = Vec::with_capacity(tris.len());
        for (t, tri) in tris.chunks_exact(3).enumerate() {
            for &r in tri {
                pairs.push((src[r as usize], t as u32));
            }
        }
        pairs.dedup();
        let (vt_off, vt) = csr(n_morph, &pairs);
        let pairs: Vec<(u32, u32)> = src.iter().enumerate().map(|(r, &v)| (v, r as u32)).collect();
        let (rv_off, rv) = csr(n_morph, &pairs);

        // ---- the parts' vertices by what they hang from
        let mut pairs = Vec::new();
        let mut o = n_body;
        let mut eyes = None;
        let mut lashes = Vec::new();
        for p in &face.parts {
            if p.kind == "eyes" {
                eyes = Some((o, o + p.n));
            }
            if p.kind == "lashes" {
                lashes.push((o, o + p.n));
            }
            for v in 0..p.n {
                for i in 0..3 {
                    if p.w[3 * v + i] != 0.0 {
                        pairs.push((p.refs[3 * v + i], (o + v) as u32));
                    }
                }
            }
            o += p.n;
        }
        pairs.sort_unstable();
        pairs.dedup();
        let (hang_off, hang) = csr(n_body + n_slots, &pairs);

        // ---- the landmarks' spread on the base
        let lm: Vec<u32> = face.landmarks.iter().map(|l| l.vertex).collect();
        let spread0 = spread(&pack.base.pos, &lm);
        // ---- the seal's: each side's blink and eye corners
        let blink = ["eyeBlinkLeft", "eyeBlinkRight"].map(|b| names.iter().position(|n| n == b));
        let lid = |id: &str| face.landmark(id).map(|i| face.landmarks[i].vertex);
        let corners = [("eye-inner-l", "eye-outer-l"), ("eye-inner-r", "eye-outer-r")].map(|(a, b)| lid(a).zip(lid(b)));
        let mut blink_pairs = Vec::new();
        for (t, n) in names.iter().enumerate() {
            if let Some((a, b)) = n.split_once("__") {
                let side = blink.iter().position(|&x| x.is_some_and(|x| names[x] == a));
                if let (Some(side), Some(o)) = (side, names.iter().position(|x| x == b)) {
                    blink_pairs.push((t, side, o));
                }
            }
        }
        let lips = match j.get("lips") {
            Some(l) => Some(Lips::parse(l, &names, n_body)?),
            None => None,
        };
        let ex = Expressions { names, kinds, looks, store, n_body, lm, spread0, vt_off, vt, rv_off, rv, hang_off, hang, eyes, blink, corners, lashes, blink_pairs, lips };
        Ok(ex)
    }

    pub fn len(&self) -> usize {
        self.names.len()
    }
    pub fn is_empty(&self) -> bool {
        self.names.is_empty()
    }

    /// a vertex's area-weighted normal round its triangles, positions `p` moved by `d` (3 a morphed vertex) if given
    fn normal(&self, p: &[f32], src: &[u32], tris: &[u32], v: usize, d: Option<&[f32]>) -> [f32; 3] {
        let at = |x: usize| match d {
            Some(d) => [p[3 * x] + d[3 * x], p[3 * x + 1] + d[3 * x + 1], p[3 * x + 2] + d[3 * x + 2]],
            None => p3(p, x),
        };
        let mut n = [0.0f32; 3];
        for &t in &self.vt[self.vt_off[v] as usize..self.vt_off[v + 1] as usize] {
            let t = t as usize;
            let (a, b, c) = (at(src[tris[3 * t] as usize] as usize), at(src[tris[3 * t + 1] as usize] as usize), at(src[tris[3 * t + 2] as usize] as usize));
            let x = cross(sub(b, a), sub(c, a));
            n = [n[0] + x[0], n[1] + x[1], n[2] + x[2]];
        }
        unit(n)
    }

    /// carry every shape onto the character baked in `morphed` (the body's vertices, then the parts'); `src` and
    /// `tris` the bake's render topology
    pub fn carry(&self, pack: &Pack, morphed: &[f32], src: &[u32], tris: &[u32], out: &mut Carried) {
        let face = pack.face.as_ref().expect("expressions without a face");
        let (n_body, n_ext, n_morph, n_render) = (self.n_body, self.n_body + face.slot_count(), morphed.len() / 3, src.len());

        // ---- the face's size
        let s = if self.spread0 > 0.0 { spread(morphed, &self.lm) / self.spread0 } else { 1.0 };
        out.scale = s;

        // ---- the eyeballs: each side's sphere, its render vertices flagged, its outer surface's table
        out.eye_flag.clear();
        out.eye_flag.resize(n_render, 0);
        out.eyes = [0.0; 8];
        out.seal_table.clear();
        out.seal_table.resize(2 * SEAL_ROWS * SEAL_COLS, 0.0);
        let mut ball: [Vec<[u32; 3]>; 2] = [Vec::new(), Vec::new()];
        if let Some((a, b)) = self.eyes {
            for side in 0..2usize {
                let vs: Vec<usize> = (a..b).filter(|&v| (morphed[3 * v] > 0.0) == (side == 0)).collect();
                let (c, r) = sphere(morphed, &vs);
                out.eyes[4 * side..4 * side + 4].copy_from_slice(&[c[0], c[1], c[2], r]);
                for &v in &vs {
                    for &rv in &self.rv[self.rv_off[v] as usize..self.rv_off[v + 1] as usize] {
                        out.eye_flag[rv as usize] = 1 + side as u8;
                    }
                }
            }
            for t in tris.chunks_exact(3) {
                let v = [src[t[0] as usize], src[t[1] as usize], src[t[2] as usize]];
                if (v[0] as usize) >= a && (v[0] as usize) < b {
                    ball[if morphed[3 * v[0] as usize] > 0.0 { 0 } else { 1 }].push(v);
                }
            }
            const B: usize = SEAL_ROWS * SEAL_COLS;
            for side in 0..2usize {
                let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
                seal_table(morphed, &ball[side], c, out.eyes[4 * side + 3], &mut out.seal_table[side * B..(side + 1) * B]);
            }
        }

        // ---- the blink's reach: per side and column across the eye, the gain that brings the upper lid's rim down to
        // the lower lid's
        let mut rims: [Vec<(f32, usize, usize)>; 2] = [Vec::new(), Vec::new()];
        for side in 0..2 {
            out.blink_cols[side].clear();
            out.blink_mids[side].clear();
            let (Some(t), true) = (self.blink[side], self.eyes.is_some()) else { continue };
            let delta = self.delta_at(t);
            let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
            let table = &out.seal_table[side * SEAL_ROWS * SEAL_COLS..(side + 1) * SEAL_ROWS * SEAL_COLS];
            let still = eye_matrix(0.0, 0.0);
            for (az, u, l) in self.rims(morphed, &out.eyes, &out.seal_table, side) {
                let (du, dl) = (delta(u), delta(l));
                if s * dot(du, du).sqrt() < BLINK_MIN_M {
                    continue;
                }
                let (pu, pl) = (p3(morphed, u), p3(morphed, l));
                let (hu, hl) = (rim_hold(table, c, pu), rim_hold(table, c, pl));
                // (the gain the upper lid's; the lower keeps its own move)
                let open = |f: f32| {
                    let at = |p: [f32; 3], d: [f32; 3], h: (f32, f32), f: f32| {
                        seal_point(table, c, &still, [p[0] + f * s * d[0], p[1] + f * s * d[1], p[2] + f * s * d[2]], h.0, h.1)
                    };
                    lids_open(c, at(pu, du, hu, f), at(pl, dl, hl, 1.0))
                };
                // (a column the range can't shut, or shuts already at its least, has no rims of a lid: left out)
                let Some(gain) = shut_gain(open, BLINK_GAIN, false) else { continue };
                out.blink_cols[side].push((az, gain));
                out.blink_mids[side].push((az, 0.5 * (elevation(c, pu) + elevation(c, pl))));
                rims[side].push((az, u, l));
            }
            // (a column's gain: the median of it and its neighbours', against a stray rim; an end's, of it and the next
            // two in. The inner end's is its own if more: hm08's blink moves the lid least by the inner corner, and a
            // face whose eye opens wider there (made-004's region blend: 4 mm open where the blink moves the lid
            // 1.1 mm) is shut only by its own; past the end it fades back to the median, so the caruncle and the
            // lining by the corner are not driven by it. At the outer end the own gain folded the corner)
            let g: Vec<f32> = out.blink_cols[side].iter().map(|x| x.1).collect();
            for j in 0..g.len() {
                out.blink_cols[side][j].1 = median3(&g, j);
            }
            if let (Some(first), Some(last)) = (out.blink_cols[side].first().map(|x| x.1), out.blink_cols[side].last().map(|x| x.1)) {
                out.blink_ends[side] = [first, last];
                out.blink_cols[side][0].1 = first.max(g[0]);
            }
            let gs: Vec<f32> = out.blink_cols[side].iter().map(|x| x.1).collect();
            out.blink_gain[side] = if gs.is_empty() { 1.0 } else { gs.iter().sum::<f32>() / gs.len() as f32 };
        }
        // ---- a blink with another shape (its corrective's pair): per column, the blink's gain that shuts the eye at
        // the pair (the other shape and the corrective at 1), less the blink's own; the corrective carries the rest
        out.pair_cols.clear();
        for &(t, side, o) in &self.blink_pairs {
            let (Some(b), true) = (self.blink[side], !rims[side].is_empty()) else { continue };
            let (db, dot_, dc) = (self.delta_at(b), self.delta_at(o), self.delta_at(t));
            let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
            let table = &out.seal_table[side * SEAL_ROWS * SEAL_COLS..(side + 1) * SEAL_ROWS * SEAL_COLS];
            // (the eyeball turned as the other shape turns it, at 1)
            let mut w = vec![0.0f32; self.names.len()];
            w[o] = 1.0;
            let turn = eye_turns(&self.looks, &w)[side];
            let m = eye_matrix(turn[0], turn[1]);
            let mut cols = Vec::new();
            for (j, &(az, u, l)) in rims[side].iter().enumerate() {
                let moved = |v: usize| {
                    let (a, b) = (dot_(v), dc(v));
                    let p = p3(morphed, v);
                    [p[0] + s * (a[0] + b[0]), p[1] + s * (a[1] + b[1]), p[2] + s * (a[2] + b[2])]
                };
                let (pu, pl, du, dl) = (moved(u), moved(l), db(u), db(l));
                let (hu, hl) = (rim_hold(table, c, p3(morphed, u)), rim_hold(table, c, p3(morphed, l)));
                let open = |f: f32| {
                    let at = |p: [f32; 3], d: [f32; 3], h: (f32, f32), f: f32| {
                        seal_point(table, c, &m, [p[0] + f * s * d[0], p[1] + f * s * d[1], p[2] + f * s * d[2]], h.0, h.1)
                    };
                    lids_open(c, at(pu, du, hu, f), at(pl, dl, hl, 1.0))
                };
                let own = out.blink_cols[side][j].1;
                let gain = shut_gain(open, (0.0, PAIR_GAIN_MAX), true).unwrap_or(0.0);
                cols.push((az, (gain - own).max(0.0)));
            }
            let g: Vec<f32> = cols.iter().map(|x| x.1).collect();
            for j in 0..g.len() {
                cols[j].1 = median3(&g, j);
            }
            if cols.iter().any(|x| x.1 > 0.0) {
                out.pair_cols.push((t, side, cols));
            }
        }

        // ---- the lips' seal: per column across the slit, its gain on this face
        out.lip_cols.clear();
        if let Some(l) = &self.lips {
            self.lip_gains(l, morphed, s, &mut out.lip_cols);
        }

        // ---- the seal: the lid's vertices near each eyeball, their hold and rest gap; a lash takes its nearest lid
        // vertex's hold
        out.seal.clear();
        out.seal.resize(SEAL_STRIDE * n_render, 0.0);
        out.sealed = 0;
        if self.eyes.is_some() {
            // (vertex, side, hold, rest gap, skin); per body vertex its place there
            let mut held: Vec<(usize, usize, f32, f32, bool)> = Vec::new();
            let mut cand = vec![u32::MAX; n_body];
            let back = SEAL_BACK_DEG.to_radians().cos();
            const B: usize = SEAL_ROWS * SEAL_COLS;
            for v in 0..n_body {
                for side in 0..2usize {
                    let e = &out.eyes[4 * side..4 * side + 4];
                    let table = &out.seal_table[side * B..(side + 1) * B];
                    let q = sub(p3(morphed, v), [e[0], e[1], e[2]]);
                    let d = dot(q, q).sqrt();
                    if d > e[3] + 0.006 || d < 1e-6 {
                        continue;
                    }
                    let u = [q[0] / d, q[1] / d, q[2] / d];
                    if u[2] < back {
                        continue;
                    }
                    let g = d - seal_radius(table, u);
                    if (SEAL_IN_M..SEAL_FREE_M).contains(&g) {
                        let n = self.normal(morphed, src, tris, v, None);
                        let skin = -dot(n, u) < LINING_FACING;
                        cand[v] = held.len() as u32;
                        held.push((v, side, 1.0 - smoothstep(SEAL_FULL_M, SEAL_FREE_M, g), g, skin));
                    }
                }
            }
            // the margin rests on the eyeball, at rest too: the lining, and the skin that meets it, within
            // SEAL_CONTACT_M of the eyeball are put SEAL_SKIN_M from it, fully held (where a face's lid stood off the
            // eyeball, as at an outer corner, its lining showed); the rest of the lid's skin stands off the eyeball at
            // least SEAL_SKIN_M (a face whose fit sank a lid in is mended), and so does the lining's row that meets
            // the skin (a baby's lid margin rolls in: made-007's lay 0.3 mm inside the white at rest)
            let (mut moved, mut kept) = (vec![0.0f32; held.len()], vec![0.0f32; held.len()]);
            for j in 0..held.len() {
                let (v, side, k, g, skin) = held[j];
                let touches = |want_skin: bool| {
                    self.vt[self.vt_off[v] as usize..self.vt_off[v + 1] as usize].iter().any(|&t| {
                        (0..3).any(|c| {
                            let w = cand[src[tris[3 * t as usize + c] as usize] as usize];
                            w != u32::MAX && held[w as usize].4 == want_skin && held[w as usize].1 == side
                        })
                    })
                };
                let meets = !skin || touches(false);
                let rim = !skin && touches(true);
                let (k, g2) = if (meets && g > SEAL_SKIN_M && g <= SEAL_CONTACT_M) || (rim && g <= SEAL_SKIN_M) {
                    (1.0, SEAL_SKIN_M)
                } else if skin {
                    (k, g.max(SEAL_SKIN_M))
                } else {
                    (k, g)
                };
                // (and none lies inside the cornea's place: a lining's vertex there at rest, as on a small child's
                // lower lid, is mended, and stays out when the eyeball turns it onto the white)
                let q = sub(p3(morphed, v), [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]]);
                let g2 = g2 - cornea(q[2] / dot(q, q).sqrt()) * g2.min(0.0);
                moved[j] = g2 - g;
                kept[j] = k;
                self.seal_set(out, v, [k, g2, side as f32]);
            }
            // a lash: its nearest lid vertex's hold, and as that moved at rest
            for &(a, b) in &self.lashes {
                for v in a..b {
                    let p = p3(morphed, v);
                    let near = (0..held.len()).min_by(|&x, &y| {
                        let (dx, dy) = (sub(p3(morphed, held[x].0), p), sub(p3(morphed, held[y].0), p));
                        dot(dx, dx).total_cmp(&dot(dy, dy))
                    });
                    if let Some(j) = near {
                        let (side, k) = (held[j].1, kept[j]);
                        let e = &out.eyes[4 * side..4 * side + 4];
                        let table = &out.seal_table[side * B..(side + 1) * B];
                        let q = sub(p, [e[0], e[1], e[2]]);
                        let d = dot(q, q).sqrt();
                        let g = d - seal_radius(table, [q[0] / d, q[1] / d, q[2] / d]);
                        self.seal_set(out, v, [k, g + moved[j], side as f32]);
                    }
                }
            }
        }

        // the character at rest as the seal leaves it (the stage's base normals are made from it, worker.ts), and per
        // morphed vertex its seal (hold, rest gap, side) if held: each shape's normal change is measured between the
        // sealed rest and the shape at 1 sealed, the eyeball turned as the shape turns it, so the lids' normals follow
        // the seal (a blink's lid, scaled to shut and laid on the eyeball, shades as the exact bake does)
        let mut seal_of: Vec<Option<[f32; SEAL_STRIDE]>> = vec![None; n_morph];
        for (v, x) in seal_of.iter_mut().enumerate() {
            let (a, b) = (self.rv_off[v] as usize, self.rv_off[v + 1] as usize);
            if a < b && !out.seal.is_empty() {
                let r = self.rv[a] as usize;
                let q = &out.seal[SEAL_STRIDE * r..SEAL_STRIDE * (r + 1)];
                if q[0] > 0.0 {
                    *x = Some([q[0], q[1], q[2]]);
                }
            }
        }
        let held_m: Vec<usize> = (0..n_morph).filter(|&v| seal_of[v].is_some()).collect();
        let still = eye_matrix(0.0, 0.0);
        let sealed_at = |p: [f32; 3], x: [f32; SEAL_STRIDE], m: &[f32; 9], eyes: &[f32; 8], table: &[f32]| {
            let side = x[2] as usize;
            const B: usize = SEAL_ROWS * SEAL_COLS;
            seal_point(&table[side * B..(side + 1) * B], [eyes[4 * side], eyes[4 * side + 1], eyes[4 * side + 2]], m, p, x[0], x[1])
        };
        let mut rest = morphed.to_vec();
        for &v in &held_m {
            let p = sealed_at(p3(morphed, v), seal_of[v].unwrap(), &still, &out.eyes, &out.seal_table);
            rest[3 * v..3 * v + 3].copy_from_slice(&p);
        }
        let mut ps = rest.clone();
        let mut w1 = vec![0.0f32; self.names.len()];

        // ---- per shape: the moves, the parts' moves, the normals' change
        out.dx.clear();
        out.dx.resize(3 * n_ext, 0.0);
        out.dm.clear();
        out.dm.resize(3 * n_morph, 0.0);
        out.mark.clear();
        out.mark.resize(n_morph, u32::MAX);
        out.raw.clear();
        for t in 0..self.store.len() {
            let tg = self.store.target(t);
            let stamp = t as u32;
            out.moved.clear();
            // the body's and the slots' moves
            for k in 0..tg.count {
                let e = tg.index(k);
                let d = tg.delta(k);
                let x = [s * d[0], s * d[1], s * d[2]];
                out.dx[3 * e..3 * e + 3].copy_from_slice(&x);
                if e < n_body {
                    out.dm[3 * e..3 * e + 3].copy_from_slice(&x);
                    out.mark[e] = stamp;
                    out.moved.push(e as u32);
                }
            }
            // the parts that hang from what moved
            for k in 0..tg.count {
                let e = tg.index(k);
                for &pv in &self.hang[self.hang_off[e] as usize..self.hang_off[e + 1] as usize] {
                    let pv = pv as usize;
                    if out.mark[pv] == stamp {
                        continue;
                    }
                    out.mark[pv] = stamp;
                    out.moved.push(pv as u32);
                }
            }
            let mut o = n_body;
            for p in &face.parts {
                for &pv in out.moved.iter().filter(|&&x| (x as usize) >= o && (x as usize) < o + p.n) {
                    let v = pv as usize - o;
                    let mut q = [0.0f32; 3];
                    for i in 0..3 {
                        let w = p.w[3 * v + i];
                        if w != 0.0 {
                            let r = p.refs[3 * v + i] as usize;
                            q = [q[0] + w * out.dx[3 * r], q[1] + w * out.dx[3 * r + 1], q[2] + w * out.dx[3 * r + 2]];
                        }
                    }
                    out.dm[3 * pv as usize..3 * pv as usize + 3].copy_from_slice(&q);
                }
                o += p.n;
            }
            // a blink's corrective: the blink's gain added at the pair, column by column
            if let Some(k) = out.pair_cols.iter().position(|x| x.0 == t) {
                let side = out.pair_cols[k].1;
                let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
                for j in 0..out.blink_dm[side].len() {
                    let (v, d) = out.blink_dm[side][j];
                    let v = v as usize;
                    let az = (morphed[3 * v] - c[0]).atan2(morphed[3 * v + 2] - c[2]);
                    let f = column_gain(&out.pair_cols[k].2, az, Some([0.0, 0.0])) * upper(&out.blink_mids[side], c, p3(morphed, v), az);
                    if f == 0.0 {
                        continue;
                    }
                    for a in 0..3 {
                        out.dm[3 * v + a] += f * d[a];
                    }
                    if out.mark[v] != stamp {
                        out.mark[v] = stamp;
                        out.moved.push(v as u32);
                    }
                }
            }
            // a blink: each vertex's move scaled by its column's gain, to shut this character's eye (its moves kept,
            // unscaled, for its correctives)
            if let Some(side) = self.blink.iter().position(|&b| b == Some(t)) {
                out.blink_dm[side].clear();
                for &v in &out.moved {
                    out.blink_dm[side].push((v, p3(&out.dm, v as usize)));
                }
                let cols = &out.blink_cols[side];
                if !cols.is_empty() {
                    let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
                    for &v in &out.moved {
                        let v = v as usize;
                        let az = (morphed[3 * v] - c[0]).atan2(morphed[3 * v + 2] - c[2]);
                        let g = column_gain(cols, az, Some(out.blink_ends[side]));
                        let g = 1.0 + upper(&out.blink_mids[side], c, p3(morphed, v), az) * (g - 1.0);
                        for a in 0..3 {
                            out.dm[3 * v + a] *= g;
                        }
                    }
                }
            }
            // the lips' seal: each vertex's move scaled by its column's gain, to shut this face's slit
            if self.lips.as_ref().is_some_and(|l| l.seal == t) && !out.lip_cols.is_empty() {
                for &v in &out.moved {
                    let v = v as usize;
                    let g = column_gain(&out.lip_cols, morphed[3 * v], None);
                    for a in 0..3 {
                        out.dm[3 * v + a] *= g;
                    }
                }
            }
            // the shape at 1, sealed: its moved vertices, and (a look turning an eyeball) every held vertex of that
            // side; the ones re-sealed join the moved, for their normals
            if t < w1.len() {
                w1[t] = 1.0;
            }
            let turns = eye_turns(&self.looks, &w1);
            if t < w1.len() {
                w1[t] = 0.0;
            }
            let ms = [eye_matrix(turns[0][0], turns[0][1]), eye_matrix(turns[1][0], turns[1][1])];
            let turned = [turns[0] != [0.0, 0.0], turns[1] != [0.0, 0.0]];
            for &v in &held_m {
                let x = seal_of[v].unwrap();
                if turned[x[2] as usize] && out.mark[v] != stamp {
                    out.mark[v] = stamp;
                    out.moved.push(v as u32);
                }
            }
            for &v in &out.moved {
                let v = v as usize;
                let p = [morphed[3 * v] + out.dm[3 * v], morphed[3 * v + 1] + out.dm[3 * v + 1], morphed[3 * v + 2] + out.dm[3 * v + 2]];
                let p = match seal_of[v] {
                    Some(x) => sealed_at(p, x, &ms[x[2] as usize], &out.eyes, &out.seal_table),
                    None => p,
                };
                ps[3 * v..3 * v + 3].copy_from_slice(&p);
            }
            // the vertices whose normals change: round each moved one
            out.touched.clear();
            for &v in &out.moved {
                let v = v as usize;
                for &tr in &self.vt[self.vt_off[v] as usize..self.vt_off[v + 1] as usize] {
                    for c in 0..3 {
                        let w = src[tris[3 * tr as usize + c] as usize];
                        if out.mark[w as usize] != stamp {
                            out.mark[w as usize] = stamp;
                            out.touched.push(w);
                        }
                    }
                }
            }
            let mut all = std::mem::take(&mut out.moved);
            all.extend_from_slice(&out.touched);
            for &v in &all {
                let v = v as usize;
                let n0 = self.normal(&rest, src, tris, v, None);
                let mut n1 = self.normal(&ps, src, tris, v, None);
                // a held vertex's change is kept in the frame that rolls with it round the eyeball (its direction from
                // the eyeball's centre, the shape at 1 rolled back to rest): the stage rolls the sum forward by the
                // direction it finds, so a lid sliding over the eyeball shades right at any mix (summed as plain
                // changes, a half blink with a look left 253 of 1926 lid vertices more than 20° off)
                if let Some(x) = seal_of[v] {
                    let side = x[2] as usize;
                    let c = [out.eyes[4 * side], out.eyes[4 * side + 1], out.eyes[4 * side + 2]];
                    n1 = roll(unit(sub(p3(&ps, v), c)), unit(sub(p3(&rest, v), c)), n1);
                }
                let d = p3(&out.dm, v);
                let dn = sub(n1, n0);
                if dot(d, d) < 1e-14 && dot(dn, dn) < 1e-10 {
                    continue;
                }
                for &r in &self.rv[self.rv_off[v] as usize..self.rv_off[v + 1] as usize] {
                    out.raw.push((r, t as u32, [d[0], d[1], d[2], dn[0], dn[1], dn[2]]));
                }
            }
            // clear the scratch for the next shape
            for k in 0..tg.count {
                let e = tg.index(k);
                out.dx[3 * e..3 * e + 3].fill(0.0);
            }
            for &v in &all {
                let v = v as usize;
                out.dm[3 * v..3 * v + 3].fill(0.0);
                ps[3 * v..3 * v + 3].copy_from_slice(&rest[3 * v..3 * v + 3]);
            }
            out.moved = all;
        }

        // ---- grouped by render vertex (shapes in order within each: the raw list is by shape, so a stable sort)
        out.raw.sort_by_key(|e| e.0);
        out.offsets.clear();
        out.offsets.resize(2 * n_render, 0.0);
        out.entries.clear();
        out.entries.reserve(8 * out.raw.len());
        out.most = 0;
        let mut k = 0;
        while k < out.raw.len() {
            let r = out.raw[k].0 as usize;
            let start = k;
            while k < out.raw.len() && out.raw[k].0 as usize == r {
                let (_, t, d) = out.raw[k];
                out.entries.extend_from_slice(&[d[0], d[1], d[2], t as f32, d[3], d[4], d[5], t as f32]);
                k += 1;
            }
            out.offsets[2 * r] = start as f32;
            out.offsets[2 * r + 1] = (k - start) as f32;
            out.most = out.most.max((k - start) as u32);
        }

    }
}

impl Expressions {
    /// a side's lids' rims, column by column across the eye: BLINK_COLS columns between its corners (the eye-inner and
    /// eye-outer landmarks' angles about the eyeball's centre, 8 % in from each); in each, of the body's vertices near
    /// the eyeball and in front of its centre, the two either side of the gap in elevation that holds the line between
    /// the corners (the aperture): (the column's angle, the upper rim, the lower rim), morphed indices. The lid-upper
    /// and lid-lower landmarks sit higher on the lids than their rims, and move about half as far
    fn rims(&self, p: &[f32], eyes: &[f32; 8], table: &[f32], side: usize) -> Vec<(f32, usize, usize)> {
        let Some((cin, cout)) = self.corners[side] else { return Vec::new() };
        let c = [eyes[4 * side], eyes[4 * side + 1], eyes[4 * side + 2]];
        let table = &table[side * SEAL_ROWS * SEAL_COLS..(side + 1) * SEAL_ROWS * SEAL_COLS];
        let angles = |v: usize| {
            let q = sub(p3(p, v), c);
            (q[0].atan2(q[2]), q[1].atan2(q[2]))
        };
        let ((a0, e0), (a1, e1)) = (angles(cin as usize), angles(cout as usize));
        let span = a1 - a0;
        let half = (0.5 * span.abs() / BLINK_COLS as f32).max(2f32.to_radians());
        // the vertices near the eyeball, in front of its centre: (angle, elevation, vertex)
        let mut near: Vec<(f32, f32, usize)> = Vec::new();
        for v in 0..self.n_body {
            let q = sub(p3(p, v), c);
            let d = dot(q, q).sqrt();
            if d > eyes[4 * side + 3] + 0.004 || d < 1e-6 || q[2] <= 0.0 {
                continue;
            }
            if d - seal_radius(table, [q[0] / d, q[1] / d, q[2] / d]) > RIM_M {
                continue;
            }
            let (a, e) = angles(v);
            near.push((a, e, v));
        }
        let mut out = Vec::new();
        for j in 0..BLINK_COLS {
            let f = 0.08 + 0.84 * (j as f32 + 0.5) / BLINK_COLS as f32;
            let (at, line) = (a0 + span * f, e0 + (e1 - e0) * f);
            let mut col: Vec<(f32, usize)> = near.iter().filter(|x| (x.0 - at).abs() <= half).map(|x| (x.1, x.2)).collect();
            col.sort_by(|a, b| a.0.total_cmp(&b.0));
            let up = col.iter().position(|x| x.0 > line);
            if let Some(k) = up.filter(|&k| k > 0) {
                out.push((at, col[k].1, col[k - 1].1));
            }
        }
        out
    }

    /// the lips' seal's gain per column on the face in `morphed` (s its size against the base's): at each of the
    /// weights the slit is shut at, the least that shuts the column (`lip_open` plus the margin at most 0; 0 if it is
    /// shut without); the most of those, then the median of each column and its neighbours, but never less than the
    /// column's own least that keeps LIP_LEAST of the margin (but at a corner, where the lips meet by the mesh): the
    /// median smooths the margin, not the seal
    fn lip_gains(&self, l: &Lips, morphed: &[f32], s: f32, out: &mut Vec<(f32, f32)>) {
        let nb = self.n_body;
        let add = |p: &mut [f32], t: usize, w: f32| {
            let tg = self.store.target(t);
            for k in 0..tg.count {
                let (e, d) = (tg.index(k), tg.delta(k));
                if e < nb {
                    for a in 0..3 {
                        p[3 * e + a] += w * s * d[a];
                    }
                }
            }
        };
        let mut sd = vec![0.0f32; 3 * nb];
        add(&mut sd, l.seal, 1.0);
        // per column: the gain the margin wants, and the least that shuts it at all
        let (mut gain, mut need) = (vec![f32::NAN; l.cols.len()], vec![LIP_GAIN.0; l.cols.len()]);
        let mut p = morphed[..3 * nb].to_vec();
        for set in &l.closed_at {
            p.copy_from_slice(&morphed[..3 * nb]);
            for &(t, w) in set {
                add(&mut p, t, w);
            }
            let (pr, sr) = (&p, &sd);
            let at = |g: f32| move |v: usize| [pr[3 * v] + g * sr[3 * v], pr[3 * v + 1] + g * sr[3 * v + 1], pr[3 * v + 2] + g * sr[3 * v + 2]];
            for (j, c) in l.cols.iter().enumerate() {
                if lip_open(&l.upper, c, at(0.0)).is_none() {
                    continue;
                }
                let open = |g: f32, m: f32| lip_open(&l.upper, c, at(g)).map_or(f32::NEG_INFINITY, |o| o + m);
                let g = shut_gain(|g| open(g, l.margin * s), LIP_GAIN, true).unwrap_or(LIP_GAIN.0);
                if !(g <= gain[j]) {
                    gain[j] = g;
                }
                if !l.corner[j] {
                    need[j] = need[j].max(shut_gain(|g| open(g, LIP_LEAST * l.margin * s), LIP_GAIN, true).unwrap_or(LIP_GAIN.0));
                }
            }
        }
        // (a column the upper lip's band doesn't reach, as past a corner, keeps the seal as made)
        let g: Vec<f32> = gain.iter().map(|&x| if x.is_nan() { 1.0 } else { x }).collect();
        out.clear();
        for (j, c) in l.cols.iter().enumerate() {
            out.push((morphed[3 * c[0] as usize], median3(&g, j).max(need[j])));
        }
        out.sort_by(|a, b| a.0.total_cmp(&b.0));
    }

    /// the lips' seal's columns and the upper lip's band (body vertices; expressions.json `lips`), for the tests
    pub fn lip_bands(&self) -> Option<(&[[u32; 3]], &[[u32; 3]])> {
        self.lips.as_ref().map(|l| (&l.cols[..], &l.upper[..]))
    }

    fn seal_set(&self, out: &mut Carried, v: usize, x: [f32; SEAL_STRIDE]) {
        for &r in &self.rv[self.rv_off[v] as usize..self.rv_off[v + 1] as usize] {
            out.seal[SEAL_STRIDE * r as usize..SEAL_STRIDE * (r as usize + 1)].copy_from_slice(&x);
            out.sealed += 1;
        }
    }

    /// a shape's body move (unscaled) at a vertex, looked up
    fn delta_at(&self, t: usize) -> impl Fn(usize) -> [f32; 3] + '_ {
        let tg = self.store.target(t);
        move |v: usize| (0..tg.count).find(|&k| tg.index(k) == v).map(|k| tg.delta(k)).unwrap_or([0.0; 3])
    }

    /// the shapes at `weights` (one a shape) and the looks, added to `morphed` (the carry's character) on the CPU, as
    /// the GPU adds them, then the seal: for the tools (the golden shots, the seal check) and the tests
    #[allow(clippy::needless_range_loop)]
    pub fn apply(&self, c: &Carried, weights: &[f32], morphed: &mut [f32]) {
        let n_morph = morphed.len() / 3;
        for v in 0..n_morph {
            let (a, b) = (self.rv_off[v] as usize, self.rv_off[v + 1] as usize);
            if a == b {
                continue;
            }
            let r = self.rv[a] as usize;
            let (start, count) = (c.offsets[2 * r] as usize, c.offsets[2 * r + 1] as usize);
            for e in c.entries[8 * start..8 * (start + count)].chunks_exact(8) {
                let w = weights.get(e[3] as usize).copied().unwrap_or(0.0);
                if w != 0.0 {
                    for k in 0..3 {
                        morphed[3 * v + k] += w * e[k];
                    }
                }
            }
        }
        if let Some((a, b)) = self.eyes {
            let turns = eye_turns(&self.looks, weights);
            let ms = [eye_matrix(turns[0][0], turns[0][1]), eye_matrix(turns[1][0], turns[1][1])];
            for side in 0..2usize {
                let m = ms[side];
                let ctr = [c.eyes[4 * side], c.eyes[4 * side + 1], c.eyes[4 * side + 2]];
                for v in a..b {
                    if (morphed[3 * v] > 0.0) != (side == 0) {
                        continue;
                    }
                    let q = sub(p3(morphed, v), ctr);
                    for k in 0..3 {
                        morphed[3 * v + k] = ctr[k] + m[3 * k] * q[0] + m[3 * k + 1] * q[1] + m[3 * k + 2] * q[2];
                    }
                }
            }
            // the seal
            if !c.seal.is_empty() {
                for v in 0..n_morph {
                    let (a, b) = (self.rv_off[v] as usize, self.rv_off[v + 1] as usize);
                    if a == b {
                        continue;
                    }
                    let r = self.rv[a] as usize;
                    let x = &c.seal[SEAL_STRIDE * r..SEAL_STRIDE * (r + 1)];
                    if x[0] <= 0.0 {
                        continue;
                    }
                    let side = x[2] as usize;
                    const B: usize = SEAL_ROWS * SEAL_COLS;
                    let table = &c.seal_table[side * B..(side + 1) * B];
                    let ctr = [c.eyes[4 * side], c.eyes[4 * side + 1], c.eyes[4 * side + 2]];
                    let p = seal_point(table, ctr, &ms[side], p3(morphed, v), x[0], x[1]);
                    morphed[3 * v..3 * v + 3].copy_from_slice(&p);
                }
            }
        }
    }
}

/// a side's table: the eyeball's outer radius by direction about its centre `c` (the farthest of its triangles along
/// each ray; a miss is `r`), the front within SEAL_DOME_ROW filled to the ring's mean there
fn seal_table(p: &[f32], ball: &[[u32; 3]], c: [f32; 3], r: f32, out: &mut [f32]) {
    let tri: Vec<[[f32; 3]; 3]> = ball.iter().map(|t| t.map(|v| p3(p, v as usize))).collect();
    for row in 0..SEAL_ROWS {
        let th = (row as f32 * SEAL_STEP_T).to_radians();
        for col in 0..SEAL_COLS {
            let ph = (col as f32 * SEAL_STEP_P).to_radians();
            let u = [th.sin() * ph.cos(), th.sin() * ph.sin(), th.cos()];
            let mut far = -1.0f32;
            for t in &tri {
                if let Some(d) = ray_tri(c, u, t) {
                    far = far.max(d);
                }
            }
            out[row * SEAL_COLS + col] = if far > 0.0 { far } else { r };
        }
    }
    let ring: f32 = out[SEAL_DOME_ROW * SEAL_COLS..(SEAL_DOME_ROW + 1) * SEAL_COLS].iter().sum::<f32>() / SEAL_COLS as f32;
    for x in &mut out[..SEAL_DOME_ROW * SEAL_COLS] {
        *x = x.max(ring);
    }
}

impl Lips {
    fn parse(l: &Json, names: &[String], n_body: usize) -> Result<Lips, String> {
        let bad = |k: &str| format!("expressions.json: lips.{k}");
        let shape = |n: &str| names.iter().position(|x| x == n);
        let seal = l.get("seal").and_then(Json::str).and_then(shape).ok_or_else(|| bad("seal"))?;
        let rows = |k: &str| -> Result<Vec<[u32; 3]>, String> {
            let mut out = Vec::new();
            for r in l.get(k).and_then(Json::arr).ok_or_else(|| bad(k))? {
                let r = r.arr().filter(|r| r.len() == 3).ok_or_else(|| bad(k))?;
                let mut o = [0u32; 3];
                for i in 0..3 {
                    let v = r[i].num().filter(|&v| v >= 0.0 && (v as usize) < n_body).ok_or_else(|| bad(k))?;
                    o[i] = v as u32;
                }
                out.push(o);
            }
            Ok(out)
        };
        let (cols, upper) = (rows("columns")?, rows("upper")?);
        let mut closed_at = Vec::new();
        for w in l.get("closedAt").and_then(Json::arr).ok_or_else(|| bad("closedAt"))? {
            let mut set = Vec::new();
            for (n, x) in w.obj().ok_or_else(|| bad("closedAt"))? {
                let t = shape(n).ok_or_else(|| bad(&format!("closedAt: {n} is no shape")))?;
                set.push((t, x.num().ok_or_else(|| bad("closedAt"))? as f32));
            }
            closed_at.push(set);
        }
        let margin = l.get("marginM").and_then(Json::num).unwrap_or(0.0) as f32;
        if cols.is_empty() || upper.is_empty() {
            return Err(bad("columns"));
        }
        let corner = cols.iter().map(|c| c.iter().any(|v| upper.iter().any(|t| t.contains(v)))).collect();
        Ok(Lips { seal, cols, upper, closed_at, margin, corner })
    }
}

/// how far open the lips' slit is as seen at a column (m; shut < 0), positions by `p` (a body vertex's): per view
/// (LIP_VIEWS_DEG), the upper lip's band's lowest point in the picture where it crosses the plane x of the column's slit
/// vertex, less the column's lower band's highest; the most of the views. A view from `a` above has the picture's up
/// (0, cos a, −sin a). None where the band doesn't cross the plane (tools/human/expressions.py slit_open, the same)
pub fn lip_open(upper: &[[u32; 3]], col: &[u32; 3], p: impl Fn(usize) -> [f32; 3]) -> Option<f32> {
    let xc = p(col[0] as usize)[0];
    let views = LIP_VIEWS_DEG.map(|a| a.to_radians().sin_cos());
    let h = |q: [f32; 3], (sa, ca): (f32, f32)| ca * q[1] - sa * q[2];
    let mut low = [f32::INFINITY; 3];
    let mut cut = false;
    for t in upper {
        for (a, b) in [(t[0], t[1]), (t[1], t[2]), (t[2], t[0])] {
            let (pa, pb) = (p(a as usize), p(b as usize));
            let (xa, xb) = (pa[0] - xc, pb[0] - xc);
            let q = if xa == 0.0 {
                pa
            } else if xa * xb < 0.0 {
                let u = xa / (xa - xb);
                [pa[0] + u * (pb[0] - pa[0]), pa[1] + u * (pb[1] - pa[1]), pa[2] + u * (pb[2] - pa[2])]
            } else {
                continue;
            };
            cut = true;
            for (k, &v) in views.iter().enumerate() {
                low[k] = low[k].min(h(q, v));
            }
        }
    }
    if !cut {
        return None;
    }
    let mut most = f32::NEG_INFINITY;
    for (k, &v) in views.iter().enumerate() {
        let high = col.iter().map(|&x| h(p(x as usize), v)).fold(f32::NEG_INFINITY, f32::max);
        most = most.max(low[k] - high);
    }
    Some(most)
}

/// Möller–Trumbore, both faces: the ray's distance to the triangle
fn ray_tri(o: [f32; 3], u: [f32; 3], t: &[[f32; 3]; 3]) -> Option<f32> {
    let (e1, e2) = (sub(t[1], t[0]), sub(t[2], t[0]));
    let h = cross(u, e2);
    let a = dot(e1, h);
    if a.abs() < 1e-14 {
        return None;
    }
    let f = 1.0 / a;
    let s = sub(o, t[0]);
    let bu = f * dot(s, h);
    if !(0.0..=1.0).contains(&bu) {
        return None;
    }
    let q = cross(s, e1);
    let bv = f * dot(u, q);
    if bv < 0.0 || bu + bv > 1.0 {
        return None;
    }
    let d = f * dot(e2, q);
    (d > 0.0).then_some(d)
}

/// the blink's gain at angle `az` across the eye: between its columns linearly, past them the end's (fading to
/// `base`, if given, the first column's then the last's, over a column's width)
fn column_gain(cols: &[(f32, f32)], az: f32, base: Option<[f32; 2]>) -> f32 {
    let (first, last) = (cols[0], cols[cols.len() - 1]);
    let (lo, hi, base) = if first.0 <= last.0 {
        (first, last, base.map(|b| (b[0], b[1])))
    } else {
        (last, first, base.map(|b| (b[1], b[0])))
    };
    let width = if cols.len() > 1 { (hi.0 - lo.0) / (cols.len() - 1) as f32 } else { 0.1 };
    if az <= lo.0 {
        let t = ((lo.0 - az) / width).min(1.0);
        return base.map_or(lo.1, |b| lo.1 + t * (b.0 - lo.1));
    }
    if az >= hi.0 {
        let t = ((az - hi.0) / width).min(1.0);
        return base.map_or(hi.1, |b| hi.1 + t * (b.1 - hi.1));
    }
    for w in cols.windows(2) {
        let (a, b) = if w[0].0 <= w[1].0 { (w[0], w[1]) } else { (w[1], w[0]) };
        if az >= a.0 && az <= b.0 {
            let t = if b.0 > a.0 { (az - a.0) / (b.0 - a.0) } else { 0.0 };
            return a.1 + t * (b.1 - a.1);
        }
    }
    hi.1
}

/// a point's elevation about the eyeball's centre `c` (radians, up positive)
fn elevation(c: [f32; 3], p: [f32; 3]) -> f32 {
    let q = sub(p, c);
    (q[1] / dot(q, q).sqrt().max(1e-9)).clamp(-1.0, 1.0).asin()
}

/// how much a point is the upper lid's (1) or the lower's (0): its elevation against the aperture's middle at its
/// angle `az` across the eye, faded over BLINK_SPLIT_DEG either side
fn upper(mids: &[(f32, f32)], c: [f32; 3], p: [f32; 3], az: f32) -> f32 {
    if mids.is_empty() {
        return 1.0;
    }
    let mid = column_gain(mids, az, None);
    let b = BLINK_SPLIT_DEG.to_radians();
    smoothstep(mid - b, mid + b, elevation(c, p))
}

/// a rim's hold under the seal, from its rest: (hold, gap), as the seal's lid contact makes it (expr.rs carry, "the
/// seal")
fn rim_hold(table: &[f32], c: [f32; 3], p: [f32; 3]) -> (f32, f32) {
    let q = sub(p, c);
    let d = dot(q, q).sqrt();
    let g = d - seal_radius(table, [q[0] / d, q[1] / d, q[2] / d]);
    if g <= SEAL_CONTACT_M {
        (1.0, g.max(SEAL_SKIN_M))
    } else {
        (1.0 - smoothstep(SEAL_FULL_M, SEAL_FREE_M, g), g)
    }
}

/// how open the lids are at a column (m; shut ≤ 0) by their rims (upper, lower): the upper rim's height less the lower's
/// plus BLINK_OVERLAP_M, the most of it seen from the front and from BLINK_VIEW_DEG above and below (the seal check's
/// views)
fn lids_open(c: [f32; 3], u: [f32; 3], l: [f32; 3]) -> f32 {
    let (qu, ql) = (sub(u, c), sub(l, c));
    let mut most = f32::NEG_INFINITY;
    for a in [-BLINK_VIEW_DEG, 0.0, BLINK_VIEW_DEG] {
        let (sa, ca) = a.to_radians().sin_cos();
        // the picture's up, a view from `a` above the gaze
        let h = |q: [f32; 3]| ca * q[1] - sa * q[2];
        most = most.max(h(qu) - h(ql));
    }
    most + BLINK_OVERLAP_M
}

/// the gain on a blink that shuts the lids (`open` of the gain, ≤ 0 shut), by bisection within `range`; None when they
/// are shut already at the range's least, or the range can't shut them (or, with `cap`, the range's most then)
fn shut_gain(open: impl Fn(f32) -> f32, range: (f32, f32), cap: bool) -> Option<f32> {
    let (mut lo, mut hi) = range;
    if open(lo) <= 0.0 {
        return None;
    }
    if open(hi) > 0.0 {
        return cap.then_some(hi);
    }
    for _ in 0..40 {
        let m = 0.5 * (lo + hi);
        if open(m) > 0.0 {
            lo = m;
        } else {
            hi = m;
        }
    }
    Some(0.5 * (lo + hi))
}

/// how much a direction whose z (in the eyeball's rest frame) is `z` lies in the cornea's place: 1 within
/// SEAL_DOME_IN of the gaze, 0 past SEAL_DOME_OUT
pub fn cornea(z: f32) -> f32 {
    1.0 - smoothstep(SEAL_DOME_IN, SEAL_DOME_OUT, z.clamp(-1.0, 1.0).acos().to_degrees())
}

/// the median of `g[j]` and its neighbours; at an end, of it and the next two in
fn median3(g: &[f32], j: usize) -> f32 {
    if g.len() < 3 {
        return g[j];
    }
    let a = j.saturating_sub(1).min(g.len() - 3);
    let mut w: Vec<f32> = g[a..a + 3].to_vec();
    w.sort_by(|a, b| a.total_cmp(b));
    w[1]
}

fn smoothstep(a: f32, b: f32, x: f32) -> f32 {
    let t = ((x - a) / (b - a)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// the eyeball's outer radius (m) along `u` (unit, in the eyeball's rest frame) from a side's table, bilinear; the
/// GPU's chmSealR is this
pub fn seal_radius(table: &[f32], u: [f32; 3]) -> f32 {
    let th = u[2].clamp(-1.0, 1.0).acos().to_degrees() / SEAL_STEP_T;
    let mut ph = u[1].atan2(u[0]).to_degrees();
    if ph < 0.0 {
        ph += 360.0;
    }
    let ph = ph / SEAL_STEP_P;
    let r0 = (th.floor() as usize).min(SEAL_ROWS - 2);
    let fr = (th - r0 as f32).clamp(0.0, 1.0);
    let c0 = ph.floor();
    let fc = ph - c0;
    let c0 = (c0 as usize) % SEAL_COLS;
    let c1 = (c0 + 1) % SEAL_COLS;
    let a = table[r0 * SEAL_COLS + c0] * (1.0 - fc) + table[r0 * SEAL_COLS + c1] * fc;
    let b = table[(r0 + 1) * SEAL_COLS + c0] * (1.0 - fc) + table[(r0 + 1) * SEAL_COLS + c1] * fc;
    a * (1.0 - fr) + b * fr
}

/// the seal on one point `p`: put back at `g` from the eyeball's surface (`table`, turned by `m`, row-major) along the
/// ray from its centre `c`, by `k`; where the cornea is (within SEAL_DOME_IN of the gaze, fading out by
/// SEAL_DOME_OUT) never inside it (a lining's vertex that lies inside the white at rest, the eyeball turned under it,
/// would lie in the cornea; one inside the cornea's place at rest, as on a small child's lower lid, is mended)
pub fn seal_point(table: &[f32], c: [f32; 3], m: &[f32; 9], p: [f32; 3], k: f32, g: f32) -> [f32; 3] {
    let q = sub(p, c);
    let d = dot(q, q).sqrt();
    if d < 1e-9 {
        return p;
    }
    let u = [q[0] / d, q[1] / d, q[2] / d];
    // into the eyeball's rest frame: mᵀ u
    let ul = [m[0] * u[0] + m[3] * u[1] + m[6] * u[2], m[1] * u[0] + m[4] * u[1] + m[7] * u[2], m[2] * u[0] + m[5] * u[1] + m[8] * u[2]];
    let g = g - cornea(ul[2]) * g.min(0.0);
    let t = d + k * (seal_radius(table, ul) + g - d);
    [c[0] + u[0] * t, c[1] + u[1] * t, c[2] + u[2] * t]
}

/// `v` turned by the least turn that takes the unit `a` to the unit `b` (Rodrigues; `a` and `b` not opposite): a
/// held vertex's normal rolls with its direction from the eyeball's centre (the stage's chmRoll)
pub fn roll(a: [f32; 3], b: [f32; 3], v: [f32; 3]) -> [f32; 3] {
    let c = dot(a, b);
    if c <= -0.999 {
        return v;
    }
    let k = cross(a, b);
    let kv = cross(k, v);
    let f = dot(k, v) / (1.0 + c);
    [v[0] * c + kv[0] + k[0] * f, v[1] * c + kv[1] + k[1] * f, v[2] * c + kv[2] + k[2] * f]
}

/// an eyeball's turn (row-major 3 × 3): yaw (degrees) toward +x, then pitch (degrees) up; the gaze at rest is +z
pub fn eye_matrix(yaw: f32, pitch: f32) -> [f32; 9] {
    let (sy, cy) = yaw.to_radians().sin_cos();
    let (sp, cp) = pitch.to_radians().sin_cos();
    // Ry(yaw) · Rx(−pitch)
    [cy, -sy * sp, sy * cp, 0.0, cp, sp, -sy, -cy * sp, cy * cp]
}

/// the RMS distance of the vertices `vs` from their centre
fn spread(p: &[f32], vs: &[u32]) -> f32 {
    if vs.is_empty() {
        return 0.0;
    }
    let mut c = [0.0f64; 3];
    for &v in vs {
        for a in 0..3 {
            c[a] += p[3 * v as usize + a] as f64;
        }
    }
    let n = vs.len() as f64;
    let mut s = 0.0f64;
    for &v in vs {
        for a in 0..3 {
            let d = p[3 * v as usize + a] as f64 - c[a] / n;
            s += d * d;
        }
    }
    (s / n).sqrt() as f32
}

/// the least-squares sphere through points (algebraic fit, in f64): centre and radius
#[allow(clippy::needless_range_loop)]
fn sphere(p: &[f32], vs: &[usize]) -> ([f32; 3], f32) {
    if vs.len() < 4 {
        return ([0.0; 3], 0.0);
    }
    // centre the points first, for conditioning
    let mut mean = [0.0f64; 3];
    for &v in vs {
        for a in 0..3 {
            mean[a] += p[3 * v + a] as f64;
        }
    }
    for m in &mut mean {
        *m /= vs.len() as f64;
    }
    // |x|² = 2 c·x + k: normal equations over [2x, 2y, 2z, 1]
    let mut ata = [[0.0f64; 4]; 4];
    let mut atb = [0.0f64; 4];
    for &v in vs {
        let x = [p[3 * v] as f64 - mean[0], p[3 * v + 1] as f64 - mean[1], p[3 * v + 2] as f64 - mean[2]];
        let row = [2.0 * x[0], 2.0 * x[1], 2.0 * x[2], 1.0];
        let rhs = x[0] * x[0] + x[1] * x[1] + x[2] * x[2];
        for i in 0..4 {
            for j in 0..4 {
                ata[i][j] += row[i] * row[j];
            }
            atb[i] += row[i] * rhs;
        }
    }
    // Gaussian elimination with partial pivoting
    let mut m = ata;
    let mut b = atb;
    for col in 0..4 {
        let piv = (col..4).max_by(|&i, &j| m[i][col].abs().total_cmp(&m[j][col].abs())).unwrap_or(col);
        m.swap(col, piv);
        b.swap(col, piv);
        let d = m[col][col];
        if d.abs() < 1e-30 {
            return ([mean[0] as f32, mean[1] as f32, mean[2] as f32], 0.0);
        }
        for r in col + 1..4 {
            let f = m[r][col] / d;
            for c in col..4 {
                m[r][c] -= f * m[col][c];
            }
            b[r] -= f * b[col];
        }
    }
    let mut x = [0.0f64; 4];
    for r in (0..4).rev() {
        let mut s = b[r];
        for c in r + 1..4 {
            s -= m[r][c] * x[c];
        }
        x[r] = s / m[r][r];
    }
    let c = [x[0], x[1], x[2]];
    let r = (x[3] + c[0] * c[0] + c[1] * c[1] + c[2] * c[2]).max(0.0).sqrt();
    ([(c[0] + mean[0]) as f32, (c[1] + mean[1]) as f32, (c[2] + mean[2]) as f32], r as f32)
}

/// a look's turn for each eye from the shapes' weights: (yaw, pitch) in degrees, left then right
pub fn eye_turns(looks: &[Look], weights: &[f32]) -> [[f32; 2]; 2] {
    let mut out = [[0.0f32; 2]; 2];
    for l in looks {
        let w = weights.get(l.shape).copied().unwrap_or(0.0);
        out[l.eye as usize][0] += w * l.yaw;
        out[l.eye as usize][1] += w * l.pitch;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sphere_fits() {
        // points on a sphere of radius 0.012 about (0.03, 1.6, 0.08)
        let mut p = Vec::new();
        for i in 0..40 {
            let a = i as f32 * 0.61;
            let b = (i as f32 * 0.37).sin() * 1.2;
            p.extend_from_slice(&[0.03 + 0.012 * b.cos() * a.cos(), 1.6 + 0.012 * b.sin(), 0.08 + 0.012 * b.cos() * a.sin()]);
        }
        let vs: Vec<usize> = (0..40).collect();
        let (c, r) = sphere(&p, &vs);
        assert!((c[0] - 0.03).abs() < 1e-5 && (c[1] - 1.6).abs() < 1e-5 && (c[2] - 0.08).abs() < 1e-5, "{c:?}");
        assert!((r - 0.012).abs() < 1e-5, "{r}");
    }

    #[test]
    fn eye_matrix_turns_the_gaze() {
        let g = |m: [f32; 9]| [m[2], m[5], m[8]];
        let near = |a: [f32; 3], b: [f32; 3]| a.iter().zip(&b).all(|(x, y)| (x - y).abs() < 1e-6);
        let s = 30f32.to_radians().sin();
        let c = 30f32.to_radians().cos();
        assert!(near(g(eye_matrix(30.0, 0.0)), [s, 0.0, c]), "yaw toward +x");
        assert!(near(g(eye_matrix(0.0, 30.0)), [0.0, s, c]), "pitch up");
        // a turn: orthonormal
        let m = eye_matrix(20.0, -15.0);
        for i in 0..3 {
            for j in 0..3 {
                let d: f32 = (0..3).map(|k| m[3 * i + k] * m[3 * j + k]).sum();
                assert!((d - if i == j { 1.0 } else { 0.0 }).abs() < 1e-6);
            }
        }
    }

    #[test]
    fn csr_groups() {
        let (off, v) = csr(3, &[(2, 7), (0, 1), (2, 8), (0, 2)]);
        assert_eq!(off, vec![0, 2, 2, 4]);
        assert_eq!(v, vec![1, 2, 7, 8]);
    }
}
