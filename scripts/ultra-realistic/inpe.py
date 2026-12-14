"""Small, orthorectified WPM windows from INPE's own CC BY 4.0 catalogue.
The originals are striped TIFFs, not COGs. Bound every HTTP range so a slow
server cannot force a 2.4 GB scene into memory. Work space stays outside Vite.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import NamedTemporaryFile
import time

import numpy as np
import rasterio
from rasterio.windows import Window, from_bounds
import requests

CATALOGUE = 'https://data.inpe.br/bdc/stac/v1/collections/CB4A-WPM-L4-DN-1'
DATES = {'CBERS_4A_WPM_20240212_211_148_L4': 3480, 'CBERS_4A_WPM_20250113_212_148_L4': 2112}
# Both products cover the park in WGS 84 / UTM south 21.
E, N = 748284, 6917420
CHUNK = 4*1024*1024


def data_range(url, start, stop):
    for retry in range(4):
        try:
            expected = f'{start}-{stop-1}'
            with requests.get(url, headers={'Range': 'bytes='+expected, 'Accept-Encoding': 'identity'},
                              timeout=(12,45), stream=True) as r:
                r.raise_for_status()
                part, total = r.headers.get('Content-Range','/').split('/')
                if r.status_code != 206 or part != 'bytes '+expected:
                    raise ValueError(f'Unsupported range {part}')
                data = r.content
                if len(data) != stop-start:
                    raise ValueError('Short TIFF response')
                return data, int(total)
        except (requests.RequestException, ValueError):
            if retry == 3:
                raise
            time.sleep(2**retry)


def crop(raw, name, half):
    output = raw / (name+'.npz')
    if output.is_file():
        return
    meta = requests.get(CATALOGUE+'/items/'+name,timeout=40)
    meta.raise_for_status()
    url = meta.json()['assets']['BAND0']['href']
    if not url.startswith('https://data.inpe.br/bdc/data/') or not url.endswith(name+'_BAND0.tif'):
        raise ValueError(url)
    bounds = (E-half,N-half,E+half,N+half)
    header, size = data_range(url,0,8)
    directory = int.from_bytes(header[4:8],'little')
    if header[:4]!=b'II*\x00' or not 0<size-directory<CHUNK:
        raise ValueError('Unexpected WPM directory')
    # A sparse local file lets GDAL interpret the georeferencing, strip index
    # and TIFF predictor. Only the IFD and rows touching the AOI are fetched.
    with NamedTemporaryFile(dir=raw,suffix='.tif') as f:
        f.write(header)
        f.seek(directory)
        f.write(data_range(url,directory,size)[0])
        f.flush()
        with rasterio.open(f.name) as ds:
            if ds.crs.to_epsg()!=32721 or ds.block_shapes[0]!=(1,ds.width) or ds.res!=(2,2):
                raise ValueError('Unexpected WPM grid')
            win = from_bounds(*bounds,ds.transform)
            w = Window(int(win.col_off),int(win.row_off),int(win.width)+2,int(win.height)+2)
            def tag(field,row):
                return int(ds.get_tag_item(f'BLOCK_{field}_0_{row}', 'TIFF', bidx=1))
            first, last = int(w.row_off),int(w.row_off+w.height-1)
            start = tag('OFFSET',first)
            stop = tag('OFFSET',last)+tag('SIZE',last)
            if not 0<start<stop<=directory or stop-start>300*1024**2:
                raise ValueError('Unexpected strip range')
        print(name,stop-start,'bytes',flush=True)

        def fetch(offset):
            return data_range(url,offset,min(stop,offset+CHUNK))[0]

        offsets = range(start,stop,CHUNK)
        with ThreadPoolExecutor(3) as executor:
            for index,(offset,block) in enumerate(zip(offsets,executor.map(fetch,offsets))):
                f.seek(offset)
                f.write(block)
                if not index%5:
                    print(name,index+1,'/',len(offsets),flush=True)
        f.flush()
        with rasterio.open(f.name) as ds:
            data = ds.read(1,window=w)
            np.savez_compressed(output,data=data,bounds=ds.window_bounds(w),crs=32721,url=url,nodata=0)
    print(name,data.shape,flush=True)


def acquire(raw):
    for name,half in DATES.items():
        crop(raw,name,half)


if __name__=='__main__':
    import sys
    acquire(Path(sys.argv[1]))
