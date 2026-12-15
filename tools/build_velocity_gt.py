"""Recreate the Velocity GT entirely from procedural coordinates.
Run: blender --background --python tools/build_velocity_gt.py -- --output models/blender
Requires Blender 4.x and the checked-in velocity-gt-recipe.json. No imported models.
"""
import argparse, json, math, sys
from pathlib import Path
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument("--output", default=str(ROOT / "models" / "blender"))
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
out = Path(args.output).resolve(); out.mkdir(parents=True, exist_ok=True)
recipe = json.loads((ROOT / "velocity-gt-recipe.json").read_text())
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
def coord(v): return (v[0], -v[2], v[1])
def srgb(x): return x / 12.92 if x <= .04045 else ((x+.055)/1.055)**2.4
materials = {}
for name, props in recipe["materials"].items():
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    rgb = tuple(srgb(int(props["color"][i:i+2],16)/255) for i in (1,3,5))
    alpha = props.get("opacity",1)
    b.inputs["Base Color"].default_value = (*rgb,1)
    b.inputs["Metallic"].default_value = props.get("metal",0)
    b.inputs["Roughness"].default_value = props.get("rough",.5)
    b.inputs["Alpha"].default_value = alpha
    m.diffuse_color = (*rgb,alpha)
    if alpha < 1:
        if hasattr(m,"surface_render_method"): m.surface_render_method = 'DITHERED'
        elif hasattr(m,"blend_method"): m.blend_method = 'BLEND'
    if props.get("emissive"):
        b.inputs["Emission Color"].default_value = (*rgb,1)
        b.inputs["Emission Strength"].default_value = props["emissive"]
    materials[name] = m

def rings(rows):
    n=len(rows[0]); vertices=[v for row in rows for v in row]; faces=[]
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i; b=j*n+(i+1)%n; c=b+n; d=a+n
            faces.extend([(a,b,c),(a,c,d)])
    k=(len(rows)-1)*n
    for i in range(1,n-1): faces.extend([(0,i+1,i),(k,k+i,k+i+1)])
    return vertices, faces

def box(x,y,z,w,h,d):
    return rings([[(x+a,y+b,z+k) for a,b in [(-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2)]] for k in [-d/2,d/2]])

def axispoint(v,ax):
    x,y,z=v
    return (z,x,y) if ax=="x" else (y,z,x) if ax=="y" else v

def cylinder(x,y,z,r,length,n,ax):
    return rings([[tuple(Vector((x,y,z))+Vector(axispoint((r*math.cos(i*math.tau/n),r*math.sin(i*math.tau/n),k),ax))) for i in range(n)] for k in [-length/2,length/2]])

def torus(x,y,z,r,t,n,m,ax):
    vertices=[]; faces=[]
    for i in range(n):
        u=i*math.tau/n
        for j in range(m):
            p=j*math.tau/m
            vertices.append(tuple(Vector((x,y,z))+Vector(axispoint(((r+t*math.cos(p))*math.cos(u),(r+t*math.cos(p))*math.sin(u),t*math.sin(p)),ax))))
    for i in range(n):
        for j in range(m):
            a=i*m+j; b=((i+1)%n)*m+j; c=((i+1)%n)*m+(j+1)%m; d=i*m+(j+1)%m
            faces.extend([(a,b,c),(a,c,d)])
    return vertices,faces

def beam(p,q,w,d=None):
    d=w if d is None else d; p,q=Vector(p),Vector(q); delta=q-p
    z=delta.normalized(); x=Vector((0,1,0) if abs(z.x)>.92 else (1,0,0)).cross(z).normalized(); y=z.cross(x); mid=(p+q)/2
    v,f=box(0,0,0,d,w,delta.length)
    return [tuple(mid+x*a+y*b+z*c) for a,b,c in v],f

def loft(name,a):
    rows=[]
    for z,w,b,s,t,tw in a:
        inset=.32 if name=="body" and -.65<=z<=.55 else 0
        rows.append([(x,y,z) for x,y in [(-w*.78,b),(w*.78,b),(w,s),(tw,t-.05),(tw*.55,t-inset),(-tw*.55,t-inset),(-tw,t-.05),(-w,s)]])
    return rings(rows)

def empty(name,parent=None,pos=(0,0,0)):
    o=bpy.data.objects.new(name,None); bpy.context.collection.objects.link(o); o.parent=parent; o.location=coord(pos); return o
root=empty("Velocity_GT")
model_objects=[root]; triangle_count=0
def part(p,parent=root,mirror=1):
    global triangle_count
    name,mat,typ,a=p
    if typ=="box": v,f=box(*a)
    elif typ=="quad": v,f=a,[(0,1,2),(0,2,3)]
    elif typ=="loft": v,f=loft(name,a)
    elif typ=="beam": v,f=beam(*a)
    elif typ=="cylinder": v,f=cylinder(*a)
    elif typ=="torus": v,f=torus(*a)
    else: raise ValueError(typ)
    if mirror<0: v=[(-x,y,z) for x,y,z in v]; f=[(a,c,b) for a,b,c in f]
    name += "_L" if mirror<0 else ""
    mesh=bpy.data.meshes.new(name); mesh.from_pydata([coord(x) for x in v],[],f); mesh.update()
    obj=bpy.data.objects.new(name,mesh); bpy.context.collection.objects.link(obj); obj.parent=parent
    mesh.materials.append(materials[mat])
    if typ in ("torus","cylinder","loft"):
        for face in mesh.polygons: face.use_smooth=True
    model_objects.append(obj); triangle_count+=len(f)
    return obj
for p in recipe["body"]: part(p)
for p in recipe["symmetric"]: part(p); part(p,mirror=-1)
w=recipe["wheels"]; radius,width,n,spokes=w["radius"],w["width"],w["segments"],w["spokes"]
for i,center in enumerate(w["centers"]):
    pivot=empty(f"Wheel_{i}_steer",root,center); spin=empty(f"Wheel_{i}_spin",pivot)
    model_objects.extend([pivot,spin]); edge=math.copysign(width/2+.009,center[0])
    for p,par in [
        (["tire","rubber","torus",[0,0,0,radius-.075,.075,n,10,"x"]],spin),
        (["tread","rubber","cylinder",[0,0,0,radius-.015,width*.73,n,"x"]],spin),
        (["rim_barrel","carbon","cylinder",[edge*.82,0,0,.285,.046,n,"x"]],spin),
        (["rim_lip","alloy","torus",[edge,0,0,.273,.020,n,8,"x"]],spin),
        (["brake_disc","brake","cylinder",[edge*.69,0,0,.205,.023,n,"x"]],pivot),
        (["caliper","caliper","box",[edge*.78,.15,.13,.05,.12,.13]],pivot),
        (["hub","alloy","cylinder",[edge*1.05,0,0,.071,.045,16,"x"]],spin)
    ]: part(p,par)
    for j in range(spokes):
        a=j*math.tau/spokes
        part([f"spoke_{j}","alloy","beam",[[edge,.045*math.cos(a),.045*math.sin(a)],[edge,.253*math.cos(a+.16),.253*math.sin(a+.16)],.048,.035]],spin)
print(f"VELOCITY GT: {triangle_count} triangles")
bpy.ops.object.select_all(action="DESELECT")
for o in model_objects: o.select_set(True)
bpy.context.view_layer.objects.active=root
bpy.ops.export_scene.gltf(filepath=str(out/"velocity-gt.glb"),export_format="GLB",use_selection=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=32
scene.render.resolution_x=1200; scene.render.resolution_y=700; scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.world.color=(.22,.22,.22)
def aim(obj, target): obj.rotation_euler=(Vector(coord(target))-obj.location).to_track_quat('-Z','Y').to_euler()
def area(name, pos, energy, size):
    data=bpy.data.lights.new(name,'AREA'); data.energy=energy; data.shape='DISK'; data.size=size
    o=bpy.data.objects.new(name,data); bpy.context.collection.objects.link(o); o.location=coord(pos); aim(o,(0,.65,0))
area("Key",(-3,5,4),1000,5); area("Fill",(4,3,-2),700,4); area("Rim",(0,5,-5),1100,3)
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.015))
floor=bpy.context.object; mat=bpy.data.materials.new("Studio floor"); mat.diffuse_color=(.09,.105,.12,1); floor.data.materials.append(mat)
data=bpy.data.cameras.new("Inspection"); camera=bpy.data.objects.new("Inspection",data); bpy.context.collection.objects.link(camera); scene.camera=camera
for name,eye,target,fov in [
    ("front",(3.7,2.25,6.1),(0,.65,.08),42),
    ("rear",(-3.5,2.15,-6),(0,.67,-.1),42),
    ("side",(7.7,1.75,.22),(0,.66,0),40),
    ("driver-seat",(-.42,1.19,-.34),(-.42,1.04,2.2),88)
]:
    camera.location=coord(eye); aim(camera,target); data.type='PERSP'; data.angle_y=math.radians(fov); data.clip_start=.045
    scene.render.filepath=str(out/f"velocity-gt-{name}.png")
    bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out/"velocity-gt.blend"))
