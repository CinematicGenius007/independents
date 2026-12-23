from pieces import *
from screen import screen
s=reset('#F08BB2',1.25); DUR=3.4; studio('#F08BB2',-3.4,1.0); area((-6,-9,8),(0,0,0),6,900); area((8,-7,4),(0,0,0),4,500,'#FFE9D6')
A=screen('seq/puz/f0000.jpg',9.6,6,102); B=screen('rec/masters/r0002.jpg',7.2,4.5); C=screen('rec/home/r0002.jpg',7.2,4.5)
P=[(piece(t,c),p,k,z) for k,(t,c,p,z) in enumerate([('n',True,(-6.6,-3.2,-1.6),2.3),('q',False,(6.3,-3.6,-2.2),2.0),('p',True,(3.6,-4.6,-2.7),1.6),('r',True,(-8.6,1.5,2.6),1.9),('k',True,(8.6,1.0,1.6),2.0),('b',False,(-3.4,-4.4,-3.1),1.6),('p',False,(1.2,2.8,4.0),1.7)])]
def seek(t):
    v=spline([(0,[-7,-15.5,-1.2, -.6,0,0, 34,6]),(1.5,[-1.6,-18.2,.6, 0,0,.1, 36,7]),(3.4,[3.2,-16.6,1.0, .2,0,.1, 36,7])],t); cam(v[:3],v[3:6],v[6],v[7],focus=(0,-1,0))
    for o,(x,y,z),ry,rz,d,fx in ((A,(-.3,-1,0),0,.0,0,-14),(B,(6.6,2.6,1.7),.05,-.5,.18,16),(C,(-6.8,2.4,1.5),-.05,.5,.3,-18)):
        k=back(seg(t,d,d+.6),1.4); o.location=(x+(1-k)*fx,y,z+.12*math.sin(t*2+d*9)); o.rotation_euler=Euler((math.pi/2-.05,ry+(1-k)*.8,rz+.04*math.sin(t*1.7+d*7)),'XYZ')
    for o,(x,y,z),k,sc in P:
        q=back(seg(t,.25+k*.08,.7+k*.08),2.6); q=max(.0001,q); o.scale=(q*sc,)*3; o.location=(x,y,z+.22*math.sin(t*2.6+k*1.7)); o.rotation_euler=(.28*math.sin(t*1.9+k),.3*math.sin(t*1.5+k*2),t*1.6*(1 if k%2 else -1)+k)
go('app',seek,[A,B,C]+[o for o,*_ in P],DUR)
