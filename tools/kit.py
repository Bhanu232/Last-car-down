"""Hand-built mesh kit: every piece carries colour, surface tile, texture coordinates and a light-map density."""

import numpy as np
from sdf import F, Part, orient
import sdf

rng = np.random.RandomState(12)
PLASTER, BOARDS, GRAIN, CONCRETE, SNOW, METAL, TARP, ROCK, HERRING, TILES, SHINGLE, BOARDS8 = range(12)
DECAL = 20
GLOW = 21
TILE = {0: 1.6, 1: 0.72, 2: 0.8, 3: 1.92, 4: 2.4, 5: 1.2, 6: 1.6, 7: 2.2, 8: 1.28, 9: 0.96, 10: 1.6, 11: 0.8}


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)], F)


def Rot(ax, d):
    return sdf.rot(ax, d).astype(np.float64)


class Mesh:
    def __init__(s):
        s.P = []
        s.N = []
        s.U = []
        s.C = []
        s.L = []
        s.G = []
        s.D = []
        s.T = []
        s.n = 0
        s.M = np.eye(3)
        s.o = np.zeros(3)
        s.col = []
        s.stack = []
        s.dens = 1.0

    def push(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1.0):
        s.stack.append((s.M, s.o))
        R = Rot("y", ry) @ Rot("x", rx) @ Rot("z", rz) * sc
        s.o = s.o + s.M @ np.array([x, y, z])
        s.M = s.M @ R
        return s

    def pop(s):
        s.M, s.o = s.stack.pop()

    def add(s, p, n, u, f, col, lay, gloss=0, dens=None):
        p = np.asarray(p, float)
        n = np.asarray(n, float)
        u = np.asarray(u, float)
        f = np.asarray(f, int)
        k = len(p)
        c = hexc(col) if isinstance(col, str) else np.asarray(col)
        q = p @ s.M.T + s.o
        m = n @ s.M.T
        m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
        s.P.append(q)
        s.N.append(m)
        s.U.append(u)
        s.C.append(np.broadcast_to(c, (k, 3)).copy())
        s.L.append(np.full(k, lay))
        s.G.append(np.full(k, gloss))
        s.D.append(np.full(k, s.dens if dens is None else dens))
        s.T.append(f + s.n)
        s.n += k

    def solid(s, x0, y0, z0, x1, y1, z1, kind="all"):
        c = np.array([[a, b, d] for a in (x0, x1) for b in (y0, y1) for d in (z0, z1)], float) @ s.M.T + s.o
        a, b = c.min(0), c.max(0)
        s.col.append([round(float(v), 3) for v in (*a, *b)] + [kind])

    # --- pieces
    def box(
        s,
        c,
        h,
        col,
        lay=PLASTER,
        grain=None,
        bev=0.006,
        jit=0.0,
        gloss=0,
        R=None,
        solid=None,
        vary=0.0,
        dens=None,
        skip=(),
    ):
        """c centre, h full size"""
        c = np.array(c, float)
        h = np.array(h, float) / 2
        b = min(bev, h.min() * 0.49)
        if isinstance(col, str):
            col = hexc(col)
        if vary:
            col = np.clip(col * (1 + rng.uniform(-vary, vary)), 0, 1)
        g = int(np.argmax(h)) if grain is None else "xyz".index(grain)
        tl = TILE.get(lay, 1.0)
        off = rng.rand(2) * (1 if lay in (GRAIN, PLASTER, METAL, CONCRETE, SNOW, ROCK, TARP) else 0)
        P = []
        N = []
        U = []
        Fc = []
        idx = {}
        for a in range(3):
            q, r = [i for i in range(3) if i != a]
            ua, va = (q, r) if (g == q or (g != r and h[q] >= h[r])) else (r, q)
            for sg in (1, -1):
                base = len(P)
                for i, (x, y) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1))):
                    p = np.zeros(3)
                    p[a] = sg * h[a]
                    p[q] = x * (h[q] - b)
                    p[r] = y * (h[r] - b)
                    n = np.zeros(3)
                    n[a] = sg
                    P.append(p)
                    N.append(n)
                    w = p + c if lay in (BOARDS, HERRING, TILES, SHINGLE, BOARDS8, CONCRETE) else p
                    U.append([w[ua] / tl + off[0], w[va] / tl + off[1]])
                    idx[(a, sg, x, y)] = base + i
                if (a, sg) in skip:
                    continue
                Fc += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
        P = np.array(P)
        N = np.array(N)
        if b > 0:
            for a in range(3):
                q, r = [i for i in range(3) if i != a]
                for t1 in (1, -1):
                    for t2 in (1, -1):

                        def vid(face, sgn, along):  # vertex of `face` at the edge shared by faces q and r
                            o = [i for i in range(3) if i != face]
                            k = {a: along, (r if face == q else q): (t2 if face == q else t1)}
                            return idx[(face, sgn, k[o[0]], k[o[1]])]

                        if (q, t1) in skip or (r, t2) in skip:
                            continue
                        v = [vid(q, t1, -1), vid(q, t1, 1), vid(r, t2, 1), vid(r, t2, -1)]
                        Fc += [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]
            for x in (1, -1):
                for y in (1, -1):
                    for z in (1, -1):
                        Fc.append([idx[(0, x, y, z)], idx[(1, y, x, z)], idx[(2, z, x, y)]])
        Fc = np.array(Fc)
        cr = np.cross(P[Fc[:, 1]] - P[Fc[:, 0]], P[Fc[:, 2]] - P[Fc[:, 0]])
        fl = (cr * N[Fc].sum(1)).sum(1) < 0
        Fc[fl] = Fc[fl][:, ::-1]
        if jit:
            P = P * (1 + rng.uniform(-jit, jit, 3) * 0.5)
            R = (
                Rot("y", rng.uniform(-1, 1) * jit * 30)
                @ Rot("x", rng.uniform(-1, 1) * jit * 14)
                @ Rot("z", rng.uniform(-1, 1) * jit * 14)
            ) @ (np.eye(3) if R is None else R)
        if R is not None:
            P = P @ R.T
            N = N @ R.T
        s.add(P + c, N, U, Fc, col, lay, gloss, dens)
        if solid:
            e = np.abs(R) @ h if R is not None else h
            s.solid(*(c - e), *(c + e), kind=solid if isinstance(solid, str) else "all")

    def cyl(s, a, b, r0, r1=None, col="#888", lay=METAL, n=14, caps=True, gloss=0, dens=None, bev=0.0):
        a = np.array(a, float)
        b = np.array(b, float)
        r1 = r0 if r1 is None else r1
        d = b - a
        L = np.linalg.norm(d)
        d /= L
        u = np.cross(d, [0, 0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0, 0])
        u /= np.linalg.norm(u)
        v = np.cross(d, u)
        t = np.arange(n + 1) / n * 2 * np.pi
        tl = TILE.get(lay, 1)
        ring = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
        sl = (r0 - r1) / L
        nn = ring + d * sl
        of = rng.rand()
        P = np.vstack([a + ring * r0, b + ring * r1])
        N = np.vstack([nn, nn])
        per = (
            max(1, round(2 * np.pi * max(r0, r1) / tl * 2) / 2)
            if lay != GRAIN
            else 2 * np.pi * max(r0, r1) / tl
        )
        U = np.vstack(
            [
                np.stack([np.zeros(n + 1) + of, t / (2 * np.pi) * per], 1),
                np.stack([np.zeros(n + 1) + L / tl + of, t / (2 * np.pi) * per], 1),
            ]
        )
        f = [[i, i + 1, n + 1 + i + 1] for i in range(n)] + [[i, n + 1 + i + 1, n + 1 + i] for i in range(n)]
        s.add(P, N, U, _fix(P, N, np.array(f)), col, lay, gloss, dens)
        if caps:
            for c, r, sg in ((a, r0, -1), (b, r1, 1)):
                if r < 1e-4:
                    continue
                P = np.vstack([c, c + ring[:-1] * r])
                N = np.tile(d * sg, (n + 1, 1))
                U = np.vstack([[0, 0], np.stack([np.cos(t[:-1]) * r / tl, np.sin(t[:-1]) * r / tl], 1)])
                f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
                s.add(P, N, U, _fix(P, N, f), col, lay, gloss, dens)

    def tube(s, pts, r, col="#888", lay=METAL, n=8, gloss=0, dens=None, caps=True):
        p = np.array(pts, float)
        m = len(p)
        T = np.gradient(p, axis=0)
        T /= np.linalg.norm(T, axis=1, keepdims=True)
        r = np.broadcast_to(np.asarray(r, float), (m,))
        u = np.cross(T[0], [0, 1.0, 0] if abs(T[0][1]) < 0.9 else [1.0, 0, 0])
        u /= np.linalg.norm(u)
        P = []
        N = []
        U = []
        t = np.arange(n + 1) / n * 2 * np.pi
        tl = TILE.get(lay, 1)
        L = 0
        for i in range(m):
            u = u - T[i] * (u @ T[i])
            u /= np.linalg.norm(u)
            v = np.cross(T[i], u)
            ring = np.cos(t)[:, None] * u + np.sin(t)[:, None] * v
            P.append(p[i] + ring * r[i])
            N.append(ring)
            L += 0 if i == 0 else np.linalg.norm(p[i] - p[i - 1])
            U.append(
                np.stack([np.full(n + 1, L / tl), t / (2 * np.pi) * max(0.25, 2 * np.pi * r[i] / tl)], 1)
            )
        P = np.vstack(P)
        N = np.vstack(N)
        U = np.vstack(U)
        f = []
        for i in range(m - 1):
            for j in range(n):
                a = i * (n + 1) + j
                b = a + n + 1
                f += [[a, a + 1, b + 1], [a, b + 1, b]]
        s.add(P, N, U, _fix(P, N, np.array(f)), col, lay, gloss, dens)

    def lathe(s, c, prof, col="#888", lay=METAL, n=20, gloss=0, axis="y", dens=None, sharp=35):
        """prof: [(r,h),...] bottom to top along axis"""
        pr = np.array(prof, float)
        t = np.arange(n + 1) / n * 2 * np.pi
        tl = TILE.get(lay, 1)
        seg = []
        L = 0
        for i in range(len(pr) - 1):
            d = pr[i + 1] - pr[i]
            l = np.linalg.norm(d)
            if l < 1e-6:
                continue
            seg.append((pr[i], pr[i + 1], np.array([d[1], -d[0]]) / l, L, L + l))
            L += l
        A = []
        for i, (p0, p1, nm, l0, l1) in enumerate(seg):
            n0 = nm.copy()
            n1 = nm.copy()
            if i > 0 and np.degrees(np.arccos(np.clip(nm @ seg[i - 1][2], -1, 1))) < sharp:
                n0 = nm + seg[i - 1][2]
            if i < len(seg) - 1 and np.degrees(np.arccos(np.clip(nm @ seg[i + 1][2], -1, 1))) < sharp:
                n1 = nm + seg[i + 1][2]
            A.append((p0, p1, n0 / np.linalg.norm(n0), n1 / np.linalg.norm(n1), l0, l1))
        P = []
        N = []
        U = []
        f = []
        Rm = {
            "y": np.eye(3),
            "z": np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float).T.T,
            "x": np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]], float),
        }[axis]
        k = 0
        for p0, p1, n0, n1, l0, l1 in A:
            for q, m, l in ((p0, n0, l0), (p1, n1, l1)):
                P.append(np.stack([np.cos(t) * q[0], np.full(n + 1, q[1]), np.sin(t) * q[0]], 1))
                N.append(np.stack([np.cos(t) * m[0], np.full(n + 1, m[1]), np.sin(t) * m[0]], 1))
                U.append(
                    np.stack(
                        [
                            t / (2 * np.pi) * max(0.5, round(2 * np.pi * pr[:, 0].max() / tl * 2) / 2),
                            np.full(n + 1, l / tl),
                        ],
                        1,
                    )
                )
            for j in range(n):
                a = k + j
                b = k + n + 1 + j
                f += [[a, a + 1, b + 1], [a, b + 1, b]]
            k += 2 * (n + 1)
        P = np.vstack(P)
        N = np.vstack(N)
        f = _fix(P, N, np.array(f))
        ar = np.linalg.norm(np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]), axis=1)
        f = f[ar > 1e-10]
        s.add(
            P @ Rm.T + np.array(c, float),
            N @ Rm.T,
            np.vstack(U),
            f if axis != "x" else f[:, ::-1],
            col,
            lay,
            gloss,
            dens,
        )

    def torus(s, c, R, r, col="#888", lay=METAL, n=28, m=9, axis="y", gloss=0, dens=None, arc=1.0):
        t = np.arange(n + 1) / n * 2 * np.pi * arc
        pts = np.stack([np.cos(t) * R, np.zeros(n + 1), np.sin(t) * R], 1)
        Rm = {"y": np.eye(3), "z": Rot("x", 90), "x": Rot("z", 90)}[axis]
        pts = pts @ Rm.T + np.array(c, float)
        q = np.arange(m + 1) / m * 2 * np.pi
        P = []
        N = []
        U = []
        f = []
        ax = Rm @ np.array([0, 1.0, 0])
        for i in range(n + 1):
            o = Rm @ np.array([np.cos(t[i]), 0, np.sin(t[i])])
            ring = np.cos(q)[:, None] * o + np.sin(q)[:, None] * ax
            P.append(pts[i] + ring * r)
            N.append(ring)
            U.append(np.stack([np.full(m + 1, t[i] * R / TILE.get(lay, 1)), q / 6.283 * 0.4], 1))
        for i in range(n):
            for j in range(m):
                a = i * (m + 1) + j
                b = a + m + 1
                f += [[a, a + 1, b + 1], [a, b + 1, b]]
        P = np.vstack(P)
        N = np.vstack(N)
        s.add(P, N, np.vstack(U), _fix(P, N, np.array(f)), col, lay, gloss, dens)

    def quad(s, p0, p1, p2, p3, col, lay=PLASTER, uv=None, gloss=0, dens=None, flip=False):
        P = np.array([p0, p1, p2, p3], float)
        n = np.cross(P[1] - P[0], P[3] - P[0])
        n /= np.linalg.norm(n)
        tl = TILE.get(lay, 1)
        w = np.linalg.norm(P[1] - P[0]) / tl
        h = np.linalg.norm(P[3] - P[0]) / tl
        U = np.array(uv if uv is not None else [[0, 0], [w, 0], [w, h], [0, h]], float)
        f = np.array([[0, 1, 2], [0, 2, 3]])
        if flip:
            n = -n
            f = f[:, ::-1]
        s.add(P, np.tile(n, (4, 1)), U, f, col, lay, gloss, dens)

    def decal(s, px, c, w, h, face="+z", col="#ffffff", thick=0.0, frame=None, tilt=0, glass=0):
        """px=(x,y,w,h) in the 2048 atlas; c centre of the front face"""
        x, y, pw, ph = px
        e = 1.0
        u0, u1 = (x + e) / 2048, (x + pw - e) / 2048
        v0, v1 = (y + e) / 2048, (y + ph - e) / 2048
        ry = {"+z": 0, "-z": 180, "+x": 90, "-x": -90, "up": 0}[face]
        s.push(*c, ry=ry, rx=-90 if face == "up" else 0, rz=tilt)
        s.quad(
            (-w / 2, -h / 2, 0),
            (w / 2, -h / 2, 0),
            (w / 2, h / 2, 0),
            (-w / 2, h / 2, 0),
            col,
            DECAL,
            [[u0 * 8, v1 * 8], [u1 * 8, v1 * 8], [u1 * 8, v0 * 8], [u0 * 8, v0 * 8]],
            gloss=glass,
        )
        if thick:
            s.box(
                (0, 0, -thick / 2 - 0.0005),
                (w, h, thick),
                "#cfc3a4" if frame is None else frame,
                PLASTER,
                bev=0.002,
                skip=((2, 1),),
            )
        if frame and thick > 0.015:
            f = 0.035
            for cx, cy, sx, sy in (
                (0, h / 2 + f / 2, w + 2 * f, f),
                (0, -h / 2 - f / 2, w + 2 * f, f),
                (-w / 2 - f / 2, 0, f, h),
                (w / 2 + f / 2, 0, f, h),
            ):
                s.box((cx, cy, 0.004), (sx, sy, thick + 0.016), frame, GRAIN, bev=0.004)
        s.pop()

    def sdfm(s, part, lo, hi, col, lay=PLASTER, gloss=0, dens=None):
        v, f = part.mesh(lo, hi)
        n = part.normals(v)
        f = orient(v, f, n)
        tl = TILE.get(lay, 1)
        # box-projected texture coordinates, split where the dominant axis changes
        fn = np.abs(n[f].mean(1))
        ax = np.argmax(fn, 1)
        key = f.reshape(-1).astype(np.int64) * 3 + np.repeat(ax, 3)
        uq, inv = np.unique(key, return_inverse=True)
        vi = uq // 3
        va = uq % 3
        P = v[vi].astype(float)
        N = n[vi]
        U = (
            np.where(
                (va == 0)[:, None], P[:, [2, 1]], np.where((va == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]])
            )
            / tl
        )
        c = col(v[vi], n[vi]) if callable(col) else col
        s.add(P, N, U, inv.reshape(-1, 3), c, lay, gloss, dens)

    def arrays(s):
        return [
            np.vstack(a) if a[0].ndim > 1 else np.concatenate(a)
            for a in (s.P, s.N, s.U, s.C, s.L, s.G, s.D, s.T)
        ]


def _fix(P, N, f):
    cr = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]])
    fl = (cr * N[f].sum(1)).sum(1) < 0
    f = f.copy()
    f[fl] = f[fl][:, ::-1]
    return f
