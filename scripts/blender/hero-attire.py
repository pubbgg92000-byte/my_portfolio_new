"""Put the visitor's own head on another Microsoft Rocketbox (MIT) body, so he can wear clothes of another cut.

    Blender -b --factory-startup --disable-autoexec -P scripts/blender/hero-attire.py -- <head folder> <body folder> <name> <skin bones> <out folder>

Both folders hold <avatar>.fbx and its *_color / *_normal textures (TGA or PNG). Every Rocketbox adult male has the same skeleton in
the same rest pose, so the body needs no refitting. <skin bones> is a comma-separated list of words: only cloth-free parts whose
bones match are toned to the skin of the head's own hands. The neck is lengthened to fill an open collar. Same atlas as
people-body.py: body top left, head top right, hair bottom left. Then run scripts/pack-person.mjs.
"""
import glob
import math
import os
import re
import sys

import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import barycentric_transform
from mathutils.bvhtree import BVHTree

head_dir, body_dir, name, skin_words, out = sys.argv[sys.argv.index("--") + 1:]
SIZE, HALF = 2048, 1024
TILE = {"body": (0, 1), "head": (1, 1), "opacity": (0, 0)}
HAND = re.compile(r"Hand|Finger")
SKIN = re.compile("|".join(skin_words.split(",")))


def part_of(material):
    low = material.name.lower()
    return "opacity" if "opacity" in low or "hair" in low else "head" if "head" in low else "body"


def load(folder):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=glob.glob(os.path.join(folder, "*.fbx"))[0], use_anim=False)
    new = [o for o in bpy.data.objects if o not in before]
    return next(o for o in new if o.type == "ARMATURE"), next(o for o in new if o.type == "MESH")


def pixels(folder, part, kind):
    found = [p for e in ("png", "tga") for p in glob.glob(os.path.join(folder, f"*_{part}_{kind}.{e}"))]
    if not found:
        return None
    img = bpy.data.images.load(found[0])
    img.colorspace_settings.name = "Non-Color"
    img.scale(HALF, HALF)
    px = np.empty(HALF * HALF * 4, np.float32)
    img.pixels.foreach_get(px)
    return px.reshape(HALF, HALF, 4)


def faces_of(mesh, part):
    parts = [part_of(m) for m in mesh.data.materials]
    return [p for p in mesh.data.polygons if parts[p.material_index] == part]


def main_bone(mesh, polygon):
    groups = {}
    for v in polygon.vertices:
        for g in mesh.data.vertices[v].groups:
            n = mesh.vertex_groups[g.group].name
            groups[n] = groups.get(n, 0) + g.weight
    return max(groups, key=groups.get) if groups else ""


def mask(mesh, wanted):
    """Texels of the body texture used by faces whose main bone matches."""
    m = np.zeros((HALF, HALF), bool)
    uv = mesh.data.uv_layers.active.data
    for p in faces_of(mesh, "body"):
        if not wanted.search(main_bone(mesh, p)):
            continue
        pts = np.array([uv[i].uv for i in p.loop_indices]) * HALF
        for k in range(1, len(pts) - 1):
            a, b, c = pts[0], pts[k], pts[k + 1]
            lo, hi = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
            lo, hi = np.clip(lo, 0, HALF - 1), np.clip(hi, 0, HALF - 1)
            xs, ys = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
            d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
            if abs(d) < 1e-9:
                continue
            u = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
            v = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
            inside = (u > -.08) & (v > -.08) & (u + v < 1.08)
            m[ys[inside], xs[inside]] = True
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
head_rig, head_mesh = load(head_dir)
body_rig, body_mesh = load(body_dir)

# ---- Skin: the hands and bare limbs take the tone of the head's own hands ----
colour = pixels(body_dir, "body", "color")
own = pixels(head_dir, "body", "color")
rgb = colour[..., :3]
lin = lambda c: np.power(np.clip(c, 0, 1), 2.2)
goal = np.median(lin(own[..., :3][mask(head_mesh, HAND)]), axis=0)
hands = mask(body_mesh, HAND)
have = np.median(lin(rgb[hands]), axis=0)
bare = mask(body_mesh, SKIN) | hands
# How much a texel is skin: its hue is close to that of the hands.
chroma = lambda c: c / (c.sum(-1, keepdims=True) + 1e-4)
far = np.linalg.norm(chroma(lin(rgb)) - chroma(have), axis=-1)
like = np.clip((.16 - far) / .07, 0, 1)
warm = np.clip((rgb[..., 0] - rgb[..., 2] - .035) / .05, 0, 1)
k = (like * warm * bare)[..., None]
k = np.where(hands[..., None], np.maximum(k, np.clip((.3 - far) / .1, 0, 1)[..., None] * warm[..., None]), k)
gain = goal / np.maximum(have, 1e-3)
# Details are kept in proportion, but a dark hand made lighter must not get harsh.
toned = goal * np.clip(np.power(np.maximum(lin(rgb), 1e-4) / np.maximum(have, 1e-3), .45 if gain.max() > 2 else .8 if gain.max() > 1.3 else 1), .3, 1.35)
colour[..., :3] = np.where(k > 0, np.power(np.clip(lin(rgb) * (1 - k) + toned * k, 0, 1), 1 / 2.2), rgb)
print("skin", name, "have", have.round(3), "goal", goal.round(3), "texels", int((k > .5).sum()))

# Printed marks painted over with the cloth beside them: left, top, right, bottom in a 1024 px picture seen from the top.
PLAIN = {"hero-hoodie": (530, 506, 578, 531)}
if name in PLAIN:
    x0, y0, x1, y1 = PLAIN[name]
    patch = colour[HALF - y1:HALF - y0, x0:x1, :3]
    dark = patch.max(-1) < .16
    bright = patch[..., 0] > .125
    patch[bright] = np.median(patch[dark], axis=0)


def atlas(kind, fill):
    sheet = np.empty((SIZE, SIZE, 4), np.float32)
    sheet[:] = fill
    for part, (col, row) in TILE.items():
        px = colour if part == "body" and kind == "color" else pixels(body_dir if part == "body" else head_dir, part, kind)
        if px is None:
            continue
        if part != "opacity":
            px[..., 3] = 1
        sheet[row * HALF:(row + 1) * HALF, col * HALF:(col + 1) * HALF] = px
    img = bpy.data.images.new(f"{name}_{kind}", SIZE, SIZE, alpha=True)
    img.colorspace_settings.name = "sRGB" if kind == "color" else "Non-Color"
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = os.path.join(out, f"{name}_{kind}.png")
    img.file_format = "PNG"
    img.save()
    return img


# ---- The neck: the open rim of the head goes down along the other body's own neck, out of sight below the collar ----
def lengthen_neck():
    import bmesh
    donor = [body_mesh.matrix_world @ v.co for v in body_mesh.data.vertices]
    skin = BVHTree.FromPolygons(donor, [tuple(p.vertices) for p in faces_of(body_mesh, "head")])
    bm = bmesh.new()
    bm.from_mesh(head_mesh.data)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.ensure_lookup_table()
    bm.verts.index_update()
    world, back = head_mesh.matrix_world, head_mesh.matrix_world.inverted()
    head_faces = {i for i, m in enumerate(head_mesh.data.materials) if part_of(m) == "head"}
    # The rim is where the head's own faces end, whatever the body mesh does there.
    rim = [e for e in bm.edges if sum(f.material_index in head_faces for f in e.link_faces) == 1 and all((world @ v.co).z < 1.56 for v in e.verts) and max((world @ v.co).z for v in e.verts) < 1.56]
    print("rim", len(rim), "edges")
    uv, weights = bm.loops.layers.uv.active, bm.verts.layers.deform.active
    rim_uv = {}
    for e in rim:
        f = next(f for f in e.link_faces if f.material_index in head_faces)
        for l in f.loops:
            if l.vert in e.verts:
                rim_uv[(l.vert, e)] = l[uv].uv.copy()
    # The new skin shows the neck above it, mirrored: repeating the rim itself would leave streaks.
    own = [f for f in bm.faces if f.material_index in head_faces]
    tree = BVHTree.FromPolygons([world @ v.co for v in bm.verts], [[v.index for v in f.verts] for f in own])

    def skin_uv(co, d, z, fallback):
        at = Vector((co.x, co.y, z))
        hit = tree.find_nearest(at + d * .005, .05)
        if not hit[0]:
            return fallback
        f = own[hit[2]]
        t = [world @ l.vert.co for l in f.loops][:3]
        a = barycentric_transform(hit[0], *t, *[Vector((*l[uv].uv, 0)) for l in list(f.loops)[:3]])
        return Vector((a.x, a.y))
    centre = sum(((world @ v.co) for e in rim for v in e.verts), Vector()) / max(1, 2 * len(rim))
    rings = {v: [v] for e in rim for v in e.verts}
    for v, ring in rings.items():
        p = world @ v.co
        flat = Vector((p.x - centre.x, p.y - centre.y, 0))
        r, d = flat.length, flat.normalized()
        for step in (1, 2, 3, 4):
            z = p.z - .026 * step
            hit = skin.ray_cast(Vector((centre.x, centre.y, z)), d, .2)
            want = (hit[0] - Vector((centre.x, centre.y, z))).length if hit[0] else r + .004 * step
            r = r + max(-.006, min(.014, want - .0015 - r))
            n = bm.verts.new(back @ Vector((centre.x + d.x * r, centre.y + d.y * r, z)))
            for g, w in v[weights].items():
                n[weights][g] = w
            ring.append(n)
    for e in rim:
        a, b = e.verts
        f0 = next(f for f in e.link_faces if f.material_index in head_faces)
        # Wound the way of the face above it.
        loop = next(l for l in f0.loops if l.edge == e)
        a, b = loop.vert, loop.link_loop_next.vert
        ua, ub = rim_uv[(a, e)], rim_uv[(b, e)]
        up = {}
        for v, first in ((a, ua), (b, ub)):
            p = world @ v.co
            d = Vector((p.x - centre.x, p.y - centre.y, 0)).normalized()
            up[v] = [first] + [skin_uv(p, d, p.z + .011 * n, first) for n in (1, 2, 3, 4)]
        for s in range(4):
            f = bm.faces.new((rings[b][s], rings[a][s], rings[a][s + 1], rings[b][s + 1]))
            f.material_index, f.smooth = f0.material_index, True
            for l, t in zip(f.loops, (up[b][s], up[a][s], up[a][s + 1], up[b][s + 1])):
                l[uv].uv = t
    bm.to_mesh(head_mesh.data)
    bm.free()


# Rim edges are shared with the head's own suit in the source mesh, so the suit goes first.
def drop(mesh, parts):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(mesh.data)
    gone = {i for i, m in enumerate(mesh.data.materials) if part_of(m) in parts}
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in gone], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(mesh.data)
    bm.free()


drop(head_mesh, {"body"})
lengthen_neck()
drop(body_mesh, {"head", "opacity"})

for o in (body_mesh, head_mesh):
    uv = o.data.uv_layers.active.data
    parts = [part_of(m) for m in o.data.materials]
    for poly in o.data.polygons:
        col, row = TILE[parts[poly.material_index]]
        for i in poly.loop_indices:
            u, v = uv[i].uv
            uv[i].uv = ((u % 1 if not 0 <= u <= 1 else u) / 2 + col / 2, (v % 1 if not 0 <= v <= 1 else v) / 2 + row / 2)

mat = bpy.data.materials.new(f"{name}_atlas")
mat.use_nodes = True
nodes, links = mat.node_tree.nodes, mat.node_tree.links
bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
bsdf.inputs["Roughness"].default_value = .62
bsdf.inputs["Metallic"].default_value = 0
tex = nodes.new("ShaderNodeTexImage")
tex.image = atlas("color", (0, 0, 0, 0))
links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
bump = nodes.new("ShaderNodeTexImage")
bump.image = atlas("normal", (.5, .5, 1, 1))
norm = nodes.new("ShaderNodeNormalMap")
links.new(bump.outputs["Color"], norm.inputs["Color"])
links.new(norm.outputs["Normal"], bsdf.inputs["Normal"])

for o in (body_mesh, head_mesh):
    for layer in list(o.data.uv_layers)[1:]:
        o.data.uv_layers.remove(layer)
    o.data.uv_layers.active.name = "UVMap"
    for poly in o.data.polygons:
        poly.material_index = 0
    o.data.materials.clear()
    o.data.materials.append(mat)
# Both on the body's skeleton: the bones are the same, name for name.
for m in head_mesh.modifiers:
    if m.type == "ARMATURE":
        m.object = body_rig
world = head_mesh.matrix_world.copy()
head_mesh.parent = body_rig
head_mesh.matrix_world = world
bpy.data.objects.remove(head_rig)
bpy.ops.object.select_all(action="DESELECT")
body_mesh.select_set(True)
head_mesh.select_set(True)
bpy.context.view_layer.objects.active = body_mesh
bpy.ops.object.join()
body_mesh.name = body_mesh.data.name = name
print("done", name, len(body_mesh.data.polygons), "faces", len(body_rig.data.bones), "bones")
bpy.ops.export_scene.gltf(filepath=os.path.join(out, f"{name}.glb"), export_format="GLB", export_animations=False, export_skins=True, export_yup=True,
                          export_def_bones=False, export_morph=False, export_image_format="AUTO", use_visible=False)
