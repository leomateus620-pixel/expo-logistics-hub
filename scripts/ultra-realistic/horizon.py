"""Georeferenced, non-interactive city directions and the Uruguay border.
The inset is an orthophoto crop of the same overpass as the main map. It
does not replace the depth-tested river or assert visibility through a ridge.
"""
import csv
import json
import math

import numpy as np
import shapely as sh
from PIL import Image
from rasterio import Affine
from rasterio.features import rasterize
from scipy.ndimage import distance_transform_edt
from shapely.ops import split

from geo import AXES, TILES, geographic, local
from terrain import Mosaic
from urban import query, project

DISK = sh.Point(0,0).buffer(70000,quad_segs=1024)
DETAIL = ['river-21JYK','river-21JXK']
# Across the asset, columns point along +Z and rows along -X.
STEP, COLS, ROWS = 34,4096,1024
TOP, LEFT = 54000,-COLS*STEP//2


def bearing(x,z):
    east,north = AXES@[x,z]
    return math.degrees(math.atan2(east,north))%360


def direction(deg):
    return np.array([math.sin(math.radians(deg)),math.cos(math.radians(deg))])@AXES


def features(raw,layer):
    return json.loads((raw/(layer+'.json')).read_bytes())['features']


def cities(raw,terrain):
    # IBGE is an independent check on OSM's populated places and the
    # municipal seats in the radius. Never label a polygon centroid a city.
    comparison = {}
    for layer in ['BC100_RS_2021_Cidade_P','BC250_2025_lml_cidade_p']:
        places = {}
        for feature in features(raw,layer):
            x,z = local(*feature['geometry']['coordinates'])
            if np.hypot(x,z)<=70000:
                places[feature['properties']['nome']] = np.array([x,z])
        comparison[layer] = places
    large,small = comparison.values()
    assert large.keys()==small.keys() and len(large)==49
    records = [(name,'BR',p) for name,p in large.items()]
    with (raw/'localidades.csv').open(encoding='utf8') as f:
        for point in csv.DictReader(f):
            if point['provincia_id']!='54':
                continue
            p = np.array(local(float(point['centroide_lon']),float(point['centroide_lat'])))
            if np.linalg.norm(p)<=70000:
                records.append((point['nombre'],'AR',p))
    places = query(raw/'division.parquet',"""id,geometry,names.primary as name,
                   country,population,sources[1].record_id as osm""","subtype='locality'")
    locs = project(places['geometry'])
    coords = sh.get_coordinates(locs)
    cc = places['country'].to_numpy()
    names = places['name'].to_numpy()
    results,audit = [],[]
    for name,country,official in sorted(records,key=lambda r:np.linalg.norm(r[2])):
        valid = cc==country
        if country=='BR':
            valid &= names==name
        gaps = np.where(valid,np.linalg.norm(coords-official,axis=1),np.inf)
        i = int(gaps.argmin())
        assert gaps[i]<1000, name
        x,z = coords[i] if country=='BR' else official
        assert np.hypot(x,z)<=70000
        h = float(terrain.floor(x,z))
        lon,lat = geographic(x,z)
        focus = name in ('Porto Mauá','Alba Posse','Porto Vera Cruz','Panambí')
        pop = places['population'][i].as_py() or 0
        rank = 3 if focus else 2 if pop>=10000 else 1 if pop>=2000 else 0
        results.append(dict(name=name,country=country,x=round(x,1),z=round(z,1),y=round(h,1),rank=rank))
        audit.append(dict(name=name,country=country,lon=round(lon,7),lat=round(lat,7),
                          azimuth=round(bearing(x,z),2),metres=round(float(np.hypot(x,z))),
                          source='OSM / Overture' if country=='BR' else 'INDEC / Georef',
                          osm=places['osm'][i].as_py(),osmLabel=names[i],gap=round(float(gaps[i]),1),
                          ibge250gap=round(float(np.linalg.norm(coords[i]-small[name])),1) if country=='BR' else None))
    return results,audit


def streams(raw,frame=None):
    data = query(raw/'water.parquet','id,geometry', "sources[1].record_id='r1101792@353'")
    assert len(data)==1
    water = sh.make_valid(project(data['geometry'])[0])
    boundaries = project(query(raw/'division_boundary.parquet',"id,geometry","subtype='country'")['geometry'])
    if frame is None:
        frame = sh.box(14000,-67000,58000,67000)
    river = water.intersection(frame)
    border = sh.union_all(boundaries).intersection(frame)
    assert border.geom_type=='LineString'
    assert border.intersection(river).length/border.length>.998
    # Brazil lies on the park side of this particular section of the border.
    parts = split(frame,border)
    assert len(parts.geoms)==2
    br,ar = sorted(parts.geoms,key=lambda part:part.distance(sh.Point(0,0)))
    return river,border,br,ar


def mask(river):
    # Last three unused atlas cells. Channel values encode coverage. Render
    # on the terrain itself so a hill obscures every water fragment behind it.
    scale = 3
    affine = Affine(0,56/scale,22528, 131072/(1536*scale),0,-65536)
    im = rasterize([(river,255)],(512*scale,1536*scale),transform=affine,dtype=np.uint8)
    return Image.fromarray(im).resize((1536,512),Image.Resampling.LANCZOS)


def chart(raw,river):
    # Real 20 m source samples, a single projection across the two MGRS tiles.
    mosaic = Mosaic(raw,DETAIL+TILES)
    colors = []
    for line in range(0,ROWS,48):
        x,z = np.meshgrid(TOP-(np.arange(line,min(ROWS,line+48))+.5)*STEP,
                          LEFT+(np.arange(COLS)+.5)*STEP,indexing='ij')
        rgb = mosaic.albedo(x,z)[0]
        colors.append(rgb)
    rgb = np.vstack(colors).astype(np.float32)
    affine = Affine(0,-STEP,TOP, STEP,0,LEFT)
    bank = rasterize([(river,1)],(ROWS,COLS),transform=affine,dtype=np.uint8).astype(bool)
    # Emphasise the mapped channel without losing islands, tributaries or local
    # variations. The small bright edge follows actual banks, not the boundary.
    tone = np.clip((rgb[bank,1]-85)*.36,-16,24)[:,None]
    edge = np.exp(-distance_transform_edt(bank)[bank]*.46)[:,None]
    rgb[bank] = [19,139,175]+tone+[108,83,59]*edge
    return Image.fromarray(np.clip(rgb,0,255).astype(np.uint8))


def stations(terrain,river,border,br,ar):
    # Every station is a real crossing. Compute the label anchors on dry
    # land on their respective sides. Skip ambiguous bends and islands.
    for p in (river,br,ar):
        sh.prepare(p)
    land = [sh.difference(side,river).buffer(-95) for side in (br,ar)]
    for shore in land:
        sh.prepare(shore)
    sites = []
    for az in range(265,391):
        forward = direction(az)
        right = np.array([-forward[1],forward[0]])
        transect = sh.LineString([(0.,0.),forward*68100])
        crossings = sh.get_coordinates(border.intersection(transect))
        for p in sorted(crossings,key=np.linalg.norm):
            if not sh.contains_xy(river,*p):
                continue
            anchors = []
            for i,side in enumerate(land):
                sign = 1 if i else -1
                dx,dy = np.meshgrid(np.arange(-2520,2521,140),np.arange(840,1640,100))
                dots = p+dx[...,None]*right+sign*dy[...,None]*forward
                valid = sh.contains_xy(side,dots[:,:,0],dots[:,:,1]) & (np.linalg.norm(dots,axis=-1)<=70000)
                if not valid.any():
                    break
                score = abs(dx-sign*1360)*.5+abs(dy-1260)
                k = np.where(valid,score,np.inf).argmin()
                anchors.extend([int(dx.flat[k]),int(-sign*dy.flat[k])])
            if len(anchors)!=4:
                continue
            h = float(terrain.floor(*p))
            sites.append([az%360,round(p[0],1),round(h,1),round(p[1],1),*anchors])
            break
    assert {286,328}.issubset(s[0] for s in sites)
    return sites


def horizon(raw,terrain,evidence):
    labels,report = cities(raw,terrain)
    river,border,br,ar = streams(raw)
    sites = stations(terrain,river,border,br,ar)
    stats = dict(places=report,riverAreaKm2=round(river.intersection(DISK).area/1e6,3),
                 borderKm=round(border.intersection(DISK).length/1000,3),
                 nearestM=round(river.distance(sh.Point(0,0))),crossings=len(sites))
    (evidence/'localidades.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2)+'\n')
    return (dict(cities=labels,stations=sites,step=STEP,left=LEFT,top=TOP),mask(river),chart(raw,river))
