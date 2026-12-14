"""The registered asphalt wins every overlap at the park boundary."""
import json

import numpy as np
import shapely as sh
from geo import BORDER, SCALE


def pavement(raw):
    data = json.loads((raw/'approaches.json').read_text())
    near = data['near']
    bound = np.array([near['maxX'],near['maxZ']])/SCALE
    assert np.allclose(bound,BORDER)
    window = sh.box(*-bound,*bound)

    def projected(faces):
        polys = sh.polygons(np.array(faces)/SCALE)
        areas = polys[sh.area(polys)>.00001]
        return sh.intersection(sh.union_all(areas,grid_size=.003),window,grid_size=.003)
    return projected(data['approaches']),projected(data['streets'])


# Authority by intersection, not by a radius around the park. The OSM ring
# and slip roads duplicate the mini-roundabout, A1 apron and link to
# Tuparendi built from the registered controls. The BR-472 relation meanwhile
# also includes remote segments which must never be removed.
A1_WAYS = {'w833033188','w833033345','w833033346','w833033192','w953224598','w1553497181'}


def local_owners(roads):
    owners = {}
    for i in roads.index.query(sh.box(*-BORDER,*BORDER)):
        key = str(roads.ways[i]).split('@')[0]
        west = key in A1_WAYS
        if not west and key!='r406300':
            continue
        line = roads.geoms[i]
        distance = sh.distance(roads.pavement,sh.segmentize(line,1.))
        if distance>12:
            continue
        samples = sh.points(sh.get_coordinates(sh.segmentize(line,1.)))
        gap = sh.distance(roads.pavement,samples).max()
        if west:
            if gap>12 or line.length>60:
                raise ValueError('Check A1 connection after new road data: '+key)
        elif gap>.02:
            continue
        owners[int(i)] = dict(source=key,owner='A1' if west else 'BR-472',
                              lengthM=round(line.length,2),maxToPavementM=round(float(gap),3))
    if {part['source'] for part in owners.values()}!=A1_WAYS|{'r406300'}:
        raise ValueError('The registered road joins have changed')
    return owners


def nearest(geometry,points,limit=3):
    bounds = np.max(np.abs(points)-BORDER,axis=1)
    ids = np.flatnonzero(bounds<limit+40)
    d = np.full(len(points),np.inf)
    d[ids] = sh.distance(geometry,sh.points(points[ids]))
    return d

def clip(shapes,centres,paved):
    """Clip city scenery only. Never move a centre, the approach or the plan.
    1.55 m gives the sidewalk and eaves room, including footprint simplification.
    """
    ids = np.flatnonzero(np.all(abs(centres)-BORDER<60,axis=1))
    inset = sh.buffer(paved,1.55,join_style='round')
    affected = ids[sh.intersects(inset,shapes[ids])]
    cuts = []
    for i in affected:
        src = shapes[i]
        geom = max(sh.get_parts(sh.difference(src,inset)),key=lambda g:g.area)
        if not geom.is_valid or geom.area<src.area*.5 or not geom.contains(sh.Point(centres[i])):
            raise ValueError('Check the registered approach at '+str(centres[i]))
        cuts.append(dict(centreXZ=centres[i].round(2).tolist(),overlapM2=round(sh.intersection(src,paved).area,3),
                         trimmedM2=round(src.area-geom.area,3),clearanceM=round(sh.distance(geom,paved),3)))
        shapes[i] = geom
    assert not sh.intersects(paved,shapes[ids]).any()
    return cuts
