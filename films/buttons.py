from lib import *
RED,LIN,NAVY,MUS,GRN,SKY,PNK='#B4232E','#F8F5EE','#1C2547','#E5A62B','#16513F','#8FB4D3','#EBA6B8'
_b={}
def button(c,thread,king=False,R=.4):
    """A real four-hole sewing button: raised rim, dished centre, crossed thread. Kings are two stacked with a star."""
    k=(c,thread,king)
    if k not in _b:
        P=[]; m=mat(c,.22,.7)
        for lv in range(2 if king else 1):
            z=.17*lv; pr=soft([(.30,z),(.385,z),(.40,z+.05),(.40,z+.10),(.375,z+.155),(.32,z+.165),(.275,z+.13),(.25,z+.10),(.02,z+.095)],2)
            o=lathe([(.01,z)]+pr,m,64)
            if not king or lv==1:
                hs=[]
                for a in range(4):
                    a=a*math.pi/2+math.pi/4; h=lathe([(.045,z-.1),(.045,z+.4)],mat('#3a1016' if c==RED else '#6b6457',.8,0),20); h.location=(.105*math.cos(a),.105*math.sin(a),0); hs.append(h)
                bpy.context.view_layer.update(); hj=link(bpy.data.objects.new('hj',join(hs)))
                if not king:
                    b=o.modifiers.new('x','BOOLEAN'); b.object=hj; b.solver='EXACT'; bpy.context.view_layer.update(); me=join([o]); o=link(bpy.data.objects.new('o',me))
                bpy.data.objects.remove(hj)
            P.append(o)
        top=.17 if king else 0; tm=mat(MUS if king else thread,.75,0)
        n=4 if king else 2
        for i in range(n):
            a=i*math.pi/n+(math.pi/4 if not king else 0); r=.24 if king else .105
            for s in ((-.022,.022) if not king else (0,)):
                nx,ny=-math.sin(a)*s,math.cos(a)*s
                pts=[(r*u*math.cos(a)+nx,r*u*math.sin(a)+ny,top+.095+(.055 if king else .03)*(1-abs(u)**4)-(.03 if abs(u)==1 else 0)+.008*i) for u in [j/8-1 for j in range(17)]]
                P.append(tube(pts,.036 if king else .02,tm))
        bpy.context.view_layer.update(); _b[k]=join(P,'btn')
    return link(bpy.data.objects.new('B',_b[k]))
def stitch(a,b,z=.02,n=4,c=MUS,w=.035):
    """Dashes of thread from a to b: a list of (object, fraction along)."""
    o=[]; a=Vector((*a,0));b=Vector((*b,0)); d=b-a
    for i in range(n):
        p=a+d*((i+.18)/n); q=a+d*((i+.82)/n); pts=[p.lerp(q,u/6)+Vector((0,0,z+.05*math.sin(math.pi*u/6))) for u in range(7)]
        o.append((tube(pts,w,mat(c,.7,0),res=4),(i+.5)/n))
    return o

def felt(c,s=70):
    """Matte cloth with a little fibre in it."""
    m=mat(c,.95,0,spec=.08,sheen=.12,name='felt'+c); nt=m.node_tree
    if 'nz' not in nt.nodes:
        n=nt.nodes.new('ShaderNodeTexNoise'); n.name='nz'; n.inputs['Scale'].default_value=s; n.inputs['Detail'].default_value=4; tc=nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Object'],n.inputs['Vector'])
        b=nt.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.35; b.inputs['Distance'].default_value=.02; nt.links.new(n.outputs[0],b.inputs['Height']); nt.links.new(b.outputs[0],nt.nodes['Principled BSDF'].inputs['Normal'])
    return m
