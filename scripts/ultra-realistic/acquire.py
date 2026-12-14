"""Read only COG windows/overviews and Parquet row groups needed for Santa Rosa.
Run offline, outside Vite. Originals and working rasters stay outside public/.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
import json

import forest
import inpe
import duckdb
import numpy as np
import rasterio
import requests
from rasterio.windows import Window, from_bounds

RELEASE = '2026-11-18.0'
STAC = f'https://stac.overturemaps.org/{RELEASE}'
S2 = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs'
TILES = ['21JYK', '21JYJ', '21JXK', '21JXJ', '22JBQ', '22JBP']
# Two 20 m overviews cover both banks, including the ends of the 70 km disk.
VALLEY = {'21JYK': (700000,6918000,792000,6987000), '21JXK': (672000,6907000,707000,6949000)}
BANDS = ['B04', 'B03', 'B02', 'B08', 'SCL']
GEOID = 'https://raw.githubusercontent.com/OSGeo/PROJ-data/master/us_nga'
BOUNDS = (-55.25, -28.52, -53.71, -27.17)
GDAL = dict(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
            GDAL_HTTP_MAX_RETRY=3, GDAL_HTTP_RETRY_DELAY=1, GDAL_HTTP_TIMEOUT=75)


def raster(task):
    name, url, factor, bounds = task
    output = ROOT / (name + '.npz')
    if output.is_file():
        return
    with rasterio.Env(**GDAL), rasterio.open(url) as ds:
        w = Window(0, 0, ds.width, ds.height)
        if bounds:
            win = from_bounds(*bounds, ds.transform)
            w = w.intersection(Window(np.floor(win.col_off), np.floor(win.row_off),
                                      np.ceil(win.width)+2, np.ceil(win.height)+2))
        size = (int(np.ceil(w.height/factor)), int(np.ceil(w.width/factor)))
        data = ds.read(1, window=w, out_shape=size)
        np.savez_compressed(output, data=data, bounds=ds.window_bounds(w), crs=ds.crs.to_epsg() or 4326,
                            url=url, nodata=ds.nodata if ds.nodata is not None else np.nan)
        print(name, data.shape, flush=True)


def sources():
    yield from forest.sources()
    for name in ('us_nga_egm08_25', 'us_nga_egm96_15'):
        yield name, f'{GEOID}/{name}.tif', 1, (-55.9, -29, -53, -26.45)
    for x in (54,57):
        url = ('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/'
               f'ESA_WorldCover_10m_2021_v200_S30W0{x}_Map.tif')
        yield f'cover-{x}', url, 4, BOUNDS
        if x==57:
            yield 'woodland', url, 1, (-54.65,-28.01,-54.31,-27.68)
    for y in (28, 29):
        for x in (54, 55, 56):
            key = f'Copernicus_DSM_COG_10_S{y}_00_W0{x}_00_DEM'
            yield f'dsm-{y}-{x}', f'https://copernicus-dem-30m.s3.amazonaws.com/{key}/{key}.tif', 1 if (y,x)==(28,55) else 2, BOUNDS
    # Same overpass, orbit R124, N0512. Scene classification is at 20 m.
    for tile in TILES:
        for band in BANDS:
            url = (f'{S2}/{tile[:2]}/{tile[2]}/{tile[3:]}/2026/3/'
                   f'S2B_{tile}_20260320_0_L2A/{band}.tif')
            yield f'{tile}-{band}', url, 4 if band=='SCL' else 8, None
            if tile in VALLEY:
                yield f'river-{tile}-{band}', url, 1 if band=='SCL' else 2, VALLEY[tile]
            if tile=='21JYK':
                yield f'optics-{band}', url, 1, (700000,6925000,740000,6966000)
                yield f'city-{band}', url, 1, (732000,6901000,765000,6934000)


PARTITIONS = [('building70','buildings/building',70), ('features','base/infrastructure',4),
              ('landmarks','base/land_use',4), ('segment9','transportation/segment',9), ('part','buildings/building_part',0),
              ('division','divisions/division',0), ('division_boundary','divisions/division_boundary',0),
              ('water','base/water',16)]


def vectors():
    db = duckdb.connect()
    db.execute("SET threads=4; SET memory_limit='1200MB'; INSTALL httpfs; LOAD httpfs")
    for name, dataset, index in PARTITIONS:
        path = ROOT / (name+'.parquet')
        if path.is_file():
            continue
        item = f'{STAC}/{dataset}/{index:05d}/{index:05d}.json'
        response = requests.get(item, timeout=60)
        response.raise_for_status()
        (ROOT / (name+'.json')).write_bytes(response.content)
        url = response.json()['assets']['aws']['href']
        if not url.startswith(f'https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/release/{RELEASE}/') or "'" in url:
            raise ValueError('Unexpected Overture asset')
        table = f"read_parquet('{url}')"
        schema = {s[0] for s in db.execute('DESCRIBE SELECT * FROM '+table).fetchall()}
        fields = [a for a in ('id','geometry','bbox','sources','height','num_floors','class','subtype','names',
                              'roof_shape','roof_color','building_id','road_surface','level_rules','width_rules',
                              'routes','speed_limits','country','population','wikidata') if a in schema]
        if name=='features':
            fields = ['id','geometry','bbox','height','class','subtype','sources','source_tags','surface']
        elif name=='landmarks':
            fields = ['id','geometry','bbox','class','subtype','sources','names','surface','source_tags']
        a,b,c,d = (-54.65,-28.,-54.30,-27.70) if name in ('features','landmarks') else BOUNDS
        query = f"SELECT {','.join(fields)} FROM {table} WHERE bbox.xmax >= {a} AND bbox.xmin <= {c} AND bbox.ymax >= {b} AND bbox.ymin <= {d}"
        db.execute(f"COPY ({query}) TO ? (FORMAT PARQUET, COMPRESSION zstd)", [str(path)])
        print(name, path.stat().st_size, flush=True)


def place_checks():
    # WFS 1.0.0 BBOX uses longitude then latitude. No undocumented conversion
    # of EPSG:4326 coordinate order or assumption about a city centroid.
    for layer in ['BC100_RS_2021_Cidade_P','BC250_2025_lml_cidade_p','BC100_RS_2021_Massa_Dagua_A']:
        path = ROOT / (layer+'.json')
        if path.is_file():
            continue
        params = dict(service='WFS',version='1.0.0',request='GetFeature',typeName='CCAR:'+layer,
                      outputFormat='application/json',srsName='EPSG:4326',bbox=','.join(map(str,BOUNDS))+',EPSG:4326')
        r = requests.get('https://geoservicos.ibge.gov.br/geoserver/ows',params=params,timeout=90)
        r.raise_for_status()
        assert r.json()['features']
        path.write_bytes(r.content)
    arg = ROOT/'localidades.csv'
    if not arg.is_file():
        r = requests.get('https://infra.datos.gob.ar/georef/localidades.csv',timeout=60)
        r.raise_for_status()
        assert b'centroide_lat' in r.content[:125]
        arg.write_bytes(r.content)


if __name__=='__main__':
    ROOT = Path(sys.argv[1])
    ROOT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(3) as pool:
        jobs = [pool.submit(raster, job) for job in sources()]
        forest.metadata(ROOT)
        vectors()
        place_checks()
        for job in jobs:
            job.result()
    inpe.acquire(ROOT)
