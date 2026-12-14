"""Out-of-fit, repeatable roof checks. No click on an Earth screenshot and
no modification to the three-point frame or the park data. Results describe
discrepancies between visible roof limits and older plan envelopes only.
"""
from pathlib import Path
import json
import sys

import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks
from shapely.geometry import Polygon

from geo import Raster, SCALE, geographic, utm
from horizon import bearing

CODES = ['PAVILHAO-09','B10','B8','B28','B7','F','B13','B12','B6','B3','B2','B1','C2+C3']


def boxes(inventory):
    source = json.loads(inventory.read_text())
    names = {e['id']:e.get('public_identifier') for e in source['map_entities']}
    outlines = {names[g['entity_id']]:Polygon(np.asarray(g['coordinates'][0])/SCALE)
                for g in source['map_entity_geometries']
                if names.get(g['entity_id']) in CODES+['C2','C3']}
    outlines['C2+C3'] = outlines['C2'].union(outlines['C3'])
    return {k:np.asarray(outlines[k].bounds).reshape(2,2) for k in CODES}


def profile(pan,offset,bounds,axis):
    # Measure both outer edges across the middle half of each visible face.
    # The two strongest consistent rising / falling edges must span the plan
    # width to within 30%. Reject merged roofs rather than splitting them.
    length = np.ptp(bounds[:,axis])
    centre = bounds.mean(axis=0)
    target = np.arange(-length/2-20,length/2+20,.5)
    cross = np.linspace(-.237,.237,31)*np.ptp(bounds[:,1-axis])
    u,v = np.meshgrid(target,cross)
    x,z = (u,v) if axis==0 else (v,u)
    e,n = utm(pan.crs).transform(*geographic(centre[0]+x,centre[1]+z))
    d = pan.sample(e+offset[0],n+offset[1])
    bright = np.median(np.log(np.maximum(80,d)),axis=0)
    slope = gaussian_filter1d(bright,3,order=1)*2
    possibilities = []
    for first in find_peaks(slope,height=.016)[0]:
        for last in find_peaks(-slope,height=.016)[0]:
            left,right = target[first],target[last]
            if abs(right-left-length)>length*.30 or abs(left+right)>32:
                continue
            # Both edges need independent support. Delta is a metric reading
            # of edge position, not a sub-pixel estimate of survey accuracy.
            a,b = slope[first],-slope[last]
            score = min(a,b)+.23*max(a,b)
            possibilities.append((score,left,right))
    if not possibilities:
        return None
    score,left,right = max(possibilities)
    return dict(offset=round(float((left+right)/2),2),width=round(float(right-left),2),contrast=round(float(score),3))


def report(raw,inventory,offsets):
    plates = [(Raster(raw/f'{key}.npz'),q['addEN']) for key,q in offsets.items()]
    coordinates = []
    for key,bounds in boxes(inventory).items():
        sides = [[profile(pan,offset,bounds,axis) for axis in range(2)] for pan,offset in plates]
        centre = bounds.mean(axis=0)
        dx,dz = [[None if s is None else s['offset'] for s in group] for group in zip(*sides)]
        stable = all(None not in v and np.ptp(v)<=4 for v in [dx,dz])
        rec = dict(code=key,centre=centre.round(2).tolist(),span=np.ptp(bounds,axis=0).round(2).tolist(),
                   az=round(bearing(*centre),2),sides=sides,repeatable=stable)
        if stable:
            delta = np.mean([dx,dz],axis=1)
            rec.update(delta=delta.round(2).tolist(),residualM=round(float(np.linalg.norm(delta)),2))
        coordinates.append(rec)
    values = [r['residualM'] for r in coordinates if r['repeatable']]
    return dict(check=len(values),medianP95MaxM=np.percentile(values,[50,95,100]).round(2).tolist() if values else [],
                coordinates=coordinates)


if __name__=='__main__':
    raw,inventory,path = map(Path,sys.argv[1:4])
    data = report(raw,inventory,json.loads((path/'registro-wpm.json').read_text()))
    (path/'telhados.json').write_text(json.dumps(data,indent=2)+'\n')
    print(data['check'],data['medianP95MaxM'])
    for row in data['coordinates']:
        print(row['code'],row['repeatable'],row.get('delta'),
              [[None if a is None else a['offset'] for a in b] for b in row['sides']])
