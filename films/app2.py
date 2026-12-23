from buttons import *
from screen import screen
s=reset('#E5A62B',1.05); DUR=4.0; studio('#E5A62B',-3.4,1.0); area((-6,-9,8),(0,0,0),6,700); area((8,-7,4),(0,0,0),4,300,'#FFE9D6')
A=screen('seq/shot/f0000.jpg',9.6,6,138,NAVY); B=screen('rec/ends/r0002.jpg',7.2,4.5,0,NAVY); C=screen('rec/khome/r0002.jpg',7.2,4.5,0,NAVY)
P=[(button(c,h,k_),p,k,z) for k,(c,h,k_,p,z) in enumerate([(RED,LIN,1,(-6.5,-3.0,-1.4),2.6),(LIN,NAVY,0,(6.2,-3.6,-1.7),2.6),(PNK,NAVY,0,(3.6,-4.4,-2.6),1.8),(SKY,NAVY,0,(-8.6,1.5,3.8),2.8),(LIN,NAVY,1,(8.4,1.0,3.9),2.6),(RED,LIN,0,(-3.6,-4.2,-2.6),2.0),(GRN,LIN,0,(1.2,2.8,4.3),2.2)])]
def seek(t):
    v=spline([(0,[7,-15.5,-1.2, .6,0,0, 34,6]),(1.6,[1.6,-18.2,.6, 0,0,.1, 36,7]),(4.0,[-3.0,-16.4,1.0, -.2,0,.1, 36,7])],t); cam(v[:3],v[3:6],v[6],v[7],focus=(0,-1,0))
    for o,(x,y,z),ry,rz,d,fx in ((A,(.3,-1,0),0,.0,0,14),(B,(6.7,2.6,1.7),.05,-.5,.3,16),(C,(-6.8,2.4,1.5),-.05,.5,.18,-18)):
        k=back(seg(t,d,d+.6),1.4); o.location=(x+(1-k)*fx,y,z+.12*math.sin(t*2+d*9)); o.rotation_euler=Euler((math.pi/2-.05,ry-(1-k)*.8,rz+.04*math.sin(t*1.7+d*7)),'XYZ')
    for o,(x,y,z),k,sc in P:
        q=max(.0001,back(seg(t,.25+k*.08,.7+k*.08),2.6)); o.scale=(q*sc,)*3; o.location=(x,y,z+.22*math.sin(t*2.6+k*1.7)); o.rotation_euler=(1.25+.4*math.sin(t*1.9+k),.45*math.sin(t*1.5+k*2),t*1.4*(1 if k%2 else -1)+k)
go('app2',seek,[A,B,C]+[o for o,*_ in P],DUR)
