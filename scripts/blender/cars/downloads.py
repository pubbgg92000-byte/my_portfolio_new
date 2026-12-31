# Turns two downloaded cars into ordinary cars of the street, in the same form as those of street.py. Cut down
# as far as -far they fall apart, so street.py makes that one to their measures.
#   /opt/homebrew/bin/blender --background --factory-startup --disable-autoexec --python scripts/blender/cars/downloads.py -- <folder with bolero.glb and suv_car.glb> <outdir> [--render]
# downloads.sh runs this and packs the files. Sources and licences: public/models/vehicles/CREDITS.md.
#   hill-wagon   "Bolero" by Waseem Kadri (CC BY 4.0)       compact-suv   "Suv Car" by Futurealiti (CC BY 4.0)
# Changed: badge, number plates, textures and lettering removed, parts nobody sees dropped, fewer triangles, the materials of build.py.
import bpy, math, os, sys
sys.dont_write_bytecode = True
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, RENDER = args[0], args[1], "--render" in args
C = bpy.context

# Same names and values as in build.py: the world puts all cars of one material into one draw call.
LOOK = {"PAINT": ((.82, .82, .84), .32, .35), "GLASS": ((.03, .04, .05), .05, 0), "TRIM": ((.025, .025, .03), .6, 0), "METAL": ((.72, .73, .75), .28, .9),
        "LAMP_HEAD": ((.95, .94, .9), .2, 0), "LAMP_TAIL": ((.45, .03, .025), .3, 0)}
#                 body   glass  wheel
LEVELS = {"near": (8200, 700, 620), "lod": (2100, 200, None)}
CARS = {
    # `inside`: width of the cabin, height of the sills and of the seats; `seats`: how far forward the seat backs stand; `top`: how high they reach
    "hill-wagon": dict(file="bolero.glb", scale=.96, inset=.045, inside=(1.42, 1.08, .78), seats=(-.12, -.98), top=1.42),
    "compact-suv": dict(file="suv_car.glb", scale=1.0, inside=(1.36, .86, .72), seats=(-.22, -1.02), top=1.2, lod=(4200, 260, None)),
}
SUV = {"carpaint": "PAINT", "chrome": "METAL", "chromerough": "METAL", "metal_rough": "METAL", "metal_rough_plus": "METAL", "metal_brush_cirular": "METAL", "metal_rough_dark": "TRIM",
       "glass_clear": "GLASS", "glass_bumpA": "TRIM", "glass_bumpL": "LAMP_HEAD", "glass_bumpG": "LAMP_HEAD", "chromeBumpA": "LAMP_HEAD", "material_22": "LAMP_HEAD", "reflectBumpG": "LAMP_TAIL",
       "glass_red": "LAMP_TAIL", "glass_red_bumpB": "LAMP_TAIL", "red_illum": "LAMP_TAIL", "red_illumB": "LAMP_TAIL"}
INSIDE = ("leather_grey", "seats", "material", "intD", "plate")


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def bounds(l):
    P = np.array([v.co for o in l for v in o.data.vertices])
    return Vector(P.min(0)), Vector(P.max(0))


def select(l):
    bpy.ops.object.select_all(action="DESELECT")
    for o in l:
        o.select_set(True)
    C.view_layer.objects.active = l[0]


def join(l, name):
    select(l)
    if len(l) > 1:
        bpy.ops.object.join()
    o = C.view_layer.objects.active
    o.name = o.data.name = name
    return o


def decimate(o, target, weld=.0006):
    select([o])
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=weld); bpy.ops.object.mode_set(mode="OBJECT")
    if tris(o) > target:
        # Collapsing the edge of an open panel can throw a corner far out: such a corner goes back to the old surface.
        old = BVHTree.FromPolygons([v.co.copy() for v in o.data.vertices], [list(p.vertices) for p in o.data.polygons])
        d = o.modifiers.new("d", "DECIMATE"); d.ratio = target / tris(o); bpy.ops.object.modifier_apply(modifier="d")
        for v in o.data.vertices:
            at, _, _, far = old.find_nearest(v.co)
            if far > .008: v.co = at
        o.data.update()
    return o


def shade(o, angle):
    select([o])
    bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    w = o.modifiers.new("n", "WEIGHTED_NORMAL"); w.keep_sharp = True; w.weight = 80
    bpy.ops.object.modifier_apply(modifier="n")


def load(file):
    bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, file))
    ms = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in ms:
        m = o.matrix_world.copy(); o.data = o.data.copy(); o.parent = None; o.data.transform(m); o.matrix_world = Matrix()
    for o in [o for o in bpy.data.objects if o.type != "MESH"]:
        bpy.data.objects.remove(o)
    return ms


def assign(o, slot_of_face):
    """The six materials in a fixed order; `slot_of_face` names the one of each face."""
    faces = [slot_of_face(p) for p in o.data.polygons]
    o.data.materials.clear()
    for n in LOOK:
        o.data.materials.append(bpy.data.materials[n])
    index = {n: i for i, n in enumerate(LOOK)}
    o.data.polygons.foreach_set("material_index", [index[f] for f in faces])


def bolero(ms):
    """One picture colours the whole car: what a face is follows from the part it belongs to and the colour under it."""
    tex = next(n.image for n in ms[0].data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE" and n.image.colorspace_settings.name == "sRGB")
    w, h = tex.size
    px = np.empty(w * h * 4, dtype=np.float32); tex.pixels.foreach_get(px); px = px.reshape(h, w, 4)
    wheels, body = [], []
    for o in ms:
        n = o.name
        if n.startswith("Logo"):
            continue
        a, b = bounds([o])
        turning = n.startswith(("Rim", "Tyre")) and abs((a.x + b.x) / 2) > .4
        uv = o.data.uv_layers.active.data

        def slot(p, n=n, uv=uv):
            if n.startswith("Rim"): return "METAL"
            if n.startswith("BackLight"): return "LAMP_TAIL"
            if not n.startswith(("CarBody", "Bumpers")): return "TRIM"
            q = [uv[i].uv for i in p.loop_indices]; u = sum(k.x for k in q) / len(q) % 1; v = sum(k.y for k in q) / len(q) % 1
            if .148 < u < .222 and .505 < v < .61 and p.center.y < -1.5: return "LAMP_HEAD"
            r, g, b = px[int(v * (h - 1)), int(u * (w - 1)), :3]
            if max(r, g, b) > .3: return "PAINT"
            # A stripe a few centimetres high, and the door handles on it: too thin to survive the loss of triangles.
            if abs(p.center.x) > .7 and p.center.z < 1.14 and abs(p.normal.x) > .6 and n.startswith("CarBody"): return "PAINT"
            return "GLASS" if n.startswith("CarBody") and p.center.z > .98 and p.area > 1e-5 and abs(p.normal.z) < .8 else "TRIM"
        assign(o, slot)
        (wheels if turning else body).append(o)
    return wheels, body


def suv(ms):
    wheels, body = [], []
    a, b = bounds(ms); low, mid = a.z + .92, (a.y + b.y) / 2
    for o in ms:
        m = o.data.materials[0].name.split(".")[0]
        if m.startswith(INSIDE) and m != "material_22":
            continue
        a, b = bounds([o]); c = (a + b) / 2
        s = "TRIM" if m.startswith("tire") else SUV.get("carpaint" if m.startswith("carpaint") else m, "TRIM")
        turning = (b - a).length < 1.4 and abs(c.x) > .6 and c.z - a.z < .5 and (b - a).z > .005 and "carPaint" in o.name and (b - a).y < .75 or o.name.startswith("wheel.")
        if o.name.startswith("wheelbrake"):
            continue
        # Only the largest pieces are too fine to test for what is hidden.
        decimate(o, max(400, tris(o) // (12 if tris(o) > 20000 else 4)), .0002)
        # The clear covers of the lamps are of the same glass as the windows.
        assign(o, lambda p, s=s: s if s != "GLASS" or p.center.z > low else "LAMP_HEAD" if p.center.y < mid - 1 else "LAMP_TAIL" if p.center.y > mid + 1 else "TRIM")
        (wheels if turning else body).append(o)
    return wheels, body


def outside(o):
    """Drops the faces no visitor can see: every way out from them, sideways or upwards, is blocked by an opaque part."""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); b.faces.ensure_lookup_table()
    glass = list(LOOK).index("GLASS")
    V = [v.co.copy() for v in b.verts]
    tree = BVHTree.FromPolygons(V, [[v.index for v in f.verts] for f in b.faces if f.material_index != glass])
    ways = [Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))) for e in (.02, .35, .8) for a in [i * math.pi / 8 for i in range(16)]] + [Vector((0, 0, 1))]
    gone = []
    for f in b.faces:
        c = f.calc_center_median(); n = f.normal
        # Either side counts: some panels have their normals the wrong way round, and those are turned here.
        seen = [0, 0]
        for d in ways:
            k = d.dot(n)
            if abs(k) < .08: continue
            if tree.ray_cast(c + (n if k > 0 else -n) * .0015 + d * .002, d, 8)[0] is None: seen[k < 0] += 1
        if seen[0] + seen[1] < 2: gone.append(f)
        elif seen[1] > seen[0] * 3 and seen[1] > 6: f.normal_flip()
    bmesh.ops.delete(b, geom=gone, context="FACES")
    b.to_mesh(o.data); b.free()


def drop_small(o, size):
    """Without the pieces shorter than `size` (bolts, slats, clips): from afar they only eat triangles."""
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.remove_doubles(b, verts=b.verts, dist=.003); done, gone = set(), []
    keep = {i for i, n in enumerate(LOOK) if n.startswith(("LAMP", "PAINT"))}
    for f in b.faces:
        if f in done: continue
        piece, stack = [], [f]; done.add(f)
        while stack:
            g = stack.pop(); piece.append(g)
            for e in g.edges:
                for k in e.link_faces:
                    if k not in done: done.add(k); stack.append(k)
        P = [v.co for g in piece for v in g.verts]
        if max(max(p[i] for p in P) - min(p[i] for p in P) for i in range(3)) < size and piece[0].material_index not in keep: gone += piece
    bmesh.ops.delete(b, geom=gone, context="FACES"); b.to_mesh(o.data); b.free()


def box(w, d, h, x, y, z, tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = C.view_layer.objects.active
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(tilt, 4, "X") @ Matrix.Diagonal((w, d, h, 1)))
    assign(o, lambda p: "TRIM")
    return o


def plain_wheel(radius, width, side):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=radius, depth=width, rotation=(0, math.pi / 2, 0)); o = C.view_layer.objects.active
    bpy.ops.object.transform_apply(rotation=True)
    assign(o, lambda p: "METAL" if p.normal.x * side > .9 else "TRIM")
    return o


def picture(path):
    sc = C.scene
    sc.render.engine = "BLENDER_EEVEE"; sc.render.resolution_x, sc.render.resolution_y = 640, 380; sc.view_settings.view_transform = "Standard"
    w = bpy.data.worlds.new("w"); sc.world = w; w.use_nodes = True; w.node_tree.nodes["Background"].inputs[0].default_value = (.55, .68, .85, 1)
    bpy.data.materials["PAINT"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.12, .2, .28, 1)
    bpy.ops.mesh.primitive_plane_add(size=40)
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.rotation_euler = (.8, .2, .6); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 46
    for tag, at in (("front", Vector((4, -5, 1.75))), ("back", Vector((4, 5, 1.75)))):
        cam.location = at; cam.rotation_euler = (Vector((0, 0, .8)) - at).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{path}-{tag}.png"; bpy.ops.render.render(write_still=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    only = [a for a in args[2:] if not a.startswith("--")]
    for cid, car in CARS.items():
        if only and cid not in only:
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        for n, (col, rough, metal) in LOOK.items():
            m = bpy.data.materials.new(n); m.use_nodes = True; m.use_backface_culling = n != "GLASS"
            q = m.node_tree.nodes["Principled BSDF"]
            q.inputs["Base Color"].default_value = (*col, 1); q.inputs["Roughness"].default_value = rough; q.inputs["Metallic"].default_value = metal
        wheels, body = (bolero if cid == "hill-wagon" else suv)(load(car["file"]))
        for o in list(bpy.data.objects):
            if o not in wheels and o not in body: bpy.data.objects.remove(o)
        a, b = bounds(wheels + body)
        to_ground = Matrix.Scale(car["scale"], 4) @ Matrix.Translation(-Vector(((a.x + b.x) / 2, (a.y + b.y) / 2, a.z)))
        for o in wheels + body:
            o.data.transform(to_ground)
            for l in list(o.data.uv_layers): o.data.uv_layers.remove(l)
        # Four wheels, each about its hub. The front of the car is at -Y (+Z in the file), its left side at +X.
        hubs, sets = {}, {}
        for o in wheels:
            a, b = bounds([o]); c = (a + b) / 2
            sets.setdefault("wheel_" + ("f" if c.y < 0 else "r") + ("l" if c.x > 0 else "r"), []).append(o)
        whole = {}
        for name, l in sets.items():
            o = join(l, "whole_" + name); a, b = bounds([o])
            if "inset" in car:
                # Very deep wheels: 22 cm is enough, what lies further in is never seen. And they go a little further into the arch.
                side = 1 if a.x > 0 else -1; face = max(b.x * side, a.x * side)
                for v in o.data.vertices: v.co.x = side * (max(v.co.x * side, face - .22) - car["inset"])
            a, b = bounds([o]); hubs[name] = ((a + b) / 2, (b.z - a.z) / 2, b.x - a.x); whole[name] = o
            hubs[name][0].z = hubs[name][1]
        # The right-hand wheels of the SUV are inside out: both cars get the left-hand ones, mirrored.
        for end in "fr":
            left, name = whole[f"wheel_{end}l"], f"wheel_{end}r"
            whole[name].data = left.data.copy(); whole[name].data.transform(Matrix.Diagonal((-1, 1, 1, 1))); whole[name].data.flip_normals()
            hub, radius, width = hubs[f"wheel_{end}l"]; hubs[name] = (Vector((-hub.x, hub.y, hub.z)), radius, width)
        shell = join(body, "shell"); outside(shell)
        print("SHELL", cid, tris(shell), {k: ([round(x, 3) for x in v[0]], round(v[1], 3), round(v[2], 3)) for k, v in hubs.items()})
        w, shelf, seat = car["inside"]
        for level in LEVELS:
            n_body, n_glass, n_wheel = car.get(level, LEVELS[level])
            made = []
            for name, (hub, radius, width) in hubs.items():
                if n_wheel:
                    o = whole[name].copy(); o.data = whole[name].data.copy(); C.collection.objects.link(o)
                    o.data.transform(Matrix.Translation(-hub)); decimate(o, n_wheel); shade(o, 40)
                else:
                    o = plain_wheel(radius, width, 1 if hub.x > 0 else -1)
                o.name = o.data.name = name + "_" + level; o.location = hub; made.append((o, name))
            o = shell.copy(); o.data = shell.data.copy(); C.collection.objects.link(o)
            select([o]); bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="DESELECT"); bpy.ops.object.mode_set(mode="OBJECT")
            g = list(LOOK).index("GLASS")
            for p in o.data.polygons: p.select = p.material_index == g
            bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.separate(type="SELECTED"); bpy.ops.object.mode_set(mode="OBJECT")
            glass = next(x for x in C.selected_objects if x is not o)
            if level in car: drop_small(o, .3)
            decimate(o, n_body, .0006 if level == "near" else .003); shade(o, 34); decimate(glass, n_glass); shade(glass, 50)
            # Through the windows: a dark floor at the height of the sills, and the backs of the seats.
            inner = [box(w, 2.5, .04, 0, .45, shelf - .12)]
            for y in car["seats"]:
                for x in (-.36, .36): inner.append(box(.46, .12, car["top"] - seat, x, -y, (car["top"] + seat) / 2, -.18))
            o = join([o] + inner, "body_" + level); glass.name = "glass_" + level
            made += [(o, "body"), (glass, "glass")]
            for x in bpy.data.objects: x.hide_render = True
            keep = [x for x, _ in made]
            rest = [x for x in bpy.data.objects if x not in keep]
            for x, name in made: x.name = name; x.hide_render = False
            select(keep)
            a = [x.matrix_world @ v.co for x in keep for v in x.data.vertices]
            print("CAR", cid, level, sum(tris(x) for x in keep), {n: tris(x) for x, n in made}, "size", [round(max(p[i] for p in a) - min(p[i] for p in a), 3) for i in range(3)])
            bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f"{cid}-{level}-raw.glb"), export_format="GLB", use_selection=True, export_yup=True, export_animations=False, export_texcoords=False, export_tangents=False)
            if RENDER:
                before = set(bpy.data.objects); picture(os.path.join(OUT, f"{cid}-{level}"))
                for x in set(bpy.data.objects) - before: bpy.data.objects.remove(x)
                bpy.data.materials["PAINT"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*LOOK["PAINT"][0], 1)
            for x in keep: bpy.data.objects.remove(x)


main()
