from pieces import *
s=reset('#CDBDEE',.95); C=json.load(open(D+'/chess.json'))
studio('#C3B1E6',-.45)
bord=box(8.7,8.7,.4,mat('#17161F',.3,.4),(0,0,-.24),.08)
blue=mat('#2B35B8',.38,.25); wh=mat('#F6F2FB',.38,.25)
tiles=[]
for i in range(64):
    x,y=i%8,i//8; dark=(x+y)%2==0
    o=box(.985,.985,.12,blue if dark else wh,(x-3.5,y-3.5,-.06),.018,2)
    if not dark:
        o.data.materials.append(blue)
        for q in o.data.polygons:
            if q.normal.z<-.5: q.material_index=1
    tiles.append((o,x,y))
area((-7,-6,11),(0,0,0),6,520); area((9,3,8),(0,0,0),4,260,'#FFE3C9'); area((0,11,6),(0,0,0),7,200,'#E7E0FF')
# ---- when each move lands
AT=[.2,.55,1.0]; t=2.35
for i in range(3,33): AT.append(t); t+= .185 if i<27 else .23 if i<31 else .42
AT[32]=AT[31]+.62; DUR=[.24]*33; DUR[2]=.95; DUR[32]=.3
MATE=AT[32]+DUR[32]; FLIP=MATE+.75; END=FLIP+3.1
def sq(a): return (ord(a[0])-97-3.5,int(a[1])-4.5)
ps=[]
for i,p in enumerate(C['ps']):
    o=piece(p['t'],p['w']); o.rotation_euler=(0,0,0 if p['w'] else math.pi); ps.append((o,p,i))
LN=[];ex=[]
for j,l in enumerate(C['lines']):
    z=.03+.028*j; pts=[(x/100-4,4-y/100,0) for x,y in l['pts']]
    c=tube(pts,.17,mat(l['c'],.16,.8)); c.scale=(1,1,.42); c.location.z=z; g=[]; m=0
    for v in l['grow']: m=max(m,v); g.append(m)
    if l['c']=='#C3B1E6': g[33]=1
    g[33]=1 if g[33]>.9 else g[33]; c.data.bevel_factor_mapping_end='SPLINE'; LN.append((c,g,l)); ex.append((c.data,'bevel_factor_end'))
sunD=lathe(round_cyl(1.5,0,.05,.02),mat('#F5B82E',.3,.3),96); sunD.location=(.5,3.5,.012)
for v in sunD.data.vertices: v.co.y=min(v.co.y,.495)
e=C['lines'][2]['pts'][-1]; puck=lathe(round_cyl(.42,0,.2,.04),mat('#C3B1E6',.16,.8)); hole=lathe(round_cyl(.15,.18,.215,.01),blue)
for o in (puck,hole): o.location=(e[0]/100-4,4-e[1]/100,.02)
CAM=[(0,[4.7,-7.7,.8, 2.0,-2.9,.6, 52, 1.8,0]),(1.0,[4.3,-7.0,.7, 2.2,-3.0,.95, 46,2,0]),(1.5,[4.1,-6.6,.9, 1.95,-2.2,1.62, 38,2.4,0]),(2.05,[3.9,-5.6,1.3, 1.5,-1.4,.6, 44,2.4,0]),(2.8,[5.5,-5.8,3.4, .4,-.3,.2, 38,4,0]),(4.6,[-1.5,-8.4,5.1, -.2,.0,0, 38,5,0]),(6.4,[-6.8,-4.6,4.6, -.2,.8,.1, 40,4.5,0]),(AT[31],[-4.4,-1.4,2.3, -.3,2.8,.45, 40,2.8,0]),(MATE+.25,[-3.2,-.6,1.55, .1,3.5,.6, 42,2.4,0]),(FLIP+.1,[-3.0,-1.6,2.8, .0,2.6,.3, 38,3,0]),(FLIP+1.2,[-3.5,-1.2,20.4, -3.5,.0,0, 40,14,1]),(END,[-3.4,-.9,19.2, -3.4,.0,0, 40,14,1])]
slab=box(7.99,7.99,.1,mat('#2B35B8',.95,0,spec=.05),(0,0,-.3),.01,2)
def seek(t):
    v=spline(CAM,t); sh=0
    for a,k in ((AT[2]+DUR[2],.05),(MATE,.13)):
        u=t-a
        if 0<u<.4: sh+=k*math.sin(u*62)*(1-u/.4)**2
    cam((v[0]+sh*.4,v[1],v[2]+sh),v[3:6],v[6],v[7],up=clamp(v[8]))
    n=-1
    while n<32 and AT[n+1]<=t: n+=1
    for o,p,i in ps:
        j=0
        while j<len(p['pos'])-1 and p['pos'][j+1][0]<=n: j+=1
        x,y=sq(p['pos'][j][1]); z=0; sx=sz=1; rx=ry=0; rz=0 if p['w'] else math.pi; pl=p['pos'][j][0]; tilt=0
        if j>0:
            T0=AT[pl]; T1=T0+DUR[pl]; a=sq(p['pos'][j-1][1]); u=seg(t,T0,T1); d=math.hypot(x-a[0],y-a[1]); k=sm(u); fx,fy=x-a[0],y-a[1]
            x,y=a[0]+fx*k,a[1]+fy*k; big=pl in (2,32); z=4*u*(1-u)*(1.25 if pl==2 else 1.5 if pl==32 else .28+.05*d+(.35 if p['t']=='n' else 0))
            w=t-T1
            if 0<w<.35: q=math.exp(-w*13)*math.cos(w*34)*(.3 if big else .17); sz=1-q; sx=1+q*.6
            if 0<u<1: sz=1+.16*math.sin(math.pi*u); sx=1-.07*math.sin(math.pi*u); tilt=.5*math.sin(2*math.pi*u)*(.75 if big else .5); L=d or 1; rx=-tilt*fy/L*-1; ry=tilt*fx/L
        if p['dead']<99:
            h=AT[p['dead']]+DUR[p['dead']]*.8; w=t-h
            if w>0:
                r=(i*7%11)/11; A=r*6.28; x+=math.cos(A)*7*w; y+=(1.5+math.sin(A)*5)*w*(1 if y>-1 else -1); z=7.5*w-9*w*w; rx=w*(9+4*r); ry=w*(5-9*r)
                if z<-3: sx=sz=.0001
        if p['t']=='k' and not p['w']:
            u=t-MATE-.12
            if u>0: ry=0; rz=math.pi-.58*min(1,u/.38); rx=-1.5*min(1,(u/.38)**2)+(.18*math.exp(-(u-.38)*9)*abs(math.sin((u-.38)*16)) if u>.38 else 0); z=.12*min(1,u/.38)
        dd=math.hypot(x+.5,y-3.5); w=t-FLIP-dd*.085
        if w>0:
            r=(i*5%13)/13; z+=8.5*w-6*w*w; x+=(r-.5)*7*w+x*.9*w; y+=(((i*3)%7)/7-.5)*6*w+y*.5*w; rx+=w*(6*r+3); ry+=w*(8*r-4)
            if w>1.05: sx=sz=.0001
        o.location=(x,y,z); o.scale=(sx,sx,sz); o.rotation_euler=(rx,ry,rz)
    for o,x,y in tiles:
        w=seg(t,FLIP+math.hypot(x-3,y-7)*.085,FLIP+math.hypot(x-3,y-7)*.085+.5); o.rotation_euler=(math.pi*io(w),0,0) if (x+y)%2 else (0,0,0); o.location.z=-.06+(1.0*math.sin(math.pi*w) if (x+y)%2 else .25*math.sin(math.pi*w))
    for c,g,l in LN:
        k=0 if n<0 else g[n]+(g[n+1]-g[n])*sm(seg(t,AT[n],AT[n]+DUR[n])); k=k if k>.004 else 0
        c.data.bevel_factor_end=k; c.scale=(1,1,.42) if k>0 else (0.0001,)*3
        c.location.z=.03+.03*LN.index((c,g,l))
    slab.location.z=-.13+.088*sm(seg(t,FLIP+1.15,FLIP+1.5))
    a=max(.0001,back(seg(t,FLIP+.75,FLIP+1.2))); sunD.scale=(a,a,1 if a>.01 else .0001)
    a=max(.0001,back(seg(t,FLIP+.95,FLIP+1.3),3)); puck.scale=(a,a,a); hole.scale=(a,a,a)
print('TIMES',json.dumps(dict(at=AT,dur=DUR,mate=MATE,flip=FLIP,end=END)))
json.dump(dict(at=AT,dur=DUR,mate=MATE,flip=FLIP,end=END),open(D+'/game.times.json','w'))
go('game',seek,[o for o,_,_ in ps]+[o for o,_,_ in tiles]+[c for c,_,_ in LN]+[sunD,puck,hole,slab],END,ex)
