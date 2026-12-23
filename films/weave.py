from buttons import *
s=reset('#1C2547',1); DUR=3.7; studio(NAVY,-.35); area((-7,-5,9),(0,0,0),5,900); area((7,6,7),(0,0,0),5,500,'#FFE3C9')
C=[RED,RED,GRN,MUS,NAVY,MUS,GRN,RED,RED,LIN,SKY,SKY,PNK]; C=C+C[::-1][1:]; N=len(C); W=.46; H=N*W/2
bo=bpy.data.curves.new('b','CURVE'); bo.dimensions='2D'; sp=bo.splines.new('POLY'); prof=[]
for cx,a0 in ((.185,-90),(-.185,90)):
    for k in range(7): a=math.radians(a0+k*30); prof.append((cx+.026*math.cos(a),.026*math.sin(a)))
sp.points.add(len(prof)-1)
for q,p in zip(sp.points,prof): q.co=(*p,0,1)
sp.use_cyclic_u=True; BO=link(bpy.data.objects.new('bo',bo)); BO.hide_render=True
def ribbon(f,ext,c):
    n=N*8; pts=[f(-ext+2*ext*i/n) for i in range(n+1)]; cu=bpy.data.curves.new('r','CURVE'); cu.dimensions='3D'; cu.twist_mode='Z_UP'; cu.bevel_mode='OBJECT'; cu.bevel_object=BO; cu.use_fill_caps=True
    q=cu.splines.new('POLY'); q.points.add(n)
    for a,b in zip(q.points,pts): a.co=(*b,1)
    q.use_smooth=True; cu.bevel_factor_mapping_end='SPLINE'; m=mat(c,.55,.1,sheen=.3); cu.materials.append(m); return link(bpy.data.objects.new('r',cu))
def over(i,j): return 1 if (i-j)%4<2 else -1
def wv(i,j2):
    """height of warp i at weft position j2 (float)"""
    j=math.floor(j2); u=j2-j; a,b=over(i,j),over(i,j+1); u=sm(clamp((u-.2)/.6)); return .036*(a+(b-a)*u)
P=lambda k:(k-(N-1)/2)*W
for i in range(N): ribbon(lambda v,i=i:(P(i),v,wv(i,v/W+(N-1)/2)),H+.5,C[i])
F=[]
for j in range(N):
    d=1 if j%2==0 else -1
    def f(v,j=j,d=d):
        x=v*d; i2=x/W+(N-1)/2; i=math.floor(i2); u=sm(clamp((i2-i-.2)/.6)); a,b=-over(i,j),-over(i+1,j); return (x,P(j),.036*(a+(b-a)*u))
    o=ribbon(f,H+.5,C[j]); bt=button([RED,LIN,MUS,SKY,PNK][j%5],NAVY if j%5 else LIN); F.append((o,bt,d))
ORD=sorted(range(N),key=lambda j:abs(j-9.2)); T0={}; t=.12
for k,j in enumerate(ORD): T0[j]=t; t+=max(.05,.3*.84**k)
json.dump(sorted(T0.values()),open(D+'/weave.times.json','w'))
def seek(t):
    v=spline([(0,[-3.6,-4.6,1.0, -.9,-1.2,.1, 42,2.2]),(1.1,[-1.6,-5.6,1.9, .3,-.9,.1, 40,2.8]),(2.5,[1.4,-9.5,10.5, .5,-.1,0, 40,8]),(3.7,[0,-6.2,14.2, 0,-.05,0, 41,11])],t); cam(v[:3],v[3:6],v[6],v[7])
    for j,(o,bt,d) in enumerate(F):
        u=seg(t,T0[j],T0[j]+.62); u=u*u*(3-2*u)*.6+u*.4; o.data.bevel_factor_end=u; o.scale=(1,1,1) if u>0 else (.0001,)*3
        L=2*H+1; x=(-(H+.5)+L*u)*d; w=t-T0[j]-.62
        if w>0: x+=d*w*14
        z=.44+(0 if w<0 else 2*w); bt.location=(x,P(j)+.0,z); bt.scale=(1,)*3 if 0<u and w<.6 else (.0001,)*3; bt.rotation_mode='XYZ'; bt.rotation_euler=(math.pi/2,x/.4,.0)
go('weave',seek,[o for o,_,_ in F]+[b for _,b,_ in F],DUR,[(o.data,'bevel_factor_end') for o,_,_ in F])
