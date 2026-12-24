"""The AC units' middle level (src/render/acUnits.ts): each of Kobina's two AC models made lighter by his remesher
(tools/houses/acremesh runs it on the body without its fans, as his editor's Remesh tab does in triangles), its look
baked from his textures onto new UVs. Needs tools/houses/acunits.py and actex.py run first. Out:

  public/textures/acmid.bin         "ACM2", u32 models; per model u32 vertices, u32 indices; then per model float32
                                    position xyz, normal xyz, uv, and u16 indices (padded to 4 bytes)
  public/textures/acmid_albedo.ktx2, acmid_normal.ktx2, acmid_orm.ktx2   a layer a model, SIZE px

  uv run --no-project --with pillow --with numpy python tools/houses/acmid.py
"""
import json, struct, subprocess
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DIR = ROOT / 'pipeline/cache/acunits'
OUT = ROOT / 'public/textures'
BASISU = ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu'
# triangles wanted, by model: past 25 m the home unit is under 40 px across at 1080p, a few hundred triangles carry
# its outline and the fan's ring
MODELS = [('home', 180), ('ind', 240)]
SIZE = 256

for p in DIR.glob('*.png'):
    a = np.array(Image.open(p).convert('RGBA'))
    (DIR / (p.stem + '.rgba')).write_bytes(a.tobytes())
subprocess.run(['cargo', 'build', '--release', '--manifest-path', str(ROOT / 'tools/houses/acremesh/Cargo.toml')], check=True, capture_output=True)
exe = ROOT / 'tools/houses/acremesh/target/release/acremesh'

blob_head, blob_body = bytearray(), bytearray()
files = {'albedo': [], 'normal': [], 'orm': []}
for name, tris in MODELS:
    r = subprocess.run([str(exe), str(DIR), name, str(tris), str(SIZE)], check=True, capture_output=True, text=True)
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
    blob_head += struct.pack('<II', nv, ni)
    v = np.zeros((nv, 8), np.float32)
    v[:, 0:3] = pos.reshape(-1, 3); v[:, 3:6] = nrm.reshape(-1, 3); v[:, 6:8] = uv.reshape(-1, 2)
    blob_body += v.tobytes() + idx.astype(np.uint16).tobytes()
    while len(blob_body) % 4: blob_body += b'\0'
    for k in ('color', 'normal', 'orm'):
        a = np.frombuffer((DIR / f'{name}_mid_{k}.rgba').read_bytes(), np.uint8).reshape(SIZE, SIZE, 4)
        f = DIR / f'{name}_mid_{k}.png'
        Image.fromarray(a if k == 'color' else a[:, :, :3].copy()).save(f)
        files['albedo' if k == 'color' else k].append(str(f))
(OUT / 'acmid.bin').write_bytes(b'ACM2' + struct.pack('<I', len(MODELS)) + bytes(blob_head) + bytes(blob_body))
print(f"acmid.bin: {(OUT / 'acmid.bin').stat().st_size} bytes")
for name, fs in files.items():
    enc = ['-uastc', '-uastc_level', '2', '-uastc_rdo_l', '3.0', '-ktx2_zstandard_level', '18', '-linear', '-normal_map'] if name == 'normal' \
        else ['-q', '255', '-comp_level', '2'] + (['-srgb'] if name == 'albedo' else ['-linear'])
    out = OUT / f'acmid_{name}.ktx2'
    subprocess.run([str(BASISU), '-ktx2', *enc, '-mipmap', '-tex_array', *fs, '-output_file', str(out)], check=True, stdout=subprocess.DEVNULL)
    print(f'{out.name}: {out.stat().st_size // 1024} KB')
