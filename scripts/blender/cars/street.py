# Builds the ordinary cars of the street (no real make or model): an estate, an off-roader, a pick-up, a people carrier and an older saloon.
#   /opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python scripts/blender/cars/street.py -- <outdir> [ids...] [--render]
# They are only seen from outside, so each has three light files and no full model: <id>-near, -lod and -far (see LEVELS).
# <outdir> receives <id>-<level>-raw.glb; pack each with pack.mjs into public/models/vehicles/<id>-<level>-v1.glb (street.sh does both).
import bpy, bmesh, math, os, sys
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build as B
from build import V, lerp, mono, patch_x, patch_z, add_box, add_bar

# Triangles of body and glass, and which of the small things are drawn.
LEVELS = {"near": dict(shell=0, body=4200, glass=900, wheel=420, fine=3), "lod": dict(shell=1, body=900, glass=230, wheel=None, fine=2), "far": dict(shell=2, body=250, glass=66, wheel=None, fine=1)}


def car(L, W, zfa, zra, r, belt, roof, cab, glass, wind, rear, hood, tail, **more):
    """`belt`: height of the shoulder under the windows; `hood` and `tail`: height of the body at the nose and at the back end."""
    h = L / 2
    base = cab[-2][0]
    c = dict(L=L, W=W, zfa=zfa, zra=zra, track=W - .29, r=r, tw=.225, rimk=.66, spokes=8,
             yb=[(-h, .42), (-h + .12, .34), (-h + .5, .25), (h - .5, .24), (h - .12, .31), (h, .38)],
             ys=[(-h, tail - .05), (-h + .1, tail), (cab[1][0], max(tail, belt)), (0, belt), (base, belt - .01), (base + .25, hood + .05), (h - .35, hood), (h - .08, hood - .07), (h, hood - .16)],
             crown=.035, yrk=[(-h, roof), (h, roof)], tum=.10, gbase=.13, roofedge=.15, nose=(.42, .3),
             cab=[(-h, cab[0][1])] + cab + [(h, 0)], roof=True, open=None, door=(0, 0), door_smax=0, door_glass=(0, 0), side_glass=glass, wind=wind, rear=rear, cab_z=(glass[0][0], cab[-2][0]))
    c.update(more)
    return c


CARS = {
    "estate": car(4.80, 1.80, 1.48, -1.32, .335, .93, 1.47, [(-2.32, 0), (-1.98, 1), (.12, 1), (.95, 0)], [(-1.92, -1.02), (-.94, -.12), (-.04, .62)], (.2, .89), (-2.27, -2.03), .80, .95,
                  rails=(-1.8, .0), doors=(-.98, -.08, .82), lamps="tall", strip=.56),
    "off-roader": car(4.72, 1.88, 1.42, -1.36, .385, 1.08, 1.80, [(-2.30, 0), (-2.16, 1), (.22, 1), (.86, 0)], [(-2.04, -1.12), (-1.03, -.14), (-.05, .60)], (.28, .82), (-2.29, -2.19), 1.0, 1.08,
                      rails=(-1.95, .1), doors=(-1.08, -.09, .80), lamps="tall", strip=.70, tum=.07, roofedge=.12, nose=(.28, .2), cladding=True),
    "pick-up": car(5.35, 1.90, 1.72, -1.62, .39, 1.06, 1.80, [(-.86, 0), (-.74, 1), (.55, 1), (1.18, 0)], [(-.62, .02), (.10, .90)], (.61, 1.13), (-.85, -.76), 1.0, 1.05,
                   doors=(-.72, .06, 1.08), lamps="tall", tum=.08, nose=(.26, .14), cladding=True, bed=(-2.55, -.98)),
    "people-carrier": car(4.85, 1.88, 1.55, -1.40, .34, .98, 1.74, [(-2.36, 0), (-2.12, 1), (.45, 1), (1.62, 0)], [(-2.02, -1.10), (-1.02, .10), (.18, 1.10)], (.56, 1.54), (-2.33, -2.16), .84, 1.0,
                          rails=(-1.9, .3), doors=(-1.06, .14, 1.12), lamps="tall", nose=(.6, .28)),
    "town-saloon": car(4.95, 1.84, 1.52, -1.40, .33, .92, 1.42, [(-1.75, 0), (-1.12, 1), (-.02, 1), (.72, 0)], [(-1.28, -.50), (-.42, .42)], (.06, .66), (-1.68, -1.18), .84, .93,
                       doors=(-1.22, -.46, .60), lamps="wide", strip=.54, tum=.12, nose=(.34, .26)),
    # How the two downloaded cars (downloads.py) look from far away, to their measures.
    "hill-wagon": car(4.16, 1.80, 1.51, -1.03, .362, 1.10, 1.75, [(-1.94, 0), (-1.84, 1), (.38, 1), (.95, 0)], [(-1.72, -1.0), (-.86, -.28), (-.15, .66)], (.45, .9), (-1.93, -1.86), 1.04, 1.08,
                      doors=(-.93, -.21, .74), lamps="tall", tum=.05, roofedge=.12, nose=(.2, .14), cladding=True, levels=("far",)),
    "compact-suv": car(4.37, 1.83, 1.295, -1.357, .333, 1.02, 1.48, [(-2.0, 0), (-1.42, 1), (.04, 1), (.98, 0)], [(-1.56, -1.12), (-1.02, -.28), (-.18, .66)], (.12, .91), (-1.93, -1.5), .95, 1.1,
                       rails=(-1.3, -.1), doors=(-1.07, -.23, .76), lamps="wide", tum=.12, nose=(.52, .3), cladding=True, levels=("far",)),
}

_role = B.role


def role(c, s, side, zm, cm):
    """The posts between the side windows are black, so the glass reads as one band."""
    n = _role(c, s, side, zm, cm)
    if n == "PAINT" and s == 7 and cm > .04 and zm > c["side_glass"][-1][1]:
        return "TRIM"  # the corner in front of the front window
    first, last = c["side_glass"][0][0] - .05, c["side_glass"][-1][1] + .05
    return "TRIM" if n == "PAINT" and s == 7 and cm > .3 and first <= zm <= last else n


B.role = role


def details(c, bvh, body, glass, head, tail, fine):
    h, W = c["L"] / 2, c["W"]
    nose, back = c["_ys"](h - .1), c["_ys"](-h + .1)
    lines = lambda a, b, n: [lerp(a, b, i / n) for i in range(n + 1)]
    n = {3: 8, 2: 3, 1: 1}[fine]
    # The body of the light files is cut down after these are laid on it, so there they stand off a little more.
    lift = {3: .004, 2: .016, 1: .03}[fine]
    front = lambda x0, x1, y0, y1, slot, dst, k=n, off=.008, rows=1: patch_z(bvh, lines(x0, x1, k), lines(y0, y1, rows), True, slot, dst, off=off + lift)
    rear = lambda x0, x1, y0, y1, slot, dst, k=n, off=.008, rows=1: patch_z(bvh, lines(x0, x1, k), lines(y0, y1, rows), False, slot, dst, off=off + lift)
    e = W / 2 - .07
    # Bumpers, wrapped a little round the corners.
    high = .50 if c.get("cladding") else .47
    front(-e, e, .33, high, "TRIM", body, n * 2, .02, fine); rear(-e, e, .36, high + .03, "TRIM", body, n * 2, .02, fine)
    # Grille between the lamps, lamps out to the corners.
    top = nose - .05
    front(-.42, .42, top - .17, top, "TRIM", body)
    for s in (-1, 1):
        a, b = sorted((s * .46, s * e))
        front(a, b, top - .125, top, "LAMP_HEAD", head, n, .010)
        if c["lamps"] == "tall":
            a, b = sorted((s * (e - .17), s * e))
            y0, y1 = back - .42, back - .04
            rear(a, b, lerp(y0, y1, .42), y1, "LAMP_TAIL", tail, n, .012)
            if fine > 1:
                rear(a, b, lerp(y0, y1, .20), lerp(y0, y1, .40), "METAL", body, n, .012); rear(a, b, y0, lerp(y0, y1, .18), "LAMP_TAIL", tail, n, .012)
        else:
            a, b = sorted((s * .30, s * e))
            y0, y1 = back - .24, back - .08
            if fine > 1:
                m = lerp(.30, e, .38); p, q = sorted((s * .30, s * (m - .012))); rear(p, q, y0, y1, "METAL", body, n, .010)
                a, b = sorted((s * m, s * e))
            rear(a, b, y0, y1, "LAMP_TAIL", tail, n, .010)
    if fine > 1:
        for y in (top - .055, top - .115):
            front(-.40, .40, y - .008, y + .008, "METAL", body, n, .016)
        front(-.26, .26, .35, .46, "METAL", body, 1, .034)
        plate = back - .33 if c["lamps"] == "tall" else back - .25
        rear(-.26, .26, plate, plate + .11, "METAL", body, 1, .016)
    else:
        rear(-.26, .26, .60, .72, "METAL", body, 1, .016)
    # Down the sides: the doors' edges, handles, a rubbing strip, dark sills.
    first, last = c["zra"] + c["r"] + .07, c["zfa"] - c["r"] - .07
    for s in (-1, 1):
        if fine > 1:
            for z in c["doors"]:
                y0 = .33 if first < z < last else c["r"] * 2 + .08
                patch_x(bvh, [z - .005, z + .005], lines(y0, c["_ys"](z) + .02, 6 if fine > 2 else 2), s, "TRIM", body, off=.004)
            for z in c["doors"][1:]:
                y = c["_ys"](z) - .10
                patch_x(bvh, [z - .28, z - .10], [y - .013, y + .013], s, "TRIM", body, off=.022)
            if "strip" in c:
                patch_x(bvh, lines(first, last, 4), [c["strip"] - .03, c["strip"] + .03], s, "TRIM", body, off=.012)
        if c.get("cladding") or fine > 1:
            patch_x(bvh, lines(first, last, 3 if fine > 1 else 1), [.30, .40 if not c.get("cladding") else .50], s, "TRIM", body, off=.010)
        # Mirror, on its foot.
        z = c["side_glass"][-1][1] - .02; y = c["_ys"](z) + .11
        add_box(body, (s * (W / 2 + .06), y, z), (.20, .14, .09), bev=.02 if fine > 2 else 0, slot="TRIM")
    if "rails" in c and fine > 1:
        z0, z1 = c["rails"]; y = c["yrk"][0][1] + .035; x = W / 2 - .13 - .10 - .12
        for s in (-1, 1):
            add_bar(body, (s * x, y, z0), (s * x, y, z1), .035, .03, "TRIM")
            for z in (z0 + .05, (z0 + z1) / 2, z1 - .05):
                add_box(body, (s * x, y - .035, z), (.03, .06, .07), slot="TRIM")
    if "bed" in c:
        z0, z1 = c["bed"]; y = (c["_ys"](z0 + .2) + c["_ys"](z1)) / 2 + .045
        add_box(body, (0, y, (z0 + z1) / 2), (W - .30, .05, z1 - z0), slot="TRIM")
    # A dark tub up to the windows, so nobody looks through the car on to the road, and the seats above it.
    z0, z1 = c["cab_z"][0] - .1, c["cab_z"][1] - .12
    add_box(body, (0, c["belt_"] - .22, (z0 + z1) / 2), (W - .30, .30, z1 - z0), slot="TRIM")
    if fine > 1:
        for z in (c["side_glass"][-1][0] - .05, c["side_glass"][0][1] - .55):
            for s in (-1, 1):
                add_box(body, (s * .38, c["belt_"] - .02, z), (.48, .62, .13), rx=-.18, slot="TRIM")
                add_box(body, (s * .38, c["belt_"] + .34, z - .06), (.24, .15, .09), rx=-.18, slot="TRIM")


def build(c0, level):
    lv = LEVELS[level]
    c = dict(c0, _lod=lv["shell"])
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    B.BASE["INTERIOR"] = "TRIM"
    c["_yb"], c["_ys"], c["_yr"] = mono(c["yb"]), mono(c["ys"]), mono(c["yrk"])
    line = mono(c["cab"], linear=True)
    c["_cab"] = lambda z: (lambda t: lerp(t, t * t * (3 - 2 * t), .25))(line(z))
    c["belt_"] = c["_ys"](0)
    bm = B.cut_arches(c, B.build_shell(c))
    bm.normal_update()
    bvh = B.BVHTree.FromBMesh(bm)
    body, glass, head, tail, more = (bmesh.new() for _ in range(5))
    for dst, want in ((glass, True), (body, False)):
        seen = {}
        for f in bm.faces:
            slot = B.SLOTS[f.material_index]
            if (slot == "GLASS") != want:
                continue
            vs = [seen.setdefault(v.index, None) or seen.__setitem__(v.index, dst.verts.new(v.co)) or seen[v.index] for v in f.verts]
            B.new_face(dst, vs, slot)
    details(c, bvh, more, glass, head, tail, lv["fine"])
    objs = []
    for nm, z, s in (("wheel_fl", c["zfa"], 1), ("wheel_fr", c["zfa"], -1), ("wheel_rl", c["zra"], 1), ("wheel_rr", c["zra"], -1)):
        objs.append(B.make_obj(nm, B.make_wheel(c, s, nm), origin=(s * c["track"] / 2, c["r"], z), ang=50, local=True, target=lv["wheel"]))
    objs.append(B.make_obj("body", body, ang=32, target=lv["body"], merge=[more, head, tail]))
    objs.append(B.make_obj("glass", glass, ang=60, target=lv["glass"]))
    return objs


def picture(path, c):
    """A look from the front and from behind on a grey ground."""
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE" if "BLENDER_EEVEE" in [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items] else "BLENDER_EEVEE_NEXT"
    sc.render.resolution_x, sc.render.resolution_y = 760, 420
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .68, .85, 1)
    B.MATS["PAINT"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.05, .09, .14, 1)
    bpy.ops.mesh.primitive_plane_add(size=40)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.rotation_euler = (.8, .2, .6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 42
    for tag, at in (("front", V(4.3, 1.75, 5.2)), ("back", V(4.3, 1.75, -5.2))):
        cam.location = at
        cam.rotation_euler = (V(0, .72, 0) - at).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{path}-{tag}.png"
        bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(B.OUT, exist_ok=True)
    for cid, c in CARS.items():
        if B.WANT and cid not in B.WANT:
            continue
        for level in c.get("levels", LEVELS):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            B.make_materials()
            objs = build(c, level)
            print("STREET", cid, level, B.tri_count(objs), {o.name: B.tri_count([o]) for o in objs if o.name in ("body", "glass", "wheel_fl")}, "size", [round(max((o.matrix_world @ v.co)[i] for o in objs for v in o.data.vertices) - min((o.matrix_world @ v.co)[i] for o in objs for v in o.data.vertices), 3) for i in range(3)])
            B.export(os.path.join(B.OUT, f"{cid}-{level}-raw.glb"))
            if B.RENDER:
                picture(os.path.join(B.OUT, f"{cid}-{level}"), c)


main()
