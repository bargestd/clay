"""The check-in desk ("Check-in desk - Free 3D Model" by Horrd, Sketchfab, CC BY 4.0), after the remesher (tools/models/stepdown.mjs --steps=3200,2000,1300,850,550 --px=1024 --at=6), for the hall:
its picture is a handful of plain colours, so each triangle takes its colour and finish at its corners and no picture is sent at all.
   python tools/airport/deskpack.py pipeline/cache/airport/desk public/models/airport/desk.bin 2000 1300     (1,942 and 1,000 triangles: desk_steps.jpg; at 496 its front gives)
out: 'DSK1', u32 how many levels; a level: u32 corners, u32 indices, then f32 places, i8x4 normals, u8x4 colour and finish, u32 indices"""
import struct
import sys
from pathlib import Path
import numpy as np
D, OUT, COUNTS = Path(sys.argv[1]), Path(sys.argv[2]), [int(v) for v in sys.argv[3:]]
SATIN, CARPET, GLOSS, ANODISED, SCREEN, CLOTH = 15, 9, 7, 14, 10, 6
# where its belt is (its maker's picture says so: the band 0.5 to 0.78 of it), read off the source's own triangles
s = (D / 'desk_src.bin').read_bytes(); nv, nt = struct.unpack('<II', s[4:12]); SP = np.frombuffer(s, '<f4', nv * 3, 12).reshape(-1, 3); SU = np.frombuffer(s, '<f4', nv * 2, 12 + nv * 12).reshape(-1, 2); SI = np.frombuffer(s, '<u4', nt * 3, 12 + nv * 20).reshape(-1, 3)
v = SU[SI].mean(1)[:, 1] % 1.0; c = SP[SI][(v > 0.5) & (v < 0.78)].reshape(-1, 3); BELT = c.min(0) - 0.004, c.max(0) + 0.004; print('belt', BELT)
out = [b'DSK1', struct.pack('<I', len(COUNTS))]
for c in COUNTS:
    b = (D / f'desk_{c}.bin').read_bytes(); n, k = struct.unpack('<II', b[4:12]); o = 12
    P = np.frombuffer(b, '<f4', n * 3, o).reshape(-1, 3); o += n * 12; N = np.frombuffer(b, '<f4', n * 3, o).reshape(-1, 3); o += n * 12; U = np.frombuffer(b, '<f4', n * 2, o).reshape(-1, 2); o += n * 8; I = np.frombuffer(b, '<u4', k, o).reshape(-1, 3)
    im = np.frombuffer((D / f'desk_{c}_color.rgba').read_bytes(), np.uint8); side = int((len(im) / 4) ** 0.5); im = im.reshape(side, side, 4)[..., :3]
    orm = np.frombuffer((D / f'desk_{c}_orm.rgba').read_bytes(), np.uint8).reshape(side, side, 4)
    m = U[I].mean(1) % 1.0; x, y = (m[:, 0] * side).astype(int).clip(0, side - 1), (m[:, 1] * side).astype(int).clip(0, side - 1)
    # (the plain colour of the patch it lies in: the mean of a few places about it)
    col = np.mean([im[(y + a).clip(0, side - 1), (x + d).clip(0, side - 1)] for a, d in ((0, 0), (5, 3), (-4, 5), (3, -5), (-5, -4))], 0); met = orm[y, x, 2] / 255; lum = col.mean(1)
    fin = np.where(met > 0.5, SATIN, SATIN); at = P[I].mean(1); belt = (at >= BELT[0]).all(1) & (at <= BELT[1]).all(1) & (lum < 90); fin = np.where(belt, CLOTH, fin)
    navy = (col[:, 2] > col[:, 0] + 20) & (lum < 90) & ~belt; high = P[I].mean(1)[:, 1]
    col = np.where((navy & (high < 1.3))[:, None], [18, 40, 72], col)
    # where it stands: the desk's middle at nothing, its front looking along our y (three's -z), what the traveller's bag is put on beside it
    q = np.stack([-(P[:, 0] - 0.92), P[:, 1], -(P[:, 2] - 0.0)], 1); w = np.stack([-N[:, 0], N[:, 1], -N[:, 2]], 1)
    ids = I.reshape(-1); pos, nrm = q[ids], w[ids]; cf = np.repeat(np.concatenate([col, fin[:, None]], 1), 3, 0)
    key = np.concatenate([np.round(pos * 20000), np.round(nrm * 60), np.round(cf / 3)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1)
    nn = np.zeros((len(first), 4), np.int8); nn[:, :3] = np.clip(np.round(nrm[first] * 127), -127, 127)
    out += [struct.pack('<II', len(first), len(inv)), pos[first].astype('<f4').tobytes(), nn.tobytes(), cf[first].round().astype(np.uint8).tobytes(), inv.astype('<u4').tobytes()]
    print(c, len(inv) // 3, 'triangles', len(first), 'corners', q.min(0).round(2), q.max(0).round(2))
OUT.parent.mkdir(parents=True, exist_ok=True); OUT.write_bytes(b''.join(out)); print(OUT.stat().st_size, 'bytes')
