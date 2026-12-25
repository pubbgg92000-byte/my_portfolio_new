# Workbench render of the source cats at given frames, side and three-quarter. Args after "--": outdir frame...
import bpy, sys
from mathutils import Vector
out = sys.argv[sys.argv.index("--")+1]; frames = [int(x) for x in sys.argv[sys.argv.index("--")+2:]]
sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"; sc.render.resolution_x = 700; sc.render.resolution_y = 500
sc.display.shading.color_type = "MATERIAL"; sc.display.shading.light = "STUDIO"
cam = bpy.data.objects["Camera"]; cam.data.type = "ORTHO"; sc.camera = cam
for name, cx in (("midnight", -1.6), ("kitten-pip", 2.7)):
    for o in bpy.data.objects:
        if o.type == "MESH": o.hide_render = (o.name != name)
    for f in frames:
        sc.frame_set(f)
        for label, d in (("side", (0, -1, 0.1)), ("tq", (-0.8, -0.8, 0.45))):
            dv = Vector(d).normalized(); ctr = Vector((cx, -0.2, 1.0))
            cam.location = ctr + dv*15
            cam.rotation_euler = (-dv).to_track_quat("-Z", "Y").to_euler()
            cam.data.ortho_scale = 4.5
            sc.render.filepath = f"{out}/src-{name}-{label}-{f}.png"
            bpy.ops.render.render(write_still=True)
