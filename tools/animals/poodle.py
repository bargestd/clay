"""The poodle, in a puppy cut (curls left all over, as in Kobina's picture of 22 Dec 2026): 55d9e4, a small dog stood square with
drop ears, brought to a poodle's build: longer legs, a shorter back, a longer finer muzzle, a round topknot, full ears, a short
tail; all of it one skin, with its parts told apart as materials (skin: the muzzle's short hair, hair: the curls, dark: nose and
lips, eye) for the coat pack.py lays on. The source's space: ahead is -y, z up. Then extract.py, rig.py and the rest.
  blender -b --factory-startup -P tools/animals/poodle.py -- <dog.glb> <out.glb> [preview]"""
import bpy, bmesh, sys, math, numpy as np
from mathutils import Vector, noise, kdtree
q = sys.argv[sys.argv.index('--') + 1:]; f, glb = q[:2]; out = q[2] if len(q) > 2 else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=f)
G = {}   # body, ears, eyes: points (x, ahead, up) and faces
for o in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    c = np.array([o.matrix_world @ v.co for v in o.data.vertices]); G[o.name.split('_lamb')[0].split('_aiS')[0]] = (np.stack([c[:, 0], -c[:, 1], c[:, 2]], 1), [tuple(p.vertices) for p in o.data.polygons])
ss = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def shape(p, face=True):
    """the build: every part goes through this, so ears and eyes keep their places"""
    x, a, z = p.T.copy()
    m = ss(a, 0.070, 0.118) * ss(z, 0.655, 0.61) * (z > 0.54); a = a + 0.040 * m; x = x * (1 - 0.32 * m); z = z - 0.006 * m               # the muzzle
    up = ss(a, -0.30, -0.12) * ss(z, 0.46, 0.57); z = z + 0.045 * up; a = a + 0.012 * up                                                    # the neck
    back = np.clip((a + 0.46) / 0.30, 0, 1); a = a - 0.30 * 0.42 * back + 0.063                                                             # the back
    z = np.where(z < 0.30, 0.30 - (0.30 - z) * np.where(p[:, 1] > -0.33, 1.49, 1.42), z); low = ss(z, 0.27, 0.16); x = x * (1 - 0.05 * low); x = x * (1 - 0.10 * ss(z, 0.24, 0.34) * ss(z, 0.56, 0.44)); return np.stack([x, a, z], 1)
V, F, D, Q = [], [], [], []; n = 0
for k, (p, t) in G.items():
    if 'Sphere' in k or k == 'Recovered_Tool': continue      # (the ears' loose strands: ours are grown)
    ear = 'ear' in k; p = p.copy()
    if ear:
        c = p.mean(0); s = np.sign(c[0]); top = p[:, 2].max(); p = c + (p - c) * [1.35, 1.25, 1.0]; p[:, 2] = top - (top - p[:, 2]) * 1.12 - 0.004; p[:, 0] -= s * 0.004
    V.append(shape(p)); F += [tuple(i + n for i in q) for q in t]; Q.append(np.full(len(p), float(ear))); n += len(p)
src = np.concatenate(V); ear0 = np.concatenate(Q)
me = bpy.data.meshes.new('p'); me.from_pydata(np.stack([src[:, 0], -src[:, 1], src[:, 2]], 1).tolist(), [], F); bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.0002)
tail = [v for v in bm.verts if v.co.z > (0.500 if -v.co.y > -0.405 else 0.550) and -v.co.y > -0.425 and -v.co.y < -0.22]; bmesh.ops.delete(bm, geom=tail, context='VERTS'); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
for o in list(bpy.context.scene.objects): bpy.data.objects.remove(o)
o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
vx = o.modifiers.new('v', 'REMESH'); vx.mode = 'VOXEL'; vx.voxel_size = 0.0034; bpy.ops.object.modifier_apply(modifier='v'); me = o.data
def get(): b = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', b); b = b.reshape(-1, 3); return np.stack([b[:, 0], -b[:, 1], b[:, 2]], 1).astype('f8')
def put(p): me.vertices.foreach_set('co', np.stack([p[:, 0], -p[:, 1], p[:, 2]], 1).astype('f4').reshape(-1)); me.update()
def nrm(): b = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('normal', b); b = b.reshape(-1, 3); return np.stack([b[:, 0], -b[:, 1], b[:, 2]], 1).astype('f8')
P = get(); print('SKIN', len(P), P.min(0).round(3), P.max(0).round(3))
eyes = [shape(p) for k, (p, t) in G.items() if 'Sphere' in k]; E = [e.mean(0) for e in eyes]; E = np.array([[-1, 1, 1], [1, 1, 1]]) * np.mean([np.abs(e * [1, 0, 0]) + e * [0, 1, 1] for e in E], 0); print('EYES', E.round(4))
ea, ez = E[0][1], E[0][2]
kd = kdtree.KDTree(len(src)); [kd.insert(Vector(p), i) for i, p in enumerate(src)]; kd.balance(); isear = np.array([ear0[kd.find(Vector(p))[1]] for p in P])
near = np.min([np.linalg.norm(P - e, axis=1) for e in E], 0); x, a, z = P.T
# the face's short hair: the muzzle and round the eyes; all the rest is curls
face = (a > ea - 0.004) & (z < ez + 0.021) & (z > ez - 0.075) & (np.abs(x) < 0.052); f0 = face.astype('f8')
e = np.array([tuple(q.vertices) for q in me.edges]); dg = np.bincount(e.ravel(), minlength=len(P))
def smooth(v, k):
    for _ in range(k): w = np.zeros_like(v); np.add.at(w, e[:, 0], v[e[:, 1]]); np.add.at(w, e[:, 1], v[e[:, 0]]); v = 0.4 * v + 0.6 * w / dg.reshape((-1,) + (1,) * (v.ndim - 1))
    return v
f0 = smooth(f0, 8); isear = smooth(isear, 6); N0 = nrm(); cave = smooth(((smooth(P, 5) - P) * N0).sum(1), 1); N = smooth(N0, 6); N /= np.linalg.norm(N, axis=1, keepdims=True)
tip = shape(np.array([[0, 0.114, 0.606]]))[0]; dark = (f0 > 0.6) & (cave > 0.00016) & (z < tip[2] - 0.004) & (a > ea + 0.018) & (near > 0.022); print('LIPS', int(dark.sum()), 'nose', tip.round(3))
# the coat's depth: the topknot a ball over the brow, the ears full, the legs' woolly columns, the tail a puff
hc = np.array([0, ea - 0.062, ez + 0.012]); d = P - hc; knot = ss(z, ez - 0.030, ez + 0.050) * (1 - 0.7 * ss(a, ea - 0.030, ea) * ss(z, ez + 0.044, ez + 0.026)) * ss(np.linalg.norm(d * [1, 1, 1], axis=1), 0.17, 0.12)
R = np.linalg.norm(d * [0.98, 0.95, 0.90], axis=1); ball = np.clip(0.104 - R, 0, 0.06) * knot; P += d / np.linalg.norm(d, axis=1, keepdims=True) * ball[:, None]
leg = ss(z, 0.26, 0.16) * ss(z, 0.035 + P[:, 2].min(), 0.075 + P[:, 2].min()); puff = ss(z, 0.53, 0.57) * (a < -0.33); chest = ss(z, 0.24, 0.32) * ss(z, 0.55, 0.45); grow = 0.004 + 0.009 * leg + 0.017 * puff + 0.006 * chest + 0.009 * isear
P += N * (grow * (1 - f0))[:, None]; put(P); P = np.where((f0 < 0.5)[:, None], smooth(get(), 9), smooth(get(), 1)); put(P); N = nrm()
for v in np.flatnonzero(f0 < 0.7):   # the curls' clumps that show in the outline
    p = Vector(P[v]); g = 0.45 - noise.voronoi(p * 52)[0][0]; h = 0.45 - noise.voronoi(p * 95 + Vector((7, 3, 1)))[0][0]; P[v] += N[v] * (0.0062 * g + 0.0026 * h) * (1 - f0[v])
put(P); me.materials.clear()
for m in ('skin', 'hair', 'dark', 'eye'): me.materials.append(bpy.data.materials.new(m))
for p in me.polygons: v = list(p.vertices); p.material_index = 2 if dark[v].sum() * 2 > len(v) else 0 if f0[v].mean() > 0.5 else 1; p.use_smooth = True
for s in E:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=0.0150, location=(s[0] * 1.03, -(s[1] + 0.0035), s[2])); b = bpy.context.object; bpy.ops.object.shade_smooth()
    for m in ('skin', 'hair', 'dark', 'eye'): b.data.materials.append(bpy.data.materials[m])
    for p in b.data.polygons: p.material_index = 3
    b.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1, location=(0, -tip[1] + 0.003, tip[2] + 0.002)); b = bpy.context.object; b.scale = (0.0150, 0.0105, 0.0112); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); bpy.ops.object.shade_smooth()   # the nose
for m in ('skin', 'hair', 'dark', 'eye'): b.data.materials.append(bpy.data.materials[m])
for p in b.data.polygons: p.material_index = 2
b.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.join()
o.data.uv_layers.new(name='u') if not o.data.uv_layers else None
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.export_scene.gltf(filepath=glb, use_selection=True, export_format='GLB'); print('POODLE', len(o.data.vertices), 'dark', int(dark.sum()))
if not out: sys.exit()
for m, c in (('skin', (.85, .8, .75, 1)), ('hair', (.95, .95, .95, 1)), ('dark', (.06, .06, .06, 1)), ('eye', (.03, .02, .02, 1))): bpy.data.materials[m].diffuse_color = c
s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; s.display.shading.light = 'STUDIO'; s.display.shading.show_cavity = True; s.display.shading.color_type = 'MATERIAL'
cd = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', cd); s.collection.objects.link(cam); s.camera = cam; cd.type = 'ORTHO'; cd.clip_end = 50; cd.ortho_scale = .85; s.render.resolution_x = s.render.resolution_y = 700; c = Vector((0, .14, .40))
for n, d, k in (('side', (-1, 0, 0), .85), ('front', (0, -1, 0), .85), ('q', (-.7, -.7, .3), .85), ('face', (-.5, -1, .1), .36)):
    if n == 'face': c = Vector((0, -E[0][1], E[0][2]))
    cd.ortho_scale = k; d = Vector(d).normalized(); cam.location = c + d * 5; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{out}_{n}.png'; bpy.ops.render.render(write_still=True)
