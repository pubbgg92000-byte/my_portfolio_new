"""Turn a Microsoft Rocketbox (MIT) avatar into the one-mesh, one-material character the island uses.

    Blender -b --factory-startup --disable-autoexec -P scripts/blender/people-body.py -- <folder> <name> <out folder>

<folder> holds <avatar>.fbx and its *_color / *_normal textures as PNG. Writes <name>.glb and <name>-lod.glb. The body, head and
hair maps become one atlas: body top left, head top right, hair with its alpha bottom left. The skeleton keeps the names and rest
pose that the shared clips in anim-*.glb expect. Then run scripts/pack-person.mjs, which compresses the textures.
"""
import glob
import os
import sys

import bpy
import numpy as np

folder, name, out = sys.argv[sys.argv.index("--") + 1:]
SIZE, LOD = 2048, .36
TILE = {"body": (0, 1), "head": (1, 1), "opacity": (0, 0)}  # column and row; Blender counts rows from the bottom

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=glob.glob(os.path.join(folder, "*.fbx"))[0], use_anim=False)
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
meshes = [o for o in bpy.data.objects if o.type == "MESH"]


def texture(part, kind):
    found = glob.glob(os.path.join(folder, f"*_{part}_{kind}.png"))
    return found[0] if found else None


def atlas(kind, fill):
    half = SIZE // 2
    sheet = np.empty((SIZE, SIZE, 4), np.float32)
    sheet[:] = fill
    for part, (col, row) in TILE.items():
        path = texture(part, kind)
        if not path:
            continue
        img = bpy.data.images.load(path)
        img.colorspace_settings.name = "Non-Color"  # copy the stored values untouched
        img.scale(half, half)
        px = np.empty(half * half * 4, np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(half, half, 4)
        if part != "opacity":
            px[..., 3] = 1
        sheet[row * half:(row + 1) * half, col * half:(col + 1) * half] = px
    img = bpy.data.images.new(f"{name}_{kind}", SIZE, SIZE, alpha=True)
    img.colorspace_settings.name = "sRGB" if kind == "color" else "Non-Color"
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = os.path.join(out, f"{name}_{kind}.png")
    img.file_format = "PNG"
    img.save()
    return img


def part_of(material):
    low = material.name.lower()
    return "opacity" if "opacity" in low or "hair" in low else "head" if "head" in low else "body"


for o in meshes:
    uv = o.data.uv_layers.active.data
    parts = [part_of(m) for m in o.data.materials]
    print("mesh", o.name, len(o.data.polygons), [m.name for m in o.data.materials], parts)
    for poly in o.data.polygons:
        col, row = TILE[parts[poly.material_index]]
        for i in poly.loop_indices:
            u, v = uv[i].uv
            uv[i].uv = ((u % 1 if not 0 <= u <= 1 else u) / 2 + col / 2, (v % 1 if not 0 <= v <= 1 else v) / 2 + row / 2)

mat = bpy.data.materials.new(f"{name}_atlas")
mat.use_nodes = True
mat.use_backface_culling = False
nodes, links = mat.node_tree.nodes, mat.node_tree.links
bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Roughness"].default_value = .62
bsdf.inputs["Metallic"].default_value = 0
colour = nodes.new("ShaderNodeTexImage")
colour.image = atlas("color", (0, 0, 0, 0))
links.new(colour.outputs["Color"], bsdf.inputs["Base Color"])
links.new(colour.outputs["Alpha"], bsdf.inputs["Alpha"])
bump = nodes.new("ShaderNodeTexImage")
bump.image = atlas("normal", (.5, .5, 1, 1))
norm = nodes.new("ShaderNodeNormalMap")
links.new(bump.outputs["Color"], norm.inputs["Color"])
links.new(norm.outputs["Normal"], bsdf.inputs["Normal"])

for o in meshes:
    for poly in o.data.polygons:
        poly.material_index = 0
    o.data.materials.clear()
    o.data.materials.append(mat)
bpy.context.view_layer.objects.active = meshes[0]
for o in meshes:
    o.select_set(True)
if len(meshes) > 1:
    bpy.ops.object.join()
body = bpy.context.view_layer.objects.active
body.name = body.data.name = name


def save(path):
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_animations=False, export_skins=True, export_yup=True,
                              export_def_bones=False, export_morph=False, export_image_format="AUTO", use_visible=False)


save(os.path.join(out, f"{name}.glb"))
# The far version keeps the silhouette and drops small folds and finger detail.
slim = body.modifiers.new("slim", "DECIMATE")
slim.ratio = LOD
body.modifiers.move(len(body.modifiers) - 1, 0)
bpy.ops.object.modifier_apply(modifier=slim.name)
print("lod", len(body.data.polygons))
save(os.path.join(out, f"{name}-lod.glb"))
