//! The face's data (ADR-0009): the landmarks the head tools edit, the sculpt solve into the identity space, and the
//! face's parts (eyes, teeth, tongue, lashes) fitted to the body the way MakeHuman fits its proxies.
//!
//! Files (tools/human/face.py): `face.json` (landmarks, parts' metadata, the slots' base), `face-parts.bin` (HFPT v1:
//! a 16-byte header, then the parts' sections at the byte ranges face.json gives, after the header) and
//! `face-parts.htgt` (the helper slots' moves, one target per pack target, in the pack's order).
//!
//! **The fit.** A part vertex is Σ wᵢ·P[refᵢ] + offset ⊙ s, s per axis = |P[a] − P[b]| / den over three of the head's
//! spans, with P the body after the bake's floor and scale, and the slots (helper vertices the pack drops) moved by
//! the same weights, floor and scale.
//!
//! **The eyeballs' growth.** The fit sizes an eyeball by the head's spans, and MakeHuman's young heads have big eyes:
//! the fitted eyeball is larger than the adult's from 1 to 22 (1.15 to 1.2 times at 1 to 3) where a real one grows
//! from about 0.7 of the adult's at birth to 0.95 at 7 and all of it by 18 (axial length: 16.8 mm at birth, 21.4 at 2,
//! 22.6 at 7, 23.8 grown). `eye_growth` is the factor that takes the fit's size at an age (FIT_RATIO, measured off the
//! pack: tests/face.rs `eyeball_sizes_by_age`) to the real one; `grow_eyes` scales each eye's region about its
//! eyeball's centre by it: the eyeball, the lids and the lashes whole within 1.2 of its radius, easing out to nothing
//! at 2 (never past the middle between the eyes), so the lids stay on the eyeball (Kobina, 21 Nov 2026: "fix the
//! eyeball size so a 7 year old's is smaller").
//!
//! **The sculpt solve.** Landmarks are vertices and the identity controls are linear, so a landmark's move is J·c
//! exactly. The change of identity coefficients with the least whitened norm that moves the sculpted landmarks to
//! their offsets and holds the others: Δc = Jᵀ (J Jᵀ + Σ)⁻¹ d (Σ: SIGMA_SET² for a sculpted landmark, SIGMA_HELD² for
//! the rest; d: the offsets, 0 for the rest).

use crate::htgt::Store;
use crate::json::{self, Json};
use crate::pack::Pack;

pub const MAGIC: &[u8; 4] = b"HFPT";
/// a sculpted landmark's s.d. in the solve (m): reached closely when the space can
pub const SIGMA_SET: f64 = 0.0005;
/// every other landmark's (m): held, softly
pub const SIGMA_HELD: f64 = 0.002;
/// the anchors' (m): held firmly. The identity's components are the whole head's (GNM): each moves the ears up to
/// 6.7 mm a unit, the neck 9.1 and the shoulders and the chest's top 4.7, so a dot dragged on the face flared an ear
/// and moved the neck and the shoulders (Kobina, 24 Nov 2026: "when I move the forehead dots ... it affects the
/// outwardness of the upper part of the ear"; the eye's and the ear's rows "also affect the shoulder and neck"). The
/// anchors are points on the neck below the chin, the shoulders and the chest's top, held where they are: the forehead
/// raised 4 mm moved the neck 3.5 mm, now 0.24, and reaches its mark as closely (a miss of 0.83 mm against 0.77).
/// The ears are held by a mask instead (EAR_BAND): anchors on them held them only by the forehead falling short (8 a
/// side 1.5 mm with a miss of 2.2; 32, 0.2 mm with a miss of 3.8)
pub const SIGMA_ANCHOR: f64 = 0.0002;
/// anchors on the neck, the shoulders and the chest's top
pub const NECK_ANCHORS: usize = 20;
/// the neck's anchors: from this far below the chin's lowest point (menton) down to the last the identity moves (m)
pub const NECK_FROM: f32 = 0.045;
/// the sculpt leaves each ear where the rest of the face put it: its change is taken off the ear and faded out over
/// this much of the skin round it (m), all but the part solved from that ear's own landmarks (an ear's dot dragged
/// moves its ear; the forehead's dots, the eyes' or the jaw's do not, whatever the ears' own sculpt)
pub const EAR_BAND: f32 = 0.015;
/// the ears' index in FACE_REGIONS (the regions' map)
const FACE_REGION_EARS: u8 = 7;

pub struct Landmark {
    pub id: String,
    pub twin: Option<String>,
    pub vertex: u32,
}

pub struct Part {
    pub id: String,
    pub kind: String,
    /// vertices
    pub n: usize,
    /// three references a vertex: a body vertex, or n_body + a slot
    pub(crate) refs: Vec<u32>,
    pub(crate) w: Vec<f32>,
    off: Vec<f32>,
    spans: [(u32, u32, f32); 3],
    pub uv: Vec<f32>,
    /// three corners a triangle, each (vertex, uv)
    pub corners: Vec<[u32; 2]>,
    /// MakeHuman's skin for each vertex (HWGT's layout: CSR, u16 weights summing to 65535)
    pub skin_offsets: Vec<u32>,
    pub skin_bones: Vec<u8>,
    pub skin_w: Vec<u16>,
}

pub struct Face {
    pub landmarks: Vec<Landmark>,
    /// (landmark id, index), sorted by id
    by_id: Vec<(String, usize)>,
    pub parts: Vec<Part>,
    /// the parts' vertices, all together
    pub n_parts: usize,
    /// the slots: base positions (3 each) and their moves per pack target
    pub slots_base: Vec<f32>,
    slots: Store,
    /// per body vertex: its face region (FACE_REGIONS index), or 255
    pub region: Vec<u8>,
    /// the landmarks' moves per identity control, then the anchors': (3 × (landmarks + anchors)) rows × identity
    /// columns, row-major
    jac: Vec<f64>,
    /// the sculpt's anchors (SIGMA_ANCHOR): body vertices on the neck, the shoulders and the chest's top
    pub anchors: Vec<u32>,
    /// per body vertex: how much of the sculpt's change is taken off it for its ear (EAR_BAND): 1 on the ear, to 0 over
    /// the band round it; the side is the vertex's (x > 0 the left)
    pub ear_mask: Vec<f32>,
    /// the solve's last factors, by the landmarks set (a drag keeps it: only the offsets change, so a drag's bakes
    /// solve with it): the whole face's and each ear's own (solve_set)
    factor: std::sync::Mutex<Vec<(Vec<bool>, Vec<f64>)>>,
}

fn u32_at(b: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([b[at], b[at + 1], b[at + 2], b[at + 3]])
}

fn section<'a>(bin: &'a [u8], at: Option<&Json>, what: &str) -> Result<&'a [u8], String> {
    let a = at.and_then(Json::arr).ok_or_else(|| format!("face.json: no byte range for {what}"))?;
    let (o, n) = (a.first().and_then(Json::num).unwrap_or(-1.0), a.get(1).and_then(Json::num).unwrap_or(-1.0));
    if o < 0.0 || n < 0.0 || 16 + (o + n) as usize > bin.len() {
        return Err(format!("face-parts.bin: {what} out of range"));
    }
    Ok(&bin[16 + o as usize..16 + (o + n) as usize])
}

fn f32s(b: &[u8]) -> Vec<f32> {
    b.chunks_exact(4).map(|c| f32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

fn u32s(b: &[u8]) -> Vec<u32> {
    b.chunks_exact(4).map(|c| u32::from_le_bytes([c[0], c[1], c[2], c[3]])).collect()
}

impl Face {
    pub fn load(pack: &Pack, face_json: &str, bin: &[u8], slots_htgt: Vec<u8>) -> Result<Face, String> {
        let j = json::parse(face_json).map_err(|e| format!("face.json: {e:?}"))?;
        let n_body = pack.base.n;
        if bin.len() < 16 || &bin[0..4] != MAGIC || u16::from_le_bytes([bin[4], bin[5]]) != 1 {
            return Err("face-parts.bin: not HFPT v1".into());
        }
        if u32_at(bin, 8) as usize != n_body || u32_at(bin, 12) != pack.base.check {
            return Err("face-parts.bin: made for another base".into());
        }

        // ---- slots
        let sj = j.get("slots").ok_or("face.json: no slots")?;
        let slots_base: Vec<f32> = sj
            .get("base")
            .and_then(Json::arr)
            .ok_or("face.json: no slots' base")?
            .iter()
            .flat_map(|p| p.arr().unwrap_or(&[]).iter().map(|x| x.num().unwrap_or(f64::NAN) as f32).collect::<Vec<_>>())
            .collect();
        let n_slots = slots_base.len() / 3;
        if slots_base.len() != 3 * n_slots || slots_base.iter().any(|x| !x.is_finite()) {
            return Err("face.json: the slots' base is not 3 numbers each".into());
        }
        let slots = Store::new(slots_htgt).map_err(|e| format!("face-parts.htgt: {e:?}"))?;
        if slots.base_count as usize != n_slots || slots.base_check != pack.base.check {
            return Err("face-parts.htgt: made for other slots or another base".into());
        }
        if slots.len() != pack.targets.len() {
            return Err(format!("face-parts.htgt: {} targets, the pack has {}", slots.len(), pack.targets.len()));
        }

        // ---- landmarks
        let mut landmarks = Vec::new();
        for l in j.get("landmarks").and_then(Json::arr).ok_or("face.json: no landmarks")? {
            let id = l.get("id").and_then(Json::str).ok_or("face.json: a landmark's id")?.to_string();
            let vertex = l.get("vertex").and_then(Json::num).ok_or("face.json: a landmark's vertex")? as u32;
            if vertex as usize >= n_body {
                return Err(format!("face.json: landmark {id} is off the body"));
            }
            let twin = l.get("twin").and_then(Json::str).map(str::to_string);
            landmarks.push(Landmark { id, twin, vertex });
        }
        let mut by_id: Vec<(String, usize)> = landmarks.iter().enumerate().map(|(i, l)| (l.id.clone(), i)).collect();
        by_id.sort();
        if by_id.windows(2).any(|w| w[0].0 == w[1].0) {
            return Err("face.json: a landmark is listed twice".into());
        }

        // ---- parts
        let n_ext = (n_body + n_slots) as u32;
        let mut parts = Vec::new();
        for pj in j.get("parts").and_then(Json::arr).ok_or("face.json: no parts")? {
            let id = pj.get("id").and_then(Json::str).ok_or("face.json: a part's id")?.to_string();
            let kind = pj.get("kind").and_then(Json::str).unwrap_or("").to_string();
            let n = pj.get("vertices").and_then(Json::num).ok_or("face.json: a part's vertices")? as usize;
            let at = pj.get("at");
            let sec = |k: &str| section(bin, at.and_then(|a| a.get(k)), &format!("{id}'s {k}"));
            let refs = u32s(sec("refs")?);
            let w = f32s(sec("weights")?);
            let off = f32s(sec("offsets")?);
            let uv = f32s(sec("uv")?);
            let tri = u32s(sec("tris")?);
            let skin_offsets = u32s(sec("skinOffsets")?);
            let m = *skin_offsets.last().unwrap_or(&0) as usize;
            let skin_bones = sec("skinBones")?.get(..m).ok_or("face-parts.bin: short skin bones")?.to_vec();
            let wb = sec("skinWeights")?;
            let skin_w: Vec<u16> = wb.chunks_exact(2).take(m).map(|c| u16::from_le_bytes([c[0], c[1]])).collect();
            if refs.len() != 3 * n || w.len() != 3 * n || off.len() != 3 * n || skin_offsets.len() != n + 1 || skin_w.len() != m {
                return Err(format!("face-parts.bin: {id}'s sections disagree with its {n} vertices"));
            }
            if refs.iter().any(|&r| r >= n_ext) {
                return Err(format!("face-parts.bin: {id} hangs from a vertex past the slots"));
            }
            let n_uv = uv.len() / 2;
            if !tri.len().is_multiple_of(6) || tri.chunks_exact(2).any(|c| c[0] as usize >= n || c[1] as usize >= n_uv) {
                return Err(format!("face-parts.bin: {id}'s triangles reach past its vertices or UVs"));
            }
            let corners = tri.chunks_exact(2).map(|c| [c[0], c[1]]).collect();
            let sp = pj.get("spans").and_then(Json::arr).ok_or("face.json: a part's spans")?;
            let mut spans = [(0u32, 0u32, 1.0f32); 3];
            for (k, s) in sp.iter().take(3).enumerate() {
                let a = s.arr().ok_or("face.json: a span")?;
                let (x, y, den) = (a[0].num().unwrap_or(-1.0), a[1].num().unwrap_or(-1.0), a[2].num().unwrap_or(0.0));
                if x < 0.0 || y < 0.0 || x as u32 >= n_ext || y as u32 >= n_ext || den <= 0.0 {
                    return Err(format!("face.json: {id}'s span {k}"));
                }
                spans[k] = (x as u32, y as u32, den as f32);
            }
            parts.push(Part { id, kind, n, refs, w, off, spans, uv, corners, skin_offsets, skin_bones, skin_w });
        }
        let n_parts = parts.iter().map(|p| p.n).sum();

        // ---- regions
        let rj = j.get("regions");
        let region = match rj.and_then(|r| r.get("at")) {
            Some(at) => {
                let a = at.arr().ok_or("face.json: regions' range")?;
                let (o, n) = (a[0].num().unwrap_or(-1.0), a[1].num().unwrap_or(-1.0));
                if n as usize != n_body || o < 0.0 || 16 + o as usize + n_body > bin.len() {
                    return Err("face-parts.bin: the regions are not one a body vertex".into());
                }
                bin[16 + o as usize..16 + o as usize + n_body].to_vec()
            }
            None => vec![255; n_body],
        };

        // ---- the anchors: farthest points on the neck below the chin and what the identity moves under it (from the
        // lowest)
        let k = pack.identity.len();
        let pos = &pack.base.pos;
        let mut moved = vec![false; n_body];
        for &ci in &pack.identity {
            let tg = pack.target(pack.controls[ci as usize].pos[0] as usize);
            for r in 0..tg.count {
                let d = tg.delta(r);
                if d[0].abs() + d[1].abs() + d[2].abs() > 2e-4 {
                    moved[tg.index(r)] = true;
                }
            }
        }
        let farthest = |pool: &[usize], first: usize, n: usize| -> Vec<usize> {
            let mut out = Vec::new();
            if pool.is_empty() {
                return out;
            }
            let p = |v: usize| [pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]];
            let mut near = vec![f32::INFINITY; pool.len()];
            let mut next = pool.iter().position(|&v| v == first).unwrap_or(0);
            while out.len() < n.min(pool.len()) {
                let v = pool[next];
                out.push(v);
                let q = p(v);
                let mut best = (0usize, -1.0f32);
                for (i, &u) in pool.iter().enumerate() {
                    let r = p(u);
                    let d = (r[0] - q[0]).powi(2) + (r[1] - q[1]).powi(2) + (r[2] - q[2]).powi(2);
                    near[i] = near[i].min(d);
                    if near[i] > best.1 {
                        best = (i, near[i]);
                    }
                }
                next = best.0;
            }
            out
        };
        let lm_vertex = |id: &str| landmarks.iter().find(|l| l.id == id).map(|l| l.vertex as usize);
        let mut anchors: Vec<u32> = Vec::new();
        if let Some(chin) = lm_vertex("menton") {
            let below = pos[3 * chin + 1] - NECK_FROM;
            let pool: Vec<usize> = (0..n_body).filter(|&v| moved[v] && pos[3 * v + 1] < below && region[v] == 255).collect();
            let lowest = pool.iter().copied().min_by(|&a, &b| pos[3 * a + 1].total_cmp(&pos[3 * b + 1]).then(a.cmp(&b))).unwrap_or(0);
            anchors.extend(farthest(&pool, lowest, NECK_ANCHORS).into_iter().map(|v| v as u32));
        }

        // ---- the ears' mask: 1 on an ear, then smoothly to 0 over EAR_BAND of the skin round it (its own side's ear)
        let mut ear_mask = vec![0.0f32; n_body];
        for sign in [1.0f32, -1.0] {
            let ear: Vec<usize> = (0..n_body).filter(|&v| region[v] == FACE_REGION_EARS && pos[3 * v] * sign > 0.0).collect();
            if ear.is_empty() {
                continue;
            }
            let (mut lo, mut hi) = ([f32::INFINITY; 3], [f32::NEG_INFINITY; 3]);
            for &v in &ear {
                ear_mask[v] = 1.0;
                for a in 0..3 {
                    lo[a] = lo[a].min(pos[3 * v + a] - EAR_BAND);
                    hi[a] = hi[a].max(pos[3 * v + a] + EAR_BAND);
                }
            }
            for v in (0..n_body).filter(|&v| region[v] != FACE_REGION_EARS && pos[3 * v] * sign > 0.0) {
                let p = [pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]];
                if (0..3).any(|a| p[a] < lo[a] || p[a] > hi[a]) {
                    continue;
                }
                let near = ear.iter().map(|&u| (pos[3 * u] - p[0]).powi(2) + (pos[3 * u + 1] - p[1]).powi(2) + (pos[3 * u + 2] - p[2]).powi(2)).fold(f32::INFINITY, f32::min).sqrt();
                let t = (1.0 - near / EAR_BAND).clamp(0.0, 1.0);
                ear_mask[v] = t * t * (3.0 - 2.0 * t);
            }
        }

        // ---- the Jacobian: each landmark's and each anchor's move per unit of each identity control
        let points: Vec<usize> = landmarks.iter().map(|l| l.vertex as usize).chain(anchors.iter().map(|&a| a as usize)).collect();
        let mut jac = vec![0.0f64; 3 * points.len() * k];
        for (c, &ci) in pack.identity.iter().enumerate() {
            let tg = pack.target(pack.controls[ci as usize].pos[0] as usize);
            for (l, &v) in points.iter().enumerate() {
                if let Some(r) = tg.find(v) {
                    let d = tg.delta(r);
                    for a in 0..3 {
                        jac[(3 * l + a) * k + c] = d[a] as f64;
                    }
                }
            }
        }
        Ok(Face { landmarks, by_id, parts, n_parts, slots_base, slots, region, jac, anchors, ear_mask, factor: std::sync::Mutex::new(Vec::new()) })
    }

    pub fn landmark(&self, id: &str) -> Option<usize> {
        self.by_id.binary_search_by(|(n, _)| n.as_str().cmp(id)).ok().map(|k| self.by_id[k].1)
    }

    pub fn slot_count(&self) -> usize {
        self.slots_base.len() / 3
    }

    /// the slots for the weights, then the parts: `body` is the bake's (after the floor and scale), `slots` a buffer
    /// reused bake after bake, `out` 3 floats a part vertex, the parts in order
    pub fn fit(&self, weights: &[f32], floor: f32, scale: f32, body: &[f32], slots: &mut Vec<f32>, out: &mut [f32]) {
        slots.clear();
        slots.extend_from_slice(&self.slots_base);
        for (t, &wt) in weights.iter().enumerate() {
            if wt == 0.0 {
                continue;
            }
            let tg = self.slots.target(t);
            for k in 0..tg.count {
                let v = tg.index(k);
                let d = tg.delta(k);
                slots[3 * v] += wt * d[0];
                slots[3 * v + 1] += wt * d[1];
                slots[3 * v + 2] += wt * d[2];
            }
        }
        for p in slots.chunks_exact_mut(3) {
            p[0] *= scale;
            p[1] = (p[1] - floor) * scale;
            p[2] *= scale;
        }
        let n_body = body.len() / 3;
        let at = |e: u32| -> [f32; 3] {
            let e = e as usize;
            if e < n_body {
                [body[3 * e], body[3 * e + 1], body[3 * e + 2]]
            } else {
                let s = e - n_body;
                [slots[3 * s], slots[3 * s + 1], slots[3 * s + 2]]
            }
        };
        let mut o = 0;
        for p in &self.parts {
            let mut s = [0.0f32; 3];
            for (k, &(a, b, den)) in p.spans.iter().enumerate() {
                s[k] = (at(a)[k] - at(b)[k]).abs() / den;
            }
            for v in 0..p.n {
                let mut q = [0.0f32; 3];
                for i in 0..3 {
                    let w = p.w[3 * v + i];
                    if w != 0.0 {
                        let r = at(p.refs[3 * v + i]);
                        q = [q[0] + w * r[0], q[1] + w * r[1], q[2] + w * r[2]];
                    }
                }
                for k in 0..3 {
                    out[3 * (o + v) + k] = q[k] + p.off[3 * v + k] * s[k];
                }
            }
            o += p.n;
        }
    }

    /// the sculpt solve (ADR-0009): the identity coefficients' change for landmark offsets (id, m), the worst miss of
    /// a sculpted landmark (m), and for each ear (left, right) the part of the change solved from its own landmarks'
    /// offsets alone (EAR_BAND: what the ear keeps). Unknown ids are pushed to `unknown`
    pub fn solve_sculpt(&self, sculpt: &[(String, [f32; 3])], k: usize, unknown: &mut Vec<String>) -> (Vec<f32>, f32, [Vec<f32>; 2]) {
        let l = self.landmarks.len();
        let rows = 3 * l;
        let mut d = vec![0.0f64; rows];
        let mut set = vec![false; l];
        for (id, off) in sculpt {
            match self.landmark(id) {
                Some(i) => {
                    set[i] = true;
                    for a in 0..3 {
                        d[3 * i + a] = off[a] as f64;
                    }
                }
                None => unknown.push(format!("face.sculpt:{id}")),
            }
        }
        if k == 0 || !set.iter().any(|&x| x) {
            return (vec![0.0; k], 0.0, [vec![0.0; k], vec![0.0; k]]);
        }
        // (each ear's own landmarks, sculpted)
        let own = [0, 1].map(|s| {
            let side = if s == 0 { "-l" } else { "-r" };
            (0..l).filter(|&i| set[i] && self.landmarks[i].id.starts_with("ear-") && self.landmarks[i].id.ends_with(side)).collect::<Vec<_>>()
        });
        // the rows: every landmark's, then the anchors'
        let rows = 3 * (l + self.anchors.len());
        let mut d = d;
        d.resize(rows, 0.0);
        let dc = self.solve_set(&set, &d, k);
        // each ear's part: its own landmarks' offsets solved as if they were the only ones sculpted, so what the ear
        // keeps does not change with what else is (the forehead's dots raised over a sculpted ear leave it be)
        let ears = own.map(|ids| {
            if ids.is_empty() {
                return vec![0.0f32; k];
            }
            let mut se = vec![false; l];
            let mut de = vec![0.0f64; rows];
            for &i in &ids {
                se[i] = true;
                de[3 * i..3 * i + 3].copy_from_slice(&d[3 * i..3 * i + 3]);
            }
            self.solve_set(&se, &de, k)
        });
        let jac = &self.jac;
        let mut miss = 0.0f32;
        for i in (0..l).filter(|&i| set[i]) {
            let mut e2 = 0.0f64;
            for a in 0..3 {
                let r = 3 * i + a;
                let got: f64 = (0..k).map(|x| jac[r * k + x] * dc[x] as f64).sum();
                e2 += (got - d[r]).powi(2);
            }
            miss = miss.max(e2.sqrt() as f32);
        }
        (dc, miss, ears)
    }

    /// the identity coefficients' change for offsets `d` (3 a landmark, then 3 an anchor: 0) with the landmarks `set`
    /// sculpted: Δc = Jᵀ (J Jᵀ + Σ)⁻¹ d, M = J Jᵀ + Σ factored once for a set (a drag's bakes reuse it; the last
    /// three sets are kept: the whole face's and each ear's)
    fn solve_set(&self, set: &[bool], d: &[f64], k: usize) -> Vec<f32> {
        let l = self.landmarks.len();
        let rows = d.len();
        let jac = &self.jac;
        let mut cache = self.factor.lock().unwrap_or_else(|e| e.into_inner());
        let at = match cache.iter().position(|(s, _)| s == set) {
            Some(i) => i,
            None => {
                let mut m = vec![0.0f64; rows * rows];
                for r in 0..rows {
                    for c in r..rows {
                        let mut acc = 0.0;
                        for x in 0..k {
                            acc += jac[r * k + x] * jac[c * k + x];
                        }
                        m[r * rows + c] = acc;
                        m[c * rows + r] = acc;
                    }
                    let sd = if r >= 3 * l { SIGMA_ANCHOR } else if set[r / 3] { SIGMA_SET } else { SIGMA_HELD };
                    m[r * rows + r] += sd * sd;
                }
                cholesky_factor(&mut m, rows);
                if cache.len() >= 3 {
                    cache.remove(0);
                }
                cache.push((set.to_vec(), m));
                cache.len() - 1
            }
        };
        let y = cholesky_back(&cache[at].1, rows, d);
        (0..k).map(|x| (0..rows).map(|r| jac[r * k + x] * y[r]).sum::<f64>() as f32).collect()
    }

    /// a landmark's move for identity coefficients (m), for the tests and the editor's report
    pub fn landmark_move(&self, i: usize, c: &[f32]) -> [f32; 3] {
        let k = c.len();
        let mut out = [0.0f32; 3];
        for (a, o) in out.iter_mut().enumerate() {
            *o = (0..k).map(|x| self.jac[(3 * i + a) * k + x] * c[x] as f64).sum::<f64>() as f32;
        }
        out
    }
}

/// solve M y = b for a symmetric positive definite M (n × n, overwritten by its Cholesky factor)
#[cfg(test)]
fn cholesky_solve(m: &mut [f64], n: usize, b: &[f64]) -> Vec<f64> {
    cholesky_factor(m, n);
    cholesky_back(m, n, b)
}

/// M's Cholesky factor, in its lower triangle (M symmetric positive definite, n × n)
fn cholesky_factor(m: &mut [f64], n: usize) {
    for j in 0..n {
        let mut s = m[j * n + j];
        for k in 0..j {
            s -= m[j * n + k] * m[j * n + k];
        }
        let d = s.max(1e-30).sqrt();
        m[j * n + j] = d;
        for i in j + 1..n {
            let mut s = m[i * n + j];
            for k in 0..j {
                s -= m[i * n + k] * m[j * n + k];
            }
            m[i * n + j] = s / d;
        }
    }
}

/// solve L Lᵀ y = b for the factor `cholesky_factor` left in `m`
fn cholesky_back(m: &[f64], n: usize, b: &[f64]) -> Vec<f64> {
    let mut y = b.to_vec();
    for i in 0..n {
        let mut s = y[i];
        for k in 0..i {
            s -= m[i * n + k] * y[k];
        }
        y[i] = s / m[i * n + i];
    }
    for i in (0..n).rev() {
        let mut s = y[i];
        for k in i + 1..n {
            s -= m[k * n + i] * y[k];
        }
        y[i] = s / m[i * n + i];
    }
    y
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cholesky_solves() {
        // M = [[4, 2], [2, 3]], b = [2, 1] → y = [0.5, 0]
        let mut m = vec![4.0, 2.0, 2.0, 3.0];
        let y = cholesky_solve(&mut m, 2, &[2.0, 1.0]);
        assert!((y[0] - 0.5).abs() < 1e-12 && y[1].abs() < 1e-12, "{y:?}");
    }
}

/// the real eyeball's size against the grown one's by age (years; axial length, 23.8 mm grown)
const REAL_GROWTH: [(f32, f32); 12] = [
    (0.0, 0.706), (0.5, 0.80), (1.0, 0.85), (2.0, 0.90), (3.0, 0.915), (4.0, 0.925), (5.0, 0.935), (7.0, 0.95),
    (10.0, 0.965), (12.0, 0.975), (14.0, 0.983), (18.0, 1.0),
];
/// the fitted eyeball's size against its size at 25, by age, women then men (tests/face.rs eyeball_sizes_by_age, this
/// pack; 1 from 25)
const FIT_RATIO: [(f32, f32, f32); 17] = [
    (0.0, 0.835, 0.878), (0.5, 0.992, 1.045), (1.0, 1.134, 1.195), (2.0, 1.149, 1.181), (3.0, 1.149, 1.161),
    (4.0, 1.139, 1.137), (5.0, 1.132, 1.119), (7.0, 1.121, 1.084), (10.0, 1.114, 1.041), (12.0, 1.096, 1.024),
    (14.0, 1.098, 1.054), (16.0, 1.088, 1.060), (18.0, 1.066, 1.045), (20.0, 1.046, 1.031), (22.0, 1.027, 1.019),
    (25.0, 1.0, 1.0), (200.0, 1.0, 1.0),
];

fn lerp_table<const N: usize>(t: &[(f32, f32); N], x: f32) -> f32 {
    if x <= t[0].0 {
        return t[0].1;
    }
    for i in 1..N {
        if x <= t[i].0 {
            let (a, b) = (t[i - 1], t[i]);
            return a.1 + (b.1 - a.1) * (x - a.0) / (b.0 - a.0);
        }
    }
    t[N - 1].1
}

/// the factor `grow_eyes` scales the fitted eyeballs by at `age` (years) and `sex` (0..1): 1 from 25
pub fn eye_growth(age: f32, sex: f32) -> f32 {
    if !(age < 25.0) {
        return 1.0;
    }
    let real = lerp_table(&REAL_GROWTH, age);
    let i = FIT_RATIO.iter().position(|r| age <= r.0).unwrap_or(FIT_RATIO.len() - 1).max(1);
    let (a, b) = (FIT_RATIO[i - 1], FIT_RATIO[i]);
    let f = ((age - a.0) / (b.0 - a.0)).clamp(0.0, 1.0);
    let (w, m) = (a.1 + (b.1 - a.1) * f, a.2 + (b.2 - a.2) * f);
    let s = sex.clamp(0.0, 1.0);
    real / (w + (m - w) * s)
}

impl Face {
    /// each eye's own shape (DNA face.eyeShape, morph.rs `eye_warp`: height, width, tilt, depth), after the fit and the
    /// growth: a warp about the eye's eyeball that moves nothing past the eye's own region (Kobina, 24 Nov 2026: "Eye
    /// Open, now strictly to change only eyes, nothing else"; "an angle setting to control eye tilt between -105° and
    /// 105° CW from north").
    /// - The eye's frame: its eyeball's centre (the fitted sphere's, as `grow_eyes`), forward toward its four
    ///   landmarks' middle, up the head's up made square to it, right as the face is looked at (the face's left).
    /// - A point's place across the eye (right, up) is scaled by the width and the height, then turned clockwise as
    ///   seen by the tilt, about the forward axis; a point in front of the eyeball keeps its height over the eyeball's
    ///   surface along that axis, so the lids stay on it however the eye is shaped (and the eye's corners, moved in
    ///   over it, come out onto it). The depth moves it forward.
    /// - Each point takes its share: all of it within 1.45 eyeball radii of the axis (the opening and its corners),
    ///   none past 2.4 (never past 0.85 of the way to the middle between the eyes), smoothly between; a point well
    ///   behind the eyeball takes none. The scale and the turn are taken as that share of themselves (a turn by a
    ///   share of the angle), not as a share of the move, so a large tilt turns the skin round the eye, not across it.
    /// - The lashes take the warp as the lids do; the eyeball takes the depth alone (a sphere scaled or turned about its
    ///   own axis would look the same, and the looks turn it about its centre: expr.rs).
    pub fn shape_eyes(&self, warp: &[[f32; 4]; 2], body: &mut [f32], parts: &mut [f32]) {
        let idle = |w: &[f32; 4]| (w[0] == 1.0 && w[1] == 1.0 && w[2] == 0.0 && w[3] == 0.0) || !(w[0] > 0.0 && w[1] > 0.0);
        if idle(&warp[0]) && idle(&warp[1]) {
            return;
        }
        // the parts' spans: the eyeballs (depth alone) and the lashes (all of it)
        let mut at = 0usize;
        let mut eyes = None;
        let mut lashes: Vec<(usize, usize)> = Vec::new();
        for p in &self.parts {
            if p.kind == "eyes" {
                eyes = Some((at, p.n));
            } else if p.kind == "lashes" {
                lashes.push((at, p.n));
            }
            at += p.n;
        }
        let Some((o, n)) = eyes else { return };
        let side_of = |x: f32| if x > 0.0 { 0 } else { 1 };
        let mut c = [[0.0f64; 3]; 2];
        let mut cnt = [0usize; 2];
        for v in o..o + n {
            let s = side_of(parts[3 * v]);
            for a in 0..3 {
                c[s][a] += parts[3 * v + a] as f64;
            }
            cnt[s] += 1;
        }
        if cnt[0] == 0 || cnt[1] == 0 {
            return;
        }
        let c: [[f32; 3]; 2] = [0, 1].map(|s| c[s].map(|x| (x / cnt[s] as f64) as f32));
        let mut r = [0.0f64; 2];
        for v in o..o + n {
            let s = side_of(parts[3 * v]);
            let d = [parts[3 * v] - c[s][0], parts[3 * v + 1] - c[s][1], parts[3 * v + 2] - c[s][2]];
            r[s] += (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt() as f64;
        }
        let rad: [f32; 2] = [0, 1].map(|s| (r[s] / cnt[s] as f64) as f32);
        let half = 0.5 * ((c[0][0] - c[1][0]).powi(2) + (c[0][1] - c[1][1]).powi(2) + (c[0][2] - c[1][2]).powi(2)).sqrt();
        let unit = |v: [f32; 3]| { let l = (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt(); if l > 1e-9 { [v[0] / l, v[1] / l, v[2] / l] } else { [0.0, 0.0, 1.0] } };
        let dot = |a: [f32; 3], b: [f32; 3]| a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
        // each side's frame (forward, up, right) and its reach
        struct Eye { on: bool, c: [f32; 3], f: [f32; 3], u: [f32; 3], x: [f32; 3], rad: f32, r1: f32, r2: f32, w: [f32; 4] }
        let eye: [Eye; 2] = [0, 1].map(|s| {
            let mut mid = [0.0f32; 3];
            let mut k = 0;
            for l in crate::morph::EYE_LANDMARKS {
                if let Some(i) = self.landmark(&format!("{l}{}", crate::dna::SIDES[s])) {
                    let v = self.landmarks[i].vertex as usize;
                    for a in 0..3 {
                        mid[a] += body[3 * v + a];
                    }
                    k += 1;
                }
            }
            let f = if k > 0 { unit([mid[0] / k as f32 - c[s][0], mid[1] / k as f32 - c[s][1], mid[2] / k as f32 - c[s][2]]) } else { [0.0, 0.0, 1.0] };
            let up = [0.0f32, 1.0, 0.0];
            let u = unit([up[0] - dot(up, f) * f[0], up[1] - dot(up, f) * f[1], up[2] - dot(up, f) * f[2]]);
            // right as the face is looked at: up × forward (the face's left, +x on the base)
            let x = [u[1] * f[2] - u[2] * f[1], u[2] * f[0] - u[0] * f[2], u[0] * f[1] - u[1] * f[0]];
            let r2 = (2.4 * rad[s]).min(0.85 * half);
            let r1 = (1.45 * rad[s]).min(0.8 * r2);
            Eye { on: !idle(&warp[s]), c: c[s], f, u, x, rad: rad[s], r1, r2, w: warp[s] }
        });
        // a point moved by the eye whose region it is in (a point is in one eye's at most: r2 < half)
        let moved = |p: &mut [f32], depth_only: bool| {
            for e in eye.iter().filter(|e| e.on) {
                let q = [p[0] - e.c[0], p[1] - e.c[1], p[2] - e.c[2]];
                let (a, b, h) = (dot(q, e.x), dot(q, e.u), dot(q, e.f));
                let s0 = (a * a + b * b).sqrt();
                if s0 >= e.r2 || h < -1.2 * e.rad {
                    continue;
                }
                let across = if s0 <= e.r1 { 1.0 } else { let t = (s0 - e.r1) / (e.r2 - e.r1); 1.0 - t * t * (3.0 - 2.0 * t) };
                let behind = if h >= -0.4 * e.rad { 1.0 } else { let t = (-0.4 * e.rad - h) / (0.8 * e.rad); 1.0 - t * t * (3.0 - 2.0 * t) };
                let w = if depth_only { 1.0 } else { across * behind };
                if w <= 0.0 {
                    continue;
                }
                let (mut a1, mut b1, mut h1) = (a, b, h);
                if !depth_only {
                    let (ws, hs, th) = (1.0 + (e.w[1] - 1.0) * w, 1.0 + (e.w[0] - 1.0) * w, e.w[2] * w);
                    let (sa, sb) = (a * ws, b * hs);
                    let (sn, cs) = th.sin_cos();
                    a1 = sa * cs + sb * sn;
                    b1 = -sa * sn + sb * cs;
                    // in front of the eyeball: the same height over its surface, along the forward axis
                    if h > -0.2 * e.rad {
                        let cap = |s: f32| (e.rad * e.rad - s * s).max(0.0).sqrt();
                        h1 = h + cap((a1 * a1 + b1 * b1).sqrt()) - cap(s0);
                    }
                }
                h1 += e.w[3] * w;
                let d = [(a1 - a) * e.x[0] + (b1 - b) * e.u[0] + (h1 - h) * e.f[0], (a1 - a) * e.x[1] + (b1 - b) * e.u[1] + (h1 - h) * e.f[1], (a1 - a) * e.x[2] + (b1 - b) * e.u[2] + (h1 - h) * e.f[2]];
                p[0] += d[0];
                p[1] += d[1];
                p[2] += d[2];
                return;
            }
        };
        for p in body.chunks_exact_mut(3) {
            moved(p, false);
        }
        for &(lo, k) in &lashes {
            for v in lo..lo + k {
                moved(&mut parts[3 * v..3 * v + 3], false);
            }
        }
        for v in o..o + n {
            let s = side_of(parts[3 * v]);
            if eye[s].on && eye[s].w[3] != 0.0 {
                let e = &eye[s];
                for a in 0..3 {
                    parts[3 * v + a] += e.w[3] * e.f[a];
                }
            }
        }
    }

    /// each eye's region scaled by `k` about its eyeball's centre (the eyes part: the left eye at x > 0): whole within
    /// 1.2 of the eyeball's mean radius (and past its farthest vertex), easing out (smoothstep) to nothing at 2 of it
    /// (1.3 of the farthest), but never past 0.95 of the half distance between the eyes. `body` the bake's body, `parts` the parts after it (both moved). The map
    /// is r → r (1 - (1 - k) f(r)), increasing in r for any falloff that falls, so nothing folds
    pub fn grow_eyes(&self, k: f32, body: &mut [f32], parts: &mut [f32]) {
        if !(k < 0.9999) || !(k > 0.0) {
            return;
        }
        let Some((o, n)) = self.parts.iter().scan(0usize, |at, p| { let o = *at; *at += p.n; Some((o, p)) })
            .find(|(_, p)| p.kind == "eyes").map(|(o, p)| (o, p.n)) else { return };
        // each side's centroid and mean radius
        let mut c = [[0.0f64; 3]; 2];
        let mut cnt = [0usize; 2];
        for v in o..o + n {
            let s = if parts[3 * v] > 0.0 { 0 } else { 1 };
            for a in 0..3 {
                c[s][a] += parts[3 * v + a] as f64;
            }
            cnt[s] += 1;
        }
        if cnt[0] == 0 || cnt[1] == 0 {
            return;
        }
        let c: [[f32; 3]; 2] = [0, 1].map(|s| c[s].map(|x| (x / cnt[s] as f64) as f32));
        let (mut r, mut far) = ([0.0f64; 2], [0.0f32; 2]);
        for v in o..o + n {
            let s = if parts[3 * v] > 0.0 { 0 } else { 1 };
            let d = [parts[3 * v] - c[s][0], parts[3 * v + 1] - c[s][1], parts[3 * v + 2] - c[s][2]];
            let l = (d[0] * d[0] + d[1] * d[1] + d[2] * d[2]).sqrt();
            r[s] += l as f64;
            far[s] = far[s].max(l);
        }
        let half = 0.5 * ((c[0][0] - c[1][0]).powi(2) + (c[0][1] - c[1][1]).powi(2) + (c[0][2] - c[1][2]).powi(2)).sqrt();
        let zone: [(f32, f32); 2] = [0, 1].map(|s| {
            let rad = (r[s] / cnt[s] as f64) as f32;
            let out = (2.0 * rad).max(1.3 * far[s]).min(0.95 * half);
            ((1.2 * rad).max(1.02 * far[s]).min(0.85 * out), out)
        });
        let a = 1.0 - k;
        let warp = |p: &mut [f32]| {
            let (mut dx, mut dy, mut dz) = (0.0f32, 0.0f32, 0.0f32);
            for s in 0..2 {
                let (r1, r2) = zone[s];
                let q = [c[s][0] - p[0], c[s][1] - p[1], c[s][2] - p[2]];
                let d2 = q[0] * q[0] + q[1] * q[1] + q[2] * q[2];
                if d2 >= r2 * r2 {
                    continue;
                }
                let d = d2.sqrt();
                let f = if d <= r1 { 1.0 } else { let t = (d - r1) / (r2 - r1); 1.0 - t * t * (3.0 - 2.0 * t) };
                dx += a * f * q[0];
                dy += a * f * q[1];
                dz += a * f * q[2];
            }
            p[0] += dx;
            p[1] += dy;
            p[2] += dz;
        };
        for p in body.chunks_exact_mut(3) {
            warp(p);
        }
        for p in parts.chunks_exact_mut(3) {
            warp(p);
        }
    }
}
