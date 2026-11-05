"""Train a network for one of the street mind's decisions (wasm/accra-sim/src/mind.rs) to do what the rules did.

    cd pipeline && uv run python ../tools/npc/mind_train.py /tmp/held.f32 /tmp/held_net.f32 [epochs]

Reads the records examples/mindnet.rs wrote (decision, slot, N_IN inputs, N_OUT outputs, float32 each), fits the
network the sim evaluates (N_IN -> N_HID -> N_HID -> N_OUT, ReLU between, a linear output) by mean squared error with
Adam, and writes its weights in the order mind.rs reads them (W1 row by row, b1, W2, b2, W3, b3). This is the first
step of the slot: a network that copies the rules, which can then be trained further on what the traffic does.
"""
import sys

import numpy as np

N_IN, N_OUT, N_HID = 12, 4, 32
REC_W = 2 + N_IN + N_OUT


def main() -> None:
    src, dst = sys.argv[1], sys.argv[2]
    epochs = int(sys.argv[3]) if len(sys.argv) > 3 else 40
    rec = np.fromfile(src, dtype="<f4").reshape(-1, REC_W)
    rec = rec[rec[:, 0] == 0]  # D_HELD
    x, y = rec[:, 2:2 + N_IN].astype(np.float64), rec[:, 2 + N_IN:].astype(np.float64)
    # (the same decision from the same inputs many times over: each distinct one once, so the rare ones count)
    xy = np.unique(np.round(np.hstack([x, y]), 4), axis=0)
    x, y = xy[:, :N_IN], xy[:, N_IN:]
    rng = np.random.default_rng(1)
    idx = rng.permutation(len(x))
    cut = int(len(x) * 0.9)
    tr, va = idx[:cut], idx[cut:]
    print(f"{len(rec)} decisions, {len(x)} distinct; training on {len(tr)}, checking on {len(va)}")

    def init(o, i):
        return rng.normal(0, np.sqrt(2.0 / i), (o, i)), np.zeros(o)

    p = [*init(N_HID, N_IN), *init(N_HID, N_HID), *init(N_OUT, N_HID)]
    m = [np.zeros_like(a) for a in p]
    v = [np.zeros_like(a) for a in p]

    def forward(xb):
        z1 = xb @ p[0].T + p[1]
        h1 = np.maximum(z1, 0)
        z2 = h1 @ p[2].T + p[3]
        h2 = np.maximum(z2, 0)
        return z1, h1, z2, h2, h2 @ p[4].T + p[5]

    def agree(xb, yb):
        out = forward(xb)[-1]
        horn = np.clip(np.round(out[:, 0]), 0, 3) == np.round(yb[:, 0])
        rnd = (out[:, 1] > 0.5) == (yb[:, 1] > 0.5)
        return float(np.mean(horn & rnd))

    lr, b1, b2, t = 2e-3, 0.9, 0.999, 0
    for ep in range(epochs):
        order = rng.permutation(tr)
        for s in range(0, len(order), 512):
            bi = order[s:s + 512]
            xb, yb = x[bi], y[bi]
            z1, h1, z2, h2, out = forward(xb)
            g = 2 * (out - yb) / len(bi)
            grads = [None] * 6
            grads[4], grads[5] = g.T @ h2, g.sum(0)
            g2 = (g @ p[4]) * (z2 > 0)
            grads[2], grads[3] = g2.T @ h1, g2.sum(0)
            g1 = (g2 @ p[2]) * (z1 > 0)
            grads[0], grads[1] = g1.T @ xb, g1.sum(0)
            t += 1
            for k in range(6):
                m[k] = b1 * m[k] + (1 - b1) * grads[k]
                v[k] = b2 * v[k] + (1 - b2) * grads[k] ** 2
                p[k] -= lr * (m[k] / (1 - b1 ** t)) / (np.sqrt(v[k] / (1 - b2 ** t)) + 1e-8)
        if ep % 10 == 9 or ep == epochs - 1:
            loss = float(np.mean((forward(x[va])[-1] - y[va]) ** 2))
            print(f"epoch {ep + 1}: held-out loss {loss:.4f}, same choice as the rules {agree(x[va], y[va]) * 100:.1f}%")
    w = np.concatenate([a.ravel() for a in p]).astype("<f4")
    assert len(w) == N_HID * N_IN + N_HID + N_HID * N_HID + N_HID + N_OUT * N_HID + N_OUT
    w.tofile(dst)
    print(f"{len(w)} weights written to {dst}")


if __name__ == "__main__":
    main()
