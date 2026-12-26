"""Tileable gouache brush texture: R fine tooth, G broad overlapping strokes, B slow blotches"""

import numpy as np, cv2, os
from numba import njit
from scipy.ndimage import gaussian_filter as gf

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "tex")


@njit(cache=True)
def strokes(N, n, seed, ang, spread, lmin, lmax, wmin, wmax):
    np.random.seed(seed)
    C = np.full((N, N), 0.5, np.float32)
    for s in range(n):
        x = np.random.rand() * N
        y = np.random.rand() * N
        a = ang + (np.random.rand() - 0.5) * spread
        L = lmin + np.random.rand() * (lmax - lmin)
        W = wmin + np.random.rand() * (wmax - wmin)
        v = np.random.rand()
        bend = (np.random.rand() - 0.5) * 0.012
        nb = 64
        br = np.random.rand(nb).astype(np.float32)
        for i in range(1, nb):
            br[i] = br[i] * 0.55 + br[i - 1] * 0.45
        ca, sa = np.cos(a), np.sin(a)
        nL = int(L * 1.6)
        nW = int(W * 3.2)
        done = np.zeros((1, 1))
        for i in range(nL):
            t = i / nL
            l = (t - 0.5) * L
            env = min(1.0, t * 7) * min(1.0, (1 - t) * 3.2)
            for j in range(nW):
                u = j / nW
                w = (u - 0.5) * W
                e = 1 - abs(2 * u - 1) ** 6
                b = br[int(u * (nb - 1))]
                al = env * e * (0.35 + 0.65 * (b > t * 0.75 - 0.08))
                px = x + ca * l - sa * (w + bend * l * l)
                py = y + sa * l + ca * (w + bend * l * l)
                ix = int(px) % N
                iy = int(py) % N
                al *= 0.5
                C[iy, ix] = C[iy, ix] * (1 - al) + (v * 0.82 + b * 0.18) * al
    return C


N = 512


def norm(a):
    a = (a - a.mean()) / a.std()
    return np.clip(a * 0.19 + 0.5, 0, 1)


r = np.random.RandomState(2)
G = norm(gf(strokes(N, 2600, 5, 0.5, 1.5, 70, 170, 12, 30), 0.6, mode="wrap"))
g = r.randn(N, N)
R = norm(gf(g, 0.8, mode="wrap") * 0.6 + gf(r.randn(N, N), (0.6, 3.5), mode="wrap") * 1.4)
B = norm(
    gf(r.randn(N, N), 26, mode="wrap") / gf(r.randn(N, N), 26, mode="wrap").std()
    + 0.45 * gf(r.randn(N, N), 9, mode="wrap") / gf(r.randn(N, N), 9, mode="wrap").std()
)
im = np.stack([B, G, R], -1)
cv2.imwrite(os.path.join(OUT, "brush.png"), (im * 255).astype(np.uint8))
print("brush ok", [round(float(x.std()), 3) for x in (R, G, B)])
