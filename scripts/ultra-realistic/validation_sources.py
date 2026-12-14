"""Optional cross-check and urban height sources. No raw imagery is shipped."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys

import numpy as np
import rasterio
import requests

RAW = Path(sys.argv[1])
# Santa Rosa, S2 token 95, Open Buildings 2.5D temporal v1 (paired band 2+3).
# Listed in gs://open-buildings-temporal-data/v1/manifests/95_EPSG_32721_2023_06_30.json.
HEIGHTS = {
    '94f94':['2_ZAsb75Cpg','ziQHZ3QwsAE','upcHt2JLq8w','wp2JMsnr-NA','OXPctkEmKE0','4RJhDU4YS90'],
    '94fec':['Ueg1K_hnxO4','dgnp5BjuOEY','t_04zGBDkQI','tAymt4dxZwQ'],
}


def read_height(tile):
    region, name = tile
    target = RAW / f'height-{name}.npz'
    if target.is_file():
        return
    url = f'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/{region}_2023_06_30/tile_{name}.tif'
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                      GDAL_HTTP_MAX_RETRY=3,GDAL_HTTP_TIMEOUT=90), rasterio.open(url) as ds:
        h,p = ds.read([2,3],out_shape=(2,3125,3125))
        np.savez_compressed(target, data=h, presence=p, bounds=ds.bounds, crs=32721, url=url)
        print(name, np.max(h), np.max(p), np.count_nonzero(p>.5),flush=True)


def reference(key):
    target = RAW/f'{key}.hgt.gz'
    if target.exists():
        return
    url = f'https://s3.amazonaws.com/elevation-tiles-prod/skadi/{key[:3]}/{key}.hgt.gz'
    r = requests.get(url, timeout=120)
    r.raise_for_status()
    target.write_bytes(r.content)


if __name__=='__main__':
    with ThreadPoolExecutor(2) as pool:
        list(pool.map(read_height, [(group,k) for group,keys in HEIGHTS.items() for k in keys]))
        list(pool.map(reference, [f'S{y}W0{x}' for y in (28,29) for x in (54,55,56)]))
