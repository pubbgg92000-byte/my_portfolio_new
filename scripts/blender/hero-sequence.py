"""Render the home page's hero sequence: a person in a dark studio with orange rim light, as 300 looping frames.

    blender -b --factory-startup --disable-autoexec -P scripts/blender/hero-sequence.py -- <person.glb> <out-dir> [first last step]

`person.glb` comes from scripts/hero-person.mjs: a character from public/models/people with its Idle and Talk clips.
Then run scripts/hero-frames.mjs to make the web files.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Quaternion, Vector

args = sys.argv[sys.argv.index("--") + 1:]
person, out = args[:2]
first, last, step = (int(a) for a in (args[2:5] or (0, 299, 1)))
FRAMES, FPS = 300, 30

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS


bpy.ops.import_scene.gltf(filepath=person)
body = list(bpy.data.objects)
rig = next(o for o in body if o.type == "ARMATURE")
for o in body:
    # The importer adds a display shape for bones.
    if o.type == "MESH" and o.parent is not rig:
        o.hide_render = True
for b in rig.pose.bones:
    b.rotation_mode = "QUATERNION"

actions = {a.name.split("_")[0].split(".")[0]: a for a in bpy.data.actions}
print("CLIPS", {k: tuple(a.frame_range) for k, a in actions.items()})


def sample(name, seconds):
    """Local pose of every bone at a time in a clip."""
    action = actions[name]
    rig.animation_data_create()
    for track in rig.animation_data.nla_tracks:
        track.mute = True
    rig.animation_data.action = action
    if getattr(action, "slots", None):
        rig.animation_data.action_slot = action.slots[0]
    a, b = action.frame_range
    at = a + (seconds * FPS) % max(1, b - a)
    scene.frame_set(int(at), subframe=at % 1)
    return {p.name: (p.location.copy(), p.rotation_quaternion.copy()) for p in rig.pose.bones}


def mix(p, q, k):
    if k <= 0:
        return p
    if k >= 1:
        return q
    return {n: (p[n][0].lerp(q[n][0], k), p[n][1].slerp(q[n][1], k)) for n in p}


def smooth(a, b, v):
    x = min(1, max(0, (v - a) / (b - a)))
    return x * x * (3 - 2 * x)


def pose(f):
    """Stand, explain something with the hands, look at the visitor, and settle back into the first frame."""
    t = f / FPS
    idle = sample("Idle", t + 1)
    p = mix(idle, sample("Talk", max(0, t - 1) + .4), smooth(30, 62, f) * (1 - smooth(178, 215, f)))
    # The last second and a half eases into the pose just before frame 0, so the video loops without a jump.
    return mix(p, sample("Idle", t + 1 - FRAMES / FPS), smooth(250, 299, f)) if f > 250 else p


frames = range(first, last + 1, step)
poses = {f: pose(f) for f in frames}
rig.animation_data_clear()

turn = bpy.data.objects.new("turn", None)
scene.collection.objects.link(turn)
top = rig
while top.parent:
    top = top.parent
top.parent = turn

for o in body:
    if o.type == "MESH":
        for m in o.data.materials:
            shader = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if not shader:
                continue
            # Cloth, skin and hair share one material. A matte finish keeps the suit from looking like leather.
            for socket, value in (("Roughness", .68), ("Specular IOR Level", .32), ("Metallic", 0)):
                for link in list(shader.inputs[socket].links):
                    m.node_tree.links.remove(link)
                shader.inputs[socket].default_value = value
            # The web file cuts hair out with a hard edge. The full transparency gives soft strands, and a gain closes the
            # gaps that would show the scalp.
            tree, picture = m.node_tree, shader.inputs["Base Color"].links[0].from_node
            soft = tree.nodes.new("ShaderNodeMath")
            soft.operation, soft.use_clamp = "MULTIPLY", True
            soft.inputs[1].default_value = 2.6
            tree.links.new(picture.outputs["Alpha"], soft.inputs[0])
            tree.links.new(soft.outputs[0], shader.inputs["Alpha"])
            m.surface_render_method = "DITHERED"
            tint, tone = tree.nodes.new("ShaderNodeVertexColor"), tree.nodes.new("ShaderNodeMix")
            tint.layer_name, tone.data_type, tone.blend_type = "shade", "RGBA", "MULTIPLY"
            tone.inputs["Factor"].default_value = 1
            colour_in = [i for i in tone.inputs if i.type == "RGBA"]
            tree.links.new(picture.outputs["Color"], colour_in[0])
            tree.links.new(tint.outputs["Color"], colour_in[1])
            tree.links.new(next(o for o in tone.outputs if o.type == "RGBA"), shader.inputs["Base Color"])

bpy.context.view_layer.update()
head = (rig.matrix_world @ rig.pose.bones[next(b.name for b in rig.pose.bones if b.name.replace("_", " ") == "Bip01 Head")].head)
print("HEAD", tuple(head))


def groom(mesh_object):
    """Corrections for a close-up. The people atlas has the head top right, eyes at the bottom of that tile, and hair bottom left.

    Every strip of hair is modelled twice, facing out and facing in. The inward copy catches the rim lights and shows
    through as bright patches, so it is removed. The eyes are toned down: without eyelid shadows they look too white.
    """
    mesh = mesh_object.data
    crown = mesh_object.matrix_world.inverted() @ (head + Vector((0, 0, .08)))
    model = bmesh.new()
    model.from_mesh(mesh)
    uv = model.loops.layers.uv.active
    in_hair = lambda face: all(c[uv].uv.x < .5 and c[uv].uv.y < .5 for c in face.loops)
    inward = [f for f in model.faces if in_hair(f) and f.normal.dot(f.calc_center_median() - crown) < 0]
    print("INWARD HAIR", len(inward))
    bmesh.ops.delete(model, geom=inward, context="FACES_ONLY")
    shade = model.loops.layers.float_color.new("shade")
    for face in model.faces:
        for corner in face.loops:
            u, v = corner[uv].uv
            dim = .5 if .59 < u < .68 and .5 < v < .58 else 1
            corner[shade] = (dim, dim, dim, 1)
    model.to_mesh(mesh)
    model.free()


for o in body:
    if o.type == "MESH" and o.parent is rig:
        groom(o)


def area(name, at, look, size, watts, color):
    light = bpy.data.lights.new(name, "AREA")
    light.energy, light.size, light.color = watts, size, color
    o = bpy.data.objects.new(name, light)
    o.location = at
    o.rotation_euler = (Vector(look) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(o)


ORANGE, WHITE = (1, .24, .03), (1, .93, .85)
aim = (0, 0, head.z - .12)
# The camera looks along +Y. Two strong orange lights from behind draw the outline; a soft key shapes the face.
area("rim-left", (-1.45, 2.1, head.z + .55), aim, .5, 760, ORANGE)
area("rim-right", (1.35, 2.1, head.z + .35), aim, .5, 640, ORANGE)
area("key", (-1.5, -1.6, head.z + .55), aim, 1.1, 52, WHITE)
area("fill", (1.9, -1.7, head.z - .1), aim, 1.8, 12, (1, .55, .3))

camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.lens, camera.data.sensor_width = 60, 36
scene.collection.objects.link(camera)
scene.camera = camera

world = bpy.data.worlds.new("black")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
scene.world = world
engines = [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items]
scene.render.engine = next(e for e in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT") if e in engines)
scene.eevee.taa_render_samples = 48
if hasattr(scene.eevee, "use_raytracing"):
    scene.eevee.use_raytracing = True
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
scene.render.image_settings.file_format = "PNG"
scene.view_settings.look = next((l for l in ("AgX - Medium High Contrast", "Medium High Contrast") if l in scene.view_settings.bl_rna.properties["look"].enum_items), "None")

os.makedirs(out, exist_ok=True)
for f in frames:
    for name, (location, rotation) in poses[f].items():
        b = rig.pose.bones.get(name)
        if b:
            b.location, b.rotation_quaternion = location, rotation
    w = 2 * math.pi * f / FRAMES
    # Three-quarter view at both ends, facing the visitor in the middle.
    turn.rotation_euler.z = math.radians(-14 - 20 * math.cos(w))
    distance = 3.0 - .2 * (1 - math.cos(w)) / 2
    camera.location = (.03 * math.sin(w), -distance, head.z - .04)
    camera.rotation_euler = (Vector((0, 0, head.z - .16)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    scene.render.filepath = os.path.join(out, f"frame_{f:06d}.png")
    bpy.ops.render.render(write_still=True)
