"""
Turn one of the baked SnowDesk "Classic" cats (a copy of Classic.blend, never the original) into a small GLB for the world.

The source has no skeleton: its walk is 96 baked shape keys of one 34,000-triangle mesh with strand fur, and Midnight wears a
Santa hat and scarf from the app's outfit settings. So this script
  1. drops the fur strands (thousands of one-face loose parts) and the hat, scarf and bell,
  2. decimates what is left one colour at a time, so a colour never bleeds into its neighbour,
  3. follows each new vertex to its nearest source vertex to take that vertex's motion,
  4. keeps a standing pose as the base shape and twelve poses of the steadiest walking loop as morph targets,
  5. paints each vertex with its material's colour, so the cat is one mesh with one material (one draw call),
  6. turns it so it faces +Z, stands on the ground at the origin, scales it to a real cat, and adds head and ear nodes for the hat.
Run: blender --background --factory-startup --disable-autoexec Classic.blend --python build_cat.py -- <object> <out.glb> <head-top m> <drop materials, comma>
"""
import bpy, bmesh, sys, math
import numpy as np
from mathutils import Vector, kdtree, Matrix

name, out, head_top, drop = sys.argv[sys.argv.index("--") + 1:][:4]
head_top = float(head_top); drop = {int(x) for x in drop.split(",") if x != ""}
import os
DEBUG = os.environ.get('CAT_DEBUG') == '1'
TRIS = 5200      # target after decimation
KEYS = 12        # poses in the walk loop
FPS = 24
sc = bpy.context.scene
src = bpy.data.objects[name]
for o in bpy.data.objects:
    if o is not src and o.type == "MESH": o.hide_viewport = True

def frame_positions(f):
    sc.frame_set(f)
    e = src.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me = e.to_mesh(); a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", a)
    e.to_mesh_clear()
    a = a.reshape(-1, 3); m = np.array(src.matrix_world)
    return a @ m[:3, :3].T + m[:3, 3]

P = {f: frame_positions(f) for f in range(1, 31)}
sc.frame_set(1)
me0 = src.data
nverts = len(me0.vertices)
# Loose parts at frame 1: strands are tiny parts.
parent = list(range(nverts))
def find(i):
    while parent[i] != i: parent[i] = parent[parent[i]]; i = parent[i]
    return i
for p in me0.polygons:
    vs = list(p.vertices)
    for v in vs[1:]: parent[find(v)] = find(vs[0])
size = {}
for p in me0.polygons: size[find(p.vertices[0])] = size.get(find(p.vertices[0]), 0) + 1
keep = [p.index for p in me0.polygons if size[find(p.vertices[0])] >= 30 and p.material_index not in drop]
mats = sorted({me0.polygons[i].material_index for i in keep})
total = sum(len(me0.polygons[i].vertices) - 2 for i in keep)
ratio = min(1.0, TRIS / total)
print("KEEP faces", len(keep), "tris", total, "ratio", round(ratio, 3), "materials", mats)

# Choose the standing pose and the loop from the kept vertices.
kv = sorted({v for i in keep for v in me0.polygons[i].vertices})
kva = np.array(kv)
K0 = P[1][kva]
zmin = K0[:, 2].min()
def spread(f):
    q = P[f][kva]; low = q[q[:, 2] < zmin + 0.25]
    return low[:, 0].std() if len(low) > 4 else 9
stand = min(range(1, 31), key=spread)
sub = kva[::9]
best = None
for a in range(1, 12):
    for b in range(a + 14, 31):
        d = np.abs(P[a][sub] - P[b][sub]).mean()
        if best is None or d < best[0]: best = (d, a, b)
_, la, lb = best
frames = sorted({round(la + (lb - la) * i / KEYS) for i in range(KEYS)})
print("STAND", stand, "LOOP", la, lb, "KEYS", frames)

# Per material: decimate, then follow the nearest source vertex.
final_v, final_f, final_c, final_src = [], [], [], []
head_parts = None
for m in mats:
    faces = [me0.polygons[i] for i in keep if me0.polygons[i].material_index == m]
    used = sorted({v for p in faces for v in p.vertices}); idx = {v: i for i, v in enumerate(used)}
    tmp = bpy.data.meshes.new("t"); tmp.from_pydata([tuple(P[stand][v]) for v in used], [], [[idx[v] for v in p.vertices] for p in faces])
    ob = bpy.data.objects.new("t", tmp); sc.collection.objects.link(ob)
    if ratio < 1:
        md = ob.modifiers.new("d", "DECIMATE"); md.ratio = ratio
    e = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); dm = bpy.data.meshes.new_from_object(e)
    tree = kdtree.KDTree(len(used))
    for i, v in enumerate(used): tree.insert(Vector(P[stand][v]), i)
    tree.balance()
    base = len(final_v)
    for v in dm.vertices:
        _, i, _ = tree.find(v.co); final_v.append(tuple(v.co)); final_src.append(used[i])
    for p in dm.polygons: final_f.append([base + v for v in p.vertices])
    col = list(src.data.materials[m].diffuse_color)
    if DEBUG: col = [(1,0,0,1),(0,0,0,1),(0,1,0,1),(0,0,1,1),(1,1,0,1),(1,0,1,1),(0,1,1,1),(1,1,1,1),(.5,.5,.5,1),(1,.5,0,1),(.5,0,1,1)][m]
    print('MAT', m, len(faces), '->', len(dm.polygons))
    final_c += [col] * len(dm.vertices)
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(tmp); bpy.data.meshes.remove(dm)

final_src = np.array(final_src); V = np.array(final_v)
tri = 0
for f in final_f: tri += len(f) - 2
print("DECIMATED verts", len(V), "tris", tri)

# Orient: source forward is +X, up +Z. glTF +Z is Blender -Y, so turn -90 degrees about Z.
R = np.array(Matrix.Rotation(math.radians(-90), 3, "Z"))
# Head top: the highest point of the head, which is the biggest part with the most forward centroid, approximated by the vertices
# in front of the body's middle.
front = V[:, 0] > np.median(V[:, 0]) + 0.1 * (V[:, 0].max() - V[:, 0].min())
htop = V[front][:, 2].max() - V[:, 2].min()
scale = head_top / htop
feet = V[V[:, 2] < V[:, 2].min() + 0.12]
# Forward position from the feet, sideways from the whole body, so that the cat turns about its own middle.
origin = np.array([feet[:, 0].mean(), np.median(V[:, 1]), V[:, 2].min()])
def xf(a, delta=False):
    return ((a - (0 if delta else origin)) @ R.T) * scale
Vb = xf(V)
print("SCALE", round(scale, 4), "HEIGHT", round(Vb[:, 2].max(), 3), "LENGTH", round(Vb[:, 1].max() - Vb[:, 1].min(), 3))

me = bpy.data.meshes.new(name.capitalize()); me.from_pydata([tuple(v) for v in Vb], [], final_f); me.update()
ob = bpy.data.objects.new(name.capitalize().replace("-pip", ""), me); sc.collection.objects.link(ob)
for p in me.polygons: p.use_smooth = True
ca = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
for i, c in enumerate(final_c): ca.data[i].color = c
mat = bpy.data.materials.new("coat"); mat.use_nodes = True
nodes = mat.node_tree.nodes; cn = nodes.new("ShaderNodeVertexColor"); cn.layer_name = "Color"
bs = nodes["Principled BSDF"]; mat.node_tree.links.new(cn.outputs["Color"], bs.inputs["Base Color"]); bs.inputs["Roughness"].default_value = .9
me.materials.append(mat)
# Morph targets, relative to the standing pose.
ob.shape_key_add(name="Stand", from_mix=False)
for f in frames:
    k = ob.shape_key_add(name=f"W{f}", from_mix=False)
    pos = Vb + xf(P[f][final_src] - P[stand][final_src], delta=True)
    k.data.foreach_set("co", pos.reshape(-1))
# A Walk action: each key is full on at its own time, linear between, the first again at the end so that it loops.
keys = me.shape_keys; keys.animation_data_create()
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
n = len(frames); dur = 0.75
for j in range(n + 1):
    for i, f in enumerate(frames):
        kb = keys.key_blocks[f"W{f}"]; kb.value = 1.0 if j % n == i else 0.0
        kb.keyframe_insert("value", frame=1 + j * (dur * FPS) / n)
keys.animation_data.action.name = "Walk"
sc.render.fps = FPS; sc.frame_start = 1; sc.frame_end = int(1 + dur * FPS)
# Head and ears for the hat: the head is the front, ears the highest points at either side of it.
hv = Vb[(Vb[:, 1] < np.percentile(Vb[:, 1], 25)) & (Vb[:, 2] > head_top * .6) & (Vb[:, 2] < head_top * 1.4)]
ctr = hv.mean(axis=0)
# Ears: the highest point of the head, and the highest point at least 4 cm to the side of it.
order = hv[hv[:, 2].argsort()[::-1]]
e1 = order[0]; e2 = next(v for v in order if abs(v[0] - e1[0]) > 0.04)
ear = lambda a, b=None: a
left, right = (e1, e2) if e1[0] > e2[0] else (e2, e1)
def empty(n, loc):
    e = bpy.data.objects.new(n, None); e.location = loc; sc.collection.objects.link(e); return e
empty("head", (ctr[0], ctr[1], ctr[2] * .85)); empty("ear1", tuple(left)); empty("ear-1", tuple(right))
print("EARS", tuple(left), tuple(right), "HEAD", tuple(ctr))
for o in list(bpy.data.objects):
    if o.type in ("CAMERA",) or (o.type == "MESH" and o is not ob): bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_yup=True, export_animations=True, export_animation_mode="ACTIONS",
    export_morph=True, export_morph_normal=False, export_vertex_color="ACTIVE", export_apply=False, export_cameras=False, export_lights=False,
    export_normals=True, export_image_format="NONE", export_force_sampling=True, export_optimize_animation_size=False)
print("EXPORTED", out)
