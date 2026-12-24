"""Bake the Microsoft Rocketbox (MIT) motion clips onto one skeleton and export them as a single GLB.

    Blender -b --factory-startup --disable-autoexec -P scripts/blender/people-anim.py -- <avatar.fbx> <out.glb> <Name=clip.fbx[@first-last][~]> ...

Every Rocketbox clip file has its own rest pose, so a clip cannot simply be moved to another armature: the pose has to be read as
parent-relative matrices and re-keyed against the target's rest pose. (Copying the actions made knees bend backwards.)
The capture keeps the hip height, sway and body lean on the armature object; they are folded into the pelvis here and only the
forward travel is removed. A trailing `~` marks a gait cycle, which is rotated to start at the left heel strike so that walk, run
and sprint share one phase. Then run scripts/slim-people-anim.mjs.
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
avatar, out, clips = args[0], args[1], args[2:]
PELVIS, FOOT_L = "Bip01 Pelvis", "Bip01 L Foot"

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def import_fbx(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    return next(o for o in new if o.type == "ARMATURE"), new


main, made = import_fbx(avatar)
for o in made:
    if o is not main:
        bpy.data.objects.remove(o)
main.animation_data_clear()
for a in list(bpy.data.actions):
    bpy.data.actions.remove(a)
main_inv = main.matrix_world.inverted()
names = [b.name for b in main.data.bones]
rest = {}
for b in main.data.bones:
    rest[b.name] = (b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local.copy()
info = {}

for spec in clips:
    name, path = spec.split("=", 1)
    cyclic = path.endswith("~")
    path = path.rstrip("~")
    span = None
    if "@" in path:
        path, span = path.rsplit("@", 1)
    arm, new = import_fbx(path)
    first, last = (int(v) for v in arm.animation_data.action.frame_range)
    if span:
        first, last = (int(v) for v in span.split("-"))
    frames = []
    for f in range(first, last + 1):
        scene.frame_set(f)
        world = arm.matrix_world.copy()
        pose = {b.name: b.matrix.copy() for b in arm.pose.bones}
        frames.append((world, pose))
    head = [w @ p[PELVIS].translation for w, p in frames]
    n = len(frames) - 1
    travel = (head[-1] - head[0]) if cyclic else Vector((0, 0, 0))
    travel.z = 0
    flat = [h - travel * (i / n) for i, h in enumerate(head)]
    centre = sum(flat[:-1], Vector((0, 0, 0))) / n if cyclic else flat[0].copy()
    centre.z = 0
    order = list(range(n + 1))
    if cyclic:
        # Blender's forward is -Y. The heel strike is where the left foot is furthest ahead of the hips.
        ahead = [-((w @ p[FOOT_L].translation) - h).y for (w, p), h in zip(frames, head)]
        k = max(range(n), key=lambda i: ahead[i])
        order = [(k + i) % n for i in range(n)] + [k]
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    main.animation_data_create().action = action
    for t, i in enumerate(order):
        world, pose = frames[i]
        shift = Matrix.Translation(-(travel * (i / n)) - centre)
        for b in names:
            if b not in pose:
                continue
            pb = main.pose.bones[b]
            if pb.parent and pb.parent.name in pose:
                local = pose[pb.parent.name].inverted() @ pose[b]
            else:
                local = main_inv @ shift @ world @ pose[b]
            basis = rest[b].inverted() @ local
            loc, rot, _ = basis.decompose()
            pb.rotation_mode = "QUATERNION"
            if t and pb.rotation_quaternion.dot(rot) < 0:
                rot.negate()
            pb.location, pb.rotation_quaternion, pb.scale = loc, rot, (1, 1, 1)
            pb.keyframe_insert("rotation_quaternion", frame=t)
            pb.keyframe_insert("location", frame=t)
    info[name] = {"duration": round(n / 30, 4), "travel": round(math.hypot(travel.x, travel.y), 4)}
    main.animation_data.action = None
    for o in new:
        bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a.name not in info:
            bpy.data.actions.remove(a)

scene.render.fps = 30
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_animation_mode="ACTIONS", export_animations=True, export_skins=False,
                          export_yup=True, export_force_sampling=True, export_optimize_animation_size=False)
print("INFO", json.dumps(info))
print("DONE", out, os.path.getsize(out))
