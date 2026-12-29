"""Makes the two sound files of `labrain`: make_sounds.py <recording of the rain.wav> <folder for the WAV files>. It needs numpy, scipy and ffmpeg.
Then: ffmpeg -i rain.wav -c:a aac -b:a 80k assets/rain.m4a, and the same for nocturne."""
import numpy as np, subprocess, sys, wave
SR=48000; src,out=sys.argv[1:3]
def save(name,x):
    x=np.clip(x,-1,1); w=wave.open(f'{out}/{name}.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
    print(name,len(x)/SR,abs(x).max())
raw=subprocess.run(['ffmpeg','-loglevel','error','-i',src,'-f','f32le','-'],capture_output=True).stdout
x=np.frombuffer(raw,np.float32).reshape(-1,2).astype(float)
cut=lambda a,b:x[int(a*SR):int(b*SR)].copy()
# A loop of 20 s from the calm part, with 2 s of cross-fade at its seam. One second of the loop comes before it.
L,F=20*SR,2*SR
c=cut(52,74); t=np.linspace(0,1,F)[:,None]
loop=c[:L].copy(); loop[:F]=c[:F]*np.sqrt(t)+c[L:L+F]*np.sqrt(1-t)
thunder=cut(21,32.5); n=len(thunder); env=np.interp(np.arange(n)/SR,[0,1.2,9,11.5],[0,1,1,0])[:,None]
gap=np.zeros((SR//2,2))
rain=np.concatenate([loop[-SR:],loop,loop[:SR//4]*np.linspace(1,0,SR//4)[:,None],gap,thunder*env])*4.2
rain=np.tanh(rain)
save('rain',rain)
print('thunder from',(SR+L+SR//4+len(gap))/SR,'seconds',n/SR)
# The piano.
rng=np.random.default_rng(5); BPM=63; beat=60/BPM; bars=16; N=int(round(bars*3*beat*SR)); mix=np.zeros((N+8*SR,2))
def note(at,midi,vel,dur):
    f0=440*2**((midi-69)/12); T=min(7.0,1.5+5.0*2**(-(midi-48)/18)); n=int((min(T*1.3,7.5))*SR); t=np.arange(n)/SR; y=np.zeros(n)
    B=0.00012*2**((midi-60)/10); 
    for k in range(1,15):
        f=k*f0*np.sqrt(1+B*k*k)
        if f>7500: break
        a=abs(np.sin(np.pi*k/8.2))/k**1.05*np.exp(-f/(900+2600*vel))
        d=T/(1+0.35*(k-1)); fast,slow=np.exp(-t*6.9/(d*0.45)),np.exp(-t*6.9/(d*1.5))
        for det,g in((-0.00022,.5),(0.00025,.5)):
            y+=a*g*np.sin(2*np.pi*f*(1+det)*t+rng.uniform(0,6.28))*(0.72*fast+0.28*slow)
    m=int(0.05*SR); knock=rng.normal(size=m); knock=np.convolve(knock,np.ones(40)/40,'same')*np.exp(-np.arange(m)/(0.009*SR)); y[:m]+=knock*0.35*vel
    a=int(0.0035*SR); y[:a]*=np.linspace(0,1,a)
    # The damper: the pedal keeps most of the note.
    r=int((dur*beat+0.9)*SR)
    if r<n: y[r:]*=np.exp(-np.arange(n-r)/(0.35*SR))
    p=np.clip((midi-64)/40,-.6,.6)*0.5+0.5; i=max(0,int(at*beat*SR)); e=min(n,len(mix)-i)
    d=int(0.0004*SR*(p-0.5)*4)
    mix[i:i+e,0]+=y[:e]*vel*np.cos(p*np.pi/2)*1.4; mix[i:i+e,1]+=np.roll(y,d)[:e]*vel*np.sin(p*np.pi/2)*1.4
P=dict(C=0,Db=1,D=2,Eb=3,E=4,F=5,Gb=6,G=7,Ab=8,A=9,Bb=10,B=11)
def m(s): return P[s[:-1]]+12*(int(s[-1])+1)
left=['F2 C3 A3 E4','E2 C3 G3 E4','D2 A2 F3 E4','A2 E3 C4 G4','Bb1 F2 D3 A3','A1 F2 C3 A3','G1 D3 Bb3 F4','C2 G2 F3 Bb3',
 'F2 C3 A3 E4','Db2 G2 E3 A3','D2 A2 F3 C4','C2 F2 Eb3 A3','Bb1 F2 D3 A3','Bb1 F2 Db3 G3','C2 A2 F3 C4','C2 G2 F3 Bb3']
tune=[('A5',2,'C6',1),('G5',3),('F5',1,'E5',1,'A5',1),('E5',3),('D5',1.5,'F5',.5,'A5',1),('C6',2,'A5',1),('Bb5',2,'A5',1),('G5',3),
 ('A5',2,'C6',1),('E6',2,'Db6',1),('D6',2,'A5',1),('C6',1,'A5',1,'G5',1),('F5',2,'D5',1),('Db5',1,'F5',1,'G5',1),('A5',3),('G5',2.5,'E5',.5)]
for b in range(bars):
    v=0.72+0.2*np.sin(np.pi*b/8)**2; ns=[m(k) for k in left[b].split()]
    order=[(0,0),(0.5,1),(1,2),(1.5,3),(2,2),(2.5,1)]
    for at,i in order: note(b*3+at+0.03*(i>0)+rng.normal(0,.008),ns[i],(0.62 if i==0 else 0.36)*v*rng.uniform(.9,1.05),3-at)
    at=0
    for k in range(0,len(tune[b]),2):
        note(b*3+at+0.045+rng.normal(0,.01),m(tune[b][k]),0.8*v*rng.uniform(.93,1.05),tune[b][k+1]); at+=tune[b][k+1]
# The room.
n=int(2.6*SR); ir=rng.normal(size=(n,2))*np.exp(-np.arange(n)/(0.42*SR))[:,None]
from scipy.signal import fftconvolve,butter,sosfilt
ir=sosfilt(butter(2,[180,3800],'band',fs=SR,output='sos'),ir,axis=0); ir/=np.sqrt((ir**2).sum(0))
wet=np.stack([fftconvolve(mix[:,i],ir[:,i])[:len(mix)] for i in(0,1)],1); mix=mix+wet*0.33
# The end rings into the start, so the loop has no seam.
loop=mix[:N].copy(); loop[:len(mix)-N]+=mix[N:]; loop=sosfilt(butter(2,45,'high',fs=SR,output='sos'),np.concatenate([loop,loop]),axis=0)[N:]
loop*=0.5/abs(loop).max()*1.25
song=np.concatenate([loop[-SR:]*np.linspace(0,1,SR)[:,None]**2,loop,loop[:SR//2]*np.linspace(1,0,SR//2)[:,None]])
save('nocturne',np.tanh(song)); print('loop',1.0,1.0+N/SR,'bpm',BPM)
