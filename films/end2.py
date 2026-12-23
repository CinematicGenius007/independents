from buttons import *
import random; random.seed(4)
s=reset('#EBA6B8',1.2); DUR=4.4; studio('#EBA6B8',0,1.0); area((-6,-9,9),(0,0,1),6,900); area((9,-6,5),(0,0,1),4,300,'#FFD9B8')
LT,w=letters('Hopstitch','corben',3.05,.36,mat(RED,.22,.7),.0,.05); N=round(DUR*FPS)
bpy.ops.rigidbody.world_add(); rw=s.rigidbody_world; rw.substeps_per_frame=20; rw.solver_iterations=20; s.gravity=(0,0,-26); s.frame_start=0; s.frame_end=N; rw.point_cache.frame_start=0; rw.point_cache.frame_end=N; s.render.fps=30
def rb(o,ty,shape,**k):
    bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.rigidbody.object_add(type=ty); r=o.rigid_body; r.collision_shape=shape; r.restitution=.45; r.friction=.6; r.use_margin=True; r.collision_margin=.01
    for a,b in k.items(): setattr(r,a,b)
    o.select_set(False)
fl=box(80,80,1,mat(NAVY),(0,0,-.5),0); rb(fl,'PASSIVE','BOX'); wall=box(80,1,40,mat(NAVY),(0,3.6,10),0); rb(wall,'PASSIVE','BOX')
pl=[]
for a,x,q in LT: b=box(q*.8,.75,2.3,mat(NAVY),(x+q/2,0,1.15),.1); rb(b,'PASSIVE','BOX'); pl.append(b)
B=[]
for i in range(64):
    c,h,k=random.choice([(RED,LIN,0),(LIN,NAVY,0),(LIN,NAVY,0),(MUS,NAVY,0),(SKY,NAVY,0),(GRN,LIN,0),(NAVY,PNK,0),(LIN,NAVY,1),(NAVY,PNK,1)]); o=button(c,h,bool(k)); z=random.uniform(1.1,1.6) if i%4 else random.uniform(.9,1.15); o.data=o.data.copy(); o.data.transform(__import__('mathutils').Matrix.Scale(z,4))
    y=random.uniform(-2.7,-1.5) if i%4==0 else random.uniform(1.1,2.5); x=random.uniform(-10.5,10.5); o.location=(x,y,6+i*.36+random.random()); o.rotation_euler=[random.uniform(0,6.28) for _ in range(3)]; rb(o,'ACTIVE','CONVEX_HULL',mass=1,angular_damping=.25); B.append(o)
bpy.context.view_layer.update(); REC=[]
for f in range(N+1):
    s.frame_set(f); dg=bpy.context.evaluated_depsgraph_get(); REC.append([(m.to_translation(),m.to_quaternion()) for m in (o.evaluated_get(dg).matrix_world.copy() for o in B)])
for o in B+[fl,wall]+pl: bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.rigidbody.object_remove(); o.select_set(False)
bpy.ops.rigidbody.world_remove()
for o in [fl,wall]+pl: bpy.data.objects.remove(o)
for f in range(1,N+1):
    for k in range(len(B)):
        if REC[f][k][1].dot(REC[f-1][k][1])<0: REC[f][k]=(REC[f][k][0],-REC[f][k][1])
for o in B: o.rotation_mode='QUATERNION'
dots=[]
def seek(t):
    v=spline([(0,[3,-15,1.4, 1.2,0,1.9, 31,5]),(1.6,[0,-19.5,3.4, 0,0,.3, 32,6]),(4.4,[-.6,-18.9,3.7, 0,0,.3, 32,6])],t); cam(v[:3],v[3:6],v[6],v[7],focus=(0,-.4,1.2))
    r=REC[min(N,max(0,round(t*FPS)))]
    for o,(p,q) in zip(B,r): o.location=p; o.rotation_quaternion=q
    for i,(a,x,q) in enumerate(LT):
        u=t-.1-i*.07; f=min(1,max(0,u/.32)); z=9*(1-f*f); b=u-.32; sq=1
        if b>0: sq=1-.32*math.exp(-b*9)*math.cos(b*26)
        k=seg(t,2.6+i*.07,3.1+i*.07); z+=.6*math.sin(math.pi*k)
        a.location=(x,0,z+.03+(.74 if i==2 else 0)); a.scale=(1+(1-sq)*.4,sq,1); a.rotation_euler=(math.pi/2,(.35 if i%2 else -.35)*(1-f),0)
go('end2',seek,[a for a,*_ in LT]+B,DUR)
