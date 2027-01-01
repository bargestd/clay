"""Kobina's aircraft boarding truck (from the drive, "Aircraft Boarding truck.zip"), after the remesher (tools/models/source.py, stepdown.mjs: the body at 1,689 triangles, the next step loses a lamp;
the stairs at 654, the next falls apart), for the terminal's apron: one mesh, one sheet, and what the remesher leaves out of it, from the model itself: the cab's six
panes, and the treads (each a closed box lying on the last: it drops half of every riser at any count).
   uv run --no-project --with numpy --with pillow python tools/airport/truckpack.py pipeline/cache/airport/truck public/models/airport
Its stairs are raised to the jumbo's door (`PLAT`, over the ground): the flight is drawn out upright about its head, so every tread stays level (wasm/accra-airport busway.rs walks the same).
out: truck.bin 'TRK1', then the painted mesh and the panes, each: corners, indices, places (f32 x3), normals (i8 x4), uvs (u16 x2), indices (u16); truck.ktx2 and truck_n.ktx2 2048 x 1024: the body left, the stairs right"""
import struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
D, OUT = Path(sys.argv[1]), Path(sys.argv[2]); ROOT = Path(__file__).resolve().parents[2]
STAIR = sys.argv[3] if len(sys.argv) > 3 else 'stair_700'
PLAT, WAS, FOOT, LOW = 5.47, 4.37, 0.50, 0.32
def stretch(p):
    s = (PLAT - LOW) / (WAS - FOOT); t = np.clip((p[:, 2] - 1.5) / 1.6, 0, 1); k = s + (1 - s) * t; p = p.copy(); p[:, 1] = PLAT + (p[:, 1] - WAS) * k; return p
def arms(p):
    # (its two lifting arms drawn out, along themselves, to the flight where that now is)
    p = p.copy(); p[(p[:, 1] > 2.6) & (p[:, 2] < 1.0)] += np.array([0, 0.926, -0.377], np.float32) * 0.51; return p
def read(name):
    b = (D / f'{name}.bin').read_bytes(); n, k = struct.unpack('<II', b[4:12]); f = lambda c, o: np.frombuffer(b, '<f4', n * c, 12 + n * o).reshape(-1, c).copy(); return f(3, 0), f(3, 12), f(2, 24), np.frombuffer(b, '<u4', k, 12 + n * 32).copy()
def write(p, n, u, i):
    nn = np.zeros((len(p), 4), np.int8); nn[:, :3] = np.round(n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9) * 127); x = i.astype('<u2').tobytes(); print(len(i) // 3, 'triangles', len(p), 'corners', p.min(0).round(3), p.max(0).round(3))
    return struct.pack('<II', len(p), len(i)) + p.astype('<f4').tobytes() + nn.tobytes() + np.round(u.clip(0, 1) * 65535).astype('<u2').tobytes() + x + b'\0' * (-len(x) % 4)
P, N, U, I, n0 = [], [], [], [], 0
def source(name):
    b = (D / f'{name}_src.bin').read_bytes(); n, k = struct.unpack('<II', b[4:12]); return np.frombuffer(b, '<f4', n * 3, 12).reshape(-1, 3), np.frombuffer(b, '<u4', k * 3, 12 + n * 20).reshape(-1, 3)
def treads(p, n, u, i):
    """the remeshed stair without its broken treads, and the model's own: front, top, back and underside of each box (its two ends are in the side walls)"""
    q, t = source('stair'); f = q[t]; x = f[..., 0]; f = f[(((abs(x + 0.70) < 0.015) | (abs(x - 0.73) < 0.015)).all(1) | ((abs(x + 0.762) < 0.01) | (abs(x - 0.788) < 0.01)).all(1)) & (np.ptp(x, 1) > 1) & (np.ptp(f[..., 2], 1) < 0.5) & (f[..., 2].max(1) < 3.4)]
    m = np.cross(f[:, 1] - f[:, 0], f[:, 2] - f[:, 0]); size = np.linalg.norm(m, axis=1, keepdims=True); f, m = f[size[:, 0] > 1e-6], (m / np.maximum(size, 1e-12))[size[:, 0] > 1e-6]
    # (seen from the side each of them is a line: a remeshed triangle that lies on those lines and runs across is one of the broken ones)
    s = f[:, :, 1:]; d = np.linalg.norm(s[:, :, None] - s[:, None], axis=-1).reshape(len(f), -1).argmax(1); a, c = s[np.arange(len(f)), d // 3], s[np.arange(len(f)), d % 3]
    tri = p[i.reshape(-1, 3)]; e = c - a; v = tri[:, :, None, 1:] - a; k = ((v * e).sum(-1) / np.maximum((e * e).sum(-1), 1e-12)).clip(0, 1); on = (np.linalg.norm(v - k[..., None] * e, axis=-1).min(-1) < 0.014).all(1); gone = on & (np.ptp(tri[..., 0], 1) > 0.3) & (tri[..., 0] > -0.80).all(1) & (tri[..., 0] < 0.82).all(1)
    j = i.reshape(-1, 3); near = j[gone]; print(int(gone.sum()), 'broken triangles out,', len(f), 'in'); i = j[~gone]; used, back = np.unique(i, return_inverse=True)
    flat = u[near].mean(1); area = np.linalg.norm(np.cross(p[near[:, 1]] - p[near[:, 0]], p[near[:, 2]] - p[near[:, 0]]), axis=1); at = flat[area.argmax()]  # (one plain place of the sheet: they are one colour)
    return np.concatenate([p[used], f.reshape(-1, 3)]), np.concatenate([n[used], np.repeat(m, 3, 0)]), np.concatenate([u[used], np.tile(at, (len(f) * 3, 1))]), np.concatenate([back.reshape(-1), len(used) + np.arange(len(f) * 3)])
for k, name in enumerate(('body_1700', STAIR)):
    p, n, u, i = read(name); p, n, u, i = treads(p, n, u, i) if k else (p, n, u, i); p = stretch(p) if k else arms(p); P.append(p); N.append(n); U.append(np.stack([(u[:, 0] + k) / 2, u[:, 1]], 1)); I.append(i + n0); n0 += len(p)
q, t = source('body'); t = t[[0, 1, 19866, 19867, 19868, 19869]]; g = q[t].reshape(-1, 3)
m = np.repeat(np.cross(q[t[:, 1]] - q[t[:, 0]], q[t[:, 2]] - q[t[:, 0]]), 3, 0)
OUT.mkdir(parents=True, exist_ok=True); (OUT / 'truck.bin').write_bytes(b'TRK1' + write(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I)) + write(g, m, np.zeros((len(g), 2)), np.arange(len(g))))
for kind, name, flags in (('color', 'truck', ['-uastc', '-srgb']), ('normal', 'truck_n', ['-uastc', '-linear', '-normal_map'])):
    s = Image.new('RGBA', (2048, 1024)); [s.paste(Image.frombytes('RGBA', (1024, 1024), (D / f'{f}_{kind}.rgba').read_bytes()), (1024 * j, 0)) for j, f in enumerate(('body_1700', STAIR))]; s.putalpha(255); s.save(D / f'{name}.png')
    subprocess.run([ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu', '-ktx2', '-mipmap', '-uastc_level', '2', '-uastc_rdo_l', '1.5', *flags, '-output_file', OUT / f'{name}.ktx2', D / f'{name}.png'], check=True, stdout=subprocess.DEVNULL); print(name, (OUT / f'{name}.ktx2').stat().st_size)
