"""Silhouettes and civic features outside the editable park.
No height in this sample is a surveyed height. OSM locates the features.
The terrain supports every endpoint, including both abutments of a bridge.
"""
from collections import Counter

import numpy as np
import shapely as sh
from PIL import ImageDraw

from urban import query,project
from street_detail import Sites, crosswalks


def ribbon(a,b,width,thickness,colour,lower=None):
    """Planar top with two returns. Up is y in (x,y,z)."""
    d = b-a
    cross = np.array([-d[2],0.,d[0]])*(.5*width/max(.01,np.hypot(d[0],d[2])))
    left,right = a+cross,a-cross
    end,start = b-cross,b+cross
    h = np.array([0.,thickness,0.])
    ua,ub = (h,h) if lower is None else (h*lower[0],h*lower[1])
    points = np.array([left,start,end,right,left-ua,start-ub,end-ub,right-ua])
    triangles = points[[0,1,2,0,2,3,4,5,1,4,1,0,3,2,6,3,6,7]]
    return vertices(triangles,colour)


def vertices(triangles,colour):
    return np.column_stack((triangles,np.tile(colour,(len(triangles),1))))


def tower(x,y,z,h,power):
    steel = [105,108,103] if power else [134,110,99]
    pos = np.array([x,y,z])
    out = []
    width = 2.72 if power else 1.2
    # The support narrows towards the crown. Four sloping legs and the
    # crossarm form a solid silhouette from any direction of approach.
    for sx,sz in [(1,1),(1,-1),(-1,-1),(-1,1)]:
        foot = pos+[sx*width,-.72,sz*width]
        top = pos+[sx*.34,h,sz*.34]
        band = np.array([sx,0,-sz])*.15
        out.append(vertices([foot-band,top-band,top+band,foot-band,top+band,foot+band],steel))
    if power:
        for cant,span in [(.85,5.2),(.98,3.3)]:
            out.append(ribbon(pos+[-span,h*cant,0],pos+[span,h*cant,0],.7,.45,steel))
    else:
        out.append(ribbon(pos+[-1.16,h-.82,0],pos+[1.16,h-.82,0],2.,1.28,[158,153,145]))
    return np.vstack(out)


class Civic:
    def __init__(self,raw,terrain,roads):
        f = query(raw/'features.parquet','id,geometry,class,source_tags,sources[1].dataset as source',
                  "class in ('bridge','wall','communication_tower','mobile_phone_tower','power_tower','runway')")
        assert set(f['source'].to_numpy())=={'OpenStreetMap'}
        features = project(f['geometry'])
        centres = sh.get_coordinates(sh.centroid(features))
        ranges = np.hypot(*centres.T)
        kinds = f['class'].to_numpy()
        self.units = list(crosswalks(raw,terrain,roads))
        self.sites = Sites(raw)
        self.runway = []
        counts = Counter(self.sites.summary)
        counts["markedCrossing"] = len(self.units)
        shapes = []
        elevation = terrain.floor(*centres.T)
        for i,curve in enumerate(features):
            distance = ranges[i]
            kind = kinds[i]
            if distance>15000 or distance<560:
                # The local antenna is already present in the fair.
                continue
            x,z = centres[i]
            if kind=='runway':
                tags = dict(f['source_tags'][i].as_py())
                if tags.get('surface')=='asphalt' and tags.get('width'):
                    self.runway.append((np.asarray(curve.coords),float(tags['width'])))
                    counts[kind]+=1
            elif kind in ('bridge','wall'):
                if kind=='wall' and distance>2304:
                    continue
                if curve.geom_type!='LineString' or curve.length<2:
                    continue
                # Shorten spans near a turn, while staying on the registered
                # centre line. No data from these strips goes into routing.
                if kind=='bridge':
                    road = roads.index.nearest(curve.centroid)
                    if curve.centroid.distance(roads.geoms[road])>3:
                        continue
                    width = roads.widths[road]+.54
                else:
                    width=.23
                line = sh.segmentize(curve,12.)
                points = np.array(line.coords)
                shapes.append((kind,width,points))
            else:
                power = kind=='power_tower'
                if power and distance>5000:
                    continue
                height = 29 if power else (36 if kind=='mobile_phone_tower' else 43)
                self.units.append((x,z,tower(x,elevation[i],z,height,power),power))
                counts[kind]+=1

        decks = []
        samples = np.vstack([pts for _,_,pts in shapes])
        heights = terrain.floor(*samples.T)
        start = 0
        for kind,width,points in shapes:
            bottom = heights[start:start+len(points)]
            start+=len(points)
            if kind=='bridge':
                cumulative = np.r_[0,np.cumsum(np.linalg.norm(np.diff(points,axis=0),axis=1))]
                linear = np.interp(cumulative,[0,cumulative[-1]],[bottom[0],bottom[-1]])
                surface = np.maximum(linear,bottom)+.165
                decks.append([cumulative[-1],surface[0]-bottom[0],surface[-1]-bottom[-1]])
            else:
                surface = bottom+1.73
            path = np.column_stack((points[:,0],surface,points[:,1]))
            for j,(a,b) in enumerate(zip(path,path[1:])):
                delta=b-a
                length=np.hypot(delta[0],delta[2])
                if length<.03:
                    continue
                if kind=='bridge':
                    strips=[ribbon(a,b,width,.66,[98,97,91])]
                    side=np.array([-delta[2],0.,delta[0]])*((width-.21)*.5/length)
                    for sign in [-1,1]:
                        shift=side*sign+[0,.81,0]
                        strips.append(ribbon(a+shift,b+shift,.21,.88,[176,169,146]))
                    geom=np.vstack(strips)
                else:
                    geom=ribbon(a,b,width,2.08,[178,169,151])
                self.units.append(((a[0]+b[0])*.5,(a[2]+b[2])*.5,geom,False))
            counts[kind]+=1
        assert np.allclose(np.asarray(decks)[:,1:],.165)
        self.summary = dict(rendered=dict(counts),bridgesExamined=int(np.sum((kinds=='bridge')&(ranges<=15000))),
                            spansM=round(float(sum(d[0] for d in decks)),2),inferredHeights=True)
        self.xy = np.asarray([u[:2] for u in self.units])

    def pack(self,indices,x,z,size):
        batches = []
        # Separate power-line supports to follow the existing visibility control.
        for power in (False,True):
            parts = [self.units[i][2] for i in indices if self.units[i][3]==power]
            if not parts:
                batches.append(b'')
                continue
            geometry = np.vstack(parts)
            coords = np.rint((geometry[:,:3]-[x,0,z])*[min(32,32768/size),32,min(32,32768/size)])
            assert np.abs(coords).max()<32767
            points = coords.astype('<i2').view('u1')
            colours = geometry[:,3:].astype('u1')
            batches.append(np.column_stack((points,colours)).tobytes())
        return batches

    def paint(self,im,ox,oz,size):
        self.sites.paint(im,ox,oz,size)
        scale = im.width/size
        for points,width in self.runway:
            if width*scale<.47:
                continue
            stripe = ((points-[ox,oz])*scale).round().astype(int).flatten().tolist()
            ImageDraw.Draw(im).line(stripe,(94,97,93),max(1,round(width*scale)))
