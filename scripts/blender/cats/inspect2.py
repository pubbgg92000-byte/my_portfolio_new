# Per-object material usage, bounds at frames, and whether frame 1 and 30 match (loop).
import bpy
sc = bpy.context.scene
for name in ("midnight", "kitten-pip"):
    o = bpy.data.objects[name]
    print("MATS", name, [(m.name, tuple(round(c,2) for c in m.diffuse_color)) for m in o.data.materials][:30])
    print("FACES per mat", [sum(1 for p in o.data.polygons if p.material_index==i) for i in range(len(o.data.materials))])
    for f in (1, 8, 15, 22, 30, 31, 45, 96):
        sc.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        e = o.evaluated_get(dg)
        vs = [e.matrix_world @ v.co for v in e.data.vertices]
        mn = [min(v[i] for v in vs) for i in range(3)]; mx = [max(v[i] for v in vs) for i in range(3)]
        print("BOUNDS", name, f, [round(x,2) for x in mn], [round(x,2) for x in mx])
    print("ATTR", [a.name for a in o.data.attributes], "rot", tuple(o.rotation_euler), "scale", tuple(o.scale))
