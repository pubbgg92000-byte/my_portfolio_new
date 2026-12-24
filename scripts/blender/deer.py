# Builds public/models/animals/{stag,doe}-v1.glb from the CC0 deer: a four-beat walk made on the rig's IK feet,
# trimmed graze, look and idle clips, one mesh and one texture. Downloads: deer1.blend and doe.blend, see CREDITS.md there.
#   blender --background --factory-startup --disable-autoexec deer1.blend --python scripts/blender/deer.py -- stag stag-raw.glb 1.3
#   blender --background --factory-startup --disable-autoexec doe.blend --python scripts/blender/deer.py -- doe doe-raw.glb 1.12
#   npx gltf-transform optimize stag-raw.glb public/models/animals/stag-v1.glb --compress meshopt --texture-compress webp --simplify false --palette false --instance false
import bpy,sys,math,mathutils
kind,dst,height=sys.argv[sys.argv.index("--")+1:][:3]; height=float(height)
sc=bpy.context.scene
A=[o for o in bpy.data.objects if o.type=="ARMATURE"][0]
for o in list(bpy.data.objects):
    if o is not A and not(o.type=="MESH" and o.parent is A): bpy.data.objects.remove(o,do_unlink=True)
meshes=[o for o in bpy.data.objects if o.type=="MESH"]
sc.view_layers[0].objects.active=A
if A.mode!='OBJECT': bpy.ops.object.mode_set(mode='OBJECT')
W=A.matrix_world.copy(); W3=W.to_3x3().normalized(); print('AW',[[round(v,2) for v in r] for r in W]); A.data.pose_position='POSE'
if A.animation_data:
    for t in list(A.animation_data.nla_tracks): A.animation_data.nla_tracks.remove(t)
P=A.pose.bones
fl="IK-Fronleg_L" if "IK-Fronleg_L" in P else "IK-Frontleg_L"
FEET={"IK-Backleg_L":0.,fl:.25,"IK-Backleg_R":.5,"IK-Frontleg_R":.75}   # lateral-sequence walk
def setact(a):
    A.animation_data_create(); A.animation_data.action=a
    if a and hasattr(a,"slots") and a.slots: A.animation_data.action_slot=a.slots[0]
def clear():
    for b in P: b.matrix_basis=mathutils.Matrix.Identity(4)
setact(None); clear()
STEP=1.75; DUTY=.64; N=32   # rig units per ground contact, share of the cycle on the ground, frames per cycle
wa=bpy.data.actions.new("WalkRig"); setact(wa)
def move(name,vec,f,rot=None):
    b=P[name]; m=(W3@b.bone.matrix_local.to_3x3()).inverted(); b.location=m@mathutils.Vector(vec); b.keyframe_insert("location",frame=f)
    if rot is not None:
        b.rotation_mode="QUATERNION"; q=(m@rot.to_matrix()@m.inverted()).to_quaternion(); b.rotation_quaternion=q; b.keyframe_insert("rotation_quaternion",frame=f)
X=mathutils.Vector((1,0,0)); Y=mathutils.Vector((0,1,0))
for f in range(N+1):
    t=f/N
    for name,ph in FEET.items():
        u=(t+ph)%1
        if u<DUTY: k=u/DUTY; y=-STEP/2+STEP*k; z=0; r=0; r=max(0,(k-.82)/.18)*.55
        else:
            k=(u-DUTY)/(1-DUTY); e=k*k*(3-2*k); y=STEP/2-STEP*e; z=math.sin(math.pi*k)**1.2*(.42 if "Front" in name or "Fron" in name else .34); r=.55*(1-k)**1.5+math.sin(math.pi*k)*.55
        move(name,(0,y,z),f,mathutils.Quaternion(X,r))
    bob=math.cos(4*math.pi*(t+.08)); sway=math.sin(2*math.pi*(t+.1))
    move("IK-Hip",(sway*.05,0,-.07+bob*.035),f,mathutils.Quaternion(Y,sway*.03))
    move("IK-Backbone",(sway*.04,0,-.07-bob*.03),f)
    if "IK-Head" in P: move("IK-Head",(0,-.05+math.cos(4*math.pi*(t+.2))*.07,-.12+math.sin(4*math.pi*(t+.05))*.09),f)
bones=[b.name for b in A.data.bones]
used={g.name for o in meshes for g in o.vertex_groups}
CL={"Walk":(wa,0,N),"Graze":("Eat.001",8,100),"Look":("LookAround.000",28,124),"Idle":("Idle.000",0,160)}
baked={}
sc.render.fps=24
for name,(src,a,b) in CL.items():
    act=src if name=="Walk" else bpy.data.actions[src]
    setact(None); clear(); setact(act)
    frames=[]; step=1 if name=='Walk' else 2
    for f in range(a,b+1,step):
        sc.frame_set(f); bpy.context.view_layer.update(); frames.append((f,{b.name:b.matrix.copy() for b in P}))
    baked[name]=frames
    if name=="Walk":
        # check: planted feet must travel exactly STEP during DUTY
        ys=[(W@m["Frontleg_R.002"]).translation.y for _,m in frames]; zs=[(W@m["Frontleg_R.002"]).translation.z for _,m in frames]; print("FOOT",round(max(ys)-min(ys),3),round(max(zs)-min(zs),3))
setact(None)
for b in P:
    for c in list(b.constraints): b.constraints.remove(c)
    b.rotation_mode="QUATERNION"
order=[b for b in A.data.bones]
bpy.context.preferences.edit.keyframe_new_interpolation_type='LINEAR'
for name,frames in baked.items():
    act=bpy.data.actions.new(name); clear(); setact(act); prevq={}
    for f,ms in frames:
        for b in order:
            pb=P[b.name]; pm=ms[b.name]; rl=b.matrix_local
            basis=(rl.inverted()@pm) if not b.parent else ((b.parent.matrix_local.inverted()@rl).inverted()@(ms[b.parent.name].inverted()@pm))
            pb.matrix_basis=basis
            q=pb.rotation_quaternion.copy()
            if b.name in prevq and prevq[b.name].dot(q)<0: q.negate()
            pb.rotation_quaternion=q; prevq[b.name]=q
            pb.keyframe_insert("rotation_quaternion",frame=f); pb.keyframe_insert("location",frame=f)
    baked[name]=act
for a in list(bpy.data.actions):
    if a not in baked.values(): bpy.data.actions.remove(a)
for n,a in baked.items(): a.name=n
setact(None); clear()
# one atlas and one mesh: body 1024, head and antlers 512 beside it, and a dark strip for the eyes
import numpy as np
IM={i.name:i for i in bpy.data.images}
tex={"stag":{"Body":("body",0,0,1024),"Head":("head",1024,0,512),"Antlers":("deer-antlers.png",1024,512,512)},"doe":{"body":("doe-body",0,0,1024),"head":("doe-head",1024,0,512)}}[kind]
AW,AH=1552,1024; at=np.zeros((AH,AW,4),np.float32); at[...,3]=1; at[:,1536:]=(.03,.022,.018,1)
def px(im):
    a=np.empty(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1],im.size[0],4)
for n,(im,x,y,s) in tex.items():
    a=px(IM[im]); f=a.shape[0]//s; a=a.reshape(s,f,s,f,4).mean((1,3)); at[y:y+s,x:x+s,:3]=a[...,:3]
img=bpy.data.images.new("atlas",AW,AH); img.pixels.foreach_set(at.ravel()); img.pack()
mat=bpy.data.materials.new("Deer"); mat.use_nodes=True; nt=mat.node_tree; b=nt.nodes["Principled BSDF"]; b.inputs["Roughness"].default_value=.86
n=nt.nodes.new("ShaderNodeTexImage"); n.image=img; nt.links.new(n.outputs[0],b.inputs["Base Color"]); mat.use_backface_culling=True
for o in meshes:
    for m in list(o.modifiers):
        if m.type!="ARMATURE": o.modifiers.remove(m)
    uv=o.data.uv_layers.active or o.data.uv_layers.new(); lo=[9,9]; hi=[-9,-9]
    for f in o.data.polygons:
        f.use_smooth=True; nm=o.material_slots[f.material_index].material.name
        for li in f.loop_indices:
            u=uv.data[li].uv; 
            if nm not in tex: u.x,u.y=1544/AW,.5; continue
            lo=[min(lo[k],u[k]) for k in(0,1)]; hi=[max(hi[k],u[k]) for k in(0,1)]
            _,x,y,s=tex[nm]; u.x,u.y=(x+min(max(u.x,.002),.998)*s)/AW,(y+min(max(u.y,.002),.998)*s)/AH
        f.material_index=0
    print("MESH",o.name,"uv",[round(v,2) for v in lo+hi]); uv.name="UVMap"
    for l in list(o.data.uv_layers):
        if l.name!="UVMap": o.data.uv_layers.remove(l)
    o.data.materials.clear(); o.data.materials.append(mat)
bpy.ops.object.select_all(action="DESELECT")
for o in meshes: o.select_set(True)
sc.view_layers[0].objects.active=meshes[0]; bpy.ops.object.join(); meshes=[meshes[0]]; meshes[0].name="deer"
sc.view_layers[0].objects.active=A; bpy.ops.object.mode_set(mode="EDIT")
for e in list(A.data.edit_bones):
    if e.name.startswith("IK-"):
        g=meshes[0].vertex_groups.get(e.name)
        if g and any(q.group==g.index and q.weight>.001 for v in meshes[0].data.vertices for q in v.groups): e.use_deform=True; print("KEPT",e.name); continue
        A.data.edit_bones.remove(e)
bpy.ops.object.mode_set(mode="OBJECT")
# scale so the resting back height reaches the wanted height at the shoulder
bk=(W@A.data.bones["Backbone.001"].head_local).z; k=height/(bk+.42); print("SCALE",k,"stride m",STEP*k,"walk speed m/s",STEP*k/(DUTY*N/24))
top=bpy.data.objects.new("Deer",None); sc.collection.objects.link(top)
A.parent=top; A.matrix_parent_inverse.identity(); top.scale=(k,k,k)
bpy.ops.object.select_all(action="DESELECT")
for o in [top,A,*meshes]: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=dst,export_format="GLB",use_selection=True,export_animation_mode="ACTIONS",export_force_sampling=True,export_def_bones=False,export_yup=True,export_image_format="JPEG",export_anim_slide_to_zero=True)
