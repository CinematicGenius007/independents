from buttons import *
s=reset('#8FC3E8',1.05); DUR=3.0; studio('#2C7F5B',-3.1,.9); area((-8,-9,6),(0,0,0),6,500,'#FFF0DC')
def cloth(tex,w,h,x,y,ph):
    n=26; v=[(-w/2+w*i/n,0,-h*j/n) for j in range(n+1) for i in range(n+1)]; f=[(j*(n+1)+i,j*(n+1)+i+1,(j+1)*(n+1)+i+1,(j+1)*(n+1)+i) for j in range(n) for i in range(n)]
    o=mesh('c',v,f,mat('#ffffff',.85,0,tex=tex,spec=.1,sheen=.2),True,[(i/n,1-j/n) for j in range(n+1) for i in range(n+1)]); o.location=(x,y,0); so=o.modifiers.new('s','SOLIDIFY'); so.thickness=.05; return (o,w,h,n,ph)
def rope(x,y0,z0): return z0-.35*math.sin(x*.42+1)*.6
CL=[];st=[]
def row(y,z,items,x0):
    x=x0
    for tex,w,h in items:
        c=cloth('tex/'+tex,w,h,x+w/2,y,x*1.3+y); c[0].location.z=z; CL.append(c)
        for e in (.22,w-.22):
            p=box(.13,.2,.5,mat(MUS,.5,.2),(x+e,y,z+.05),.03); st.append(p)
        x+=w+.45
    tube([(-40,y,z+.06),(40,y,z+.06)],.035,mat(LIN,.8,0))
row(0,2.6,[('t0.png',3.4,3.7),('quilt.png',4,4),('t3.png',3.2,3.6),('t5.png',3.8,4),('t1.png',3.2,3.6),('t7.png',3.6,3.8)],-7.6)
row(5.5,3.7,[('t2.png',3.6,3.6),('t4.png',3.4,3.8),('t6.png',3.6,3.6),('t8.png',3.6,3.6),('t9.png',3.4,3.6),('t0.png',3.6,3.6),('t3.png',3.4,3.6)],-13)
B=[button(c,h,k) for c,h,k in ((RED,LIN,0),(LIN,NAVY,0),(MUS,NAVY,0),(RED,LIN,1),(PNK,NAVY,0))]
def wave(t):
    for o,w,h,n,ph in CL:
        a=o.data.vertices; co=[]
        for j in range(n+1):
            q=j/n; g=q**1.25
            for i in range(n+1):
                x=-w/2+w*i/n; y=g*(.42*math.sin(x*1.5-t*5+ph)+.3*math.sin(q*3.4-t*4.2+ph)+.35*math.sin(t*2.1+ph)-.55); co+=[x*(1-.03*g),y,-h*q+.16*y*y]
        a.foreach_set('co',co); o.data.update()
def seek(t):
    v=spline([(0,[-8.5,-6.2,-.3, -4.0,0,.9, 32,3.2]),(3.0,[4.6,-9.2,.2, 3.4,0,1.0, 31,3.6])],t); cam(v[:3],v[3:6],v[6],v[7],focus=(v[3],0,v[5])); wave(t)
    for k,o in enumerate(B):
        x=-6.5+k*3.0+t*2.2; b=(t*1.5+k*.37)%1; o.location=(x,-2.6-(k%2)*.9,-3.1+.9+2.6*4*b*(1-b)); o.scale=(1.9,)*3; o.rotation_euler=(math.pi/2+.2*math.sin(t*3+k),x*.5,.3*math.sin(k))
bpy.app.handlers.frame_change_pre.append(lambda sc,*_:wave(sc.frame_current/FPS))
go('line',seek,B,DUR)
