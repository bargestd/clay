"""The satellite dishes' middle level (src/render/aerials.ts): each of Kobina's dish models made lighter by his remesher
(the houses session's tools/houses/acremesh, used as it is: his wasm/remesh-core, decimate with creases kept, new UVs,
the look baked), the head and the bracket apart so the middle level turns its head as the near one does. Needs
tools/aerials/dishes.py and dishtex.py run first. The posts and the mesh dish's surface are not remeshed: dishes.py
makes them (dishes.bin's middle extras), reading this array's steel and paint layers. Out:

  public/textures/dishmid.bin      "DSM1", u32 parts; per part u32 model (dishes.bin's order: white, blue, mesh), u32
                                   flags (1: the head), u32 layer, u32 vertices, u32 indices; then per part float32
                                   position xyz, normal xyz, uv, u16 indices (padded to 4 bytes)
  public/textures/dishmid_albedo.ktx2, dishmid_normal.ktx2, dishmid_orm.ktx2   a layer a part (SIZE px), then the
                                   near array's bracket steel (5) and the mesh dish's paint (6)

  uv run --no-project --with pillow --with numpy python tools/aerials/dishmid.py
"""
import json, struct, subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/aerials'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
# part, model, flags, triangles wanted: past 25 m a 60 cm dish is under 45 px across at 1080p
PARTS = [('white_head', 0, 1, 320), ('white_mount', 0, 0, 90), ('blue_head', 1, 1, 420), ('blue_mount', 1, 0, 90), ('mesh_frame', 2, 0, 700)]
SIZE = 256

subprocess.run(['nice', '-n', '19', 'cargo', 'build', '-j', '4', '--release', '--manifest-path', str(ROOT / 'tools/houses/acremesh/Cargo.toml')], check=True, capture_output=True)
exe = ROOT / 'tools/houses/acremesh/target/release/acremesh'

head, body = bytearray(), bytearray()
files = {'albedo': [], 'normal': [], 'orm': []}
for k, (name, model, flags, tris) in enumerate(PARTS):
    r = subprocess.run(['nice', '-n', '19', str(exe), str(DIR), name, str(tris), str(SIZE)], check=True, capture_output=True, text=True)
    info = json.loads(r.stdout.strip().splitlines()[-1])
    d, u, b = info['decimate'], info['unwrap'], info['bake']
    print(f"{name}: {info['source']['triangles']} -> {d['faces']} triangles, deviation mean {d['deviation']:.4f} most {d['deviationMax']:.4f} of its size, "
          f"{u['charts']} charts, atlas fill {u['fill']:.2f}, baked {b['coverage']:.3f} covered")
    m = (DIR / f'{name}_mid.bin').read_bytes()
    assert m[:4] == b'ACM1'
    nv, ni = struct.unpack('<II', m[4:12])
    o = 12
    pos = np.frombuffer(m, np.float32, nv * 3, o); o += nv * 12
    nrm = np.frombuffer(m, np.float32, nv * 3, o); o += nv * 12
    uv = np.frombuffer(m, np.float32, nv * 2, o); o += nv * 8
    idx = np.frombuffer(m, np.uint32, ni, o)
    assert nv < 65536
    head += struct.pack('<5I', model, flags, k, nv, ni)
    v = np.zeros((nv, 8), np.float32)
    v[:, 0:3] = pos.reshape(-1, 3); v[:, 3:6] = nrm.reshape(-1, 3); v[:, 6:8] = uv.reshape(-1, 2)
    body += v.tobytes() + idx.astype(np.uint16).tobytes()
    while len(body) % 4: body += b'\0'
    for kk in ('color', 'normal', 'orm'):
        a = np.frombuffer((DIR / f'{name}_mid_{kk}.rgba').read_bytes(), np.uint8).reshape(SIZE, SIZE, 4)
        f = DIR / f'{name}_mid_{kk}.png'
        Image.fromarray(a if kk == 'color' else a[:, :, :3].copy()).save(f)
        files['albedo' if kk == 'color' else kk].append(str(f))
# the extras' layers: the near array's bracket steel and the mesh dish's paint, at this size
for src in (4, 9):
    for name in ('albedo', 'normal', 'orm'):
        f = DIR / f'mid_{name}{src}.png'
        Image.open(DIR / f'{name}{src}.png').resize((SIZE, SIZE), Image.LANCZOS).save(f)
        files[name].append(str(f))
(OUT / 'dishmid.bin').write_bytes(b'DSM1' + struct.pack('<I', len(PARTS)) + bytes(head) + bytes(body))
print(f"dishmid.bin: {(OUT / 'dishmid.bin').stat().st_size} bytes")
for name, fs in files.items():
    enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'] if name == 'normal' \
        else ['-q', '255', '-comp_level', '2'] + (['-srgb'] if name == 'albedo' else ['-linear'])
    out = OUT / f'dishmid_{name}.ktx2'
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *fs, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{out.name}: {out.stat().st_size // 1024} KB')
