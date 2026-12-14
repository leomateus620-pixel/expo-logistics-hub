"""Two narrow, fixed geospatial strips for the optical views. No baked view
directions or camera projections enter a texture. Heights and water are
depth-tested by the live terrain camera.
"""
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
import shapely as sh

from forest import BankCanopy, SCOPE, optical
from horizon import streams
from terrain import Mosaic
from urban import byte_planes

ROWS, WIDTH, START, STEP = 2816, 256, 24000, 10


def strip(angle,mosaic,river):
    parts = []
    for row in range(0,ROWS,128):
        d = START+(np.arange(row,row+128)+.5)*STEP
        across = (np.arange(WIDTH)+.5-WIDTH/2)*STEP
        s,w = np.meshgrid(d,across,indexing='ij')
        x,z = optical(angle,s,w)
        rgb = mosaic.albedo(x,z)[0]
        water = sh.contains_xy(river,x,z)
        # Encode water coverage independently of colour. Nonzero alpha
        # prevents a WebP encoder from dropping the channel's RGB values.
        parts.append(np.dstack([rgb,water.astype(np.uint8)]))
    tile = np.vstack(parts)
    wet = tile[:,:,3]>0
    distance = distance_transform_edt(wet) * STEP
    # Smoothly reduce the open-sky contribution at forested banks. Measure
    # this across the whole strip to avoid seams at 128-row batch edges.
    tile[:,:,3] = np.where(wet,np.rint(32 + 153*np.exp(-distance/110)),255)
    return tile


def stand(raw,station,terrain,mosaic,river):
    # At this angle a 10 m crown spans ~3.7 CSS px. Use a single stand
    # to represent overlapping crowns. No generic trees on cultivated land.
    random = np.random.default_rng(20281234+station)
    angle = SCOPE[station][0]
    stride = 17
    d = np.arange(29100 if station==0 else 24300,49800,stride)
    a = np.arange(-935,936,stride,dtype=float)
    grid = np.column_stack([p.ravel() for p in np.meshgrid(d,a)])
    grid += random.uniform(-.33,.33,grid.shape)*stride
    grid = grid[np.abs(grid[:,1]) < grid[:,0]*.014+280]
    stands = BankCanopy(raw,station)
    grid = np.column_stack(optical(angle,*grid.T))
    grid,h = stands.peaks(grid,3)
    strong = h>=4
    grid,h = grid[strong],h[strong]
    data,c,_,fill = mosaic.sample(*grid.T)
    r,g,b,nir = data.T
    ok = ((nir-r)>.48*(nir+r))&(c!=80)&(~fill)&(~sh.contains_xy(river,*grid.T))
    grid,h = grid[ok],h[ok]
    top = stands.exposed(grid,h)
    radius = np.clip(.42*h+2,3,12)
    # A longitudinal and a transverse coordinate keep metre precision at a
    # 45 km range. Store each centre relative to the station's own origin.
    u,v = optical(angle,1,0)
    d = grid@np.array([u,v])
    side = grid@np.array([-v,u])
    index = np.argsort(d)
    y = terrain.floor(*grid.T)
    assert (np.isfinite(y)).all() and (d-START).max()<32767 and (d-START).min()>0
    assert max(abs(side))<2048 and max(abs(y))<2048
    pos = np.column_stack([(d-START)*2,side*16,y*16])
    buf = np.empty((len(h),8),np.uint8)
    buf[:,:6] = (np.rint(pos).astype(np.int32)&65535).astype('<u2').view(np.uint8)
    buf[:,6] = np.rint(top*4).clip(1,255)
    buf[:,7] = np.rint(radius*8)
    return byte_planes(buf[index].tobytes(),8),dict(angle=angle,instances=len(h),
        predicted=int(strong.sum()),corrected=int(np.sum(top<h)),heightP50=round(float(np.median(h)),2))


def bake_banks(raw,valleys):
    mosaic = Mosaic(raw,['optics','river-21JXK'])
    river = streams(raw)[0]
    sh.prepare(river)
    frames,payload,counts = [],bytearray(),[]
    for i,(angle,_,_) in enumerate(SCOPE):
        frames.append(strip(angle,mosaic,river))
        buf,summary = stand(raw,i,valleys,mosaic,river)
        payload.extend(buf)
        counts.append(summary)
    return Image.fromarray(np.hstack(frames)),bytes(payload),counts
