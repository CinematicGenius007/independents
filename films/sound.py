import numpy as np,json,sys,wave
from scipy.signal import butter,sosfilt,fftconvolve
SR=48000; n=sys.argv[1]; Q=json.load(open(n+'.cues.json')); T=Q['total']; at=Q['at']; L=int((T+.1)*SR); rng=np.random.default_rng(3)
bus={k:np.zeros((L,2)) for k in ('mus','bass','drm','sfx')}
def put(b,t,x,g=1,p=0):
    i=int(t*SR); 
    if i<0 or i>=L: return
    x=x[:L-i]; bus[b][i:i+len(x),0]+=x*g*np.cos((p+1)*np.pi/4)*1.41; bus[b][i:i+len(x),1]+=x*g*np.sin((p+1)*np.pi/4)*1.41
tm=lambda d:np.arange(int(d*SR))/SR
def flt(x,f,k): return sosfilt(butter(2,f,k,fs=SR,output='sos'),x)
hz=lambda m:440*2**((m-69)/12)
def kick(): t=tm(.32); return np.tanh(2.2*np.sin(2*np.pi*(46*t+ 16*(1-np.exp(-t*32))/3.2))*np.exp(-t*11))+.25*flt(rng.normal(size=len(t)),3000,'high')*np.exp(-t*260)
def clap(): t=tm(.25); e=sum(np.where(t>=d,np.exp(-(t-d)*(200 if d<.02 else 24)),0) for d in (0,.009,.018,.027)); return flt(rng.normal(size=len(t)),[900,5200],'band')*e*.7
def hat(o=0): t=tm(.22 if o else .05); return flt(rng.normal(size=len(t)),8200,'high')*np.exp(-t*(18 if o else 95))*.5
def shake(): t=tm(.07); return flt(rng.normal(size=len(t)),[5000,9500],'band')*np.sin(np.pi*t/.07)**2*.4
def bass(m,d): t=tm(d); f=hz(m); x=sum(np.sin(2*np.pi*f*k*t)/k*np.exp(-t*k*3.2) for k in range(1,9)); return np.tanh(1.5*x)*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.03)*np.exp(-t*2)*.6
def mar(m,d=.7): t=tm(d); f=hz(m); return (np.sin(2*np.pi*f*t)*np.exp(-t*6)+.45*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*19)+.16*np.sin(2*np.pi*f*9.5*t)*np.exp(-t*45))*np.minimum(1,t/.002)
def stab(ms,d=.3,br=2600):
    t=tm(d+.1); x=np.zeros(len(t))
    for m in ms:
        for de in (-.07,.06): 
            f=hz(m+de); x+=2*((f*t+rng.random())%1)-1
    return flt(x/len(ms)/2,br,'low')*np.minimum(1,t/.004)*np.exp(-t*(3/d))
def whoosh(d=.5): t=tm(d); x=rng.normal(size=len(t)); e=np.sin(np.pi*(t/d)**1.4)**2; a=flt(x,[500,1600],'band'); b=flt(x,[2500,7500],'band'); u=t/d; return (a*(1-u)+b*u)*e*.8
def pop(f=520): t=tm(.09); return np.sin(2*np.pi*(f*t+f*3*t*t))*np.exp(-t*42)*np.minimum(1,t/.002)
def thud(k=1): t=tm(.35); return np.sin(2*np.pi*(70*t+9*(1-np.exp(-t*40))))*np.exp(-t*13)*k+flt(rng.normal(size=len(t)),700,'low')*np.exp(-t*50)*k*1.2
def tick(): t=tm(.05); return (np.sin(2*np.pi*1450*t)+.6*np.sin(2*np.pi*2350*t))*np.exp(-t*120)+flt(rng.normal(size=len(t)),2500,'high')*np.exp(-t*300)*.4
def riser(d): t=tm(d); u=t/d; return (flt(rng.normal(size=len(t)),3000,'high')*u**2*.35+np.sin(2*np.pi*(180*t+260*t*t/d))*u**2*.18)
def boom(): t=tm(1.6); return np.tanh(2*np.sin(2*np.pi*(38*t+20*(1-np.exp(-t*18))/2)))*np.exp(-t*3)+flt(rng.normal(size=len(t)),1800,'low')*np.exp(-t*6)*.5
def slide(m,d): t=tm(d); return np.sin(2*np.pi*(hz(m)*t+hz(m)*.9*t*t/d))*np.sin(np.pi*t/d)*.5
def groove(t0,beats,B,chords,mel,full=True,sw=.12,lead=True):
    """chords: (root, notes) per two beats; mel: 16 steps of scale notes or None."""
    for b in range(beats):
        t=t0+b*B; put('drm',t,kick(),.85); KT.append(t)
        if b%2: put('drm',t,clap(),.55,.05)
        put('drm',t+B/2*(1+sw),hat(b%4==3),.34,.3)
        for s in range(4): put('drm',t+B*s/4+(B/4*sw if s%2 else 0),shake(),.2 if s%2 else .12,-.35)
        r,c=chords[(b//2)%len(chords)]
        for o,l,oc in ((0,.4,0),(.75,.2,12),(1.5,.28,0)) if b%2==0 else ((.5,.3,7),):
            put('bass',t+o*B if b%2==0 else t+o*B,bass(r+oc,l*B*1.6),.62)
        for o in ((.5,) if b%2 else (.5,.75)): put('mus',t+o*B,stab(c,.16),.3,-.2)
        if lead:
            for s in range(4):
                m=mel[(b*4+s)%len(mel)]
                if m: put('mus',t+B*s/4+(B/4*sw if s%2 else 0),mar(m),.42,.25); put('mus',t+B*s/4+.75*B,mar(m,.4),.1,-.6)
KT=[]
def cut(t): put('sfx',t-.3,whoosh(.56),.5,-.3); put('sfx',t-.2,whoosh(.45),.35,.4)
for t,sl in Q['cues']: put('sfx',t,pop(420+(int(t*37)%5)*70),.32,.1)
for c in at[1:]: cut(c)
if n=='chess':
    G=json.load(open('game.times.json')); B=.4815; A,D=G['at'],G['dur']; M=G['mate']
    ch=[(38,[62,65,69,72]),(43,[59,65,69,74]),(36,[60,64,67,71]),(33,[61,64,67,73])]; mel=[81,0,79,77,0,74,0,77, 0,79,0,74,71,0,74,0, 76,0,79,0,83,0,79,76, 0,77,76,0,73,0,69,0]
    for i in range(3): 
        put('sfx',A[i]+D[i],tick(),.5); put('sfx',A[i]+D[i],thud(.5 if i<2 else 1.1),.7)
    put('sfx',A[2],slide(62,D[2]),.35); [put('mus',.2+k*B,mar(m),.4,.2) for k,m in enumerate((74,77)) ]
    sc=[62,64,65,67,69,71,72,74,76,77,79,81,83,84,86]
    for i in range(3,32): put('sfx',A[i]+D[i],tick(),.42,((i*7)%5-2)/4); put('mus',A[i]+D[i],mar(sc[min(14,(i-3)//2)]+(0 if i%2 else 12),.3),.12)
    beats=int((A[32]-.1-2.35)/B); groove(2.35,beats,B,ch,mel); put('sfx',A[32]-1.3,riser(1.3+D[32]),.55)
    put('sfx',M,boom(),1.1); put('mus',M,stab([50,57,62,65,69,76],.9,3800),.9); put('sfx',M+.5,thud(1),.8); put('sfx',M+.48,tick(),.6)
    F=G['flip']
    for k in range(16): put('sfx',F+k*.055,pop(300+k*45),.3,k/8-1)
    put('sfx',F-.05,whoosh(1.2),.5)
    for k,m in enumerate((62,65,69,72,76,77,81,84,88)): put('mus',F+k*B/4,mar(m,1.2),.4,k/5-.8)
    put('mus',F+1.2,stab([62,65,69,72,76],1.2,1800),.5); put('sfx',at[1]-1.0,riser(1.0),.35)
    e=at[3]; groove(at[1],15,B,ch,mel); groove(e+.1,5,B,ch,mel,lead=False)
    for i in range(12): put('mus',e+.44+i*.062,mar(sc[min(14,i+2)],.4),.36,i/6-1); put('sfx',e+.44+i*.062,thud(.5),.35)
    for h in range(1,6): put('sfx',e+.95+1.6*h/6,tick(),.5,h/3-1); put('mus',e+.95+1.6*h/6,mar(sc[4+h*2],.6),.5,h/3-1)
    put('mus',e+.1+5*B,stab([50,57,62,65,69,76],1.4,3400),.9); put('sfx',e+.1+5*B,boom(),.5); put('mus',e+.1+5*B,mar(86,1.2),.4)
else:
    H=json.load(open('hop.times.json')); B=.46
    ch=[(41,[60,64,69,72]),(38,[60,65,69,72]),(43,[58,62,65,70]),(36,[58,64,67,70])]; mel=[77,0,0,81,0,84,0,81, 82,0,81,0,77,0,74,0, 70,0,74,0,77,0,79,77, 76,0,0,79,0,76,72,0]
    for k in range(5): put('drm',.25+k*B,shake(),.5); put('mus',.25+k*B,mar([65,69,72,69,65][k]),.45,.2); put('bass',.25+k*B,bass(41 if k%2==0 else 36,.25),.5)
    put('sfx',.55,slide(60,.42),.3); put('sfx',H['gift'],thud(.7),.8); put('sfx',1.55,slide(67,.5),.35); put('sfx',H['take'],thud(1),.9); put('sfx',H['take'],pop(260),.6)
    for k,t in enumerate(H['land']): put('sfx',t-.46,slide(60+k*3,.44),.3); put('sfx',t,thud(1),.9); put('sfx',t,tick(),.5); put('mus',t,mar([65,69,72,77,81][k],.8),.7); put('mus',t,mar([72,77,81,84,89][k],.8),.4); put('sfx',t-.03,pop(300+k*80),.5,.5)
    for k in range(5): put('drm',2.55+k*B,kick(),.8); put('drm',2.55+(k+.5)*B,clap(),.4); KT.append(2.55+k*B)
    groove(H['land'][-1]+.0,3,B,ch,mel,lead=False); put('mus',H['land'][-1],stab([53,60,65,69,72,77],.9,3600),.7)
    groove(at[1],22,B,ch,mel)
    W=json.load(open('weave.times.json')); pn=[65,67,69,72,74,77,79,81,84,86,89]
    for k,t in enumerate(W): put('mus',at[1]+t+.3,mar(pn[k%11],.35),.16,(k%2)*1.4-.7); put('sfx',at[1]+t,whoosh(.3),.1,(k%2)*1.4-.7)
    e=at[4]; groove(e+.02,6,B,ch,mel,lead=False)
    for i in range(9): put('sfx',e+.42+i*.07,thud(.6),.4,i/4.5-1); put('mus',e+.42+i*.07,mar(pn[i+1],.4),.4,i/4.5-1)
    for k in range(60): t=e+.7+rng.random()**1.5*2.2; put('sfx',t,tick()*(.5+rng.random()),.14,rng.random()*1.6-.8)
    x=e+.02+6*B; put('mus',x,stab([53,60,65,69,72,77],1.3,3400),.9); put('sfx',x,boom(),.45); put('mus',x,mar(89,1.2),.45)
duck=np.ones(L)
for k in KT: i=int(k*SR); m=min(L-i,int(.24*SR)); duck[i:i+m]=np.minimum(duck[i:i+m],.42+.58*(np.arange(m)/(.24*SR))**.8)
ir=rng.normal(size=(int(1.1*SR),2))*np.exp(-np.arange(int(1.1*SR))/SR*5.5)[:,None]; ir/=np.sqrt((ir**2).sum(0))
mus=bus['mus']*duck[:,None]; send=mus*.22+bus['sfx']*.14; wet=np.stack([fftconvolve(send[:,c],ir[:,c])[:L] for c in (0,1)],1)
x=mus+bus['bass']*duck[:,None]*.9+bus['drm']+bus['sfx']+wet; x=np.stack([flt(x[:,c],32,'high') for c in (0,1)],1); x=np.tanh(x/np.percentile(abs(x),99.7)*.95)
f=int(.35*SR); x[-f:]*=np.linspace(1,0,f)[:,None]
w=wave.open(n+'.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x*.9*32767).astype('<i2').tobytes()); print(n,T,round(float(abs(x).max()),2))
