"""The advert stands' pieces from Kobina's models (16 Dec 2026), for tools/ads/pack.py. Run in Blender:

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/ads/stands.py

Sources (pipeline/cache/ads/source, copied from his drive; licences in ATTRIBUTION.md):
  monopole.glb   "Metal Billboard Advertising Single Sided [Free]", Jotrain Models, CC BY 4.0: split into its head (the
                 face, frame, catwalk and lamps) and its mast, so one head can stand on one mast, two back to back, or
                 three round a mast (the three-sided stand), and the face can take any size
  double.glb     "Billboard (.psd layered texture maps included)", TampaJoey, CC BY 4.0: a two-faced board on a
                 lattice mast, as one piece
  lightbox.glb   "Street billboard", Huub Ritfeld, CC BY 4.0: the metal and glass lightbox on a post (a median's), its
                 poster put on the back too so it reads from both carriageways
  chalk/         the standing chalk A-frame (Sketchfab, by Saandy; licence to confirm with Kobina): one of its two
                 copies, its board faces taking a picture
The big V-shaped stand (his "Billboard" folder) is left out on his word (16 Dec 2026: "large in tris and probably not
even free. ignore it").

Each piece is written in the game's model frame (metres, y up, its face looking -z, its right as seen from in front
-x, its foot or mast at x = z = 0, y = 0 the ground) at two levels, near and far, to pipeline/cache/ads/pieces/<name>_<level>.bin:

  "ADP1", u32 vertices, u32 indices, then the piece's json (u32 length, utf-8: its face and stretch constants), then
  per vertex float32 position xyz, normal xyz, uv, anchor (x, y), u8 layer, kind, flags, occlusion, r, g, b, gloss,
  then u32 indices.

Kinds: 0 his texture (its layer in the stands' arrays: 0 the monopole's, 1 the double's frame, 2 its walkway grate,
3 the chalk board's), 1 a colour of its own (r, g, b, gloss), 2 the advert's face (uv over the face, 0..1 across from
its left as seen from in front, 0..1 down from the top), 3 the same behind glass (the lightbox's).

Resizing (Kobina, 16 Dec 2026: "will be nice if the billboard stands are customisable so I can edit it's size to fit
an image and vice versa"): the face's width and height are the instance's. Across, a piece keeps a core |x| < core
(its mast) as it is and scales what is beyond it; up, what is above the face's foot (`base`) scales, what is below
stays. A part is a connected piece of the mesh: a long one (a rail, the catwalk, the face, a frame member spanning
half the face or more) stretches; a short one (a strut, a lamp, a bracket, a bolt) moves with its middle (its anchor)
and keeps its size, so members keep their thickness however big the board. Flags: 1 stretches across, 2 stretches up.
"""
import json, math, struct, sys
from pathlib import Path

import bmesh
import bpy
import mathutils

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / 'pipeline/cache/ads/source'
OUT = ROOT / 'pipeline/cache/ads/pieces'
OUT.mkdir(parents=True, exist_ok=True)

K_TEX, K_OWN, K_AD, K_GLASS = 0, 1, 2, 3
F_SX, F_SY = 1, 2


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def apply_all():
    for o in bpy.context.scene.objects:
        o.select_set(o.type == 'MESH')
    bpy.context.view_layer.objects.active = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def save_images(prefix):
    """his textures as PNG beside the pieces, for pack.py"""
    for im in bpy.data.images:
        if im.size[0]:
            p = OUT / f'{prefix}_{im.name}.png'
            im.filepath_raw = str(p); im.file_format = 'PNG'
            im.save()


class Frame:
    """Blender's axes (z up) to the game's model frame: up -> y, the face's outward normal `front` -> -z, the viewer's
    right -> -x; then shifted so `origin` (Blender) is the game's origin"""
    def __init__(self, front, origin):
        self.f = mathutils.Vector(front).normalized()
        self.up = mathutils.Vector((0, 0, 1))
        self.right = (-self.f).cross(self.up).normalized()
        self.o = mathutils.Vector(origin)

    def p(self, v):
        d = mathutils.Vector(v) - self.o
        return (-d.dot(self.right), d.dot(self.up), -d.dot(self.f))

    def n(self, v):
        v = mathutils.Vector(v)
        return (-v.dot(self.right), v.dot(self.up), -v.dot(self.f))


def islands(bm):
    """each vertex's connected part (by edges)"""
    part = {}
    k = 0
    for v in bm.verts:
        if v.index in part:
            continue
        stack = [v]; part[v.index] = k
        while stack:
            a = stack.pop()
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in part:
                    part[b.index] = k; stack.append(b)
        k += 1
    return part


def decimate(obj, ratio):
    if ratio >= 1:
        return
    m = obj.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=m.name)


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


def dup(obj):
    c = obj.copy(); c.data = obj.data.copy(); bpy.context.scene.collection.objects.link(c)
    return c


def write_piece(name, obj, frame, look, ad_face, meta, merge=0.0005):
    """`look(material_name) -> (kind, layer, rgb, gloss)`; `ad_face(poly_centre_b, normal_b, area, material) -> 0 none,
    1 the advert, 2 the advert behind glass` (Blender coordinates); meta: core, base, and the reference face (w, h);
    the face's uv is made here from where its corners are, left to right as seen from in front and top down"""
    me = obj.data
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
    bm.verts.ensure_lookup_table(); bm.faces.ensure_lookup_table()
    part = islands(bm)
    # each part's box, in the game frame
    box = {}
    for v in bm.verts:
        x, y, z = frame.p(v.co)
        b = box.setdefault(part[v.index], [1e9, 1e9, -1e9, -1e9])
        b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y)
    uvl = bm.loops.layers.uv.active
    W, H, base, core = meta['w'], meta['h'], meta['base'], meta['core']
    faces = meta.get('faces')        # the advert faces' rects in the game frame (x0, x1, y0, y1, side): uv over these
    verts, idx, fzs = [], [], []
    mats = [m.name if m else '' for m in me.materials]
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for f in bm.faces:
        mat = mats[f.material_index] if f.material_index < len(mats) else ''
        nb = f.normal
        adk = ad_face(f.calc_center_median(), nb, f.calc_area(), mat)
        kind, layer, rgb, gloss = look(mat)
        if adk:
            kind = K_AD if adk == 1 else K_GLASS
        for l in f.loops:
            v = l.vert
            x, y, z = frame.p(v.co)
            n = frame.n(v.normal if f.smooth else nb)
            if adk:
                # (the face it lies on: its rect; u across from its left as seen from in front, v down from its top)
                gn = frame.n(nb)
                side = 0 if gn[2] < 0 else 1
                # (its side in the layer byte: the shader takes the front's or the back's picture)
                layer = side
                if side == 0:
                    fzs.append(z)
                r = next(r for r in faces if r[4] == side)
                u = (r[1] - x) / (r[1] - r[0]) if side == 0 else (x - r[0]) / (r[1] - r[0])
                uv = (u, (r[3] - y) / (r[3] - r[2]))
            else:
                uv = tuple(l[uvl].uv) if uvl else (0.0, 0.0)
                uv = (uv[0], 1 - uv[1])
            b = box[part[v.index]]
            # long parts stretch: across, one spanning half the face or more; up, one above the face's foot spanning
            # half its height (or a mast's whole); short ones keep their size and move with their middle
            fl = (F_SX if b[2] - b[0] > 0.5 * W else 0) | (F_SY if b[3] - b[1] > 0.5 * H else 0)
            if adk:
                fl = F_SX | F_SY
            ax, ay = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
            verts.append((x, y, z, *n, *uv, ax, ay, layer, kind, fl, 255, *rgb, gloss))
            idx.append(len(verts) - 1)
    bm.free()
    # weld identical vertices
    key, out, remap = {}, [], []
    for v in verts:
        k = tuple(round(c, 5) if isinstance(c, float) else c for c in v)
        if k not in key:
            key[k] = len(out); out.append(v)
        remap.append(key[k])
    idx = [remap[i] for i in idx]
    # the front face's plane (z), for the three-sided stand's push from the pole; pieces with no face: 0
    meta = dict(meta, fz=(sum(fzs) / len(fzs)) if fzs else meta.get('fz', 0.0))
    js = json.dumps(meta).encode()
    with open(OUT / f'{name}.bin', 'wb') as fh:
        fh.write(b'ADP1' + struct.pack('<III', len(out), len(idx), len(js)) + js)
        for v in out:
            fh.write(struct.pack('<10f8B', *v[:10], *[int(c) & 255 for c in v[10:]]))
        fh.write(struct.pack(f'<{len(idx)}I', *idx))
    print(f'PIECE {name}: {len(idx) // 3} triangles, {len(out)} vertices; {meta}')


def rect_of(obj, frame, pick):
    """the game-frame rect (x0, x1, y0, y1) of the polygons `pick` takes"""
    xs, ys = [], []
    for p in obj.data.polygons:
        if pick(p):
            for i in p.vertices:
                x, y, _ = frame.p(obj.data.vertices[i].co); xs.append(x); ys.append(y)
    return min(xs), max(xs), min(ys), max(ys)


def front_plane(obj, front, min_area=4.0):
    """the outward polygons facing `front` on the plane holding the most of them by area (the board's face): its offset"""
    f = mathutils.Vector(front)
    planes = {}
    for p in obj.data.polygons:
        if p.normal.dot(f) > 0.99 and p.area > min_area:
            d = round(p.center.dot(f), 2)
            planes[d] = planes.get(d, 0) + p.area
    return max(planes, key=planes.get)


# ===================================================================== the monopole: head and mast
def monopole():
    reset()
    bpy.ops.import_scene.gltf(filepath=str(SRC / 'monopole.glb'))
    apply_all()
    save_images('monopole')
    objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
    # (Object_4 the post, Object_6 the board, Object_8 the platform, Object_10 the lamps' glow cards: left out, the
    # game lights the face itself)
    post, board, plat = objs['Object_4'], objs['Object_6'], objs['Object_8']
    bpy.data.objects.remove(objs['Object_10'])
    front = (1, 0, 0)
    d = front_plane(board, front)
    face_pick = lambda p: p.normal.dot(mathutils.Vector(front)) > 0.99 and abs(p.center.dot(mathutils.Vector(front)) - d) < 0.02 and p.area > 4
    # the post's foot: its lowest point, the middle of its bottom ring
    zs = [v.co.z for v in post.data.vertices]
    z0 = min(zs)
    foot = [v.co for v in post.data.vertices if v.co.z < z0 + 0.05]
    cx = sum(v.x for v in foot) / len(foot); cy = sum(v.y for v in foot) / len(foot)
    fr = Frame(front, (cx, cy, z0))
    x0, x1, y0, y1 = rect_of(board, fr, face_pick)
    print('MONO face', x0, x1, y0, y1, 'post top', max(zs) - z0)
    look = lambda m: (K_TEX, 0, (255, 255, 255), 128)
    head_meta = {'w': x1 - x0, 'h': y1 - y0, 'base': y0, 'core': 0.0, 'faces': [(x0, x1, y0, y1, 0)], 'x0': x0, 'x1': x1}
    mast_top = max(fr.p(v.co)[1] for v in post.data.vertices)
    head = join([board, plat], 'head')
    for lvl, ratio in (('near', 1.0), ('far', 0.12)):
        o = dup(head); decimate(o, ratio)
        write_piece(f'monohead_{lvl}', o, fr, look, lambda c, n, a, m: 1 if face_pick_c(c, n, a, front, d) else 0, head_meta)
        bpy.data.objects.remove(o)
    # the mast: its pole (up only, from the ground to its top) and the beam across its top that carries the head (across
    # only, as the head's face), apart: a three-sided stand has one pole and three beams
    bm = bmesh.new(); bm.from_mesh(post.data); bm.verts.ensure_lookup_table()
    part = islands(bm)
    span = {}
    for v in bm.verts:
        x = fr.p(v.co)[0]
        a = span.setdefault(part[v.index], [1e9, -1e9]); a[0] = min(a[0], x); a[1] = max(a[1], x)
    beam_parts = {k for k, a in span.items() if a[1] - a[0] > 2.0 or abs(a[0] + a[1]) / 2 > 1.0}
    beam_verts = [v.index for v in bm.verts if part[v.index] in beam_parts]
    bm.free()
    beam = dup(post); pole = dup(post)
    for o, keep in ((beam, True), (pole, False)):
        bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
        bs = set(beam_verts)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (v.index in bs) != keep], context='VERTS')
        bm.to_mesh(o.data); bm.free()
    bpy.data.objects.remove(post)
    print('MONO beam parts', len(beam_parts), 'verts', len(beam_verts))
    for lvl in ('near', 'far'):
        write_piece(f'monopole_{lvl}', pole, fr, look, lambda c, n, a, m: 0, {'w': 1.0, 'h': mast_top, 'base': 0.0, 'core': 99.0})
        write_piece(f'monobeam_{lvl}', beam, fr, look, lambda c, n, a, m: 0, dict(head_meta, core=0.8))


def face_pick_c(c, n, a, front, d):
    f = mathutils.Vector(front)
    return n.dot(f) > 0.99 and abs(c.dot(f) - d) < 0.02


# ===================================================================== the double-faced board on its lattice mast
def double():
    reset()
    bpy.ops.import_scene.gltf(filepath=str(SRC / 'double.glb'))
    apply_all()
    save_images('double')
    objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
    ads, walk, main = objs['ADs_AD_0'], objs['Walkway_Walkway_Grate_0'], objs['Main_Billboard_Main_0']
    # its two faces look +-y (Blender); the front the -y one. The mast's foot: the middle of its lowest vertices
    zs = [v.co.z for v in main.data.vertices]
    z0 = min(zs)
    foot = [v.co for v in main.data.vertices if v.co.z < z0 + 0.05]
    cx = sum(v.x for v in foot) / len(foot); cy = sum(v.y for v in foot) / len(foot)
    fr = Frame((0, -1, 0), (cx, cy, z0))
    rects = []
    for side, f in ((0, (0, -1, 0)), (1, (0, 1, 0))):
        fv = mathutils.Vector(f)
        x0, x1, y0, y1 = rect_of(ads, fr, lambda p: p.normal.dot(fv) > 0.9)
        rects.append((x0, x1, y0, y1, side))
    print('DOUBLE faces', rects)
    x0, x1, y0, y1 = rects[0][:4]
    meta = {'w': x1 - x0, 'h': y1 - y0, 'base': y0, 'core': 0.6, 'faces': rects}
    look = lambda m: (K_TEX, 2, (255, 255, 255), 128) if m == 'Walkway_Grate' else (K_TEX, 1, (255, 255, 255), 128)
    whole = join([main, walk, ads], 'double')
    for lvl, ratio in (('near', 0.4), ('far', 0.1)):
        o = dup(whole); decimate(o, ratio)
        write_piece(f'double_{lvl}', o, fr, look, lambda c, n, a, m: 1 if m == 'material' else 0, meta)
        bpy.data.objects.remove(o)


# ===================================================================== the lightbox on its post (a median's)
def lightbox():
    reset()
    bpy.ops.import_scene.gltf(filepath=str(SRC / 'lightbox.glb'))
    apply_all()
    objs = {o.name: o for o in bpy.context.scene.objects if o.type == 'MESH'}
    # Object_4 the box and post (dark bronze), Object_5 the poster plane (front, -y), Object_6 the glass over it, Object_7
    # a speck: the glass is left out (the poster's own gloss is the glass), the poster mirrored onto the back
    box, poster = objs['Object_4'], objs['Object_5']
    for k in ('Object_6', 'Object_7'):
        bpy.data.objects.remove(objs[k])
    zs = [v.co.z for v in box.data.vertices]
    z0 = min(zs)
    ys = [v.co.y for v in box.data.vertices]
    ymid = (min(ys) + max(ys)) / 2
    back = dup(poster)
    py = sum(v.co.y for v in poster.data.vertices) / len(poster.data.vertices)
    # (the front poster lies on the box's front, -y; the back one a few millimetres behind its back panel, +y)
    yb = max(ys) + 0.002 if py < ymid else min(ys) - 0.002
    for v in back.data.vertices:
        v.co.y = yb
    back.data.flip_normals()
    # its size as Accra's median boards: 1.2 m across the face (his model is 0.87 m), the post as long again
    S = 1.2 / 0.87
    whole = join([box, poster, back], 'lightbox')
    for v in whole.data.vertices:
        v.co = mathutils.Vector(((v.co.x) * S, (v.co.y - ymid) * S, (v.co.z - z0) * S))
    fr = Frame((0, -1, 0), (0, 0, 0))
    rects = []
    for side, f in ((0, (0, -1, 0)), (1, (0, 1, 0))):
        fv = mathutils.Vector(f)
        xs, ys2 = [], []
        for p in whole.data.polygons:
            if p.normal.dot(fv) > 0.99 and whole.data.materials[p.material_index].name == 'Material.002':
                for i in p.vertices:
                    x, y, _ = fr.p(whole.data.vertices[i].co); xs.append(x); ys2.append(y)
        rects.append((min(xs), max(xs), min(ys2), max(ys2), side))
    print('LIGHTBOX faces', rects)
    x0, x1, y0, y1 = rects[0][:4]
    meta = {'w': x1 - x0, 'h': y1 - y0, 'base': y0, 'core': 0.06, 'faces': rects}
    colours = {'Material.001': ((60, 58, 48), 110), 'Material.003': ((10, 10, 10), 60), 'Material.004': ((10, 10, 10), 200)}
    look = lambda m: (K_OWN, 0, *colours.get(m, ((60, 58, 48), 110)))
    for lvl, ratio in (('near', 1.0), ('far', 0.3)):
        o = dup(whole); decimate(o, ratio)
        write_piece(f'lightbox_{lvl}', o, fr, look, lambda c, n, a, m: 2 if m == 'Material.002' else 0, meta)
        bpy.data.objects.remove(o)


# ===================================================================== the chalk A-frame
def chalk():
    reset()
    bpy.ops.wm.obj_import(filepath=str(SRC / 'chalk/model_0.obj'))
    o = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    apply_all()
    me = o.data
    lo = mathutils.Vector([min(v.co[k] for v in me.vertices) for k in range(3)])
    hi = mathutils.Vector([max(v.co[k] for v in me.vertices) for k in range(3)])
    # a pavement A-frame stands about a metre high
    S = 1.05 / (hi.z - lo.z)
    mid = (lo + hi) / 2
    for v in me.vertices:
        v.co = mathutils.Vector(((v.co.x - mid.x) * S, (v.co.y - mid.y) * S, (v.co.z - lo.z) * S))
    print('CHALK size', (hi - lo) * S)
    # which way do its boards face? the two biggest planes by area: their normals lean out either side
    area = {}
    for p in me.polygons:
        k = tuple(round(c, 1) for c in p.normal)
        area[k] = area.get(k, 0) + p.area
    top = sorted(area.items(), key=lambda kv: -kv[1])[:4]
    print('CHALK normals', top)
    n0 = mathutils.Vector(top[0][0]).normalized()
    hz = mathutils.Vector((n0.x, n0.y, 0)).normalized()
    fr = Frame(tuple(hz), (0, 0, 0))
    # each board's writing area: the polygons facing out along its normal on its biggest plane whose texture there is
    # the chalkboard's black (the frame and legs are wood and lie in the same plane)
    img = bpy.data.images.load(str(SRC / 'chalk/street_sign_color.png'))
    IW, IH = img.size
    px = img.pixels[:]
    uvl = me.uv_layers.active.data

    def dark(p):
        u = sum(uvl[li].uv[0] for li in p.loop_indices) / len(p.loop_indices)
        v = sum(uvl[li].uv[1] for li in p.loop_indices) / len(p.loop_indices)
        i = (min(IH - 1, max(0, int(v * IH))) * IW + min(IW - 1, max(0, int(u * IW)))) * 4
        return 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2] < DARK_MAX

    def lum(p):
        u = sum(uvl[li].uv[0] for li in p.loop_indices) / len(p.loop_indices)
        v = sum(uvl[li].uv[1] for li in p.loop_indices) / len(p.loop_indices)
        i = (min(IH - 1, max(0, int(v * IH))) * IW + min(IW - 1, max(0, int(u * IW)))) * 4
        return round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2], 2), round(u, 2), round(v, 2)
    rects, picks, DARK = [], [], set()
    DARK_MAX = 0.3
    for side, nn in ((0, n0), (1, None)):
        if nn is None:
            nn = next(mathutils.Vector(k).normalized() for k, _ in top if mathutils.Vector(k).normalized().dot(n0) < -0.3)
        planes = {}
        for p in me.polygons:
            if p.normal.dot(nn) > 0.995:
                k = round(p.center.dot(nn), 3); planes[k] = planes.get(k, 0) + p.area
        d = max(planes, key=planes.get)
        onp = [p for p in me.polygons if p.normal.dot(nn) > 0.995 and abs(p.center.dot(nn) - d) < 0.004]
        print('CHALK plane', d, len(onp), sorted(set(lum(p) for p in onp))[:40])
        big = [p for p in onp if dark(p)]
        DARK.update(p.index for p in big)
        picks.append((nn, d))
        xs, ys = [], []
        for p in big:
            for i in p.vertices:
                x, y, _ = fr.p(me.vertices[i].co); xs.append(x); ys.append(y)
        rects.append((min(xs), max(xs), min(ys), max(ys), side))
    print('CHALK faces', rects)
    x0, x1, y0, y1 = rects[0][:4]
    meta = {'w': x1 - x0, 'h': 1.05, 'base': 0.0, 'core': 0.0, 'faces': rects}
    look = lambda m: (K_TEX, 3, (255, 255, 255), 128)

    # (after decimation the polygons are new: a face is the board's if it lies on a board's plane inside that board's
    # rect, in the game frame)
    def ad(c, n, a, m):
        for (nn, d), r in zip(picks, rects):
            if n.dot(nn) > 0.99 and abs(c.dot(nn) - d) < 0.015:
                x, y, _ = fr.p(c)
                if r[0] - 0.005 <= x <= r[1] + 0.005 and r[2] - 0.005 <= y <= r[3] + 0.005:
                    return 1
        return 0
    for lvl, ratio in (('near', 0.12), ('far', 0.012)):
        c = dup(o); decimate(c, ratio)
        write_piece(f'aframe_{lvl}', c, fr, look, ad, meta)
        bpy.data.objects.remove(c)


for f in sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['monopole', 'double', 'lightbox', 'chalk']:
    globals()[f]()
