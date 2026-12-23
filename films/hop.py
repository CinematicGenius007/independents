from buttons import *
s=reset('#EBA6B8',1); S=json.load(open(D+'/shot.json')); studio('#EBA6B8',-.5)
area((-6,-6,10),(0,0,0),5,420); area((8,4,7),(0,0,0),4,220,'#FFE3C9')
box(9.0,9.0,.42,felt(NAVY),(0,0,-.26),.18,5)
FE=[felt('#C9DCE6'),felt('#1B6049')]
for i in range(64):
    x,y=i%8,i//8; o=box(.985,.985,.12,FE[(x+y)%2],(x-3.5,y-3.5,-.06),.045,3)
bm=[]
for i in range(9):
    for j in range(24):
        for h in (0,1):
            if i in (0,8): continue
            u=(j+.25)/3-4; p=[(u+.19*k/6,i-4,.0+.022*math.sin(math.pi*k/6)) for k in range(7)]; bm.append(tube([(y,x,z) for x,y,z in p] if h else p,.014,mat(LIN,.8,0),res=2))
bpy.context.view_layer.update(); link(bpy.data.objects.new('seams',join(bm)))
def sq(n):
    r=(n-1)//4; c=(n-1)%4; x=7-(c*2+(0 if r%2==0 else 1)) if 0 else (c*2+(0 if r%2 else 1)); return (x-3.5,r-3.5)
B={}
for n in range(1,33):
    v=S['b'][n]
    if v: B[n]=dict(o=button(RED if v>0 else LIN,LIN if v>0 else NAVY,abs(v)==2),p=sq(n),n=n,v=v,dead=None,path=[(0,sq(n))])
# ---- timing: gift, take, then the five hops
G=.55; T1=G+.42; T2=1.55; T3=T2+.5; H=2.55; HD=.46; LAND=[H+HD*(k+1) for k in range(5)]; DUR=LAND[-1]+1.5
mv=S['mv']; a=B[mv[0]['path'][0]]; hits=[]
a['go']=[(G,T1,mv[0]['path'],.3)]
b=B[mv[1]['path'][0]]; b['go']=[(T2,T3,mv[1]['path'],.9)]; B[26]['dead']=T3-.12
P5=mv[2]['path']; h=B.get(P5[0]) or a; h['go']=h.get('go',[])+[(H+HD*k,H+HD*(k+1),P5[k:k+2],1.15) for k in range(5)]
for k,c in enumerate(mv[2]['caps']):
    q=B.get(c) or (b if mv[1]['path'][1]==c else None); q['dead']=H+HD*(k+.93)
STI=[]
for k in range(5):
    for o,f in stitch(sq(P5[k]),sq(P5[k+1]),.03,7,MUS,.05): STI.append((o,H+HD*(k+f)))
order=[sq(x) for x in P5]
def hopper(t):
    x,y=h['p'] if h is not a else sq(27); z=0
    for (t0,t1,p,ht) in h['go']:
        u=seg(t,t0,t1)
        if t>=t0: A,C=sq(p[0]),sq(p[1]); x,y=A[0]+(C[0]-A[0])*u,A[1]+(C[1]-A[1])*u; z=ht*4*u*(1-u)
    return x,y,z
x0,y0=order[0]
CAM=[(0,[1.5,-.9,.95, .75,1.6,.2, 42,2.4]),(1.2,[2.7,-1.5,1.7, 1.2,2.0,.1, 36,2.6]),(2.4,[3.1,-1.9,2.5, .9,2.0,.1, 36,2.6])]
for k in range(5):
    p=order[k+1]; q=order[k]; m=((p[0]+q[0])/2,(p[1]+q[1])/2); CAM.append((H+HD*(k+.5),[0,0,0, 0,0,0, 36,2.6]))
def seek(t):
    hx,hy,hz=hopper(t)
    # chase: a soft average of where the hopper has been and will be
    ws=[(hopper(t+d/10),math.exp(-(d/4.5)**2)) for d in range(-10,11)]; W=sum(w for _,w in ws); ax=sum(p[0]*w for p,w in ws)/W; ay=sum(p[1]*w for p,w in ws)/W
    c=seg(t,1.9,2.7); c=sm(c); e=sm(seg(t,LAND[-1]-.1,LAND[-1]+1.1))
    v=spline(CAM[:3],min(t,2.4)); an=-1.25+.42*(t-2.4); R=4.3; ch=[ax+R*math.cos(an),ay+R*math.sin(an),2.2, ax,ay,.35, 38,2.6]
    v=[p+(q-p)*c for p,q in zip(v,ch)]; top=[1.2,-9.4,8.6, .0,.0,.0, 38,6]; v=[p+(q-p)*e for p,q in zip(v,top)]
    sh=sum(.06*math.sin((t-l)*60)*(1-(t-l)/.3)**2 for l in LAND+[T3,T1] if 0<t-l<.3)
    cam((v[0],v[1],v[2]+sh),v[3:6],v[6],v[7],focus=(hx,hy,.2) if t>2.2 else None)
    for n,b_ in B.items():
        x,y=b_['p']; z=0; sq_=0; rx=ry=0; rz=n*1.1
        for (t0,t1,p,ht) in b_.get('go',[]):
            if t<t0: continue
            u=seg(t,t0,t1); A,C=sq(p[0]),sq(p[1]); x,y=A[0]+(C[0]-A[0])*u,A[1]+(C[1]-A[1])*u; z=ht*4*u*(1-u)
            if 0<u<1 and ht>.5: ang=2*math.pi*sm(u); dx,dy=C[0]-A[0],C[1]-A[1]; L=math.hypot(dx,dy); rx,ry=-dy/L*ang,dx/L*ang; rz=0 if b_ is h else rz*(1-u)
            w=t-t1
            sq_=.3*math.exp(-w*12)*math.cos(w*30) if 0<w<.4 else 0
        if b_['dead'] and t>b_['dead']:
            w=t-b_['dead']; r=(n*5%9)/9; A=r*6.28; x+=math.cos(A)*5*w; y+=math.sin(A)*5*w; z=8*w-9*w*w; rx=w*14; ry=w*(6-9*r)
            if z<-1: sq_=.9999
        k=max(.0001,1-sq_) ; o=b_['o']; g=.0001 if sq_>.99 else 1
        # near misses: neighbours jump a little when the hopper lands
        for l,p in zip(LAND,order[1:]):
            w=t-l; d=math.hypot(x-p[0],y-p[1])
            if 0<w<.25 and .1<d<4 and not b_['dead'] and b_ is not h: z+=.22*math.sin(math.pi*w/.25)/(1+d*.5)
        o.location=(x,y,z+.005); o.scale=(g*(1+sq_*.5),g*(1+sq_*.5),k if g==1 else g); q=Euler((rx,ry,0)).to_quaternion()@Euler((0,0,rz)).to_quaternion()
        o.rotation_mode='QUATERNION'
        if o.get('q') is not None and sum(i*j for i,j in zip(q,o['q']))<0: q=-q
        o['q']=tuple(q); o.rotation_quaternion=q
    for o,t0 in STI: k=max(.0001,back(seg(t,t0,t0+.14),2)); o.scale=(1,1,k) if k>.01 else (.0001,)*3
json.dump(dict(gift=T1,take=T3,land=LAND,end=DUR),open(D+'/hop.times.json','w'))
go('hop',seek,[b_['o'] for b_ in B.values()]+[o for o,_ in STI],DUR)
