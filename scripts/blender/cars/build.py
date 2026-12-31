# Builds four original cars (no real make or model) as GLB + JSON: public/models/vehicles/<id>-v1.{glb,json}
#   /opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python scripts/blender/cars/build.py -- <outdir> [ids...] [--render] [--tint r,g,b]
# <outdir> receives <id>-raw.glb, <id>-v1.json and <id>.blend; previews go to <outdir>/previews/ with --render.
# Then pack with scripts/blender/cars/pack.sh and verify with scripts/blender/cars/check.py.
# Frame in this file ("my frame"): x to the car's left, y up, z forward, metres. V() maps it to Blender (x, -z, y), which the
# glTF exporter turns back into +Y up, car facing +Z, origin on the ground under the middle of the car.
import bpy, bmesh, math, sys, json, os
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = ARGS[0] if ARGS else "/tmp/cars"
RENDER = "--render" in ARGS
TINT = (0.62, 0.05, 0.07)
if "--tint" in ARGS:
    TINT = tuple(float(v) for v in ARGS[ARGS.index("--tint") + 1].split(","))
WANT = [a for a in ARGS[1:] if not a.startswith("--") and "," not in a]


def V(x, y, z):
    return Vector((x, -z, y))


def W(p):  # blender -> my frame
    return (p.x, p.z, -p.y)


# ---------------------------------------------------------------- curves
def mono(pts, linear=False):
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    n = len(xs)
    d = [(ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]) for i in range(n - 1)]
    if linear:
        m = None
    else:
        m = [d[0]] + [0 if d[i - 1] * d[i] <= 0 else 2 / (1 / d[i - 1] + 1 / d[i]) for i in range(1, n - 1)] + [d[-1]]

    def f(x):
        if x <= xs[0]:
            return ys[0]
        if x >= xs[-1]:
            return ys[-1]
        i = 0
        while xs[i + 1] < x:
            i += 1
        h = xs[i + 1] - xs[i]
        t = (x - xs[i]) / h
        if linear:
            return ys[i] + (ys[i + 1] - ys[i]) * t
        t2, t3 = t * t, t * t * t
        return ((2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1])
    return f


def lerp(a, b, t):
    return a + (b - a) * t


# ---------------------------------------------------------------- materials / slots
SLOTS = ["PAINT", "GLASS", "TRIM", "INTERIOR", "METAL", "LAMP_HEAD", "LAMP_TAIL",
         "DL_PAINT", "DL_GLASS", "DL_TRIM", "DR_PAINT", "DR_GLASS", "DR_TRIM", "OPEN"]
SI = {n: i for i, n in enumerate(SLOTS)}
BASE = {"DL_PAINT": "PAINT", "DR_PAINT": "PAINT", "DL_GLASS": "GLASS", "DR_GLASS": "GLASS", "DL_TRIM": "TRIM", "DR_TRIM": "TRIM", "OPEN": "PAINT"}
MATS = {}


def make_materials():
    def mat(name, col, rough, metal, alpha=None, emit=None, cull=True):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*col, 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        m.diffuse_color = (*col, 1)
        if alpha is not None:
            b.inputs["Alpha"].default_value = alpha
            m.surface_render_method = "BLENDED"
            m.blend_method = "BLEND" if hasattr(m, "blend_method") else None
        if emit:
            b.inputs["Emission Color"].default_value = (*emit, 1)
            b.inputs["Emission Strength"].default_value = 1.0
        m.use_backface_culling = cull
        MATS[name] = m
    mat("PAINT", (0.82, 0.82, 0.84), 0.32, 0.35)
    mat("TRIM", (0.025, 0.025, 0.03), 0.6, 0.0)
    mat("METAL", (0.72, 0.73, 0.75), 0.28, 1.0)
    mat("GLASS", (0.02, 0.03, 0.04), 0.05, 0.0, alpha=0.35, cull=False)
    mat("INTERIOR", (0.10, 0.095, 0.09), 0.7, 0.0, cull=False)
    mat("LAMP_HEAD", (1.0, 0.93, 0.78), 0.2, 0.0, emit=(1.0, 0.93, 0.78))
    mat("LAMP_TAIL", (0.8, 0.02, 0.02), 0.25, 0.0, emit=(1.0, 0.04, 0.02))


# ---------------------------------------------------------------- mesh helpers
def new_face(bm, vs, slot):
    try:
        f = bm.faces.new(vs)
    except ValueError:
        return None
    f.material_index = SI[slot]
    return f


def add_box(bm, c, s, rx=0.0, ry=0.0, bev=0.0, slot="TRIM", taper=None):
    pre = set(bm.faces)
    r = _add_box(bm, c, s, rx, ry, bev, slot, taper)
    for f in bm.faces:
        if f not in pre:
            f.material_index = SI[slot]
    return r


def _add_box(bm, c, s, rx=0.0, ry=0.0, bev=0.0, slot="TRIM", taper=None):
    """Box centred c, size s (x,y,z), rotated about X by rx then about Y by ry (my frame). taper=(kx,kz) scales the top."""
    hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
    vs = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                kx = kz = 1
                if taper and sy > 0:
                    kx, kz = taper
                x, y, z = sx * hx * kx, sy * hy, sz * hz * kz
                y, z = y * math.cos(rx) - z * math.sin(rx), y * math.sin(rx) + z * math.cos(rx)
                x, z = x * math.cos(ry) + z * math.sin(ry), -x * math.sin(ry) + z * math.cos(ry)
                vs.append(bm.verts.new(V(c[0] + x, c[1] + y, c[2] + z)))
    idx = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    fs = [new_face(bm, [vs[i] for i in q], slot) for q in idx]
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    if bev > 0:
        es = list({e for f in fs for e in f.edges})
        bmesh.ops.bevel(bm, geom=es, offset=bev, offset_type="OFFSET", segments=2, profile=0.6, affect="EDGES")
    return vs


def add_bar(bm, p0, p1, wd, ht, slot="TRIM"):
    a, b = Vector(p0), Vector(p1)
    d = (b - a).normalized()
    up = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
    sd = d.cross(up).normalized()
    u2 = sd.cross(d).normalized()
    vs = []
    for pt in (a, b):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            q = pt + sd * (sx * wd / 2) + u2 * (sy * ht / 2)
            vs.append(bm.verts.new(V(*q)))
    fs = [new_face(bm, [vs[i] for i in q], slot) for q in [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]]
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    return vs


def revolve_x(bm, prof, segs, slot, cx=(0, 0, 0)):
    """Revolve closed profile [(a, rho)] about the X axis through cx."""
    rings = []
    for a, rho in prof:
        ring = []
        for k in range(segs):
            ph = 2 * math.pi * k / segs
            ring.append(bm.verts.new(V(cx[0] + a, cx[1] + rho * math.cos(ph), cx[2] + rho * math.sin(ph))))
        rings.append(ring)
    fs = []
    n = len(prof)
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for k in range(segs):
            q = [r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]]
            if len(set(q)) < 3:
                continue
            f = new_face(bm, list(dict.fromkeys(q)), slot)
            if f:
                fs.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    return fs


def revolve_z(bm, prof, segs, slot):
    """Revolve closed profile [(rho, h)] about the local Z axis; coordinates are used directly (already local, blender frame)."""
    rings = []
    for rho, h in prof:
        rings.append([bm.verts.new(Vector((rho * math.cos(2 * math.pi * k / segs), rho * math.sin(2 * math.pi * k / segs), h))) for k in range(segs)])
    fs = []
    n = len(prof)
    for i in range(n):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for k in range(segs):
            f = new_face(bm, [r0[k], r0[(k + 1) % segs], r1[(k + 1) % segs], r1[k]], slot)
            if f:
                fs.append(f)
    bmesh.ops.recalc_face_normals(bm, faces=fs)


def finish(bm, ang=34):
    bm.normal_update()
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(ang):
            e.smooth = False


def copy_into(dst, src):
    m = {}
    for f in src.faces:
        vs = []
        for v in f.verts:
            if v not in m:
                m[v] = dst.verts.new(v.co)
            vs.append(m[v])
        try:
            g = dst.faces.new(vs)
            g.material_index = f.material_index
        except ValueError:
            pass


def decimate(bm, target):
    me = bpy.data.meshes.new("dec")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("dec", me)
    bpy.context.scene.collection.objects.link(ob)
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    if n > target:
        md = ob.modifiers.new("d", "DECIMATE")
        md.ratio = target / n
        md.use_collapse_triangulate = True
        md.delimit = {"MATERIAL"}
        dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    else:
        me2 = me
    out = bmesh.new()
    out.from_mesh(me2)
    bpy.data.objects.remove(ob)
    return out


def make_obj(name, bm, origin=None, rot=None, ang=34, local=False, target=None, merge=()):
    """bm: faces with SLOTS indices. Creates the object, remapping to the used base materials. origin in my frame."""
    if target:
        bm = decimate(bm, target)
    for m_ in merge:
        copy_into(bm, m_)
        m_.free()
    finish(bm, ang)
    used = []
    for f in bm.faces:
        n = SLOTS[f.material_index]
        n = BASE.get(n, n)
        if n not in used:
            used.append(n)
    for f in bm.faces:
        n = SLOTS[f.material_index]
        f.material_index = used.index(BASE.get(n, n))
    o = None
    me = bpy.data.meshes.new(name)
    if origin is not None and not local:
        bmesh.ops.translate(bm, verts=bm.verts, vec=-V(*origin))
    bm.to_mesh(me)
    bm.free()
    for u in used:
        me.materials.append(MATS[u])
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if origin is not None:
        o.location = V(*origin)
    if rot is not None:
        o.matrix_world = Matrix.Translation(V(*origin)) @ rot
    return o


def empty(name, p):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.08
    o.location = V(*p)
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- the shell
def nose_scale(c, z):
    L2 = c["L"] / 2
    nf, nr = c["nose"]
    if z > L2 - nf:
        t, p = (z - (L2 - nf)) / nf, 2.8
    elif z < -L2 + nr:
        t, p = ((-L2 + nr) - z) / nr, 2.6
    else:
        return 1.0
    t = min(1.0, max(0.0, t))
    return max(0.17, (1 - t ** p) ** (1 / p))


def half_ring(c, z):
    w = c["W"] / 2
    sf = nose_scale(c, z)
    yb, ys, cm, yr = c["_yb"](z), c["_ys"](z), c["_cab"](z), c["_yr"](z)
    h = ys - yb
    wp = w - 0.075
    ch = c["crown"]
    yd = ys + ch
    P = [(0, yb), (0.80 * w, yb), (0.96 * w, yb + 0.08 * h), (w, yb + 0.28 * h), (w, yb + 0.76 * h), (w - 0.03, yb + 0.92 * h), (wp, ys)]
    hood = [(wp * 0.78, yd - ch * 0.61), (wp * 0.52, yd - ch * 0.27), (wp * 0.26, yd - ch * 0.07), (0, yd)]
    gb = w - c["gbase"]
    gt = gb - c["tum"]
    cab = [(gb, ys + 0.025), (gt, yr - 0.075), (gt - c["roofedge"], yr - 0.02), (0, yr + 0.012)]
    for i in range(4):
        P.append((lerp(hood[i][0], cab[i][0], cm), lerp(hood[i][1], cab[i][1], cm)))
    return [(x * sf if i not in (0, 10) else x, y) for i, (x, y) in enumerate(P)]


def seg_half(j):
    h0 = j if j <= 10 else 20 - j
    j1 = (j + 1) % 20
    h1 = j1 if j1 <= 10 else 20 - j1
    return min(h0, h1)


def in_any(z, ranges):
    return any(a <= z <= b for a, b in ranges)


def role(c, s, side, zm, cm):
    if s <= 1:
        return "TRIM"
    dz0, dz1 = c["door"]
    isdoor = dz0 <= zm <= dz1 and 3 <= s <= c["door_smax"]
    if c["open"]:
        o0, o1 = c["open"]
        if o0 <= zm <= o1 and s >= 7:
            return "OPEN"
    if c["roof"] and s in (8, 9) and (in_any(zm, [c["wind"]]) or in_any(zm, [c["rear"]])) and cm > 0.03:
        return "GLASS"
    if isdoor:
        pre = "DL_" if side > 0 else "DR_"
        n = "PAINT"
        if c["roof"] and s == 7 and cm > 0.10:
            g0, g1 = c["door_glass"]
            n = "GLASS" if g0 <= zm <= g1 else ("TRIM" if g0 - 0.09 <= zm else "PAINT")  # in front of the window: the dark corner behind the mirror
        return pre + n
    if c["roof"]:
        if s == 7 and cm > 0.10 and in_any(zm, c["side_glass"]):
            return "GLASS"
        if s == 7 and cm > 0.03 and in_any(zm, [c["wind"]]) and zm > c["door_glass"][1]:
            return "TRIM"
        if s in (8, 9) and (in_any(zm, [c["wind"]]) or in_any(zm, [c["rear"]])) and cm > 0.03:
            return "GLASS"
    return "PAINT"


def build_shell(c):
    zs = set()
    L2 = c["L"] / 2
    z = -L2
    while z <= L2 + 1e-6:
        edge = min(L2 - abs(z), 9)
        zs.add(round(z, 4))
        LVL = c.get("_lod", 0)
        z += (0.07 if edge < 0.1 else 0.2) if LVL == 1 else (0.12 if edge < 0.2 else 0.4) if LVL == 2 else (0.012 if edge < 0.1 else (0.03 if edge < 0.7 else 0.07))
    keys = [p[0] for p in c["cab"]] + (list(c["door"]) if not c.get("_lod") else []) + list(c["door_glass"]) + [v for r in c["side_glass"] for v in r] + list(c["wind"]) + list(c["rear"]) + list(c["cab_z"])
    if c["open"]:
        keys += list(c["open"])
    for k in keys:
        zs.add(round(k, 4))
    keyset = {round(k, 4) for k in keys} | {round(L2, 4), round(-L2, 4)}
    zs = sorted(keyset | zs)
    out = []
    for q in zs:
        if q in keyset:
            while out and out[-1] not in keyset and q - out[-1] <= 0.02:
                out.pop()
            if not out or q - out[-1] > 0.004:
                out.append(q)
        elif (not out or q - out[-1] > 0.02) and not any(abs(q - k) <= 0.02 for k in keyset):
            out.append(q)
    zs = out
    bm = bmesh.new()
    rings = []
    for z in zs:
        hp = half_ring(c, z)
        full = hp[:11] + [(-hp[i][0], hp[i][1]) for i in range(9, 0, -1)]
        rings.append([bm.verts.new(V(x, y, z)) for x, y in full])
    for k in range(len(rings) - 1):
        zm = (zs[k] + zs[k + 1]) / 2
        cm = c["_cab"](zm)
        for j in range(20):
            s = seg_half(j)
            side = 1 if j < 10 else -1
            q = [rings[k][j], rings[k][(j + 1) % 20], rings[k + 1][(j + 1) % 20], rings[k + 1][j]]
            if len(set(q)) < 4:
                continue
            new_face(bm, q, role(c, s, side, zm, cm))
    f1 = new_face(bm, rings[0][::-1], "PAINT")
    f2 = new_face(bm, rings[-1], "PAINT")
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    return bm


def cut_arches(c, bm):
    me = bpy.data.meshes.new("shell")
    bm.to_mesh(me)
    for n in SLOTS:
        me.materials.append(MATS[BASE.get(n, n)])
    sh = bpy.data.objects.new("shell", me)
    bpy.context.scene.collection.objects.link(sh)
    cb = bmesh.new()
    R = c["r"] + 0.05
    NS = {0: 36, 1: 16, 2: 12}[c.get("_lod", 0)]
    for zc in (c["zfa"], c["zra"]):
        for sx in (-1, 1):
            x0, x1 = sx * (c["track"] / 2 - 0.23), sx * (c["W"] / 2 + 0.2)
            rings = []
            for xx in (x0, x1):
                rings.append([cb.verts.new(V(xx, c["r"] + R * math.cos(2 * math.pi * k / NS), zc + R * math.sin(2 * math.pi * k / NS))) for k in range(NS)])
            fs = []
            for k in range(NS):
                fs.append(cb.faces.new([rings[0][k], rings[0][(k + 1) % NS], rings[1][(k + 1) % NS], rings[1][k]]))
            fs.append(cb.faces.new(rings[0]))
            fs.append(cb.faces.new(rings[1][::-1]))
            bmesh.ops.recalc_face_normals(cb, faces=fs)
    for f in cb.faces:
        f.material_index = SI["TRIM"]
    cm = bpy.data.meshes.new("cutter")
    cb.to_mesh(cm)
    cb.free()
    for n in SLOTS:
        cm.materials.append(MATS[BASE.get(n, n)])
    co = bpy.data.objects.new("cutter", cm)
    bpy.context.scene.collection.objects.link(co)
    md = sh.modifiers.new("arch", "BOOLEAN")
    md.operation = "DIFFERENCE"
    md.solver = "EXACT"
    md.object = co
    dg = bpy.context.evaluated_depsgraph_get()
    ev = bpy.data.meshes.new_from_object(sh.evaluated_get(dg))
    out = bmesh.new()
    out.from_mesh(ev)
    bpy.data.objects.remove(sh)
    bpy.data.objects.remove(co)
    return out


# ---------------------------------------------------------------- patches on the shell surface
def patch_z(bvh, xs, ys, front, slot, bm, off=0.007):
    """Plate that follows the surface seen by rays along z; front=True rays go -z from the front."""
    zo = 6.0 if front else -6.0
    # my frame direction (0,0,-1) -> blender (0,+1,0); (0,0,1) -> (0,-1,0)
    dirb = V(0, 0, -1) if front else V(0, 0, 1)
    grid = []
    for y in ys:
        row = []
        for x in xs:
            hit = bvh.ray_cast(V(x, y, zo), dirb)
            row.append(None if hit[0] is None else hit[0] + hit[1] * off)
        grid.append(row)
    return _grid_faces(bm, grid, slot, -dirb)


def patch_x(bvh, zs, ys, side, slot, bm, off=0.007):
    xo = 4.0 * side
    dirb = V(-side, 0, 0)
    grid = []
    for y in ys:
        row = []
        for z in zs:
            hit = bvh.ray_cast(V(xo, y, z), dirb)
            row.append(None if hit[0] is None else hit[0] + hit[1] * off)
        grid.append(row)
    return _grid_faces(bm, grid, slot, -dirb)


def _grid_faces(bm, grid, slot, outward):
    vg = [[bm.verts.new(p) if p is not None else None for p in row] for row in grid]
    fs = []
    for i in range(len(vg) - 1):
        for j in range(len(vg[0]) - 1):
            q = [vg[i][j], vg[i][j + 1], vg[i + 1][j + 1], vg[i + 1][j]]
            if None in q:
                continue
            f = new_face(bm, q, slot)
            if f:
                f.normal_update()
                if f.normal.dot(outward) < 0:
                    f.normal_flip()
                fs.append(f)
    return fs


def hit_x(bvh, y, z, side):
    h = bvh.ray_cast(V(4.0 * side, y, z), V(-side, 0, 0))
    return None if h[0] is None else W(h[0])[0]


# ---------------------------------------------------------------- wheels
def make_wheel(c, side, name):
    r, tw = c["r"], c["tw"]
    rr = r * c["rimk"]
    bm = bmesh.new()
    LV = c.get("_lod", 0)
    if LV:
        sg = 9 if LV == 1 else 6
        pr = [(-.5 * tw, rr), (-.3 * tw, r), (.3 * tw, r), (.5 * tw, rr)] if LV == 1 else [(-.5 * tw, rr), (0, r), (.5 * tw, rr)]
        revolve_x(bm, [(side * a, p) for a, p in pr], sg, "TRIM")
        if LV == 1:
            vs = [bm.verts.new(V(side * .51 * tw, rr * .9 * math.cos(2 * math.pi * k / sg), rr * .9 * math.sin(2 * math.pi * k / sg))) for k in range(sg)]
            f = new_face(bm, vs if side > 0 else vs[::-1], "METAL")
            bmesh.ops.recalc_face_normals(bm, faces=[f])
            f.normal_update()
            if f.normal.x * side < 0:
                f.normal_flip()
        return bm
    sg = 32
    k = side
    tyre = [(-.46 * tw, rr * 1.0), (-.50 * tw, rr + .35 * (r - rr)), (-.45 * tw, r - .025), (-.30 * tw, r), (.30 * tw, r), (.45 * tw, r - .025), (.50 * tw, rr + .35 * (r - rr)), (.46 * tw, rr * 1.0), (.46 * tw, rr * .90), (-.46 * tw, rr * .90)]
    revolve_x(bm, [(k * a, p) for a, p in tyre], sg, "TRIM")
    lip = [(-.34 * tw, rr * .99), (.47 * tw, rr * 1.0), (.47 * tw, rr * .92), (-.34 * tw, rr * .90)]
    revolve_x(bm, [(k * a, p) for a, p in lip], sg, "METAL")
    disc = [(.04 * tw, .03), (.04 * tw, rr * .92), (.14 * tw, rr * .92), (.14 * tw, .03)]
    revolve_x(bm, [(k * a, p) for a, p in disc], 24, "TRIM")
    cap = [(.34 * tw, .0), (.34 * tw, .055), (.42 * tw, .05), (.44 * tw, .0)]
    revolve_x(bm, [(k * a, max(p, .002)) for a, p in cap], 12, "METAL")
    n = c["spokes"]
    for i in range(n):
        ph = 2 * math.pi * i / n + .3
        ln = rr * .90 - .04
        cy, cz = (.04 + ln / 2) * math.cos(ph), (.04 + ln / 2) * math.sin(ph)
        # a thin tapered spoke, long side radial, rotated about the X axis
        vs = []
        for sa in (-1, 1):
            for sl, wd in ((-1, .020), (1, .034)):
                for sw in (-1, 1):
                    rad, tan = (.04 + ln / 2) + sl * ln / 2, sw * wd
                    y = rad * math.cos(ph) - tan * math.sin(ph)
                    z = rad * math.sin(ph) + tan * math.cos(ph)
                    vs.append(bm.verts.new(V(k * (.34 * tw + sa * .016), y, z)))
        fs = [new_face(bm, [vs[i2] for i2 in q], "METAL") for q in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]]
        bmesh.ops.recalc_face_normals(bm, faces=fs)
    return bm


# ---------------------------------------------------------------- steering wheel
def make_steering(c):
    bm = bmesh.new()
    R, rm = 0.17, 0.017
    prof = [(R + rm * math.cos(a), rm * math.sin(a)) for a in [2 * math.pi * i / 8 for i in range(8)]]
    revolve_z(bm, prof, 28, "TRIM")
    for a in (0, math.pi * 0.62, math.pi * 1.38):
        p = Vector((math.cos(a) * R * .5, math.sin(a) * R * .5, 0))
        q = Vector((math.cos(a) * R, math.sin(a) * R, 0))
        add_bar_local(bm, p, q, .035, .014, "TRIM")
    revolve_z(bm, [(0.0001, .02), (.05, .02), (.05, -.012), (0.0001, -.012)], 14, "METAL")
    return bm


def add_bar_local(bm, a, b, wd, ht, slot):
    d = (b - a).normalized()
    sd = d.cross(Vector((0, 0, 1))).normalized()
    u2 = Vector((0, 0, 1))
    vs = []
    for pt in (a, b):
        for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            vs.append(bm.verts.new(pt + sd * (sx * wd / 2) + u2 * (sy * ht / 2)))
    fs = [new_face(bm, [vs[i] for i in q], slot) for q in [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]]
    bmesh.ops.recalc_face_normals(bm, faces=fs)


# ---------------------------------------------------------------- interior
def dash(bm, c, hx, hy, hz):
    """Dashboard: profile in (z, y) extruded across the cabin."""
    zf = c["cab_z"][1]
    fl = c["floor"]
    top = hy + 0.43
    pr = [(zf, fl), (zf, top - 0.02), (hz + 0.92, top), (hz + 0.72, top + 0.02), (hz + 0.70, top - 0.10), (hz + 0.64, hy + 0.20), (hz + 0.64, hy - 0.04), (hz + 0.84, fl + 0.10), (hz + 0.84, fl)]
    xe = c["W"] / 2 - 0.15
    ps = []
    for x in (-xe, xe):
        ps.append([bm.verts.new(V(x, y, z)) for z, y in pr])
    n = len(pr)
    fs = []
    for i in range(n):
        q = [ps[0][i], ps[0][(i + 1) % n], ps[1][(i + 1) % n], ps[1][i]]
        fs.append(new_face(bm, q, "INTERIOR"))
    fs.append(new_face(bm, ps[0][::-1], "INTERIOR"))
    fs.append(new_face(bm, ps[1], "INTERIOR"))
    bmesh.ops.recalc_face_normals(bm, faces=fs)
    # instrument hood and screen strip
    return top


def seat(bm, c, x, hy, hz, rake=0.24):
    fl = c["floor"]
    # cushion, back, head rest (hip point = pelvis, .10 above the cushion top)
    add_box(bm, (x, hy - 0.18, hz + 0.08), (0.50, 0.16, 0.54), rx=-0.05, bev=0.035, slot="INTERIOR")
    add_box(bm, (x, (fl + hy - 0.26) / 2, hz + 0.05), (0.26, hy - 0.26 - fl + 0.02, 0.34), slot="TRIM")
    bh = 0.60
    cx, cy = hz - 0.13 - math.sin(rake) * bh / 2, hy - 0.10 + math.cos(rake) * bh / 2
    add_box(bm, (x, cy, cx), (0.50, bh, 0.13), rx=-rake, bev=0.035, slot="INTERIOR")
    tx, ty = hz - 0.13 - math.sin(rake) * (bh + 0.12), hy - 0.10 + math.cos(rake) * (bh + 0.12)
    add_box(bm, (x, ty, tx), (0.23, 0.17, 0.09), rx=-rake, bev=0.03, slot="INTERIOR")
    return ty + 0.085


def build_interior(c, bm):
    hx, hy, hz = c["hip"]
    fl = c["floor"]
    dash(bm, c, hx, hy, hz)
    # console between the seats
    add_box(bm, (0, (fl + hy - 0.02) / 2 + 0.02, hz + 0.40), (0.22, hy - fl - 0.02, 0.95), bev=0.03, slot="INTERIOR")
    # pedals
    px = -hx
    for dx, w_, h_ in ((-0.10, 0.07, 0.05), (0.0, 0.05, 0.05), (0.10, 0.05, 0.05)):
        add_box(bm, (px + dx, fl + 0.16, hz + 0.86), (w_ + 0.03, 0.13, 0.015), rx=0.5, slot="TRIM")
    for sx in (-1, 1):
        seat(bm, c, sx * hx, hy, hz)
    for rs in c.get("rear_seat", []):
        zr, yr_ = rs
        add_box(bm, (0, yr_ - 0.17, zr + 0.05), (c["W"] - 0.46, 0.16, 0.50), bev=0.03, slot="INTERIOR")
        add_box(bm, (0, yr_ + 0.20, zr - 0.20), (c["W"] - 0.46, 0.60, 0.13), rx=-0.2, bev=0.035, slot="INTERIOR")
    return bm


# ---------------------------------------------------------------- the car
def build_car(cid, c):
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    LV = c.get("_lod", 0)
    if LV:
        c["door"] = (9, 9)
        c["side_glass"] = list(c["side_glass"]) + ([c["door_glass"]] if c["roof"] else [])
        BASE["INTERIOR"] = "TRIM"
    else:
        BASE.pop("INTERIOR", None)
    c["_yb"] = mono(c["yb"])
    c["_ys"] = mono(c["ys"])
    cm = mono(c["cab"], linear=True)
    c["_cab"] = lambda z, cm=cm: (lambda t: lerp(t, t * t * (3 - 2 * t), 0.35))(cm(z))
    c["_yr"] = mono(c["yrk"])
    hx, hy, hz = c["hip"]
    c["floor"] = c["_yb"](hz) + 0.10
    bm = build_shell(c)
    bm = cut_arches(c, bm)
    bm.normal_update()
    bvh = BVHTree.FromBMesh(bm)
    cz0, cz1 = c["cab_z"]
    dz0, dz1 = c["door"]

    body = bmesh.new()
    glass = bmesh.new()
    doors = {"DL": bmesh.new(), "DR": bmesh.new()}
    vmap = {}

    def cp(dst, f, slot=None, rev=False, d=0.0, vm=None):
        vs = []
        for v in f.verts:
            key = (id(dst), v.index, d)
            if key not in vmap:
                vmap[key] = dst.verts.new(v.co - v.normal * d)
            vs.append(vmap[key])
        if rev:
            vs = vs[::-1]
        return new_face(dst, vs, slot or SLOTS[f.material_index])

    def iv(v, d):
        k = (id(body), v.index, d)
        if k not in vmap:
            vmap[k] = body.verts.new(v.co - v.normal * d)
        return vmap[k]
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    # inner skin (lining) built from shell faces between the firewall and the rear bulkhead
    DL = c["lining"]
    for f in bm.faces:
        n = SLOTS[f.material_index]
        zc = -f.calc_center_median().y
        if n in ("GLASS", "DL_GLASS", "DR_GLASS", "OPEN"):
            continue
        if cz0 <= zc <= cz1 and (LV < 2 or c["open"]) and not (n in ("DL_PAINT", "DL_TRIM", "DR_PAINT", "DR_TRIM") and False):
            cp(body, f, "INTERIOR", True, DL)
    # cap polygons at the firewall and the rear bulkhead
    for zend, towards in (() if (LV == 2 and not c["open"]) else ((cz1, -1), (cz0, 1))):
        vs = [v for v in bm.verts if abs(-v.co.y - zend) < 1e-4 and not any(abs(v.co.x - o.co.x) < 1e-6 and abs(v.co.z - o.co.z) < 1e-6 and v is not o for o in [])]
        mid = Vector((0, 0, sum(v.co.z for v in vs) / len(vs)))
        vs.sort(key=lambda v: math.atan2(v.co.x, v.co.z - mid.z))
        key_ids = []
        poly = []
        for v in vs:
            k = (id(body), v.index, DL)
            if k not in vmap:
                vmap[k] = body.verts.new(v.co - v.normal * DL)
            poly.append(vmap[k])
        f = new_face(body, poly, "INTERIOR")
        if f is not None:
            f.normal_update()
            if (-f.normal.y) * towards < 0:
                f.normal_flip()
    # opening lip (roadster): bridge the open edges to the lining
    if c["open"]:
        for f in bm.faces:
            if SLOTS[f.material_index] != "OPEN":
                continue
            for e in f.edges:
                other = [g for g in e.link_faces if g is not f]
                if other and SLOTS[other[0].material_index] != "OPEN":
                    a, b = e.verts
                    va, vb, ba, bb = iv(a, DL), iv(b, DL), iv(a, 0.0), iv(b, 0.0)
                    new_face(body, [ba, bb, vb, va], "INTERIOR")
    # sort the shell faces to their parts
    for f in bm.faces:
        n = SLOTS[f.material_index]
        if n == "OPEN":
            continue
        if n == "GLASS":
            cp(glass, f)
        elif n.startswith("DL_"):
            cp(doors["DL"], f)
        elif n.startswith("DR_"):
            cp(doors["DR"], f)
        else:
            cp(body, f)
    # door cards, a hair inside the door skin
    for k, db in doors.items():
        for f in bm.faces:
            n = SLOTS[f.material_index]
            if n.startswith(k + "_") and not n.endswith("GLASS"):
                cp(db, f, "INTERIOR", True, 0.035)
    # lamps, grille, splitters, door handles, mirrors  (surface patches)
    lamp_h = bmesh.new()
    lamp_t = bmesh.new()
    for spec in c["patches"]:
        kind, face, x0, x1, y0, y1, nx, ny = spec
        if LV:
            if kind not in ("head", "tail"):
                continue
            nx, ny = max(2, nx // 4), 1
        xs = [lerp(x0, x1, i / nx) for i in range(nx + 1)]
        ys_ = [lerp(y0, y1, i / ny) for i in range(ny + 1)]
        dst = {"head": lamp_h, "tail": lamp_t, "trim": body, "metal": body}[kind]
        slot = {"head": "LAMP_HEAD", "tail": "LAMP_TAIL", "trim": "TRIM", "metal": "METAL"}[kind]
        patch_z(bvh, xs, ys_, face == "front", slot, dst, off=(0.006 if kind != "trim" else 0.004) + (0.02 if c.get("_lod") == 1 else 0))  # the coarse shell bulges through a plate that lies closer
    for side in (() if LV else (1, -1)):
        for zq in (dz0, dz1):
            yl = c["_yb"](zq) + 0.22
            yh = c["_ys"](zq) + (0.01 if not c["roof"] else 0.0)
            patch_x(bvh, [zq - 0.004, zq + 0.004], [yl + i * (yh - yl) / 6 for i in range(7)], side, "TRIM", body, off=0.0025)
    for k, side in (() if LV else (("DL", 1), ("DR", -1))):
        hz_ = c["handle"]
        zs_ = [lerp(hz_[0] - 0.08, hz_[0] + 0.08, i / 4) for i in range(5)]
        patch_x(bvh, zs_, [hz_[1] - 0.012, hz_[1] + 0.012], side, "TRIM", doors[k], off=0.009)
    for side in (() if LV else (-1, 1)):
        zm_, ym_ = c["mirror"]
        xw = hit_x(bvh, ym_ - 0.1, zm_, side)
        xw = abs(xw) if xw else c["W"] / 2
        mx = side * (xw + 0.10)
        add_box(body, (mx, ym_, zm_), (0.17, 0.10, 0.12), ry=side * 0.0, bev=0.025, slot="PAINT", taper=(0.8, 0.8))
        add_bar(body, (side * (xw - 0.0), ym_ - 0.05, zm_ + 0.02), (side * (xw + 0.05), ym_ - 0.02, zm_), 0.03, 0.025, "TRIM")
        # glass of the mirror face
    if LV:
        hx_, hy_, hz_ = c["hip"]
        if LV == 1 or c["open"]:
            add_box(body, (0, hy_ + 0.20, hz_ + 0.80), (c["W"] - 0.4, 0.40, 0.30), slot="INTERIOR")
            for sx in (-1, 1):
                add_box(body, (sx * hx_, hy_ + 0.20, hz_ - 0.20), (0.5, 0.6, 0.13), slot="INTERIOR")
    else:
        build_interior(c, body)
    extra(c, body, glass, bvh)
    if LV:
        objs = []
        for nm, zc, sx, sd in (("wheel_fl", c["zfa"], 1, 1), ("wheel_fr", c["zfa"], -1, -1), ("wheel_rl", c["zra"], 1, 1), ("wheel_rr", c["zra"], -1, -1)):
            objs.append(make_obj(nm, make_wheel(c, sd, nm), origin=(sx * c["track"] / 2, c["r"], zc), ang=50, local=True))
        tg = {1: (1500, 330), 2: (400, 80)}[LV]
        objs.append(make_obj("body", body, ang=36, target=tg[0], merge=[lamp_h, lamp_t]))
        objs.append(make_obj("glass", glass, ang=60, target=tg[1]))
        return objs
    # steering wheel
    sx_, sy_, sz_ = -hx, hy + 0.38, hz + 0.58
    tilt = c.get("tilt", 0.44)
    n_ = Vector((0, math.sin(tilt), -math.cos(tilt)))  # up the column, towards the driver (my frame)
    zb = V(*n_)
    xb = Vector((1, 0, 0))
    yb_ = zb.cross(xb).normalized()
    rotm = Matrix(((xb.x, yb_.x, zb.x, 0), (xb.y, yb_.y, zb.y, 0), (xb.z, yb_.z, zb.z, 0), (0, 0, 0, 1)))
    steer = make_steering(c)
    for v in steer.verts:
        pass
    sob = bpy.data.meshes.new("steering")
    finish(steer)
    used = ["TRIM", "METAL"]
    for f in steer.faces:
        f.material_index = used.index(SLOTS[f.material_index])
    steer.to_mesh(sob)
    steer.free()
    for u in used:
        sob.materials.append(MATS[u])
    steering = bpy.data.objects.new("steering", sob)
    bpy.context.scene.collection.objects.link(steering)
    steering.rotation_mode = "QUATERNION"
    steering.matrix_world = Matrix.Translation(V(sx_, sy_, sz_)) @ rotm
    # doors
    objs = []
    for k, nm, side in (("DL", "door_fl", 1), ("DR", "door_fr", -1)):
        db = doors[k]
        vs_ = [v for v in db.verts]
        zmax = max(-v.co.y for v in vs_)
        front = [v for v in vs_ if abs(-v.co.y - zmax) < 0.02]
        hxx = sum(v.co.x for v in front) / len(front)
        ymin = min(v.co.z for v in vs_)
        ymax = max(v.co.z for v in vs_)
        hinge = (hxx, (ymin + ymax) / 2, zmax)
        c["_hinge_" + k] = hinge
        c["_dtop_" + k] = ymax
        objs.append(make_obj(nm, db, origin=hinge))
    # wheels
    for nm, zc, sx, sd in (("wheel_fl", c["zfa"], 1, 1), ("wheel_fr", c["zfa"], -1, -1), ("wheel_rl", c["zra"], 1, 1), ("wheel_rr", c["zra"], -1, -1)):
        wb = make_wheel(c, sd, nm)
        objs.append(make_obj(nm, wb, origin=(sx * c["track"] / 2, c["r"], zc), ang=50, local=True))
    objs.append(make_obj("body", body, ang=36))
    objs.append(make_obj("glass", glass, ang=60))
    objs.append(make_obj("lamp_head", lamp_h, ang=60))
    objs.append(make_obj("lamp_tail", lamp_t, ang=60))
    objs.append(steering)
    # points
    c["seat_d"] = (-hx, hy, hz)
    c["seat_p"] = (hx, hy, hz)
    c["eye"] = (-hx, hy + 0.72, hz - 0.08)
    for nm, p in (("seat_driver", c["seat_d"]), ("seat_passenger", c["seat_p"]), ("eye_driver", c["eye"])):
        objs.append(empty(nm, p))
    c["steer_at"] = (sx_, sy_, sz_)
    c["tilt_"] = tilt
    return objs


def extra(c, body, glass, bvh):
    fn = c.get("extra")
    if fn:
        fn(c, body, glass, bvh)


def roadster_extra(c, body, glass, bvh):
    # windscreen frame and glass, and a rear tonneau hump behind the head rests
    x0 = 0.70
    zb, yb_ = c["open"][1], c["_ys"](c["open"][1]) + c["crown"] - 0.02
    zt, yt = zb - 0.34, c["wtop"]
    for s in (-1, 1):
        add_bar(body, (s * x0, yb_, zb), (s * (x0 - 0.06), yt, zt), 0.045, 0.05, "TRIM")
    add_bar(body, (-(x0 - 0.06), yt, zt), (x0 - 0.06, yt, zt), 0.03, 0.035, "TRIM")
    vs = [glass.verts.new(V(*p)) for p in ((-(x0 - 0.02), yb_ + 0.01, zb - 0.01), ((x0 - 0.02), yb_ + 0.01, zb - 0.01), ((x0 - 0.08), yt - 0.02, zt + 0.01), (-(x0 - 0.08), yt - 0.02, zt + 0.01))]
    new_face(glass, vs, "GLASS")
    new_face(glass, vs[::-1], "GLASS")
    c["_wtop"] = yt


# ---------------------------------------------------------------- the four cars
# The side glass must end in front of the rear glass (a hand's width or more): where the two overlap no pillar is left, only its foot.
CARS = {
    "ev-coupe-suv": dict(
        name="Electric coupé SUV", electric=True, L=4.80, W=1.92, wb=2.90, zfa=1.45, zra=-1.45, track=1.64, r=0.375, tw=0.245, rimk=0.70, spokes=5,
        yb=[(-2.4, .40), (-2.25, .31), (-2.0, .22), (-1.7, .18), (1.7, .18), (2.0, .22), (2.25, .29), (2.4, .36)],
        ys=[(-2.4, 1.0), (-2.3, 1.05), (-2.0, 1.08), (-1.5, 1.08), (-.5, 1.05), (.3, 1.03), (.9, 1.00), (1.4, .94), (1.9, .88), (2.2, .81), (2.4, .72)],
        crown=0.03, yrk=[(-2.4, 1.675), (2.4, 1.675)], tum=0.13, gbase=0.17, roofedge=0.17, nose=(0.62, 0.5),
        cab=[(-2.4, 0), (-2.1, 0), (-0.65, 1), (0.16, 1), (1.05, 0), (2.4, 0)],
        roof=True, open=None, door=(-0.25, 0.88), door_smax=8, door_glass=(-0.17, 0.74),
        side_glass=[(-0.84, -0.30)], wind=(0.22, 0.98), rear=(-1.85, -0.97), cab_z=(-1.0, 0.83),
        hip=(0.37, 0.62, -0.12), lining=0.075, handle=(0.30, 0.86), mirror=(0.80, 1.14),
        rear_seat=[(-0.82, 0.64)],
        patches=[("head", "front", -0.70, 0.70, 0.62, 0.655, 36, 1), ("head", "front", 0.46, 0.78, 0.585, 0.685, 8, 2), ("head", "front", -0.78, -0.46, 0.585, 0.685, 8, 2),
                 ("trim", "front", -0.52, 0.52, 0.40, 0.54, 16, 2), ("trim", "front", -0.80, 0.80, 0.22, 0.31, 20, 1),
                 ("tail", "rear", -0.70, 0.70, 0.88, 0.92, 36, 1), ("tail", "rear", 0.56, 0.78, 0.82, 0.96, 6, 2), ("tail", "rear", -0.78, -0.56, 0.82, 0.96, 6, 2),
                 ("trim", "rear", -0.75, 0.75, 0.30, 0.46, 18, 1)],
    ),
    "grand-tourer": dict(
        name="Grand tourer", electric=False, L=4.75, W=1.90, wb=2.80, zfa=1.45, zra=-1.35, track=1.62, r=0.35, tw=0.255, rimk=0.72, spokes=10,
        yb=[(-2.375, .36), (-2.2, .24), (-1.9, .15), (-1.6, .125), (1.6, .125), (1.95, .15), (2.2, .21), (2.375, .30)],
        ys=[(-2.375, .86), (-2.2, .94), (-1.7, .96), (-1.0, .93), (0, .88), (0.7, .87), (1.3, .86), (1.9, .82), (2.2, .76), (2.375, .66)],
        crown=0.035, yrk=[(-2.4, 1.375), (2.4, 1.375)], tum=0.14, gbase=0.17, roofedge=0.17, nose=(0.75, 0.45),
        cab=[(-2.375, 0), (-2.05, 0), (-1.0, 1), (-0.15, 1), (0.60, 0), (2.375, 0)],
        roof=True, open=None, door=(-1.0, 0.42), door_smax=8, door_glass=(-0.92, 0.28),
        side_glass=[], wind=(-0.10, 0.52), rear=(-1.90, -1.12), cab_z=(-1.30, 0.40),
        hip=(0.36, 0.34, -0.56), lining=0.065, handle=(-0.55, 0.60), mirror=(0.34, 0.97),
        rear_seat=[],
        patches=[("head", "front", 0.34, 0.78, 0.50, 0.60, 12, 2), ("head", "front", -0.78, -0.34, 0.50, 0.60, 12, 2),
                 ("trim", "front", -0.30, 0.30, 0.34, 0.48, 12, 3), ("trim", "front", -0.80, 0.80, 0.18, 0.26, 20, 1),
                 ("tail", "rear", 0.38, 0.80, 0.72, 0.80, 12, 2), ("tail", "rear", -0.80, -0.38, 0.72, 0.80, 12, 2),
                 ("trim", "rear", -0.70, 0.70, 0.24, 0.38, 16, 1)],
    ),
    "saloon": dict(
        name="Saloon", electric=False, L=5.10, W=1.90, wb=3.05, zfa=1.62, zra=-1.43, track=1.64, r=0.36, tw=0.235, rimk=0.70, spokes=7,
        yb=[(-2.55, .38), (-2.4, .28), (-2.1, .20), (-1.8, .17), (1.8, .17), (2.1, .21), (2.35, .27), (2.55, .34)],
        ys=[(-2.55, .98), (-2.4, 1.02), (-2.0, 1.05), (-1.2, 1.02), (-.2, .99), (.6, .97), (1.3, .94), (1.9, .90), (2.3, .84), (2.55, .74)],
        crown=0.03, yrk=[(-2.6, 1.515), (2.6, 1.515)], tum=0.13, gbase=0.17, roofedge=0.17, nose=(0.6, 0.5),
        cab=[(-2.55, 0), (-1.75, 0), (-1.2, 1), (0.0, 1), (0.82, 0), (2.55, 0)],
        roof=True, open=None, door=(-0.30, 0.74), door_smax=8, door_glass=(-0.22, 0.60),
        side_glass=[(-1.12, -0.44)], wind=(0.08, 0.76), rear=(-1.65, -1.25), cab_z=(-1.05, 0.62),
        hip=(0.37, 0.46, -0.28), lining=0.07, handle=(0.18, 0.92), mirror=(0.64, 1.10),
        rear_seat=[(-0.88, 0.50)],
        patches=[("head", "front", 0.34, 0.78, 0.60, 0.70, 14, 2), ("head", "front", -0.78, -0.34, 0.60, 0.70, 14, 2),
                 ("trim", "front", -0.32, 0.32, 0.42, 0.58, 12, 3), ("trim", "front", -0.82, 0.82, 0.22, 0.32, 20, 1),
                 ("tail", "rear", 0.40, 0.80, 0.84, 0.93, 12, 2), ("tail", "rear", -0.80, -0.40, 0.84, 0.93, 12, 2),
                 ("trim", "rear", -0.72, 0.72, 0.30, 0.44, 16, 1)],
    ),
    "roadster": dict(
        name="Roadster", electric=False, L=4.35, W=1.82, wb=2.55, zfa=1.30, zra=-1.25, track=1.56, r=0.34, tw=0.245, rimk=0.72, spokes=6,
        yb=[(-2.175, .36), (-2.0, .24), (-1.7, .15), (-1.4, .12), (1.4, .12), (1.7, .15), (1.95, .20), (2.175, .28)],
        ys=[(-2.175, .84), (-2.0, .90), (-1.5, .91), (-.9, .87), (0, .82), (.6, .82), (1.3, .80), (1.8, .75), (2.0, .70), (2.175, .62)],
        crown=0.03, yrk=[(-2.2, 1.0), (2.2, 1.0)], tum=0.1, gbase=0.17, roofedge=0.17, nose=(0.7, 0.4),
        cab=[(-2.2, 0), (2.2, 0)],
        roof=False, open=(-0.92, 0.52), door=(-0.62, 0.30), door_smax=6, door_glass=(0, 0),
        side_glass=[], wind=(0, 0), rear=(0, 0), cab_z=(-0.92, 0.52),
        hip=(0.36, 0.30, -0.42), lining=0.06, handle=(-0.20, 0.64), mirror=(0.40, 0.92),
        rear_seat=[], wtop=1.08, extra=roadster_extra,
        patches=[("head", "front", 0.34, 0.74, 0.50, 0.58, 12, 2), ("head", "front", -0.74, -0.34, 0.50, 0.58, 12, 2),
                 ("trim", "front", -0.28, 0.28, 0.32, 0.46, 12, 3), ("trim", "front", -0.76, 0.76, 0.16, 0.24, 20, 1),
                 ("tail", "rear", 0.40, 0.78, 0.70, 0.78, 12, 2), ("tail", "rear", -0.78, -0.40, 0.70, 0.78, 12, 2),
                 ("trim", "rear", -0.66, 0.66, 0.22, 0.34, 16, 1)],
    ),
}


# ---------------------------------------------------------------- measuring
def measure(cid, c, objs):
    mn = [1e9] * 3
    mx = [-1e9] * 3
    tris = 0
    tri_list = []
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != "MESH":
            continue
        me = o.data
        mw = o.matrix_world
        for v in me.vertices:
            p = W(mw @ v.co)
            for i in range(3):
                mn[i] = min(mn[i], p[i])
                mx[i] = max(mx[i], p[i])
        me.calc_loop_triangles()
        tris += len(me.loop_triangles)
        if o.name not in ("steering",) and not o.name.startswith("wheel"):
            for t in me.loop_triangles:
                tri_list.append([mw @ me.vertices[i].co for i in t.vertices])
    wmax = 0.0
    for o in objs:
        if o.type != "MESH":
            continue
        for v in o.data.vertices:
            p = W(o.matrix_world @ v.co)
            if o.name == "body" and abs(p[2] - c["mirror"][0]) < 0.25 and p[1] > c["mirror"][1] - 0.15 and abs(p[0]) > 0.7:
                continue
            wmax = max(wmax, abs(p[0]))
    c["_wbody"] = round(2 * wmax, 3)
    # roof lining: ray up from each hip point
    verts, polys = [], []
    for t in tri_list:
        b = len(verts)
        verts += t
        polys.append((b, b + 1, b + 2))
    bvh = BVHTree.FromPolygons(verts, polys)
    roof = []
    for p in (c["seat_d"], c["seat_p"]):
        h = bvh.ray_cast(V(*p), V(0, 1, 0)) if not c["roof"] else bvh.ray_cast(V(*p), Vector((0, 0, 1)))
        roof.append(None if h[0] is None else round(W(h[0])[1], 3))
    if not c["roof"]:
        roof = [c["wtop"], c["wtop"]]
    r3 = lambda t: [round(v, 3) for v in t]
    hd, hp = c["_hinge_DL"], c["_hinge_DR"]
    cd = {
        "id": cid, "name": c["name"], "electric": c["electric"],
        "length": round(mx[2] - mn[2], 3), "width": c["_wbody"], "widthWithMirrors": round(mx[0] - mn[0], 3), "height": round(mx[1] - mn[1], 3),
        "wheelbase": round(c["zfa"] - c["zra"], 3), "track": c["track"], "wheelRadius": c["r"],
        "seatDriver": r3(c["seat_d"]), "seatPassenger": r3(c["seat_p"]), "eyeDriver": r3(c["eye"]),
        "steering": {"at": r3(c["steer_at"]), "tilt": round(c["tilt_"], 3)},
        "doorFl": {"hinge": r3(hd)}, "doorFr": {"hinge": r3(hp)},
        "roofDriver": roof[0], "roofPassenger": roof[1], "triangles": tris,
        "bounds": {"min": r3(mn), "max": r3(mx)},
    }
    return cd


# ---------------------------------------------------------------- preview renders
def render(cid, c, outdir):
    sc = bpy.context.scene
    MATS["PAINT"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*TINT, 1)
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 960, 540
    sc.render.film_transparent = False
    try:
        sc.eevee.taa_render_samples = 24
    except Exception:
        pass
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    bgn = w.node_tree.nodes["Background"]
    bgn.inputs[0].default_value = (0.80, 0.84, 0.90, 1)
    bgn.inputs[1].default_value = 1.1
    sc.world = w
    bm = bmesh.new()
    gv = [bm.verts.new(V(x, 0, z)) for x, z in ((-12, -12), (12, -12), (12, 12), (-12, 12))]
    bm.faces.new(gv)
    gm = bpy.data.meshes.new("ground")
    bm.to_mesh(gm)
    gmat = bpy.data.materials.new("g")
    gmat.diffuse_color = (0.45, 0.47, 0.5, 1)
    gmat.use_nodes = True
    gmat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.4, 0.42, 0.45, 1)
    gm.materials.append(gmat)
    g = bpy.data.objects.new("ground", gm)
    sc.collection.objects.link(g)
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.2
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.collection.objects.link(so)
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    L2 = c["L"] / 2
    views = {
        "front34": ((3.9, 1.5, 4.2), (0, .65, 0), 40),
        "side": ((7.5, 1.0, 0.0), (0, .7, 0), 32),
        "rear34": ((-3.9, 1.6, -4.4), (0, .65, 0), 40),
        "top": ((0.01, 9.0, 0.01), (0, 0, 0), 40),
        "front": ((0.0, 0.8, 7.0), (0, .75, 0), 32),
        "rear": ((0.0, 0.9, -7.0), (0, .75, 0), 32),
        "eye": (c["eye"], (c["eye"][0], c["eye"][1] - 0.12, c["eye"][2] + 3.0), 72),
    }
    if "--cabin" in ARGS:
        views = {"cabin_r": ((-1.5, 2.2, -2.6), (0, .6, .1), 45), "cabin_f": ((1.6, 2.3, 2.4), (0, .6, -.2), 45), "cabin_s": ((3.2, 2.0, -0.2), (0, .7, -.2), 45), "hdr": ((0.9, 2.6, 2.0), (0, 1.5, .4), 35)}
        for o in bpy.data.objects:
            if o.name in ("glass",):
                o.hide_render = True
    os.makedirs(outdir, exist_ok=True)
    for name, (loc, tgt, fov) in views.items():
        co.location = V(*loc)
        d = V(*tgt) - co.location
        co.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        cam.angle = math.radians(fov)
        cam.clip_start = 0.02
        sc.render.filepath = os.path.join(outdir, f"{cid}-{name}.png")
        bpy.ops.render.render(write_still=True)


# ---------------------------------------------------------------- main
def tri_count(objs):
    n = 0
    for o in objs:
        if o.type == "MESH":
            o.data.calc_loop_triangles()
            n += len(o.data.loop_triangles)
    return n


def export(path):
    for o in bpy.data.objects:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
                              export_apply=True, export_cameras=False, export_lights=False, export_image_format="NONE")


def main():
    os.makedirs(OUT, exist_ok=True)
    for cid, c0 in CARS.items():
        if WANT and cid not in WANT:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make_materials()
        c = dict(c0)
        objs = build_car(cid, c)
        cd = measure(cid, c, objs)
        for lv, tag in ((1, "lod"), (2, "far")):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            make_materials()
            cl = dict(c0)
            cl["_lod"] = lv
            lo = build_car(cid, cl)
            cd[tag] = {"url": f"/models/vehicles/{cid}-{tag}-v2.glb", "triangles": tri_count(lo)}
            export(os.path.join(OUT, f"{cid}-{tag}-raw.glb"))
            print("LOD", cid, tag, cd[tag]["triangles"], [(o.name, tri_count([o])) for o in lo if o.name.startswith("wheel_fl") or o.name in ("body", "glass")])
        bpy.ops.wm.read_factory_settings(use_empty=True)
        make_materials()
        c = dict(c0)
        objs = build_car(cid, c)
        with open(os.path.join(OUT, f"{cid}-v1.json"), "w") as fh:
            json.dump(cd, fh, indent=1)
        export(os.path.join(OUT, f"{cid}-raw.glb"))
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, f"{cid}.blend"))
        print("BUILT", cid, json.dumps({k: cd[k] for k in ("length", "width", "height", "wheelbase", "triangles", "roofDriver", "roofPassenger")}))
        if RENDER:
            render(cid, c, os.path.join(OUT, "previews"))


if __name__ == "__main__":  # street.py borrows the shell and the patches from here
    main()
