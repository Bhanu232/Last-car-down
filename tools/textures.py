"""Hand-painted surface tiles, built stroke by stroke. Output: site/tex/surfaces.jpg (vertical strip of 512px tiles, neutral grey = 1x)"""

import os
import tempfile
import numpy as np, cv2, os
from numba import njit
from scipy.ndimage import gaussian_filter as gf

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "tex")
N = 512


@njit(cache=True)
def stroke(C, x, y, a, L, W, v, al0, bend, seed, wrapx, wrapy, rough):
    """one bristle stroke, value v (3 channels) laid over C with wrap-around"""
    np.random.seed(seed)
    n = C.shape[0]
    nb = 48
    br = np.random.rand(nb)
    for i in range(1, nb):
        br[i] = br[i] * 0.6 + br[i - 1] * 0.4
    ca, sa = np.cos(a), np.sin(a)
    nL = max(2, int(L * 1.5))
    nW = max(2, int(W * 2.4))
    for i in range(nL):
        t = i / nL
        l = (t - 0.5) * L
        env = min(1.0, t * 9) * min(1.0, (1 - t) * 4)
        for j in range(nW):
            u = j / nW
            w = (u - 0.5) * W
            e = 1 - abs(2 * u - 1) ** 5
            b = br[int(u * (nb - 1))]
            k = al0 * env * e * ((1 - rough) + rough * (1.0 if b > t * 0.8 - 0.1 else 0.12)) * 0.55
            px = x + ca * l - sa * (w + bend * l * l)
            py = y + sa * l + ca * (w + bend * l * l)
            ix = int(np.floor(px))
            iy = int(np.floor(py))
            if wrapx:
                ix %= n
            elif ix < 0 or ix >= n:
                continue
            if wrapy:
                iy %= n
            elif iy < 0 or iy >= n:
                continue
            for c in range(3):
                C[iy, ix, c] = C[iy, ix, c] * (1 - k) + (v[c] + (b - 0.5) * 0.05) * k


r = np.random.RandomState(4)


def base(v=0.5):
    return np.full((N, N, 3), v, np.float32)


def hue(v, warm=0):
    return np.array([v * (1 + warm), v, v * (1 - warm)], np.float64)


def fill(C, n, ang, spr, L, W, v0, v1, al=0.9, rough=0.6, warm=0.05, bend=0.002):
    for i in range(n):
        stroke(
            C,
            r.rand() * N,
            r.rand() * N,
            ang + (r.rand() - 0.5) * spr,
            r.uniform(*L),
            r.uniform(*W),
            hue(r.uniform(v0, v1), r.uniform(-warm, warm)),
            al,
            r.uniform(-bend, bend),
            r.randint(1e9),
            True,
            True,
            rough,
        )


def norm(C, m=0.5):
    C = C - C.reshape(-1, 3).mean(0) + m
    return np.clip(C, 0.05, 0.95)


def plaster():
    C = base()
    fill(C, 900, 0.4, 2.4, (60, 170), (16, 40), 0.42, 0.58, warm=0.03)
    fill(C, 250, 0.9, 2.5, (20, 60), (6, 14), 0.40, 0.60, 0.5)
    return norm(C)


def boards(nb=4, horizontal=False, gap=0.16):
    """nb boards per tile, grain along x"""
    C = base()
    h = N // nb
    for b in range(nb):
        v = r.uniform(0.42, 0.58)
        wm = r.uniform(-0.05, 0.09)
        T = np.full((N, N, 3), v, np.float32)
        T[:] = hue(v, wm)
        for i in range(210):
            stroke(
                T,
                r.rand() * N,
                b * h + r.rand() * h,
                (r.rand() - 0.5) * 0.05,
                r.uniform(110, 380),
                r.uniform(2, 9),
                hue(v * r.uniform(0.80, 1.17), wm + r.uniform(-0.03, 0.04)),
                0.75,
                r.uniform(-0.0002, 0.0002),
                r.randint(1e9),
                True,
                True,
                0.75,
            )
        for k in range(r.randint(1, 3)):  # knots
            kx, ky = r.rand() * N, b * h + h * r.uniform(0.3, 0.7)
            for q in range(26):
                a = r.rand() * 6.28
                stroke(
                    T,
                    kx + np.cos(a) * r.uniform(1, 10) * 1.7,
                    ky + np.sin(a) * r.uniform(1, 6),
                    a + 1.57,
                    r.uniform(5, 16),
                    r.uniform(1.5, 3),
                    hue(v * r.uniform(0.5, 0.75), 0.1),
                    0.8,
                    0,
                    r.randint(1e9),
                    True,
                    True,
                    0.3,
                )
        C[b * h : (b + 1) * h] = T[b * h : (b + 1) * h]
        y0 = b * h
        C[y0 : y0 + 3] *= gap + 0.25
        C[y0 + 3 : y0 + 5] *= 0.80
        C[y0 + 5 : y0 + 8] *= 1.13
        C[(b + 1) * h - 3 : (b + 1) * h] *= 0.72
    return norm(C)


def grain():
    C = base()
    fill(C, 700, 0, 0.05, (140, 420), (2, 10), 0.38, 0.62, 0.8, 0.8, 0.05, 0.0002)
    for k in range(5):
        kx, ky = r.rand() * N, r.rand() * N
        for q in range(40):
            a = r.rand() * 6.28
            stroke(
                C,
                kx + np.cos(a) * r.uniform(1, 16) * 2,
                ky + np.sin(a) * r.uniform(1, 8),
                a + 1.57,
                r.uniform(6, 22),
                r.uniform(1.5, 3.5),
                hue(r.uniform(0.25, 0.4), 0.08),
                0.8,
                0,
                r.randint(1e9),
                True,
                True,
                0.3,
            )
    return norm(C)


def concrete():
    C = base()
    fill(C, 500, 0.1, 3.1, (50, 150), (20, 50), 0.42, 0.57, warm=0.025)
    for y in range(0, N, 64):
        C[y : y + 2] *= 0.80
        C[y + 2 : y + 4] *= 1.07
    g = gf(r.randn(N, N), 1.1, mode="wrap")
    C += (g / g.std() * 0.018)[..., None]
    pit = gf(r.randn(N, N), 1.6, mode="wrap")
    C[pit > pit.std() * 2.9] *= 0.68
    fill(C, 60, 1.57, 0.2, (90, 260), (5, 18), 0.34, 0.47, 0.35, 0.8, 0.02)
    return norm(C)


def snow():
    C = base(0.52)
    fill(C, 520, 0.3, 1.2, (60, 200), (16, 46), 0.46, 0.57, warm=-0.0, rough=0.5)
    C[..., 2] *= 1.02
    fill(C, 120, 0.3, 1.0, (20, 70), (3, 8), 0.54, 0.62, 0.6)
    return norm(C)


def metal():
    C = base()
    fill(C, 420, 1.57, 0.5, (60, 210), (14, 40), 0.45, 0.55, warm=0.02)
    fill(C, 160, 0.2, 3, (6, 30), (1.2, 2.6), 0.60, 0.80, 0.55, 0.9)
    for i in range(46):
        stroke(
            C,
            r.rand() * N,
            r.rand() * N,
            r.rand() * 3,
            r.uniform(5, 16),
            r.uniform(3, 8),
            hue(0.27, 0.22),
            0.85,
            0,
            r.randint(1e9),
            True,
            True,
            0.4,
        )
    fill(C, 40, 1.57, 0.1, (50, 170), (3, 8), 0.34, 0.42, 0.4, 0.9, 0.12)
    return norm(C)


def tarp():
    C = base()
    fill(C, 420, 0.8, 1.1, (60, 190), (14, 40), 0.42, 0.58, warm=0.03)
    y, x = np.mgrid[0:N, 0:N]
    w = np.sin(x * 2 * np.pi / 4) * np.sin(y * 2 * np.pi / 4) * 0.022
    return norm(C + w[..., None])


def rock():
    C = base()
    fill(C, 520, 0.9, 1.5, (30, 110), (16, 44), 0.28, 0.70, 0.95, 0.45, 0.04)
    fill(C, 260, 2.1, 0.8, (16, 60), (5, 14), 0.26, 0.74, 0.8, 0.5, 0.04)
    return norm(C)


def herring():
    """herringbone oak: 8 x 32 cells, tile covers 1.28 m"""
    C = base()
    B = 32
    L = 128
    img = np.zeros((N, N, 3), np.float32)
    bd = [boards(1) for _ in range(5)]
    bd = [b / np.maximum(b.reshape(-1, 3).mean(0), 0.1) for b in bd]

    def plank(x0, y0, hz):
        t = bd[r.randint(5)]
        o = r.randint(0, N - L)
        q = r.randint(20, N - B - 20)
        P = (
            t[q : q + B, o : o + L]
            * r.uniform(0.80, 1.20)
            * np.array([1 + r.uniform(-0.02, 0.05), 1, 1 - r.uniform(-0.02, 0.05)], np.float32)
            * 0.5
        )
        P = P.copy()
        P[:1] *= 0.35
        P[1:2] *= 0.8
        P[-1:] *= 0.5
        P[:, :1] *= 0.35
        P[:, -1:] *= 0.55
        P[2:3] *= 1.08
        if not hz:
            P = P.transpose(1, 0, 2)
        h, w = P.shape[:2]
        ys = (np.arange(h) + y0) % N
        xs = (np.arange(w) + x0) % N
        img[np.ix_(ys, xs)] = P

    n = L // B
    c = N // B
    for y in range(c):
        for x in range(c):
            if (x - y) % (2 * n) == 0:
                plank(x * B, y * B, True)
            if (y - x - 1) % (2 * n) == 0:
                plank(x * B, y * B, False)
    return norm(img)


def tiles():
    C = base()
    n = 8
    h = N // n
    for i in range(n):
        for j in range(n):
            v = r.uniform(0.44, 0.56)
            T = np.full((N, N, 3), 1, np.float32)
            C[i * h : (i + 1) * h, j * h : (j + 1) * h] = hue(v, r.uniform(-0.03, 0.03))
    fill(C, 500, 0.5, 3, (20, 70), (8, 22), 0.44, 0.56, 0.5, 0.6, 0.03)
    for i in range(n):
        C[i * h : i * h + 3] *= 0.70
        C[:, i * h : i * h + 3] *= 0.70
        C[i * h + 3 : i * h + 5] *= 1.08
    return norm(C)


def shingles():
    C = base()
    rows = 8
    h = N // rows
    for i in range(rows):
        x = -(i % 2) * 32
        while x < N:
            w = r.randint(48, 80)
            v = r.uniform(0.36, 0.62)
            xs = np.arange(x, min(x + w, N + 0))
            xs = xs[(xs >= 0)]
            if x + w > N:
                xs = np.arange(max(x, 0), N)
            if len(xs):
                C[i * h : (i + 1) * h, xs] = hue(v, r.uniform(-0.03, 0.06))
                C[i * h : (i + 1) * h, xs[:2]] *= 0.45
            x += w
    fill(C, 700, 1.57, 0.1, (20, 60), (2, 6), 0.36, 0.64, 0.45, 0.8, 0.05)
    for i in range(rows):
        C[(i + 1) * h - 5 : (i + 1) * h] *= 0.50
        C[i * h : i * h + 3] *= 1.12
    return norm(C)


L = [
    plaster(),
    boards(4),
    grain(),
    concrete(),
    snow(),
    metal(),
    tarp(),
    rock(),
    herring(),
    tiles(),
    shingles(),
    boards(8),
]
S = np.vstack(L)
cv2.imwrite(
    os.path.join(OUT, "surfaces.jpg"), (S[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 88]
)
print(S.shape, os.path.getsize(os.path.join(OUT, "surfaces.jpg")) // 1024, "KB")
g = [cv2.resize(x[..., ::-1], (256, 256), interpolation=cv2.INTER_AREA) for x in L]
cv2.imwrite(os.path.join(tempfile.gettempdir(), "surf.png"), (np.vstack([np.hstack(g[:6]), np.hstack(g[6:])]) * 255).astype(np.uint8))
