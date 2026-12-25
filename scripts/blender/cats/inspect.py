# List what is inside a copied .blend: objects, shape keys, actions, frame range, triangle counts.
import bpy
sc = bpy.context.scene
print("FRAMES", sc.frame_start, sc.frame_end, sc.render.fps)
for o in bpy.data.objects:
    n = 0
    if o.type == "MESH":
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    sk = o.data.shape_keys if o.type == "MESH" else None
    print("OBJ", o.name, o.type, "parent=", o.parent.name if o.parent else None, "tris=", n, "keys=", len(sk.key_blocks) if sk else 0,
          "loc=", tuple(round(v, 2) for v in o.location), "dim=", tuple(round(v, 2) for v in o.dimensions), "hide=", o.hide_viewport, o.hide_render)
print("ACTIONS", [(a.name, tuple(a.frame_range)) for a in bpy.data.actions])
print("ARMATURES", [a.name for a in bpy.data.armatures])
print("MATERIALS", len(bpy.data.materials), "IMAGES", [i.name for i in bpy.data.images])
