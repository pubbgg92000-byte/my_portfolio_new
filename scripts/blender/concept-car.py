# Builds public/models/vehicles/concept-car-v1.glb from the Khronos CarConcept.glb: logos, licence plate and textures removed,
# 213k triangles reduced to 29k, six plain materials, and each wheel a separate node with its origin at the hub.
#   blender --background --factory-startup --python scripts/blender/concept-car.py -- CarConcept.glb car-raw.glb
#   npx gltf-transform optimize car-raw.glb public/models/vehicles/concept-car-v1.glb --compress meshopt --texture-compress webp --simplify false --palette false --instance false --flatten false --join false
import bpy,sys,math,mathutils
src,dst=sys.argv[sys.argv.index("--")+1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene
for o in sc.objects:
    if o.type=="EMPTY" and o.name.startswith("Wheel"): print("ROT",o.name,o.rotation_mode,[round(v,3) for v in o.matrix_world.to_euler()])
for a in "LR":
    f,r=sc.objects["WheelFront"+a],sc.objects["WheelRear"+a]; f.rotation_mode=r.rotation_mode; f.rotation_quaternion=r.rotation_quaternion; f.rotation_euler=r.rotation_euler
bpy.context.view_layer.update()
DROP=("InteriorSteeringEmblem","License Plate","BodyWindshieldWipers","InteriorPedal","BodyHoodInterior","BodyHoodUnder","InteriorRearHatch","Engine","InteriorDoor","InteriorSteeringHandle","WheelFrontLBrakeDisc_","Axles","InteriorFloormats")
def new(name,col,rough,metal,vc=False,**k):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=(*col,1); b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal
    if "coat" in k: b.inputs["Coat Weight"].default_value=k["coat"]; b.inputs["Coat Roughness"].default_value=.04
    if "alpha" in k:
        b.inputs["Alpha"].default_value=k["alpha"]; m.surface_render_method="BLENDED"
    if vc:
        n=m.node_tree.nodes.new("ShaderNodeVertexColor"); n.layer_name="Col"; m.node_tree.links.new(n.outputs[0],b.inputs["Base Color"])
    return m
M={"PAINT":new("PAINT",(.42,.006,.012),.34,.45,coat=1),"TRIM":new("TRIM",(1,1,1),.55,0,True),"METAL":new("METAL",(.55,.56,.58),.28,1),
   "GLASS":new("GLASS",(.012,.016,.02),.05,0,alpha=.62),"HEADLIGHTS":new("HEADLIGHTS",(.92,.94,.96),.15,0),"lamps":new("lamps",(.5,.01,.01),.25,0)}
def pick(n,obj):
    n=n.split(".")[0] if n else ""
    if n.startswith("Paint 1"): return "PAINT",None
    if n.startswith("Paint 2"): return "TRIM",(.012,.013,.015)
    if n=="Glass": return "GLASS",None
    if n in("Rim1","Rim2","Disc","Mirror","Hardware"): return "METAL",None
    if n=="Headlight": return "HEADLIGHTS",None
    if n in("Brakelight","Signallight"): return "lamps",None
    if n.startswith("Interior 3"): return "TRIM",(.16,.012,.01)
    if n=="Brake": return "TRIM",(.45,.01,.01)
    if n.startswith("Tire"): return "TRIM",(.016,.016,.017)
    if n.startswith("Interior") or n.startswith("Panel"): return "TRIM",(.02,.02,.022)
    return "TRIM",(.01,.01,.012)
parts={}
for o in [o for o in sc.objects if o.type=="MESH"]:
    if o.name.startswith(DROP): continue
    w=None;p=o
    while p:
        if p.name.startswith("Wheel") and p.type=="EMPTY": w=p.name[:11] if p.name.startswith("WheelFront") else p.name[:10]
        p=p.parent
    me=o.data.copy(); mw=o.matrix_world.copy(); me.transform(mw)
    if mw.determinant()<0: me.flip_normals()
    slots=[pick(m.name if m else "",o) for m in me.materials] or [("TRIM",(.01,.01,.012))]
    for si,(mat,col) in enumerate(slots):
        q=bpy.data.objects.new(o.name+str(si),me.copy()); sc.collection.objects.link(q)
        import bmesh
        bm=bmesh.new(); bm.from_mesh(q.data)
        bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index!=si],context="FACES")
        bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004)
        for l in list(bm.loops.layers.uv): bm.loops.layers.uv.remove(l)
        bm.to_mesh(q.data); bm.free()
        if not q.data.polygons: bpy.data.objects.remove(q); continue
        for a in list(q.data.color_attributes): q.data.color_attributes.remove(a)
        if q.data.has_custom_normals:
            sc.view_layers[0].objects.active=q; q.select_set(True); bpy.ops.mesh.customdata_custom_splitnormals_clear(); q.select_set(False)
        q.data.materials.clear(); q.data.materials.append(M[mat])
        for f in q.data.polygons: f.material_index=0
        n=len(q.data.polygons); nm=o.name
        # share of triangles kept: silhouettes most, hidden pieces least
        r=.2
        if w: r=.11 if "Rim" in nm else .06 if "Brake" in nm else 1
        elif nm.startswith("Interior"): r=.1
        elif mat=="GLASS": r=.3
        elif mat=="lamps" or mat=="HEADLIGHTS": r=1
        elif nm.startswith(("BodyHood","BodyRearPanelsColor1")): r=.22
        elif "Gasket" in nm or "Base" in nm: r=.4
        if r<1 and n>40:
            d=q.modifiers.new("d","DECIMATE"); d.ratio=r; d.use_collapse_triangulate=True
        dg=bpy.context.evaluated_depsgraph_get(); em=bpy.data.meshes.new_from_object(q.evaluated_get(dg)); q.modifiers.clear(); q.data=em
        if col:
            a=em.color_attributes.new("Col","FLOAT_COLOR","POINT")
            for v in a.data: v.color=(*col,1)
        parts.setdefault((w or "body",mat),[]).append(q)
keep=set(sum(parts.values(),[]))
wheels={o.name[:11] if o.name.startswith("WheelFront") else o.name[:10] for o in sc.objects if o.type=="EMPTY" and o.name.startswith("Wheel")}
for o in list(sc.objects):
    if o not in keep: bpy.data.objects.remove(o,do_unlink=True)
def ext(obs):
    P=[v.co for o in obs for v in o.data.vertices]
    return [min(p[i] for p in P) for i in range(3)],[max(p[i] for p in P) for i in range(3)]
mn,mx=ext(keep); print("RAW",mn,mx,wheels)
fw=[ext(v) for (k,m),v in parts.items() if k.startswith("WheelFront")]
front=sum(a[1]+b[1] for a,b in fw)/2/len(fw); print("FRONT Y",front)
# nose must be Blender -Y, which exports as +Z
rot=mathutils.Matrix.Rotation(math.pi if front>0 else 0,4,"Z"); k=4.4/(mx[1]-mn[1])
T=mathutils.Matrix.Diagonal((.92,1,1,1))@mathutils.Matrix.Scale(k,4)@rot@mathutils.Matrix.Translation((-(mn[0]+mx[0])/2,-(mn[1]+mx[1])/2,-mn[2]))
total=0
for (g,m),obs in parts.items():
    for o in obs: o.data.transform(T)
for g in {k[0] for k in parts}:
    objs=[]
    for (gg,m),obs in parts.items():
        if gg!=g: continue
        bpy.ops.object.select_all(action="DESELECT")
        for o in obs: o.select_set(True)
        sc.view_layers[0].objects.active=obs[0]
        if len(obs)>1: bpy.ops.object.join()
        o=sc.view_layers[0].objects.active; bpy.ops.object.shade_smooth_by_angle(angle=math.radians(38 if g=="body" else 32)); objs.append(o)
        o.name=f"{g}_{m}"; total+=len(o.data.polygons); print("PART",o.name,len(o.data.polygons))
    if g!="body":
        a,b=ext(objs); c=mathutils.Vector([(a[i]+b[i])/2 for i in range(3)])
        e=bpy.data.objects.new("wheel_"+("f" if c.y<0 else "r")+("l" if c.x<0 else "r"),None); sc.collection.objects.link(e); e.location=c
        for o in objs: o.data.transform(mathutils.Matrix.Translation(-c)); o.parent=e
        print("WHEEL",e.name,[round(v,3) for v in c],"radius",round((b[2]-a[2])/2,3),round((b[1]-a[1])/2,3))
mn,mx=ext([o for o in sc.objects if o.type=="MESH" and not o.parent]); print("FINAL",[round(v,2) for v in mn],[round(v,2) for v in mx],"tris",total)
bpy.ops.export_scene.gltf(filepath=dst,export_format="GLB",export_yup=True,export_vertex_color="MATERIAL")
