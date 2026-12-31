// The city as collision, a chunk at a time (built in the generation workers: src/gen/collide.ts): the terrain as
// heightfield tiles, buildings and kerbed sidewalks and bridge decks as triangle meshes, walls and street furniture as
// boxes and capsules. Every collider of a chunk sits at the chunk's centre with its shape in metres from it, so a
// chunk's data is built once and placed wherever the origin is. A handful of chunks are held at once (the game worker
// keeps those within reach of the player), so a linear search over them is the right container.
use crate::world::{groups, Phys, G_ALL, G_BUILDING, G_GROUND, G_PROP};
use rapier3d::parry::utils::Array2;
use rapier3d::prelude::*;

struct Chunk {
    key: u32,
    /// its centre (east, north)
    cx: f64,
    cy: f64,
    cols: Vec<ColliderHandle>,
    /// a walls mesh's material per triangle (src/gen/walls.ts WALL_MAT; 255 a gate or what is not a wall), by its collider
    mats: Vec<(ColliderHandle, Vec<u8>)>,
    /// its carriageways' centre lines (records of ROAD_REC), where spawns are put
    roads: Vec<f32>,
    /// the ground part's heightfield (one tile a chunk)
    hf: Option<ColliderHandle>,
    /// the street detail part's cut: the ground part's heightfield triangles taken out over open drains (records of
    /// cut(), applied while both parts are held)
    cut: Vec<u32>,
}

/// a chunk part's key is the chunk's (i 4096 + j) and the part's number times PART: 0 the ground, 2 the street detail
/// (src/workers/game.worker.ts)
const PART: u32 = 1 << 24;
const PART_DETAIL: u32 = 2;

/// the nearest point of a carriageway's centre line: east, north, the line's way (unit, east and north), half the
/// road's width (m), its lanes and whether it is one-way (its traffic goes the line's way)
pub struct RoadAt {
    pub east: f64,
    pub north: f64,
    pub dir: (f32, f32),
    pub half: f32,
    pub lanes: u32,
    pub one_way: bool,
}

pub struct Statics {
    chunks: Vec<Chunk>,
    /// ground triangles turned to face up since the start (orient_up): a mesh wound inwards
    pub turned: u32,
    /// where furniture was knocked loose (east, north)
    pub broken: Vec<(f64, f64)>,
    /// utility poles leant over by a blow (lib.rs pole_hit): they stand leant when their chunk comes back
    pub leans: Vec<Lean>,
    /// the chunk being built
    cur: Option<Chunk>,
}

/// what a triangle mesh is: ground (wheels and feet stand on it), a building, or a prop (walls)
pub const MESH_GROUND: u32 = 0;
pub const MESH_BUILDING: u32 = 1;
pub const MESH_PROP: u32 = 2;

/// a primitive record: kind, centre east, north, height (m from the chunk centre; height absolute), three sizes, its
/// turn about up, then the street furniture's type (src/render/props.ts PROP), variant and heading (clockwise from
/// north, as drawn): a hard enough hit knocks it loose (lib.rs), and those numbers say what it was; then, for a tree
/// (src/gen/collide.ts TREE), two more bytes of its look, its scale and its whole height, to draw it falling
pub const PRIM_REC: usize = 14;

/// a breakable collider's tag (Collider::user_data): this bit, then the type (bits 0 .. 7), variant (8 .. 15) and heading
/// in 65536ths of a turn (16 .. 31); a tree's two bytes more (32 .. 47), its scale (48 .. 79) and height (80 .. 111) as
/// f32 bits
pub const TAG: u128 = 1 << 127;
/// a compound walls mesh's colliders (src/gen/collide.ts part 0, kind 2): a blow into one cracks, holes or breaks through
/// the wall where it struck (lib.rs wall_hit), by the wall's material (`mats`)
pub const WALLS_TAG: u128 = 1 << 126;
pub fn tag(ty: u32, variant: u32, heading: f32, more: u32, scale: f32, tall: f32) -> u128 {
    let h = ((heading.rem_euclid(std::f32::consts::TAU) / std::f32::consts::TAU) * 65536.0) as u128 & 0xffff;
    TAG | (ty as u128 & 0xff) | ((variant as u128 & 0xff) << 8) | (h << 16) | ((more as u128 & 0xffff) << 32)
        | ((scale.to_bits() as u128) << 48) | ((tall.to_bits() as u128) << 80)
}
/// a tree's two bytes of look, scale and height from its tag
pub fn tag_tree(t: u128) -> (u32, f32, f32) {
    (((t >> 32) & 0xffff) as u32, f32::from_bits(((t >> 48) & 0xffff_ffff) as u32), f32::from_bits(((t >> 80) & 0xffff_ffff) as u32))
}
pub fn untag(t: u128) -> Option<(u32, u32, f32)> {
    if t & TAG == 0 {
        return None;
    }
    Some(((t & 0xff) as u32, ((t >> 8) & 0xff) as u32, ((t >> 16) & 0xffff) as f32 / 65536.0 * std::f32::consts::TAU))
}
/// a carriageway segment: east and north at each end (m from the chunk centre), half the width (m), lanes | one-way
/// << 4 (src/gen/roads.ts carriageways)
pub const ROAD_REC: usize = 6;

/// a utility pole leant over (lib.rs pole_hit): where its foot is (east, north), and its lean: the way its top went (x, z,
/// the physics' axes) times the angle (radians)
#[derive(Clone, Copy)]
pub struct Lean {
    pub east: f64,
    pub north: f64,
    pub x: f32,
    pub z: f32,
}

/// a standing collider centred `half` m over its foot (`centre` as it stands upright, turned `rot`), leant over about
/// its foot by the lean (x, z: the way its top goes times the angle)
pub fn leant(centre: Vector, half: f32, rot: Rotation, lx: f32, lz: f32) -> Pose {
    let a = (lx * lx + lz * lz).sqrt();
    if a < 1e-4 {
        return Pose::from_parts(centre, rot);
    }
    let q = Rotation::from_axis_angle(Vector::Y.cross(Vector::new(lx / a, 0.0, lz / a)), a);
    let foot = centre - Vector::Y * half;
    Pose::from_parts(foot + q * (Vector::Y * half), q * rot)
}

pub const PRIM_BOX: u32 = 0; // half extents along its heading, across, up
pub const PRIM_CAPSULE: u32 = 1; // radius, half height of the straight part
pub const PRIM_CYLINDER: u32 = 2; // radius, half height
pub const PRIM_SHELTER: u32 = 3; // a bus shelter (props.rs shelter), turned by the furniture's heading
pub const PRIM_BILLBOARD: u32 = 4; // a medium billboard (props.rs billboard), turned so
pub const PRIM_BOARD: u32 = 5; // a direction board on two posts (props.rs board): half its width, the plate's foot, its height; turned so
/// a median barrier's precast unit (src/gen/collide.ts barrierPrims): its height the ground under its foot, then half its
/// length, its top and its mesh's top (0 none); turned by its yaw as a box is; its New Jersey section swept along it
pub const PRIM_JERSEY: u32 = 6;
/// a guard rail's span post to post (src/gen/collide.ts barrierPrims): a capsule lying along it at its beams' height (its
/// height the capsule's middle), half its length post to post and its radius (half the rail's depth); its round ends lie in
/// the spans beside it, so a car sliding along a bent rail goes over the joints (a box's corner stood out at each one:
/// lib.rs rail_hit; until 27 Dec 2026 the round ends met at the post, and a bumper's corner caught in the notch there)
pub const PRIM_RAIL: u32 = 7;

/// half the length of a rail span's or a box's shape along its x, post to post (lib.rs rail_hit)
pub fn half_along(s: &dyn Shape) -> f32 {
    if let Some(c) = s.as_capsule() {
        return c.half_height();
    }
    s.as_cuboid().map(|c| c.half_extents.x).unwrap_or(1.0)
}

/// a median barrier unit's corners, half its length `half` and its top `top` (a tapered end's lower), its foot at 0: the
/// section of src/gen/walls.ts medianLine (across in z, up in y) at both ends
pub fn jersey_points(half: f32, top: f32) -> Vec<Vector> {
    let top = top.max(0.34);
    let xt = 0.125 - 0.05 * ((top - 0.33) / (0.81 - 0.33)).clamp(0.0, 1.0);
    let sec = [(-0.3, 0.0), (-0.3, 0.075), (-0.125, 0.33), (-xt, top), (xt, top), (0.125, 0.33), (0.3, 0.075), (0.3, 0.0)];
    let mut v = Vec::with_capacity(16);
    for x in [-half, half] {
        for (o, h) in sec {
            v.push(Vector::new(x, h, o));
        }
    }
    v
}

impl Statics {
    pub fn new() -> Self {
        Statics { chunks: Vec::with_capacity(32), turned: 0, broken: Vec::with_capacity(64), leans: Vec::new(), cur: None }
    }

    pub fn len(&self) -> usize {
        self.chunks.len()
    }

    pub fn has(&self, key: u32) -> bool {
        self.chunks.iter().any(|c| c.key == key)
    }

    /// Starts adding to a chunk part: `fresh` drops what it had first (a part built again); otherwise this adds a
    /// piece to what it has (a part arrives in pieces, a few a step).
    pub fn begin(&mut self, ph: &mut Phys, key: u32, cx: f64, cy: f64, fresh: bool) {
        if fresh {
            self.remove(ph, key);
        }
        self.cur = Some(match self.chunks.iter().position(|c| c.key == key) {
            Some(i) => self.chunks.swap_remove(i),
            None => Chunk { key, cx, cy, cols: Vec::with_capacity(64), mats: Vec::new(), roads: Vec::new(), hf: None, cut: Vec::new() },
        });
    }

    /// The street detail part's open drains (src/gen/collide.ts cutGround): its ground part's heightfield triangles
    /// over them taken out, ((row << 8 | column) << 2 | 1 left, 2 right). They come after the part's meshes, which put
    /// the ground round the openings back; a ground part that comes later is cut as it comes (end).
    pub fn cut(&mut self, ph: &mut Phys, cells: &[u32]) {
        let Some(cur) = self.cur.as_mut() else { return };
        cur.cut.extend_from_slice(cells);
        let ground = cur.key % PART;
        if let Some(hf) = self.chunks.iter().find(|c| c.key == ground).and_then(|c| c.hf) {
            set_cut(ph, hf, cells, true);
        }
    }

    fn place(&self, ph: &Phys) -> Option<Vector> {
        self.cur.as_ref().map(|c| ph.to_phys(c.cx, c.cy, 0.0))
    }

    fn insert(&mut self, ph: &mut Phys, c: Collider) {
        if let Some(cur) = self.cur.as_mut() {
            cur.cols.push(ph.w.colliders.insert(c));
        }
    }

    /// carriageway segments (records of ROAD_REC)
    pub fn roads(&mut self, r: &[f32]) {
        if let Some(cur) = self.cur.as_mut() {
            cur.roads.extend_from_slice(&r[..r.len() / ROAD_REC * ROAD_REC]);
        }
    }

    /// The nearest point of a carriageway held to (east, north), within `reach` metres. (A spawn's question, not a
    /// step's: it looks at every segment of the chunks held, some thousands.)
    pub fn road_near(&self, east: f64, north: f64, reach: f64) -> Option<RoadAt> {
        let mut best = reach * reach;
        let mut out = None;
        for c in &self.chunks {
            let (px, py) = ((east - c.cx) as f32, (north - c.cy) as f32);
            for r in c.roads.chunks_exact(ROAD_REC) {
                let (dx, dy) = (r[2] - r[0], r[3] - r[1]);
                let l2 = dx * dx + dy * dy;
                if l2 < 1e-6 {
                    continue;
                }
                let u = (((px - r[0]) * dx + (py - r[1]) * dy) / l2).clamp(0.0, 1.0);
                let (qx, qy) = (r[0] + dx * u, r[1] + dy * u);
                let d2 = ((px - qx) * (px - qx) + (py - qy) * (py - qy)) as f64;
                if d2 < best {
                    best = d2;
                    let l = l2.sqrt();
                    let f = r[5] as u32;
                    out = Some(RoadAt { east: c.cx + qx as f64, north: c.cy + qy as f64, dir: (dx / l, dy / l), half: r[4], lanes: f & 15, one_way: f & 16 != 0 });
                }
            }
        }
        out
    }

    /// A heightfield tile: `nx` columns east, `nz` rows south from its north-west corner (e0, n0) in metres from the
    /// chunk centre, `cell` metres apart; `h` north-first rows of heights (m above sea level).
    pub fn heightfield(&mut self, ph: &mut Phys, nx: usize, nz: usize, cell: f32, e0: f32, n0: f32, h: &[f32]) {
        let Some(at) = self.place(ph) else { return };
        if nx < 2 || nz < 2 || h.len() < nx * nz {
            return;
        }
        // Rapier's heightfield: rows advance along z (south here), columns along x (east), stored column by column
        let mut data = vec![0.0f32; nx * nz];
        for i in 0..nz {
            let row = &h[i * nx..(i + 1) * nx];
            for (j, v) in row.iter().enumerate() {
                data[i + j * nz] = *v;
            }
        }
        let w = (nx - 1) as f32 * cell;
        let d = (nz - 1) as f32 * cell;
        let centre = at + Vector::new(e0 + w * 0.5, 0.0, -(n0 - d * 0.5));
        // (its inner edges fixed, as a ground mesh's are: without, something lying across them was nudged on by them for
        // ever, a fallen pole rolling on the flat a few centimetres a second and never coming to rest)
        let c = ColliderBuilder::heightfield_with_flags(Array2::new(nz, nx, data), Vector::new(w, 1.0, d), HeightFieldFlags::FIX_INTERNAL_EDGES)
            .translation(centre)
            .friction(1.0)
            .collision_groups(groups(G_GROUND, G_ALL))
            .build();
        self.insert(ph, c);
        if let Some(cur) = self.cur.as_mut() {
            cur.hf = cur.cols.last().copied();
        }
    }

    /// A triangle mesh: vertices east, north (m from the chunk centre), height (absolute), then triangles.
    pub fn mesh(&mut self, ph: &mut Phys, kind: u32, v: &[f32], idx: &[u32], mats: Option<&[u8]>) {
        let Some(at) = self.place(ph) else { return };
        let nv = v.len() / 3;
        let nt = idx.len() / 3;
        if nv < 3 || nt < 1 {
            return;
        }
        let mut verts = Vec::with_capacity(nv);
        for p in v.chunks_exact(3) {
            verts.push(Vector::new(p[0], p[2], -p[1]));
        }
        let mut tris = Vec::with_capacity(nt);
        let mut m = Vec::new();
        for (k, t) in idx.chunks_exact(3).enumerate() {
            if (t[0] as usize) < nv && (t[1] as usize) < nv && (t[2] as usize) < nv {
                tris.push([t[0], t[1], t[2]]);
                if let Some(ms) = mats {
                    m.push(ms.get(k).copied().unwrap_or(255));
                }
            }
        }
        // ground meshes are driven over: their inner edges are fixed so a wheel crossing from one triangle to the next
        // is not knocked by the edge between them. That takes the faces' winding as their outside: one wound inwards
        // (the playground's kerbs were) gave contacts on its top pointing down, and someone walking up onto it never
        // stood on it (the falling clip, at a crawl: examples/kerbmesh.rs). Each piece is turned to face up first.
        if kind == MESH_GROUND {
            self.turned += orient_up(&verts, &mut tris);
        }
        let flags = if kind == MESH_GROUND { TriMeshFlags::FIX_INTERNAL_EDGES } else { TriMeshFlags::empty() };
        let member = match kind {
            MESH_GROUND => G_GROUND,
            MESH_BUILDING => G_BUILDING,
            _ => G_PROP,
        };
        let Ok(b) = ColliderBuilder::trimesh_with_flags(verts, tris, flags) else { return };
        let walls = kind == MESH_PROP && mats.is_some();
        let c = b.translation(at).friction(if kind == MESH_GROUND { 1.0 } else { 0.6 }).collision_groups(groups(member, G_ALL))
            .user_data(if walls { WALLS_TAG } else { 0 }).build();
        self.insert(ph, c);
        if walls {
            if let Some(cur) = self.cur.as_mut() {
                let h = *cur.cols.last().unwrap();
                cur.mats.push((h, m));
            }
        }
    }

    /// Boxes, capsules and cylinders standing upright (records of PRIM_REC).
    pub fn prims(&mut self, ph: &mut Phys, r: &[f32]) {
        let Some(at) = self.place(ph) else { return };
        let (cx, cy) = self.cur.as_ref().map(|c| (c.cx, c.cy)).unwrap_or((0.0, 0.0));
        for p in r.chunks_exact(PRIM_REC) {
            // (what was knocked loose this session stays gone when its chunk comes back)
            let (e, n) = (cx + p[1] as f64, cy + p[2] as f64);
            if self.broken.iter().any(|b| (b.0 - e).abs() < 0.6 && (b.1 - n).abs() < 0.6) {
                continue;
            }
            let mut pos = at + Vector::new(p[1], p[3], -p[2]);
            let mut rot = Rotation::from_rotation_y(p[7]);
            // (a utility pole leant over this session stands leant again)
            if (p[8] as u32 == 3 || p[8] as u32 == 4) && !self.leans.is_empty() {
                if let Some(l) = self.leans.iter().find(|l| (l.east - e).abs() < 0.6 && (l.north - n).abs() < 0.6) {
                    let half = p[5] + p[4];
                    let lp = leant(pos, half, rot, l.x, l.z);
                    pos = lp.translation;
                    rot = lp.rotation;
                }
            }
            let b = match p[0] as u32 {
                PRIM_BOX => ColliderBuilder::cuboid(p[4].max(0.01), p[6].max(0.01), p[5].max(0.01)),
                PRIM_CAPSULE => ColliderBuilder::capsule_y(p[5].max(0.0), p[4].max(0.01)),
                PRIM_SHELTER => {
                    rot = Rotation::from_rotation_y(-p[10]);
                    ColliderBuilder::new(crate::props::shelter())
                }
                PRIM_BILLBOARD => {
                    rot = Rotation::from_rotation_y(-p[10]);
                    ColliderBuilder::new(crate::props::billboard())
                }
                PRIM_BOARD => {
                    rot = Rotation::from_rotation_y(-p[10]);
                    ColliderBuilder::new(crate::props::board(p[4].max(0.1), p[5].max(0.0), p[6].max(0.05)))
                }
                PRIM_RAIL => ColliderBuilder::capsule_x(p[4].max(0.05), p[5].max(0.05)),
                PRIM_JERSEY => match ColliderBuilder::convex_hull(&jersey_points(p[4].max(0.05), p[5])) {
                    Some(b) => b,
                    None => continue,
                },
                _ => ColliderBuilder::cylinder(p[5].max(0.01), p[4].max(0.01)),
            };
            let c = b.position(Pose::from_parts(pos, rot)).friction(0.6).collision_groups(groups(G_PROP, G_ALL))
                .user_data(tag(p[8] as u32, p[9] as u32, p[10], p[11] as u32, p[12], p[13])).build();
            self.insert(ph, c);
        }
    }

    pub fn end(&mut self, ph: &mut Phys) {
        if let Some(c) = self.cur.take() {
            // (a ground part come in after its street detail: cut where the detail's drains are)
            if let Some(hf) = c.hf {
                let detail = c.key + PART_DETAIL * PART;
                if let Some(d) = self.chunks.iter().find(|d| d.key == detail && !d.cut.is_empty()) {
                    set_cut(ph, hf, &d.cut, true);
                }
            }
            self.chunks.push(c);
        }
    }

    pub fn remove(&mut self, ph: &mut Phys, key: u32) {
        if let Some(i) = self.chunks.iter().position(|c| c.key == key) {
            let c = self.chunks.swap_remove(i);
            for h in c.cols {
                ph.w.remove_collider(h);
            }
            // (a street detail part gone: its ground part whole again, as it was before the drains' ground came)
            if !c.cut.is_empty() {
                let ground = c.key % PART;
                if let Some(hf) = self.chunks.iter().find(|g| g.key == ground).and_then(|g| g.hf) {
                    set_cut(ph, hf, &c.cut, false);
                }
            }
        }
    }

    /// A chunk part's walls taken out (its colliders tagged WALLS_TAG), the rest of it kept: the walls are put back as
    /// they are now (a crash's fracture, src/destruct/pieces.ts) by begin(key, .., false), mesh, end
    pub fn walls_clear(&mut self, ph: &mut Phys, key: u32) {
        let Some(c) = self.chunks.iter_mut().find(|c| c.key == key) else { return };
        let mut keep = Vec::with_capacity(c.cols.len());
        for h in c.cols.drain(..) {
            if ph.w.colliders.get(h).is_some_and(|x| x.user_data == WALLS_TAG) {
                ph.w.remove_collider(h);
            } else {
                keep.push(h);
            }
        }
        c.cols = keep;
        c.mats.retain(|(h, _)| ph.w.colliders.get(*h).is_some());
    }

    /// a walls mesh collider's material at (local to it) `p`: the nearest triangle's within a metre (255 none known)
    pub fn wall_mat(&self, ph: &Phys, h: ColliderHandle, p: Vector) -> u8 {
        let Some(m) = self.chunks.iter().find_map(|c| c.mats.iter().find(|x| x.0 == h)) else { return 255 };
        let Some(t) = ph.w.colliders.get(h).and_then(|c| c.shape().as_trimesh()) else { return 255 };
        let (v, ix) = (t.vertices(), t.indices());
        let (mut best, mut at) = (1.0f32, usize::MAX);
        for (k, tr) in ix.iter().enumerate() {
            let c = (v[tr[0] as usize] + v[tr[1] as usize] + v[tr[2] as usize]) / 3.0;
            // (the nearest by the triangle's middle, its size allowed for: a wall's quad is a metre or so)
            let r = (v[tr[0] as usize] - c).length().max((v[tr[1] as usize] - c).length()).max((v[tr[2] as usize] - c).length());
            let d = ((c - p).length() - r).max(0.0);
            if d < best {
                best = d;
                at = k;
            }
        }
        m.1.get(at).copied().unwrap_or(255)
    }

    /// a walls mesh collider made again with the wall taken out for `r` either side of `p` (local to it) along `along`
    /// (level, unit): a car broke through it there (lib.rs wall_hit). The wall's triangles are long (a piece of wall is a
    /// quad up to many metres), so each one crossing the gap is cut at its two sides and the parts outside kept; only
    /// the triangles within `reach` of the wall's plane at `p` are touched (a wall nearby stays whole). The chunk's new
    /// collision, when it comes, has the breach too (the page's walls are made with it: src/game/barriers.ts).
    pub fn breach(&mut self, ph: &mut Phys, h: ColliderHandle, p: Vector, along: Vector, r: f32, reach: f32) -> bool {
        let Some(c) = ph.w.colliders.get(h) else { return false };
        let Some(t) = c.shape().as_trimesh() else { return false };
        let (pos, groups_, ud, fr) = (*c.position(), c.collision_groups(), c.user_data, c.friction());
        let (mut v, ix) = (t.vertices().to_vec(), t.indices().to_vec());
        let Some(ci) = self.chunks.iter().position(|c| c.cols.contains(&h)) else { return false };
        let mats = self.chunks[ci].mats.iter().find(|x| x.0 == h).map(|x| x.1.clone()).unwrap_or_default();
        let across = Vector::new(along.z, 0.0, -along.x);
        let (mut keep, mut km) = (Vec::with_capacity(ix.len() + 64), Vec::with_capacity(ix.len() + 64));
        let mut cut = false;
        for (k, tr) in ix.iter().enumerate() {
            let m = mats.get(k).copied().unwrap_or(255);
            let q = [v[tr[0] as usize], v[tr[1] as usize], v[tr[2] as usize]];
            let d = q.map(|x| (x - p).dot(along));
            let off = q.map(|x| (x - p).dot(across).abs());
            if off.iter().all(|o| *o > reach) || d.iter().all(|x| *x <= -r) || d.iter().all(|x| *x >= r) {
                keep.push(*tr);
                km.push(m);
                continue;
            }
            cut = true;
            // the parts beyond each side of the gap: the triangle clipped to d <= -r, and to d >= r (a fan each)
            for (side, lim) in [(-1.0f32, -r), (1.0, r)] {
                let mut poly: Vec<Vector> = Vec::with_capacity(4);
                for i in 0..3 {
                    let (a, b, da, db) = (q[i], q[(i + 1) % 3], d[i] * side, d[(i + 1) % 3] * side);
                    let lim = lim * side;
                    if da >= lim {
                        poly.push(a);
                    }
                    if (da >= lim) != (db >= lim) {
                        poly.push(a + (b - a) * ((lim - da) / (db - da)));
                    }
                }
                if poly.len() < 3 {
                    continue;
                }
                let base = v.len() as u32;
                v.extend_from_slice(&poly);
                for i in 1..poly.len() as u32 - 1 {
                    keep.push([base, base + i, base + i + 1]);
                    km.push(m);
                }
            }
        }
        if !cut {
            return false;
        }
        ph.w.remove_collider(h);
        let ch = &mut self.chunks[ci];
        ch.cols.retain(|x| *x != h);
        ch.mats.retain(|x| x.0 != h);
        if keep.is_empty() {
            return true;
        }
        let Ok(b) = ColliderBuilder::trimesh_with_flags(v, keep, TriMeshFlags::empty()) else { return true };
        let n = ph.w.colliders.insert(b.position(pos).friction(fr).collision_groups(groups_).user_data(ud).build());
        ch.cols.push(n);
        ch.mats.push((n, km));
        true
    }

    /// every collider the chunks held hold (a blow's neighbours are looked for among them: lib.rs rail_hit)
    pub fn cols(&self) -> impl Iterator<Item = ColliderHandle> + '_ {
        self.chunks.iter().flat_map(|c| c.cols.iter().copied())
    }

    /// a collider out of the world and out of its chunk (knocked loose), where it stood remembered
    pub fn take(&mut self, ph: &mut Phys, h: ColliderHandle, east: f64, north: f64) {
        for c in self.chunks.iter_mut() {
            if let Some(i) = c.cols.iter().position(|x| *x == h) {
                c.cols.swap_remove(i);
                break;
            }
        }
        ph.w.remove_collider(h);
        if self.broken.len() < 4096 {
            self.broken.push((east, north));
        }
    }

    /// the keys held, into `out` (cleared first)
    pub fn keys(&self, out: &mut Vec<u32>) {
        out.clear();
        out.extend(self.chunks.iter().map(|c| c.key));
    }
}

/// The heightfield's triangles in `cells` (records of Statics::cut) taken out (`out`) or put back.
fn set_cut(ph: &mut Phys, hf: ColliderHandle, cells: &[u32], out: bool) {
    let Some(c) = ph.w.colliders.get_mut(hf) else { return };
    let Some(h) = c.shape_mut().as_heightfield_mut() else { return };
    let (rows, cols) = h.num_cells_ij();
    for &v in cells {
        let (i, j) = ((v >> 10) as usize, ((v >> 2) & 255) as usize);
        if i >= rows || j >= cols {
            continue;
        }
        let mut bits = HeightFieldCellStatus::empty();
        if v & 1 != 0 {
            bits |= HeightFieldCellStatus::LEFT_TRIANGLE_REMOVED;
        }
        if v & 2 != 0 {
            bits |= HeightFieldCellStatus::RIGHT_TRIANGLE_REMOVED;
        }
        let mut s = h.cell_status(i, j);
        s.set(bits, out);
        h.set_cell_status(i, j, s);
    }
}

/// Winds each connected piece of a ground mesh (triangles sharing an edge, corners within a millimetre one) so its
/// outside is up: its highest sloping triangle (more than a third up or down) is made to face the sky, and the rest of
/// the piece turned with it, so neighbours stay wound alike. Returns how many triangles were turned. At a chunk's
/// coming in, a fraction of a microsecond a triangle; nothing a step.
pub fn orient_up(v: &[Vector], t: &mut [[u32; 3]]) -> u32 {
    use std::collections::HashMap;
    let n = t.len();
    if n == 0 {
        return 0;
    }
    // corners welded by place
    let key = |p: Vector| ((p.x * 1000.0).round() as i64, (p.y * 1000.0).round() as i64, (p.z * 1000.0).round() as i64);
    let mut weld: HashMap<(i64, i64, i64), u32> = HashMap::with_capacity(v.len());
    let id: Vec<u32> = v.iter().map(|&p| {
        let k = weld.len() as u32;
        *weld.entry(key(p)).or_insert(k)
    }).collect();
    // pieces: triangles joined across shared edges
    let mut up: Vec<u32> = (0..n as u32).collect();
    fn root(up: &mut [u32], mut a: u32) -> u32 {
        while up[a as usize] != a {
            up[a as usize] = up[up[a as usize] as usize];
            a = up[a as usize];
        }
        a
    }
    let mut edges: HashMap<(u32, u32), u32> = HashMap::with_capacity(n * 3 / 2);
    for (i, tri) in t.iter().enumerate() {
        for e in 0..3 {
            let (a, b) = (id[tri[e] as usize], id[tri[(e + 1) % 3] as usize]);
            if a == b {
                continue;
            }
            match edges.entry((a.min(b), a.max(b))) {
                std::collections::hash_map::Entry::Occupied(o) => {
                    let (ra, rb) = (root(&mut up, i as u32), root(&mut up, *o.get()));
                    if ra != rb {
                        up[ra as usize] = rb;
                    }
                }
                std::collections::hash_map::Entry::Vacant(o) => {
                    o.insert(i as u32);
                }
            }
        }
    }
    // each piece's highest sloping triangle, and whether it faces down
    let mut top: HashMap<u32, (f32, bool)> = HashMap::new();
    for (i, tri) in t.iter().enumerate() {
        let (a, b, c) = (v[tri[0] as usize], v[tri[1] as usize], v[tri[2] as usize]);
        let nrm = (b - a).cross(c - a);
        let l = nrm.length();
        if l < 1e-8 || (nrm.y / l).abs() < 0.33 {
            continue;
        }
        let y = (a.y + b.y + c.y) / 3.0;
        let r = root(&mut up, i as u32);
        let e = top.entry(r).or_insert((f32::MIN, false));
        if y > e.0 {
            *e = (y, nrm.y < 0.0);
        }
    }
    let mut turned = 0;
    for i in 0..n {
        let r = root(&mut up, i as u32);
        if top.get(&r).is_some_and(|e| e.1) {
            t[i].swap(1, 2);
            turned += 1;
        }
    }
    turned
}
