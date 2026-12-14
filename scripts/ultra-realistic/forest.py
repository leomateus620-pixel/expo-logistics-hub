"""CHMv2 / WRI & Meta. Windowed 1/2/4x samples, in metres above ground.
Keep dates by source footprint. These are predictions, not inventoried trees.
"""
import math

import numpy as np
import requests

from geo import AXES, Raster, geographic, utm

BUCKET = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v2/global/dinov3_global_chm_v2_ml3'
SCOPE = [(334.2,29000,50100),(291.9,31500,53900)]


def xyz(lon,lat):
    return int((lon+180)/360*1024), int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)*512)


def quad(x,y):
    return ''.join(str((x>>i&1)+2*(y>>i&1)) for i in range(9,-1,-1))


def optical(azimuth,along,across):
    angle = math.radians(azimuth)
    u,v = np.array([math.sin(angle),math.cos(angle)])@AXES
    return along*u-across*v, along*v+across*u


def windows():
    for region,extent,factor in [('central',2450,1),('outer',12400,4)]:
        boundary = np.array([-extent,extent])
        yield region, factor, geographic(boundary,0), geographic(0,boundary)
    for i,(angle,start,end) in enumerate([*SCOPE,(291.9,24000,31800)]):
        # A narrow corridor along the particular line of sight, including
        # both shores. Its enclosing rectangle is sampled at 2x resolution.
        along = np.array([start,end])
        yield f'bank{i}',2,geographic(*optical(angle,along,-1040)),geographic(*optical(angle,along,1040))


def crops():
    for name,factor,a,b in windows():
        lon,lat = np.hstack([a,b])
        x0,y0 = xyz(min(lon),max(lat))
        x1,y1 = xyz(max(lon),min(lat))
        e,n = utm(3857).transform(lon,lat)
        bounds = (e.min(),n.min(),e.max(),n.max())
        for x in range(x0,x1+1):
            for y in range(y0,y1+1):
                yield name,quad(x,y),factor,bounds


def sources():
    for name,key,factor,bounds in crops():
        yield f'forest-{name}-{key}',f'{BUCKET}/chm/{key}.tif',factor,bounds


def metadata(raw):
    for k in sorted({key for _,key,_,_ in crops()}):
        path = raw / f'forest-{k}.geojson'
        if not path.exists():
            response=requests.get(f'{BUCKET}/metadata/{k}.geojson',timeout=120)
            response.raise_for_status()
            assert response.json()['features']
            path.write_bytes(response.content)


class Canopy:
    def __init__(self,raw,zone):
        self.maps = [Raster(path) for path in sorted(raw.glob(f'forest-{zone}-*.npz'))]
        assert self.maps

    def sample(self,x,z,strict=True):
        lon,lat = geographic(x,z)
        e,n = utm(3857).transform(lon,lat)
        h = np.full(np.shape(e),np.nan,np.float32)
        for image in self.maps:
            ok = image.inside(e,n)
            if np.any(ok):
                h[ok] = image.sample(e[ok],n[ok])
        if strict:
            assert np.isfinite(h).all()
        return h

    def peaks(self,points,reach,strict=True):
        """Prominent crown per stratified cell. Keep the sampled position.
        Atoms never migrate with the camera or with the level of detail.
        """
        offsets = np.array([[0,0],[1,-.38],[-1,.38],[.38,1],[-.38,-1]]) * reach
        xx,zz = np.moveaxis(points[:,None,:]+offsets,2,0)
        heights = self.sample(xx,zz,strict)
        choice = np.nan_to_num(heights).argmax(axis=1)
        return points+offsets[choice],heights[np.arange(len(choice)),choice]

    def exposed(self,points,top,strict=True):
        """Approximate the unresolved canopy already present in the DSM.

        A morphological opening suppresses narrow peaks. For an uninterrupted
        stand the DSM can still include a canopy baseline. Retain only the
        increment over the lower envelope within a 60 m neighbourhood.
        """
        phase = np.arange(8)*np.pi/4
        directions = np.column_stack([np.cos(phase),np.sin(phase)])
        xx,zz = np.moveaxis(points[:,None,:]+directions*30,2,0)
        base = np.sort(np.nan_to_num(self.sample(xx,zz,strict)),axis=1)[:,1]
        return np.maximum(2.8,top-np.minimum(top,base))


class BankCanopy(Canopy):
    def __init__(self,raw,station):
        super().__init__(raw,f'bank{station}')
        if station==1:
            self.maps += Canopy(raw,'bank2').maps


def evidence(raw):
    # Source dates vary within the same tile. Sample the mosaic footprints
    # supplied with CHMv2, preserving gaps instead of assigning a single year.
    import json
    import shapely as sh
    from collections import Counter
    cuts = {}
    grid = np.arange(-10600,10601,150.)
    x,z = np.meshgrid(grid,grid)
    ok = np.hypot(x,z)<10600
    cuts['city'] = np.column_stack(geographic(x[ok],z[ok]))
    cuts['park'] = np.array([geographic(0.,0.)])
    for i,(angle,_,_) in enumerate(SCOPE):
        along,across = np.meshgrid(np.arange(24000,51601,100.),np.arange(-900,901,100.))
        cuts[f'bank{i}'] = np.column_stack(geographic(*optical(angle,along.flatten(),across.flatten())))
    result = {zone:np.full(len(p),'unavailable',dtype=object) for zone,p in cuts.items()}
    for k in sorted({key for _,key,_,_ in crops()}):
        features = json.loads((raw/f'forest-{k}.geojson').read_bytes())['features']
        for feature in features:
            date = feature['properties']['acq_date']
            polygon = sh.geometry.shape(feature['geometry'])
            sh.prepare(polygon)
            for zone,p in cuts.items():
                hit = sh.contains_xy(polygon,*p.T)
                result[zone][hit] = date
    return {zone:dict(sorted(Counter(dates).items())) for zone,dates in result.items()}
