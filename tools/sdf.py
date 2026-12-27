"""Tiny SDF modelling kit: smooth unions of simple solids, meshed with marching cubes,
then decimated and given normals, occlusion and bone weights."""

import numpy as np
from skimage import measure
import fast_simplification as fs

F = np.float32


def V(*a):
    return np.array(a, F)


def L(v):
    return np.sqrt((v * v).sum(-1))


def clamp(x, a, b):
    return np.minimum(np.maximum(x, a), b)


def sstep(a, b, x):
    t = clamp((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def rot(ax, deg):
    t = np.radians(deg)
    c, s = np.cos(t), np.sin(t)
    return np.array(
        {
            "x": [[1, 0, 0], [0, c, -s], [0, s, c]],
            "y": [[c, 0, s], [0, 1, 0], [-s, 0, c]],
            "z": [[c, -s, 0], [s, c, 0], [0, 0, 1]],
        }[ax],
        F,
    )


# --- solids -------------------------------------------------------------
def sph(c, r):
    c = V(*c)
    return lambda P: L(P - c) - r


def ell(c, r, R=None):
    c = V(*c)
    r = V(*r)

    def f(P):
        q = P - c
        if R is not None:
            q = q @ R
        k0 = L(q / r)
        k1 = L(q / (r * r))
        return k0 * (k0 - 1) / np.maximum(k1, 1e-6)

    return f


def cap(a, b, r1, r2=None):
    a = V(*a)
    b = V(*b)
    r2 = r1 if r2 is None else r2
    ba = b - a
    l2 = float((ba * ba).sum())

    def f(P):
        pa = P - a
        t = clamp((pa @ ba) / l2, 0, 1)
        return L(pa - t[..., None] * ba) - (r1 + (r2 - r1) * t)

    return f


def ecap(a, b, r1, r2, flat, dirv):
    """capsule squashed by `flat` along dirv"""
    a = V(*a)
    b = V(*b)
    ba = b - a
    l2 = float((ba * ba).sum())
    dv = V(*dirv)
    dv = dv / np.linalg.norm(dv)

    def f(P):
        pa = P - a
        t = clamp((pa @ ba) / l2, 0, 1)
        q = pa - t[..., None] * ba
        s = (q @ dv)[..., None]
        q = q + dv * s * (1 / flat - 1)
        return (L(q) - (r1 + (r2 - r1) * t)) * flat

    return f


def path(pts, rs):
    """tapered tube through points"""
    pts = [V(*p) for p in pts]

    def f(P):
        d = None
        for i in range(len(pts) - 1):
            e = cap(pts[i], pts[i + 1], rs[i], rs[i + 1])(P)
            d = e if d is None else np.minimum(d, e)
        return d

    return f


def curve(pts, rs, n=10):
    """Catmull-Rom tube"""
    p = np.array(pts, F)
    r = np.array(rs, F)
    m = len(p)
    p2 = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    r2 = np.concatenate([[r[0]], r, [r[-1]]])
    out = []
    ro = []
    for i in range(m - 1):
        a, b, c, d = p2[i : i + 4]
        ra, rb, rc, rd = r2[i : i + 4]
        for t in np.linspace(0, 1, n, endpoint=(i == m - 2)):
            t2, t3 = t * t, t**3
            out.append(
                0.5
                * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3)
            )
            ro.append(
                max(
                    1e-4,
                    0.5
                    * (
                        (2 * rb)
                        + (-ra + rc) * t
                        + (2 * ra - 5 * rb + 4 * rc - rd) * t2
                        + (-ra + 3 * rb - 3 * rc + rd) * t3
                    ),
                )
            )
    out = np.array(out, F)
    ro = np.array(ro, F)
    A = out[:-1]
    B = out[1:]

    def f(P):
        d = np.full(P.shape[0], 9e9, F)
        for i in range(len(A)):
            ba = B[i] - A[i]
            l2 = float((ba * ba).sum()) + 1e-12
            pa = P - A[i]
            t = clamp((pa @ ba) / l2, 0, 1)
            d = np.minimum(d, L(pa - t[..., None] * ba) - (ro[i] + (ro[i + 1] - ro[i]) * t))
        return d

    return f


def box(c, h, r=0.0, R=None):
    c = V(*c)
    h = V(*h) - r

    def f(P):
        q = P - c
        if R is not None:
            q = q @ R
        q = np.abs(q) - h
        return L(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r

    return f


def torus(c, R0, r, axis="y", sx=1, sz=1, M=None):
    c = V(*c)

    def f(P):
        q = P - c
        if M is not None:
            q = q @ M
        x, y, z = q[..., 0] / sx, q[..., 1], q[..., 2] / sz
        a = np.sqrt(x * x + z * z) - R0
        return (np.sqrt(a * a + y * y) - r) * min(1, sx, sz)

    return f


def loft(keys, n=2.0, k=0.01, lean=None):
    """elliptical sections by height: keys=[(y,rx,rz,cz),...]"""
    K = np.array(keys, F)
    ys = K[:, 0]
    from scipy.interpolate import PchipInterpolator as PI

    fx, fz, fc = PI(ys, K[:, 1]), PI(ys, K[:, 2]), PI(ys, K[:, 3])
    y0, y1 = float(ys[0]), float(ys[-1])

    def f(P):
        y = clamp(P[..., 1], y0, y1)
        rx = fx(y).astype(F)
        rz = fz(y).astype(F)
        cz = fc(y).astype(F)
        a = np.abs(P[..., 0]) / rx
        b = np.abs(P[..., 2] - cz) / rz
        d = ((a**n + b**n) ** (1 / n) - 1) * np.minimum(rx, rz)
        e = np.maximum(y0 - P[..., 1], P[..., 1] - y1)
        return smax(d, e, k)

    return f


# --- noise --------------------------------------------------------------
_rng = np.random.RandomState(7)
_perm = _rng.permutation(4096)
_val = _rng.rand(4096).astype(F) * 2 - 1


def noise(P):
    i = np.floor(P).astype(np.int64)
    f = (P - i).astype(F)
    u = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        return _val[(_perm[(_perm[(i[..., 0] + dx) & 4095] + i[..., 1] + dy) & 4095] + i[..., 2] + dz) & 4095]

    x, y, z = u[..., 0], u[..., 1], u[..., 2]
    a = h(0, 0, 0) * (1 - x) + h(1, 0, 0) * x
    b = h(0, 1, 0) * (1 - x) + h(1, 1, 0) * x
    c = h(0, 0, 1) * (1 - x) + h(1, 0, 1) * x
    d = h(0, 1, 1) * (1 - x) + h(1, 1, 1) * x
    return (a * (1 - y) + b * y) * (1 - z) + (c * (1 - y) + d * y) * z


def fbm(P, o=3):
    s = 0
    a = 1
    for _ in range(o):
        s = s + a * noise(P)
        P = P * 2.03 + 3.1
        a *= 0.5
    return s


# --- parts --------------------------------------------------------------
class Part:
    """prims: list of (fn, bone or weightfn, k, op)"""

    def __init__(s, name, mat, color, res, tris, disp=None, weights=None, sharp=0.014):
        s.name, s.mat, s.color, s.res, s.tris, s.disp, s.weights, s.sharp = (
            name,
            mat,
            color,
            res,
            tris,
            disp,
            weights,
            sharp,
        )
        s.prims = []

    def add(s, fn, bone, k=0.02):
        s.prims.append((fn, bone, k, 1))
        return s

    def sub(s, fn, k=0.01):
        s.prims.append((fn, None, k, -1))
        return s

    def clip(s, fn, k=0.01):
        s.prims.append((fn, None, k, 0))
        return s

    def sdf(s, P):
        d = None
        for fn, b, k, op in s.prims:
            e = fn(P).astype(F)
            if op == 1:
                d = e if d is None else smin(d, e, k)
            elif op == -1:
                d = smax(d, -e, k)
            else:
                d = smax(d, e, k)
        if s.disp is not None:
            d = d + s.disp(P).astype(F)
        return d

    def mesh(s, lo, hi):
        lo = V(*lo)
        hi = V(*hi)
        n = np.ceil((hi - lo) / s.res).astype(int) + 1
        # coarse pass, then only refine blocks near the surface
        B = 12
        nb = np.ceil((n - 1) / B).astype(int)
        G = np.full(tuple(nb * B + 1), 0.05, F)
        cx = [lo[i] + (np.arange(nb[i]) + 0.5) * B * s.res for i in range(3)]
        C = np.stack(np.meshgrid(*cx, indexing="ij"), -1).reshape(-1, 3).astype(F)
        dc = s.sdf(C)
        rad = B * s.res * 0.5 * 1.7321 * 1.6 + 0.006
        ids = np.nonzero(np.abs(dc) < rad)[0]
        far = np.nonzero(np.abs(dc) >= rad)[0]
        off = np.stack(np.meshgrid(*[np.arange(B + 1)] * 3, indexing="ij"), -1).reshape(-1, 3)
        for q in far:
            if dc[q] < 0:
                i, j, k = np.unravel_index(q, tuple(nb))
                G[i * B : i * B + B + 1, j * B : j * B + B + 1, k * B : k * B + B + 1] = -0.05
        for c0 in range(0, len(ids), 64):
            q = ids[c0 : c0 + 64]
            ijk = np.stack(np.unravel_index(q, tuple(nb)), -1)
            idx = (ijk[:, None, :] * B + off[None]).reshape(-1, 3)
            d = s.sdf((lo + idx * s.res).astype(F))
            G[idx[:, 0], idx[:, 1], idx[:, 2]] = d
        v, f, _, _ = measure.marching_cubes(G, 0.0)
        v = (lo + v * s.res).astype(F)
        f = f[:, ::-1].astype(np.int32)
        if len(f) > s.tris:
            v, f = fs.simplify(v, f, target_count=s.tris, agg=4)
        return np.asarray(v, F), np.asarray(f, np.int32)

    def normals(s, v, e=0.0012):
        g = np.stack(
            [
                s.sdf(v + V(e, 0, 0)) - s.sdf(v - V(e, 0, 0)),
                s.sdf(v + V(0, e, 0)) - s.sdf(v - V(0, e, 0)),
                s.sdf(v + V(0, 0, e)) - s.sdf(v - V(0, 0, e)),
            ],
            -1,
        )
        return g / np.maximum(L(g)[..., None], 1e-9)

    def skin(s, v, nb):
        W = np.zeros((len(v), nb), F)
        if s.weights is not None:
            return s.weights(v, W)
        for fn, b, k, op in s.prims:
            if op != 1 or b is None:
                continue
            w = np.exp(-np.maximum(fn(v), -0.004) / s.sharp)
            if callable(b):
                W += b(v) * w[:, None]
            else:
                W[:, b] += w
        return W


def orient(v, f, n):
    c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if ((c * n[f[:, 0]]).sum(-1) > 0).mean() < 0.5:
        f = f[:, ::-1]
    return f
