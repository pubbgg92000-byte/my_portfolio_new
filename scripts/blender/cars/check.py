# Re-imports the packed car GLBs and fails unless every rule of the brief holds.
#   /opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python scripts/blender/cars/check.py -- public/models/vehicles
import bpy, sys, os, json, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

DIR = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "public/models/vehicles"
IDS = ["ev-coupe-suv", "grand-tourer", "saloon", "roadster"]
NODES = {"body", "glass", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr", "door_fl", "door_fr", "steering", "seat_driver", "seat_passenger", "eye_driver", "lamp_head", "lamp_tail"}
MATS = {"PAINT", "TRIM", "METAL", "GLASS", "INTERIOR", "LAMP_HEAD", "LAMP_TAIL"}
FAIL = []


def W(p):
    return (p.x, p.z, -p.y)


def ok(cond, msg):
    if not cond:
        FAIL.append(msg)
        print("  FAIL", msg)


def tri_bvh(objs):
    verts, polys = [], []
    for o in objs:
        me = o.data
        me.calc_loop_triangles()
        for t in me.loop_triangles:
            b = len(verts)
            verts += [o.matrix_world @ me.vertices[i].co for i in t.vertices]
            polys.append((b, b + 1, b + 2))
    return BVHTree.FromPolygons(verts, polys)


def check(cid):
    print("CHECK", cid)
    path = os.path.join(DIR, f"{cid}-v1.glb")
    meta = json.load(open(os.path.join(DIR, f"{cid}-v1.json")))
    size = os.path.getsize(path)
    ok(size <= 450 * 1024, f"{cid}: {size} bytes > 450 kB")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = {o.name: o for o in bpy.data.objects}
    ok(set(objs) == NODES, f"{cid}: nodes {sorted(set(objs) ^ NODES)} differ")
    mats = {m.name for m in bpy.data.materials if m.users}
    ok(mats == MATS, f"{cid}: materials differ {sorted(mats ^ MATS)}")
    for n in ("seat_driver", "seat_passenger", "eye_driver"):
        ok(objs[n].type == "EMPTY", f"{cid}: {n} is not an empty")
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    tris = 0
    mn, mx = [1e9] * 3, [-1e9] * 3
    for o in meshes:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
        for v in o.data.vertices:
            p = W(o.matrix_world @ v.co)
            for i in range(3):
                mn[i], mx[i] = min(mn[i], p[i]), max(mx[i], p[i])
    ok(tris <= 28000, f"{cid}: {tris} triangles")
    ok(tris == meta["triangles"], f"{cid}: json triangles {meta['triangles']} != {tris}")
    L = mx[2] - mn[2]
    ok(4.3 <= meta["length"] <= 5.2 and abs(L - meta["length"]) < 0.01, f"{cid}: length {L:.3f} / {meta['length']}")
    ok(abs(mn[1]) < 0.012, f"{cid}: lowest point {mn[1]:.3f} not on the ground")
    ok(abs((mn[2] + mx[2]) / 2) < 0.12 and abs(mn[0] + mx[0]) < 0.12, f"{cid}: origin not under the middle")
    # wheels
    for n in ("wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"):
        o = objs[n]
        ys = [(W(o.matrix_world @ v.co))[1] for v in o.data.vertices]
        zs = [(W(o.matrix_world @ v.co))[2] for v in o.data.vertices]
        r = (max(ys) - min(ys)) / 2
        ok(0.33 <= r <= 0.38, f"{cid}: {n} radius {r:.3f}")
        ok(abs(min(ys)) < 0.01, f"{cid}: {n} not on the ground ({min(ys):.3f})")
        ox, oy, oz = W(o.matrix_world.translation)
        ok(abs(oy - r) < 0.01, f"{cid}: {n} origin not at the hub")
        ok((ox > 0) == n.endswith("l"), f"{cid}: {n} on the wrong side")
    for n, side in (("door_fl", 1), ("door_fr", -1)):
        ox = W(objs[n].matrix_world.translation)[0]
        ok(ox * side > 0.5, f"{cid}: {n} hinge on the wrong side")
        ok(all(abs(v - 1) < 1e-6 for v in objs[n].scale), f"{cid}: {n} has a scale")
    for n in ("body", "glass", "wheel_fl", "steering", "lamp_head"):
        ok(all(abs(v - 1) < 1e-6 for v in objs[n].scale), f"{cid}: {n} has a scale")
    ok(W(objs["seat_driver"].matrix_world.translation)[0] < 0 < W(objs["seat_passenger"].matrix_world.translation)[0], f"{cid}: driver is not at -X")
    # json agrees with the file
    for key, n in (("seatDriver", "seat_driver"), ("seatPassenger", "seat_passenger"), ("eyeDriver", "eye_driver")):
        p = W(objs[n].matrix_world.translation)
        ok(all(abs(a - b) < 0.002 for a, b in zip(p, meta[key])), f"{cid}: {key} json {meta[key]} != {p}")
    for key, n in (("doorFl", "door_fl"), ("doorFr", "door_fr")):
        p = W(objs[n].matrix_world.translation)
        ok(all(abs(a - b) < 0.002 for a, b in zip(p, meta[key]["hinge"])), f"{cid}: {key} hinge json mismatch")
    p = W(objs["steering"].matrix_world.translation)
    ok(all(abs(a - b) < 0.002 for a, b in zip(p, meta["steering"]["at"])), f"{cid}: steering json mismatch")
    # steering local Z points up the column towards the driver
    zaxis = objs["steering"].matrix_world.to_3x3() @ Vector((0, 0, 1))
    zg = W(zaxis)
    ok(zg[2] < -0.5 and zg[1] > 0.2, f"{cid}: steering axis {zg}")
    # cabin
    hip = Vector((meta["seatDriver"][0], -meta["seatDriver"][2], meta["seatDriver"][1]))
    eye = Vector((meta["eyeDriver"][0], -meta["eyeDriver"][2], meta["eyeDriver"][1]))
    body_set = [objs[n] for n in ("body", "door_fl", "door_fr", "glass")]
    cabin = tri_bvh(body_set)
    everything = tri_bvh([o for o in meshes if o.name not in ("steering",) and not o.name.startswith("wheel")])
    up = everything.ray_cast(hip, Vector((0, 0, 1)))
    roadster = cid == "roadster"
    if not roadster:
        ok(up[0] is not None, f"{cid}: no roof above the hip point")
        if up[0] is not None:
            clear = W(up[0])[1] - meta["seatDriver"][1]
            ok(clear >= 0.95, f"{cid}: hip to roof lining {clear:.3f} < .95")
            ok(abs(W(up[0])[1] - meta["roofDriver"]) < 0.01, f"{cid}: roofDriver json mismatch")
    else:
        ok(meta["roofDriver"] >= meta["eyeDriver"][1], f"{cid}: windscreen frame below the eye")
    fwd = everything.ray_cast(eye, Vector((0, -1, 0)))
    ok(fwd[0] is not None and fwd[3] >= 0.15, f"{cid}: windscreen {fwd[3] if fwd[0] else None} m from the eye")
    fdist = fwd[3] if fwd[0] is not None else float("nan")
    for yaw in (-50, -35, -20, 20, 35, 50):
        d = Vector((math.sin(math.radians(yaw)), -math.cos(math.radians(yaw)), 0))
        h = everything.ray_cast(eye, d)
        ok(h[0] is None or h[3] >= 0.15, f"{cid}: something {h[3] if h[0] else 0:.2f} m from the eye at {yaw} deg")
    # inside the cabin: the body shell (outer walls) encloses the hip and the eye sideways
    for pt, nm in ((hip, "hip"),) if roadster else ((hip, "hip"), (eye, "eye")):
        l = cabin.ray_cast(pt, Vector((1, 0, 0)))
        r = cabin.ray_cast(pt, Vector((-1, 0, 0)))
        ok(l[0] is not None and r[0] is not None, f"{cid}: {nm} point is not inside the cabin")
        if l[0] is not None and r[0] is not None:
            ok(l[3] > 0.25 and r[3] > 0.25, f"{cid}: {nm} point is too close to a wall ({l[3]:.2f}/{r[3]:.2f})")
    # knees and the steering wheel
    knee = hip + Vector((0, -0.43, 0.08))
    nearest = tri_bvh([objs["steering"]]).find_nearest(knee)
    ok(nearest[0] is None or nearest[3] > 0.05, f"{cid}: knee within {nearest[3]:.3f} m of the steering wheel")
    dist_dash = tri_bvh([objs["body"]]).find_nearest(knee)
    ok(dist_dash[3] > 0.04, f"{cid}: knee within {dist_dash[3]:.3f} m of the dashboard")
    print(f"  tris {tris}  kB {size/1024:.0f}  length {L:.2f}  width {meta['width']}  height {mx[1]:.2f}  eye->windscreen {fdist:.2f}")


def check_lod(cid, tag, max_tris, max_wheel):
    path = os.path.join(DIR, f"{cid}-{tag}-v1.glb")
    meta = json.load(open(os.path.join(DIR, f"{cid}-v1.json")))
    full = None
    print("CHECK", cid, tag)
    ok(meta.get(tag, {}).get("url") == f"/models/vehicles/{cid}-{tag}-v1.glb", f"{cid}-{tag}: json url")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(DIR, f"{cid}-v1.glb"))
    fmn, fmx = [1e9] * 3, [-1e9] * 3
    for o in bpy.data.objects:
        if o.type == "MESH":
            for v in o.data.vertices:
                p = W(o.matrix_world @ v.co)
                for i in range(3):
                    fmn[i], fmx[i] = min(fmn[i], p[i]), max(fmx[i], p[i])
    full_hubs = {o.name: W(o.matrix_world.translation) for o in bpy.data.objects if o.name.startswith("wheel_")}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    size = os.path.getsize(path)
    objs = {o.name: o for o in bpy.data.objects}
    ok(set(objs) == {"body", "glass", "wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"}, f"{cid}-{tag}: nodes {sorted(objs)}")
    mats = {m.name for m in bpy.data.materials if m.users}
    ok(mats <= {"PAINT", "TRIM", "METAL", "GLASS", "LAMP_HEAD", "LAMP_TAIL"} and {"PAINT", "TRIM", "GLASS", "LAMP_HEAD", "LAMP_TAIL"} <= mats, f"{cid}-{tag}: materials {sorted(mats)}")
    tris, mn, mx = 0, [1e9] * 3, [-1e9] * 3
    for o in objs.values():
        if o.type != "MESH":
            continue
        o.data.calc_loop_triangles()
        t = len(o.data.loop_triangles)
        tris += t
        if o.name.startswith("wheel"):
            ok(t <= max_wheel, f"{cid}-{tag}: {o.name} {t} triangles")
            ok(all(abs(a - b) < 0.002 for a, b in zip(W(o.matrix_world.translation), full_hubs[o.name])), f"{cid}-{tag}: {o.name} pivot differs from the full model")
        ok(all(abs(v - 1) < 1e-6 for v in o.scale), f"{cid}-{tag}: {o.name} has a scale")
        for v in o.data.vertices:
            p = W(o.matrix_world @ v.co)
            for i in range(3):
                mn[i], mx[i] = min(mn[i], p[i]), max(mx[i], p[i])
    ok(tris <= max_tris, f"{cid}-{tag}: {tris} triangles > {max_tris}")
    ok(abs(tris - meta[tag]["triangles"]) <= 2, f"{cid}-{tag}: json triangles {meta[tag]['triangles']} != {tris}")
    ok(all(abs(mn[i] - fmn[i]) < 0.12 and abs(mx[i] - fmx[i]) < 0.12 for i in range(3)), f"{cid}-{tag}: bounds differ from the full model {mn} {mx} vs {fmn} {fmx}")
    print(f"  tris {tris}  kB {size/1024:.0f}")


for cid in IDS:
    check(cid)
    check_lod(cid, "lod", 2400, 96)
    check_lod(cid, "far", 700, 40)
print("RESULT", "FAIL" if FAIL else "PASS", len(FAIL))
if FAIL:
    sys.exit(1)
