"""Prepare the CC0 "Dog Low Poly (Rigged)" by Pomile (opengameart.org) for the island.

    Blender -b --factory-startup --disable-autoexec -P scripts/blender/dog.py -- <dog.blend> <out.glb>

The download is faceted and has no motion. This rounds the body, takes off the cartoon eyebrows, paints a short coat, and keys a
trot and a standing idle on the rig's own foot targets. `Trot` covers STRIDE metres per cycle: play it at speed / (STRIDE / 0.5 s).
"""
import math
import sys

import bpy
from mathutils import Matrix, Vector, noise

args = sys.argv[sys.argv.index("--") + 1:]
src, out = args[0], args[1]
SCALE, STRIDE, CYCLE, FPS = .105, .52, 15, 30

bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)
rig, dog = bpy.data.objects["Dog RIG"], bpy.data.objects["Dog"]
scene = bpy.context.scene
for o in list(bpy.data.objects):
    if o not in (rig, dog):
        bpy.data.objects.remove(o)
for b in rig.pose.bones:
    for c in b.constraints:
        print("CON", b.name, c.type, getattr(c, "subtarget", ""), getattr(c, "chain_count", ""))
print("MATS", [(m.name, [round(v, 2) for v in m.diffuse_color]) for m in dog.data.materials])

# Coat colours per face, read before the mesh changes.
me = dog.data
brows = {g.index for g in dog.vertex_groups if "Eyebrow" in g.name}
gone = [v.index for v in me.vertices if v.groups and max(v.groups, key=lambda g: g.weight).group in brows]
bpy.context.view_layer.objects.active = dog
for o in bpy.context.selected_objects:
    o.select_set(False)
dog.select_set(True)
import bmesh
bm = bmesh.new()
bm.from_mesh(me)
bm.verts.ensure_lookup_table()
# Only loose pieces made entirely of eyebrow vertices go; the head itself stays closed.
seen, dead = set(), []
for v in bm.verts:
    if v.index in seen:
        continue
    stack, island = [v], []
    while stack:
        u = stack.pop()
        if u.index in seen:
            continue
        seen.add(u.index)
        island.append(u)
        stack += [e.other_vert(u) for e in u.link_edges if e.other_vert(u).index not in seen]
    print("ISLAND", len(island), sum(u.index in gone for u in island), [round(c, 2) for c in island[0].co])
    if sum(u.index in gone for u in island) > len(island) * .6:
        dead += island
bmesh.ops.delete(bm, geom=dead, context="VERTS")
bm.to_mesh(me)
bm.free()
sub = dog.modifiers.new("round", "SUBSURF")
sub.levels = sub.render_levels = 1
dog.modifiers.move(len(dog.modifiers) - 1, 0)
bpy.ops.object.modifier_apply(modifier=sub.name)
slim = dog.modifiers.new("slim", "DECIMATE")
slim.ratio = .36
dog.modifiers.move(len(dog.modifiers) - 1, 0)
bpy.ops.object.modifier_apply(modifier=slim.name)
for p in me.polygons:
    p.use_smooth = True

print("POLYS", len(me.polygons), "HEIGHT", rig.dimensions[:], "LOC", rig.location[:], rig.scale[:])


def base(m):
    n = m.node_tree and next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED" or n.type == "BSDF_DIFFUSE"), None)
    c = n.inputs[0].default_value if n else m.diffuse_color
    return Vector(c[:3])


COAT = {"white": Vector((.74, .68, .58)), "brown": Vector((.24, .085, .028)), "black": Vector((.012, .01, .01))}
kinds = []
for m in me.materials:
    c = base(m)
    kinds.append("black" if max(c) < .06 else "brown" if c[0] > c[2] * 1.7 else "white")
print("KINDS", list(zip([m.name for m in me.materials], kinds)))
paint = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
for p in me.polygons:
    kind = kinds[p.material_index]
    for i in p.loop_indices:
        co = me.vertices[me.loops[i].vertex_index].co
        # Fine streaks along the body read as short hair; the belly and the inside of the legs are darker.
        streak = noise.noise(Vector((co.x * 5, co.y * 1.6, co.z * 5))) * .12 + noise.noise(co * 14) * .06
        c = COAT[kind] * (1 + (streak if kind != "black" else 0))
        paint.data[i].color = (*[max(0, v) for v in c], 1)
mat = bpy.data.materials.new("coat")
mat.use_nodes = True
bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Roughness"].default_value = .82
attr = mat.node_tree.nodes.new("ShaderNodeVertexColor")
attr.layer_name = "Color"
mat.node_tree.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
for p in me.polygons:
    p.material_index = 0
me.materials.clear()
me.materials.append(mat)

# Feet follow targets on the ground: diagonal pairs move together, as in a trot.
rig.animation_data_clear()
bones = rig.pose.bones
FEET = {"front Leg IK.L": 0, "back IK.R": .04, "front Leg IK.R": .5, "back IK.L": .54}
reach = STRIDE * .55 / SCALE


def shift(bone, world):
    """Move a pose bone by a vector given in rig space."""
    bones[bone].location = rig.data.bones[bone].matrix_local.to_3x3().inverted() @ Vector(world)


def key(name, frames, pose):
    act = bpy.data.actions.new(name)
    rig.animation_data_create()
    rig.animation_data.action = act
    for f in range(frames + 1):
        for b in bones:
            b.location, b.rotation_quaternion, b.rotation_euler = (0, 0, 0), (1, 0, 0, 0), (0, 0, 0)
        pose(f / frames)
        for b in bones:
            b.keyframe_insert("location", frame=f)
            b.keyframe_insert("rotation_quaternion" if b.rotation_mode == "QUATERNION" else "rotation_euler", frame=f)
    act.use_fake_user = True
    track = rig.animation_data.nla_tracks.new()
    track.name = name
    track.strips.new(name, 0, act)
    track.mute = True
    rig.animation_data.action = None


def turn(bone, axis, angle):
    """Rotate about an axis given in rig space."""
    rest = rig.data.bones[bone].matrix_local.to_3x3()
    q = (rest.inverted() @ Matrix.Rotation(angle, 3, axis) @ rest).to_quaternion()
    b = bones[bone]
    if b.rotation_mode == "QUATERNION":
        b.rotation_quaternion = q
    else:
        b.rotation_euler = q.to_euler(b.rotation_mode)


TAIL = ["sacrum.001", "sacrum.002", "sacrum.003", "sacrum.004"]


def trot(t):
    for foot, phase in FEET.items():
        u = (t + phase) % 1
        if u < .55:
            y, z = -reach / 2 + reach * u / .55, 0
        else:
            k = (u - .55) / .45
            y, z = reach / 2 - reach * (k - math.sin(2 * math.pi * k) / (2 * math.pi)), math.sin(math.pi * k) * .55
        shift(foot, (0, y, z))
    for i, b in enumerate(TAIL):
        turn(b, "Y", math.sin((t * 2 - i * .08) * 2 * math.pi) * .16)
    turn("neck base", "X", math.sin(t * 4 * math.pi) * .035)


def idle(t):
    for i, b in enumerate(TAIL):
        turn(b, "Y", math.sin((t * 6 - i * .07) * 2 * math.pi) * .2)
    turn("neck base", "Z", math.sin(t * 2 * math.pi) * .22)
    turn("Head", "X", math.sin(t * 4 * math.pi) * .05)


key("Trot", CYCLE, trot)
key("Idle", 90, idle)
rig.scale = (SCALE,) * 3
bpy.context.view_layer.update()
floor = min((dog.matrix_world @ v.co).z for v in dog.evaluated_get(bpy.context.evaluated_depsgraph_get()).data.vertices)
rig.location.z -= floor
rig.location.x, rig.location.y = 0, 2 * SCALE  # the middle of the body, not the hips
scene.render.fps = FPS
for o in (rig, dog):
    o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_animation_mode="NLA_TRACKS", export_force_sampling=True,
                          export_yup=True, export_skins=True, export_def_bones=True, export_vertex_color="MATERIAL")
print("DONE", out)
