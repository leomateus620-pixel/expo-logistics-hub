"""External checks for the urban silhouette. None of these cells enter the mesh.
Two GHSL products share source data. They do not constitute two ground surveys.
"""
import json
from pathlib import Path
import sys
from zipfile import ZipFile

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.windows import Window
import requests
import shapely as sh

from urban import FULL_RADIUS

from geo import AXES, ORIGIN, geographic, local

MOLL = Transformer.from_crs(4326,'ESRI:54009',always_xy=True)
CENTER = MOLL.transform(*ORIGIN)
SOURCE = 'https://jeodpp.jrc.ec.europa.eu/ftp/jrc-opendata/GHSL/GHS_BUILT_H_GLOBE_R2023A/'
TILE = 'R13_C13'


def ghsl(root, key):
    var = f'GHS_BUILT_H_{key}_E2018_GLOBE_R2023A_54009_100'
    path = root/(key+'.npz')
    if path.is_file():
        return
    url = f'{SOURCE}{var}/V1-0/tiles/{var}_V1_0_{TILE}.zip'
    archive = root/f'{key}.zip'
    if not archive.is_file():
        with requests.get(url,stream=True,timeout=(20,90)) as r:
            r.raise_for_status()
            temp = archive.with_suffix('.partial')
            with temp.open('wb') as stream:
                for block in r.iter_content(65536):
                    stream.write(block)
            temp.rename(archive)
    with ZipFile(archive) as z:
        name = next(n for n in z.namelist() if n.endswith('.tif'))
    assert key in name
    with rasterio.open('/vsizip/'+str(archive.resolve())+'/'+name) as ds:
        i,j = ds.index(*CENTER)
        assert ds.res==(100,100) and ds.crs.to_authority()==('ESRI','54009')
        w = Window(j-200,i-200,400,400).intersection(Window(0,0,ds.width,ds.height))
        cells = ds.read(1,window=w,masked=True).filled(np.nan)
        np.savez_compressed(path,data=cells,bounds=ds.window_bounds(w),url=url,crs=54009)


def samples(root,buildings):
    with np.load(root/'ANBH.npz') as net, np.load(root/'AGBH.npz') as gross:
        assert np.array_equal(net['bounds'],gross['bounds'])
        paired = net['data'],gross['data']
        left,_,_,top = net['bounds']
    relevant = np.hypot(*buildings.xy.T)<=FULL_RADIUS
    geometries = buildings.geoms[relevant]

    def transform(p):
        return np.column_stack(MOLL.transform(*geographic(*p.T)))

    polygons = sh.transform(geometries,transform)
    centre = sh.get_coordinates(sh.centroid(polygons))
    grid = np.floor((centre-[left,top])/[100,-100]).astype(int)
    g = np.arange(-2,3)
    shifts = np.stack(np.meshgrid(g,g),axis=-1).reshape(-1,2)
    indices = np.unique((grid[:,None]+shifts).reshape(-1,2),axis=0)
    assert indices.min()>=0 and np.all(indices.max(axis=0)<np.array(paired[0].shape)[::-1])
    x,y = indices.T
    en = np.array([left,top])+indices*[100,-100]
    cells = sh.box(en[:,0],en[:,1]-100,en[:,0]+100,en[:,1])
    i,j = sh.STRtree(polygons).query(cells,predicate='intersects')
    overlap = sh.area(sh.intersection(cells[i],polygons[j]))
    model = (buildings.height-buildings.rise*.5)[relevant]
    area = np.bincount(i,weights=overlap,minlength=len(cells))
    volume = np.bincount(i,weights=overlap*model[j],minlength=len(cells))
    # Compare gross volume and area-weighted height only on significantly
    # occupied cells in both releases, before inspecting disagreement.
    net,gross = (r[y,x] for r in paired)
    lon,lat = MOLL.transform(en[:,0]+50,en[:,1]-50,direction='INVERSE')
    x,z = local(lon,lat)
    dist = np.hypot(x,z)
    east,north = AXES@[x,z]
    az = np.degrees(np.arctan2(east,north))%360
    matched = (net>=1)&(net<150)&(gross>=net*.05)&(gross<150)&(area>=500)&(area<=10000)
    avg = np.divide(volume,area,out=np.zeros_like(volume),where=area>0)
    return dist,az,matched,net,gross,area,avg,volume


def report(root,buildings):
    dist,az,matched,net,gross,area,avg,volume = samples(root,buildings)

    def comparison(residual):
        if not len(residual):
            return None
        return dict(bias=round(float(np.median(residual)),2),
                    absoluteM=np.percentile(np.abs(residual),[50,95,100]).round(2).tolist())

    def section(mask):
        sel = matched&mask
        return dict(overlap=int(sel.sum()),occupied=int((mask&(area>=500)).sum()),
                    net=comparison(avg[sel]-net[sel]),gross=comparison(volume[sel]/10000-gross[sel]))
    return dict(inside=section(dist<=15000),full=section(dist<=FULL_RADIUS),
                rings=[dict(radius=[a,b],angles=[
                    section((dist>=a)&(dist<b)&(np.floor((az+15)%360/30)==i)) for i in range(12)])
                    for a,b in [(0,800),(800,5000),(5000,15000),(15000,FULL_RADIUS)]])


if __name__=='__main__':
    from terrain import Terrain,Mosaic
    from urban import Buildings, Roads
    root = Path(sys.argv[1])
    for series in ['AGBH','ANBH']:
        ghsl(root,series)
    b = Buildings(root,Terrain(root),Mosaic(root),Roads(root))
    result = report(root,b)
    print(result['inside'])
    Path(sys.argv[2]).write_text(json.dumps(result,indent=2)+'\n')
