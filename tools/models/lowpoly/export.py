# Blender: Kobina's picks from the low-poly set (picks.json) as one GLB a vehicle, ready for tools/models/convert.mjs:
# the vehicle alone, its length along +X with its front at +X, the middle of its footprint at the origin, standing on
# z = 0, at the source's scale (convert.mjs --length sets the real one). Textures become flat colours: each face takes
# its texture's colour at the face's middle (the packs' textures are palettes, one colour a face), and each colour is a
# material of its own, so carpack's guesses hold:
#   paint        the colour covering most of the doors' outer skin (white: the traffic's paint is the shader's), unless
#                the vehicle keeps its livery
#   glass        the windows (a capture's glass batch, a material named for glass, or, where the windows are only a
#                colour in the palette, the dark colour at window height), see-through
#   tail_lamp, signal_lamp, lamp_<hex>   lamps (a capture's lamp batches, a material named for optics or lamps)
#   trim         a capture's untextured batches that are none of these (interior trim and the like), dark grey
#   c_<hex>      every other colour
#   Blender -b --factory-startup -P export.py -- <picks.json> <pack> <source dir> <split dir> <out dir>
import bpy, bmesh, sys, os, json, math, colorsys
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
picks, PACK, SRC, SPLIT, OUT = json.load(open(argv[0])), argv[1], argv[2], argv[3], argv[4]
spec = picks['packs'][PACK]
cars = [c for c in picks['cars'] if c['pick'].startswith(PACK + '-')]
os.makedirs(OUT, exist_ok=True)


def kids(o):
    r = [o]
    for c in o.children:
        r += kids(c)
    return r


def box(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == 'MESH' for c in o.bound_box]
    return (Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))),
            Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts))))


# ------------------------------------------------------------------------------------------------ the source's vehicles
groups = {}           # name -> (objects, front direction in the source's ground plane)
if 'blend' in spec:
    bpy.ops.wm.open_mainfile(filepath=os.path.join(SPLIT, spec['blend']))
    for c in cars:
        # (a capture's vehicles face -y, but the ARCADE packs', which stand turned in the capture: picks.json `front`)
        groups[c['src']] = ([bpy.context.scene.objects[c['src']]], Vector(c.get('front', spec.get('front', (0, -1)))))
elif 'glb' in spec:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, spec['glb']))
    root = next(o for o in bpy.context.scene.objects if o.name.startswith('RootNode'))
    items = [(c, kids(c), box(kids(c))) for c in root.children if any(o.type == 'MESH' for o in kids(c))]
    items = [it for it in items if max(it[2][1].x - it[2][0].x, it[2][1].y - it[2][0].y) < 16]
    bodies = [it for it in items if not it[0].name.lower().startswith('wheel')]
    ctr = lambda it: (it[2][0] + it[2][1]) / 2
    gg = {it[0].name: [it] for it in bodies}
    for it in items:
        if it[0].name.lower().startswith('wheel'):
            gg[min(bodies, key=lambda b: (ctr(b) - ctr(it)).xy.length)[0].name].append(it)
    for name, g in gg.items():
        c = ctr(g[0])
        # (the civil and passenger packs stand in a ring, the civil one facing out, the passenger one in; the mini
        # packs stand in rows facing -y)
        f = Vector((0, -1)) if PACK.startswith('mini') else c.xy.normalized() * (1 if PACK == 'civil' else -1)
        groups[name] = ([o for it in g for o in it[1]], f)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=os.path.join(SRC, spec['fbx']))
    tdir = os.path.join(os.path.dirname(os.path.dirname(os.path.join(SRC, spec['fbx']))), 'textures')
    for im in bpy.data.images:
        q = os.path.join(tdir, os.path.basename(im.filepath.replace('\\', '/')))
        if not os.path.exists(bpy.path.abspath(im.filepath)) and os.path.exists(q):
            im.filepath = q; im.reload()
    # (wheels modelled steered: turned back straight about their own upright, so they turn about their axle in the game)
    for name in spec.get('straighten', []):
        o = bpy.data.objects[name]
        at = o.matrix_world.translation.copy()
        o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(-o.matrix_world.to_euler().z, 4, 'Z') @ Matrix.Translation(-at) @ o.matrix_world
    bpy.context.view_layer.update()
    groups[''] = ([o for o in bpy.context.scene.objects if o.type == 'MESH' and max(o.dimensions) < 9.5], Vector((0, -1)))

palette = None
if spec.get('texture'):
    palette = bpy.data.images.load(os.path.join(SRC, spec['texture']))
# (a capture's batch with a texture of its own (the ARCADE packs' lamps: `tex`), and a pick in another of its pack's
# colour variants (`texture` on the pick: the ARCADE Ultimate Pack's ColorVar2, whose paint is white all over)
_imgs = {}
def image(rel):
    if rel not in _imgs:
        _imgs[rel] = bpy.data.images.load(os.path.join(SRC, rel))
    return _imgs[rel]


# ------------------------------------------------------------------------------------------------------- colours
def srgb_to_lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


_pix = {}
def pixels(img):
    if img.name not in _pix:
        w, h = img.size
        a = np.empty(w * h * img.channels, np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(h, w, img.channels)
        if img.channels < 4:
            a = np.concatenate([a, np.ones((h, w, 4 - img.channels), np.float32)], 2)
        # (8-bit images come back as their stored sRGB values; float images are linear already)
        if not img.is_float and img.colorspace_settings.name.lower().startswith('srgb'):
            a[..., :3] = srgb_to_lin(a[..., :3])
        _pix[img.name] = a
    return _pix[img.name]


def base_of(mt):
    """a material's base colour (linear RGBA) and its base colour image, if any"""
    if mt is None:
        return np.array([0.8, 0.8, 0.8, 1], np.float32), None
    col, img = np.array(list(mt.diffuse_color), np.float32), None
    if mt.node_tree:
        bsdf = next((n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf:
            s = bsdf.inputs['Base Color']
            col = np.array(list(s.default_value), np.float32)
            col[3] = bsdf.inputs['Alpha'].default_value
            stack = [l.from_node for l in s.links]
            while stack and img is None:
                n = stack.pop()
                if n.type == 'TEX_IMAGE' and n.image:
                    img = n.image
                    col[:3] = 1
                else:
                    stack += [l.from_node for i in n.inputs for l in i.links]
        if img is None:
            # (an image the importer wired elsewhere, as an FBX's colour map into a normal map: the colour is the image's)
            img = next((n.image for n in mt.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and 'nm' not in n.image.name.lower()
                        and 'normal' not in n.image.name.lower() and 'rough' not in n.image.name.lower() and 'metal' not in n.image.name.lower()), None)
            if img is not None:
                col[:3] = 1
    return col, img


def flat(name, rgb, alpha=1.0, rough=0.5, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[float(x) for x in rgb], 1)
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*[float(x) for x in rgb], alpha)
    if alpha < 1:
        m.surface_render_method = 'BLENDED' if hasattr(m, 'surface_render_method') else m.surface_render_method
    return m


# ------------------------------------------------------------------------------------------------------- each pick
for car in cars:
    objs, front = groups[car['src']]
    for o in bpy.context.scene.objects:
        o.select_set(False)
    dup = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != 'MESH':
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        me.transform(o.matrix_world)
        n = bpy.data.objects.new('part', me)
        bpy.context.scene.collection.objects.link(n)
        dup.append(n)
    bpy.context.view_layer.objects.active = dup[0]
    for o in dup:
        o.select_set(True)
    if len(dup) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    me = ob.data
    # (front to +x, the footprint's middle at the origin, on z = 0)
    me.transform(Matrix.Rotation(-math.atan2(front.y, front.x), 4, 'Z'))
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lo, hi = co.min(0), co.max(0)
    me.transform(Matrix.Translation(Vector((-(lo[0] + hi[0]) / 2, -(lo[1] + hi[1]) / 2, -lo[2]))))
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lo, hi = co.min(0), co.max(0)
    L, Hh = hi[0] - lo[0], float(np.percentile(co[:, 2], 99.7))

    # per face: centre, normal, area, its material's colour times its texture's at the face's middle uv
    nf = len(me.polygons)
    cen = np.empty(nf * 3, np.float32); me.polygons.foreach_get('center', cen); cen = cen.reshape(-1, 3)
    fn = np.empty(nf * 3, np.float32); me.polygons.foreach_get('normal', fn); fn = fn.reshape(-1, 3)
    area = np.empty(nf, np.float32); me.polygons.foreach_get('area', area)
    mi = np.empty(nf, np.int32); me.polygons.foreach_get('material_index', mi)
    ls = np.empty(nf, np.int32); me.polygons.foreach_get('loop_start', ls)
    lt = np.empty(nf, np.int32); me.polygons.foreach_get('loop_total', lt)
    if me.uv_layers:
        luv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', luv); luv = luv.reshape(-1, 2)
        fuv = np.add.reduceat(luv, ls) / lt[:, None]
    else:
        fuv = np.zeros((nf, 2), np.float32)
    slots = [s.material for s in ob.material_slots]
    names = [(m.name.lower() if m else '') for m in slots]
    rgba = np.zeros((nf, 4), np.float32)
    role = np.full(nf, '', object)
    for k, mt in enumerate(slots):
        sel = mi == k
        if not sel.any():
            continue
        nm = names[k].split('.')[0]
        col, img = base_of(mt)
        if 'blend' in spec and 'bmw' != PACK:
            # (a capture's batch: its role from picks.json, its colour from the palette where it is textured)
            textured = img is not None or (mt and mt.node_tree and any(n.type == 'TEX_IMAGE' for n in mt.node_tree.nodes))
            img = (image(spec['tex'][nm]) if nm in spec.get('tex', {}) else image(car['texture']) if car.get('texture') else palette) if textured else None
            r = 'glass' if nm in spec.get('glass', []) else 'tail' if nm in spec.get('tail', []) else 'signal' if nm in spec.get('signal', []) \
                else 'lamp' if nm in spec.get('lamp', []) else '' if textured else 'trim'
        else:
            r = ''
            if 'glass' in nm or nm.startswith(('gl_', 'lg_')) or '_gl_' in nm or '_lg_' in nm:
                r = 'glass'
            elif any(w in nm for w in ('optic', 'light', 'lamp', 'emission')):
                r = 'lamp'
            elif 'decal' in nm:
                r = 'decal'
        role[sel] = r
        if img is not None:
            px = pixels(img)
            h, w = px.shape[:2]
            u = np.mod(fuv[sel, 0], 1.0); v = np.mod(fuv[sel, 1], 1.0)
            rgba[sel] = px[np.clip((v * h).astype(int), 0, h - 1), np.clip((u * w).astype(int), 0, w - 1)] * col
        else:
            rgba[sel] = col
    # (lamps that are only a cell of the pack's palette, as mini pack 7's headlamps, white as the white vans' paint:
    # picks.json `head_uv`, in the front half; the same cell at the back is the reversing lamps, left as they are)
    cell = lambda u, v: (role == '') & (np.abs(fuv[:, 0] - u) < 0.006) & (np.abs(fuv[:, 1] - v) < 0.006)
    for u, v in spec.get('head_uv', []):
        role[cell(u, v) & (cen[:, 0] > 0)] = 'lamp'
    for u, v in spec.get('tail_uv', []):
        role[cell(u, v) & (cen[:, 0] < 0)] = 'lamp'
    # (and the windows, where they are a cell of it: the Sprinter ambulance is taller, so the window rule below looked
    # above its cab windows and took its red stripe; with its glass named here that rule does not run on it)
    for u, v in spec.get('glass_uv', []):
        role[cell(u, v)] = 'glass'
    # (a decal's see-through faces are dropped; the rest keep their colour)
    drop = (role == 'decal') & (rgba[:, 3] < 0.5)
    role[role == 'decal'] = ''
    srgb8 = np.minimum(np.round(lin_to_srgb(rgba[:, :3]) * 255 / 8).astype(int) * 8, 248)
    key = srgb8[:, 0] * 65536 + srgb8[:, 1] * 256 + srgb8[:, 2]

    # the windows, where they are only a colour (a palette model with no glass of its own): the dark colour that covers
    # most of the side windows and the windscreen
    if not (role == 'glass').any() and not car.get('noglass'):
        win =(role == '') & (cen[:, 2] > 0.6 * Hh) & (cen[:, 2] < 0.88 * Hh) & ((np.abs(fn[:, 1]) > 0.6) | (fn[:, 0] > 0.4)) & (np.abs(cen[:, 0]) < 0.35 * L)
        if win.any():
            # (the darkest colour with a fair share of the band: a panel van's band is mostly its body)
            ks, ws = np.unique(key[win], return_inverse=True)
            share = np.bincount(ws, weights=area[win]) / area[win].sum()
            lum = np.array([(np.array([k // 65536, (k // 256) % 256, k % 256]) / 255) @ np.array([0.2126, 0.7152, 0.0722]) for k in ks])
            ok = (share > 0.08) & (lum < 0.3)
            if ok.any():
                wk = ks[ok][np.argmin(lum[ok])]
                role[(key == wk) & (role == '') & (cen[:, 2] > 0.45 * Hh)] = 'glass'

    # paint: the colour covering most of the doors' outer skin
    # (the flank: where most of the sideways-facing area at door height lies, so door mirrors standing out do not set it)
    side = (np.abs(fn[:, 1]) > 0.75) & (cen[:, 2] > 0.3 * Hh) & (cen[:, 2] < 0.55 * Hh)
    if side.any():
        o = np.argsort(np.abs(cen[side, 1])); cw = np.cumsum(area[side][o])
        flank = float(np.abs(cen[side, 1])[o][np.searchsorted(cw, 0.85 * cw[-1])])
    else:
        flank = 0.85 * hi[1]
    door = (role == '') & (np.abs(fn[:, 1]) > 0.75) & (cen[:, 2] > 0.3 * Hh) & (cen[:, 2] < 0.55 * Hh) & (np.abs(cen[:, 0]) < 0.22 * L) & (np.abs(cen[:, 1]) > flank - 0.12)
    paint = np.zeros(nf, bool)
    # (the windows only within `glass_x` along the vehicle and not facing up (`glass_up`, the most a window's normal may
    # point up): the ARCADE saloon's dark roof, grille and lamp backs share the windows' colour)
    if car.get('glass_x'):
        gx0, gx1 = car['glass_x']
        role[(role == 'glass') & ((cen[:, 0] < gx0) | (cen[:, 0] > gx1))] = ''
    if car.get('glass_up') is not None:
        role[(role == 'glass') & (fn[:, 2] > car['glass_up'])] = ''
    # (and more of the windows' shades, named (`glass_rgb`): the ARCADE saloon's panes are three greys)
    for gc in car.get('glass_rgb', []):
        gx0, gx1 = car.get('glass_x', (-99, 99))
        role[(role == '') & (np.abs(srgb8 - np.array(gc)).sum(1) <= 12) & (cen[:, 0] >= gx0) & (cen[:, 0] <= gx1) & (cen[:, 2] > 0.5 * Hh)
             & (fn[:, 2] <= car.get('glass_up', 1.0))] = 'glass'
    if car.get('paint_rgb') or car.get('paint_min') or car.get('paint_region'):
        # (the colours that are its paint, named: a motorbike has no doors to find it by; the ARCADE packs' paint mask is
        # white, in shades from 0xc8 up (`paint_min`, every channel at least it); and the boxes (x from, to, height from,
        # to, m, this frame's) whose faces are paint whatever their colour: a delivery bike's box)
        for pc in car.get('paint_rgb', []):
            paint |= (role == '') & (np.abs(srgb8 - np.array(pc)).sum(1) <= 24)
        if car.get('paint_min'):
            paint |= (role == '') & (srgb8.min(1) >= car['paint_min'])
        for x0, x1, z0, z1 in car.get('paint_region', []):
            paint |= (role == '') & (cen[:, 0] >= x0) & (cen[:, 0] <= x1) & (cen[:, 2] >= z0) & (cen[:, 2] <= z1)
        role[paint] = 'paint'
    elif door.any() and not car.get('livery'):
        ks, ws = np.unique(key[door], return_inverse=True)
        pk = ks[np.argmax(np.bincount(ws, weights=area[door]))]
        pc = np.array([pk // 65536, (pk // 256) % 256, pk % 256])
        # (a palette's colours are exact; a painted texture's vary across a panel, lit lighter on top: a coloured body
        # by its hue, a grey one by how near)
        paint = (role == '') & (np.abs(srgb8 - pc).sum(1) <= 24)
        if PACK in ('passenger', 'civil', 'mini6'):
            hsv = np.array([colorsys.rgb_to_hsv(*(c / 255)) for c in srgb8])
            ph, ps, pv = colorsys.rgb_to_hsv(*(pc / 255))
            if ps > 0.25:
                dh = np.abs(hsv[:, 0] - ph); dh = np.minimum(dh, 1 - dh)
                paint = (role == '') & (dh < 0.05) & (np.abs(hsv[:, 1] - ps) < 0.3) & (hsv[:, 2] > 0.4 * pv)
            else:
                paint = (role == '') & (np.abs(srgb8 - pc).sum(1) <= 56)
        role[paint] = 'paint'

    # materials
    mats, idx = [], np.zeros(nf, np.int32)
    def slot(name, make):
        for i, m in enumerate(mats):
            if m.name == name:
                return i
        mats.append(make())
        return len(mats) - 1
    for r, name, make in (('paint', 'paint', lambda: flat('paint', (1, 1, 1), rough=0.35)),
                          ('glass', 'glass', lambda: flat('glass', srgb_to_lin([0.10, 0.12, 0.14]), alpha=0.35, rough=0.05)),
                          ('tail', 'tail_lamp', lambda: flat('tail_lamp', srgb_to_lin([0.70, 0.05, 0.05]), rough=0.2)),
                          ('signal', 'signal_lamp', lambda: flat('signal_lamp', srgb_to_lin([0.90, 0.50, 0.08]), rough=0.2)),
                          ('trim', 'trim', lambda: flat('trim', srgb_to_lin([0.13, 0.14, 0.15]), rough=0.6))):
        sel = role == r
        if sel.any():
            idx[sel] = slot(name, make)
    for r, pre in (('lamp', 'lamp_'), ('', 'c_')):
        sel = role == r
        for kk in np.unique(key[sel]):
            c = np.array([kk // 65536, (kk // 256) % 256, kk % 256]) / 255
            name = f'{pre}{kk:06x}'
            idx[sel & (key == kk)] = slot(name, lambda c=c, name=name: flat(name, srgb_to_lin(np.clip(c, 0, 1)), rough=0.3 if pre == 'lamp_' else 0.5))
    me.materials.clear()
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set('material_index', idx)
    if drop.any():
        bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.nonzero(drop)[0]], context='FACES')
        bm.to_mesh(me); bm.free()
    while me.uv_layers:
        me.uv_layers.remove(me.uv_layers[0])
    # (and no vertex colours, as the Ural's FBX brings: with them the converter reads every material as the same one and
    # merges them, the first one's colour for all)
    while me.color_attributes:
        me.color_attributes.remove(me.color_attributes[0])
    ob.name = car['id']
    for o in bpy.context.scene.objects:
        o.select_set(o == ob)
    path = os.path.join(OUT, car['id'] + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_materials='EXPORT', export_extras=True,
                              export_cameras=False, export_lights=False, export_apply=True)
    tris = sum(len(p.vertices) - 2 for p in me.polygons)
    print(f"export {car['pick']:13s} {car['id']:28s} {L:.2f} x {hi[1] - lo[1]:.2f} x {hi[2] - lo[2]:.2f} m tris {tris:6d} "
          f"paint {area[paint].sum():.1f} m2 glass {area[role == 'glass'].sum():.1f} m2 materials {len(mats)} dropped {int(drop.sum())}")
    bpy.data.objects.remove(ob)
