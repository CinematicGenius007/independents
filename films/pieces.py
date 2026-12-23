from lib import *
BASE={'r':'#2B35B8','b':'#0E7F69','n':'#F08BB2','q':'#EF5034','k':'#F5B82E','p':'#6DB6E3'}
def bez(a,b,c,d,n=14): return [tuple((1-u)**3*a[i]+3*(1-u)**2*u*b[i]+3*(1-u)*u*u*c[i]+u**3*d[i] for i in (0,1)) for u in [k/n for k in range(1,n+1)]]
def make(t,white):
    m=mat('#FBF7F2' if white else '#262238',.26,.5); ac=mat(BASE[t],.25,.5); P=[]
    P.append(lathe(round_cyl(.37,0,.13,.045),ac)); P.append(lathe(round_cyl(.31,.12,.2,.035),m))
    def body(r0,r1,h,k=14): return [(r1+(r0-r1)*(1-u)**2.3,.18+(h-.18)*u) for u in [i/k for i in range(k+1)]]
    if t=='p': P+= [lathe(body(.27,.11,.56),m),lathe(round_cyl(.19,.53,.6,.032),m),ball(.205,(0,0,.77),m)]
    if t=='r':
        P+= [lathe(body(.27,.19,.74),m),lathe(round_cyl(.29,.72,.94,.035),m)]
        for i in range(5):
            a0=2*math.pi*i/5; v=[];n=8
            for z in (.9,1.1):
                for r in (.17,.29):
                    for j in range(n+1): a=a0+j/n*.8; v.append((r*math.cos(a),r*math.sin(a),z))
            q=n+1;f=[]
            for j in range(n): f+=[(j,j+1,q+j+1,q+j),(2*q+j,3*q+j,3*q+j+1,2*q+j+1),(j,2*q+j,2*q+j+1,j+1),(q+j,q+j+1,3*q+j+1,3*q+j)]
            f+=[(0,q,3*q,2*q),(n,2*q+n,3*q+n,q+n)]; o=mesh('c',v,f,m,False); b=o.modifiers.new('b','BEVEL'); b.width=.022; b.segments=3; P.append(o)
    if t=='b':
        P+= [lathe(body(.27,.12,.7),m),lathe(round_cyl(.2,.67,.74,.032),m)]
        h=[(.09,.74),(.17,.8),(.205,.88),(.2,.97),(.165,1.06),(.11,1.15),(.05,1.22),(.01,1.24)]; h=soft(h)
        k=[]; 
        for i in range(len(h)-1):
            for u in range(2): w=u/2; k.append(tuple(a+(b-a)*w for a,b in zip(h[i],h[i+1])))
        o=lathe(k+[h[-1]],m); c=box(.5,.6,.05,ac,(.17,0,1.05),0); c.rotation_euler=(0,-.9,0); b=o.modifiers.new('x','BOOLEAN'); b.object=c; b.operation='DIFFERENCE'; b.solver='EXACT'; bpy.context.view_layer.update()
        me=join([o]); o=link(bpy.data.objects.new('bh',me)); bpy.data.objects.remove(c); P+= [o,ball(.055,(0,0,1.27),ac)]
    if t=='n':
        p=[(34,76)]+bez((34,76),(34,60),(48,56),(47,46))+[(33,53),(24,44),(38,25),(41,14),(51,21)]+bez((51,21),(68,25),(73,44),(69,76))
        q=[((50-x)/72,.18+(76-y)/66) for x,y in p]; n=len(q); w=.15
        v=[(s*w,a,b) for s in (-1,1) for a,b in q]; f=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
        o=mesh('n',v,f,m,False); bpy.context.view_layer.update(); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free()
        for x in o.data.polygons: x.use_smooth=True
        b=o.modifiers.new('b','BEVEL'); b.width=.055; b.segments=5; b.limit_method='ANGLE'; b.angle_limit=.6; P.append(o)
        for s in (-1,1): P.append(ball(.036,(s*.15,.09,.82),mat('#17161F' if white else '#FFFFFF',.2,.6),16))
    if t in 'qk':
        P+= [lathe(body(.28,.13,.92),m),lathe(round_cyl(.225,.89,.97,.035),m)]
    if t=='q':
        P.append(lathe([(.12,.96),(.15,1.02),(.2,1.12),(.265,1.24),(.25,1.255),(.15,1.2),(.02,1.2)],m))
        for i in range(8): a=i*math.pi/4; P.append(ball(.052,(.25*math.cos(a),.25*math.sin(a),1.28),ac,20))
        P.append(ball(.085,(0,0,1.3),ac))
    if t=='k':
        P.append(lathe(soft([(.13,.96),(.17,1.03),(.235,1.18),(.245,1.24),(.2,1.3),(.1,1.35),(.01,1.36)]),m)); P.append(box(.085,.085,.3,ac,(0,0,1.49),.02)); P.append(box(.25,.085,.085,ac,(0,0,1.52),.02))
    bpy.context.view_layer.update(); return join(P,t+('w' if white else 'b'))
_c={}
def piece(t,white):
    if (t,white) not in _c: _c[t,white]=make(t,white)
    o=link(bpy.data.objects.new('P'+t,_c[t,white])); return o
