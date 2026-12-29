"""Builds assets/dem.bin (Int16 metres, lon/lat grid) from the open AWS Terrain Tiles."""
import sys,math,subprocess,json,concurrent.futures as cf
import numpy as np
from PIL import Image
W,E,S,N=7.9,15.75,40.7,46.2; Z=8; tmp=sys.argv[1]
tx=lambda lon:(lon+180)/360*2**Z
ty=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**Z
x0,x1,y0,y1=int(tx(W)),int(tx(E)),int(ty(N)),int(ty(S))
def get(p):
    x,y=p;f=f'{tmp}/{x}_{y}.png'
    subprocess.run(['curl','-sSf','--retry','3','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'],check=True)
    a=np.asarray(Image.open(f).convert('RGB')).astype(float);return p,a[...,0]*256+a[...,1]+a[...,2]/256-32768
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256))
with cf.ThreadPoolExecutor(6) as ex:
    for (x,y),a in ex.map(get,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]): M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a
w,h=1000,970; g=np.zeros((h,w))
for j in range(h):
    v=(ty(N-(j+.5)/h*(N-S))-y0)*256
    for i in range(w): g[j,i]=M[int(v),int((tx(W+(i+.5)/w*(E-W))-x0)*256)]
np.clip(g,0,None).round().astype('<i2').tofile('assets/dem.bin'); json.dump(dict(W=W,E=E,S=S,N=N,w=w,h=h),open('assets/dem.json','w'))
at=lambda lon,lat:g[max(0,int((N-lat)/(N-S)*h)-6):int((N-lat)/(N-S)*h)+7,max(0,int((lon-W)/(E-W)*w)-6):int((lon-W)/(E-W)*w)+7].max()
for n,lo,la,ref in [('Gran Sasso',13.565,42.469,2912),('Monte Cimone',10.70,44.194,2165),('Monte Vettore',13.275,42.824,2476),('San Marino Titano',12.452,43.93,739),('Rom',12.49,41.89,'niedrig'),('Ravenna',12.2,44.42,'niedrig')]: print(n,round(at(lo,la)),'m, Soll',ref)
