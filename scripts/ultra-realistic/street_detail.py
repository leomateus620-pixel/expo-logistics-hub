"""Street furniture and surface detail only where Overture locates a feature.
Illustrative dimensions. The park's entrance geometry always has priority.
"""
from collections import Counter

import numpy as np
import shapely as sh
from PIL import Image, ImageDraw

from geo import edge, core_edge
from urban import query, project


def crosswalks(raw,terrain,roads):
    f = query(raw/'features.parquet','geometry,source_tags,sources[1].dataset as origin',
              "class='crossing'")
    for i,p in enumerate(project(f['geometry'],True)):
        if not 320<np.hypot(p.x,p.y)<2100:
            continue
        tags = dict(f['source_tags'][i].as_py())
        if tags.get('crossing:markings') not in ('yes','zebra'):
            continue
        assert f['origin'][i].as_py()=='OpenStreetMap'
        candidates = roads.index.query(p,predicate='dwithin',distance=.55)
        # Do not assign a crossing to an ambiguous mouth or to the end of a
        # clipped embankment. Never add or move paint on the registered ramp.
        if len(candidates)!=1 or abs(edge(p.x,p.y))<12 or core_edge(p.x,p.y)<10:
            continue
        j = candidates[0]
        road = roads.geoms[j]
        d = road.project(p)
        a = road.interpolate(max(0,d-3))
        b = road.interpolate(d+3)
        tangent = np.array([b.x-a.x,b.y-a.y])/a.distance(b)
        normal = np.array([-tangent[1],tangent[0]])
        positions = []
        count = int(roads.widths[j]/.83)
        for u in (np.arange(count)-(count-1)*.5)*.815:
            xz = np.array([p.x,p.y])+u*normal
            corners = np.array([xz+e*tangent+s*normal for e,s in
                                [(-1.58,.21),(1.58,.21),(1.58,-.21),(-1.58,-.21)]])
            positions.extend(corners[[0,1,2,0,2,3]])
        x,z = np.array(positions).T
        if edge(p.x,p.y)<0:
            if not sh.contains_xy(roads.pavement,x,z).all():
                continue
            # TERRITORY_ROAD_Y .034 at scale .15. One quantization step up.
            y = np.full_like(x,.25)
        else:
            y = terrain.floor(x,z)+.048
        paint = np.tile([198,193,172],(len(x),1))
        yield (p.x,p.y,np.column_stack([x,y,z,paint]),False)


class Sites:
    def __init__(self,raw):
        self.areas = []
        kinds = Counter()
        for file,classes in [('landmarks',"'pitch','grass','track'"),('features',"'parking'")]:
            f = query(raw/(file+'.parquet'),'geometry,class,source_tags,sources[1].dataset as origin',
                      f'class in ({classes})')
            for i,area in enumerate(project(f['geometry'])):
                if area.geom_type!='Polygon' or area.area<120 or area.distance(sh.Point(0,0))>5850:
                    continue
                assert f['origin'][i].as_py()=='OpenStreetMap'
                props = dict(f['source_tags'][i].as_py())
                kind = f['class'][i].as_py()
                if kind=='pitch' and props.get('sport')!='soccer':
                    continue
                if kind=='track' and props.get('sport') not in ('running','athletics'):
                    continue
                # Exclude superimposed park drawings and textile artifacts
                # smaller than a roof. Use existing pitches as classified.
                x,z = sh.get_coordinates(area).T
                if core_edge(x,z).min()<60:
                    continue
                kinds[kind]+=1
                self.areas.append((kind,area))
        self.summary = dict(kinds)
        self.index = sh.STRtree([g for _,g in self.areas])

    def paint(self,im,ox,oz,size):
        scale = im.width/size
        if scale<.045:
            return
        tones = {'pitch':(110,138,73),'grass':(96,124,65),'track':(160,105,76),'parking':(123,123,115)}
        region = sh.box(ox,oz,ox+size,oz+size)
        selection = self.index.query(region)
        def path(ring):
            pts = (np.asarray(ring.coords)-[ox,oz])*scale
            return pts.round().astype(int).flatten().tolist()

        for kind in ('grass','track','pitch','parking'):
            mask = Image.new('L',im.size)
            draw = ImageDraw.Draw(mask)
            support = False
            for i in sorted(selection):
                category,area = self.areas[i]
                if category!=kind:
                    continue
                support = True
                draw.polygon(path(area.exterior),fill=141)
                for ring in area.interiors:
                    draw.polygon(path(ring),fill=0)
            if support:
                im.paste(tones[kind],(0,0,*im.size),mask)
