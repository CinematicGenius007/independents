from lib import *
def screen(img,w,h,seqn=0,fr='#17161F',r=.28):
    """A rounded slab showing an app screen; seqn>0 plays an image sequence."""
    o=box(w+.24,h+.24,.26,mat(fr,.3,.5),(0,0,-.15),.12,5); m=bpy.data.materials.new('scr'); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; n=nt.nodes.new('ShaderNodeTexImage'); im=bpy.data.images.load(os.path.join(D,img)); n.image=im
    if seqn: im.source='SEQUENCE'; n.image_user.frame_duration=seqn; n.image_user.frame_start=1; n.image_user.frame_offset=-1; n.image_user.use_auto_refresh=True
    b.inputs['Base Color'].default_value=(0,0,0,1); b.inputs['Roughness'].default_value=.25; b.inputs['Specular IOR Level'].default_value=.25; b.inputs['Emission Strength'].default_value=.96; nt.links.new(n.outputs[0],b.inputs['Emission Color'])
    p=[]
    for cx,cy,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for k in range(9): a=math.radians(a0+k*11.25); p.append((cx+r*math.cos(a),cy+r*math.sin(a),0))
    s=mesh('scr',p,[tuple(range(len(p)))],m,False,[(x/w+.5,y/h+.5) for x,y,_ in p]); s.parent=o; s.location=(0,0,.135); return o
