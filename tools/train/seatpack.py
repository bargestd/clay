"""Kobina's two seats as the train reads them (wasm/accra-train saloon.rs, src/rail/pesaSaloon.ts): each at the lowest count of tools/models/stepdown.mjs that
still looks like the source from where it is seen (docs/worklog/train-session.md), in one file, their pictures in one sheet.
  public/textures/seats.bin       "SEA1", then of each of the six meshes (bench near, middle, far; single near, middle, far) its corners and indices (u32 x 2);
                                  then a mesh after another: places (3 x i16, 0.1 mm), normals (3 x i8), uvs (2 x u16), indices (u16). x ahead of the sitter
                                  from the back's own back, y up from the floor, z to their right
  public/textures/seats_color.ktx2    colour, and how rough;  seats_normal.ktx2  the source's own shape, and in blue how much is metal;  _half: for Low and Medium
  pipeline/.venv/bin/python tools/train/seatpack.py <folder of the steps>"""
import struct, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
ROOT = Path(__file__).resolve().parents[2]; WORK = Path(sys.argv[1]).resolve(); OUT = ROOT / 'public'
# (step, its picture's side, its corner in the sheet, how deep it is made: a train's seat is less deep than this one, and a bay is 1.82 m)
MESHES = [('bench_1000', 1024, 0, 0), ('bench_450', 512, 0, 1024), ('bench_240', 256, 1024, 1024), ('bus_1400', 1024, 1024, 0), ('bus_600', 512, 512, 1024), ('bus_300', 256, 1280, 1024)]
W, H, DEEP = 2048, 1536, 0.88
col = np.zeros((H, W, 4), np.uint8); col[...] = (60, 62, 66, 140); nrm = np.zeros((H, W, 3), np.uint8); nrm[...] = (128, 128, 0)
head, body = b'SEA1', b''
for name, side, x0, y0 in MESHES:
    b = (WORK / f'{name}.bin').read_bytes(); assert b[:4] == b'ACM1'; nv, ni = struct.unpack_from('<II', b, 4)
    f = np.frombuffer(b, '<f4', nv * 8, 12); p, n, t = f[:nv * 3].reshape(-1, 3).copy(), f[nv * 3:nv * 6].reshape(-1, 3).copy(), f[nv * 6:].reshape(-1, 2); i = np.frombuffer(b, '<u4', ni, 12 + nv * 32)
    if name.startswith('bus'): p, n = (np.stack([a[:, 2], a[:, 1], -a[:, 0]], 1) for a in (p, n))      # (it came facing z)
    else: p[:, 0] *= DEEP; n[:, 0] /= DEEP
    p[:, 0] -= p[:, 0].min(); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
    c, m, o = (np.frombuffer((WORK / f'{name}_{k}.rgba').read_bytes(), np.uint8).reshape(side, side, 4) for k in ('color', 'normal', 'orm'))
    s = np.s_[y0:y0 + side, x0:x0 + side]
    col[s] = np.dstack([c[..., :3], o[..., 1]]); nrm[s] = np.dstack([m[..., :2], o[..., 2]])
    uv = np.clip(np.round((np.array([x0, y0]) + t * side) / np.array([W, H]) * 65535), 0, 65535)
    head += struct.pack('<II', nv, ni); body += np.round(p * 1e4).astype('<i2').tobytes() + np.round(n * 127).astype('i1').tobytes() + uv.astype('<u2').tobytes() + i.astype('<u2').tobytes()
    print(name, nv, ni // 3, p.min(0).round(3), p.max(0).round(3))
(OUT / 'textures/seats.bin').write_bytes(head + body); print('seats.bin', len(head + body))
for tag, k in (('', 1), ('_half', 2)):
    for kind, a, flags in (('color', col, ['-srgb']), ('normal', nrm, ['-linear'])):
        im = Image.fromarray(a); png = WORK / f'seats_{kind}{tag}.png'
        # (each channel made smaller on its own: the fourth is no veil over the others)
        if k > 1: im = Image.merge(im.mode, [q.resize((W // k, H // k), Image.BOX) for q in im.split()])
        im.save(png); out = OUT / f'textures/seats_{kind}{tag}.ktx2'
        subprocess.run([ROOT / 'pipeline/cache/tools/basis_universal/bin/basisu', '-ktx2', '-mipmap', '-uastc', '-uastc_level', '2', '-uastc_rdo_l', '1.5', *flags, '-output_file', out, png], check=True, stdout=subprocess.DEVNULL); print(out.name, out.stat().st_size)
