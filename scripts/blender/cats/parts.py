# Summarise loose parts of each source cat at frame 1 (material, faces, bounds) to decide what is hat, scarf, fur.
import bpy, bmesh
for name in ("midnight", "kitten-pip"):
    o = bpy.data.objects[name]
    bpy.context.scene.frame_set(1)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get())
    bm = bmesh.new(); bm.from_mesh(e.to_mesh())
    seen = set(); parts = []
    for f in bm.faces:
        if f.index in seen: continue
        stack = [f]; seen.add(f.index); fs = []
        while stack:
            c = stack.pop(); fs.append(c)
            for ed in c.edges:
                for n in ed.link_faces:
                    if n.index not in seen: seen.add(n.index); stack.append(n)
        vs = {v for c in fs for v in c.verts}
        mn = [min(v.co[i] for v in vs) for i in range(3)]; mx = [max(v.co[i] for v in vs) for i in range(3)]
        parts.append((len(fs), fs[0].material_index, [round(x - o.location.x, 2) for x in mn], [round(x - o.location.x, 2) for x in mx]))
    print("PARTS", name, len(parts))
    parts.sort(key=lambda p: -p[0])
    for p in parts[:45]: print("P", name, p)
    from collections import Counter
    print("SMALL", Counter((p[1]) for p in parts if p[0] < 30))
