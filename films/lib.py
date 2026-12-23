import bpy, bmesh, math, json, os, sys
from mathutils import Vector, Euler, noise
D=os.path.dirname(os.path.abspath(__file__)); FPS=30
def clamp(x,a=0,b=1): return max(a,min(b,x))
def seg(t,a,b): return clamp((t-a)/(b-a))
def io(x): return 4*x**3 if x<.5 else 1-(-2*x+2)**3/2
def sm(x): return x*x*(3-2*x)
def out(x): return 1-(1-x)**3
def back(x,s=1.7): return 0 if x<=0 else 1 if x>=1 else 1+(s+1)*(x-1)**3+s*(x-1)**2
def elastic(x): return 0 if x<=0 else 1 if x>=1 else 2**(-9*x)*math.sin((x*9-.75)*2*math.pi/3)+1
def lin(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)+(1,)
def reset(bg='#C3B1E6',strength=.55):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
    s.render.engine='BLENDER_EEVEE'; s.render.resolution_x=1920; s.render.resolution_y=1080; s.render.fps=FPS
    s.view_settings.view_transform='Khronos PBR Neutral'
    e=s.eevee; e.taa_render_samples=int(os.environ.get('SMP','20')); e.use_raytracing=os.environ.get('RT','1')=='1'; e.use_shadows=True
    try: e.fast_gi_distance=6; e.ray_tracing_options.resolution_scale=os.environ.get('RS','4')
    except Exception as x: print('opt',x)
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True
    w.node_tree.nodes['Background'].inputs[0].default_value=lin(bg); nt=w.node_tree; B=nt.nodes['Background']; B.inputs[1].default_value=1
    B2=nt.nodes.new('ShaderNodeBackground'); c0=lin(bg); B2.inputs[0].default_value=tuple(.35*x+.65*max(c0[:3])*.95 for x in c0[:3])+(1,); B2.inputs[1].default_value=min(.62,strength*.62)
    lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMixShader'); nt.links.new(lp.outputs['Is Camera Ray'],mx.inputs[0]); nt.links.new(B2.outputs[0],mx.inputs[1]); nt.links.new(B.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],nt.nodes['World Output'].inputs[0])
    s.render.use_motion_blur=True; s.render.motion_blur_shutter=.45; e.motion_blur_steps=1
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('cam',c); s.collection.objects.link(o); s.camera=o; c.clip_end=400
    return s
_m={}
def mat(c,rough=.32,coat=.35,metal=0,emit=0,tex=None,name=None,spec=.5,sheen=0):
    k=(c,rough,coat,metal,emit,tex,sheen)
    if k in _m:
        try: _m[k].name; return _m[k]
        except ReferenceError: pass
    m=bpy.data.materials.new(name or str(c)); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=lin(c); b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.12; b.inputs['Metallic'].default_value=metal; b.inputs['Specular IOR Level'].default_value=spec
    b.inputs['Sheen Weight'].default_value=sheen
    if emit: b.inputs['Emission Color'].default_value=lin(c); b.inputs['Emission Strength'].default_value=emit
    if tex:
        n=m.node_tree.nodes.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(os.path.join(D,tex)); m.node_tree.links.new(n.outputs[0],b.inputs['Base Color'])
        if emit: m.node_tree.links.new(n.outputs[0],b.inputs['Emission Color'])
    _m[k]=m; return m
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mesh(name,v,f,m,smooth=True,uv=None):
    me=bpy.data.meshes.new(name); me.from_pydata(v,[],f); me.update()
    for p in me.polygons: p.use_smooth=smooth
    if uv:
        l=me.uv_layers.new()
        for p in me.polygons:
            for li,vi in zip(p.loop_indices,p.vertices): l.data[li].uv=uv[vi]
    if m: me.materials.append(m)
    return link(bpy.data.objects.new(name,me))
def lathe(pr,m,n=56,name='l'):
    v=[];f=[]
    for r,z in pr:
        for i in range(n): a=2*math.pi*i/n; v.append((r*math.cos(a),r*math.sin(a),z))
    for j in range(len(pr)-1):
        for i in range(n): k=(i+1)%n; f.append((j*n+i,j*n+k,(j+1)*n+k,(j+1)*n+i))
    f.append(tuple(range(n))[::-1]); f.append(tuple((len(pr)-1)*n+i for i in range(n)))
    o=mesh(name,v,f,m); o.data.polygons[-1].use_smooth=False; o.data.polygons[-2].use_smooth=False; return o
def round_cyl(r,z0,z1,b=.03,k=4):
    p=[(r-b,z0)]+[(r-b+b*math.sin(a*math.pi/2/k),z0+b-b*math.cos(a*math.pi/2/k)) for a in range(1,k+1)]+[(r-b+b*math.cos(a*math.pi/2/k),z1-b+b*math.sin(a*math.pi/2/k)) for a in range(k+1)]
    return p
def ball(r,p,m,seg=32):
    bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=r); me=bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free()
    for q in me.polygons: q.use_smooth=True
    me.materials.append(m); o=link(bpy.data.objects.new('b',me)); o.location=p; return o
def box(sx,sy,sz,m,p=(0,0,0),bev=.03,segs=3):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(sx,sy,sz),verts=bm.verts)
    if bev: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bev,segments=segs,profile=.5,affect='EDGES')
    me=bpy.data.meshes.new('x'); bm.to_mesh(me); bm.free(); 
    for q in me.polygons: q.use_smooth=True
    me.materials.append(m); o=link(bpy.data.objects.new('x',me)); o.location=p; return o
def join(os_,name='j'):
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); bm=bmesh.new(); mats=[]
    for o in os_:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        mp=[]
        for m in me.materials:
            if m not in mats: mats.append(m)
            mp.append(mats.index(m))
        for q in me.polygons: q.material_index=mp[q.material_index] if mp else 0
        bm.from_mesh(me)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    for o in os_: bpy.data.objects.remove(o)
    return me
def area(p,t,size,power,c='#FFFFFF'):
    l=bpy.data.lights.new('a','AREA'); l.size=size; l.energy=power; l.color=lin(c)[:3]; o=link(bpy.data.objects.new('a',l)); o.location=p; o.rotation_euler=(Vector(t)-Vector(p)).to_track_quat('-Z','Y').to_euler(); return o
def sun(rot,power,ang=.12):
    l=bpy.data.lights.new('s','SUN'); l.energy=power; l.angle=ang; o=link(bpy.data.objects.new('s',l)); o.rotation_euler=rot; return o
def cam(p,t,lens=50,f=None,focus=None,roll=0,up=0):
    o=bpy.context.scene.camera; o.location=p; d=(Vector(t)-Vector(p)).normalized(); U=Vector((0,up,1-up*.999)); X=d.cross(U).normalized(); Y=X.cross(d)
    from mathutils import Matrix
    q=Matrix((X,Y,-d)).transposed().to_quaternion()
    if roll: q=q@Euler((0,0,roll)).to_quaternion(); 
    o.rotation_mode='QUATERNION'
    if o.get('q') is not None and q.dot(__import__('mathutils').Quaternion(o['q']))<0: q=-q
    o['q']=tuple(q); o.rotation_quaternion=q; c=o.data; c.lens=lens; c.dof.use_dof=f is not None
    if f: c.dof.aperture_fstop=f; c.dof.focus_distance=(Vector(focus or t)-Vector(p)).length
def spline(keys,t):
    """Smooth path through (time, values...) keys."""
    if t<=keys[0][0]: return keys[0][1]
    if t>=keys[-1][0]: return keys[-1][1]
    i=max(j for j in range(len(keys)) if keys[j][0]<=t); a,b=keys[i],keys[i+1]; h=b[0]-a[0]; u=(t-a[0])/h
    def tan(j):
        if j==0 or j==len(keys)-1: return [0]*len(a[1])
        p,n=keys[j-1],keys[j+1]; return [(y-x)/(n[0]-p[0]) for x,y in zip(p[1],n[1])]
    m0,m1=tan(i),tan(i+1); u2,u3=u*u,u*u*u
    return [(2*u3-3*u2+1)*p+(u3-2*u2+u)*h*q+(-2*u3+3*u2)*r+(u3-u2)*h*s for p,q,r,s in zip(a[1],m0,b[1],m1)]
def text(s,font,size,ext,m,bev=.02,align='CENTER',sp=1):
    c=bpy.data.curves.new('t','FONT'); c.body=s; c.font=bpy.data.fonts.load(os.path.join(D,'fonts',font+'.ttf')); c.size=size; c.extrude=ext; c.bevel_depth=bev; c.bevel_resolution=3; c.align_x=align; c.space_character=sp; c.materials.append(m); return link(bpy.data.objects.new('t',c))
def tube(pts,depth,m,cyc=False,res=6):
    c=bpy.data.curves.new('k','CURVE'); c.dimensions='3D'; c.bevel_depth=depth; c.bevel_resolution=res; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(len(pts)-1)
    for q,p in zip(s.points,pts): q.co=(*p,1)
    s.use_cyclic_u=cyc; s.use_smooth=True; c.materials.append(m); return link(bpy.data.objects.new('k',c))
def go(name,seek,objs,dur,extra=None):
    """Bake seek(t) to keyframes for motion blur, then render the frames asked for."""
    a=sys.argv[sys.argv.index('--')+1:]; s=bpy.context.scene; N=round(dur*FPS); s.frame_start=0; s.frame_end=N-1
    objs=list(objs)+[s.camera]; still=a and a[0]=='still'
    if still:
        s.render.resolution_percentage=50; s.render.use_motion_blur=False; s.eevee.taa_render_samples=12; s.render.image_settings.file_format='JPEG'
        for t in a[1].split(','):
            seek(float(t)); bpy.context.view_layer.update(); s.render.filepath=f'{D}/st2/{name}_{float(t):05.2f}.jpg'; bpy.ops.render.render(write_still=True)
        return
    f0,f1=(int(x) for x in a[0].split('-')) if a else (0,N-1); f1=min(f1,N-1)
    for f in range(max(0,f0-1),f1+2):
        seek(f/FPS)
        for o in objs:
            o.keyframe_insert('location',frame=f); o.keyframe_insert('rotation_quaternion' if o.rotation_mode=='QUATERNION' else 'rotation_euler',frame=f); o.keyframe_insert('scale',frame=f)
        c=s.camera.data; c.keyframe_insert('lens',frame=f)
        if c.dof.use_dof: c.dof.keyframe_insert('focus_distance',frame=f); c.dof.keyframe_insert('aperture_fstop',frame=f)
        for d,p in (extra or []): d.keyframe_insert(p,frame=f)
    s.render.image_settings.file_format='JPEG'; s.render.image_settings.quality=96; s.render.filepath=f'{D}/fr/{name}/'; s.frame_start=f0; s.frame_end=f1
    bpy.ops.render.render(animation=True)

def studio(floor,z=0,k=1):
    """Even light to the horizon, so floor and backdrop read as one colour."""
    f=box(600,600,.2,mat(floor,.55,.05,spec=.25),(0,0,z-.1),0); sun((.55,.38,.5),2.3*k,.35); return f
def letters(s,font,size,ext,m,track=0,bev=.03):
    from fontTools.ttLib import TTFont
    f=TTFont(os.path.join(D,'fonts',font+'.ttf')); u=f['head'].unitsPerEm; cm=f.getBestCmap(); h=f['hmtx']; x=0; o=[]
    from fontTools.pens.boundsPen import BoundsPen
    gs=f.getGlyphSet(); bp=BoundsPen(gs); gs[cm[ord(s[0])]].draw(bp); want=(bp.bounds[2]-bp.bounds[0])/u*size
    tt=text(s[0],font,size,0,mat('#ffffff'),0,'LEFT'); bpy.context.view_layer.update(); fz=size*want/tt.dimensions.x; bpy.data.objects.remove(tt)
    for ch in s:
        w=h[cm[ord(ch)]][0]/u*size
        if ch!=' ': o.append([text(ch,font,fz,ext,m(len(o)) if callable(m) else m,bev,'LEFT'),x,w])
        x+=w+track*size
    x-=track*size
    for q in o: q[1]-=x/2
    return o,x

def soft(p,n=2):
    for _ in range(n): p=[p[0]]+[q for a,b in zip(p,p[1:]) for q in (tuple(.75*x+.25*y for x,y in zip(a,b)),tuple(.25*x+.75*y for x,y in zip(a,b)))]+[p[-1]]
    return p
