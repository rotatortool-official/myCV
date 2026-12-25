# Builds terrain.bin: smoothed height grid around Kriva Palanka from open terrain tiles.
import sys, math, urllib.request, io, os, struct
from PIL import Image
import numpy as np
out=sys.argv[1]; cache=sys.argv[2]
W,E,S,N=21.90,22.80,41.93,42.43; Z=11
def tx(lon): return (lon+180)/360*2**Z
def ty(lat):
    r=math.radians(lat); return (1-math.asinh(math.tan(r))/math.pi)/2*2**Z
x0,x1=int(tx(W)),int(tx(E)); y0,y1=int(ty(N)),int(ty(S))
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
for x in range(x0,x1+1):
  for y in range(y0,y1+1):
    f=f'{cache}/{Z}_{x}_{y}.png'
    if not os.path.exists(f):
        open(f,'wb').write(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png').read())
    a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
px=lambda lon:(tx(lon)-x0)*256
py=lambda lat:(ty(lat)-y0)*256
crop=Image.fromarray(M).crop((int(px(W)),int(py(N)),int(px(E)),int(py(S))))
gw=380; gh=round(gw*crop.height/crop.width)
g=np.asarray(crop.resize((gw,gh),Image.LANCZOS))
def at(lon,lat,r=2):
    i=int((py(lat)-py(N))/(py(S)-py(N))*gh); j=int((px(lon)-px(W))/(px(E)-px(W))*gw)
    return g[max(0,i-r):i+r+1,max(0,j-r):j+r+1].max(), (j/gw,i/gh)
print('grid',gw,gh,'range',g.min(),g.max(),'Palanka',at(22.3317,42.2019,0),'Ruen',at(22.5169,42.1586))
q=np.round(g/2).astype(np.int32)
b=bytearray(struct.pack('<HH4f',gw,gh,W,E,S,N)); esc=0
for i in range(gh):
  for j in range(gw):
    l=q[i,j-1] if j else (q[i-1,j] if i else 0); u=q[i-1,j] if i else l; ul=q[i-1,j-1] if i and j else (u if j==0 else l)
    p=int(l+u-ul) if i and j else int(l); d=int(q[i,j])-p
    if -127<=d<=127: b.append(d&255)
    else: b.append(128); b+=struct.pack('<h',int(q[i,j])); esc+=1
open(out,'wb').write(b); print(len(b),'bytes, escapes',esc)
