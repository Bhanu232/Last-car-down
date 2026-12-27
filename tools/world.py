"""Ostrel top station: geometry, colliders and movable props. Metres; x east, y up, z south (toward the valley)."""

import numpy as np, json, os, sys
from kit import *
import sdf
from sdf import (
    Part,
    sph,
    ell,
    cap,
    ecap,
    curve,
    loft,
    torus as storus,
    box as sbox,
    rot,
    noise,
    smin,
    sstep,
    L as Ln,
)

W = Mesh()
PR = {}  # static world, props
OAK = "#a9743f"
HONEY = "#b98048"
DARK = "#6d452a"
TEAL = "#2f6460"
CREAM = "#e6d6b2"
VERM = "#c9462c"
BRASS = "#cf9d45"
IRON = "#3b4247"
STEEL = "#47656f"
CONC = "#a2a6a4"
SNOWC = "#eef4f6"
GREEN = "#2d5a50"
hallTop = lambda z: 3.5 + (z + 4.5) / 9 * 1.2


def walls(M, axis, at, a0, a1, y0, y1, col, lay, sg, op=(), vert=False, step=3.0, dens=None):
    """strip wall on plane axis=at facing sg; op: openings (b0,b1,h0,h1)"""
    f0 = y0 if callable(y0) else (lambda a: y0)
    f1 = y1 if callable(y1) else (lambda a: y1)
    cut = {a0, a1}
    for o in op:
        cut |= {max(a0, min(a1, o[0])), max(a0, min(a1, o[1]))}
    cut = sorted(cut)
    c2 = []
    for p, q in zip(cut[:-1], cut[1:]):
        n = max(1, int(np.ceil((q - p) / step)))
        c2 += list(np.linspace(p, q, n + 1)[:-1])
    c2.append(a1)
    tl = TILE[lay]
    for p, q in zip(c2[:-1], c2[1:]):
        if q - p < 1e-4:
            continue
        m = (p + q) / 2
        hs = sorted([(o[2], o[3]) for o in op if o[0] < m < o[1]])
        spans = []
        lo = None
        for h in hs:
            spans.append((lo, h[0]))
            lo = h[1]
        spans.append((lo, None))
        for s, e in spans:
            yp0, yq0 = (f0(p), f0(q)) if s is None else (s, s)
            yp1, yq1 = (f1(p), f1(q)) if e is None else (e, e)
            if max(yp1 - yp0, yq1 - yq0) < 1e-3:
                continue
            pt = [(p, yp0), (q, yq0), (q, yq1), (p, yp1)]
            P3 = [((at, y, a) if axis == "x" else (a, y, at)) for a, y in pt]
            uv = [((y / tl, a / tl) if vert else (a / tl, y / tl)) for a, y in pt]
            n = np.zeros((4, 3))
            n[:, 0 if axis == "x" else 2] = sg
            f = np.array([[0, 1, 2], [0, 2, 3]])
            cr = np.cross(np.subtract(P3[1], P3[0]), np.subtract(P3[2], P3[0]))
            f = f if cr @ n[0] > 0 else f[:, ::-1]
            M.add(P3, n, uv, f, col, lay, 0, dens)


def frame(M, axis, at, b0, b1, h1, th, col=DARK, w=0.11, h0=0):
    """timber lining round an opening through a wall"""
    for b in (b0, b1):
        s = 1 if b == b1 else -1
        c = (
            (at, (h0 + h1) / 2, b + s * w / 2 - s * 0.02)
            if axis == "x"
            else (b + s * w / 2 - s * 0.02, (h0 + h1) / 2, at)
        )
        h = (th, h1 - h0, w) if axis == "x" else (w, h1 - h0, th)
        M.box(c, h, col, GRAIN, "y", 0.012)
    c = (at, h1 + w / 2 - 0.02, (b0 + b1) / 2) if axis == "x" else ((b0 + b1) / 2, h1 + w / 2 - 0.02, at)
    L_ = b1 - b0 + 2 * w - 0.04
    M.box(c, (th + 0.02, w, L_) if axis == "x" else (L_, w, th + 0.02), col, GRAIN, None, 0.012)


def floor(M, x0, z0, x1, z1, y, col, lay, n=3.0, dens=None, flip=False):
    nx = max(1, int((x1 - x0) / n))
    nz = max(1, int((z1 - z0) / n))
    tl = TILE[lay]
    for i in range(nx):
        for j in range(nz):
            a, b = x0 + (x1 - x0) * i / nx, x0 + (x1 - x0) * (i + 1) / nx
            c, d = z0 + (z1 - z0) * j / nz, z0 + (z1 - z0) * (j + 1) / nz
            P = [(a, y, c), (a, y, d), (b, y, d), (b, y, c)]
            M.add(
                P,
                [(0, -1 if flip else 1, 0)] * 4,
                [(p[0] / tl, p[2] / tl) for p in P],
                np.array([[0, 1, 2], [0, 2, 3]])[:, :: -1 if flip else 1],
                col,
                lay,
                0,
                dens,
            )


def snowpile(M, c, r, seed=0, dens=0.6, tris=500, res=0.06, col=SNOWC):
    c = np.array(c, float)
    r = np.array(r, float)
    p = Part("d", 0, None, res, tris)
    p.add(ell((0, 0, 0), r), 0)
    p.add(ell((r[0] * 0.45, -r[1] * 0.12, r[2] * 0.2), r * 0.72), 0, 0.2)
    p.add(ell((-r[0] * 0.5, -r[1] * 0.2, -r[2] * 0.1), r * 0.66), 0, 0.2)
    p.disp = lambda P: noise(P * 2.6 + seed) * 0.07 + noise(P * 7 + seed) * 0.02
    p.clip(lambda P: -P[..., 1] - 0.02, 0.01)
    M.push(*c)
    M.sdfm(p, -r * 1.35 - 0.1, r * 1.35 + 0.1, col, SNOW, dens=dens)
    M.pop()


def icicles(M, x0, x1, y, z, n, lmax=0.5, axis="x"):
    for i in range(n):
        a = x0 + (x1 - x0) * (i + rng.rand()) / n
        l = lmax * (0.25 + 0.75 * rng.rand() ** 1.6)
        p = (a, y, z) if axis == "x" else (z, y, a)
        M.cyl(
            p,
            (p[0] + rng.uniform(-0.01, 0.01), y - l, p[2]),
            0.012 + l * 0.035,
            0.001,
            "#d5e8ee",
            SNOW,
            6,
            caps=False,
            gloss=2,
            dens=0.6,
        )


def mug(M, c, col, ry=0):
    M.push(*c, ry=ry)
    M.lathe(
        (0, 0, 0),
        [
            (0, 0.0),
            (0.034, 0.0),
            (0.040, 0.006),
            (0.042, 0.09),
            (0.0405, 0.094),
            (0.0375, 0.092),
            (0.036, 0.030),
            (0, 0.026),
        ],
        col,
        PLASTER,
        14,
        gloss=1,
    )
    M.torus((0.050, 0.048, 0), 0.024, 0.0062, col, PLASTER, 12, 6, axis="z", gloss=1)
    M.lathe((0, 0, 0), [(0, 0.074), (0.0365, 0.074)], "#4a2a1a", PLASTER, 12, gloss=1)
    M.pop()


def book(M, c, h, col, ry=0):
    M.push(*c, ry=ry)
    M.box((0, h[1] / 2, 0), h, col, PLASTER, bev=0.004)
    M.box((0.004, h[1] / 2, 0), (h[0] - 0.004, h[1] * 0.76, h[2] * 1.004), "#efe6cf", PLASTER, bev=0.001)
    M.pop()


def chair(M, x, z, ry, solid=True):
    M.push(x, 0, z, ry=ry)
    c = OAK
    for a in (-0.19, 0.19):
        M.cyl((a * 1.12, 0, 0.21), (a * 0.92, 0.44, 0.17), 0.017, 0.020, c, GRAIN, 8)
        M.cyl((a * 1.15, 0, -0.23), (a * 0.95, 0.44, -0.18), 0.017, 0.020, c, GRAIN, 8)
    M.box((0, 0.455, 0), (0.42, 0.035, 0.41), c, GRAIN, "z", 0.012, 0.01)
    for a in (-0.15, 0, 0.15):
        M.cyl((a * 0.9, 0.46, -0.18), (a * 1.1, 0.86, -0.27), 0.012, 0.010, c, GRAIN, 7)
    M.box((0, 0.87, -0.275), (0.42, 0.09, 0.028), c, GRAIN, "x", 0.012, 0.01)
    M.cyl((-0.20, 0.2, 0.19), (0.20, 0.2, 0.19), 0.010, 0.010, c, GRAIN, 6)
    if solid:
        M.solid(-0.24, 0, -0.26, 0.24, 0.5, 0.24, "low")
    M.pop()


def pendant(M, x, y, z, top, r=0.17):
    M.cyl((x, y + r, z), (x, top, z), 0.010, 0.010, IRON, METAL, 6)
    M.lathe(
        (x, y + r * 0.80, z),
        [(0.0, 0.16), (0.045, 0.15), (0.055, 0.10), (0.105, 0.04), (0.115, 0.0), (0.108, -0.006)],
        BRASS,
        METAL,
        18,
        gloss=3,
    )
    M.lathe((x, top - 0.05, z), [(0.0, -0.01), (0.06, 0.0), (0.06, 0.05)], BRASS, METAL, 12)
    t = np.linspace(-90, 58, 11)
    M.lathe(
        (x, y, z),
        [(max(0.001, np.cos(np.radians(a)) * r), np.sin(np.radians(a)) * r * 0.94) for a in t],
        "#fff0cc",
        GLOW,
        18,
        dens=0.3,
    )


def cage(M, x, y, z, wall="z"):
    M.lathe(
        (x, y, z),
        [(0, -0.075), (0.030, -0.066), (0.042, -0.03), (0.042, 0.03), (0.030, 0.05)],
        "#ffe6b8",
        GLOW,
        10,
        dens=0.3,
    )
    M.lathe((x, y, z), [(0.05, 0.05), (0.055, 0.05), (0.055, 0.10), (0.0, 0.115)], IRON, METAL, 12)
    for a in range(6):
        t = a / 6 * 6.283
        M.tube(
            [
                (x + np.cos(t) * 0.052, y + 0.05, z + np.sin(t) * 0.052),
                (x + np.cos(t) * 0.060, y - 0.02, z + np.sin(t) * 0.060),
                (x + np.cos(t) * 0.035, y - 0.085, z + np.sin(t) * 0.035),
                (x, y - 0.098, z),
            ],
            0.0042,
            IRON,
            METAL,
            5,
            dens=0.3,
        )


# ------------------------------------------------------------------ hall
def hall():
    M = W
    D1 = [(-1.1, 1.1, 0, 2.35)]
    S = 0.98
    floor(M, -7, -4.5, 7, 4.5, 0, HONEY, HERRING, dens=1.25)
    for z0, z1, x0, x1 in ((-4.5, -4.36, -7, 7), (4.36, 4.5, -7, 7)):
        M.box(((x0 + x1) / 2, 0.006, (z0 + z1) / 2), (x1 - x0, 0.014, z1 - z0), DARK, GRAIN, "x", 0.002)
    # north wall: boards below, plaster above
    walls(M, "z", -4.5, -7, 7, 0, S, TEAL, BOARDS8, 1, vert=True)
    walls(M, "z", -4.5, -7, 7, S, hallTop(-4.5), CREAM, PLASTER, 1)
    for sg, x in ((1, -7), (-1, 7)):
        op = D1 if sg == 1 else []
        walls(M, "x", x, -4.5, 4.5, 0, S, TEAL, BOARDS8, sg, op, True)
        walls(M, "x", x, -4.5, 4.5, S, hallTop, CREAM, PLASTER, sg, op)
    rail = lambda c, h: M.box(c, h, OAK, GRAIN, None, 0.010)
    rail((0, S + 0.02, -4.475), (14, 0.075, 0.05))
    rail((0, 0.06, -4.48), (14, 0.12, 0.035))
    for x, s in ((-6.975, 1), (6.975, -1)):
        for a, b in (((-4.5, -1.19), (1.19, 4.5)) if s == 1 else ((-4.5, 4.5),)):
            rail((x, S + 0.02, (a + b) / 2), (0.05, 0.075, b - a))
            rail((x + 0.005 * -s, 0.06, (a + b) / 2), (0.035, 0.12, b - a))
    # ceiling and beams
    tl = TILE[BOARDS]
    for i in range(7):
        for j in range(3):
            a, b = -7 + i * 2, -5 + i * 2
            c, d = -4.5 + j * 3, -1.5 + j * 3
            P = [(a, hallTop(c), c), (b, hallTop(c), c), (b, hallTop(d), d), (a, hallTop(d), d)]
            M.add(
                P,
                [(0, -1, 0.13)] * 4,
                [(p[0] / tl, p[2] / tl) for p in P],
                np.array([[0, 1, 2], [0, 2, 3]]),
                "#b27d4a",
                BOARDS,
            )
    an = np.degrees(np.arctan2(1.2, 9))
    for x in (-6, -4, -2, 0, 2, 4, 6):
        M.box((x, hallTop(0) - 0.15, 0), (0.15, 0.26, 9.05), DARK, GRAIN, "z", 0.016, R=Rot("x", -an))
    M.box((0, 3.02 + 0.12, -4.40), (14, 0.22, 0.16), DARK, GRAIN, "x", 0.014)
    # south front: posts, sill seat, transom
    X = [-7, -5.25, -3.5, -1.75, 0, 1.75, 3.5, 4.85, 6.15, 7]
    for x in X[1:-1]:
        M.box(
            (x, hallTop(4.5) / 2 + 0.1, 4.5), (0.13, hallTop(4.5) + 0.2, 0.20), "#8c4a2c", GRAIN, "y", 0.014
        )
    for a, b in zip(X[:-1], X[1:]):
        door = (a, b) == (4.85, 6.15)
        M.box(((a + b) / 2, 2.62, 4.5), (b - a, 0.10, 0.15), "#8c4a2c", GRAIN, "x", 0.012)
        M.box(((a + b) / 2, 4.60, 4.5), (b - a, 0.22, 0.20), "#8c4a2c", GRAIN, "x", 0.012)
        if door:
            continue
        M.box(((a + b) / 2, 0.24, 4.5), (b - a, 0.52, 0.16), TEAL, BOARDS8, "y", 0.006)
        M.box(((a + b) / 2, 0.5, 4.5), (b - a, 0.07, 0.22), "#8c4a2c", GRAIN, "x", 0.012)
    M.box((-1.05, 0.435, 4.20), (11.7, 0.06, 0.44), OAK, GRAIN, "x", 0.014)
    for x in np.arange(-6.7, 4.8, 1.42):
        M.box((x, 0.20, 4.12), (0.05, 0.42, 0.28), OAK, GRAIN, "y", 0.008)
    M.solid(-7, 0, 3.98, 4.8, 0.5, 4.5, "low")
    for x0 in (-4.6, 1.1):  # radiators under the seat
        for i in range(12):
            M.tube(
                [(x0 + i * 0.075, 0.06, 4.30), (x0 + i * 0.075, 0.36, 4.30)],
                0.030,
                "#d8cba8",
                METAL,
                7,
                gloss=1,
            )
        M.cyl((x0 - 0.05, 0.09, 4.30), (x0 + 0.90, 0.09, 4.30), 0.018, 0.018, "#d8cba8", METAL, 7)
    for a, b in ((-7, 4.85), (6.15, 7)):
        M.solid(a, 0, 4.42, b, 5, 4.8, "wall")
    for x in (4.85, 6.15):
        M.solid(x - 0.07, 0, 4.40, x + 0.07, 4, 4.6, "wall")
    M.solid(-7, 0, -4.8, 7, 5, -4.5, "wall")
    M.solid(7, 0, -4.8, 7.3, 5, 4.8, "wall")
    M.solid(-7.3, 0, -4.8, -7, 5, -1.1, "wall")
    M.solid(-7.3, 0, 1.1, -7, 5, 4.8, "wall")
    frame(M, "x", -7.15, -1.1, 1.1, 2.35, 0.36, "#8c4a2c")
    # mural, framed in oak
    M.decal((0, 0, 2048, 640), (-1.75, 2.06, -4.455), 6.72, 2.10, frame=OAK, thick=0.02, glass=0)
    # clock over the west door
    M.lathe(
        (-6.99, 3.02, 0),
        [(0.0, 0.0), (0.36, 0.0), (0.40, 0.03), (0.40, 0.10), (0.365, 0.115), (0.345, 0.09)],
        "#27413a",
        METAL,
        30,
        axis="x",
        gloss=1,
    )
    M.decal((430, 1070, 256, 256), (-6.90, 3.02, 0), 0.70, 0.70, "+x")
    # notice board and line map on the west wall
    M.box((-6.97, 1.72, 2.72), (0.045, 1.36, 2.30), DARK, GRAIN, "z", 0.012)
    M.box((-6.945, 1.72, 2.72), (0.02, 1.24, 2.18), "#a8865a", TARP, "z", 0.004)
    M.decal((1630, 640, 400, 560), (-6.932, 1.76, 1.98), 0.50, 0.70, "+x", tilt=1.2)
    M.decal((1200, 640, 420, 600), (-6.932, 1.74, 2.72), 0.62, 0.886, "+x")
    M.decal((1200, 1250, 420, 560), (-6.932, 1.76, 3.42), 0.56, 0.746, "+x", tilt=-1.0)
    M.decal((430, 640, 760, 420), (-6.955, 1.86, -2.72), 1.86, 1.03, "+x", thick=0.02, frame=GREEN)
    M.decal((0, 640, 420, 600), (6.955, 1.98, -1.05), 0.80, 1.14, "-x", thick=0.02, frame=OAK)
    M.decal((1840, 1210, 200, 260), (6.955, 1.86, 3.1), 0.52, 0.676, "-x", thick=0.02, frame=BRASS)
    # benches, back to back
    for zc, ry in ((1.35, 0), (0.50, 180)):
        M.push(-1.2, 0, zc, ry=ry)
        for i in range(5):
            M.box(
                (0, 0.445 + 0.006 * abs(i - 2), -0.18 + i * 0.085),
                (3.1, 0.028, 0.072),
                HONEY,
                GRAIN,
                "x",
                0.008,
                0.004,
                vary=0.05,
            )
        for i in range(5):
            M.box(
                (0, 0.56 + i * 0.095, -0.265 - i * 0.020),
                (3.1, 0.078, 0.024),
                HONEY,
                GRAIN,
                "x",
                0.008,
                0.004,
                vary=0.05,
            )
        for x in (-1.38, 0, 1.38):
            M.tube(
                [
                    (x, 0.0, 0.18),
                    (x, 0.22, 0.12),
                    (x, 0.42, 0.16),
                    (x, 0.43, -0.20),
                    (x, 0.72, -0.30),
                    (x, 1.0, -0.355),
                ],
                0.019,
                IRON,
                METAL,
                7,
            )
            M.tube([(x, 0.0, -0.30), (x, 0.2, -0.24), (x, 0.42, -0.20)], 0.019, IRON, METAL, 7)
            M.tube(
                [(x, 0.42, 0.18), (x, 0.60, 0.17), (x, 0.64, 0.06), (x, 0.63, -0.24)], 0.015, IRON, METAL, 7
            )
        M.pop()
    M.solid(-2.8, 0, 0.24, 0.4, 0.95, 1.62, "low")
    # rucksack beside Pell
    rk = Part("r", 0, None, 0.012, 1500)
    rk.add(sbox((0, 0.24, 0), (0.17, 0.24, 0.12), 0.07), 0)
    rk.add(ell((0, 0.47, 0.0), (0.17, 0.075, 0.125)), 0, 0.04)
    rk.add(sbox((0, 0.17, 0.13), (0.11, 0.11, 0.05), 0.04), 0, 0.03)
    rk.add(ecap((-0.17, 0.54, -0.02), (0.17, 0.54, -0.02), 0.055, 0.055, 1, (0, 1, 0)), 0, 0.012)
    rk.disp = lambda P: noise(P * 14) * 0.010
    rp = PR["rucksack"] = Mesh()
    rp.sdfm(
        rk,
        (-0.3, -0.03, -0.25),
        (0.3, 0.68, 0.28),
        lambda v, n: np.where(
            (v[:, 1] > 0.50)[:, None],
            hexc("#c9462c"),
            np.where(
                ((np.abs(v[:, 0]) < 0.018) & (v[:, 2] > 0.05))[:, None], hexc("#e2b04a"), hexc("#3f5f74")
            ),
        ),
        TARP,
    )
    # ticket counter
    M.push(4.75, 0, -2.25)
    M.box((0, 0.53, 0), (3.0, 1.02, 0.10), TEAL, BOARDS8, "y", 0.010)
    M.box((0, 1.07, -0.10), (3.16, 0.055, 0.52), OAK, GRAIN, "x", 0.014)
    M.box((0, 0.05, 0.03), (3.02, 0.10, 0.10), DARK, GRAIN, "x", 0.008)
    M.box((0, 0.62, -0.26), (2.9, 0.03, 0.34), OAK, GRAIN, "x", 0.006)
    for x in (-1.44, -0.48, 0.48, 1.44):
        M.box((x, 0.55, 0.055), (0.07, 0.92, 0.03), OAK, GRAIN, "y", 0.008)
    M.decal((700, 1400, 300, 70), (-0.96, 0.80, 0.062), 0.62, 0.145, thick=0.012)
    M.solid(-1.55, 0, -0.38, 1.55, 1.1, 0.12, "low")
    M.pop()
    M.push(4.75, 1.10, -2.30)  # things on the counter
    M.lathe(
        (1.18, 0, -0.05),
        [(0, 0.0), (0.085, 0.0), (0.09, 0.015), (0.02, 0.035), (0.012, 0.05), (0.012, 0.30)],
        BRASS,
        METAL,
        14,
        gloss=3,
    )
    M.tube([(1.18, 0.29, -0.05), (1.17, 0.36, -0.04), (1.10, 0.385, -0.02)], 0.009, BRASS, METAL, 6, gloss=3)
    M.lathe(
        (1.08, 0.315, -0.02),
        [(0.115, 0.0), (0.105, 0.03), (0.065, 0.078), (0.02, 0.09), (0, 0.092)],
        "#2f6f55",
        PLASTER,
        16,
        gloss=1,
    )
    M.lathe((1.08, 0.315, -0.02), [(0, 0.012), (0.106, 0.012)], "#ffe9b8", GLOW, 14, dens=0.3)
    M.box((0.48, 0.115, -0.12), (0.42, 0.23, 0.17), "#5a3524", GRAIN, "x", 0.022, gloss=1)
    M.box((0.41, 0.118, -0.032), (0.22, 0.15, 0.006), "#cdbd92", TARP, "x", 0.003)
    [
        M.cyl((0.62, y, -0.034), (0.62, y, -0.014), 0.020, 0.018, BRASS, METAL, 10, gloss=3)
        for y in (0.075, 0.15)
    ]
    M.tube([(0.30, 0.23, -0.17), (0.24, 0.55, -0.20)], 0.0035, "#b9c2c4", METAL, 5)
    M.push(-0.10, 0.0, -0.02, ry=8)
    M.box((0, 0.012, 0), (0.44, 0.022, 0.30), "#5a3a28", PLASTER, bev=0.004)
    M.decal((0, 1870, 420, 170), (0, 0.026, 0), 0.42, 0.26, "up")
    M.pop()
    M.push(-1.05, 0, 0.0, ry=-14)
    M.lathe((0, 0, 0), [(0, 0), (0.055, 0), (0.055, 0.018), (0.030, 0.024), (0.028, 0.06)], IRON, METAL, 12)
    M.box((0, 0.075, 0.02), (0.055, 0.035, 0.15), VERM, METAL, "z", 0.008, gloss=1)
    M.tube([(0, 0.09, -0.05), (0, 0.15, -0.02), (0, 0.165, 0.06)], 0.011, BRASS, METAL, 7, gloss=3)
    M.pop()
    M.lathe(
        (-0.62, 0, -0.08),
        [(0, 0.0), (0.15, 0.0), (0.155, 0.012), (0, 0.014)],
        "#efe6d2",
        PLASTER,
        18,
        gloss=1,
    )  # last slice of cake
    M.push(-0.62, 0.014, -0.08, ry=35)
    f = [(0, 0, -0.10), (0.055, 0, 0.055), (-0.055, 0, 0.055)]
    for y0, y1, c in (
        (0, 0.028, "#b5763a"),
        (0.028, 0.036, "#c9462c"),
        (0.036, 0.064, "#b5763a"),
        (0.064, 0.078, "#f6ecd6"),
    ):
        a = [(p[0], y0, p[2]) for p in f]
        b = [(p[0], y1, p[2]) for p in f]
        [M.quad(a[i], a[(i + 1) % 3], b[(i + 1) % 3], b[i], c, PLASTER, flip=True) for i in range(3)]
        M.add(
            b,
            [(0, 1, 0)] * 3,
            [(0, 0), (0.1, 0), (0.1, 0.1)],
            [[0, 1, 2]] if np.cross(np.subtract(b[1], b[0]), np.subtract(b[2], b[0]))[1] > 0 else [[0, 2, 1]],
            c,
            PLASTER,
        )
    M.pop()
    M.pop()
    # shelves behind the counter
    for y in (1.48, 1.96):
        M.box((4.75, y, -4.33), (3.5, 0.032, 0.27), OAK, GRAIN, "x", 0.008)
    for x in (3.1, 4.75, 6.4):
        M.box((x, 1.72, -4.36), (0.035, 0.60, 0.20), OAK, GRAIN, "y", 0.006)
    M.box((4.75, 0.44, -4.26), (3.5, 0.88, 0.44), TEAL, BOARDS8, "y", 0.012)
    M.box((4.75, 0.90, -4.25), (3.6, 0.05, 0.50), OAK, GRAIN, "x", 0.012)
    M.solid(2.95, 0, -4.5, 6.6, 1, -4.0, "low")
    c = ["#c9462c", "#e6d6b2", "#35566b", "#e2b04a", "#2f6460", "#7c2f33"]
    x = 3.2
    for i in range(7):
        mug(M, (x + i * 0.155, 1.496, -4.30 + rng.uniform(-0.02, 0.02)), c[i % 6], rng.uniform(0, 360))
    M.decal((430, 1830, 760, 120), (5.52, 1.625, -4.225), 1.55, 0.245)
    M.box((5.52, 1.61, -4.315), (1.55, 0.22, 0.17), "#4a2f22", PLASTER, bev=0.004)
    for i in range(6):
        M.lathe(
            (3.24 + i * 0.17, 1.976, -4.32),
            [
                (0, 0),
                (0.055, 0),
                (0.058, 0.01),
                (0.058, 0.12 + 0.05 * (i % 3)),
                (0.052, 0.13 + 0.05 * (i % 3)),
                (0.052, 0.15 + 0.05 * (i % 3)),
                (0, 0.152 + 0.05 * (i % 3)),
            ],
            c[(i * 2 + 1) % 6],
            PLASTER,
            12,
            gloss=1,
        )
    M.push(5.0, 1.976, -4.30)
    M.box((0, 0.10, 0), (0.46, 0.20, 0.14), "#8f2f25", PLASTER, bev=0.012)
    M.box((0.55, 0.07, 0), (0.34, 0.14, 0.2), "#c9b184", TARP, bev=0.004, jit=0.02)
    M.box((1.02, 0.12, 0), (0.30, 0.24, 0.18), "#c9b184", TARP, bev=0.004, jit=0.02)
    M.pop()
    # key board, calendar
    M.box((6.965, 1.62, -3.35), (0.03, 0.46, 0.74), DARK, GRAIN, "z", 0.010)
    for i in range(6):
        z = -3.63 + i * 0.112
        M.tube([(6.95, 1.70, z), (6.92, 1.69, z), (6.92, 1.715, z)], 0.0042, BRASS, METAL, 5, gloss=3)
        if i not in (4,):
            M.torus((6.925, 1.668, z), 0.013, 0.0028, BRASS, METAL, 10, 5, axis="x", gloss=3)
            M.box(
                (6.925, 1.62, z),
                (0.004, 0.075, 0.008),
                BRASS if i % 2 else "#aab2b2",
                METAL,
                bev=0.001,
                gloss=3,
            )
            M.box(
                (6.923, 1.592, z + 0.008),
                (0.004, 0.018, 0.016),
                BRASS if i % 2 else "#aab2b2",
                METAL,
                bev=0.001,
                gloss=3,
            )
    M.decal((1630, 1210, 200, 280), (6.965, 1.62, -2.62), 0.36, 0.504, "-x")
    # stove corner
    M.push(6.12, 0, 0.05)
    M.box((0.0, 0.012, 0), (1.30, 0.024, 1.25), "#6f7476", TILES, "x", 0.006)
    M.lathe(
        (0, 0.024, 0),
        [
            (0, 0.10),
            (0.25, 0.10),
            (0.29, 0.14),
            (0.30, 0.22),
            (0.27, 0.26),
            (0.275, 0.60),
            (0.31, 0.64),
            (0.31, 0.70),
            (0.25, 0.73),
            (0.0, 0.735),
        ],
        "#2b3134",
        METAL,
        20,
        gloss=1,
    )
    for a in range(4):
        t = a * 1.571 + 0.785
        M.tube(
            [
                (np.cos(t) * 0.22, 0.14, np.sin(t) * 0.22),
                (np.cos(t) * 0.30, 0.07, np.sin(t) * 0.30),
                (np.cos(t) * 0.27, 0.024, np.sin(t) * 0.27),
            ],
            0.020,
            "#2b3134",
            METAL,
            6,
        )
    M.box((-0.272, 0.42, 0), (0.03, 0.22, 0.26), "#23282a", METAL, "z", 0.012, gloss=1)
    [
        M.box((-0.290, 0.36 + i * 0.036, 0), (0.012, 0.017, 0.19), "#ff9a4a", GLOW, "z", 0.003, dens=0.3)
        for i in range(4)
    ]
    M.tube(
        [(0, 0.75, 0.05), (0, 1.8, 0.05), (0, 2.6, 0.05), (0, hallTop(0) + 0.05, 0.05)],
        0.075,
        "#2b3134",
        METAL,
        12,
    )
    M.torus((0, 2.0, 0.05), 0.082, 0.012, "#2b3134", METAL, 14, 6)
    M.push(-0.02, 0.76, -0.03, ry=40)
    kt = Part("k", 0, None, 0.0055, 1500)
    kt.add(
        loft(
            [
                (0, 0.095, 0.095, 0),
                (0.03, 0.108, 0.108, 0),
                (0.09, 0.095, 0.095, 0),
                (0.135, 0.055, 0.055, 0),
                (0.15, 0.02, 0.02, 0),
            ],
            2,
            0.006,
        ),
        0,
    )
    kt.add(cap((0.085, 0.075, 0), (0.165, 0.135, 0), 0.020, 0.011), 0, 0.012)
    kt.add(sph((0, 0.163, 0), 0.014), 0, 0.006)
    M.sdfm(kt, (-0.14, -0.02, -0.14), (0.2, 0.2, 0.14), "#c9462c", METAL, gloss=1)
    M.tube(
        [(-0.085, 0.10, 0), (-0.10, 0.20, 0), (-0.03, 0.255, 0), (0.05, 0.235, 0), (0.075, 0.13, 0)],
        0.0075,
        IRON,
        METAL,
        7,
    )
    M.pop()
    M.solid(-0.36, 0, -0.34, 0.36, 1.2, 0.38, "low")
    M.pop()
    M.push(6.45, 0, 1.35)
    M.box((0, 0.17, 0), (0.62, 0.34, 0.44), DARK, BOARDS8, "x", 0.010, skip=((1, 1),))
    [
        M.cyl(
            (-0.27 + 0.0 * i, 0.24 + 0.09 * (i % 3), -0.15 + 0.10 * (i % 4)),
            (0.27, 0.24 + 0.09 * (i % 3) + rng.uniform(-0.02, 0.02), -0.15 + 0.10 * (i % 4)),
            0.042,
            0.046,
            "#8a6242",
            GRAIN,
            8,
        )
        for i in range(9)
    ]
    M.solid(-0.33, 0, -0.24, 0.33, 0.5, 0.24, "low")
    M.pop()
    M.decal((430, 1480, 760, 340), (4.55, 0.010, 1.35), 2.75, 1.62, "up")
    M.box((4.55, 0.004, 1.35), (2.80, 0.007, 1.67), "#5c2427", TARP, bev=0.002)
    M.lathe(
        (4.6, 0, 1.35),
        [(0, 0.0), (0.20, 0.0), (0.205, 0.02), (0.035, 0.05), (0.03, 0.62), (0.09, 0.66), (0, 0.665)],
        IRON,
        METAL,
        16,
    )
    M.lathe(
        (4.6, 0.665, 1.35),
        [(0, 0.0), (0.40, 0.0), (0.42, 0.012), (0.42, 0.030), (0.405, 0.038), (0, 0.038)],
        OAK,
        GRAIN,
        26,
    )
    M.solid(4.22, 0, 0.97, 4.98, 0.72, 1.73, "low")
    chair(M, 4.72, 2.14, 176)
    chair(M, 5.38, 1.12, -96)
    mug(M, (4.78, 0.705, 1.50), "#e6d6b2", 40)
    M.lathe(
        (4.38, 0.705, 1.22),
        [(0, 0.0), (0.05, 0.0), (0.052, 0.10), (0.046, 0.12), (0, 0.122)],
        "#35566b",
        PLASTER,
        12,
        gloss=1,
    )
    m2 = PR["mug"] = Mesh()
    mug(m2, (0, 0, 0), "#c9462c", 0)
    m2.torus((0, 0.055, 0), 0.0425, 0.0035, "#e2b04a", PLASTER, 16, 5)
    # an open, almost empty suitcase
    M.push(3.35, 0, 2.62, ry=24)
    M.box((0, 0.085, 0), (0.70, 0.17, 0.46), "#7a4a2c", TARP, "x", 0.022)
    M.box((0, 0.165, 0), (0.64, 0.012, 0.40), "#d9c49a", TARP, "x", 0.002)
    M.box((0, 0.36, -0.30), (0.70, 0.44, 0.10), "#7a4a2c", TARP, "x", 0.020, R=Rot("x", -16))
    M.box((0, 0.36, -0.245), (0.63, 0.37, 0.008), "#d9c49a", TARP, "x", 0.002, R=Rot("x", -16))
    M.lathe(
        (0.12, 0.17, 0.05), [(0, 0), (0.045, 0), (0.045, 0.13), (0, 0.132)], "#c9b184", METAL, 12, gloss=1
    )
    [
        M.cyl(
            (0.12 + 0.02 * np.cos(i * 2.1), 0.29, 0.05 + 0.02 * np.sin(i * 2.1)),
            (0.12 + 0.05 * np.cos(i * 2.1), 0.44 + 0.02 * i, 0.05 + 0.05 * np.sin(i * 2.1)),
            0.005,
            0.0035,
            OAK,
            GRAIN,
            5,
        )
        for i in range(3)
    ]
    M.solid(-0.36, 0, -0.35, 0.36, 0.4, 0.25, "low")
    M.pop()
    # the marmot, station mascot
    M.push(2.42, 0, -4.05)
    M.box((0, 0.44, 0), (0.46, 0.88, 0.44), OAK, GRAIN, "y", 0.018)
    M.box((0, 0.90, 0), (0.54, 0.05, 0.52), DARK, GRAIN, "x", 0.012)
    M.solid(-0.27, 0, -0.4, 0.27, 1.4, 0.27, "low")
    b = Part("m", 0, None, 0.0085, 3200)
    b.add(ell((0, 0.17, -0.02), (0.115, 0.17, 0.115)), 0)
    b.add(ell((0, 0.32, 0.0), (0.085, 0.11, 0.085)), 0, 0.05)
    b.add(ell((0, 0.425, 0.015), (0.068, 0.060, 0.078)), 0, 0.03)
    b.add(ell((0, 0.405, 0.080), (0.036, 0.030, 0.040)), 0, 0.03)
    b.add(sph((0, 0.418, 0.118), 0.011), 0, 0.006)
    for s in (1, -1):
        b.add(sph((s * 0.054, 0.475, -0.005), 0.019), 0, 0.010)
        b.add(cap((s * 0.080, 0.31, 0.05), (s * 0.045, 0.235, 0.115), 0.026, 0.018), 0, 0.02)
        b.add(ell((s * 0.075, 0.02, 0.06), (0.045, 0.025, 0.075)), 0, 0.02)
    b.add(cap((0, 0.06, -0.10), (0.10, 0.03, -0.20), 0.035, 0.020), 0, 0.03)
    b.disp = lambda P: (np.abs(noise(P * np.array([90, 38, 90], F))) - 0.3) * 0.008

    def mc(v, n):
        a = np.repeat(hexc("#8a5f3c")[None], len(v), 0)
        t = sstep(0.03, 0.075, v[:, 2]) * sstep(0.36, 0.28, v[:, 1])
        a = sdf.sstep(0, 1, t)[:, None] * (hexc("#c99a5e") - a) + a
        a[(sph((0, 0.418, 0.120), 0.013)(v) < 0.002)] = hexc("#22242c")
        for s in (1, -1):
            a[(Ln(v - np.array([s * 0.040, 0.440, 0.078], F)) < 0.0125)] = hexc("#15171c")
        return a

    M.push(0, 0.925, 0, ry=-10)
    M.sdfm(b, (-0.25, -0.02, -0.28), (0.25, 0.55, 0.2), mc, TARP)
    M.lathe(
        (0, 0.485, 0.0),
        [(0, 0.045), (0.055, 0.040), (0.068, 0.022), (0.060, 0.0), (0.0, 0.0)],
        "#27413a",
        PLASTER,
        16,
    )
    M.box((0, 0.487, 0.066), (0.075, 0.008, 0.05), "#1b1f28", PLASTER, bev=0.003, gloss=1)
    M.pop()
    M.pop()
    # lost property
    M.push(-6.35, 0, -4.22)
    for y in (0.42, 0.86, 1.30):
        M.box((0, y, 0), (1.16, 0.03, 0.44), OAK, GRAIN, "x", 0.008)
    for x in (-0.57, 0.57):
        M.box((x, 0.78, 0), (0.035, 1.56, 0.44), OAK, GRAIN, "y", 0.008)
    M.decal((700, 1320, 300, 70), (0, 1.68, 0.02), 0.76, 0.178, thick=0.02, frame=None)
    M.solid(-0.6, 0, -0.28, 0.6, 1.6, 0.24, "low")
    M.tube(
        [(-0.38, 0.05, 0.1), (-0.34, 0.9, -0.05), (-0.33, 1.02, -0.06), (-0.29, 1.05, -0.04)],
        [0.012, 0.03, 0.012, 0.012],
        "#35566b",
        TARP,
        8,
    )
    M.lathe(
        (0.25, 0.445, 0.02),
        [(0, 0), (0.12, 0), (0.13, 0.02), (0.12, 0.10), (0.07, 0.15), (0, 0.155)],
        VERM,
        TARP,
        14,
    )
    M.lathe((0.25, 0.60, 0.02), [(0, 0), (0.03, 0.02), (0, 0.05)], CREAM, SNOW, 10)
    M.box((-0.12, 0.92, 0.0), (0.26, 0.09, 0.16), "#2f6460", TARP, bev=0.03)
    M.box((0.26, 0.93, 0.02), (0.16, 0.11, 0.13), "#e2b04a", TARP, bev=0.04, jit=0.05)
    M.box((-0.3, 0.50, 0.02), (0.24, 0.13, 0.2), "#7c2f33", TARP, bev=0.04, jit=0.05)
    M.lathe(
        (0.12, 1.315, 0),
        [(0, 0), (0.09, 0), (0.10, 0.03), (0.10, 0.09), (0.05, 0.13), (0, 0.13)],
        "#6d452a",
        TARP,
        14,
    )
    M.pop()
    # lamps, bunting left from the farewell party
    for x in (-4.2, 0, 4.2):
        pendant(M, x, 2.88, 0.15, hallTop(0.15))
    cs = [VERM, CREAM, "#35566b", "#e2b04a"]
    for k, (x0, x1, z) in enumerate(((-7, -1.75, 4.30), (-1.75, 3.5, 4.30))):
        t = np.linspace(0, 1, 15)
        px = x0 + (x1 - x0) * t
        py = 3.45 - 0.40 * np.sin(np.pi * t)
        M.tube(np.stack([px, py, np.full(15, z)], 1), 0.004, CREAM, PLASTER, 4, dens=0.2)
        for i in range(1, 14):
            a, b = px[i] - 0.085, px[i] + 0.085
            [
                M.add(
                    [(a, py[i], z + e), (b, py[i], z + e), (px[i], py[i] - 0.24, z + e * 4)],
                    [(0, 0, s)] * 3,
                    [(0, 0), (0.1, 0), (0.05, 0.15)],
                    [[0, 2, 1]] if s > 0 else [[0, 1, 2]],
                    cs[(i + k) % 4],
                    TARP,
                    dens=0.6,
                )
                for s, e in ((1, 0.003), (-1, -0.003))
            ]
    # doormat, coat hooks
    M.box((-6.35, 0.012, 0), (0.95, 0.024, 1.7), "#5b4a38", TARP, "z", 0.006)
    M.box((6.965, 1.72, 2.05), (0.03, 0.10, 1.0), OAK, GRAIN, "z", 0.008)
    [
        M.tube(
            [(6.95, 1.71, 1.7 + i * 0.23), (6.88, 1.70, 1.7 + i * 0.23), (6.865, 1.75, 1.7 + i * 0.23)],
            0.009,
            BRASS,
            METAL,
            6,
            gloss=3,
        )
        for i in range(4)
    ]
    ct = Part("c", 0, None, 0.014, 1000)
    ct.add(sbox((0, -0.42, 0), (0.10, 0.46, 0.19), 0.06), 0)
    ct.add(sbox((0, -0.05, 0), (0.08, 0.10, 0.12), 0.05), 0, 0.05)
    ct.disp = lambda P: np.sin(P[..., 2] * 46) * 0.010 + noise(P * 9) * 0.014
    M.push(6.86, 1.70, 1.93)
    M.sdfm(ct, (-0.2, -0.95, -0.3), (0.2, 0.12, 0.3), "#6b5a3c", TARP)
    M.pop()


# ------------------------------------------------------------------ platform
def platform():
    M = W
    H = 6.2
    y0 = 0
    x0, x1 = -17, -7.3
    z0, z1 = -5, 5.2
    bx0, bx1 = -14.35, -11.05
    bz = 1.25
    FL = "#9a9c99"
    floor(M, x0, z0, x1, bz, 0, FL, CONCRETE)
    floor(M, x0, bz, bx0, z1, 0, FL, CONCRETE)
    floor(M, bx1, bz, x1, z1, 0, FL, CONCRETE)
    walls(M, "z", bz, bx0, bx1, -4, 0, CONC, CONCRETE, 1)
    walls(M, "x", bx0, bz, z1, -4, 0, CONC, CONCRETE, 1)
    walls(M, "x", bx1, bz, z1, -4, 0, CONC, CONCRETE, -1)
    floor(M, bx0, bz, bx1, z1, -3.4, SNOWC, SNOW)
    for a, b, c, d in (
        (bx0 - 0.16, bz - 0.16, bx0 - 0.05, z1),
        (bx1 + 0.05, bz - 0.16, bx1 + 0.16, z1),
        (bx0 - 0.05, bz - 0.16, bx1 + 0.05, bz - 0.05),
    ):
        M.box(((a + c) / 2, 0.004, (b + d) / 2), (c - a, 0.010, d - b), "#d8a93a", METAL, None, 0.001)
    for a, b, c, d in ((bx0 - 0.05, bz - 0.05, bx0, z1), (bx1, bz - 0.05, bx1 + 0.05, z1)):
        M.box(((a + c) / 2, -0.02, (b + d) / 2), (c - a + 0.02, 0.10, d - b), IRON, METAL, None, 0.008)
    WD = [(-15.25, -13.95, 0, 2.25)]
    SD = [(-10.35, -7.95, 0, 2.75)]
    HD = [(-1.1, 1.1, 0, 2.35)]
    band = [(0, 1.0, "#7f8a88", CONCRETE), (1.0, 1.18, VERM, PLASTER), (1.18, H, "#d3cab0", CONCRETE)]
    for a, b, c, l in band:
        walls(M, "z", z0, x0, x1, a, b, c, l, 1, WD + SD)
        walls(M, "x", x1, z0, z1 - 0.4, a, b, c, l, -1, HD)
        walls(M, "x", x0, z0, 1.0, a, b, c, l, 1)
    frame(M, "z", -5.15, -15.25, -13.95, 2.25, 0.36, STEEL, 0.10)
    frame(M, "z", -5.15, -10.35, -7.95, 2.75, 0.36, STEEL, 0.12)
    M.solid(-17.3, 0, -5.3, -15.25, 6, -5, "wall")
    M.solid(-13.95, 0, -5.3, -10.35, 6, -5, "wall")
    M.solid(-7.95, 0, -5.3, -7, 6, -5, "wall")
    M.solid(-17.3, 0, -5.3, -17, 6, 1.0, "wall")
    M.solid(-7.3, 0, -5, -7, 6, -1.1, "wall")
    M.solid(-7.3, 0, 1.1, -7, 6, 4.8, "wall")
    M.solid(bx0 - 0.05, -1, bz - 0.05, bx1 + 0.05, 0.5, z1, "void")
    # west side parapet, open above
    M.box((-17.1, 0.52, 3.1), (0.24, 1.04, 4.2), CONC, CONCRETE, "z", 0.02)
    snowpile(M, (-17.08, 1.02, 3.1), (0.17, 0.12, 2.0), 3, tris=260)
    M.solid(-17.3, 0, 1, -16.95, 1.1, 5.3, "low")
    # roof
    tl = TILE[BOARDS]
    floor(M, x0 - 0.4, z0 - 0.4, x1 + 0.3, z1 + 0.9, H, "#a08a68", BOARDS, flip=True)
    for x in (-16.4, -13.4, -11.9, -8.6):
        M.box((x, H - 0.16, 0.2), (0.16, 0.30, 11.6), STEEL, METAL, "z", 0.012)
        M.box((x, H - 0.32, 0.2), (0.24, 0.03, 11.6), STEEL, METAL, "z", 0.005)
    for x, z in ((-16.7, 1.2), (-16.7, 5.0), (-7.7, 5.0)):
        M.box((x, H / 2, z), (0.10, H, 0.22), STEEL, METAL, "y", 0.008)
        [M.box((x + s * 0.06, H / 2, z), (0.025, H, 0.24), STEEL, METAL, "y", 0.004) for s in (1, -1)]
        M.box((x, 0.10, z), (0.34, 0.20, 0.40), CONC, CONCRETE, None, 0.02)
        M.solid(x - 0.17, 0, z - 0.2, x + 0.17, 2, z + 0.2, "low")

    # railings along the drop
    def railing(a, b, col=VERM):
        a = np.array(a, float)
        b = np.array(b, float)
        n = max(1, int(round(np.linalg.norm(b - a) / 1.1)))
        for i in range(n + 1):
            p = a + (b - a) * i / n
            M.cyl(p, p + [0, 1.06, 0], 0.024, 0.024, col, METAL, 8)
            M.box(p + [0, 0.01, 0], (0.12, 0.02, 0.12), col, METAL, None, 0.004)
        for h in (1.06, 0.72, 0.38):
            M.tube([a + [0, h, 0], b + [0, h, 0]], 0.022 if h > 1 else 0.013, col, METAL, 8)

    railing((bx1 + 0.30, 0, 5.0), (-7.9, 0, 5.0))
    railing((-16.6, 0, 5.0), (bx0 - 0.30, 0, 5.0))
    M.solid(bx1, 0, 4.9, -7, 1.1, 5.3, "low")
    M.solid(-17, 0, 4.9, bx0, 1.1, 5.3, "low")
    railing((bx0 - 0.02, 0, bz - 0.02), (bx1 + 0.02, 0, bz - 0.02))
    railing((bx0 - 0.02, 0, bz + 0.1), (bx0 - 0.02, 0, 4.8))
    railing((bx1 + 0.02, 0, 3.95), (bx1 + 0.02, 0, 4.8))
    railing((bx1 + 0.02, 0, bz + 0.1), (bx1 + 0.02, 0, 2.42))
    # station bell on its post
    M.push(-10.35, 0, 0.55)
    M.box((0, 1.05, 0), (0.11, 2.1, 0.11), DARK, GRAIN, "y", 0.014)
    M.tube([(0, 2.0, 0), (0.0, 2.06, 0.18), (0, 2.04, 0.30)], 0.016, IRON, METAL, 7)
    M.lathe(
        (0, 1.76, 0.30),
        [(0.118, 0.0), (0.105, 0.02), (0.082, 0.075), (0.070, 0.15), (0.045, 0.20), (0, 0.215)],
        BRASS,
        METAL,
        18,
        gloss=3,
    )
    M.lathe((0, 1.76, 0.30), [(0, 0.19), (0.06, 0.15), (0.074, 0.08), (0.11, 0.004)], "#7a5a24", METAL, 16)
    M.tube(
        [(0, 1.88, 0.30), (0, 1.74, 0.30), (0.01, 1.45, 0.31), (-0.005, 1.22, 0.30)],
        0.009,
        "#d9c49a",
        TARP,
        6,
    )
    M.lathe((-0.005, 1.19, 0.30), [(0, -0.02), (0.02, 0), (0, 0.03)], "#c9462c", TARP, 8)
    M.solid(-0.12, 0, -0.12, 0.12, 2, 0.38, "low")
    M.pop()
    # signs
    M.decal((700, 1070, 490, 150), (-12.1, 3.55, -4.975), 2.70, 0.826, thick=0.03)
    M.decal((700, 1230, 300, 80), (-14.6, 2.60, -4.975), 1.02, 0.272, thick=0.02)
    M.decal((1010, 1320, 180, 120), (-9.15, 3.16, -4.975), 0.90, 0.60, thick=0.02)
    M.decal((1200, 1250, 420, 560), (-7.325, 1.78, -2.6), 0.62, 0.827, "-x", thick=0.012)
    M.decal((1010, 1230, 180, 80), (-6.978, 2.62, 0), 0.0001, 0.0001, "+x")
    # floodlamps
    for x, z in ((-15.6, -3.9), (-9.2, -2.6)):
        M.cyl((x, H - 0.2, z), (x, 4.86, z), 0.014, 0.014, IRON, METAL, 6)
        M.lathe(
            (x, 4.52, z),
            [(0.27, 0.0), (0.24, 0.05), (0.11, 0.17), (0.07, 0.30), (0.0, 0.34)],
            "#2d5a50",
            METAL,
            20,
            gloss=1,
        )
        M.lathe((x, 4.52, z), [(0, 0.02), (0.235, 0.02)], "#fff1cf", GLOW, 18, dens=0.3)
    # clutter: shovel, salt bin, sledge, ropes
    M.push(-8.0, 0, 2.7)
    M.cyl((0.10, 0.32, 0), (0.36, 1.30, 0.05), 0.016, 0.016, OAK, GRAIN, 8)
    M.box((0.055, 0.17, -0.01), (0.03, 0.34, 0.27), "#6f8088", METAL, "y", 0.008, R=Rot("z", -14))
    M.pop()
    M.push(-7.72, 0, 3.85)
    M.box((0, 0.34, 0), (0.66, 0.68, 1.0), "#d8a93a", METAL, "z", 0.030)
    M.box((-0.02, 0.72, 0), (0.74, 0.09, 1.08), "#c2922c", METAL, "z", 0.030)
    snowpile(M, (0, 0.76, 0.05), (0.34, 0.09, 0.50), 5, tris=240, res=0.04)
    M.solid(-0.4, 0, -0.55, 0.4, 0.9, 0.55, "low")
    M.pop()
    M.push(-16.55, 0, -2.6)
    [
        M.torus((0.05, 0.09 + i * 0.055, 0), 0.24 - 0.01 * (i % 2), 0.034, "#c9a868", TARP, 20, 6)
        for i in range(5)
    ]
    M.solid(-0.25, 0, -0.3, 0.35, 0.4, 0.3, "low")
    M.pop()
    M.push(-16.75, 0, -0.6)
    M.box((0.03, 0.75, 0), (0.10, 1.5, 0.46), "#a5332a", METAL, "y", 0.018, R=Rot("z", -7))
    M.pop()
    M.push(-12.7, 1.45, -4.93)
    M.box((0, 0, 0), (0.52, 0.70, 0.16), STEEL, METAL, "y", 0.018)
    [
        M.lathe(
            (-0.12 + 0.12 * i, 0.12, 0.085),
            [(0, 0.0), (0.030, 0.0), (0.026, 0.02), (0, 0.022)],
            c,
            GLOW if i == 0 else METAL,
            10,
            axis="z",
            gloss=1,
        )
        for i, c in enumerate((VERM, "#e2b04a", "#3f7a5c"))
    ]
    M.tube([(0, 0.35, 0), (0, 2.4, 0), (0.6, 2.55, 0), (4, 2.55, 0)], 0.020, IRON, METAL, 6)
    M.box((0, -0.14, 0.085), (0.28, 0.18, 0.02), CREAM, METAL, "x", 0.006)
    M.pop()
    # snow blown in
    for c, r, s in (
        ((-8.4, 0, 4.6), (0.9, 0.26, 0.5), 1),
        ((-16.2, 0, 4.4), (1.0, 0.36, 0.8), 2),
        ((-16.6, 0, 1.6), (0.5, 0.22, 1.1), 4),
        ((-10.3, 0, 4.75), (0.6, 0.14, 0.32), 6),
        ((-14.9, 0, 4.7), (0.45, 0.16, 0.4), 7),
    ):
        snowpile(M, c, r, s)
    icicles(M, -17.2, -7.2, 6.10, 6.06, 34, 0.62)
    # overhead: sheaves and the two dock rails
    for x in (-13.45, -11.95):
        M.box((x, 5.42, 1.9), (0.10, 0.16, 8.0), IRON, METAL, "z", 0.010)
        for z in (-1.4, 0.2):
            M.lathe(
                (x, 5.68, z),
                [
                    (0, -0.04),
                    (0.20, -0.04),
                    (0.23, -0.045),
                    (0.20, -0.012),
                    (0.20, 0.012),
                    (0.23, 0.045),
                    (0.20, 0.04),
                    (0, 0.04),
                ],
                "#7a5238",
                METAL,
                18,
                axis="x",
            )
        for z in (-1.6, 1.6, 4.6):
            M.box((x, 5.80, z), (0.06, 0.70, 0.06), IRON, METAL, "y", 0.006)
    for x in (-13.45, -11.95):
        M.tube(
            [(x, 5.92, -5.0), (x, 5.92, 0.2), (x, 5.55, 3.2), (x, 5.50, 6.2)],
            0.018,
            "#20252a",
            METAL,
            6,
            dens=0.2,
        )


# ------------------------------------------------------------------ winch room
def winch():
    M = W
    H = 4.1
    x0, x1, z0, z1 = -17, -11, -10.6, -5.3
    floor(M, x0, z0, x1, z1, 0, "#8b8580", TILES)
    D = [(-15.25, -13.95, 0, 2.25)]
    for ax, at, a, b, sg, op in (
        ("z", z0, x0, x1, 1, []),
        ("x", x0, z0, z1, 1, []),
        ("x", x1, z0, z1, -1, []),
        ("z", z1, x0, x1, -1, D),
    ):
        walls(M, ax, at, a, b, 0, 1.25, "#3d6f6e", PLASTER, sg, op)
        walls(M, ax, at, a, b, 1.25, 1.33, DARK, PLASTER, sg, op)
        walls(M, ax, at, a, b, 1.33, H, "#dccfae", PLASTER, sg, op)
    floor(M, x0, z0, x1, z1, H, "#8f6b48", BOARDS, flip=True)
    [M.box((x, H - 0.14, -7.95), (0.16, 0.26, 5.3), STEEL, METAL, "z", 0.012) for x in (-15.6, -13.2, -11.8)]
    M.solid(-17.3, 0, -10.9, -11, 5, -10.6, "wall")
    M.solid(-17.3, 0, -10.6, -17, 5, -5.3, "wall")
    M.solid(-11, 0, -10.6, -10.7, 5, -5.3, "wall")
    # bed, stand, motor
    cx, cy, cz = -13.35, 1.72, -9.55
    M.box((cx, 0.14, cz), (3.7, 0.28, 1.15), CONC, CONCRETE, "x", 0.030)
    for z in (cz - 0.40, cz + 0.40):
        M.tube([(cx - 0.75, 0.28, z), (cx - 0.10, cy - 0.10, z)], 0.06, GREEN, METAL, 8)
        M.tube([(cx + 0.75, 0.28, z), (cx + 0.10, cy - 0.10, z)], 0.06, GREEN, METAL, 8)
        M.lathe(
            (cx, cy, z),
            [(0, -0.09), (0.17, -0.09), (0.19, -0.05), (0.19, 0.05), (0.17, 0.09), (0, 0.09)],
            GREEN,
            METAL,
            18,
            axis="z",
            gloss=1,
        )
    M.push(cx - 2.35, 0, cz + 0.05)
    M.lathe(
        (0, 0.62, 0),
        [
            (0, -0.52),
            (0.24, -0.52),
            (0.30, -0.44),
            (0.30, 0.36),
            (0.24, 0.46),
            (0.09, 0.48),
            (0.09, 0.62),
            (0, 0.62),
        ],
        "#355f6b",
        METAL,
        18,
        axis="x",
        gloss=1,
    )
    [
        M.box(
            (0.0, 0.62 + np.sin(t) * 0.31, np.cos(t) * 0.31),
            (0.76, 0.022, 0.045),
            "#2c4f59",
            METAL,
            "x",
            0.004,
            R=Rot("x", -np.degrees(t) + 90),
        )
        for t in np.linspace(0.2, 2.94, 9)
    ]
    M.box((0, 0.20, 0), (0.80, 0.40, 0.50), CONC, CONCRETE, None, 0.02)
    M.box((-0.10, 1.0, 0), (0.26, 0.18, 0.24), "#355f6b", METAL, None, 0.02)
    M.solid(-0.6, 0, -0.4, 0.7, 1.1, 0.4, "low")
    M.pop()
    M.solid(cx - 1.5, 0, cz - 0.6, cx + 2.1, 2.6, cz + 0.62, "low")
    # brake frame on the wheel's right-hand rim
    bx = cx + 1.42
    M.push(bx + 0.12, 0, cz)
    M.box((0.18, 0.95, 0), (0.18, 1.55, 0.46), "#3f7a5c", METAL, "y", 0.022, gloss=1)
    M.box((0.02, 1.72, 0), (0.50, 0.16, 0.42), "#3f7a5c", METAL, "x", 0.022, gloss=1)
    M.tube([(0.18, 1.70, 0.0), (0.20, 2.25, 0), (-0.02, 2.42, 0)], 0.040, "#3f7a5c", METAL, 8)
    M.cyl((0.18, 1.80, 0.0), (0.18, 2.20, 0.0), 0.085, 0.085, "#8f9a98", METAL, 14, gloss=1)
    [M.torus((0.18, 1.84 + i * 0.052, 0), 0.088, 0.014, "#5e686a", METAL, 16, 6) for i in range(7)]
    M.box((0.30, 0.45, 0.0), (0.10, 0.40, 0.30), BRASS, METAL, "y", 0.014, gloss=3)
    M.pop()
    # rope through the wall
    M.tube(
        [(cx - 1.30, cy, cz), (cx - 1.30, 3.6, cz), (-13.45, 3.95, -8.0), (-13.45, 3.98, -5.3)],
        0.018,
        "#20252a",
        METAL,
        6,
        dens=0.3,
    )
    M.tube(
        [(cx + 1.30, cy + 0.4, cz), (cx + 1.30, 3.6, cz), (-11.95, 3.95, -8.0), (-11.95, 3.98, -5.3)],
        0.018,
        "#20252a",
        METAL,
        6,
        dens=0.3,
    )
    # control desk by the west wall, facing the wheel
    M.push(-15.95, 0, -7.15, ry=118)
    M.box((0, 0.44, -0.05), (1.30, 0.88, 0.56), STEEL, METAL, "y", 0.022)
    M.box((0, 0.93, -0.04), (1.38, 0.05, 0.70), OAK, GRAIN, "x", 0.012)
    M.box((0, 1.12, -0.24), (1.30, 0.44, 0.20), STEEL, METAL, "x", 0.018, R=Rot("x", -14))
    for i, px in enumerate(((430, 1340, 128, 128), (560, 1340, 128, 128))):
        M.push(-0.36 + i * 0.32, 1.16, -0.128, rx=-14)
        M.lathe(
            (0, 0, 0),
            [(0, 0.0), (0.128, 0.0), (0.130, 0.022), (0.112, 0.028)],
            BRASS,
            METAL,
            18,
            axis="z",
            gloss=3,
        )
        M.decal(px, (0, 0, 0.014), 0.226, 0.226)
        M.pop()
    for i, c in enumerate((VERM, "#e2b04a", "#3f7a5c")):
        M.push(0.24 + i * 0.13, 1.20, -0.120, rx=-14)
        M.lathe(
            (0, 0, 0),
            [(0, 0.0), (0.030, 0.0), (0.030, 0.02), (0.024, 0.034), (0, 0.038)],
            c,
            METAL,
            10,
            axis="z",
            gloss=1,
        )
        M.pop()
    M.push(0.30, 0.957, 0.10, ry=-10)
    M.box((0, 0.012, 0), (0.46, 0.020, 0.33), "#5a3a28", PLASTER, bev=0.004)
    M.decal((0, 1250, 420, 300), (0, 0.0245, 0), 0.43, 0.307, "up")
    M.pop()
    M.lathe(
        (-0.56, 0.955, 0.02),
        [(0, 0), (0.07, 0), (0.07, 0.012), (0.015, 0.03), (0.012, 0.26)],
        BRASS,
        METAL,
        12,
        gloss=3,
    )
    M.lathe(
        (-0.56, 1.20, 0.02),
        [(0.105, 0.0), (0.09, 0.04), (0.03, 0.085), (0, 0.09)],
        "#2f6f55",
        PLASTER,
        14,
        gloss=1,
    )
    M.lathe((-0.56, 1.20, 0.02), [(0, 0.01), (0.095, 0.01)], "#ffe9b8", GLOW, 12, dens=0.3)
    M.pop()
    M.solid(-16.45, 0, -7.95, -15.55, 1.3, -6.35, "low")
    # tool cabinet, chain hoist, calendar, pipes
    M.push(-11.32, 0, -6.65, ry=-90)
    M.box((0, 0.92, 0), (1.10, 1.84, 0.50), "#8f2f25", METAL, "y", 0.022)
    [M.box((s * 0.272, 0.95, 0.256), (0.51, 1.66, 0.020), "#a5392b", METAL, "y", 0.010) for s in (1, -1)]
    [M.box((s * 0.05, 0.98, 0.272), (0.018, 0.16, 0.02), BRASS, METAL, "y", 0.004, gloss=3) for s in (1, -1)]
    M.box((0.2, 1.93, 0), (0.44, 0.18, 0.30), "#c9b184", TARP, None, 0.006, 0.02)
    M.box((-0.28, 1.90, 0.02), (0.34, 0.12, 0.24), STEEL, METAL, None, 0.012)
    M.pop()
    M.solid(-11.6, 0, -7.25, -11, 2, -6.05, "low")
    [
        M.tube(
            [(-16.93, h, -5.6), (-16.93, h, -10.2), (-16.4, h, -10.53), (-11.3, h, -10.53)],
            0.030 if h > 3 else 0.022,
            c,
            METAL,
            8,
        )
        for h, c in ((3.42, "#a5392b"), (3.26, "#3d6f6e"), (2.95, "#8f9a98"))
    ]
    M.tube([(-12.2, 3.8, -7.6), (-12.2, 2.6, -7.6)], 0.010, "#8f9a98", METAL, 5)
    [
        M.torus(
            (-12.2, 2.56 - i * 0.052, -7.6),
            0.024,
            0.0065,
            "#8f9a98",
            METAL,
            10,
            5,
            axis="x" if i % 2 else "z",
            dens=0.3,
        )
        for i in range(12)
    ]
    M.tube(
        [
            (-12.2, 1.94, -7.6),
            (-12.2, 1.86, -7.6),
            (-12.13, 1.80, -7.6),
            (-12.16, 1.74, -7.6),
            (-12.22, 1.76, -7.6),
        ],
        0.016,
        "#8f9a98",
        METAL,
        6,
    )
    cage(M, -14.9, 3.35, -7.3)
    cage(M, -12.3, 3.35, -8.6)
    [M.tube([(x, 3.45, z), (x, 4.0, z)], 0.010, IRON, METAL, 5) for x, z in ((-14.9, -7.3), (-12.3, -8.6))]
    M.push(-15.9, 0, -9.9)
    M.lathe(
        (0, 0, 0),
        [(0, 0), (0.17, 0), (0.18, 0.01), (0.20, 0.34), (0.18, 0.35), (0.17, 0.03), (0, 0.02)],
        "#8f9a98",
        METAL,
        14,
    )
    M.pop()
    M.push(-15.45, 0, -10.2, ry=12)
    M.box((0, 0.13, 0), (0.5, 0.26, 0.26), "#a5392b", METAL, "x", 0.014)
    M.tube([(-0.16, 0.26, 0), (-0.12, 0.34, 0), (0.12, 0.34, 0), (0.16, 0.26, 0)], 0.012, IRON, METAL, 6)
    M.solid(-0.7, 0, -0.2, 0.3, 0.4, 0.4, "low")
    M.pop()
    # stool
    M.push(-15.1, 0, -6.55)
    M.lathe(
        (0, 0.60, 0), [(0, 0), (0.17, 0.0), (0.18, 0.015), (0.17, 0.035), (0, 0.045)], "#7c2f33", TARP, 16
    )
    [
        M.cyl(
            (np.cos(t) * 0.09, 0.60, np.sin(t) * 0.09),
            (np.cos(t) * 0.19, 0, np.sin(t) * 0.19),
            0.013,
            0.013,
            IRON,
            METAL,
            6,
        )
        for t in (0.4, 1.97, 3.54, 5.11)
    ]
    M.torus((0, 0.2, 0), 0.155, 0.009, IRON, METAL, 16, 5)
    M.solid(-0.18, 0, -0.18, 0.18, 0.6, 0.18, "low")
    M.pop()


# ------------------------------------------------------------------ shed with car 2
def shed():
    M = W
    H = 4.4
    x0, x1, z0, z1 = -10.7, -2.6, -11.2, -5.3
    SK = (-6.9, -4.3, -9.2, -7.4)
    floor(M, x0, z0, x1, z1, 0, "#8a8782", CONCRETE)
    D = [(-10.35, -7.95, 0, 2.75)]
    for ax, at, a, b, sg, op in (
        ("z", z0, x0, x1, 1, []),
        ("x", x0, z0, z1, 1, []),
        ("x", x1, z0, z1, -1, []),
        ("z", z1, x0, x1, -1, D),
    ):
        walls(M, ax, at, a, b, 0, 0.7, "#8d908d", CONCRETE, sg, op)
        walls(M, ax, at, a, b, 0.7, H, "#7d6550", BOARDS, sg, op, True)
    tl = TILE[BOARDS]
    for a, b, c, d in (
        (x0, z0, SK[0], z1),
        (SK[1], z0, x1, z1),
        (SK[0], z0, SK[1], SK[2]),
        (SK[0], SK[3], SK[1], z1),
    ):
        floor(M, a, b, c, d, H, "#8a6f55", BOARDS, flip=True)
    for a, b, h in (
        ((SK[0] + SK[1]) / 2, SK[2], (SK[1] - SK[0] + 0.2, 0.35, 0.10)),
        ((SK[0] + SK[1]) / 2, SK[3], (SK[1] - SK[0] + 0.2, 0.35, 0.10)),
        (SK[0], (SK[2] + SK[3]) / 2, (0.10, 0.35, SK[3] - SK[2])),
        (SK[1], (SK[2] + SK[3]) / 2, (0.10, 0.35, SK[3] - SK[2])),
        ((SK[0] + SK[1]) / 2, (SK[2] + SK[3]) / 2, (0.06, 0.10, SK[3] - SK[2])),
    ):
        M.box((a, H + 0.10, b), h, DARK, GRAIN, None, 0.010)
    [M.box((x, H - 0.15, -8.25), (0.16, 0.26, 5.9), DARK, GRAIN, "z", 0.014) for x in (-9.7, -7.6, -3.6)]
    [
        M.box((x, H / 2, z), (0.14, H, 0.14), DARK, GRAIN, "y", 0.012)
        for x in (-10.6, -2.7)
        for z in (-11.1, -8.2)
    ]
    M.solid(-10.7, 0, -11.5, -2.6, 5, -11.2, "wall")
    M.solid(-2.6, 0, -11.2, -2.3, 5, -5, "wall")
    M.solid(-7.95, 0, -5.3, -2.3, 5, -4.8, "wall")
    # car 2 on trestles, half under its sheet
    M.push(-5.55, 0.34, -8.35, ry=90)
    car_body(M, 2, "#b5543c", "#dccfae", lit=False, detail=True)
    M.pop()
    M.solid(-7.45, 0, -9.6, -3.6, 3, -7.1, "low")
    for x in (-6.75, -4.35):
        for z in (-9.0, -7.7):
            M.box((x, 0.17, z), (0.24, 0.34, 0.24), OAK, GRAIN, "y", 0.012)
        M.box((x, 0.30, -8.35), (0.20, 0.08, 1.9), OAK, GRAIN, "z", 0.010)
    t = Part("t", 0, None, 0.045, 5200)
    bx = sbox((0, 0, 0), (1.26, 1.30, 1.10), 0.30)

    def drape(P):
        q = P.copy()
        f = sstep(0.5, -1.25, P[..., 1])
        s = np.sin(P[..., 0] * 7.5 + noise(P * 1.3) * 2.4) * (np.abs(P[..., 2]) > 0.9) + np.sin(
            P[..., 2] * 8.5 + noise(P * 1.7) * 2.4
        ) * (np.abs(P[..., 0]) > 1.05)
        return bx(P) - 0.05 * s * f - 0.12 * f - noise(P * 3) * 0.02

    t.add(drape, 0)
    t.sub(lambda P: bx(P) + 0.028, 0.004)
    t.clip(lambda P: -(P[..., 0] + 0.62 + 0.20 * np.sin(P[..., 1] * 2.4 + 1.0) - 0.16 * P[..., 1]), 0.02)
    t.clip(lambda P: -(P[..., 1] + 1.16 + 0.10 * np.sin(P[..., 0] * 5) + 0.06 * np.sin(P[..., 2] * 7)), 0.01)
    M.push(-5.10, 1.60, -8.35)
    M.sdfm(t, (-1.5, -1.6, -1.6), (1.7, 1.6, 1.6), "#a9a98f", TARP)
    M.pop()
    # signal bell bolted to the car's front, cord hanging free
    M.push(-7.42, 0, -7.62)
    M.tube([(0.14, 2.28, 0), (-0.12, 2.34, 0), (-0.17, 2.28, 0)], 0.014, IRON, METAL, 7)
    M.lathe(
        (-0.17, 2.02, 0),
        [(0.112, 0.0), (0.100, 0.02), (0.078, 0.075), (0.066, 0.145), (0.042, 0.19), (0, 0.205)],
        "#b98a3a",
        METAL,
        18,
        gloss=3,
    )
    M.lathe((-0.17, 2.02, 0), [(0, 0.18), (0.06, 0.14), (0.07, 0.08), (0.105, 0.004)], "#6b4e20", METAL, 16)
    M.tube(
        [(-0.17, 2.12, 0), (-0.17, 2.0, 0), (-0.16, 1.7, 0.01), (-0.18, 1.42, -0.005)],
        0.008,
        "#c8b48c",
        TARP,
        6,
    )
    M.pop()
    # candle and dried flowers
    M.push(-8.45, 0, -10.45)
    M.lathe((0, 0.46, 0), [(0, 0), (0.17, 0), (0.175, 0.015), (0.17, 0.035), (0, 0.035)], OAK, GRAIN, 16)
    [
        M.cyl(
            (np.cos(t) * 0.10, 0.46, np.sin(t) * 0.10),
            (np.cos(t) * 0.16, 0, np.sin(t) * 0.16),
            0.016,
            0.013,
            OAK,
            GRAIN,
            7,
        )
        for t in (0.5, 2.6, 4.7)
    ]
    M.lathe((0.02, 0.495, 0.05), [(0, 0), (0.055, 0), (0.058, 0.012), (0, 0.014)], BRASS, METAL, 12, gloss=3)
    M.lathe(
        (0.02, 0.505, 0.05),
        [(0, 0.0), (0.026, 0.0), (0.026, 0.085), (0.018, 0.092), (0, 0.088)],
        "#efe2c0",
        PLASTER,
        10,
    )
    for i in range(9):
        a = -0.6 + i * 0.16
        M.tube(
            [
                (-0.10, 0.505, -0.03),
                (-0.10 + a * 0.10, 0.62, -0.05),
                (-0.10 + a * 0.26, 0.72 + 0.03 * (i % 3), -0.07),
            ],
            0.0035,
            "#7d7444",
            TARP,
            4,
            dens=0.4,
        )
        M.lathe(
            (-0.10 + a * 0.26, 0.72 + 0.03 * (i % 3), -0.07),
            [(0, -0.012), (0.014, 0), (0.010, 0.014), (0, 0.018)],
            ["#7c2f33", "#b5763a", "#c9b184"][i % 3],
            TARP,
            7,
            dens=0.4,
        )
    M.decal((1630, 1820, 400, 220), (0.085, 0.60, -0.085), 0.17, 0.0935, tilt=4)
    M.solid(-0.2, 0, -0.2, 0.2, 0.8, 0.2, "low")
    M.pop()
    # shelf of spares
    M.push(-10.42, 0, -7.9, ry=90)
    for y in (0.38, 0.88, 1.38, 1.88):
        M.box((0, y, 0), (1.9, 0.035, 0.44), STEEL, METAL, "x", 0.006)
    for x in (-0.93, 0.93):
        [M.box((x, 1.0, z), (0.045, 2.0, 0.045), STEEL, METAL, "y", 0.005) for z in (-0.19, 0.19)]
    M.box((-0.55, 0.52, 0), (0.5, 0.24, 0.32), "#c9b184", TARP, None, 0.005, 0.02)
    M.box((0.40, 0.50, 0), (0.62, 0.20, 0.34), OAK, BOARDS8, "x", 0.006, 0.02)
    M.torus((-0.58, 1.02, 0), 0.15, 0.040, "#2b3134", METAL, 18, 7)
    M.box((0.05, 1.0, 0), (0.34, 0.20, 0.28), "#a5392b", METAL, None, 0.012, 0.02)
    M.lathe(
        (0.62, 0.90, 0),
        [(0, 0), (0.09, 0), (0.09, 0.16), (0.03, 0.20), (0.03, 0.24), (0, 0.24)],
        "#35566b",
        METAL,
        12,
    )
    M.box((-0.60, 1.48, 0), (0.44, 0.16, 0.30), "#c9b184", TARP, None, 0.005, 0.02)
    [
        M.lathe(
            (-0.75 + i * 0.16, 1.90, 0.02),
            [(0, 0), (0.05, 0), (0.05, 0.12), (0, 0.121)],
            ["#e2b04a", "#8f2f25", "#2f6460"][i],
            METAL,
            10,
        )
        for i in range(3)
    ]
    M.tube([(0.2, 1.95, 0.0), (0.8, 1.95, 0.05)], 0.05, "#8f9a98", METAL, 9)
    M.solid(-1, 0, -0.26, 1, 2, 0.3, "low")
    M.pop()
    # leaning ladder, old skis, crate
    M.push(-3.0, 0, -6.1)
    [
        M.box((-0.10 + z * 0.0, 1.45, z), (0.05, 3.0, 0.07), OAK, GRAIN, "y", 0.008, R=Rot("z", -7))
        for z in (-0.22, 0.22)
    ]
    [
        M.cyl(
            (-0.10 + 0.12 * (0.45 - (0.3 + i * 0.3) / 3 * 0.98) * 1.0 + 0.05, 0.3 + i * 0.32, -0.2),
            (-0.10 + 0.12 * (0.45 - (0.3 + i * 0.3) / 3 * 0.98) + 0.05, 0.3 + i * 0.32, 0.2),
            0.016,
            0.016,
            OAK,
            GRAIN,
            6,
        )
        for i in range(8)
    ]
    M.pop()
    M.push(-3.2, 0, -10.5)
    M.box((0, 0.3, 0), (0.8, 0.6, 0.7), OAK, BOARDS8, "x", 0.010, 0.01)
    M.box((-0.05, 0.72, 0.05), (0.55, 0.24, 0.45), "#c9b184", TARP, None, 0.006, 0.04)
    M.solid(-0.45, 0, -0.4, 0.45, 0.8, 0.4, "low")
    M.pop()


# ------------------------------------------------------------------ cable car
def car_body(M, num, red, cream, lit=True, detail=True):
    """origin at floor centre; length along z, door on +x"""
    o = Part("c", 0, None, 0.024, 9000)
    o.add(sbox((0, 1.20, 0), (1.10, 1.18, 1.70), 0.30), 0)
    inn = sbox((0, 1.20, 0), (1.035, 1.10, 1.635), 0.25)
    o.sub(inn, 0.01)
    for s in (1, -1):
        for z in (-1.02, 0, 1.02):
            if s == 1 and z == 0:
                continue
            o.sub(sbox((s * 1.1, 1.50, z), (0.3, 0.36, 0.40), 0.09), 0.006)
        for x in (-0.50, 0.50):
            o.sub(sbox((x, 1.50, s * 1.7), (0.40, 0.36, 0.3), 0.09), 0.006)
    o.sub(sbox((1.1, 1.06, 0), (0.3, 0.97, 0.44), 0.09), 0.006)
    rc, cc, wd = hexc(red), hexc(cream), hexc("#a9743f")

    def col(v, n):
        ins = inn(v) < 0.012
        c = np.repeat(rc[None], len(v), 0)
        y = v[:, 1]
        c[(y > 2.02)] = cc
        c[(np.abs(y - 1.05) < 0.030)] = cc
        c[ins & (y < 1.08)] = wd
        c[ins & (y >= 1.08)] = cc
        c[(~ins) & (y < 0.13)] = hexc("#3b4247")
        return c

    M.sdfm(o, (-1.2, -0.05, -1.8), (1.2, 2.5, 1.8), col, METAL, gloss=1)
    fr = "#efe0b8" if num == 1 else "#cfc2a0"

    def rrect(c, ax, hw, hh, r=0.09, t=0.016):
        p = []
        for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for a in (0, 30, 60, 90):
                t_ = np.radians(a0 + a)
                p.append((qx * (hw - r) + np.cos(t_) * r, qy * (hh - r) + np.sin(t_) * r))
        p.append(p[0])
        p.append(p[1])
        M.tube(
            [(c[0], c[1] + b, c[2] + a) if ax == "x" else (c[0] + a, c[1] + b, c[2]) for a, b in p],
            t,
            fr,
            METAL,
            6,
            dens=0.6,
        )

    for s in (1, -1):
        for z in (-1.02, 0, 1.02):
            if s == 1 and z == 0:
                continue
            rrect((s * 1.095, 1.50, z), "x", 0.41, 0.37)
        for x in (-0.50, 0.50):
            rrect((x, 1.50, s * 1.695), "z", 0.41, 0.37)
    rrect((1.095, 1.06, 0), "x", 0.45, 0.98)
    # floor boards, benches, rails
    M.box((0, 0.115, 0), (2.02, 0.03, 3.2), "#8a6242", BOARDS8, "z", 0.004)
    for s in (1, -1):
        for a, b in ((-1.58, 1.58),) if s == -1 else ((-1.58, -0.56), (0.56, 1.58)):
            M.box((s * 0.84, 0.52, (a + b) / 2), (0.36, 0.045, b - a), HONEY, BOARDS8, "z", 0.010)
            M.box((s * 0.99, 0.80, (a + b) / 2), (0.045, 0.34, b - a), HONEY, BOARDS8, "z", 0.010)
            [
                M.box((s * 0.80, 0.32, z), (0.26, 0.38, 0.04), IRON, METAL, "y", 0.005)
                for z in (a + 0.12, b - 0.12)
            ]
    [M.tube([(x, 2.06, -1.5), (x, 2.06, 1.5)], 0.014, BRASS, METAL, 7, gloss=3) for x in (-0.42, 0.42)]
    [
        M.tube([(x, 2.06, z), (x, 2.27, z)], 0.010, BRASS, METAL, 6, gloss=3)
        for x in (-0.42, 0.42)
        for z in (-1.3, 0, 1.3)
    ]
    M.box((0, 2.275, 0), (0.60, 0.03, 0.60), fr, METAL, None, 0.010)
    M.lathe(
        (0, 2.24, 1.05),
        [(0, -0.045), (0.07, -0.035), (0.09, 0), (0.09, 0.03)],
        "#ffe9b8" if lit else "#8f8a78",
        GLOW if lit else METAL,
        14,
        dens=0.3,
    )
    # outside trim: bumper, number, roof hatch, rack, hanger
    M.box((0, 0.10, 0), (2.26, 0.09, 3.46), IRON, METAL, "z", 0.030)
    for s in (1, -1):
        M.decal(
            (1630 if num == 1 else 1770, 1500, 128, 128),
            (0, 0.72, s * 1.716),
            0.40,
            0.40,
            "+z" if s == 1 else "-z",
            thick=0.012,
        )
    M.box((0, 2.40, 0.45), (0.66, 0.07, 0.66), cream, METAL, None, 0.022)
    M.box((0, 2.445, 0.45), (0.10, 0.03, 0.20), IRON, METAL, None, 0.006)
    if detail:
        [
            M.tube(
                [(x, 2.36, -1.35), (x, 2.47, -1.35), (x, 2.47, 1.35), (x, 2.36, 1.35)], 0.013, IRON, METAL, 6
            )
            for x in (-0.80, 0.80)
        ]
        [M.box((0, 2.47, z), (1.6, 0.02, 0.05), OAK, GRAIN, "x", 0.004) for z in (-1.2, -0.85, -0.5, 1.1)]
    if num == 1:
        for z in (-0.34, 0.34):
            M.tube(
                [(0, 2.36, z * 2.1), (0, 2.62, z * 1.4), (0, 2.9, z * 0.5), (0, 3.25, 0)],
                0.050,
                STEEL,
                METAL,
                9,
            )
        M.box((0, 4.10, 0), (0.13, 1.75, 0.20), STEEL, METAL, "y", 0.020)
        M.box((0, 5.06, 0), (0.12, 0.20, 1.10), STEEL, METAL, "z", 0.020)
        for z in (-0.44, -0.15, 0.15, 0.44):
            M.lathe(
                (0, 5.22, z),
                [
                    (0, -0.03),
                    (0.115, -0.03),
                    (0.13, -0.035),
                    (0.108, -0.008),
                    (0.108, 0.008),
                    (0.13, 0.035),
                    (0.115, 0.03),
                    (0, 0.03),
                ],
                "#2b3134",
                METAL,
                14,
                axis="x",
            )
        M.torus((0.0, 3.02, 0), 0.10, 0.02, BRASS, METAL, 14, 6, axis="x", gloss=3)


# ------------------------------------------------------------------ deck and outside
def outside():
    M = W
    y = -0.02
    floor(M, -6.9, 4.7, 7.3, 8.5, -0.02, SNOWC, SNOW, 2.4, dens=0.8)
    M.box((0.2, -0.14, 6.6), (14.4, 0.22, 4.0), DARK, BOARDS, "x", 0.02, dens=0.4)

    def post(x, z):
        M.box((x, 0.52, z), (0.10, 1.10, 0.10), DARK, GRAIN, "y", 0.012)
        snowpile(M, (x, 1.07, z), (0.075, 0.055, 0.075), x, tris=60, res=0.03)

    xs = np.linspace(-6.7, 7.1, 9)
    for x in xs:
        post(x, 8.35)
    for z in (5.1, 6.7):
        post(-6.7, z)
        post(7.1, z)
    M.box((0.2, 1.03, 8.35), (13.8, 0.06, 0.14), DARK, GRAIN, "x", 0.012)
    snowpile(M, (-3.2, 1.055, 8.35), (3.3, 0.075, 0.085), 2, tris=420, res=0.045)
    snowpile(M, (3.8, 1.055, 8.35), (3.1, 0.065, 0.085), 9, tris=420, res=0.045)
    for x in (-6.7, 7.1):
        M.box((x, 1.03, 6.7), (0.14, 0.06, 3.3), DARK, GRAIN, "z", 0.012)
        snowpile(M, (x, 1.055, 6.7), (0.085, 0.07, 1.5), x + 3, tris=220, res=0.04)
    for h in (0.72, 0.42):
        M.tube(
            [(-6.7, h, 4.9), (-6.7, h, 8.35), (7.1, h, 8.35), (7.1, h, 4.9)], 0.012, IRON, METAL, 6, dens=0.4
        )
    M.solid(-7, 0, 8.25, 7.4, 1.1, 8.6, "low")
    M.solid(-7.0, 0, 4.7, -6.6, 1.1, 8.5, "low")
    M.solid(7.0, 0, 4.7, 7.4, 1.1, 8.5, "low")
    # telescope
    M.push(0.9, 0, 7.65)
    M.lathe(
        (0, 0, 0),
        [
            (0, 0),
            (0.19, 0),
            (0.20, 0.03),
            (0.09, 0.07),
            (0.055, 0.16),
            (0.05, 0.98),
            (0.075, 1.02),
            (0.075, 1.10),
            (0, 1.11),
        ],
        VERM,
        METAL,
        16,
        gloss=1,
    )
    M.push(0, 1.24, 0, rx=8)
    M.lathe(
        (0, 0, 0),
        [
            (0, -0.30),
            (0.040, -0.30),
            (0.045, -0.24),
            (0.055, -0.22),
            (0.075, -0.05),
            (0.090, 0.0),
            (0.105, 0.24),
            (0.120, 0.25),
            (0.120, 0.32),
            (0.10, 0.325),
            (0.095, 0.30),
            (0, 0.30),
        ],
        "#efe0b8",
        METAL,
        18,
        axis="z",
        gloss=1,
    )
    M.pop()
    M.box((0, 1.10, 0), (0.05, 0.14, 0.16), VERM, METAL, "y", 0.012)
    M.box((0.0, 0.86, 0.075), (0.10, 0.13, 0.05), BRASS, METAL, "y", 0.010, gloss=3)
    snowpile(M, (0, 1.33, 0.1), (0.055, 0.03, 0.14), 1, tris=80, res=0.02)
    M.solid(-0.22, 0, -0.22, 0.22, 1.4, 0.3, "low")
    M.pop()
    # deck bench with snow
    M.push(-3.4, 0, 7.7, ry=180)
    [M.box((0, 0.43, -0.12 + i * 0.13), (1.7, 0.035, 0.11), OAK, GRAIN, "x", 0.008) for i in range(3)]
    [M.box((x, 0.21, 0), (0.08, 0.42, 0.36), DARK, GRAIN, "y", 0.010) for x in (-0.7, 0.7)]
    snowpile(M, (0.35, 0.44, 0), (0.48, 0.10, 0.19), 8, tris=220, res=0.035)
    M.solid(-0.9, 0, -0.25, 0.9, 0.5, 0.25, "low")
    M.pop()
    # outer walls
    HS = "#855a3c"
    op = [(4.85, 6.15, 0, 2.6)]
    walls(M, "z", 4.72, -7.3, 7.3, -0.6, 0.20, CONC, CONCRETE, 1, op, dens=0.5)
    walls(M, "x", 7.3, -4.8, 4.8, -0.6, lambda z: hallTop(z) + 0.3, HS, SHINGLE, 1, dens=0.4)
    walls(M, "z", -4.82, -2.3, 7.3, -0.6, 3.8, HS, SHINGLE, -1, dens=0.3)
    walls(M, "x", -2.3, -11.5, -4.8, -0.6, 4.75, HS, SHINGLE, 1, dens=0.3)
    walls(M, "z", -11.5, -11, -2.3, -0.6, 4.75, HS, SHINGLE, -1, dens=0.2)
    walls(M, "z", -10.9, -17.3, -11, -0.6, 4.5, HS, SHINGLE, -1, dens=0.2)
    walls(M, "x", -17.3, -10.9, -5, -0.6, 4.5, HS, SHINGLE, -1, dens=0.4)
    walls(M, "x", -17.3, -5.3, 1.0, -0.6, 6.3, HS, SHINGLE, -1, dens=0.4)
    walls(M, "x", -7.05, 4.0, 4.8, -0.6, 6.3, HS, SHINGLE, 1, dens=0.4)
    walls(M, "z", 4.8, -7.3, -7.0, -0.6, 6.3, HS, SHINGLE, 1, dens=0.5)
    walls(M, "x", -7.0, -5.3, 4.8, lambda z: hallTop(z) + 0.2, 6.3, HS, SHINGLE, 1, dens=0.4)

    # roofs: slab, fascia and thick snow
    def roof(x0, x1, z0, z1, h0, h1, ov=0.55, sn=0.34, seed=0):
        a = np.degrees(np.arctan2(h1 - h0, z1 - z0))
        L_ = np.hypot(h1 - h0, z1 - z0) + 2 * ov
        c = ((x0 + x1) / 2, (h0 + h1) / 2, (z0 + z1) / 2)
        M.box(
            (c[0], c[1] + 0.10, c[2]),
            (x1 - x0 + 2 * ov, 0.20, L_),
            "#7a4d2d",
            BOARDS,
            "x",
            0.02,
            R=Rot("x", -a),
            dens=0.35,
        )
        r = Part("s", 0, None, 0.11, 1500)
        hx, hz = (x1 - x0) / 2 + ov - 0.04, L_ / 2 - 0.02
        r.add(sbox((0, 0, 0), (hx, sn / 2, hz), 0.15), 0)
        r.disp = lambda P: noise(P * np.array([0.9, 1, 0.9], F) + seed) * 0.07 + noise(P * 2.7 + seed) * 0.03
        r.clip(lambda P: -P[..., 1] - sn / 2 + 0.03, 0.01)
        M.push(c[0], c[1] + 0.18 + sn / 2, c[2], rx=-a)
        M.sdfm(r, (-hx - 0.2, -sn, -hz - 0.2), (hx + 0.2, sn, hz + 0.2), SNOWC, SNOW, dens=0.3)
        M.pop()

    roof(-7, 7.3, -4.8, 4.7, 3.75, 4.98, seed=1)
    roof(-17.3, -7, -5.3, 5.2, 6.30, 6.30, 0.75, seed=2)
    roof(-17.3, -11, -10.9, -5.3, 4.5, 4.5, 0.35, 0.30, 3)
    for a, b, c, d in (
        (-11, -11.5, -6.95, -5.2),
        (-4.25, -11.5, -2.3, -5.2),
        (-6.95, -11.5, -4.25, -9.25),
        (-6.95, -7.35, -4.25, -5.2),
    ):
        M.box(((a + c) / 2, 4.62, (b + d) / 2), (c - a, 0.16, d - b), "#7a4d2d", BOARDS, None, 0.01, dens=0.2)
        M.box(((a + c) / 2, 4.78, (b + d) / 2), (c - a, 0.22, d - b), SNOWC, SNOW, None, 0.06, dens=0.2)
    icicles(M, -7.2, 7.6, 5.02, 5.27, 40, 0.55)
    M.lathe(
        (6.12, 5.0, 0.10),
        [(0.10, 0), (0.10, 0.95), (0.15, 0.97), (0.15, 1.05), (0, 1.10)],
        "#2b3134",
        METAL,
        12,
        dens=0.3,
    )
    # legs under deck and platform
    for x in (-6.4, -3.2, 0, 3.2, 6.4):
        M.box((x, -2.2, 8.0), (0.26, 4.2, 0.26), DARK, GRAIN, "y", 0.02, dens=0.2)
        M.box((x, -1.5, 6.6), (0.14, 0.16, 3.6), DARK, GRAIN, "z", 0.01, R=Rot("x", -28), dens=0.2)
    M.box((-15.7, -2.6, 3.0), (2.7, 5.0, 4.4), CONC, CONCRETE, "x", 0.04, dens=0.2)
    M.box((-9.15, -2.6, 3.0), (3.7, 5.0, 4.4), CONC, CONCRETE, "x", 0.04, dens=0.2)
    M.box((-12.7, -4.1, 3.0), (3.4, 1.4, 4.4), CONC, CONCRETE, "x", 0.04, dens=0.2)


# ------------------------------------------------------------------ terrain
def terrain():
    M = W
    xs = np.concatenate([np.linspace(-90, -22, 20), np.linspace(-20, 12, 27), np.linspace(14.5, 84, 20)])
    zs = np.concatenate([np.linspace(-70, -16, 15), np.linspace(-14, 10, 20), np.linspace(11.5, 74, 30)])
    X, Z = np.meshgrid(xs, zs, indexing="ij")
    dx = np.maximum(np.maximum(-19.5 - X, X - 11), 0)
    dzN = np.maximum(-13 - Z, 0)
    dzS = np.maximum(Z - 6.5, 0)
    q = np.stack([X * 0.11, np.zeros_like(X), Z * 0.11], -1).astype(F)
    r = np.stack([X * 0.045 + 4, np.zeros_like(X), Z * 0.045], -1).astype(F)
    n = noise(q)
    r = np.abs(noise(r))
    Y = (
        -0.62
        - dzS * 1.02
        - (dzS > 0) * np.minimum(dzS, 8) * 0.35
        - dx * 0.42
        + dzN * 0.30
        - 0.004 * dx**2 * 0.3
        + n * np.minimum(1.4, (dx + dzN + dzS) * 0.12) * 1.6
        + r * np.minimum(9, (dx + dzN + dzS) * 0.35)
        - 1.4 * (dzS > 0)
    )
    bay = (X > -14.8) & (X < -10.6) & (Z > -0.5) & (Z < 12)
    Y = np.where(bay, np.minimum(Y, -4.8), Y)
    under = (X > -17.5) & (X < 7.5) & (Z > 4.6) & (Z < 9.5) & ~bay
    Y = np.where(under, np.minimum(Y, -2.2), Y)
    ins = (X > -17.2) & (X < 7.2) & (Z > -11.3) & (Z < 4.6)
    Y = np.where(ins, np.minimum(Y, -0.75), Y)
    nx, nz = X.shape
    P = np.stack([X, Y, Z], -1).reshape(-1, 3)
    id_ = lambda i, j: i * nz + j
    T = []
    for i in range(nx - 1):
        for j in range(nz - 1):
            a, b, c, d = id_(i, j), id_(i, j + 1), id_(i + 1, j + 1), id_(i + 1, j)
            T += [(a, b, c), (a, c, d)] if (i + j) % 2 else [(a, b, d), (b, c, d)]
    T = np.array(T)
    fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    fl = fn[:, 1] < 0
    T[fl] = T[fl][:, ::-1]
    fn[fl] *= -1
    N = np.zeros_like(P)
    [np.add.at(N, T[:, k], fn) for k in range(3)]
    N /= np.linalg.norm(N, axis=1, keepdims=True)
    M.add(
        P, N, P[:, [0, 2]] / TILE[SNOW] / 2, T, SNOWC, SNOW, 9, 0.045
    )  # gloss 9 marks terrain: the shader paints rock on the steep parts


# ------------------------------------------------------------------ movable props
def props():
    p = PR["car"] = Mesh()
    car_body(p, 1, "#cf4328", "#efe0b8", True)
    p = PR["cardoor"] = Mesh()
    x = 1.085  # slides along the car's side; same origin as the car
    for z in (-0.39, 0.39):
        p.box((x, 1.06, z), (0.045, 1.90, 0.10), "#cf4328", METAL, "y", 0.010, gloss=1)
    p.box((x, 0.61, 0), (0.040, 1.00, 0.72), "#cf4328", METAL, "y", 0.008, gloss=1)
    p.box((x, 1.95, 0), (0.045, 0.14, 0.80), "#efe0b8", METAL, "z", 0.010, gloss=1)
    p.box((x, 1.13, 0), (0.048, 0.08, 0.72), "#efe0b8", METAL, "z", 0.006, gloss=1)
    p.tube(
        [(x + 0.03, 0.95, 0.30), (x + 0.07, 0.95, 0.30), (x + 0.07, 1.15, 0.30), (x + 0.03, 1.15, 0.30)],
        0.011,
        BRASS,
        METAL,
        7,
        gloss=3,
    )
    p = PR["wheel"] = Mesh()
    R = 1.36
    p.torus((0, 0, 0), R, 0.060, VERM, METAL, 48, 8, axis="z", gloss=1)
    p.torus((0, 0, 0), R - 0.10, 0.035, VERM, METAL, 48, 7, axis="z", gloss=1)
    p.lathe(
        (0, 0, 0),
        [
            (R - 0.13, -0.085),
            (R + 0.05, -0.085),
            (R + 0.07, -0.05),
            (R + 0.02, -0.02),
            (R + 0.02, 0.02),
            (R + 0.07, 0.05),
            (R + 0.05, 0.085),
            (R - 0.13, 0.085),
        ],
        "#b23c26",
        METAL,
        56,
        axis="z",
        gloss=1,
    )
    p.lathe(
        (0, 0, 0),
        [
            (0, -0.16),
            (0.17, -0.16),
            (0.20, -0.12),
            (0.20, 0.12),
            (0.17, 0.16),
            (0.09, 0.17),
            (0.09, 0.24),
            (0, 0.24),
        ],
        BRASS,
        METAL,
        20,
        axis="z",
        gloss=3,
    )
    for i in range(8):
        t = i / 8 * 6.283
        c, s = np.cos(t), np.sin(t)
        p.tube(
            [(c * 0.17, s * 0.17, -0.03), (c * 0.7, s * 0.7, -0.02), (c * (R - 0.12), s * (R - 0.12), 0)],
            [0.055, 0.042, 0.050],
            "#efe0b8",
            METAL,
            8,
            gloss=1,
        )
    for i in range(16):
        t = i / 16 * 6.283 + 0.2
        p.lathe(
            (np.cos(t) * (R - 0.055), np.sin(t) * (R - 0.055), 0.088),
            [(0, 0), (0.018, 0), (0.016, 0.014), (0, 0.016)],
            IRON,
            METAL,
            6,
            axis="z",
        )

    def leaf(M, w, h, col, port=True, glass=False):
        """hinge at x=0, leaf extends to +x"""
        t = 0.05
        if glass:
            for x in (0.05, w - 0.05):
                M.box((x, h / 2, 0), (0.10, h, t), col, GRAIN, "y", 0.010)
            for y in (0.10, 1.0, h - 0.06):
                M.box((w / 2, y, 0), (w, 0.20 if y < 0.2 else 0.10, t), col, GRAIN, "x", 0.010)
        else:
            for x in (0.06, w - 0.06):
                M.box((x, h / 2, 0), (0.12, h, t), col, GRAIN, "y", 0.010)
            M.box((w / 2, 0.30, 0), (w - 0.2, 0.60, t * 0.8), col, BOARDS8, "y", 0.006)
            M.box((w / 2, 0.95, 0), (w - 0.2, 0.70, t * 0.8), col, BOARDS8, "y", 0.006)
            M.box((w / 2, h - 0.13, 0), (w - 0.2, 0.26, t), col, GRAIN, "x", 0.010)
            M.box((w / 2, 1.33, 0), (w - 0.2, 0.10, t), col, GRAIN, "x", 0.010)
            for x in (0.16, w - 0.16):
                M.box((x, 1.73, 0), (0.10, 0.72, t * 0.9), col, GRAIN, "y", 0.006)
            if port:
                M.torus((w / 2, 1.73, 0), 0.300, 0.026, BRASS, METAL, 28, 8, axis="z", gloss=3)
                [
                    M.box(
                        (w / 2 + sx * 0.285, 1.73 + sy * 0.285, 0),
                        (0.17, 0.17, t * 0.8),
                        col,
                        GRAIN,
                        "x",
                        0.004,
                        R=Rot("z", 45),
                    )
                    for sx in (1, -1)
                    for sy in (1, -1)
                ]
        for s in (1, -1):
            M.tube(
                [
                    (w - 0.06, 0.92, s * 0.025),
                    (w - 0.06, 0.92, s * 0.075),
                    (w - 0.06, 1.18, s * 0.075),
                    (w - 0.06, 1.18, s * 0.025),
                ],
                0.012,
                BRASS,
                METAL,
                7,
                gloss=3,
            )

    leaf(PR.setdefault("doorA", Mesh()), 1.08, 2.32, GREEN)
    leaf(PR.setdefault("deckdoor", Mesh()), 1.16, 2.52, "#8c4a2c", glass=True)
    leaf(PR.setdefault("winchdoor", Mesh()), 1.26, 2.22, STEEL)
    p = PR["sheddoor"] = Mesh()
    p.box((0, 1.36, 0), (1.22, 2.72, 0.07), "#8f2f25", BOARDS, "y", 0.012)
    [p.box((0, y, 0.045), (1.18, 0.14, 0.03), "#6d2720", GRAIN, "x", 0.006) for y in (0.35, 1.36, 2.40)]
    p.box((0, 1.36, 0.045), (0.13, 2.2, 0.028), "#6d2720", GRAIN, "y", 0.006, R=Rot("z", 24))
    p.box((0.50, 1.15, 0.055), (0.10, 0.18, 0.04), BRASS, METAL, None, 0.008, gloss=3)
    p.box((0.50, 1.15, -0.045), (0.05, 0.20, 0.03), BRASS, METAL, None, 0.008, gloss=3)
    p = PR["hourhand"] = Mesh()
    p.box((0, 0.085, 0), (0.022, 0.21, 0.006), "#22303a", PLASTER, bev=0.002)
    p = PR["minhand"] = Mesh()
    p.box((0, 0.13, 0), (0.014, 0.31, 0.006), "#22303a", PLASTER, bev=0.002)
    p = PR["lever"] = Mesh()
    p.cyl((0, 0, 0), (0, 0.42, 0.02), 0.014, 0.012, "#aab2b2", METAL, 8, gloss=1)
    p.lathe(
        (0, 0.42, 0.02),
        [(0, -0.03), (0.030, -0.01), (0.034, 0.02), (0.022, 0.05), (0, 0.055)],
        VERM,
        METAL,
        12,
        gloss=1,
    )
    p.box((0, 0.0, 0), (0.06, 0.05, 0.12), IRON, METAL, None, 0.010)
    p = PR["shoe"] = Mesh()
    a = np.linspace(-0.24, 0.24, 9)
    for r0, r1, c, z in ((1.44, 1.49, "#5a4a3c", 0.09), (1.49, 1.55, "#3f7a5c", 0.11)):
        for i in range(8):
            t0, t1 = a[i], a[i + 1]
            q = [(r * np.cos(t) - 1.49, r * np.sin(t)) for r, t in ((r0, t0), (r1, t0), (r1, t1), (r0, t1))]
            [p.quad(*[(x, y, s * z) for x, y in q], c, METAL, flip=s < 0) for s in (1, -1)]
            p.quad(
                (q[0][0], q[0][1], -z),
                (q[0][0], q[0][1], z),
                (q[3][0], q[3][1], z),
                (q[3][0], q[3][1], -z),
                c,
                METAL,
                flip=True,
            )
            p.quad(
                (q[1][0], q[1][1], -z),
                (q[1][0], q[1][1], z),
                (q[2][0], q[2][1], z),
                (q[2][0], q[2][1], -z),
                c,
                METAL,
            )
        for t, fl in ((a[0], True), (a[-1], False)):
            q = [(r * np.cos(t) - 1.49, r * np.sin(t)) for r in (r0, r1)]
            p.quad(
                (q[0][0], q[0][1], -z),
                (q[1][0], q[1][1], -z),
                (q[1][0], q[1][1], z),
                (q[0][0], q[0][1], z),
                c,
                METAL,
                flip=not fl,
            )
    p.box((0.12, 0, 0), (0.12, 0.16, 0.10), "#3f7a5c", METAL, None, 0.014)
    p = PR["key"] = Mesh()
    p.torus((0, 0.05, 0), 0.016, 0.0036, BRASS, METAL, 14, 6, axis="z", gloss=3)
    p.box((0, 0.0, 0), (0.007, 0.075, 0.006), BRASS, METAL, None, 0.001, gloss=3)
    p.box((0.010, -0.028, 0), (0.016, 0.018, 0.005), BRASS, METAL, None, 0.001, gloss=3)
    p = PR["ticket"] = Mesh()
    p.decal((1630, 1640, 400, 170), (0, 0, 0.0008), 0.14, 0.0595)
    p.decal((1630, 1640, 400, 170), (0, 0, -0.0008), 0.14, 0.0595, "-z")
    p = PR["tower"] = Mesh()
    p.box((0, -7, 0), (0.0, 0.0, 0.0), IRON, METAL, None, 0) if False else None
    for sx in (1, -1):
        for sz in (1, -1):
            p.tube([(sx * 1.7, -16, sz * 1.7), (sx * 0.45, 0, sz * 0.45)], 0.14, "#3f5964", METAL, 5)
        for i in range(5):
            y0, y1 = -16 + i * 3.2, -12.8 + i * 3.2
            w = lambda y: 1.7 + (0.45 - 1.7) * (y + 16) / 16
            p.tube([(sx * w(y0), y0, -w(y0)), (sx * w(y1), y1, w(y1))], 0.06, "#3f5964", METAL, 4)
            p.tube([(-w(y0), y0, sx * w(y0)), (w(y1), y1, sx * w(y1))], 0.06, "#3f5964", METAL, 4)
    p.box((0, 0.25, 0), (6.4, 0.35, 0.6), "#3f5964", METAL, "x", 0.03)
    [p.box((x, 0.6, 0), (0.25, 0.5, 1.6), IRON, METAL, "z", 0.03) for x in (-2.6, 2.6)]


def build():
    hall()
    platform()
    winch()
    shed()
    outside()
    terrain()
    props()
    return W, PR


if __name__ == "__main__":
    import time

    t = time.time()
    build()
    print(
        "static verts",
        W.n,
        "tris",
        sum(len(t) for t in W.T),
        "colliders",
        len(W.col),
        "%.0fs" % (time.time() - t),
    )
    for k, p in PR.items():
        print(" ", k, p.n, sum(len(t) for t in p.T))
