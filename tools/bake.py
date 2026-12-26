"""Unwraps the station, path-traces six light groups with Cycles, and exports geometry. usage: bake.py [size] [samples]"""

import numpy as np, sys, os, json, base64, time, bpy, xatlas, cv2
import tempfile
import world
from kit import *

TMP = tempfile.gettempdir()
SIZE = int(sys.argv[1]) if len(sys.argv) > 1 else 512
SPP = int(sys.argv[2]) if len(sys.argv) > 2 else 16
SITE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site")
t0 = time.time()
log = lambda *a: print(f"[{time.time()-t0:5.0f}s]", *a, flush=True)
PROPS = "--props" in sys.argv
W, PR = world.build()
P, N, U, C, L_, G, D, T = W.arrays()
T = T.astype(np.uint32)
log("built", len(P), len(T))
if PROPS:
    old = json.load(open(f"{SITE}/data/station.json"))
ck = os.path.join(TMP, f"uv_{len(P)}_{len(T)}_{int(abs(P).sum()*1000)%10**9}_{SIZE}.npz")
if PROPS:
    vm = np.arange(len(P))
    ix = T
    uv = np.zeros((len(P), 2))
elif os.path.exists(ck):
    z = np.load(ck)
    vm, ix, uv = z["vm"], z["ix"], z["uv"]
else:
    a = xatlas.Atlas()
    a.add_mesh((P * D[:, None]).astype(np.float32), T)
    co = xatlas.ChartOptions()
    co.max_iterations = 1
    co.normal_deviation_weight = 1.2
    co.max_cost = 3.0
    po = xatlas.PackOptions()
    po.resolution = SIZE
    po.padding = 2 if SIZE >= 1024 else 1
    po.bilinear = True
    po.create_image = False
    po.bruteForce = False
    ar = (
        np.linalg.norm(
            np.cross(
                (P * D[:, None])[T[:, 1]] - (P * D[:, None])[T[:, 0]],
                (P * D[:, None])[T[:, 2]] - (P * D[:, None])[T[:, 0]],
            ),
            axis=1,
        ).sum()
        / 2
    )
    tpu = np.sqrt(SIZE * SIZE * 0.60 / ar)
    log("weighted area %.0f m2, texels/m %.1f" % (ar, tpu))
    while True:
        po.texels_per_unit = float(tpu)
        a.generate(co, po)
        log(
            "atlases",
            a.atlas_count,
            a.width,
            a.height,
            "charts",
            a.chart_count,
            "util",
            a.utilization if a.atlas_count == 1 else "-",
        )
        if a.atlas_count == 1 and a.height <= SIZE and a.width <= SIZE:
            break
        tpu *= 0.94
    vm, ix, uv = a[0]
    uv = uv * np.array([a.width, a.height]) / SIZE
    np.savez(ck, vm=vm, ix=ix, uv=uv)
P, N, U, C, L_, G = P[vm], N[vm], U[vm], C[vm], L_[vm], G[vm]
T = ix.astype(np.int64)
log("unwrapped", len(P))


# snow on the deck rail must not hang past the rail's ends
loose = (P[:, 2] > 8.1) & (P[:, 2] < 8.62) & (P[:, 1] > 0.95) & (P[:, 1] < 1.4) & ((P[:, 0] < -6.86) | (P[:, 0] > 7.26))
T = T[~loose[T].any(1)]


def nearzero(U, T, L_):
    # shift each connected piece by whole tiles so coordinates fit 16 bits
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components as cc

    n = len(U)
    e = np.vstack([T[:, :2], T[:, 1:]])
    _, lb = cc(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)
    m = np.full((lb.max() + 1, 2), 1e9)
    np.minimum.at(m, lb, U)
    f = np.floor(m)[lb]
    f[L_ == DECAL] = 0
    return U - f


U = nearzero(U, T, L_)
# ---- blender scene (z up)
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "CYCLES"
S.cycles.device = "CPU"
S.cycles.samples = SPP
S.cycles.use_denoising = False
S.cycles.max_bounces = 6
S.cycles.diffuse_bounces = 5
S.cycles.sample_clamp_indirect = 6
S.render.threads_mode = "AUTO"
S.cycles.caustics_reflective = False
B = lambda p: np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def mk(name, P, N, T, C, uv=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(B(P).tolist(), [], T.tolist())
    me.update()
    ca = me.color_attributes.new("col", "FLOAT_COLOR", "POINT")
    ca.data.foreach_set("color", np.concatenate([C**2.2, np.ones((len(C), 1))], 1).astype(np.float32).ravel())
    if uv is not None:
        ul = me.uv_layers.new(name="lm")
        ul.data.foreach_set("uv", uv[T.ravel()].astype(np.float32).ravel())
    me.normals_split_custom_set_from_vertices(B(N).tolist())
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


mat = bpy.data.materials.new("m")
mat.use_nodes = True
nt = mat.node_tree
nt.nodes.clear()
out = nt.nodes.new("ShaderNodeOutputMaterial")
bs = nt.nodes.new("ShaderNodeBsdfDiffuse")
at = nt.nodes.new("ShaderNodeVertexColor")
at.layer_name = "col"
nt.links.new(at.outputs[0], bs.inputs[0])
nt.links.new(bs.outputs[0], out.inputs[0])
im = nt.nodes.new("ShaderNodeTexImage")
nt.nodes.active = im
glow = L_[T[:, 0]] == GLOW
o = mk("world", P, N, T[~glow], C, uv)
o.data.materials.append(mat)
img = bpy.data.images.new("bake", SIZE, SIZE, float_buffer=True, alpha=False)
im.image = img
wd = bpy.data.worlds.new("w")
S.world = wd
wd.use_nodes = True
wn = wd.node_tree
wn.nodes.clear()
wo = wn.nodes.new("ShaderNodeOutputWorld")
bg = wn.nodes.new("ShaderNodeBackground")
tc = wn.nodes.new("ShaderNodeTexCoord")
sx = wn.nodes.new("ShaderNodeSeparateXYZ")
mr = wn.nodes.new("ShaderNodeMapRange")
mr.inputs["From Min"].default_value = -0.25
mr.inputs["From Max"].default_value = 1
mr.inputs["To Min"].default_value = 1.25
mr.inputs["To Max"].default_value = 0.55
wn.links.new(tc.outputs["Generated"], sx.inputs[0])
wn.links.new(sx.outputs["Z"], mr.inputs[0])
wn.links.new(mr.outputs[0], bg.inputs[0])
wn.links.new(bg.outputs[0], wo.inputs[0])
lights = []


def light(g, kind, p, w, r=0.1, col=1.0, rot=None, size=None, spot=None):
    l = bpy.data.lights.new("l", kind)
    l.energy = w
    if kind in ("POINT", "SPOT"):
        l.shadow_soft_size = r
    if kind == "SUN":
        l.angle = r
    if kind == "AREA":
        l.shape = "RECTANGLE"
        l.size, l.size_y = size
    if spot:
        l.spot_size = np.radians(spot)
        l.spot_blend = 0.6
    ob = bpy.data.objects.new("l", l)
    ob.location = B(np.array(p, float))
    if rot is not None:
        from mathutils import Vector

        ob.rotation_euler = Vector(B(np.array(rot, float))).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(ob)
    lights.append((g, ob))


light(1, "SUN", (0, 9, 20), 3.2, 0.012, rot=(0.42, -0.62, -1.0))
light(1, "AREA", (-5.6, 4.36, -8.3), 46, rot=(0, -1, -0.25), size=(2.4, 1.6))
light(1, "POINT", (-8.6, 3.4, -6.4), 7, 0.5)
for x in (-4.2, 0, 4.2):
    light(2, "POINT", (x, 2.88, 0.15), 62, 0.16)
light(2, "POINT", (4.75 + 1.08, 1.40, -2.32), 7, 0.05)
light(2, "POINT", (6.4, 2.2, -3.4), 6, 0.05)
light(3, "SPOT", (-15.6, 4.50, -3.9), 420, 0.18, rot=(0.12, -1, 0.35), spot=140)
light(3, "SPOT", (-9.2, 4.50, -2.6), 420, 0.18, rot=(-0.18, -1, 0.30), spot=140)
light(3, "POINT", (-12.7, 2.18, 3.2 + 1.05), 10, 0.08)
light(4, "POINT", (5.72, 0.40, 0.05), 20, 0.09)
light(4, "POINT", (-8.43, 0.655, -10.40), 6, 0.02)
light(4, "POINT", (6.12, 0.95, 0.05), 1.5, 0.1)
light(5, "POINT", (-14.9, 3.30, -7.3), 52, 0.05)
light(5, "POINT", (-12.3, 3.30, -8.6), 52, 0.05)
light(
    5,
    "POINT",
    (-15.95 - 0.56 * np.cos(np.radians(118)), 1.26, -7.15 + 0.56 * np.sin(np.radians(118))),
    5,
    0.04,
)
bpy.context.view_layer.objects.active = o
o.select_set(True)
bk = S.render.bake
bk.use_pass_direct = True
bk.use_pass_indirect = True
bk.use_pass_color = False
bk.margin = 4 if SIZE >= 1024 else 2
bk.margin_type = "EXTEND"
R = []
for g in range(0 if PROPS else 6):
    bg.inputs[1].default_value = 1.0 if g == 0 else 0.0
    for k, ob in lights:
        ob.hide_render = k != g
    S.cycles.samples = SPP if g in (0,) else max(8, int(SPP * (1 if g in (1,) else 0.8)))
    bpy.ops.object.bake(type="DIFFUSE")
    a = np.empty(SIZE * SIZE * 4, np.float32)
    img.pixels.foreach_get(a)
    a = a.reshape(SIZE, SIZE, 4)[..., :3].mean(-1)
    R.append(a)
    log(
        "baked group",
        g,
        "p50 %.3f p99 %.3f" % (np.percentile(a[a > 0], 50) if (a > 0).any() else 0, np.percentile(a, 99)),
    )
if not PROPS:
    np.save(os.path.join(TMP, "bake_%d.npy" % SIZE), np.stack(R))
sc = []
enc = []
for a in R:
    # noise: median + bilateral in log space keeps window edges
    b = np.log1p(a * 8).astype(np.float32)
    b = cv2.medianBlur(b, 3)
    b = cv2.bilateralFilter(b, 5, 0.22, 2.0)
    a = np.expm1(b) / 8
    s = float(np.percentile(a, 99.7))
    sc.append(s)
    enc.append(np.clip(np.sqrt(np.clip(a / s, 0, 1)), 0, 1))
enc = [e[::-1] for e in enc]  # image rows top to bottom
for nme, k in (("light_a", (0, 1, 2)), ("light_b", (3, 4, 5))) if not PROPS else ():
    cv2.imwrite(
        f"{SITE}/tex/{nme}.jpg",
        (np.stack([enc[k[2]], enc[k[1]], enc[k[0]]], -1) * 255 + 0.5).astype(np.uint8),
        [
            cv2.IMWRITE_JPEG_QUALITY,
            91,
            cv2.IMWRITE_JPEG_SAMPLING_FACTOR,
            cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444,
        ],
    )
# ---- props: vertex occlusion
bpy.data.objects.remove(o)
for _, ob in lights:
    bpy.data.objects.remove(ob)


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def pack(P, N, U, C, L_, G, T, uv=None, ao=None):
    big = len(P) > 65535
    d = dict(
        n=len(P),
        scale=0.001 if abs(P).max() < 32 else 0.003,
        pos=None,
        nrm=b64(np.round(N * 127).astype(np.int8)),
        uv=b64(np.round(np.clip(U * 2048, -32767, 32767)).astype(np.int16)),
        col=b64(np.round(C * 255).astype(np.uint8)),
        lay=b64(L_.astype(np.uint8)),
        gls=b64(G.astype(np.uint8)),
        idx=b64(T.astype(np.uint32 if big else np.uint16)),
    )
    d["pos"] = b64(np.clip(np.round(P / d["scale"]), -32767, 32767).astype(np.int16))
    if uv is not None:
        d["uv1"] = b64(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16))
    if ao is not None:
        d["ao"] = b64(np.round(np.clip(ao, 0, 1) * 255).astype(np.uint8))
    return d


bk.target = "VERTEX_COLORS"
S.cycles.samples = 48
bg.inputs[1].default_value = 1
pr = {}
for k, m in PR.items():
    p, n, u, c, l, g, d, t = m.arrays()
    u = nearzero(u, t, l)
    q = mk(k, p, n, t, c)
    q.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    q.select_set(True)
    bpy.context.view_layer.objects.active = q
    ca = q.data.color_attributes.new("ao", "FLOAT_COLOR", "POINT")
    q.data.attributes.active_color = ca
    wd.light_settings.distance = 1.2
    bpy.ops.object.bake(type="AO")
    a = np.empty(len(p) * 4, np.float32)
    q.data.color_attributes["ao"].data.foreach_get("color", a)
    pr[k] = pack(p, n, u, c, l, g, t, ao=a.reshape(-1, 4)[:, 0])
    bpy.data.objects.remove(q)
log("props done")
out = dict(
    world=old["world"] if PROPS else pack(P, N, U, C, L_, G, T, uv),
    lightScale=old["lightScale"] if PROPS else [round(s, 4) for s in sc],
    props=pr,
    colliders=W.col,
)
json.dump(out, open(f"{SITE}/data/station.json", "w"))
log(
    "station.json %.1f MB" % (os.path.getsize(f"{SITE}/data/station.json") / 1e6),
    "uv range",
    U.min(),
    U.max(),
)
