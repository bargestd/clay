"""Kobina's potted monstera ("Monstera Deliciosa Potted Mid-Century plant" by Giora, CC BY 4.0), after his remesher (tools/models/source.py --only= a part at a time: leaves, stems, stand, pot; then
tools/models/keepuv.mjs, which keeps its maker's places in the picture: a leaf's splits are in the picture alone), for the terminal: one mesh and one picture, two levels.
   uv run --no-project --with numpy --with pillow python tools/airport/monsterapack.py pipeline/cache/airport/monstera public/models/airport
out: monstera.bin 'MON1', levels, then a level: corners, indices, places (f32 x3), normals (i8 x4), uvs (u16 x2), indices (u16); monstera.ktx2 2048 x 1024: the leaves to the left, the pot and its
stand upper right, the stems under them"""
import struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
D, OUT = Path(sys.argv[1]), Path(sys.argv[2]); ROOT = Path(__file__).resolve().parents[2]
AT = {'leaves': (0, 0, 1024, 1024), 'stand': (1024, 0, 1024, 768), 'pot': (1024, 0, 1024, 768), 'stems': (1024, 768, 1024, 256)}; EDGE = 8
LEVELS = [{'leaves': 1300, 'stems': 1000, 'stand': 140, 'pot': 320}, {'leaves': 600, 'stems': 640, 'stand': 100, 'pot': 150}]
sheet = Image.new('RGBA', (2048, 1024))
for name, i in (('leaves', 3), ('stand', 6), ('stems', 0)):
    x, y, w, h = AT[name]; im = Image.open(D / f'potted_{i}.png').convert('RGBA'); small = im.resize((w - 2 * EDGE, h - 2 * EDGE), Image.LANCZOS) if name != 'leaves' else Image.merge('RGBA', [c.resize((w - 2 * EDGE, h - 2 * EDGE), Image.LANCZOS) for c in im.split()])
    a = np.pad(np.asarray(small), ((EDGE, EDGE), (EDGE, EDGE), (0, 0)), mode='edge'); sheet.paste(Image.fromarray(a), (x, y))
sheet.save(D / 'sheet.png'); subprocess.run([ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu', '-ktx2', '-mipmap', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', '-srgb', '-output_file', OUT / 'monstera.ktx2', D / 'sheet.png'], check=True, stdout=subprocess.DEVNULL)
out = [b'MON1', struct.pack('<I', len(LEVELS))]
for level in LEVELS:
    P, N, U, I, n0 = [], [], [], [], 0
    for name, c in level.items():
        b = (D / f'{name}_own{c}.bin').read_bytes(); n, k = struct.unpack('<II', b[4:12]); p = np.frombuffer(b, '<f4', n * 3, 12).reshape(-1, 3).copy(); p[:, 1] += 0.5218; x, y, w, h = AT[name]; uv = np.frombuffer(b, '<f4', n * 2, 12 + n * 24).reshape(-1, 2).clip(0, 1)
        P.append(p); N.append(np.frombuffer(b, '<f4', n * 3, 12 + n * 12).reshape(-1, 3)); U.append(np.stack([(x + EDGE + uv[:, 0] * (w - 2 * EDGE)) / 2048, (y + EDGE + uv[:, 1] * (h - 2 * EDGE)) / 1024], 1)); I.append(np.frombuffer(b, '<u4', k, 12 + n * 32) + n0); n0 += n
    P, N, U, I = np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(I)
    nn = np.zeros((n0, 4), np.int8); nn[:, :3] = np.round(N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9) * 127); idx = I.astype('<u2').tobytes()
    out += [struct.pack('<II', n0, len(I)), P.astype('<f4').tobytes(), nn.tobytes(), np.round(U * 65535).astype('<u2').tobytes(), idx, b'\0' * (-len(idx) % 4)]; print(len(I) // 3, 'triangles', n0, 'corners', P.min(0).round(3), P.max(0).round(3))
(OUT / 'monstera.bin').write_bytes(b''.join(out)); print((OUT / 'monstera.bin').stat().st_size, (OUT / 'monstera.ktx2').stat().st_size, 'bytes')
