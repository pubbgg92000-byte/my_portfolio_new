# Renders each car's full, -lod and -far models in a row (side and three-quarter) into <out>/previews/.
#   blender --background --factory-startup --python scripts/blender/cars/compare.py -- public/models/vehicles <out>
import bpy, sys, os, math
from mathutils import Vector
D, OUT = sys.argv[sys.argv.index("--") + 1:][:2]
for cid in ["ev-coupe-suv", "grand-tourer", "saloon", "roadster"]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    for k, tag in enumerate(["", "-lod", "-far"]):
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(D, f"{cid}{tag}-v1.glb"))
        for o in set(bpy.data.objects) - before:
            o.location.y += (1 - k) * 5.8   # blender -Y is the car's front: full model at the back, far at the front
    for m in bpy.data.materials:
        if m.name.startswith("PAINT"):
            m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.62, 0.05, 0.07, 1)
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = 1280, 400
    w = bpy.data.worlds.new("w"); w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.8, 0.84, 0.9, 1)
    sc.world = w
    sun = bpy.data.objects.new("s", bpy.data.lights.new("s", "SUN")); sun.data.energy = 3; sun.rotation_euler = (math.radians(50), 0, math.radians(35)); sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
    for name, loc, tgt, lens in (("cmp-side", (24, 0, 1.0), (0, 0, 0.8), 50), ("cmp-34", (14, 8, 5.0), (0, 0, 0.7), 50)):
        cam.location = loc
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        sc.render.filepath = os.path.join(OUT, "previews", f"{cid}-{name}.png")
        bpy.ops.render.render(write_still=True)
