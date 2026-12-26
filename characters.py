"""Original cast of Last Car Down, sculpted from smooth solids. Run: python3 tools/characters.py [name...]"""

import sys, json, base64, time
import numpy as np, os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "data")
from sdf import *

B = dict(
    hips=0,
    spine=1,
    chest=2,
    neck=3,
    head=4,
    jaw=5,
    mouthL=6,
    mouthR=7,
    browL=8,
    browR=9,
    lidUL=10,
    lidUR=11,
    lidDL=12,
    lidDR=13,
    eyeL=14,
    eyeR=15,
    upArmL=16,
    foreArmL=17,
    handL=18,
    upArmR=19,
    foreArmR=20,
    handR=21,
    thighL=22,
    shinL=23,
    footL=24,
    thighR=25,
    shinR=26,
    footR=27,
)
NB = 28
SKIN, HAIR, EYE, LID, CLOTH, CLOTH2, CLOTH3, LEATHER, TEETH, METAL = range(10)


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)], F)


def mixc(a, b, t):
    t = np.asarray(t, F)[..., None]
    return a * (1 - t) + b * t


AP = np.radians(38)  # A-pose arm angle


def joints(H, sh=0.158, hipw=0.088, armlen=1.0, headup=0.0):
    k = H / 1.72
    j = {}
    j["hips"] = (0, 0.95 * k, 0)
    j["spine"] = (0, 1.05 * k, -0.004)
    j["chest"] = (0, 1.2 * k, -0.006)
    j["neck"] = (0, 1.445 * k, -0.018)
    j["head"] = (0, 1.525 * k + headup, -0.006)
    for s, n in ((1, "L"), (-1, "R")):
        S = np.array([s * sh * k, 1.385 * k, -0.008])
        d = np.array([s * np.sin(AP), -np.cos(AP), 0])
        E = S + d * 0.272 * k * armlen
        W = E + d * 0.25 * k * armlen
        j["upArm" + n] = tuple(S)
        j["foreArm" + n] = tuple(E)
        j["hand" + n] = tuple(W)
        j["thigh" + n] = (s * hipw * k, 0.90 * k, 0)
        j["shin" + n] = (s * (hipw + 0.004) * k, 0.48 * k, 0.004)
        j["foot" + n] = (s * (hipw + 0.006) * k, 0.085 * k, -0.018)
    return j


def head_parts(hc, sp, parts, j):
    """hc: point between the ears at eye height"""
    hx, hy, hz = hc
    k = sp.get("hs", 1.0)

    def q(x, y, z):
        return (hx + x * k, hy + y * k, hz + z * k)

    def r3(a, b, c):
        return (a * k, b * k, c * k)

    jw = sp.get("jaw", 1.0)
    ex, ey, ez = 0.0315, 0.0, 0.0595
    er = 0.0158
    mY = -0.0635
    skin = hexc(sp["skin"])
    lip = hexc(sp["lip"])
    blush = hexc(sp["blush"])
    shade = hexc(sp["shade"])
    H = Part("head", SKIN, None, 0.00115 * k, sp.get("headtris", 13000), sharp=0.012)
    hb = B["head"]
    H.add(ell(q(0, 0.034, -0.012), r3(0.073, 0.088, 0.093)), hb)
    H.add(ell(q(0, -0.028, 0.018), r3(0.059 * sp.get("facew", 1), 0.086, 0.066)), hb, 0.03 * k)
    ch = sp.get("chin", 0)
    H.add(sph(q(0, -0.097 - ch, 0.058 + sp.get("chinf", 0)), (0.0165 * jw) * k), hb, 0.03 * k)
    for s in (1, -1):
        H.add(
            cap(q(s * 0.049 * jw, -0.050, 0.0), q(s * 0.013 * jw, -0.096 - ch, 0.054), 0.017 * k, 0.0135 * k),
            hb,
            0.03 * k,
        )
        H.add(sph(q(s * 0.0405, -0.024, 0.050), 0.0205 * k * sp.get("cheek", 1)), hb, 0.026 * k)
        H.add(
            cap(
                q(s * 0.012, 0.0265, 0.0745),
                q(s * 0.043, 0.0275, 0.058),
                0.0105 * k * sp.get("brow", 1),
                0.010 * k,
            ),
            hb,
            0.018 * k,
        )
    # nose
    nl = sp.get("nose", 1.0)
    nt = sp.get("noset", 0.0)
    nb = sp.get("noseb", 0.0)
    H.add(
        cap(q(0, 0.016, 0.0735), q(0, -0.012, 0.0835 + nb), 0.0068 * k, 0.0075 * k * sp.get("nosew", 1)),
        hb,
        0.014 * k,
    )
    H.add(
        cap(
            q(0, -0.010, 0.083 + nb),
            q(0, -0.030 + nt, 0.0965 * (0.92 + 0.08 * nl) + 0.006 * (nl - 1)),
            0.0075 * k * sp.get("nosew", 1),
            0.0092 * k * sp.get("nosew", 1),
        ),
        hb,
        0.010 * k,
    )
    for s in (1, -1):
        H.add(
            sph(
                q(s * 0.0105 * sp.get("nosew", 1), -0.0325 + nt * 0.6, 0.0835),
                0.0074 * k * sp.get("nosew", 1),
            ),
            hb,
            0.007 * k,
        )
    # eye sockets
    for s in (1, -1):
        H.sub(ell(q(s * ex * 1.02, ey - 0.001, ez + 0.026), r3(0.0205, 0.0125, 0.013)), 0.014 * k)
    # muzzle + lips, placed on the measured face surface
    H.add(ell(q(0, mY, 0.0475), r3(0.032, 0.024, 0.0300)), hb, 0.026 * k)
    base = [x for x in H.prims]

    def srf(x, y, off=0.0, z0=0.125):
        z = np.linspace(z0, 0.0, 1001, dtype=F)
        P = np.stack([np.full_like(z, hx + x * k), np.full_like(z, hy + y * k), hz + z * k], -1)
        S = Part("t", 0, None, 1, 1)
        S.prims = base
        d = S.sdf(P)
        i = int(np.argmax(d < 0))
        return float(z[i]) + off

    sq = lambda x, y, off=0.0: q(x, y, srf(x, y, off))
    lf = sp.get("lips", 1.0)
    mw = 0.0235 * sp.get("mouthw", 1.0)
    U = curve(
        [
            sq(-mw, mY, -0.0010),
            sq(-mw * 0.52, mY + 0.0034, -0.0002),
            sq(-0.0042, mY + 0.0056 * lf, 0.0006),
            sq(0, mY + 0.0046 * lf, 0.0004),
            sq(0.0042, mY + 0.0056 * lf, 0.0006),
            sq(mw * 0.52, mY + 0.0034, -0.0002),
            sq(mw, mY, -0.0010),
        ],
        [
            0.0014 * k,
            0.0033 * k * lf,
            0.0036 * k * lf,
            0.0034 * k * lf,
            0.0036 * k * lf,
            0.0033 * k * lf,
            0.0014 * k,
        ],
        6,
    )
    D = curve(
        [
            sq(-mw * 0.94, mY - 0.0016, -0.0012),
            sq(-mw * 0.50, mY - 0.0066, -0.0002),
            sq(0, mY - 0.0082 * lf, 0.0010),
            sq(mw * 0.50, mY - 0.0066, -0.0002),
            sq(mw * 0.94, mY - 0.0016, -0.0012),
        ],
        [0.0014 * k, 0.0037 * k * lf, 0.0047 * k * lf, 0.0037 * k * lf, 0.0014 * k],
        7,
    )
    H.add(U, hb, 0.0050 * k)
    H.add(D, hb, 0.0050 * k)
    base = [x for x in H.prims]
    slit = curve(
        [
            sq(-mw * 1.03, mY - 0.0006, -0.0002),
            sq(-mw * 0.55, mY - 0.0012, 0.0002),
            sq(-0.004, mY - 0.0016, 0.0002),
            sq(0, mY - 0.0024, 0.0002),
            sq(0.004, mY - 0.0016, 0.0002),
            sq(mw * 0.55, mY - 0.0012, 0.0002),
            sq(mw * 1.03, mY - 0.0006, -0.0002),
        ],
        [0.0005 * k, 0.0008 * k, 0.0009 * k, 0.0009 * k, 0.0009 * k, 0.0008 * k, 0.0005 * k],
        6,
    )
    slit2 = ell(q(0, mY - 0.0016, 0.064), r3(mw * 0.86, 0.0010, 0.0165))
    H.sub(slit, 0.0016 * k)
    H.sub(slit2, 0.0006 * k)
    # ears
    ea = sp.get("ear", 1.0)
    for s in (1, -1):
        R = rot("y", s * 22) @ rot("x", -10)
        H.add(ell(q(s * 0.0735, -0.004, -0.012), r3(0.0065 * ea, 0.0290 * ea, 0.0165 * ea), R), hb, 0.008 * k)
        H.sub(ell(q(s * 0.0815, -0.001, -0.008), r3(0.0050, 0.0170, 0.0090), R), 0.006 * k)
    # neck
    nw = sp.get("neck", 0.045)
    H.add(
        cap(q(0, -0.075, -0.022), (0, j["neck"][1] - 0.05, j["neck"][2] - 0.004), nw * k, nw * 1.16 * k),
        lambda v: _neckw(v, j),
        0.03 * k,
    )
    # carve space for eyeballs + lids
    for s in (1, -1):
        H.sub(sph(q(s * ex, ey, ez), (er + 0.0021) * k), 0.002 * k)
    if sp.get("wrinkle"):
        a = sp["wrinkle"]
        for s in (1, -1):
            H.sub(
                curve(
                    [
                        q(s * 0.0165, -0.034, 0.080),
                        q(s * 0.0265, -0.050, 0.0735),
                        q(s * 0.0300, -0.066, 0.0655),
                    ],
                    [0.0012 * k, 0.0022 * k, 0.0008 * k],
                    6,
                ),
                0.006 * k,
            )
            H.sub(
                curve([q(s * 0.052, 0.006, 0.050), q(s * 0.060, 0.010, 0.040)], [0.001 * k, 0.0004 * k], 3),
                0.004 * k,
            )
            H.sub(
                curve(
                    [
                        q(s * 0.020, -0.0165, 0.0745),
                        q(s * 0.031, -0.0215, 0.0720),
                        q(s * 0.042, -0.0165, 0.0650),
                    ],
                    [0.0008 * k, 0.0016 * k, 0.0006 * k],
                    5,
                ),
                0.005 * k,
            )
        for yy, zz in ((0.052, 0.0800), (0.064, 0.0765)):
            H.sub(
                curve(
                    [q(-0.034, yy, zz - 0.012), q(0, yy + 0.003, zz + 0.0035), q(0.034, yy, zz - 0.012)],
                    [0.0004 * k, 0.0012 * k, 0.0004 * k],
                    6,
                ),
                0.005 * k,
            )

    def loc(v):
        return (v - np.array(hc, F)) / k

    def wts(v, W):
        p = loc(v)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ax = np.abs(x)
        W[:] = 0
        neck = _neckw(v, j)
        t = sstep(-0.085, -0.125, y) * sstep(0.03, -0.02, z)
        t = np.maximum(t, sstep(-0.115, -0.15, y))
        my = mY - 0.0012 - 0.0010 * (1 - (ax / 0.02) ** 2).clip(0, 1)
        w = 0.0010 + 0.030 * sstep(0.0195, 0.046, ax) + 0.006 * sstep(0.05, 0.03, z)
        jw_ = (
            sstep(-w, w, my - y)
            * sstep(-0.012, 0.050, z)
            * sstep(0.066, 0.040, ax)
            * sstep(-0.135, -0.105, y)
        )
        for s, b in ((1, "mouthL"), (-1, "mouthR")):
            dd = (x - s * 0.0245) ** 2 + ((y - mY + 0.001) * 1.1) ** 2 + ((z - 0.072) * 0.8) ** 2
            W[:, B[b]] = 0.85 * np.exp(-dd / (0.0135**2))
        for s, b in ((1, "browL"), (-1, "browR")):
            dd = ((x - s * 0.027) / 1.6) ** 2 + (y - 0.030) ** 2 + ((z - 0.07) * 0.7) ** 2
            W[:, B[b]] = 0.75 * np.exp(-dd / (0.0125**2)) * sstep(0.012, 0.022, y)
        rest = 1 - W[:, B["mouthL"]] - W[:, B["mouthR"]] - W[:, B["browL"]] - W[:, B["browR"]]
        W[:, hb] = rest * (1 - jw_)
        W[:, B["jaw"]] = rest * jw_
        # corners ride half with the jaw
        return W * (1 - t)[:, None] + neck * t[:, None]

    H.weights = wts

    def col(v, n):
        p = loc(v)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ax = np.abs(x)
        c = np.repeat(skin[None], len(v), 0)
        c = mixc(
            c, shade, 0.55 * np.exp(-(((ax - 0.031) / 0.021) ** 2 + ((y + 0.002) / 0.0135) ** 2)) * (z > 0.03)
        )
        c = mixc(c, shade, 0.35 * sstep(-0.085, -0.15, y))
        c = mixc(
            c, blush, 0.60 * np.exp(-(((ax - 0.043) / 0.019) ** 2 + ((y + 0.030) / 0.017) ** 2)) * (z > 0.02)
        )
        c = mixc(c, blush, 0.55 * np.exp(-((x / 0.013) ** 2 + ((y + 0.030) / 0.012) ** 2)) * (z > 0.07))
        c = mixc(c, blush, 0.45 * sstep(0.066, 0.078, ax) * (np.abs(y) < 0.04))
        dl = np.minimum(U(v), D(v)) / k
        c = mixc(c, lip, sstep(0.0014, -0.0006, dl) * sstep(0.066, 0.071, z))
        if sp.get("stubble"):
            c = mixc(
                c,
                hexc(sp["stubble"]),
                0.5
                * sstep(-0.045, -0.062, y)
                * sstep(-0.02, 0.02, z)
                * sstep(-0.125, -0.11, y)
                * (dl > 0.001),
            )
        ins = (slit2(v) / k < 0.0006) & (slit(v) / k > -0.0006)
        c[ins] = hexc("#3a1216")
        return c

    H.color = col
    parts.append(H)
    # teeth
    T = Part("teeth", TEETH, None, 0.0014 * k, 220)
    T.add(
        ecap(
            q(-0.013, mY + 0.0018, 0.0665),
            q(0.013, mY + 0.0018, 0.0665),
            0.0034 * k,
            0.0034 * k,
            0.8,
            (0, 0, 1),
        ),
        hb,
    )
    T.color = lambda v, n: np.repeat(hexc("#e8dcc4")[None], len(v), 0)
    parts.append(T)
    # eyes and lids
    for s, n in ((1, "L"), (-1, "R")):
        c = q(s * ex, ey, ez)
        cc = np.array(c, F)
        E = Part("eye" + n, EYE, None, 0.0021 * k, 900)
        E.add(sph(c, er * k), B["eye" + n])
        E.color = lambda v, n_: np.ones((len(v), 3), F)
        parts.append(E)
        for up in (1, 0):
            La = Part("lid" + n + str(up), LID, None, 0.0009 * k, 1100)
            R = (er + 0.0013) * k
            shell = (lambda c0, R: lambda P: np.abs(L(P - c0) - R) - 0.00085 * k)(cc, R)
            La.add(shell, B[("lidU" if up else "lidD") + n])
            slant = sp.get("slant", 4) * s
            ang = np.radians(sp.get("lidu", 19) if up else -sp.get("lidd", 25))
            nrm = np.array([0, np.cos(ang), -np.sin(ang)], F) @ rot("z", -slant)
            if not up:
                nrm = -nrm
            La.clip((lambda c0, nn: lambda P: -((P - c0) @ nn))(cc, nrm), 0.0006 * k)
            La.clip((lambda c0: lambda P: -(P[..., 2] - c0[2] + 0.002 * k))(cc), 0.0006 * k)

            def lc(v, n_, cc=cc, nrm=nrm, up=up):
                e = ((v - cc) @ nrm) / k
                b = np.repeat(mixc(skin[None], shade, np.array([0.42 if up else 0.30]))[0:1], len(v), 0)
                return mixc(
                    b, hexc(sp["lash"]), (sstep(0.0030, 0.0006, e) if up else 0.55 * sstep(0.0018, 0.0003, e))
                )

            La.color = lc
            parts.append(La)
    # brows
    Br = Part("brows", HAIR, None, 0.0012 * k, 1300)
    bw = sp.get("browt", 1.0)
    for s, n in ((1, "L"), (-1, "R")):
        bz = sp.get("browz", 0) * 0.5 + 0.0004
        Br.add(
            curve(
                [
                    sq(s * 0.0125, 0.0250, bz),
                    sq(s * 0.0225, 0.0305, bz),
                    sq(s * 0.0345, 0.0320, bz),
                    sq(s * 0.0475, 0.0255, bz - 0.0006),
                ],
                [0.0028 * k * bw, 0.0033 * k * bw, 0.0028 * k * bw, 0.0010 * k * bw],
                7,
            ),
            B["brow" + n],
            0.001,
        )
    Br.disp = lambda P: noise(P * np.array([260, 900, 260], F)) * 0.0006
    hc_ = hexc(sp["hair"])
    Br.color = lambda v, n: np.repeat((hc_ * sp.get("browk", 0.9))[None], len(v), 0)
    parts.append(Br)
    return q


def _neckw(v, j):
    W = np.zeros((len(v), NB), F)
    y = v[:, 1]
    y0 = j["neck"][1]
    y1 = j["head"][1]
    t = sstep(y0 + 0.01, y1 + 0.01, y)
    W[:, B["head"]] = t
    W[:, B["neck"]] = (1 - t) * sstep(y0 - 0.05, y0 + 0.01, y)
    W[:, B["chest"]] = (1 - t) * (1 - sstep(y0 - 0.05, y0 + 0.01, y))
    return W


def torsow(j, skirt=None):
    def f(v):
        W = np.zeros((len(v), NB), F)
        y = v[:, 1]
        x = v[:, 0]
        h, s, c = j["hips"][1], j["spine"][1], j["chest"][1]
        a = sstep(h - 0.01, s + 0.05, y)
        b = sstep(s + 0.02, c + 0.05, y)
        W[:, B["hips"]] = 1 - a
        W[:, B["spine"]] = a * (1 - b)
        W[:, B["chest"]] = a * b
        if skirt:
            y0, y1, amt = skirt
            t = sstep(y0, y1, y) * amt
            l = sstep(-0.07, 0.07, x)
            hp = W[:, B["hips"]].copy()
            W[:, B["hips"]] = hp * (1 - t)
            W[:, B["thighL"]] = hp * t * l
            W[:, B["thighR"]] = hp * t * (1 - l)
        return W

    return f


def hand_parts(parts, j, sp, sleeve_col=None):
    skin = hexc(sp["skin"])
    blush = hexc(sp["blush"])
    sc = sp.get("hand", 1.0)
    for s, n in ((1, "L"), (-1, "R")):
        W = np.array(j["hand" + n], F)
        R = rot("z", s * np.degrees(AP))

        def tp(x, y, z):
            return tuple(W + R @ np.array([s * x * sc, y * sc, z * sc], F))

        P = Part("hand" + n, SKIN, None, 0.0016, 2600, sharp=0.01)
        hb = B["hand" + n]
        P.add(
            cap(tp(0, 0.03, 0), tp(0, -0.03, 0.001), 0.0225 * sc, 0.0235 * sc), lambda v, n=n: _handw(v, j, n)
        )
        for z in (0.022, 0.007, -0.008, -0.022):
            P.add(
                cap(tp(0, -0.022, z * 0.75), tp(-0.002, -0.084 + abs(z) * 0.18, z), 0.0135 * sc, 0.0108 * sc),
                hb,
                0.014,
            )
        curl = sp.get("curl", 1.0)
        for i, (z, ln, r) in enumerate(
            (
                (0.0235, 0.066, 0.0083),
                (0.0080, 0.074, 0.0086),
                (-0.0080, 0.068, 0.0082),
                (-0.0230, 0.052, 0.0072),
            )
        ):
            y = -0.084 + abs(z) * 0.18
            x = -0.002
            a = (10 + 6 * i) * curl
            pts = [tp(x, y, z)]
            rr = [r * 1.08 * sc]
            for t, (f, da) in enumerate(((0.44, 16), (0.32, 26), (0.24, 20))):
                a += da * curl * (0.7 + 0.12 * i)
                x -= np.sin(np.radians(a)) * ln * f
                y -= np.cos(np.radians(a)) * ln * f
                z *= 1.02
                pts.append(tp(x, y, z))
                rr.append(r * (1 - 0.10 * (t + 1)) * sc)
            P.add(path(pts, rr), hb, 0.005)
        P.add(
            path(
                [
                    tp(-0.002, -0.018, 0.018),
                    tp(-0.010, -0.046, 0.040),
                    tp(-0.017, -0.071, 0.049),
                    tp(-0.023, -0.091, 0.050),
                ],
                [0.0135 * sc, 0.0118 * sc, 0.0098 * sc, 0.0080 * sc],
            ),
            hb,
            0.012,
        )

        def c(v, n_, W=W, R=R, s=s):
            q = (v - W) @ R
            t = sstep(-0.07, -0.17, q[:, 1])
            b = np.repeat(skin[None], len(v), 0)
            return mixc(b, blush, 0.35 * t + 0.25 * np.exp(-(((q[:, 1] + 0.085) / 0.012) ** 2)))

        P.color = c
        parts.append(P)


def _handw(v, j, n):
    W = np.zeros((len(v), NB), F)
    a = np.array(j["foreArm" + n], F)
    b = np.array(j["hand" + n], F)
    d = (b - a) / np.linalg.norm(b - a)
    t = sstep(-0.025, 0.02, (v - b) @ d)
    W[:, B["hand" + n]] = t
    W[:, B["foreArm" + n]] = 1 - t
    return W


def sleeve(P, j, n, r0, r1, r2, k=0.03, cuff=None, ext=0.012):
    S, E, W = [np.array(j[a + n], F) for a in ("upArm", "foreArm", "hand")]
    d = (W - E) / np.linalg.norm(W - E)
    P.add(cap(S, E, r0, r1), B["upArm" + n], k)
    P.add(cap(E, W + d * ext, r1, r2), B["foreArm" + n], 0.02)
    return S, E, W, d


def folds(amp, j, extra=None):
    """soft directional creases, stronger at elbows, waist and knees"""

    def f(P):
        q = P * np.array([9, 17, 9], F)
        w = noise(q + noise(P * 5)[..., None] * 1.4)
        m = 0.45 * np.ones(P.shape[0], F)
        for n in ("L", "R"):
            m += (
                0.9 * np.exp(-((L(P - np.array(j["foreArm" + n], F)) / 0.075) ** 2))
                + 0.7 * np.exp(-((L(P - np.array(j["shin" + n], F)) / 0.09) ** 2))
                + 0.6 * np.exp(-((L(P - np.array(j["upArm" + n], F)) / 0.07) ** 2))
            )
        d = (np.abs(w) - 0.25) * amp * m
        if extra:
            d = d + extra(P)
        return d

    return f


def solid(c):
    c = hexc(c)
    return lambda v, n: np.repeat(c[None], len(v), 0)


def trousers(
    parts, j, k, col, r=(0.083, 0.060, 0.052), hip=(0.150, 0.112), amp=0.006, top=0.985, hem=0.155, mat=CLOTH2
):
    P = Part("trousers", mat, solid(col), 0.0042, 3600, sharp=0.016)
    hj = j["hips"]
    P.add(ell((0, 0.915 * k, -0.006), (hip[0] * k, 0.105 * k, hip[1] * k)), B["hips"])
    for n in ("L", "R"):
        a, b, c = j["thigh" + n], j["shin" + n], j["foot" + n]
        P.add(cap((a[0], a[1] - 0.02, a[2]), b, r[0] * k, r[1] * k), B["thigh" + n], 0.045 * k)
        P.add(cap(b, (c[0], hem * k, c[2] + 0.004), r[1] * k, r[2] * k), B["shin" + n], 0.03)
    P.disp = folds(amp, j)
    parts.append(P)


Q0 = 0.0


def boots(parts, j, k, col, sole="#2a211d", h=0.235, r=0.056, laces=None):
    P = Part("boots", LEATHER, None, 0.0034, 3400, sharp=0.010)
    for s, n in ((1, "L"), (-1, "R")):
        x, y, z = j["foot" + n]
        P.add(
            cap((x, 0.10 * k, z - 0.004), (x * 0.995, h * k, z + 0.002), 0.049 * k, r * k),
            B["shin" + n],
            0.02,
        )
        P.add(torus((x * 0.995, h * k, z + 0.002), (r - 0.006) * k, 0.0085 * k), B["shin" + n], 0.006)
        P.add(
            ell((x + s * 0.004, 0.050 * k, z + 0.082), (0.049 * k, 0.044 * k, 0.080 * k)), B["foot" + n], 0.03
        )
        P.add(
            ell((x + s * 0.002, 0.066 * k, z + 0.030), (0.043 * k, 0.050 * k, 0.090 * k)), B["foot" + n], 0.03
        )
        P.add(ell((x, 0.056 * k, z - 0.024), (0.042 * k, 0.056 * k, 0.050 * k)), B["foot" + n], 0.03)
        so = (
            lambda x, z, s: lambda Q: smax(
                np.minimum(
                    cap((x, Q0, z - 0.026), (x + s * 0.004, Q0, z + 0.100), 0.046 * k, 0.0525 * k)(
                        Q * V(1, 0, 1) + V(0, Q0, 0)
                    ),
                    9,
                ),
                Q[..., 1] - 0.030 * k,
                0.006,
            )
        )(x, z, s)
        P.add(so, B["foot" + n], 0.004)
    P.clip(lambda Q: -Q[..., 1], 0.002)
    P.disp = (
        lambda Q: (np.abs(noise(Q * np.array([30, 60, 30], F))) - 0.3) * 0.0022 * sstep(0.05, 0.09, Q[..., 1])
    )
    c0, c1 = hexc(col), hexc(sole)
    P.color = lambda v, n: mixc(c0[None], c1[None], sstep(0.031 * k, 0.026 * k, v[:, 1]))
    parts.append(P)


def skullpt(q, az, el, s=1.0, dy=0, dz=0):
    """point on the cranium: az from front (deg, + = left), el up"""
    a, e = np.radians(az), np.radians(el)
    x = np.sin(a) * np.cos(e)
    y = np.sin(e)
    z = np.cos(a) * np.cos(e)
    return q(0.0745 * s * x, 0.034 + 0.0895 * s * y + dy, -0.012 + 0.0945 * s * z + dz)


def strands(f=1.0, amp=0.0022, dirv=(1, 0, 0)):
    return lambda P: (np.abs(noise(P * np.array([190, 34, 150], F) * f)) - 0.3) * amp


# ------------------------------------------------------------------ cast
def edda():
    H = 1.72
    k = 1
    j = joints(H, sh=0.140)
    parts = []
    sp = dict(
        skin="#d9a27e",
        lip="#b5645a",
        blush="#cf7a62",
        shade="#a86a5c",
        lash="#241a1c",
        hair="#2a2024",
        slant=5,
        lidu=17,
        lidd=24,
        nose=1.06,
        noseb=0.0015,
        jaw=1.0,
        lips=0.80,
        mouthw=1.20,
        cheek=1.02,
        browt=1.1,
        hs=1.09,
    )
    hc = (0, 1.612, 0.006)
    q = head_parts(hc, sp, parts, j)
    hb = B["head"]
    G = Part("hair", HAIR, None, 0.0022, 9500)
    u = sp["hs"]
    G.add(ell(q(0, 0.039, -0.017), (0.0785 * u, 0.0915 * u, 0.0970 * u)), hb)
    G.sub(ell(q(0, -0.034, 0.070), (0.0705 * u, 0.096 * u, 0.056 * u)), 0.010)
    G.sub(box(q(0, -0.078, 0.0), (0.12 * u, 0.034 * u, 0.12 * u), 0.01), 0.012)
    G.sub(ell(q(0.0, -0.018, 0.018), (0.20 * u, 0.034 * u, 0.026 * u)), 0.012)
    bun = q(0, 0.100, -0.098)
    for az in range(-165, 180, 22):
        el = 6 if abs(az) < 70 else (-14 if abs(az) < 120 else -34)
        if abs(az) < 30:
            el = 30
        elif abs(az) < 62:
            el = 20
        a = skullpt(q, az, el, 1.03)
        m = skullpt(q, az * 0.96 + (4 if az > 0 else -4), (el + 90) * 0.5 + 10, 1.085)
        e = (bun[0] * 0.6 + m[0] * 0.12, bun[1] - 0.012, bun[2] + 0.022)
        if abs(az) > 120:
            m = skullpt(q, az, el * 0.4 + 16, 1.09)
        G.add(curve([a, m, e], [0.0105 * u, 0.0175 * u, 0.0145 * u], 6), hb, 0.007)
    for i in range(7):
        t = i / 7 * 2 * np.pi
        c = np.array(bun, F)
        u1 = np.array([np.cos(t), np.sin(t) * 0.8, np.sin(t) * 0.5], F) * 0.026
        w = np.array([np.cos(t + 1.3), np.sin(t + 1.3) * 0.8, np.sin(t + 1.3) * 0.5], F) * 0.029
        G.add(
            curve(
                [
                    tuple(c + u1 * 0.6 + V(0, 0.006, -0.020)),
                    tuple(c + u1),
                    tuple(c + w),
                    tuple(c + w * 0.7 + V(0, 0.012, -0.014)),
                ],
                [0.013, 0.0165, 0.0160, 0.011],
                5,
            ),
            hb,
            0.005,
        )
    # loose strands
    for pts, r in (
        (
            ((0.030, 0.092, 0.066), (0.052, 0.055, 0.074), (0.064, 0.010, 0.062), (0.066, -0.036, 0.046)),
            0.0062,
        ),
        (
            ((0.018, 0.098, 0.066), (0.040, 0.066, 0.082), (0.056, 0.030, 0.078), (0.062, -0.006, 0.066)),
            0.0056,
        ),
        (
            ((-0.010, 0.100, 0.064), (-0.040, 0.074, 0.078), (-0.060, 0.034, 0.066), (-0.067, -0.014, 0.050)),
            0.0060,
        ),
        (((-0.022, 0.096, 0.066), (-0.050, 0.060, 0.070), (-0.066, 0.018, 0.052)), 0.0052),
        (((0.018, -0.020, -0.098), (0.022, -0.048, -0.084), (0.016, -0.074, -0.074)), 0.0060),
        (((-0.020, -0.020, -0.098), (-0.024, -0.046, -0.084), (-0.018, -0.070, -0.074)), 0.0056),
    ):
        G.add(curve([q(*p) for p in pts], [r * 1.1] * (len(pts) - 1) + [0.0014], 6), hb, 0.004)
    G.disp = strands()
    G.color = solid(sp["hair"])
    parts.append(G)
    # hearing aid, right ear (-x)
    A = Part("aid", METAL, None, 0.0011, 700)
    A.add(
        curve(
            [q(-0.0790, 0.016, -0.018), q(-0.0835, 0.004, -0.0285), q(-0.0825, -0.014, -0.0265)],
            [0.0046, 0.0056, 0.0044],
            6,
        ),
        hb,
    )
    A.add(
        curve(
            [
                q(-0.0790, 0.016, -0.018),
                q(-0.0815, 0.020, -0.004),
                q(-0.0815, 0.006, 0.004),
                q(-0.0795, -0.002, 0.000),
            ],
            [0.0017, 0.0014, 0.0014, 0.0026],
            6,
        ),
        hb,
        0.002,
    )
    A.color = solid("#efe3c8")
    parts.append(A)
    # work jacket
    J = Part("jacket", CLOTH, None, 0.0038, 9000, sharp=0.018)
    tw = torsow(j, (0.93, 0.80, 0.35))
    J.add(
        loft(
            [
                (0.845, 0.176, 0.130, -0.002),
                (0.90, 0.172, 0.127, -0.002),
                (1.05, 0.157, 0.119, 0.001),
                (1.18, 0.162, 0.122, 0.006),
                (1.28, 0.168, 0.126, 0.006),
                (1.345, 0.152, 0.108, -0.002),
                (1.40, 0.112, 0.084, -0.011),
                (1.44, 0.076, 0.070, -0.015),
                (1.462, 0.068, 0.066, -0.016),
            ],
            2.2,
            0.02,
        ),
        tw,
    )
    for n in ("L", "R"):
        S, E, W, d = sleeve(J, j, n, 0.057, 0.0515, 0.0465, 0.05)
        cf = W + d * 0.004
        J.add(cap(W - d * 0.030, W + d * 0.012, 0.0495, 0.0490), B["foreArm" + n], 0.004)
    J.add(torus((0, 0.868, -0.002), 0.150, 0.0135, sx=1.02, sz=0.78), tw, 0.006)
    # stand-up collar
    col = loft(
        [(1.435, 0.083, 0.079, -0.016), (1.475, 0.073, 0.074, -0.010), (1.515, 0.079, 0.082, -0.004)],
        2.0,
        0.006,
    )
    inn = loft(
        [(1.40, 0.070, 0.066, -0.016), (1.475, 0.0595, 0.0605, -0.010), (1.56, 0.069, 0.072, -0.004)],
        2.0,
        0.004,
    )
    J.add(col, B["chest"], 0.010)
    J.sub(inn, 0.004)
    J.sub(cap((0, 1.47, 0.075), (0, 1.56, 0.115), 0.010, 0.026), 0.008)
    J.add(cap((0, 0.86, 0.1285), (0, 1.29, 0.1370), 0.0065, 0.0055), tw, 0.006)
    for s in (1, -1):
        J.add(
            box((s * 0.083, 1.262, 0.1235), (0.036, 0.040, 0.006), 0.005, rot("y", s * 14) @ rot("x", -4)),
            tw,
            0.004,
        )
        J.add(
            box((s * 0.083, 1.296, 0.1290), (0.038, 0.011, 0.005), 0.004, rot("y", s * 14) @ rot("x", -4)),
            tw,
            0.003,
        )
        J.add(box((s * 0.098, 0.955, 0.1060), (0.040, 0.050, 0.006), 0.005, rot("y", s * 24)), tw, 0.004)
    J.disp = folds(0.0085, j)
    jc, cr = hexc("#d4482a"), hexc("#efe0b8")
    J.color = solid("#d4482a")
    parts.append(J)
    # strap + tool bag on her left hip
    St = Part("strap", LEATHER, solid("#4a3128"), 0.0034, 1700)
    St.add(
        curve(
            [
                (-0.112, 1.418, -0.030),
                (-0.098, 1.40, 0.082),
                (-0.030, 1.27, 0.146),
                (0.055, 1.12, 0.140),
                (0.140, 0.99, 0.105),
                (0.188, 0.935, 0.02),
            ],
            [0.011] * 6,
            8,
        ),
        tw,
        0.002,
    )
    St.add(
        curve(
            [
                (-0.112, 1.418, -0.030),
                (-0.080, 1.36, -0.120),
                (0.0, 1.23, -0.144),
                (0.085, 1.08, -0.136),
                (0.160, 0.985, -0.09),
                (0.188, 0.935, 0.02),
            ],
            [0.011] * 6,
            8,
        ),
        tw,
        0.002,
    )
    parts.append(St)
    Bg = Part("bag", LEATHER, solid("#6b4530"), 0.0040, 1500)

    def bw(v):
        W = np.zeros((len(v), NB), F)
        W[:, B["hips"]] = 0.85
        W[:, B["thighL"]] = 0.15
        return W

    Bg.add(box((0.212, 0.850, 0.012), (0.038, 0.078, 0.105), 0.018, rot("z", 5)), bw)
    Bg.add(box((0.228, 0.888, 0.012), (0.030, 0.045, 0.110), 0.014, rot("z", 8)), bw, 0.004)
    Bg.add(box((0.262, 0.852, 0.012), (0.004, 0.014, 0.016), 0.003), bw, 0.002)
    parts.append(Bg)
    trousers(parts, j, k, "#33394f", r=(0.082, 0.058, 0.055), hem=0.150)
    boots(parts, j, k, "#5a3a29", h=0.17, r=0.047)
    hand_parts(parts, j, sp)
    return dict(name="edda", H=H, joints=j, parts=parts, hc=hc, hs=1.09, iris="#5b6b3a", paint="edda")


def anselm():
    H = 1.80
    k = H / 1.72
    j = joints(H, sh=0.150)
    parts = []
    sp = dict(
        skin="#d6a084",
        lip="#a9685c",
        blush="#c8674f",
        shade="#9a665c",
        lash="#5a4a45",
        hair="#c9c4b8",
        slant=-3,
        lidu=11,
        lidd=20,
        nose=1.35,
        noseb=0.004,
        nosew=1.24,
        noset=-0.003,
        jaw=1.12,
        lips=0.8,
        cheek=1.05,
        brow=1.25,
        browt=1.7,
        browz=0.002,
        browk=1.0,
        neck=0.052,
        wrinkle=1,
        ear=1.18,
        hs=1.12,
        facew=1.03,
        hand=1.10,
    )
    hc = (0, 1.608 * k, 0.012)
    q = head_parts(hc, sp, parts, j)
    hb = B["head"]
    hk = 1.12
    G = Part("hair", HAIR, None, 0.0024, 7600)
    G.add(ell(q(0, 0.036, -0.020), (0.0795 * hk, 0.090 * hk, 0.0965 * hk)), hb)
    G.sub(ell(q(0, -0.012, 0.078), (0.074 * hk, 0.115 * hk, 0.062 * hk)), 0.012)
    G.sub(box(q(0, -0.094, 0), (0.12 * hk, 0.034 * hk, 0.12 * hk), 0.01), 0.01)
    G.sub(ell(q(0, -0.012, 0.014), (0.2 * hk, 0.030 * hk, 0.022 * hk)), 0.01)
    jw = lambda v: _beardw(v, hc, hk)
    rng = np.random.RandomState(3)
    for i, az in enumerate(np.linspace(-82, 82, 17)):
        a = np.radians(az)
        x = 0.0595 * np.sin(a)
        z = 0.012 + 0.062 * np.cos(a)
        y = -0.052 - 0.042 * np.cos(a) ** 1.5
        ln = 0.040 + 0.034 * np.cos(a) + rng.uniform(-0.006, 0.006)
        G.add(
            curve(
                [
                    q(x, y + 0.020, z - 0.001),
                    q(x * 1.06, y - 0.010, z + 0.006),
                    q(x * 0.86 + rng.uniform(-0.003, 0.003), y - ln, z + 0.004 * np.cos(a) - 0.004),
                ],
                [0.0105, 0.0135, 0.0035],
                6,
            ),
            jw,
            0.006,
        )
    for i, az in enumerate(np.linspace(-60, 60, 11)):
        a = np.radians(az)
        x = 0.046 * np.sin(a)
        z = 0.022 + 0.058 * np.cos(a)
        y = -0.082 - 0.018 * np.cos(a)
        G.add(
            curve(
                [
                    q(x, y + 0.010, z + 0.002),
                    q(x * 0.98, y - 0.022, z + 0.008),
                    q(x * 0.55, y - 0.058 - 0.014 * np.cos(a), z - 0.002),
                ],
                [0.0095, 0.0125, 0.003],
                5,
            ),
            jw,
            0.006,
        )
    for s in (1, -1):
        G.add(
            curve(
                [
                    q(s * 0.002, -0.0435, 0.0875),
                    q(s * 0.013, -0.0495, 0.0890),
                    q(s * 0.026, -0.0620, 0.0800),
                    q(s * 0.036, -0.080, 0.0655),
                ],
                [0.0055, 0.0078, 0.0072, 0.0020],
                6,
            ),
            lambda v: _mousw(v, hc, hk),
            0.004,
        )
        G.add(
            curve(
                [q(s * 0.002, -0.0465, 0.0865), q(s * 0.015, -0.0565, 0.0860), q(s * 0.026, -0.0720, 0.0745)],
                [0.0045, 0.0058, 0.0016],
                5,
            ),
            lambda v: _mousw(v, hc, hk),
            0.003,
        )
        G.add(
            curve(
                [q(s * 0.0745, 0.020, 0.012), q(s * 0.0720, -0.018, 0.018), q(s * 0.064, -0.052, 0.018)],
                [0.0075, 0.0085, 0.0085],
                5,
            ),
            hb,
            0.006,
        )
    G.sub(ell(q(0, -0.0655, 0.092), (0.0175, 0.0062, 0.018)), 0.004)
    G.disp = strands(1.0, 0.0028)
    G.color = solid(sp["hair"])
    parts.append(G)
    # keeper's cap
    C = Part("cap", CLOTH3, None, 0.0030, 3200)
    C.add(ell(q(0, 0.112, -0.016), (0.098, 0.038, 0.115), rot("x", 7)), hb)
    C.add(
        loft(
            [(hc[1] + 0.066, 0.0885, 0.1065, hc[2] - 0.015), (hc[1] + 0.116, 0.0905, 0.1090, hc[2] - 0.016)],
            2,
            0.006,
        ),
        hb,
        0.010,
    )
    C.sub(ell(q(0, 0.030, -0.012), (0.0840, 0.099, 0.1010)), 0.002)
    C.add(ecap(q(-0.040, 0.058, 0.082), q(0.040, 0.058, 0.082), 0.032, 0.032, 0.20, (0, 1, 0.42)), hb, 0.006)
    cg, cb = hexc("#27413a"), hexc("#1b1f28")
    C.color = lambda v, n: mixc(
        cg[None],
        cb[None],
        sstep(hc[2] + 0.095, hc[2] + 0.103, v[:, 2]) * sstep(hc[1] + 0.088, hc[1] + 0.077, v[:, 1]),
    )
    parts.append(C)
    M = Part("badge", METAL, solid("#d8ae5a"), 0.0014, 300)
    M.add(ell(q(0, 0.089, 0.0890), (0.0115, 0.0125, 0.005)), hb)
    parts.append(M)
    # loden coat to the knee
    J = Part("coat", CLOTH, None, 0.0043, 9500, sharp=0.018)
    tw = torsow(j, (0.97, 0.62, 0.78))
    J.add(
        loft(
            [
                (0.60, 0.212, 0.165, -0.004),
                (0.75, 0.200, 0.155, -0.004),
                (0.94, 0.182, 0.142, -0.002),
                (1.10, 0.178, 0.142, 0.004),
                (1.26, 0.182, 0.142, 0.008),
                (1.35, 0.176, 0.134, 0.004),
                (1.42, 0.156, 0.114, -0.004),
                (1.475, 0.112, 0.090, -0.014),
                (1.515, 0.078, 0.074, -0.019),
                (1.535, 0.072, 0.070, -0.020),
            ],
            2.2,
            0.02,
        ),
        tw,
    )
    for n in ("L", "R"):
        S, E, W, d = sleeve(J, j, n, 0.063, 0.058, 0.055, 0.05)
        J.add(cap(W - d * 0.055, W + d * 0.010, 0.0590, 0.0585), B["foreArm" + n], 0.003)
    J.sub(
        loft(
            [(0.55, 0.190, 0.143, -0.004), (0.75, 0.178, 0.133, -0.004), (0.86, 0.150, 0.110, -0.002)],
            2.2,
            0.01,
        ),
        0.006,
    )
    for s in (1, -1):
        J.add(
            ecap((s * 0.030, 1.525, 0.066), (s * 0.058, 1.355, 0.146), 0.034, 0.022, 0.30, (0, 0.35, 1)),
            tw,
            0.005,
        )  # lapels
        J.add(box((s * 0.112, 0.985, 0.128), (0.052, 0.016, 0.006), 0.005, rot("y", s * 24)), tw, 0.003)
    J.add(cap((0.012, 0.62, 0.160), (0.012, 1.33, 0.152), 0.0060, 0.0055), tw, 0.005)
    J.disp = folds(0.0080, j)
    J.color = solid("#2f4a3f")
    parts.append(J)
    Bt = Part("buttons", METAL, solid("#c9a25a"), 0.0018, 900)
    for y, z in ((1.30, 0.1545), (1.19, 0.1510), (1.08, 0.1470), (0.97, 0.1435)):
        for x in (-0.040, 0.064):
            Bt.add(ell((x, y, z - 0.004 * (x > 0)), (0.0105, 0.0105, 0.0045)), tw, 0.001)
    parts.append(Bt)
    Sc = Part("scarf", CLOTH3, None, 0.0034, 3000)
    nk = B["neck"]
    Sc.add(torus((0, 1.515, -0.006), 0.070, 0.0270, sx=1.02, sz=1.02, M=rot("x", -10)), nk)
    Sc.add(torus((0, 1.545, 0.002), 0.066, 0.0215, sx=1.0, sz=1.02, M=rot("x", -16)), nk, 0.008)
    Sc.add(
        ecap((0.018, 1.50, 0.085), (0.034, 1.30, 0.150), 0.030, 0.036, 0.42, (0, 0.2, 1)),
        lambda v: torsow(j)(v),
        0.012,
    )
    Sc.disp = folds(0.010, j)
    Sc.color = solid("#7c2f33")
    parts.append(Sc)
    trousers(parts, j, k, "#4b3a30", r=(0.080, 0.062, 0.060), hem=0.140)
    boots(parts, j, k, "#3a2a24", h=0.16, r=0.047)
    hand_parts(parts, j, sp)
    return dict(name="anselm", H=H, joints=j, parts=parts, hc=hc, hs=1.12, iris="#5d7f94", paint="anselm")


def _beardw(v, hc, hk):
    W = np.zeros((len(v), NB), F)
    p = (v - np.array(hc, F)) / hk
    t = sstep(-0.040, -0.070, p[:, 1]) * sstep(-0.01, 0.05, p[:, 2])
    W[:, B["jaw"]] = t
    W[:, B["head"]] = 1 - t
    return W


def _mousw(v, hc, hk):
    W = np.zeros((len(v), NB), F)
    x = (v[:, 0] - hc[0]) / hk
    t = 0.75 * sstep(0.010, 0.030, np.abs(x))
    W[:, B["mouthL"]] = t * (x > 0)
    W[:, B["mouthR"]] = t * (x <= 0)
    W[:, B["head"]] = 1 - t
    return W


def pell():
    H = 1.66
    k = H / 1.72
    j = joints(H, sh=0.136)
    parts = []
    sp = dict(
        skin="#a86f4f",
        lip="#8f463f",
        blush="#a5503c",
        shade="#6f4238",
        lash="#1a1213",
        hair="#3a221c",
        slant=6,
        lidu=21,
        lidd=26,
        nose=0.86,
        noset=0.002,
        nosew=1.08,
        jaw=0.96,
        lips=1.02,
        mouthw=1.18,
        cheek=1.08,
        browt=1.0,
        facew=1.0,
        hs=1.08,
        hand=0.95,
    )
    hc = (0, 1.612 * k, 0.006)
    q = head_parts(hc, sp, parts, j)
    hb = B["head"]
    G = Part("hair", HAIR, None, 0.0026, 15000)
    u = sp["hs"]
    G.add(ell(q(0, 0.046, -0.024), (0.083 * u, 0.093 * u, 0.099 * u)), hb)
    G.sub(ell(q(0, -0.030, 0.070), (0.068 * u, 0.100 * u, 0.060 * u)), 0.010)
    rng = np.random.RandomState(11)
    pts = []
    for i in range(420):
        az = rng.uniform(-180, 180)
        el = np.degrees(np.arcsin(rng.uniform(-0.55, 1)))
        if abs(az) < 58 and el < 34:
            continue
        if abs(az) < 82 and el < 8:
            continue
        g = 1.17 + rng.uniform(-0.05, 0.12) + 0.10 * (abs(az) > 70) * (el < 40)
        c = np.array(skullpt(q, az, el, g), F)
        c[1] += 0.004
        if all(np.linalg.norm(c - p) > 0.0235 for p in pts):
            pts.append(c)
    for i, c in enumerate(pts):
        r = rng.uniform(0.0175, 0.0255)
        t0 = rng.uniform(0, 6.28)
        u = np.array([np.cos(t0), np.sin(t0) * 0.6, np.sin(t0)], F) * r * 0.55
        G.add(
            curve(
                [
                    tuple(c - u),
                    tuple(c + V(0, -r * 0.5, 0) + u * 0.1),
                    tuple(c + u),
                    tuple(c + V(0, -r * 1.05, 0)),
                ],
                [r * 0.50, r * 0.62, r * 0.58, r * 0.36],
                4,
            ),
            hb,
            0.006,
        )
    for s in (1, -1):
        for a, b, c in (
            ((0.052, 0.070, 0.052), (0.072, 0.040, 0.050), (0.076, 0.004, 0.034)),
            ((0.070, 0.030, 0.030), (0.084, -0.012, 0.026), (0.078, -0.050, 0.012)),
            ((0.030, 0.094, 0.066), (0.052, 0.080, 0.070), (0.064, 0.054, 0.062)),
        ):
            G.add(
                curve(
                    [q(s * a[0], a[1], a[2]), q(s * b[0], b[1], b[2]), q(s * c[0], c[1], c[2])],
                    [0.012, 0.0145, 0.0075],
                    5,
                ),
                hb,
                0.006,
            )
    G.disp = lambda P: (np.abs(noise(P * 95)) - 0.3) * 0.0036
    G.color = solid(sp["hair"])
    parts.append(G)
    # mustard parka
    J = Part("parka", CLOTH, None, 0.0042, 9000, sharp=0.018)
    tw = torsow(j, (0.92, 0.68, 0.6))
    J.add(
        loft(
            [
                (0.715, 0.192, 0.150, -0.004),
                (0.78, 0.190, 0.148, -0.004),
                (0.93, 0.176, 0.138, -0.002),
                (1.03, 0.166, 0.130, 0.002),
                (1.17, 0.172, 0.136, 0.006),
                (1.24, 0.170, 0.136, 0.004),
                (1.30, 0.154, 0.118, -0.004),
                (1.355, 0.118, 0.094, -0.011),
                (1.40, 0.080, 0.076, -0.015),
                (1.415, 0.074, 0.072, -0.016),
            ],
            2.15,
            0.02,
        ),
        tw,
    )
    for n in ("L", "R"):
        S, E, W, d = sleeve(J, j, n, 0.062, 0.060, 0.053, 0.05)
        J.add(cap(W - d * 0.020, W + d * 0.010, 0.0545, 0.0530), B["foreArm" + n], 0.006)
    J.sub(
        loft(
            [(0.66, 0.172, 0.130, -0.004), (0.78, 0.170, 0.128, -0.004), (0.86, 0.140, 0.105, -0.002)],
            2.15,
            0.01,
        ),
        0.006,
    )
    J.add(ell((0, 1.392, -0.108), (0.108, 0.068, 0.060), rot("x", -24)), B["chest"], 0.02)
    J.sub(ell((0, 1.440, -0.092), (0.074, 0.050, 0.044), rot("x", -24)), 0.012)
    J.add(cap((0, 0.74, 0.1475), (0, 1.33, 0.1350), 0.0065, 0.0060), tw, 0.006)
    for s in (1, -1):
        J.add(box((s * 0.112, 0.880, 0.1220), (0.050, 0.052, 0.007), 0.006, rot("y", s * 30)), tw, 0.004)
        J.add(box((s * 0.112, 0.930, 0.1255), (0.053, 0.013, 0.006), 0.005, rot("y", s * 30)), tw, 0.003)
    J.disp = folds(0.0105, j, lambda P: 0.0020 * np.cos(P[..., 1] * 105) * sstep(0.74, 0.80, P[..., 1]))
    J.color = solid("#d79a2b")
    parts.append(J)
    Tr = Part("trim", CLOTH3, None, 0.0036, 2600)
    Tr.add(
        curve(
            [
                (-0.086, 1.372, 0.022),
                (-0.108, 1.402, -0.060),
                (-0.086, 1.438, -0.128),
                (0, 1.452, -0.152),
                (0.086, 1.438, -0.128),
                (0.108, 1.402, -0.060),
                (0.086, 1.372, 0.022),
            ],
            [0.016, 0.0195, 0.021, 0.022, 0.021, 0.0195, 0.016],
            7,
        ),
        B["chest"],
        0.002,
    )
    Tr.disp = lambda P: (np.abs(noise(P * 120)) - 0.35) * 0.010
    Tr.color = solid("#efe2c8")
    parts.append(Tr)
    Sc = Part("scarf", CLOTH3, None, 0.0036, 3200)
    nk = B["neck"]
    Sc.add(torus((0, 1.415, 0.000), 0.0680, 0.0300, sx=1.05, sz=1.05, M=rot("x", -8)), nk)
    Sc.add(torus((0, 1.450, 0.006), 0.0620, 0.0240, sx=1.0, sz=1.05, M=rot("x", -16)), nk, 0.008)
    Sc.add(
        ecap((-0.030, 1.40, 0.092), (-0.048, 1.18, 0.150), 0.032, 0.038, 0.42, (0, 0.15, 1)),
        lambda v: torsow(j)(v),
        0.012,
    )
    Sc.disp = folds(0.010, j)
    Sc.color = solid("#2c7f86")
    parts.append(Sc)
    trousers(parts, j, k, "#6e2f3c", r=(0.074, 0.052, 0.040), hip=(0.142, 0.108), hem=0.205)
    boots(parts, j, k, "#8a5a36", h=0.225, r=0.057)
    hand_parts(parts, j, sp)
    return dict(name="pell", H=H, joints=j, parts=parts, hc=hc, hs=1.08, iris="#6b4423", paint="pell")


def figure(name, H, kind):
    """simple figures that only appear as sound-ghosts"""
    k = H / 1.72
    j = joints(H, sh=0.150 if kind not in ("man", "keeper") else 0.164)
    parts = []
    child = kind == "child"
    hs = 1.0 if not child else 1.22 * k / 1.0 * 0.98
    if child:
        hs = 0.90
    sp = dict(
        skin="#cccccc",
        lip="#aaaaaa",
        blush="#cccccc",
        shade="#bbbbbb",
        lash="#444444",
        hair="#555555",
        headtris=4000,
        hs=hs,
        jaw=1.08 if kind in ("man", "keeper") else 0.94,
    )
    hc = (0, 1.603 * k + (0.015 if child else 0), 0.004)
    q = head_parts(hc, sp, parts, j)
    hb = B["head"]
    G = Part("hair", HAIR, solid("#555555"), 0.0034, 3000)
    G.add(ell(q(0, 0.042, -0.020), (0.080 * hs, 0.092 * hs, 0.099 * hs)), hb)
    G.sub(ell(q(0, -0.026, 0.072), (0.070 * hs, 0.098 * hs, 0.062 * hs)), 0.01)
    if kind in ("man", "keeper"):
        G.sub(box(q(0, -0.085, 0), (0.12, 0.034, 0.12), 0.01), 0.01)
    if kind == "keeper":
        G.add(ell(q(0, -0.088, 0.045), (0.050, 0.036, 0.044)), hb, 0.01)
        G.sub(ell(q(0, -0.0655, 0.092), (0.0185, 0.0075, 0.020)), 0.004)
    if kind == "woman":
        G.add(
            curve(
                [
                    q(0, 0.02, -0.108),
                    q(0.02, -0.07, -0.115),
                    q(0.058, -0.15, -0.075),
                    q(0.078, -0.24, 0.030),
                    q(0.070, -0.33, 0.105),
                ],
                [0.030, 0.027, 0.024, 0.020, 0.008],
                8,
            ),
            lambda v: torsow(j)(v) * 0.6 + _neckw(v, j) * 0.4,
            0.01,
        )
    if child:
        rng = np.random.RandomState(4)
        for i in range(60):
            az = rng.uniform(-180, 180)
            el = np.degrees(np.arcsin(rng.uniform(-0.35, 1)))
            if abs(az) < 60 and el < 30:
                continue
            G.add(sph(skullpt(q, az, el, 1.14), 0.022), hb, 0.006)
    G.disp = strands(0.8)
    parts.append(G)
    J = Part("coat", CLOTH, solid("#888888"), 0.0052, 5000, sharp=0.018)
    if kind == "woman":
        tw = torsow(j, (0.95, 0.45, 0.85))
        J.add(
            loft(
                [
                    (0.30 * k, 0.235 * k, 0.205 * k, -0.004),
                    (0.60 * k, 0.200 * k, 0.165 * k, -0.004),
                    (0.93 * k, 0.160 * k, 0.125 * k, -0.002),
                    (1.05 * k, 0.138 * k, 0.106 * k, 0),
                    (1.20 * k, 0.158 * k, 0.124 * k, 0.006),
                    (1.29 * k, 0.166 * k, 0.122 * k, 0.004),
                    (1.375 * k, 0.142 * k, 0.092 * k, -0.006),
                    (1.45 * k, 0.070 * k, 0.062 * k, -0.016),
                ],
                2.1,
                0.02,
            ),
            tw,
        )
        r = (0.056, 0.047, 0.042)
    elif child:
        tw = torsow(j, (0.93 * k, 0.72 * k, 0.5))
        J.add(
            loft(
                [
                    (0.74 * k, 0.22 * k, 0.19 * k, 0),
                    (0.95 * k, 0.21 * k, 0.18 * k, 0),
                    (1.15 * k, 0.21 * k, 0.18 * k, 0),
                    (1.32 * k, 0.19 * k, 0.15 * k, 0),
                    (1.44 * k, 0.10 * k, 0.10 * k, -0.01),
                ],
                2.1,
                0.02,
            ),
            tw,
        )
        r = (0.082 * k, 0.074 * k, 0.064 * k)
    elif kind == "keeper":
        tw = torsow(j, (0.97, 0.62, 0.78))
        J.add(
            loft(
                [
                    (0.60, 0.212, 0.165, -0.004),
                    (0.94, 0.182, 0.142, -0.002),
                    (1.26, 0.182, 0.142, 0.008),
                    (1.35, 0.176, 0.134, 0.004),
                    (1.42, 0.150, 0.112, -0.004),
                    (1.475, 0.105, 0.088, -0.014),
                    (1.535, 0.072, 0.070, -0.020),
                ],
                2.2,
                0.02,
            ),
            tw,
        )
        r = (0.066, 0.058, 0.054)
    else:
        tw = torsow(j, (0.93, 0.76, 0.45))
        J.add(
            loft(
                [
                    (0.80 * k, 0.180 * k, 0.138 * k, 0),
                    (1.0 * k, 0.166 * k, 0.128 * k, 0),
                    (1.2 * k, 0.182 * k, 0.138 * k, 0.006),
                    (1.30 * k, 0.188 * k, 0.138 * k, 0.004),
                    (1.385 * k, 0.160 * k, 0.106 * k, -0.006),
                    (1.45 * k, 0.080 * k, 0.074 * k, -0.016),
                ],
                2.2,
                0.02,
            ),
            tw,
        )
        r = (0.066, 0.056, 0.050)
        C = Part("cap", CLOTH3, solid("#555555"), 0.0036, 1500)
        C.add(ell(q(0, 0.106, -0.016), (0.092, 0.036, 0.106), rot("x", 7)), hb)
        C.add(
            ecap(q(-0.036, 0.066, 0.080), q(0.036, 0.066, 0.080), 0.030, 0.030, 0.2, (0, 1, 0.42)), hb, 0.006
        )
        parts.append(C)
    for n in ("L", "R"):
        sleeve(J, j, n, *r, k=0.045)
    J.disp = folds(0.008, j)
    parts.append(J)
    trousers(parts, j, k, "#777777", r=(0.074, 0.054, 0.048))
    boots(parts, j, k, "#444444")
    hand_parts(parts, j, sp)
    return dict(name=name, H=H, joints=j, parts=parts, hc=hc, hs=hs, iris="#888888", paint="none", ghost=True)


CAST = dict(
    edda=edda,
    anselm=anselm,
    pell=pell,
    jonah=lambda: figure("jonah", 1.78, "man"),
    marit=lambda: figure("marit", 1.68, "woman"),
    child=lambda: figure("child", 1.10, "child"),
    keeper=lambda: figure("keeper", 1.80, "keeper"),
)


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def export(ch):
    t0 = time.time()
    P = []
    N = []
    C = []
    M = []
    I = []
    SI = []
    SW = []
    A = []
    off = 0
    parts = ch["parts"]
    H = ch["H"]
    for p in parts:
        hi = 0.72
        bb = dict(head=0.2)
        lo_ = (-0.80, -0.01, -0.32)
        hi_ = (0.80, H + 0.12, 0.36)
        # tight bounds from a coarse scan
        g = (
            np.stack(
                np.meshgrid(
                    np.arange(lo_[0], hi_[0], 0.02),
                    np.arange(lo_[1], hi_[1], 0.02),
                    np.arange(lo_[2], hi_[2], 0.02),
                    indexing="ij",
                ),
                -1,
            )
            .reshape(-1, 3)
            .astype(F)
        )
        d = np.concatenate([p.sdf(g[i : i + 200000]) for i in range(0, len(g), 200000)])
        s = g[d < 0.022]
        lo = s.min(0) - 0.024
        hi = s.max(0) + 0.024
        v, f = p.mesh(lo, hi)
        n = p.normals(v)
        f = orient(v, f, n)
        W = p.skin(v, NB)
        W = W / np.maximum(W.sum(1, keepdims=True), 1e-9)
        ix = np.argsort(-W, 1)[:, :4]
        w = np.take_along_axis(W, ix, 1)
        w = w / w.sum(1, keepdims=True)
        w8 = np.round(w * 255).astype(int)
        w8[:, 0] += 255 - w8.sum(1)
        c = p.color(v, n)
        print(f"  {p.name:9s} v{len(v):6d} t{len(f):6d} {time.time()-t0:5.1f}s", flush=True)
        P.append(v)
        N.append(n)
        C.append(np.clip(c, 0, 1) ** 2.2)
        M.append(np.full(len(v), p.mat))
        I.append(f + off)
        SI.append(ix)
        SW.append(w8)
        off += len(v)
    P = np.vstack(P)
    N = np.vstack(N)
    C = np.vstack(C)
    M = np.concatenate(M)
    I = np.vstack(I)
    SI = np.vstack(SI)
    SW = np.vstack(SW)
    occ = np.zeros(len(P), F)
    solids = [
        p for p in parts if not p.name.startswith(("lid", "eye", "teeth", "brows", "aid", "badge", "buttons"))
    ]
    for h, wt in ((0.008, 0.30), (0.020, 0.30), (0.045, 0.25), (0.09, 0.15)):
        q = P + N * h
        d = np.full(len(P), 9.0, F)
        for p in solids:
            d = np.minimum(d, p.sdf(q))
        occ += wt * np.clip(1 - d / h, 0, 1.0)
    A = np.clip(1 - occ * 0.95, 0.0, 1)
    if ch.get("ghost"):
        # surface samples only
        rng = np.random.RandomState(1)
        tri = P[I]
        ar = L(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]))
        pick = rng.choice(len(I), 5200, p=ar / ar.sum())
        r = rng.rand(5200, 2)
        r = np.where(r.sum(1, keepdims=True) > 1, 1 - r, r)
        base = I[pick]
        P2 = (
            tri[pick, 0] + (tri[pick, 1] - tri[pick, 0]) * r[:, :1] + (tri[pick, 2] - tri[pick, 0]) * r[:, 1:]
        )
        SI, SW, N, C, M, A = (
            SI[base[:, 0]],
            SW[base[:, 0]],
            N[base[:, 0]],
            C[base[:, 0]],
            M[base[:, 0]],
            A[base[:, 0]],
        )
        P = P2.astype(F)
        I = np.zeros((0, 3), int)
    sc = 1.0 / 16384
    out = dict(
        name=ch["name"],
        height=H,
        n=len(P),
        tris=len(I),
        scale=sc,
        joints={k: [round(float(x), 5) for x in v] for k, v in ch["joints"].items()},
        hc=[float(x) for x in ch["hc"]],
        hs=ch["hs"],
        iris=ch["iris"],
        ghost=bool(ch.get("ghost")),
        pos=b64(np.round(P / sc).astype(np.int16)),
        nrm=b64(np.round(N * 127).astype(np.int8)),
        col=b64(np.round(np.clip(C, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)),
        mat=b64(M.astype(np.uint8)),
        ao=b64(np.round(A * 255).astype(np.uint8)),
        si=b64(SI.astype(np.uint8)),
        sw=b64(SW.astype(np.uint8)),
        idx=b64(I.astype(np.uint32 if len(P) > 65535 else np.uint16)),
    )
    json.dump(out, open(os.path.join(ROOT, ch["name"] + ".json"), "w"))
    print(
        ch["name"],
        "verts",
        len(P),
        "tris",
        len(I),
        "%.0f KB" % (len(json.dumps(out)) / 1024),
        "%.0fs" % (time.time() - t0),
        flush=True,
    )


if __name__ == "__main__":
    for n in sys.argv[1:] or CAST:
        print(n, flush=True)
        export(CAST[n]())
