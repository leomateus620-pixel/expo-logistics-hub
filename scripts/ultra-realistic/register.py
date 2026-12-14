"""Cross-register the two INPE 2 m pans to Sentinel. No adjustment of the fair,
road axes, building positions or height fields. Includes held-out checkpoints.
"""
import csv
import json
from pathlib import Path
from copy import copy

import numpy as np
from scipy import ndimage, signal

from geo import ORIGIN, Raster, core_edge, geographic, smooth, utm
from inpe import DATES

# UTM offsets in m, added to query coordinates when reading the WPM plate.
UTM = utm(32721)
CENTER = UTM.transform(*ORIGIN)
MIN_CORR = .38


def bandpass(data, sigma):
    # Normalize local contrast to avoid locking onto a single superbright roof.
    log = np.log(np.maximum(1, data))
    contrast = log-ndimage.gaussian_filter(log,sigma)
    return contrast/np.maximum(.045,ndimage.gaussian_filter(np.abs(contrast),sigma*1.3))


def registration(plate, target, scl):
    """Masked zero-mean normalized cross-correlation on independent 560 m chips.
    Search ±70 m at 2 m intervals. Fit a parabola only inside the search box.
    A threshold and fixed checkerboard split precede any displacement estimate.
    """
    def vertex(row):
        if len(row)!=3:
            return 0
        return .5*(row[0]-row[2])/(row[0]+row[2]-2*row[1]+1e-8)

    def correlate(a,b):
        sparse = np.zeros((281,281))
        sparse[::5,::5] = b
        return signal.fftconvolve(a,sparse[::-1,::-1],mode='valid')

    rows = []
    for north in range(-3000,3001,600):
        for east in range(-3000,3001,600):
            e, n = [round((v+d)/10)*10+5 for v,d in zip(CENTER,(east,north))]
            if not (plate.inside(e+355,n+355) and plate.inside(e-355,n-355)):
                continue
            off = 2*np.arange(-175,176)
            pan = plate.sample(*np.meshgrid(e+off,n-off))
            if np.mean(pan<1)>.005:
                continue
            off = np.arange(-280,281,10)
            xy = np.meshgrid(e+off,n-off)
            good = np.isin(scl.sample(*xy,order=0),[4,5,6])
            if good.mean()<.98:
                continue
            a = bandpass(ndimage.gaussian_filter(pan,2.5),23.)
            b = bandpass(target.sample(*xy),4.8)
            b = (b-b[good].mean())*good
            energy = correlate(a*a,good)-correlate(a,good)**2/good.sum()
            cc = correlate(a,b)/np.sqrt(np.maximum(1e-6,energy*(b*b).sum()))
            y,x = np.unravel_index(cc.argmax(),cc.shape)
            if x in (0,70) or y in (0,70) or cc[y,x]<MIN_CORR:
                kind = 'discard'
            else:
                kind = 'fit' if (east+north)//600%2 else 'check'
            rows.append((e,n,2*(x-35+vertex(cc[y,x-1:x+2])),
                         2*(35-y-vertex(cc[y-1:y+2,x])),cc[y,x],kind))
    fit = np.array([r[2:4] for r in rows if r[-1]=='fit'])
    check = np.array([r[2:4] for r in rows if r[-1]=='check'])
    if min(len(fit),len(check))<6:
        raise ValueError('Insufficient WPM controls')
    offset = np.median(fit,axis=0).round(3)
    residual = np.linalg.norm(check-offset,axis=1)
    if np.percentile(residual,95)>8 or np.linalg.norm(offset)>35:
        raise ValueError('WPM registration out of bounds')
    summary = dict(fit=len(fit),check=len(check),discarded=len(rows)-len(fit)-len(check),
                   addEN=offset.tolist(),heldOutMedianP95MaxM=np.percentile(residual,[50,95,100]).round(3).tolist())
    return offset, rows, summary


class Detail:
    """Fine-scale luminance is restricted to the optional 512 px pages.
    Preserve low-frequency BRDF and hue from a single Sentinel-2 acquisition.
    Reject saturation and missing data. Attenuate disagreements between years.
    """
    def __init__(self, raw, evidence):
        target = Raster(raw/'city-B04.npz')
        target.pixels = target.pixels.astype('float32')*.40
        for band,w in [('B03',.32),('B02',.18),('B08',.10)]:
            target.pixels += w*Raster(raw/f'city-{band}.npz').pixels
        scl = Raster(raw/'city-SCL.npz')
        assert target.crs==scl.crs==32721
        self.plates = []
        summary = {}
        with open(evidence/'registro-wpm.csv','w',newline='') as stream:
            w = csv.writer(stream,lineterminator='\n')
            w.writerow(['id','utm21_e','utm21_n','dx','dy','corr','use','residual_m'])
            for name in DATES:
                pan = Raster(raw/(name+'.npz'))
                offset,rows,summary[name] = registration(pan,target,scl)
                for e,n,x,y,cc,kind in rows:
                    delta = np.linalg.norm([x,y]-offset)
                    w.writerow([name,e,n,round(x,3),round(y,3),round(cc,4),kind,round(delta,3)])
                p = pan.pixels.astype('float32')
                ok = ((p>90)&(p<980)).astype('float32')
                log = np.log(np.clip(p,130,600))
                mean = ndimage.gaussian_filter(log,5)
                contrast = np.clip(log-mean,-.25,.41)
                # Preserve real bright planes. Reject the dark tail and
                # suppress very local saturation around metal and concrete.
                weight = ndimage.gaussian_filter(ok,2)*smooth(123,191,p)*(1-smooth(745,984,p))
                # The 2025 scene cuts across the southeast quadrant. Taper
                # towards both the crop and the oblique edge of the swath.
                coverage = copy(pan)
                if np.any(p < 1):
                    distance = ndimage.distance_transform_edt(p >= 1)
                    coverage.pixels = smooth(12,64,distance).astype('float32')
                else:
                    coverage = None
                pan.pixels = (contrast*weight).astype('float32')
                self.plates.append((pan,coverage,*offset))
        self.summary = summary
        (evidence/'registro-wpm.json').write_text(json.dumps(summary,indent=2)+'\n')

    def roof_tones(self,buildings):
        """Bounded luminance transfer for the near 3 km, never an RGB measurement.
        Use a spread of samples across each oriented envelope. A change across
        dates reduces the response, as do very small roofs and swath edges.
        """
        xy = buildings.xy
        near = np.flatnonzero(np.linalg.norm(xy,axis=1)<3060.)
        cos,sin = np.cos(buildings.angle[near,None]),np.sin(buildings.angle[near,None])
        u,v = np.meshgrid([-.29,0.,.29],[-.29,0.,.29])
        u = buildings.w[near,None]*u.reshape(1,-1)
        v = buildings.d[near,None]*v.reshape(1,-1)
        x = xy[near,0,None]+u*cos-v*sin
        z = xy[near,1,None]+u*sin+v*cos
        signal,weight = self.spatial_contrast(x,z)
        core = np.median(signal*weight,axis=1)
        size = smooth(2.6,8,buildings.d[near])
        mask = (1-smooth(2180,3060,np.linalg.norm(xy[near],axis=1)))*(.31+.69*size)
        local = core*mask
        base = buildings.rgb[near].astype(float)
        # A strong, stable bright return is inconsistent with a dark clay roof.
        # Only desaturate over that return. Keep relative hues for dark variants.
        neutral = .86*smooth(.052,.215,local)
        gray = np.mean(base,axis=1,keepdims=True)
        value = base+(gray-base)*neutral[:,None]
        target = np.clip(value*(1+np.clip(local*1.32,-.24,.35)[:,None]),49,231)
        buildings.rgb[near] = np.rint(target).astype(np.uint8)
        return dict(samples=len(near),significant=int(np.sum(abs(local)>.032)),
                    desaturated=int(np.sum(neutral>.43)),p05p50p95=np.percentile(local,[5,50,95]).round(4).tolist())


    def spatial_contrast(self,x,z):
        e,n = UTM.transform(*geographic(x,z))
        bands = []
        for pan,coverage,dx,dy in self.plates:
            east,north = e+dx,n+dy
            margin = np.minimum.reduce([east-pan.l,pan.r-east,north-pan.b,pan.t-north])
            weight = smooth(32,160,margin)
            if coverage is not None:
                weight *= coverage.sample(east,north)
            bands.append((pan.sample(east,north),weight))
        (a,wa),(b,wb) = bands
        # Disagreement in sign is more likely a temporary structure,
        # roof replacement or seasonal change. Limit sharpening accordingly.
        agree = 1-.71*smooth(.04,.33,np.abs(a-b))
        contrast = a+((a*.41+b*.59)*agree-a)*wb
        return contrast,wa*smooth(3,28,core_edge(x,z))

    def combine(self,x,z,rgb,ndvi):
        contrast,weight = self.spatial_contrast(x,z)
        amount = weight*smooth(-.14,.055,ndvi)
        # Suppress 10 m bloom across driveways. Isolate the boundary of
        # light materials with the registered 2 m luminance gradient.
        gray = rgb[...,0]*.32+rgb[...,1]*.56+rgb[...,2]*.12
        built = (1-smooth(.28,.53,ndvi))*smooth(92,158,gray)
        light = np.maximum(gray-132,0)
        midtones = rgb*(1-(built*light*.71*amount/np.maximum(1,gray))[...,None])
        gain = 1.19+1.04*built-.39*smooth(.51,.91,ndvi)
        return np.clip(midtones*(1+(contrast*amount*gain)[...,None]),24,224).astype(np.uint8)


if __name__=='__main__':
    import sys
    print(Detail(Path(sys.argv[1]),Path(sys.argv[2])).summary)
