"""The crowd's archetype variants and the identity row's basis (PROMPT §11.2, ADR-0002, ADR-0014), from the population
tools/human/archetypes.mjs bakes. Run by it:

  cluster  per sex and age band, each person's `scale` and `build` fitted out against the cell's mean (what Clay's
           people shader already varies: the rest scaled about the feet, bodyShape's girth), then k-means on what is
           left; VARIANTS in all, one a cell and the rest where a second variant takes out the most. Each variant's DNA
           is its members' mean. Out: .cache/human/archetypes-cluster.json.
  basis    each member against its variant's bake, scale and build fitted out; the residual split into the body's and
           the face's by the head bone's weight; their principal components (uncentred: the row adds to the variant),
           fitted on 80% of the members and measured on the other 20% for k = 0..8; then fitted on all. Out: the pack's
           archetypes.json and identity.bin, docs/adam/phase-10/identity-k.json, identity-k.png and
           identity-faces.png.

identity.bin (little-endian): "HIDR", u16 version 1, u16 variants, u16 levels (near, middle), u16 kmax; per level u32
its vertex count; then per variant, per level, per component (archetypes.json `order`): float16 x, y, z per vertex in
the level's own vertex order (metres, the street rest, before skinning and before `build`).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from picture import render, sheet  # noqa: E402

CACHE = ROOT / ".cache/human"
PACK = ROOT / "public/data/v1/npc/human"
DOCS = ROOT / "docs/adam/phase-10"
# today's people bodies: 8 built and 2 Sketchfab (PROMPT §11.2: the variants replace them, one draw each per level, so
# none is added)
VARIANTS = 10
BANDS = [("child", 5, 12), ("teen", 13, 17), ("adult", 18, 44), ("older", 45, 200)]
NAMES = {("f", "child"): "girl", ("m", "child"): "boy", ("f", "teen"): "teen girl", ("m", "teen"): "teen boy",
         ("f", "adult"): "woman", ("m", "adult"): "man", ("f", "older"): "older woman", ("m", "older"): "older man"}
KMAX = 8
ORDER = ["body1", "body2", "face1", "face2", "body3", "body4", "face3", "face4"]
HEAD = 4
BUILD = (-0.2, 0.3)  # bodyShape's d: Clay's build, in its 0.01 steps


def read(path: Path):
    b = path.read_bytes()
    n = int.from_bytes(b[:4], "little")
    h = json.loads(b[4:4 + n])
    types = {"Int16Array": np.int16, "Float32Array": np.float32, "Uint32Array": np.uint32, "Uint8Array": np.uint8}
    a = {k: np.frombuffer(b, types[v["type"]], v["length"], 4 + n + v["offset"]) for k, v in h["arrays"].items()}
    a["pos"] = a["pos"].reshape(h["members"], h["vertices"], 3).astype(np.float32) * np.float32(h["quantum"])
    return h, a


def groups(skin_i: np.ndarray, skin_w: np.ndarray) -> dict[str, np.ndarray]:
    """bodyShape's bone groups' weights per vertex (the 48-bone street skin with the fingers folded to the hands, as
    the people shader's lSIh does), and the head bone's"""
    b = skin_i.reshape(-1, 4).astype(int)
    w = skin_w.reshape(-1, 4).astype(np.float64)
    b = np.where((b >= 18) & (b <= 32), 7, np.where(b >= 33, 10, b))
    g = lambda m: (w * m).sum(1)
    return {"T": g(b <= 2), "N": g(b == 3), "A": g((b >= 5) & (b <= 10)), "L": g(np.isin(b, [11, 12, 14, 15])),
            "F": g(np.isin(b, [13, 16])), "head": g(b == HEAD)}


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def shape_slopes(p: np.ndarray, g: dict) -> tuple[np.ndarray, np.ndarray]:
    """Clay's bodyShape (src/npc/bodyShape.ts) is linear in its d on each side of 0: shape(p, d) = p + d G, G for d >= 0
    and for d < 0 (the belly only grows). Returns (G+, G-)."""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    sx = np.where(x < 0, -1.0, 1.0)
    bz = z + 0.005
    belly = np.exp(-((y - 1.04) / 0.13) ** 2)
    kl = smoothstep(0.12, 0.65, y)
    out = []
    for pos in (True, False):
        c = np.where(bz > 0, 1 + 1.4 * belly * (1.0 if pos else 0.0), 0.6)
        t = np.stack([x, 0 * y, bz * c], 1)
        n = np.stack([0.6 * x, 0 * y, 0.6 * z], 1)
        a = np.stack([sx * 0.16 + 0.45 * (x - sx * 0.2), 0 * y, 0.45 * z], 1)
        l_ = np.stack([sx * 0.075 + 0.85 * kl * (x - sx * 0.097), 0 * y, 0.85 * kl * z], 1)
        f = np.stack([sx * 0.075, 0 * y, 0 * z], 1)
        out.append(t * g["T"][:, None] + n * g["N"][:, None] + a * g["A"][:, None] + l_ * g["L"][:, None] + f * g["F"][:, None])
    return out[0], out[1]


def fit(M: np.ndarray, A: np.ndarray, G: tuple[np.ndarray, np.ndarray]) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """each member's scale s and build d against A (M ~ s (A + d G)), d in Clay's 0.01 steps; the residuals"""
    n = len(M)
    a, gp, gm = A.reshape(-1), G[0].reshape(-1), G[1].reshape(-1)
    S, D = np.zeros(n), np.zeros(n)
    R = np.empty_like(M)
    for i in range(n):
        m = M[i].reshape(-1)
        best = None
        for g in (gp, gm):
            X = np.stack([a, g], 1)
            u, v = np.linalg.lstsq(X, m, rcond=None)[0]
            d = float(np.clip(np.round(v / u / 0.01) * 0.01, *BUILD))
            if (g is gp) != (d >= 0) and abs(d) > 1e-9:
                d = 0.0
            b = a + d * (gp if d >= 0 else gm)
            s = float(b @ m / (b @ b))
            e = float(((m - s * b) ** 2).sum())
            if best is None or e < best[0]:
                best = (e, s, d, b)
        _, S[i], D[i], b = best
        R[i] = (M[i].reshape(-1) - S[i] * b).reshape(-1, 3)
    return S, D, R


def joint(Vb: np.ndarray, Vf: np.ndarray) -> np.ndarray:
    """the body's and the face's components in ORDER's interleaving (two body, two face, two body, ...), made
    orthonormal together in that order (they overlap at the neck, where the head bone's weight is between 0 and 1): so a
    row's first k coefficients are the least-squares fit with the first k components, for every k (the runtime's k,
    the middle level's 2 body ones)"""
    seq, ib, jf = [], 0, 0
    while ib < len(Vb) or jf < len(Vf):
        for _ in range(2):
            if ib < len(Vb):
                seq.append(Vb[ib]); ib += 1
        for _ in range(2):
            if jf < len(Vf):
                seq.append(Vf[jf]); jf += 1
    Q, Rr = np.linalg.qr(np.stack(seq).T)
    return (Q * np.sign(np.diag(Rr))[None, :]).T


def kmeans(Z: np.ndarray, k: int, seed: int, restarts: int = 8, iters: int = 60) -> tuple[np.ndarray, float]:
    rng = np.random.default_rng(seed)
    best = (None, np.inf)
    for _ in range(restarts):
        c = [Z[rng.integers(len(Z))]]
        while len(c) < k:  # k-means++
            d2 = np.min([((Z - x) ** 2).sum(1) for x in c], 0)
            c.append(Z[rng.choice(len(Z), p=d2 / d2.sum())])
        C = np.array(c)
        for _ in range(iters):
            lab = np.argmin(((Z[:, None] - C[None]) ** 2).sum(2), 1)
            C2 = np.array([Z[lab == j].mean(0) if (lab == j).any() else C[j] for j in range(k)])
            if np.allclose(C2, C):
                break
            C = C2
        sse = float(((Z - C[lab]) ** 2).sum())
        if sse < best[1]:
            best = (lab, sse)
    return best


def mean_dna(dnas: list[dict]) -> dict:
    n = len(dnas)
    avg = lambda f: round(float(np.mean([f(d) for d in dnas])), 3)
    body = {k: avg(lambda d, k=k: d["body"][k]) for k in ("age", "sex", "height", "weight", "muscle", "bodyFat")}
    pw: dict[str, float] = {}
    for d in dnas:
        for p in d["face"]["presetBlend"]:
            pw[p["presetId"]] = pw.get(p["presetId"], 0.0) + p["weight"] / n
    regions: dict[str, dict[str, float]] = {}
    for d in dnas:
        for r, ps in d["face"]["regionBlends"].items():
            for p in ps:
                regions.setdefault(r, {})[p["presetId"]] = regions.setdefault(r, {}).get(p["presetId"], 0.0) + p["weight"] / n
    blend = [{"presetId": k, "weight": round(v, 3)} for k, v in sorted(pw.items()) if v >= 0.01]
    rb = {r: [{"presetId": k, "weight": round(v, 3)} for k, v in sorted(ps.items()) if v >= 0.02] for r, ps in sorted(regions.items())}
    return {"schemaVersion": 1, "body": {**body, "proportions": {}, "regionalShape": {}},
            "face": {"presetBlend": blend, "regionBlends": {r: v for r, v in rb.items() if v}, "sculpt": {}, "asymmetry": 0}}


def cells(dnas: list[dict]):
    for sx in ("f", "m"):
        for band, lo, hi in BANDS:
            idx = [i for i, d in enumerate(dnas) if (d["body"]["sex"] >= 0.5) == (sx == "m") and lo <= d["body"]["age"] < hi + 1]
            yield sx, band, lo, hi, np.array(idx)


def cluster() -> None:
    pop = json.loads((CACHE / "population.json").read_text())
    dnas = pop["dnas"]
    h, a = read(CACHE / "population.bin")
    g = groups(a["skinI"], a["skinW"])
    plan = []
    for sx, band, lo, hi, idx in cells(dnas):
        X = a["pos"][idx]
        mean = X.mean(0)
        _, _, R = fit(X, mean, shape_slopes(mean, g))
        F = R.reshape(len(idx), -1).astype(np.float64)
        U, s, _ = np.linalg.svd(F - F.mean(0), full_matrices=False)
        Z = U[:, :24] * s[:24]
        tries = {k: kmeans(Z, k, seed=17 + k) for k in (1, 2, 3)}
        plan.append({"sx": sx, "band": band, "ages": [lo, hi], "idx": idx, "tries": tries, "k": 1})
        print(f"  {NAMES[(sx, band)]:12s} {len(idx):4d} members; residual SSE by k: " +
              ", ".join(f"{k}: {t[1]:.1f}" for k, t in tries.items()))
    for _ in range(VARIANTS - len(plan)):
        gain = [c["tries"][c["k"]][1] - c["tries"][c["k"] + 1][1] if c["k"] < 3 else -1 for c in plan]
        plan[int(np.argmax(gain))]["k"] += 1
    variants = []
    for c in plan:
        lab = c["tries"][c["k"]][0]
        for j in range(c["k"]):
            members = c["idx"][lab == j].tolist()
            base = NAMES[(c["sx"], c["band"])].replace(" ", "-")
            variants.append({"id": f"{base}-{j + 1}" if c["k"] > 1 else base, "sex": c["sx"], "band": c["band"], "ages": c["ages"],
                             "weight": round(len(members) / len(dnas), 4), "members": members, "dna": mean_dna([dnas[i] for i in members])})
    (CACHE / "archetypes-cluster.json").write_text(json.dumps({"variants": variants}))
    print("variants: " + ", ".join(f"{v['id']} ({len(v['members'])})" for v in variants))


def basis() -> None:
    pop = json.loads((CACHE / "population.json").read_text())
    cl = json.loads((CACHE / "archetypes-cluster.json").read_text())["variants"]
    h, a = read(CACHE / "population.bin")
    _, b = read(CACHE / "archetypes.bin")
    g = groups(a["skinI"], a["skinW"])
    head = g["head"]
    near, middle = a["nearIdx"].astype(int), a["middleIdx"].astype(int)
    is_head = head > 0.5
    rng = np.random.default_rng(23)
    errs = {}  # (kb, kf) -> list of per-member per-vertex errors at near (metres)
    stats, comps, out_variants = [], [], []

    def project(R, Vb, Vf, kb, kf):
        """what each member's best row (least squares, as the runtime's row is fitted) reconstructs"""
        if not kb and not kf:
            return np.zeros_like(R)
        Q = joint(Vb[:kb], Vf[:kf])
        X = R.reshape(len(R), -1).astype(np.float64)
        return ((X @ Q.T) @ Q).reshape(R.shape)

    for j, v in enumerate(cl):
        A = b["pos"][j]
        idx = np.array(v["members"])
        M = a["pos"][idx]
        G = shape_slopes(A, g)
        S, D, R = fit(M, A, G)
        n = len(idx)
        perm = rng.permutation(n)
        tr, te = perm[: int(0.8 * n)], perm[int(0.8 * n):]

        def pcs(R, w):
            X = (R * w[None, :, None]).reshape(len(R), -1).astype(np.float64)
            return np.linalg.svd(X, full_matrices=False)[2][:KMAX]

        Vb, Vf = pcs(R[tr], 1 - head), pcs(R[tr], head)
        for kb in range(0, KMAX + 1):
            for kf in range(0, KMAX + 1):
                if kb != kf and kb and kf:
                    continue
                E = np.linalg.norm(R[te] - project(R[te], Vb, Vf, kb, kf), axis=2)
                errs.setdefault((kb, kf), []).append(E)
        # and with nothing taken out: the variant alone, as the far level draws a person (scale only)
        errs.setdefault(("variant", 0), []).append(np.linalg.norm(M[te] - A[None], axis=2))
        # the final basis, on every member: 4 body and 4 face components in ORDER's order, and each member's row
        Vb, Vf = pcs(R, 1 - head), pcs(R, head)
        basis8 = joint(Vb[:KMAX // 2], Vf[:KMAX // 2]).reshape(KMAX, -1, 3)
        rows = np.einsum("nvc,kvc->nk", R.astype(np.float64), basis8)
        comps.append(basis8)
        out_variants.append({
            "id": v["id"], "sex": v["sex"], "band": v["band"], "ages": v["ages"], "weight": v["weight"], "members": n, "dna": v["dna"],
            "scale": {"mean": round(float(S.mean()), 4), "sd": round(float(S.std()), 4)},
            "build": {"mean": round(float(D.mean()), 3), "sd": round(float(D.std()), 3), "min": round(float(D.min()), 2), "max": round(float(D.max()), 2)},
            "row": {"mean": [round(float(x), 5) for x in rows.mean(0)], "sd": [round(float(x), 5) for x in rows.std(0)],
                    "cov": [[round(float(x), 7) for x in r] for r in np.cov(rows.T)]},
        })
        print(f"  {v['id']:14s} {n:4d} members, scale {S.mean():.3f} ± {S.std():.3f}, build {D.mean():+.3f} ± {D.std():.3f}")

    def summary(E, where):
        e = np.concatenate([x[:, where].reshape(-1) for x in E]) * 1000
        return {"rmsMm": round(float(np.sqrt((e ** 2).mean())), 2), "p95Mm": round(float(np.percentile(e, 95)), 2), "maxMm": round(float(e.max()), 1)}

    def at(level):
        sel = np.zeros(len(head), bool)
        sel[level] = True
        return sel

    table = []
    for key, E in errs.items():
        row = {"k": key[0] + key[1] if key[0] != "variant" else None, "body": key[0], "face": key[1]} if key[0] != "variant" else {"k": None, "body": "variant alone", "face": 0}
        for name, lv in (("near", near), ("middle", middle)):
            sel = at(lv)
            row[name] = {"body": summary(E, sel & ~is_head), "head": summary(E, sel & is_head)}
        table.append(row)
    k_rows = {r["body"]: r for r in table if r["k"] is not None and r["face"] == 0}
    f_rows = {r["face"]: r for r in table if r["k"] is not None and r["body"] == 0}
    both = {r["body"]: r for r in table if r["k"] is not None and r["body"] == r["face"]}
    print("\nheld-out members, near level, p95 mm (body vertices | head vertices):")
    print("  variant alone: " + f"{[r for r in table if r['k'] is None][0]['near']['body']['p95Mm']:6.2f} | {[r for r in table if r['k'] is None][0]['near']['head']['p95Mm']:6.2f}")
    for k in range(0, KMAX + 1, 1):
        if k in both:
            print(f"  k = {2 * k} ({k} body + {k} face): {both[k]['near']['body']['p95Mm']:6.2f} | {both[k]['near']['head']['p95Mm']:6.2f}")

    # the pack
    nv = (len(near), len(middle))
    hdr = b"HIDR" + np.array([1, len(cl), 2, KMAX], "<u2").tobytes() + np.array(nv, "<u4").tobytes()
    body = b"".join(c[:, lv].astype("<f2").tobytes() for c in comps for lv in (near, middle))
    (PACK / "identity.bin").write_bytes(hdr + body)
    meta = {
        "version": 1, "tool": "tools/human/archetypes.mjs", "generated": pop.get("generated", ""),
        "distribution": "provisional: tools/human/archetypes.mjs PROVISIONAL, until Phase 11's", "seed": pop["seed"], "population": len(pop["dnas"]),
        "kmax": KMAX, "order": ORDER, "file": "identity.bin", "bytes": len(hdr) + len(body),
        "levels": {"near": {"vertices": nv[0]}, "middle": {"vertices": nv[1]}},
        "variants": out_variants,
    }
    (PACK / "archetypes.json").write_text(json.dumps(meta, indent=1) + "\n")
    DOCS.mkdir(parents=True, exist_ok=True)
    (DOCS / "identity-k.json").write_text(json.dumps({"members": len(pop["dnas"]), "heldOut": "20% of each variant's members", "table": table}, indent=1) + "\n")
    chart(k_rows, f_rows, both, [r for r in table if r["k"] is None][0])
    faces(a, b, cl, comps, g, head)
    print(f"\n{PACK / 'identity.bin'}: {meta['bytes']:,} bytes; {PACK / 'archetypes.json'}")


def chart(k_rows, f_rows, both, alone) -> None:
    W, H, pad = 860, 420, 60
    img = Image.new("RGB", (W, H), (255, 255, 255))
    d = ImageDraw.Draw(img)
    font = ImageFont.load_default()
    ymax = max(max(r["near"]["body"]["p95Mm"] for r in k_rows.values()), max(r["near"]["head"]["p95Mm"] for r in f_rows.values())) * 1.1
    X = lambda k: pad + (W - 2 * pad) * k / KMAX
    Y = lambda v: H - pad - (H - 2 * pad) * v / ymax
    for t in np.linspace(0, ymax, 6):
        d.line([(pad, Y(t)), (W - pad, Y(t))], fill=(232, 232, 232))
        d.text((8, Y(t) - 6), f"{t:.0f}", fill=(90, 90, 90), font=font)
    for k in range(KMAX + 1):
        d.text((X(k) - 3, H - pad + 6), str(k), fill=(90, 90, 90), font=font)
    lines = [("body vertices, body components", {k: r["near"]["body"]["p95Mm"] for k, r in k_rows.items()}, (40, 110, 180)),
             ("head vertices, face components", {k: r["near"]["head"]["p95Mm"] for k, r in f_rows.items()}, (200, 90, 40))]
    for name, pts, col in lines:
        ks = sorted(pts)
        d.line([(X(k), Y(pts[k])) for k in ks], fill=col, width=2)
        for k in ks:
            d.ellipse([X(k) - 3, Y(pts[k]) - 3, X(k) + 3, Y(pts[k]) + 3], fill=col)
    d.text((pad, 12), "The identity row: held-out members' p95 error at the near level (mm) by components, after the variant, scale and build",
           fill=(20, 20, 20), font=font)
    d.text((pad, 26), f"(the variant alone, scaled by nothing: body {alone['near']['body']['p95Mm']:.0f} mm, head {alone['near']['head']['p95Mm']:.0f} mm;"
           " ADR-0002's k = 4 is 2 body + 2 face)", fill=(90, 90, 90), font=font)
    for i, (name, _, col) in enumerate(lines):
        d.rectangle([W - 300, 34 + 16 * i, W - 290, 44 + 16 * i], fill=col)
        d.text((W - 284, 33 + 16 * i), name, fill=(40, 40, 40), font=font)
    d.text((W // 2 - 60, H - 24), "components of each kind", fill=(60, 60, 60), font=font)
    img.save(DOCS / "identity-k.png")


def faces(a, b, cl, comps, g, head) -> None:
    """six members' faces at the near level: the person, the variant with their scale and build, and with their row at
    k = 4 and k = 8 (the basis fitted on every member: the held-out measure is identity-k.json's)"""
    tris = a["nearTris"].reshape(-1, 3)
    pos = a["pos"]
    pick = []
    for j, v in enumerate(cl):
        if v["band"] in ("adult", "older", "teen") and len(pick) < 6:
            pick.append((j, v["members"][len(v["members"]) // 2]))
    imgs = []
    for j, m in pick:
        A, M = b["pos"][j], pos[m]
        S, D, R = fit(M[None], A, shape_slopes(A, g))
        base = S[0] * (A + D[0] * shape_slopes(A, g)[0 if D[0] >= 0 else 1])
        c = np.einsum("vc,kvc->k", R[0].astype(np.float64), comps[j])
        k4 = base + np.einsum("k,kvc->vc", c[:4], comps[j][:4])
        k8 = base + np.einsum("k,kvc->vc", c, comps[j])
        hv = head > 0.5
        lo, hi = M[hv].min(0), M[hv].max(0)
        f = [t for t in tris.tolist() if hv[t].all()]
        imgs.append(render(M, f, "34", 220, frame=(lo, hi), label=f"{cl[j]['id']}: the person"))
        for P, label in ((base, "variant, scale, build"), (k4, "+ row, k = 4"), (k8, "+ row, k = 8")):
            e = np.linalg.norm(P - M, axis=1)
            imgs.append(render(P, f, "34", 220, frame=(lo, hi), values=e / 0.01, label=f"{label}: p95 {np.percentile(e[hv], 95) * 1000:.1f} mm"))
    sheet(imgs, 4, "The identity row on members' faces at the near level; colour: distance from the person, 0 (blue) to 10 mm (red)"
          " (identity-k.json has the held-out measure)").save(DOCS / "identity-faces.png")


if __name__ == "__main__":
    {"cluster": cluster, "basis": basis}[sys.argv[1]]()
