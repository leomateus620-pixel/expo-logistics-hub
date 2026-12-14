"""Fingerprint the actual windows and vector slices used by this revision.

Fingerprint raw sample values, not npz timestamps or parquet compression.
Geometry is ordered by stable upstream ID. Mismatches require source review.
"""
import argparse
import hashlib
import json
from pathlib import Path

import duckdb
import numpy as np

from acquire import BOUNDS, PARTITIONS, STAC, sources
from inpe import DATES


def raster(path):
    with np.load(path) as layer:
        h = hashlib.sha256()
        pixels = layer['data']
        h.update(pixels.tobytes())
        if 'presence' in layer:
            h.update(layer['presence'].tobytes())
        url = str(layer['url'])
        if '?' in url or not url.startswith('https://'):
            raise ValueError(path.name)
        return dict(url=url, crs=int(layer['crs']), bounds=layer['bounds'].tolist(),
                    rowsCols=list(pixels.shape), dtype=str(pixels.dtype), dataSHA256=h.hexdigest())


def vectors(root):
    db = duckdb.connect()
    out = {}
    for name, dataset, index in PARTITIONS:
        path = root / (name+'.parquet')
        bounds = (-54.65, -28., -54.30, -27.70) if name in ('features','landmarks') else BOUNDS
        a, b, c, d = bounds
        q = db.sql('''SELECT id, geometry FROM read_parquet(?)
            WHERE bbox.xmax>=? AND bbox.xmin<=? AND bbox.ymax>=? AND bbox.ymin<=?
            ORDER BY id''', params=[str(path),a,c,b,d]).to_arrow_table()
        h = hashlib.sha256()
        for chunk in q.to_batches():
            for u, wkb in zip(chunk[0].to_pylist(), chunk[1].to_pylist()):
                h.update(u.encode())
                h.update(wkb)
        out[name] = dict(stac=f'{STAC}/{dataset}/{index:05d}/{index:05d}.json',
                         bbox4326=bounds, n=len(q), idGeometrySHA256=h.hexdigest())
    db.close()
    return out


def export(raw, dest):
    windows = {name for name, *_ in sources()} | set(DATES) | {'ANBH','AGBH'}
    windows.update(p.stem for p in raw.glob('height-*.npz'))
    small = ['BC100_RS_2021_Cidade_P.json','BC250_2025_lml_cidade_p.json',
             'BC100_RS_2021_Massa_Dagua_A.json','localidades.csv','approaches.json']
    small.extend(['BC250_2025_lml_municipio_a.json','AU_2026_AreasUrbanizadas2022_Brasil.json',
                  'qg_2022_650_bairro.json'])
    small.extend(p.name for p in raw.glob('S*.hgt.gz'))
    small.extend(p.name for p in raw.glob('forest-*.geojson'))
    result = dict(rasters={name:raster(raw/(name+'.npz')) for name in sorted(windows)},
                  vectors=vectors(raw),
                  references={n:hashlib.sha256((raw/n).read_bytes()).hexdigest() for n in sorted(small)})
    dest.write_text(json.dumps(result, indent=2, ensure_ascii=False, allow_nan=False)+'\n')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('raw', type=Path)
    cli.add_argument('output', type=Path)
    opts = cli.parse_args()
    export(opts.raw, opts.output)
