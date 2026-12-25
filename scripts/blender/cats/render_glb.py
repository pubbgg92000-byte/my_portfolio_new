# Workbench preview of an exported cat: side and three-quarter, at the given animation frames. Args: <glb> <outprefix> <frame>...
import bpy, sys
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]; glb, prefix, frames = a[0], a[1], [int(x) for x in a[2:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
sc = bpy.context.scene
sc.render.engine = "BLENDER_WORKBENCH"; sc.render.resolution_x = 600; sc.render.resolution_y = 450
sc.display.shading.color_type = "VERTEX"; sc.display.shading.light = "STUDIO"
bpy.ops.mesh.primitive_plane_add(size=3); 
cam = bpy.data.objects.new("c", bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = 0.9
# glTF +Z (forward) is Blender -Y; up is +Z. Side: camera on +X; three-quarter: front-right.
for f in frames:
    sc.frame_set(f)
    for label, d in (("side", (1, 0, 0.05)), ("tq", (0.8, -0.8, 0.4)), ("face", (0.1, -1, 0.1))):
        dv = Vector(d).normalized(); ctr = Vector((0, 0, 0.2))
        cam.location = ctr + dv * 5; cam.rotation_euler = (-dv).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{prefix}-{label}-{f}.png"; bpy.ops.render.render(write_still=True)
print("ANIMS", [x.name for x in bpy.data.actions], "FRAMERANGE", [tuple(x.frame_range) for x in bpy.data.actions])
