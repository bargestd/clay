# The shrubs' far stand-ins (22 Dec 2026): a small picture of each kind's own model (public/veg/shrubs.bin, near level, in
# the painted atlas), seen from the side and from above, for where a shrub is a few pixels high (src/render/vegetation.ts
# farMaterial, Quality.shrubFarLeaves). Until then a far shrub was a shaded ball in its kind's green: solid where the
# plant is mostly gaps, and three to six times darker than its leaves with the sun behind it, so open ground filled with
# black balls past 60 to 130 m.
#   uv run --no-project --with pillow --with numpy python tools/veg/shrubfar.py [--sheet=out.jpg]
#       -> public/veg/shrub_far.webp (a strip of layers PX square, two a kind) and src/veg/shrubFar.gen.ts
import gzip, json, re, sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PX, OVER = 64, 6                                                # a picture's side, and how many times finer it is drawn
UP = (14.0, 52.0)                                               # degrees above level each picture is seen from
TYPES = {"u8": "u1", "i8": "i1", "u16": "<u2", "i16": "<i2", "u32": "<u4", "f32": "<f4"}
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, 1) ** (1 / 2.4) - 0.055)


def container(path):
    b = gzip.decompress(path.read_bytes())
    n = int(np.frombuffer(b, "<u4", 1, 4)[0])
    m = json.loads(b[8:8 + n])
    base = (8 + n + 7) // 8 * 8
    return m, {k: np.frombuffer(b, TYPES[v["dtype"]], v["count"], base + v["offset"]) for k, v in m["sections"].items()}


def atlas(name):
    a = np.asarray(Image.open(ROOT / "public/veg" / name).convert("RGBA")).astype(float) / 255
    return a.reshape(-1, a.shape[1], a.shape[1], 4)


def flowers():
    """each kind's first flower colour (src/veg/shrubs.ts LOOKS30), linear; none where it has no flowers"""
    src = (ROOT / "src/veg/shrubs.ts").read_text()
    rows = re.findall(r"\{ far: '#\w{6}'[^}]*\}", src[src.index("const LOOKS30"):])
    out = []
    for r in rows:
        f = re.search(r"flowers: (?:\['(#\w{6})'|(\w+))", r)
        h = f and (f.group(1) or re.search(r"const %s = \['(#\w{6})'" % f.group(2), src).group(1))
        out.append(lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) if h else None)
    return out


def draw(P, UV, X, lay, C, N, petal, eye, half):
    """the model seen level from the eye's way (a flat view, no depth to it): colour and cover, PX * OVER square"""
    n = PX * OVER
    d = np.array([0.0, np.sin(np.radians(eye)), np.cos(np.radians(eye))])               # towards the eye
    r, u = np.array([1.0, 0, 0]), np.array([0.0, np.cos(np.radians(eye)), -np.sin(np.radians(eye))])
    Q = np.stack([(P @ r / half + 1) * n / 2, (1 - P @ u / half) * n / 2, P @ d], -1)     # (triangles, 3, 3)
    z, out = np.full((n, n), -1e9), np.zeros((n, n, 5))          # colour, cover, and whether it is a petal
    size, nn = C.shape[1], N.shape[1]
    for q, uv, x, l in zip(Q, UV, X, lay):
        lo, hi = np.maximum(np.floor(q[:, :2].min(0)).astype(int), 0), np.minimum(np.ceil(q[:, :2].max(0)).astype(int) + 1, n)
        if (hi <= lo).any():
            continue
        gx, gy = np.meshgrid(np.arange(lo[0], hi[0]) + 0.5, np.arange(lo[1], hi[1]) + 0.5)
        a, b, c = q[:, :2]
        D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(D) < 1e-9:
            continue
        w0 = ((b[1] - c[1]) * (gx - c[0]) + (c[0] - b[0]) * (gy - c[1])) / D
        w1 = ((c[1] - a[1]) * (gx - c[0]) + (a[0] - c[0]) * (gy - c[1])) / D
        w = np.stack([w0, w1, 1 - w0 - w1], -1)
        zz = w @ q[:, 2]
        t = w @ uv
        i, j = ((1 - np.mod(t[..., 1], 1)) * size).astype(int) % size, (np.mod(t[..., 0], 1) * size).astype(int) % size
        tex = C[l, i, j]
        on = (w.min(-1) >= -1e-6) & (tex[..., 3] >= 0.5) & (zz > z[lo[1]:hi[1], lo[0]:hi[0]])
        if not on.any():
            continue
        col, f = lin(tex[..., :3]), np.zeros(on.shape)
        if petal is not None:
            f = (N[l, i * nn // size, j * nn // size, 3] <= 0.75).astype(float)
            col = np.where(f[..., None] > 0, petal * np.minimum(col @ [0.2126, 0.7152, 0.0722] * 1.45, 1.25)[..., None], col)
        v = w @ x                                                 # (how far out in the crown, how high)
        col = col * ((0.88 + 0.24 * v[..., 1]) * (0.3 + 0.7 * v[..., 0]))[..., None]
        zs, os = z[lo[1]:hi[1], lo[0]:hi[0]], out[lo[1]:hi[1], lo[0]:hi[0]]
        zs[on] = zz[on]
        os[on] = np.concatenate([col, np.ones(on.shape + (1,)), f[..., None]], -1)[on]
    return out


def raise_by(pics):
    """k: a picture's cover at mip level l is what is over 0.5 of its alpha times 1 + k l (the shader's test), so the plant
    keeps the cover it has close to as it gets smaller; the middle of what levels 2 to 4 ask"""
    ks = []
    for p in pics:
        a = p[..., 3].reshape(PX, OVER, PX, OVER).mean((1, 3))
        cover = a.mean()
        for l in (1, 2, 3, 4):
            a = a.reshape(a.shape[0] // 2, 2, -1, 2).mean((1, 3))
            if l > 1:
                n = max(1, round(cover * a.size))
                ks.append((0.5 / max(np.sort(a.ravel())[-n], 1e-3) - 1) / l)
    return float(np.clip(np.median(ks), 0, 4))


def main():
    m, S = container(ROOT / "public/veg/shrubs.bin")
    C, N, F = atlas("shrub_col.webp"), atlas("shrub_nrm.webp"), flowers()
    unit = m["unit"]
    strip, info = [], []
    for k, K in enumerate(m["kinds"][:32]):          # (the other shapes of a kind are drawn as it is, so far off)
        s = lambda part, w: S[f"{K['name']}_near_{part}"].reshape(-1, w)
        P, uv, x, I = s("pos", 4)[:, :3] / float(unit), s("uv", 2) / np.array([65535.0, 4096.0]), s("leaf", 4), s("idx", 3)
        P = P - [0, K["crown"]["centre"][1], 0]
        half = float(np.linalg.norm(P, axis=1).max())
        pics = [draw(P[I], uv[I], x[I][:, :, :3] / 255.0, x[I[:, 0], 3].astype(int), C, N, F[k], e, half) for e in UP]
        mean = sum(p[..., :3].sum((0, 1)) for p in pics) / sum(p[..., 3].sum() for p in pics)
        green = [p[..., 3] - p[..., 4] for p in pics]
        leaf = sum((p[..., :3] * g[..., None]).sum((0, 1)) for p, g in zip(pics, green)) / sum(g.sum() for g in green)
        for p in pics:
            q = p.reshape(PX, OVER, PX, OVER, 5).sum((1, 3))
            a = q[..., 3:4]
            col = np.where(a > 0, q[..., :3] / np.maximum(a, 1e-9), mean)      # (the gaps in the plant's own mean: no dark rim)
            strip.append(np.concatenate([srgb(col), a / OVER ** 2], -1))
        info.append((K["name"], half, leaf, [float(p[..., 3].mean()) for p in pics], raise_by(pics)))
        print(f"  {K['name']:15s} half {half:.2f} m  mean {np.round(srgb(mean) * 255).astype(int)}  covers {info[-1][3][0]:.2f} {info[-1][3][1]:.2f} of its square, raised {info[-1][4]:.2f} a level")
    im = Image.fromarray((np.concatenate(strip) * 255 + 0.5).astype("u1"), "RGBA")
    im.save(ROOT / "public/veg/shrub_far.webp", quality=88, alpha_quality=95, method=6, exact=True)
    (ROOT / "src/veg/shrubFar.gen.ts").write_text(
        "// Generated by tools/veg/shrubfar.py: how far each shrub kind's far picture reaches from the middle of its crown (m, at\n"
        "// scale 1), in the order of SHRUB_KINDS, two pictures a kind (seen from the side, and from above), how much their\n"
        "// alpha is raised a mip level (their cover kept), and their leaves' mean colour (linear). Do not edit by hand.\n"
        f"export const SHRUB_FAR_UP = {json.dumps(list(UP))} as const;\n"
        "export const SHRUB_FAR: readonly { half: number; raise: number; leaf: readonly [number, number, number] }[] = [\n"
        + "".join(f"  {{ half: {h:.3f}, raise: {k:.2f}, leaf: [{', '.join(f'{v:.4f}' for v in c)}] }},   // {n}\n" for n, h, c, _, k in info) + "];\n")
    print(f"shrub_far.webp {(ROOT / 'public/veg/shrub_far.webp').stat().st_size / 1024:.0f} kB, {len(strip)} pictures")
    for a in sys.argv[1:]:
        if a.startswith("--sheet="):
            G = [np.concatenate([(s[..., :3] * s[..., 3:] + (1 - s[..., 3:]) * 0.55) for s in strip[i:i + 16]], 1) for i in range(0, 64, 16)]
            Image.fromarray((np.concatenate(G) * 255).astype("u1")).resize((16 * PX * 2, 4 * PX * 2), 0).save(a[8:], quality=92)


main()
