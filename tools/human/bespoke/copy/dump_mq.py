# The Blender model's mannequin (its Mannequin_COL mesh) as arrays, for reg.py: its vertices, triangles and edges.
#   blender -b <wip.blend> --python dump_mq.py -- <out.npz> (copy.mjs runs it)
import bpy, numpy as np, sys
out = sys.argv[sys.argv.index('--') + 1]
mo = bpy.data.objects['Mannequin_COL'].data
P = np.array([v.co[:] for v in mo.vertices]); F = []
for p in mo.polygons:
    f = list(p.vertices)
    for i in range(1, len(f) - 1): F.append([f[0], f[i], f[i + 1]])
E = np.array([e.vertices[:] for e in mo.edges])
np.savez(out, V=P, T=np.array(F), E=E)
print('ok', P.shape, len(F))
