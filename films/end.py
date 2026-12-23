from pieces import *
s=reset('#2B35B8',1.5); DUR=4.2; studio('#2B35B8',0,1.0); area((-6,-9,9),(0,0,1),6,1500); area((9,-6,5),(0,0,1),4,500,'#FFD9B8')
W=mat('#FFFFFF',.25,.5); LT,w=letters('Masterstroke','fam700',3.0,.32,W,-.01,.045); print('TIMES',w)
kn=piece('n',True); P=[(piece(t,c),x,y,k) for k,(t,c,x,y) in enumerate([('q',False,-9.6,-1.0),('p',True,-8.6,-2.2),('b',True,9.3,-1.4),('p',False,8.2,-2.5),('k',True,10.6,.2),('r',False,-10.9,.8)])]
hops=6; pts=[(-12+24*i/200,0,2.3+2.1*abs(math.sin(math.pi*hops*i/200))) for i in range(201)]
tb=tube(pts,.15,mat('#EF5034',.15,.8)); tb.data.bevel_factor_mapping_end='SPLINE'
def seek(t):
    v=spline([(0,[-3,-15,1.4, -1.2,0,1.8, 32,5]),(1.6,[0,-19.5,2.6, 0,0,1.0, 30,6]),(4.2,[.6,-18.9,2.9, 0,0,1.0, 30,6])],t); cam(v[:3],v[3:6],v[6],v[7],focus=(0,-.4,1.2))
    for i,(a,x,q) in enumerate(LT):
        u=t-.12-i*.062; f=min(1,max(0,u/.32)); z=9*(1-f*f); b=u-.32; sq=1
        if b>0: sq=1-.32*math.exp(-b*9)*math.cos(b*26)
        
        for h in range(1,hops):
            w=t-(.95+1.6*h/hops); d=abs(x+q/2-(-12+24*h/hops))
            if w>0 and d<1.6: sq-=.3*(1-d/1.6)*math.exp(-w*8)*math.cos(w*22)
        a.location=(x,0,z+.02); a.scale=(1+(1-sq)*.4,sq,1); a.rotation_euler=(math.pi/2,(.35 if i%2 else -.35)*(1-f),0)
    u=seg(t,.95,2.55); i=min(200,int(u*200)); p=Vector(pts[i]); d=Vector(pts[min(200,i+1)])-p
    kn.location=(p.x,p.y,p.z-.1); kn.scale=(1.9,)*3; kn.rotation_euler=(.35*math.atan2(d.z,d.x) if 0<u<1 else 0,0,-math.pi/2); tb.data.bevel_factor_end=u; tb.scale=(1,)*3 if u>0 else (.0001,)*3
    for o,x,y,k in P:
        e=t-.5-k*.09; f=min(1,max(0,e/.3)); b=e-.3; q=.25*math.exp(-b*9)*math.cos(b*28) if b>0 else 0; bb=(t*2+k*.5)%1; h=.25*math.sin(math.pi*bb/.6) if t>2.7 and bb<.6 else 0
        o.location=(x,y,8*(1-f*f)+h); o.scale=(1.7*(1+q*.5),1.7*(1+q*.5),1.7*(1-q))
go('end',seek,[a for a,*_ in LT]+[o for o,*_ in P]+[kn,tb],DUR,[(tb.data,'bevel_factor_end')])
