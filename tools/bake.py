# blender -b -P bake.py -- name tris texsize : high-poly GLB -> clean low mesh + baked maps in char/<name>/
import bpy,sys,os,math,time
import numpy as np
n,tris,ts=sys.argv[sys.argv.index('--')+1:][:3];tris=int(tris);ts=int(ts);out=f'char/{n}';os.makedirs(out,exist_ok=True);T=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f'work/glb/{n}.glb')
hi=[o for o in bpy.data.objects if o.type=='MESH'][0];bpy.context.view_layer.objects.active=hi;hi.select_set(True)
hi.parent=None;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
S=bpy.context.scene
low=hi.copy();low.data=hi.data.copy();low.name='low';S.collection.objects.link(low)
bpy.ops.object.select_all(action='DESELECT');low.select_set(True);bpy.context.view_layer.objects.active=low
low.data.materials.clear()
while low.data.uv_layers: low.data.uv_layers.remove(low.data.uv_layers[0])
try: bpy.ops.mesh.customdata_custom_splitnormals_clear()
except Exception as e: print('cn',e)
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=1e-5);bpy.ops.mesh.delete_loose();bpy.ops.object.mode_set(mode='OBJECT')
# drop tiny floating crumbs
import bmesh
bm=bmesh.new();bm.from_mesh(low.data);seen=set();parts=[]
for f in bm.faces:
    if f.index in seen: continue
    st=[f];seen.add(f.index);p=[]
    while st:
        g=st.pop();p.append(g)
        for e in g.edges:
            for h in e.link_faces:
                if h.index not in seen: seen.add(h.index);st.append(h)
    parts.append(p)
parts.sort(key=len,reverse=True);print('parts',[len(p) for p in parts[:12]],len(parts))
kill=[f for p in parts if len(p)<120 for f in p];bmesh.ops.delete(bm,geom=kill,context='FACES');bm.to_mesh(low.data);bm.free()
cur=len(low.data.polygons);m=low.modifiers.new('d','DECIMATE');m.ratio=min(1,tris/cur);m.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=math.radians(62),island_margin=.0015,area_weight=.3);bpy.ops.uv.select_all(action='SELECT');bpy.ops.uv.pack_islands(margin=.002);bpy.ops.object.mode_set(mode='OBJECT')
print('low',len(low.data.polygons),time.time()-T)
S.render.engine='CYCLES';S.cycles.device='CPU';S.cycles.samples=1;S.render.bake.use_selected_to_active=True;S.render.bake.cage_extrusion=.006;S.render.bake.max_ray_distance=.02;S.render.bake.margin=12
mat=bpy.data.materials.new('m');mat.use_nodes=True;low.data.materials.append(mat);nt=mat.node_tree
hm=hi.data.materials[0].node_tree;bsdf=[x for x in hm.nodes if x.type=='BSDF_PRINCIPLED'][0];outn=[x for x in hm.nodes if x.type=='OUTPUT_MATERIAL'][0]
def bake(name,typ,cs,src=None,samples=1):
    img=bpy.data.images.new(name,ts,ts,alpha=False);img.colorspace_settings.name=cs
    tn=nt.nodes.new('ShaderNodeTexImage');tn.image=img;nt.nodes.active=tn
    S.cycles.samples=samples
    if src:
        em=hm.nodes.new('ShaderNodeEmission');l=bsdf.inputs[src].links
        if l: hm.links.new(l[0].from_socket,em.inputs[0])
        else:
            v=bsdf.inputs[src].default_value;em.inputs[0].default_value=tuple(v) if hasattr(v,'__len__') else (v,v,v,1)
        hm.links.new(em.outputs[0],outn.inputs[0])
    bpy.ops.object.select_all(action='DESELECT');hi.select_set(S.render.bake.use_selected_to_active);low.select_set(True);bpy.context.view_layer.objects.active=low
    bpy.ops.object.bake(type=typ)
    if src: hm.links.new(bsdf.outputs[0],outn.inputs[0])
    img.filepath_raw=f'{out}/{name}.png';img.file_format='PNG';img.save();print('baked',name,round(time.time()-T))
bake('color','EMIT','sRGB','Base Color');bake('rough','EMIT','Non-Color','Roughness');bake('metal','EMIT','Non-Color','Metallic')
bake('normal','NORMAL','Non-Color')
# ambient occlusion of the low mesh itself, so it stays valid when the body moves: short range only
S.render.bake.use_selected_to_active=False;hi.select_set(False);hi_off=True
w=bpy.data.worlds.new('w');S.world=w;w.light_settings.distance=.08;hi.hide_render=True;bake('ao','AO','Non-Color',samples=24)
# position and normal of every texel, used to project the concept picture
for nm,sock in(('pos','Position'),('nrm','Normal')):
    img=bpy.data.images.new(nm,ts,ts,alpha=True,float_buffer=True);img.colorspace_settings.name='Non-Color';img.generated_color=(0,0,0,0)
    tn=nt.nodes.new('ShaderNodeTexImage');tn.image=img;ge=nt.nodes.new('ShaderNodeNewGeometry');em=nt.nodes.new('ShaderNodeEmission');mo=[x for x in nt.nodes if x.type=='OUTPUT_MATERIAL'][0]
    vm=nt.nodes.new('ShaderNodeVectorMath');vm.operation='MULTIPLY_ADD';vm.inputs[1].default_value=(.4,)*3;vm.inputs[2].default_value=(.5,)*3
    nt.links.new(ge.outputs[sock],vm.inputs[0]);nt.links.new(vm.outputs[0],em.inputs[0]);nt.links.new(em.outputs[0],mo.inputs[0]);nt.nodes.active=tn;S.cycles.samples=1
    bpy.ops.object.select_all(action='DESELECT');low.select_set(True);bpy.context.view_layer.objects.active=low;S.render.bake.margin=0;bpy.ops.object.bake(type='EMIT')
    px=np.empty(ts*ts*4,np.float32);img.pixels.foreach_get(px);np.save(f'{out}/{nm}.npy',px.reshape(ts,ts,4)[::-1].astype(np.float16));print('baked',nm)
me=low.data;me.calc_loop_triangles();uv=me.uv_layers[0].data
V=np.array([v.co for v in me.vertices]);F=np.array([t.vertices for t in me.loop_triangles]);UV=np.array([[uv[l].uv[:] for l in t.loops] for t in me.loop_triangles]);N=np.array([v.normal for v in me.vertices])
np.savez(f'{out}/low.npz',V=V,F=F,UV=UV,N=N);print('done',V.shape,F.shape,round(time.time()-T))
