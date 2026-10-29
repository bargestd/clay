"""COLLADA (.dae) into Blender, for tools/models/convert.py: Blender dropped its own COLLADA importer in 5.0, and the
3D Warehouse's models come as .dae (its "Collada file" download). Written for what SketchUp exports, and general where
that costs nothing:

- geometry: <triangles>, <polylist> (fanned) and <polygons>; VERTEX through <vertices> (POSITION), TEXCOORD per
  corner (set 0); <lines> are SketchUp's edges and are left out; normals are left out too (the converter shades by
  angle after welding, which is what decimation needs anyway)
- materials: lambert / phong / blinn / constant; diffuse a colour or a texture (newparam surface -> sampler2D ->
  image); opacity from <transparent> (A_ONE or RGB_ZERO) and <transparency>
- scene: <node> trees with <matrix> / <translate> / <rotate> / <scale>, <instance_geometry> with its material
  binding, <instance_node> (SketchUp's components, from <library_nodes>); cameras and SketchUp's placed images
  (nodes named image_N: reference photos) are left out
- <asset>: <unit meter> (SketchUp writes inches) and <up_axis> are applied to the root

One Blender mesh per geometry and material binding, shared by every object that instances it.
"""
import math
import os
import xml.etree.ElementTree as ET

import bpy
import numpy as np
from mathutils import Matrix


def _floats(text):
    return np.array(text.split(), dtype=np.float64) if text and text.strip() else np.zeros(0)


def _ints(text):
    return np.array(text.split(), dtype=np.int64) if text and text.strip() else np.zeros(0, dtype=np.int64)


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


class _Reader:
    def __init__(self, path):
        self.path = path
        self.dir = os.path.dirname(path)
        self.root = ET.parse(path).getroot()
        self.ns = self.root.tag.split('}')[0] + '}' if self.root.tag.startswith('{') else ''
        self.ids = {}
        for e in self.root.iter():
            i = e.get('id')
            if i:
                self.ids[i] = e
        self.meshes = {}
        self.materials = {}
        self.images = {}
        self.stats = {'geometries': 0, 'instances': 0, 'triangles': 0, 'skipped_images': 0}

    def q(self, tag):
        return self.ns + tag

    def ref(self, url):
        return self.ids.get(url[1:] if url and url.startswith('#') else url)

    # ------------------------------------------------------------------ materials
    def image(self, image_id):
        if image_id in self.images:
            return self.images[image_id]
        el = self.ids.get(image_id)
        img = None
        if el is not None:
            f = el.find(self.q('init_from'))
            if f is not None and f.text:
                p = f.text.strip()
                if p.startswith('file://'):
                    p = p[7:]
                p = os.path.join(self.dir, p.replace('%20', ' '))
                if os.path.exists(p):
                    img = bpy.data.images.load(p, check_existing=True)
        self.images[image_id] = img
        return img

    def material(self, mat_id):
        if mat_id in self.materials:
            return self.materials[mat_id]
        el = self.ids.get(mat_id)
        name = (el.get('name') if el is not None else None) or mat_id
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        bsdf.inputs['Roughness'].default_value = 0.6
        colour, alpha, tex = (0.8, 0.8, 0.8), 1.0, None
        eff = self.ref(el.find(self.q('instance_effect')).get('url')) if el is not None and el.find(self.q('instance_effect')) is not None else None
        if eff is not None:
            prof = eff.find(self.q('profile_COMMON'))
            params = {}
            if prof is not None:
                for np_ in prof.findall(self.q('newparam')):
                    sid = np_.get('sid')
                    s = np_.find(self.q('surface'))
                    if s is not None and s.find(self.q('init_from')) is not None:
                        params[sid] = ('surface', s.find(self.q('init_from')).text.strip())
                    s2 = np_.find(self.q('sampler2D'))
                    if s2 is not None and s2.find(self.q('source')) is not None:
                        params[sid] = ('sampler', s2.find(self.q('source')).text.strip())
                tech = prof.find(self.q('technique'))
                shader = None
                if tech is not None:
                    for kind in ('lambert', 'phong', 'blinn', 'constant'):
                        shader = tech.find(self.q(kind))
                        if shader is not None:
                            break
                if shader is not None:
                    d = shader.find(self.q('diffuse'))
                    if d is None:
                        d = shader.find(self.q('emission'))
                    if d is not None:
                        c = d.find(self.q('color'))
                        t = d.find(self.q('texture'))
                        if c is not None:
                            v = _floats(c.text)
                            colour = tuple(v[:3])
                            if len(v) > 3:
                                alpha *= float(v[3])
                        if t is not None:
                            # sampler -> surface -> image (or straight to an image id)
                            key, image_id = t.get('texture'), None
                            for _ in range(3):
                                if key in params:
                                    kind, key = params[key]
                                    if kind == 'surface':
                                        image_id = key
                                        break
                                else:
                                    image_id = key
                                    break
                            tex = self.image(image_id) if image_id else None
                    tr = shader.find(self.q('transparent'))
                    ty = shader.find(self.q('transparency'))
                    k = float(ty.find(self.q('float')).text) if ty is not None and ty.find(self.q('float')) is not None else 1.0
                    if tr is not None and tr.find(self.q('color')) is not None:
                        tc = _floats(tr.find(self.q('color')).text)
                        if (tr.get('opaque') or 'A_ONE') == 'RGB_ZERO':
                            alpha *= 1.0 - float(np.mean(tc[:3])) * k
                        else:
                            alpha *= float(tc[3] if len(tc) > 3 else 1.0) * k
        bsdf.inputs['Base Color'].default_value = (*[_srgb_to_linear(float(x)) for x in colour], 1.0)
        if tex is not None:
            node = m.node_tree.nodes.new('ShaderNodeTexImage')
            node.image = tex
            m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
        alpha = max(0.0, min(1.0, alpha))
        if alpha < 0.999:
            bsdf.inputs['Alpha'].default_value = alpha
            m.surface_render_method = 'BLENDED'
        m['source_alpha'] = alpha
        self.materials[mat_id] = m
        return m

    # ------------------------------------------------------------------ geometry
    def source(self, url):
        s = self.ref(url)
        if s is None:
            return None
        if s.tag == self.q('vertices'):
            for i in s.findall(self.q('input')):
                if i.get('semantic') == 'POSITION':
                    return self.source(i.get('source'))
            return None
        fa = s.find(self.q('float_array'))
        acc = s.find('.//' + self.q('accessor'))
        if fa is None or acc is None:
            return None
        stride = int(acc.get('stride') or 1)
        a = _floats(fa.text)
        return a[: (len(a) // stride) * stride].reshape(-1, stride)

    def mesh(self, geom_id, binding):
        key = (geom_id, tuple(sorted(binding.items())))
        if key in self.meshes:
            return self.meshes[key]
        g = self.ids.get(geom_id)
        m = g.find(self.q('mesh')) if g is not None else None
        if m is None:
            self.meshes[key] = None
            return None
        pos_parts, pos_off, n_pos = [], {}, 0
        tri_v, tri_uv, tri_mat = [], [], []
        slots, slot_of = [], {}
        for prim in m:
            tag = prim.tag[len(self.ns):]
            if tag not in ('triangles', 'polylist', 'polygons'):
                continue
            inputs = prim.findall(self.q('input'))
            stride = max(int(i.get('offset') or 0) for i in inputs) + 1
            vin = next((i for i in inputs if i.get('semantic') == 'VERTEX'), None)
            tin = next((i for i in inputs if i.get('semantic') == 'TEXCOORD' and (i.get('set') in (None, '0'))), None)
            if vin is None:
                continue
            # (each position source once; a primitive's indices moved past the sources before its own)
            src = vin.get('source')
            if src not in pos_off:
                p_pos = self.source(src)
                if p_pos is None:
                    continue
                pos_off[src] = n_pos
                pos_parts.append(p_pos)
                n_pos += len(p_pos)
            off = pos_off[src]
            if tag == 'polygons':
                idx = np.concatenate([_ints(p.text) for p in prim.findall(self.q('p'))]) if prim.findall(self.q('p')) else np.zeros(0, dtype=np.int64)
                counts = np.array([len(_ints(p.text)) // stride for p in prim.findall(self.q('p'))], dtype=np.int64)
            else:
                pe = prim.find(self.q('p'))
                idx = _ints(pe.text if pe is not None else '')
                counts = _ints(prim.find(self.q('vcount')).text) if tag == 'polylist' and prim.find(self.q('vcount')) is not None else None
            if not len(idx):
                continue
            idx = idx[: (len(idx) // stride) * stride].reshape(-1, stride)
            vcol = idx[:, int(vin.get('offset') or 0)] + off
            tcol = idx[:, int(tin.get('offset') or 0)] if tin is not None else None
            # corners into triangles: a fan per polygon
            if counts is None:
                corners = np.arange(len(vcol) - len(vcol) % 3)
            else:
                starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
                fan = [np.stack([np.full(c - 2, s), s + np.arange(1, c - 1), s + np.arange(2, c)], axis=1) for s, c in zip(starts, counts) if c >= 3]
                corners = np.concatenate(fan).ravel() if fan else np.zeros(0, dtype=np.int64)
            sym = prim.get('material') or ''
            target = binding.get(sym)
            if target not in slot_of:
                slot_of[target] = len(slots)
                slots.append(target)
            tri_v.append(vcol[corners])
            tri_mat.append(np.full(len(corners) // 3, slot_of[target], dtype=np.int64))
            if tcol is not None:
                uv = self.source(tin.get('source'))
                tri_uv.append(uv[tcol[corners], :2] if uv is not None else np.zeros((len(corners), 2)))
            else:
                tri_uv.append(np.zeros((len(corners), 2)))
        if not pos_parts or not tri_v:
            self.meshes[key] = None
            return None
        pos = np.concatenate(pos_parts)
        v = np.concatenate(tri_v)
        uv = np.concatenate(tri_uv)
        mi = np.concatenate(tri_mat)
        # only the positions used, renumbered
        used, inv = np.unique(v, return_inverse=True)
        me = bpy.data.meshes.new((g.get('name') or geom_id)[:60])
        me.vertices.add(len(used))
        me.vertices.foreach_set('co', pos[used, :3].astype(np.float32).ravel())
        nl = len(v)
        me.loops.add(nl)
        me.loops.foreach_set('vertex_index', inv.astype(np.int32))
        me.polygons.add(nl // 3)
        me.polygons.foreach_set('loop_start', np.arange(0, nl, 3, dtype=np.int32))
        me.polygons.foreach_set('material_index', mi.astype(np.int32))
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', uv.astype(np.float32).ravel())
        me.update(calc_edges=True)
        me.validate(clean_customdata=False)
        for target in slots:
            me.materials.append(self.material(target) if target else None)
        self.stats['geometries'] += 1
        self.meshes[key] = me
        return me

    # ------------------------------------------------------------------ scene
    def node_matrix(self, n):
        mat = Matrix.Identity(4)
        for e in n:
            tag = e.tag[len(self.ns):]
            v = _floats(e.text)
            if tag == 'matrix' and len(v) == 16:
                mat = mat @ Matrix([v[0:4], v[4:8], v[8:12], v[12:16]])
            elif tag == 'translate' and len(v) == 3:
                mat = mat @ Matrix.Translation(v)
            elif tag == 'rotate' and len(v) == 4:
                mat = mat @ Matrix.Rotation(math.radians(v[3]), 4, v[:3])
            elif tag == 'scale' and len(v) == 3:
                mat = mat @ Matrix.Diagonal((v[0], v[1], v[2], 1.0))
        return mat

    def walk(self, n, parent, collection, depth=0):
        if depth > 64:
            return
        name = n.get('name') or ''
        if name.startswith('image_') and n.find(self.q('instance_geometry')) is not None and len(n) <= 3:
            self.stats['skipped_images'] += 1
            return
        world = parent @ self.node_matrix(n)
        for ig in n.findall(self.q('instance_geometry')):
            binding = {}
            for im in ig.findall('.//' + self.q('instance_material')):
                t = im.get('target') or ''
                binding[im.get('symbol')] = t[1:] if t.startswith('#') else t
            me = self.mesh((ig.get('url') or '#')[1:], binding)
            if me is None:
                continue
            ob = bpy.data.objects.new(name or me.name, me)
            ob.matrix_world = world
            collection.objects.link(ob)
            self.stats['instances'] += 1
            self.stats['triangles'] += len(me.polygons)
        for inn in n.findall(self.q('instance_node')):
            target = self.ref(inn.get('url'))
            if target is not None:
                self.walk(target, world, collection, depth + 1)
        for child in n.findall(self.q('node')):
            self.walk(child, world, collection, depth + 1)

    def run(self, collection):
        asset = self.root.find(self.q('asset'))
        unit, up = 1.0, 'Z_UP'
        if asset is not None:
            u = asset.find(self.q('unit'))
            if u is not None and u.get('meter'):
                unit = float(u.get('meter'))
            a = asset.find(self.q('up_axis'))
            if a is not None and a.text:
                up = a.text.strip()
        root = Matrix.Diagonal((unit, unit, unit, 1.0))
        if up == 'Y_UP':
            root = Matrix.Rotation(math.radians(90), 4, 'X') @ root
        elif up == 'X_UP':
            root = Matrix.Rotation(math.radians(90), 4, 'Y') @ root
        scene = self.root.find(self.q('scene'))
        vs = None
        if scene is not None and scene.find(self.q('instance_visual_scene')) is not None:
            vs = self.ref(scene.find(self.q('instance_visual_scene')).get('url'))
        if vs is None:
            lib = self.root.find(self.q('library_visual_scenes'))
            vs = lib[0] if lib is not None and len(lib) else None
        if vs is not None:
            for n in vs.findall(self.q('node')):
                self.walk(n, root, collection)
        authors = []
        if asset is not None:
            for c in asset.findall(self.q('contributor')):
                a = c.find(self.q('author'))
                if a is not None and a.text and a.text.strip() not in authors:
                    authors.append(a.text.strip())
        self.stats.update({'unit_m': unit, 'up_axis': up, 'authors': authors})
        return self.stats


def import_collada(path, collection=None):
    """Reads `path` into `collection` (the scene's by default); returns what it read (geometries, instances,
    triangles, the unit, the up axis, the file's authors)."""
    collection = collection or bpy.context.scene.collection
    return _Reader(path).run(collection)
