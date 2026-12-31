"""The Interface Assembly: the original object on the home page.

A web interface made as machined parts: chassis, layout plate, content blocks, glass, one key and a bezel.
Everything is drawn here from rounded rectangles; no model, texture or HDRI is imported.

    blender -b -P scripts/blender/assembly/build.py -- OUT_DIR [--px 1600] [--samples 256] [--only poster,closed,stages]

Local axes: x right, y up, z towards the visitor. The camera is orthographic, so moving a part along z is a
straight slide on screen. `components/site/stage/model.ts` draws the same object live, from the same measurements;
`stages` are the still pictures of its steps, for phones, reduced motion and browsers without WebGL.
"""
import math, os, sys
import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT = os.path.abspath(args[0])
opt = lambda name, default: type(default)(args[args.index(name) + 1]) if name in args else default
PX, SAMPLES, ONLY = opt("--px", 1600), opt("--samples", 256), opt("--only", "poster,closed,stages").split(",")
os.makedirs(OUT, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

W, H, R = 3.3, 2.3, .2  # the outline shared by the plates


def lin(hexa):
    c = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c] + [1]


def material(name, color, metallic=0., rough=.4, coat=0., aniso=0., bump=0., brushed=False, transmission=0., alpha=1.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    p = n["Principled BSDF"]
    p.inputs["Base Color"].default_value = lin(color)
    p.inputs["Metallic"].default_value = metallic
    p.inputs["Roughness"].default_value = rough
    p.inputs["Coat Weight"].default_value = coat
    p.inputs["Coat Roughness"].default_value = .12
    p.inputs["Anisotropic"].default_value = aniso
    p.inputs["Transmission Weight"].default_value = transmission
    p.inputs["Alpha"].default_value = alpha
    p.inputs["IOR"].default_value = 1.46
    if bump or brushed:
        co, mp, no = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping"), n.new("ShaderNodeTexNoise")
        mp.inputs["Scale"].default_value = (1.2, 160, 160) if brushed else (90, 90, 90)
        no.inputs["Detail"].default_value = 6
        l.new(co.outputs["Object"], mp.inputs["Vector"])
        l.new(mp.outputs["Vector"], no.inputs["Vector"])
        b = n.new("ShaderNodeBump")
        b.inputs["Strength"].default_value = bump or .06
        b.inputs["Distance"].default_value = .004
        l.new(no.outputs["Fac"], b.inputs["Height"])
        l.new(b.outputs["Normal"], p.inputs["Normal"])
        if brushed:
            r = n.new("ShaderNodeMapRange")
            r.inputs["To Min"].default_value, r.inputs["To Max"].default_value = rough - .09, rough + .13
            l.new(no.outputs["Fac"], r.inputs["Value"])
            l.new(r.outputs["Result"], p.inputs["Roughness"])
    return m


GRAPHITE = material("graphite", "#353733", metallic=.55, rough=.4, bump=.12)
GRAPHITE_DEEP = material("graphite deep", "#262824", metallic=.4, rough=.5, bump=.1)
ALU = material("brushed aluminium", "#d4d3ce", metallic=1, rough=.3, aniso=.6, brushed=True)
STEEL = material("polished edge", "#dcdbd6", metallic=1, rough=.16)
CERAMIC = material("warm white", "#fbf5e9", rough=.36, coat=.25)
OXIDE = material("oxide", "#d9441b", metallic=.12, rough=.33, coat=.5)
ETCH = material("etched line", "#f7f5ef", rough=.7)
GROOVE = material("groove", "#8d8b83", rough=.7)
GLASS = material("glass", "#ffffff", rough=.02, transmission=1)

layers = {name: [] for name in ("chassis", "plate", "blocks", "glass", "key", "bezel")}


def rounded(spline_owner, x, y, w, h, r, hole=False):
    """One closed bezier rounded rectangle, centred on x, y."""
    k = r * .5523
    a, b = w / 2, h / 2
    pts = [((a - r, b), (-k * 0, 0), (k, 0)), ((a, b - r), (0, k), (0, 0)), ((a, -b + r), (0, 0), (0, -k)), ((a - r, -b), (k, 0), (0, 0)),
           ((-a + r, -b), (0, 0), (-k, 0)), ((-a, -b + r), (0, -k), (0, 0)), ((-a, b - r), (0, 0), (0, k)), ((-a + r, b), (-k, 0), (0, 0))]
    if hole:
        pts = [(p, o, i) for p, i, o in reversed(pts)]
    s = spline_owner.splines.new("BEZIER")
    s.bezier_points.add(len(pts) - 1)
    for bp, (p, i, o) in zip(s.bezier_points, pts):
        bp.handle_left_type = bp.handle_right_type = "FREE"
        bp.co = (x + p[0], y + p[1], 0)
        bp.handle_left = (x + p[0] + i[0], y + p[1] + i[1], 0)
        bp.handle_right = (x + p[0] + o[0], y + p[1] + o[1], 0)
    s.use_cyclic_u = True
    s.resolution_u = 14


def part(layer, mat, outline, z=0., depth=.1, holes=(), edge=.014):
    """A plate with rounded corners, holes and a small chamfer. z is its middle."""
    c = bpy.data.curves.new(layer, "CURVE")
    c.dimensions, c.fill_mode = "2D", "BOTH"
    rounded(c, *outline)
    for h in holes:
        rounded(c, *h, hole=True)
    c.offset = -edge
    c.extrude, c.bevel_depth, c.bevel_resolution = depth / 2 - edge, edge, 3
    c.materials.append(mat)
    o = bpy.data.objects.new(layer, c)
    o.location.z = z
    scene.collection.objects.link(o)
    layers[layer].append(o)
    return o


def disc(layer, mat, x, y, r, z, depth, edge=.01):
    return part(layer, mat, (x, y, 2 * r, 2 * r, r * .999), z, depth, edge=edge)


def screw(layer, x, y, z):
    disc(layer, STEEL, x, y, .052, z, .03)
    part(layer, GRAPHITE_DEEP, (x, y, .06, .012, .004), z + .0155, .004, edge=.001)


CORNERS = [(sx * (W / 2 - .15), sy * (H / 2 - .15)) for sx in (-1, 1) for sy in (-1, 1)]

# The layout every part agrees on: a header, a side column, one wide card, two small ones and the key.
HEADER = (0, .83, 2.62, .22)
SIDE = (-1.06, -.2, .5, 1.56)
WIDE = (.33, .2, 1.96, .76)
CARD_A = (-.24, -.7, .82, .56)
KEY = (.8, -.7, 1.02, .56)
gap = lambda b, g, r: (b[0], b[1], b[2] + g, b[3] + g, r)

# 1. Chassis: a deep graphite tray with ribs.
part("chassis", GRAPHITE, (0, 0, W, H, R), -.06, .24, holes=[(-.98, 0, 1.0, 1.86, .1), (.52, .5, 1.78, .86, .1), (.52, -.5, 1.78, .86, .1)], edge=.02)
part("chassis", GRAPHITE_DEEP, (0, 0, W - .06, H - .06, R), -.15, .05)
for i in range(6):
    part("chassis", GRAPHITE, (-.98, -.72 + i * .29, .92, .045, .02), -.08, .14, edge=.008)
for y in (.5, -.5):
    part("chassis", GRAPHITE, (.52, y, 1.7, .05, .02), -.08, .14, edge=.008)
    disc("chassis", ALU, .52, y, .2, -.06, .18)
    disc("chassis", GRAPHITE_DEEP, .52, y, .11, .02, .06)
for x, y in CORNERS:
    disc("chassis", STEEL, x, y, .06, .09, .08)

# 2. Layout plate: brushed aluminium with the page layout milled out of it.
part("plate", ALU, (0, 0, W, H, R), 0, .13, holes=[gap(HEADER, .07, .09), gap(SIDE, .07, .1), gap(WIDE, .07, .1), gap(CARD_A, .07, .1), gap(KEY, .07, .1), *[(x, y, .1, .1, .0499) for x, y in CORNERS]], edge=.012)

# 3. Content blocks: ceramic pieces that sit in the milled pockets.
part("blocks", CERAMIC, (*HEADER, .075), 0, .16, edge=.02)
part("blocks", CERAMIC, (*SIDE, .085), 0, .16, edge=.02)
part("blocks", GRAPHITE, (*WIDE, .085), 0, .2, edge=.02)
part("blocks", CERAMIC, (*CARD_A, .085), 0, .16, edge=.02)
disc("blocks", GRAPHITE, -1.2, .83, .045, .083, .012, .003)
for i, w in enumerate((.2, .2, .2)):
    part("blocks", GROOVE, (.62 + i * .28, .83, w, .022, .01), .081, .004, edge=.001)
for i in range(6):
    part("blocks", GROOVE if i else OXIDE, (-1.06 - (.1 - w / 2 if (w := .3 if i % 2 else .22) else 0) + .03, .4 - i * .2, w, .024, .011), .081, .004, edge=.001)
for i, h in enumerate((.18, .3, .24, .42, .34, .5)):
    part("blocks", ALU, (-.3 + i * .25, -.08 + h / 2, .11, h, .025), .115, .03, edge=.006)
for i, w in enumerate((.5, .56, .34)):
    part("blocks", GROOVE, (-.52 + w / 2, -.58 - i * .12, w, .024, .011), .081, .004, edge=.001)

# 4. Glass: one clear sheet, etched, with an opening for the key.
part("glass", GLASS, (0, 0, W - .04, H - .04, R - .02), 0, .075, holes=[gap(KEY, .1, .12), *[(x, y, .1, .1, .0499) for x, y in CORNERS]], edge=.012)
for box in (HEADER, SIDE, WIDE, CARD_A):
    x, y, w, h = box
    part("glass", ETCH, (x, y, w + .05, h + .05, .1), .039, .003, holes=[(x, y, w + .034, h + .034, .093)], edge=.0008)

# 5. Key: the one coloured part, the action on the page.
part("key", OXIDE, (*KEY, .1), 0, .24, edge=.034)
part("key", ETCH, (KEY[0] - .06, KEY[1], .34, .03, .014), .121, .004, edge=.001)
for a in (-1, 1):
    o = part("key", ETCH, (0, 0, .15, .03, .014), .121, .004, edge=.001)
    o.rotation_euler.z = a * math.radians(45)
    o.location.x, o.location.y = KEY[0] + .068, KEY[1] - a * .044

# 6. Bezel: a thin graphite ring held by four screws.
part("bezel", GRAPHITE, (0, 0, W, H, R), 0, .12, holes=[(0, 0, W - .42, H - .42, .1)], edge=.02)
part("bezel", STEEL, (0, 0, W - .4, H - .4, .1), .046, .03, holes=[(0, 0, W - .43, H - .43, .09)], edge=.003)
for x, y in CORNERS:
    screw("bezel", x, y, .066)

ORDER = list(layers)
OPEN = dict(chassis=-1.62, plate=-.98, blocks=-.4, glass=.24, key=.74, bezel=1.3)
SHUT = dict(chassis=-.2, plate=-.0, blocks=.035, glass=.17, key=.1, bezel=.25)
rest = {o: o.location.z for part_ in layers.values() for o in part_}


def pose(where):
    for name, objects in layers.items():
        for o in objects:
            o.location.z = rest[o] + where[name]


# --- Camera, light, floor
cam = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
cam.data.type = "ORTHO"


def view(az, el, width, centre=(.02, -.1, 0)):
    az, el = math.radians(az), math.radians(el)
    forward = -Vector((math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)))
    right = forward.cross(Vector((0, 1, 0))).normalized()
    cam.data.ortho_scale = width
    cam.matrix_world = Matrix.Translation(Vector(centre) - forward * 14) @ Matrix((right, right.cross(forward), -forward)).transposed().to_4x4()


view(36, 21, 5.35)
scene.collection.objects.link(cam)
scene.camera = cam


def softbox(name, at, size, power, tint="#ffffff", aim=(0, 0, 0)):
    d = bpy.data.lights.new(name, "AREA")
    d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", *size, power, lin(tint)[:3]
    o = bpy.data.objects.new(name, d)
    at = Vector(at)
    z = (at - Vector(aim)).normalized()
    x = Vector((0, 1, 0)).cross(z).normalized()
    o.matrix_world = Matrix.Translation(at) @ Matrix((x, z.cross(x), z)).transposed().to_4x4()
    scene.collection.objects.link(o)


softbox("key", (-4.5, 6.5, 5.5), (5, 5), 620, "#fff6ea")
softbox("side", (7.5, 2.2, 1.5), (1.6, 6), 210, "#f1f5ff")
softbox("back", (1, 4.5, -7), (6, 1.6), 260)
softbox("front", (-3, .5, 9), (6, 3), 170)
world = bpy.data.worlds.new("world")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = lin("#e9e6df")
world.node_tree.nodes["Background"].inputs[1].default_value = .62
scene.world = world

bpy.ops.mesh.primitive_plane_add(size=40, location=(0, -H / 2 - .1, 0), rotation=(math.radians(-90), 0, 0))
floor = bpy.context.object
floor.is_shadow_catcher = True

# --- Render
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
try:
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = True
    scene.cycles.device = "GPU"
except TypeError:
    pass
scene.cycles.samples, scene.cycles.use_denoising = SAMPLES, True
scene.cycles.film_transparent_glass = True
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = PX, round(PX * .9)
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = .5
scene.render.image_settings.file_format, scene.render.image_settings.color_mode = "PNG", "RGBA"


def shoot(name):
    scene.render.filepath = os.path.join(OUT, name + ".png")
    bpy.ops.render.render(write_still=True)


pose(OPEN)
if "poster" in ONLY:
    shoot("poster")
if "closed" in ONLY:
    pose(SHUT)
    shoot("closed")

if "stages" in ONLY:
    # The poses are BUILT and ANGLES in components/site/stage/timeline.ts.
    pose(dict(chassis=-.62, plate=-.12, blocks=-.085, glass=.42, key=.36, bezel=1))
    scene.render.resolution_x, scene.render.resolution_y = 1000, 840
    for i, (az, el) in enumerate([(27, 31), (40, 23), (24, 27), (44, 17), (30, 22)], 1):
        for at, objects in enumerate(layers.values(), 1):
            for o in objects:
                o.hide_render = at > i
        view(az, el, 4.35, (0, -.08, -.25))
        shoot(f"build-{i}")
    for objects in layers.values():
        for o in objects:
            o.hide_render = False
    # Seen from the front. scripts/site-images.py lays a screenshot in the opening.
    pose(SHUT)
    view(0, 0, 3.5, (0, 0, 0))
    shoot("build-6")
