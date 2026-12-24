"""Kobina's two air conditioner outdoor units for the AC units (src/render/acUnits.ts), 12 Dec 2026:

  air_conditioner.glb             Rusty-exe on Sketchfab, CC BY 4.0: a split-system condenser with a spinning fan
  industrial_air_conditioner.glb  HusarL on Sketchfab, CC BY 4.0: a twin-fan commercial condenser (fans on bones)

(credits in ATTRIBUTION.md). Their geometry as it comes, put in metres and turned to the props' way (three.js axes,
y up; the wall or the unit's back at z = 0, its front towards -Z, its foot on y = 0, centred across x):

  home   scaled to 770 mm wide, the 2 HP size of the split units sold in Accra (docs/research/houses/parts-research.md
         section 7: LG 770 x 545 x 288 mm)
  ind    scaled 1.65 times (the file's 0.85 m to 1.4 m long, a twin-fan commercial condenser's size)

Each vertex carries its texture layer (0 home body, 1 home fan, 2 ind frame, 3 ind body: src/render/acUnits.ts reads
them from one texture array) and its fan (0 none, else which of the model's fans: the vertex shader spins it about
that fan's pivot and axis). Out:

  public/textures/acunits.bin     "ACU1", u32 models; per model u32 vertices, u32 indices, u32 fans, then per fan
                                  float32 pivot xyz and axis xyz; then per model float32 position xyz, normal xyz, uv
                                  (glTF's, v down the image), u8 layer and fan (padded to 4 bytes a vertex), u16
                                  indices (the block padded to 4 bytes)
  <scratch>/<model>_src.bin       the body without its fans for the remesher (tools/houses/acremesh): "ACS1", u32
                                  vertices, u32 triangles, float32 positions xyz, uvs, u32 indices, u32 layer a triangle

  /Applications/Blender.app/Contents/MacOS/Blender -b -P tools/houses/acunits.py -- <scratch dir>
"""
import bpy, struct, sys
from pathlib import Path
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SCRATCH = Path(args[0]) if args else ROOT / 'pipeline/cache/acunits'
SCRATCH.mkdir(parents=True, exist_ok=True)
OUT = ROOT / 'public/textures/acunits.bin'

MODELS = [
    # name, file, (layer of each material by its name), which way its front faces in the file (Blender -y or +y: the
    # home unit's fan grille is at -y, the industrial's fans blow along +y), fit
    ('home', '/Volumes/Arx 1T/air_conditioner.glb', {'Material.006': 0, 'Material.008': 1}, -1, ('width', 0.77)),
    ('ind', '/Volumes/Arx 1T/industrial_air_conditioner.glb', {'AC_Frame': 2, 'material': 3}, 1, ('scale', 1.65)),
]


def load(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and o.name == 'Icosphere':                     # (the industrial file's stray sphere)
            bpy.data.objects.remove(o)
    for o in bpy.context.scene.objects:
        if o.type == 'ARMATURE':
            o.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def fan_of(o, v):
    """which fan a vertex belongs to: the home unit's fan is its own object, the industrial's are a quad each
    (the blades painted on, cut out by their alpha), weighted to a bone each"""
    if o.name.startswith('Cylinder'):
        return 1
    names = {g.index: g.name for g in o.vertex_groups}
    w = {1: 0.0, 2: 0.0}
    for g in v.groups:
        n = names.get(g.group, '')
        if n.startswith('Fan_r'): w[1] += g.weight
        elif n.startswith('Fan_l'): w[2] += g.weight
    k = max(w, key=w.get)
    return k if w[k] > 0.5 else 0


def gather(objs, layers):
    """the model's triangles in Blender world space (modifiers applied): per corner position, normal, uv, layer, fan"""
    dg = bpy.context.evaluated_depsgraph_get()
    tris = []
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        mw = o.matrix_world
        nm = mw.to_3x3().inverted().transposed()
        uvl = me.uv_layers.active.data
        cn = me.corner_normals if hasattr(me, 'corner_normals') else None
        src = o.data.vertices                                              # (groups live on the original)
        for t in me.loop_triangles:
            layer = layers[me.materials[t.material_index].name]
            corners = []
            for li, vi in zip(t.loops, t.vertices):
                n = cn[li].vector if cn is not None else me.loops[li].normal
                corners.append((mw @ me.vertices[vi].co, (nm @ Vector(n)).normalized(), tuple(uvl[li].uv), layer, fan_of(o, src[vi])))
            tris.append(corners)
        ev.to_mesh_clear()
    return tris


def fans(name, objs, tris):
    """each fan's pivot and axis in Blender world space: the pivot the middle of its vertices, the axis the direction
    they are thinnest in (the home unit's fan's node axes are not its disc's; the industrial unit's fans are quads
    lying flat, blowing up: a top-discharge roof condenser, its bones pointing along the quads)"""
    out = []
    for k in sorted({c[4] for t in tris for c in t if c[4]}):
        ps = [c[0] for t in tris for c in t if c[4] == k]
        lo = Vector([min(p[i] for p in ps) for i in range(3)]); hi = Vector([max(p[i] for p in ps) for i in range(3)])
        ext = list(hi - lo)
        ax = Vector((0, 0, 0)); ax[ext.index(min(ext))] = 1
        out.append(((lo + hi) / 2, ax))
    return out


def to_three(m, p):
    q = m @ p
    return (q.x, q.z, -q.y)


blob = bytearray()
parts = []
for name, path, layers, front, (how, k) in MODELS:
    objs = load(path)
    tris = gather(objs, layers)
    fl = fans(name, objs, tris)
    pts = [c[0] for t in tris for c in t]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    s = k / (mx.x - mn.x) if how == 'width' else k
    cx = (mn.x + mx.x) / 2
    # Blender (z up) to three (y up) by a turn, never a mirror: a front at Blender +y is (x, z, -y), its back (min y)
    # at z 0; a front at -y is that turned half round, (-x, z, y), its back (max y) at z 0. Feet on y 0, centred in x.
    def place(p):
        if front > 0: return Vector(((p.x - cx) * s, (p.z - mn.z) * s, -(p.y - mn.y) * s))
        return Vector((-(p.x - cx) * s, (p.z - mn.z) * s, (p.y - mx.y) * s))
    def place_dir(d):
        return (Vector((d.x, d.z, -d.y)) if front > 0 else Vector((-d.x, d.z, d.y))).normalized()
    key, pos, nrm, uv, at, idx = {}, [], [], [], [], []
    src_tris = []
    for t in tris:
        tri = []
        for p, n, u, layer, fan in t:
            P = place(p); N = place_dir(n)
            kk = (round(P.x, 5), round(P.y, 5), round(P.z, 5), round(N.x, 4), round(N.y, 4), round(N.z, 4), round(u[0], 6), round(1 - u[1], 6), layer, fan)
            if kk not in key:
                key[kk] = len(pos)
                pos.append(kk[0:3]); nrm.append(kk[3:6]); uv.append(kk[6:8]); at.append((layer, fan))
            tri.append(key[kk])
        idx.extend(tri)
        if all(c[4] == 0 for c in t):
            src_tris.append((tri, t[0][3]))
    fan_out = [(place(p), place_dir(a)) for p, a in fl]
    parts.append((pos, nrm, uv, at, idx, fan_out))
    lo = [min(p[i] for p in pos) for i in range(3)]; hi = [max(p[i] for p in pos) for i in range(3)]
    print(f'{name}: {len(idx) // 3} triangles, {len(pos)} vertices, box x {lo[0]:.3f}..{hi[0]:.3f} y {lo[1]:.3f}..{hi[1]:.3f} z {lo[2]:.3f}..{hi[2]:.3f}, '
          f'fans {[(tuple(round(c, 3) for c in p), tuple(round(c, 3) for c in a)) for p, a in fan_out]}, '
          f'fan vertices {sum(1 for a in at if a[1])}')
    # the remesher's source: the body without its fans (the middle level's fans are still: baked as they stand)
    used = sorted({i for tri, _ in src_tris for i in tri})
    remap = {o: n for n, o in enumerate(used)}
    with open(SCRATCH / f'{name}_src.bin', 'wb') as f:
        f.write(b'ACS1' + struct.pack('<II', len(used), len(src_tris)))
        for i in used: f.write(struct.pack('<3f', *pos[i]))
        for i in used: f.write(struct.pack('<2f', *uv[i]))
        for tri, _ in src_tris: f.write(struct.pack('<3I', *[remap[i] for i in tri]))
        for _, layer in src_tris: f.write(struct.pack('<I', layer))

blob += b'ACU1' + struct.pack('<I', len(parts))
for pos, nrm, uv, at, idx, fl in parts:
    blob += struct.pack('<III', len(pos), len(idx), len(fl))
    for p, a in fl: blob += struct.pack('<6f', *p, *a)
for pos, nrm, uv, at, idx, fl in parts:
    for i in range(len(pos)):
        blob += struct.pack('<3f3f2f2B2x', *pos[i], *nrm[i], *uv[i], *at[i])
    blob += struct.pack(f'<{len(idx)}H', *idx)
    while len(blob) % 4: blob += b'\0'
OUT.write_bytes(bytes(blob))
print(f'{OUT}: {len(blob)} bytes')
