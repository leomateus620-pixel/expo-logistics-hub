"""Offline, CC0 1K Poly Haven samples. Keep raw photographs out of the package."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
import requests

MATERIALS = [
    ('asphalt_track', 2.), ('concrete_pavement', 1.8), ('grass_ground', 2.51), ('bark_brown_02', 1.),
    ('plastered_wall', 2.), ('clay_roof_tiles_02', 2.5), ('corrugated_iron_03', 2.), ('red_brick', 1.4),
]
HEADERS = {'User-Agent': 'FenasojaMapOfflineBaker/1.0 (github.com/leomateus620-pixel/expo-logistics-hub)'}


def acquire(raw, key):
    desc = raw / f'{key}.json'
    if not desc.exists():
        r = requests.get('https://api.polyhaven.com/files/'+key,headers=HEADERS,timeout=60)
        r.raise_for_status()
        desc.write_bytes(r.content)
    files = json.loads(desc.read_bytes())
    for kind in ['Diffuse','nor_gl','Rough']:
        options = files[kind]['1k']
        meta = options.get('jpg') or options['png']
        out = raw / (key+'-'+kind)
        if not out.is_file():
            r = requests.get(meta['url'],headers=HEADERS,timeout=90)
            r.raise_for_status()
            out.write_bytes(r.content)
        assert hashlib.md5(out.read_bytes()).hexdigest()==meta['md5'],out
        print(key,kind,out.stat().st_size,flush=True)


def charts(raw):
    # Four-sided periodic gutters. Gutter width supports the first 3 mip levels.
    diffuse = Image.new('RGB',(2048,1024))
    surface = Image.new('RGB',diffuse.size)
    sources = []
    for i,(key,scale) in enumerate(MATERIALS):
        files = json.loads((raw/f'{key}.json').read_bytes())
        def load(kind):
            options = files[kind]['1k']
            meta = options.get('jpg') or options['png']
            path = raw/(key+'-'+kind)
            assert hashlib.md5(path.read_bytes()).hexdigest()==meta['md5']
            sources.append(dict(id=key,periodM=scale,channel=kind,**meta))
            data = Image.open(path).convert('RGB').resize((496,496),Image.Resampling.LANCZOS)
            return np.pad(np.array(data),((8,8),(8,8),(0,0)),mode='wrap')
        rgb,normal,rough = load('Diffuse'),load('nor_gl'),load('Rough')
        position = (i%4*512,i//4*512)
        diffuse.paste(Image.fromarray(rgb),position)
        normal[...,2] = rough[...,0]
        surface.paste(Image.fromarray(normal),position)
    return diffuse,surface,sources


if __name__=='__main__':
    with ThreadPoolExecutor(2) as workers:
        list(workers.map(lambda spec: acquire(Path(sys.argv[1]),spec[0]),MATERIALS))
