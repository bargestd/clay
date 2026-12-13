# The Blender model's mannequin moved onto one of Adam's adult reference bodies, so every garment piece made on
# it can be carried across by the same move.
#   blender -b <wip.blend> --python reg.py -- <ref_<sex>.obj> <ref_<sex>.json> <out.npz> <mannequin.npz> (copy.mjs runs it)
# Coordinates: Blender's (Z up, the front -Y). Adam's (x, y, z) (Y up, the front +Z) come in as (x, -z, y).
import bpy, numpy as np, sys, json, math
sys.stdout.reconfigure(line_buffering=True)
from mathutils import Vector
from mathutils.bvhtree import BVHTree

argv = sys.argv[sys.argv.index('--') + 1:]
body_obj, body_json, out_npz, mq_npz = argv[0], argv[1], argv[2], argv[3]

def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# ---------------------------------------------------------------- the mannequin (source)
_mq = np.load(mq_npz)
MP = _mq['V'].astype(np.float64); MT = _mq['T']; ME = _mq['E']

# ---------------------------------------------------------------- the body (target)
BV, BT = [], []
for line in open(body_obj):
    if line.startswith('v '):
        x, y, z = map(float, line.split()[1:4]); BV.append((x, -z, y))
    elif line.startswith('f '):
        BT.append([int(t.split('/')[0]) - 1 for t in line.split()[1:4]])
BV = np.array(BV); BT = np.array(BT)
info = json.load(open(body_json))
REG = np.array(info['region'])
LM = {k: np.array([v[0], -v[2], v[1]]) for k, v in info['landmarks'].items()}
NAMES = ['scalp', 'face', 'neck', 'torso', 'upperArm.L', 'upperArm.R', 'forearm.L', 'forearm.R', 'hand.L', 'hand.R', 'thigh.L', 'thigh.R', 'shin.L', 'shin.R', 'foot.L', 'foot.R', 'toes.L', 'toes.R']
R = {n: i for i, n in enumerate(NAMES)}

def ring(a, b):
    """the centroid of region a's vertices that share a triangle with region b"""
    ra, rb = REG[BT], REG[BT]
    sel = set()
    for t in BT:
        rs = REG[t]
        if (rs == R[a]).any() and (rs == R[b]).any():
            for v in t:
                if REG[v] == R[a]: sel.add(v)
    return BV[list(sel)].mean(0)

def axis_at(region, z):
    """the region's axis (its slices' centroids, a line fitted through them) at height z"""
    P = BV[REG == R[region]]
    zs = np.linspace(P[:, 2].min() + 0.02, P[:, 2].max() - 0.02, 8)
    C = []
    for zz in zs:
        s = P[np.abs(P[:, 2] - zz) < 0.015]
        if len(s) > 4: C.append(s.mean(0))
    C = np.array(C)
    c0 = C.mean(0); u, s, vt = np.linalg.svd(C - c0); d = vt[0]
    if d[2] < 0: d = -d
    return c0 + d * ((z - c0[2]) / d[2])

# the mannequin's joints, as mannequin.py builds them (ARM_DEG 45)
def m_arm(s):
    J = np.array([s * 0.186, 0.006, 1.405]); d1 = np.array([s * math.cos(math.radians(45)), 0, -math.sin(math.radians(45))])
    E = J + d1 * 0.30; d2 = d1 + np.array([0, -0.20, -0.10]); d2 /= np.linalg.norm(d2)
    W = E + d2 * 0.26; H = W + d2 * 0.18
    return [J, E, W, H]
def m_leg(s):
    Hp = np.array([s * 0.092, 0.006, 0.90]); K = np.array([s * 0.104, -0.004, 0.50]); A = np.array([s * 0.114, 0.016, 0.085])
    t = (0.90 - 0.815) / 0.40; top = Hp + (K - Hp) * t
    toe = np.array([s * 0.126, -0.195, 0.030])
    return [top, K, A, toe]

M_CROTCH, M_WAIST, M_ARMPIT, M_NECK, M_TOP = 0.815, 1.08, 1.318, 1.47, 1.807

def o_arm(sd):
    J = ring('torso', 'upperArm.' + sd); E = ring('upperArm.' + sd, 'forearm.' + sd); W = ring('forearm.' + sd, 'hand.' + sd)
    Hc = BV[REG == R['hand.' + sd]].mean(0); H = W + (Hc - W) * 1.6
    return [J, E, W, H]
def o_leg(sd):
    crotch = LM['crotch'][2]
    top = axis_at('thigh.' + sd, crotch)
    K = ring('thigh.' + sd, 'shin.' + sd); A = ring('shin.' + sd, 'foot.' + sd)
    toe = LM['toeTip.' + sd]
    return [top, K, A, toe]

O_CROTCH = LM['crotch'][2]; O_WAIST = (LM['waist.L'][2] + LM['waistFront'][2] + LM['waistBack'][2]) / 3
O_ARMPIT = LM['armpit.L'][2]; O_NECK = LM['neckBase'][2]; O_TOP = LM['crown'][2]

arms_m = {'L': m_arm(1), 'R': m_arm(-1)}; arms_o = {'L': o_arm('L'), 'R': o_arm('R')}
legs_m = {'L': m_leg(1), 'R': m_leg(-1)}; legs_o = {'L': o_leg('L'), 'R': o_leg('R')}
print('arms m', [np.round(x, 3).tolist() for x in arms_m['L']]); print('arms o', [np.round(x, 3).tolist() for x in arms_o['L']])
print('legs m', [np.round(x, 3).tolist() for x in legs_m['L']]); print('legs o', [np.round(x, 3).tolist() for x in legs_o['L']])

KN_M = [0.0, legs_m['L'][2][2], legs_m['L'][1][2], M_CROTCH, M_WAIST, M_ARMPIT, M_NECK, M_TOP]
KN_O = [0.0, legs_o['L'][2][2], legs_o['L'][1][2], O_CROTCH, O_WAIST, O_ARMPIT, O_NECK, O_TOP]
print('heights', np.round(KN_M, 3).tolist(), np.round(KN_O, 3).tolist())
def zmap(z): return np.interp(z, KN_M, KN_O, left=None, right=None) + np.where(z > KN_M[-1], (z - KN_M[-1]) * (KN_O[-1] / KN_M[-1]), 0)

# ---------------------------------------------------------------- the torso's sections
TORSO = [(0.815, 0.060, 0.040, 0.055, 0.012), (0.850, 0.140, 0.082, 0.110, 0.012), (0.905, 0.172, 0.096, 0.135, 0.012),
         (0.970, 0.168, 0.100, 0.118, 0.006), (1.030, 0.153, 0.102, 0.098, 0.000), (1.080, 0.148, 0.105, 0.093, 0.000),
         (1.150, 0.156, 0.113, 0.095, 0.000), (1.220, 0.166, 0.123, 0.100, 0.000), (1.300, 0.172, 0.130, 0.106, 0.000),
         (1.370, 0.177, 0.122, 0.108, 0.003), (1.420, 0.176, 0.102, 0.100, 0.006), (1.462, 0.150, 0.074, 0.078, 0.010),
         (1.500, 0.092, 0.058, 0.063, 0.012), (1.530, 0.064, 0.052, 0.057, 0.013), (1.56, 0.060, 0.055, 0.050, 0.008),
         (1.64, 0.058, 0.060, 0.050, 0.000)]
TZ = np.array([t[0] for t in TORSO])
def m_sec(z):
    return tuple(np.interp(z, TZ, [t[i] for t in TORSO]) for i in (1, 2, 3, 4))
# ours, measured: the torso and the neck alone (no arms), slice by slice
TP = BV[(REG == R['torso']) | (REG == R['neck'])]
oz = np.arange(O_CROTCH + 0.01, O_NECK + 0.10, 0.01)
osec = []
for z in oz:
    s = TP[np.abs(TP[:, 2] - z) < 0.012]
    if len(s) < 6: osec.append(None); continue
    hw = np.abs(s[:, 0]).max(); front = s[:, 1].min(); back = s[:, 1].max(); cy = (front + back) / 2
    osec.append((hw, cy - front, back - cy, cy))
ok = [i for i, s in enumerate(osec) if s]
OZ = oz[ok]; OS = np.array([osec[i] for i in ok])
def o_sec(z):
    return tuple(np.interp(z, OZ, OS[:, i]) for i in range(4))

def torso_map(P):
    Q = P.copy()
    for i, p in enumerate(P):
        z = p[2]; zz = zmap(np.array([z]))[0]
        zs = min(max(z, 0.83), 1.62); zo = min(max(zz, OZ[0]), OZ[-1])
        hw, bf, bb, cy = m_sec(zs); hw2, bf2, bb2, cy2 = o_sec(zo)
        t = p[1] - cy
        y = cy2 + t * (bf2 / bf if t < 0 else bb2 / bb)
        Q[i] = (p[0] * hw2 / hw, y, zz)
    return Q

def rot_between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b)
    v = np.cross(a, b); c = np.dot(a, b)
    if np.linalg.norm(v) < 1e-9: return np.eye(3)
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))

def chain_map(P, src, dst, radial):
    """points along a limb's chain src (joints) to dst: each by its nearest segment, along it and round it (radial
    scale a segment), blended over the joints"""
    nseg = len(src) - 1
    out = np.zeros((len(P), 3)); wsum = np.zeros(len(P))
    for k in range(nseg):
        a, b = src[k], src[k + 1]; a2, b2 = dst[k], dst[k + 1]
        L = np.linalg.norm(b - a); L2 = np.linalg.norm(b2 - a2); d = (b - a) / L; d2 = (b2 - a2) / L2
        Rm = rot_between(d, d2)
        u = (P - a) @ d
        r = P - a - np.outer(u, d)
        Q = a2 + np.outer(u * (L2 / L), d2) + (r @ Rm.T) * radial[k]
        # weight: inside the segment 1, past its ends falling off over 4 cm (the first segment's start and the last's
        # end open)
        lo = -1e9 if k == 0 else 0.0; hi = 1e9 if k == nseg - 1 else L
        w = np.exp(-np.square(np.maximum(0, lo - u) / 0.03)) * np.exp(-np.square(np.maximum(0, u - hi) / 0.03)) + 1e-6
        out += Q * w[:, None]; wsum += w
    return out / wsum[:, None]

def radius_of(P, a, b):
    d = (b - a) / np.linalg.norm(b - a); u = (P - a) @ d
    L = np.linalg.norm(b - a); sel = (u > 0.2 * L) & (u < 0.8 * L)
    r = np.linalg.norm(P - a - np.outer(u, d), axis=1)
    return r, sel

def limb_radial(PM, src, PO_region_pts, dst):
    rs = []
    for k in range(len(src) - 1):
        r1, s1 = radius_of(PM, src[k], src[k + 1]); r2, s2 = radius_of(PO_region_pts[k], dst[k], dst[k + 1])
        s1 &= r1 < 0.09; s2 &= r2 < 0.09
        rs.append(np.median(r2[s2]) / np.median(r1[s1]) if s1.sum() > 10 and s2.sum() > 10 else 1.0)
    return rs

# ---------------------------------------------------------------- the first move: torso by sections, limbs by chains
Q_t = torso_map(MP)
Q = Q_t.copy(); W_t = np.ones(len(MP))
for sd, s in (('L', 1), ('R', -1)):
    src, dst = arms_m[sd], arms_o[sd]
    J = src[0]; d1 = (src[1] - src[0]) / np.linalg.norm(src[1] - src[0])
    a = (MP - J) @ d1; perp = np.linalg.norm(MP - J - np.outer(a, d1), axis=1)
    w = smoothstep(-0.03, 0.03, a) * (1 - smoothstep(0.065, 0.085, perp)) * (MP[:, 0] * s > 0.12)
    near = w > 0.5
    rad = limb_radial(MP[near], src, [BV[REG == R['upperArm.' + sd]], BV[REG == R['forearm.' + sd]], BV[REG == R['hand.' + sd]]], dst)
    print('arm radial', sd, np.round(rad, 3).tolist())
    Qa = chain_map(MP, src, dst, rad)
    Q = Q * (1 - w)[:, None] + Qa * w[:, None]; W_t -= w
    src, dst = legs_m[sd], legs_o[sd]
    w = smoothstep(0.03, -0.04, MP[:, 2] - M_CROTCH) * (MP[:, 0] * s > 0)
    w = np.maximum(w, smoothstep(M_CROTCH + 0.07, M_CROTCH - 0.01, MP[:, 2]) * smoothstep(0.03, 0.07, MP[:, 0] * s))
    near = w > 0.5
    rad = limb_radial(MP[near], src, [BV[REG == R['thigh.' + sd]], BV[REG == R['shin.' + sd]], BV[(REG == R['foot.' + sd]) | (REG == R['toes.' + sd])]], dst)
    print('leg radial', sd, np.round(rad, 3).tolist())
    Ql = chain_map(MP, src, dst, rad)
    Q = Q * (1 - w)[:, None] + Ql * w[:, None]
Q0 = Q.copy()

# ---------------------------------------------------------------- refined onto the body: closest points, smoothed
# the target: the body subdivided twice (its flat triangles rounded)
bm_me = bpy.data.meshes.new('ref_body'); bm_me.from_pydata(BV.tolist(), [], BT.tolist()); bm_me.update()
bo = bpy.data.objects.new('ref_body', bm_me); bpy.context.scene.collection.objects.link(bo)
sub = bo.modifiers.new('sub', 'SUBSURF'); sub.levels = 2; sub.render_levels = 2
dg = bpy.context.evaluated_depsgraph_get(); ev = bo.evaluated_get(dg); emesh = ev.to_mesh()
TV = np.array([v.co[:] for v in emesh.vertices]); TF = [list(p.vertices) for p in emesh.polygons]
ev.to_mesh_clear()
bvh = BVHTree.FromPolygons([Vector(v) for v in TV], TF)
np.savez(out_npz.replace('.npz', '_target.npz'), V=TV, F=np.array(TF))

nbr = [[] for _ in range(len(MP))]
for a, b in ME: nbr[a].append(b); nbr[b].append(a)
deg = np.array([len(n) for n in nbr], dtype=np.float64)
EA, EB = ME[:, 0], ME[:, 1]
def smooth(D, iters, valid=None):
    D = D.copy(); w = np.ones(len(D)) if valid is None else valid.astype(np.float64)
    for _ in range(iters):
        S = np.zeros_like(D); C = np.zeros(len(D))
        np.add.at(S, EA, D[EB] * w[EB, None]); np.add.at(S, EB, D[EA] * w[EA, None])
        np.add.at(C, EA, w[EB]); np.add.at(C, EB, w[EA])
        den = (w + C)[:, None]
        D = np.where(den > 0, (D * w[:, None] + S) / np.maximum(den, 1e-12), D)
        w = np.maximum(w, (C > 0) * 0.5)
    return D
def normals(P):
    N = np.zeros_like(P)
    fn = np.cross(P[MT[:, 1]] - P[MT[:, 0]], P[MT[:, 2]] - P[MT[:, 0]])
    for k in range(3): np.add.at(N, MT[:, k], fn)
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)

P = Q.copy()
sched = [(80, 0.6), (60, 0.7), (40, 0.8), (30, 0.9), (20, 1.0), (12, 1.0), (8, 1.0), (5, 1.0), (3, 1.0), (2, 1.0)]
for it, (iters, alpha) in enumerate(sched):
    N = normals(P); D = np.zeros_like(P); valid = np.zeros(len(P), bool)
    for i, p in enumerate(P):
        hit = bvh.find_nearest(Vector(p), 0.08)
        if hit[0] is None: continue
        q, n = np.array(hit[0]), np.array(hit[1])
        if np.dot(n, N[i]) < 0.2: continue
        D[i] = q - p; valid[i] = True
    Ds = smooth(D, iters, valid)
    P = P + alpha * Ds
    err = np.linalg.norm(D[valid], axis=1)
    print('iter', it, 'valid', valid.mean().round(3), 'mean', err.mean().round(4), 'p95', np.percentile(err, 95).round(4))

np.savez(out_npz, src=MP, dst=P, first=Q0, tri=MT)
print('saved', out_npz)
