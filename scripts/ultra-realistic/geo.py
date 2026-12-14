"""Geodetic frame. Interchange is longitude, latitude in degrees. Art coordinates
are x, z in metres until the last 0.15 conversion at draw time. No affine stretch.
"""
from functools import lru_cache
import json
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy.ndimage import map_coordinates, gaussian_filter, grey_opening

SOURCE = Path(__file__).resolve().parents[2]
CONTEXT = json.loads((SOURCE / 'src/features/commercial-map/data/territoryContext.generated.json').read_text())
SCALE = 0.15
GROUND = -0.08 / SCALE
BORDER = np.array([77.,62.2727275]) / SCALE
MARKS = np.array([[-54.4777125, -27.8434439], [-54.4756499, -27.8467157], [-54.4800196, -27.8446064]])
PLAN = (np.array([[3964.,4200.],[1110.,4185.],[3964.,2440.]]) - [3350.,2975.]) * [120/5500, 90.545455/4150]
TILES = ['21JYK','21JYJ','21JXK','21JXJ','22JBQ','22JBP']


def projection(origin):
    lon,lat = origin
    return Transformer.from_crs(4326, f'+proj=aeqd +lat_0={lat} +lon_0={lon} +datum=WGS84 +units=m',always_xy=True)


def fit():
    # Orthogonal least-squares, determinant -1 because z increases down the sheet.
    origin = MARKS.mean(axis=0)
    for _ in range(4):
        proj = projection(origin)
        en = np.column_stack(proj.transform(*MARKS.T))
        u, _, v = np.linalg.svd((en-en.mean(0)).T @ (PLAN - PLAN.mean(0)))
        axes = u@v
        correction = (en - PLAN/SCALE @ axes.T).mean(0)
        origin = proj.transform(*correction,direction='INVERSE')
    assert np.allclose(axes.T @ axes, np.eye(2)) and np.linalg.det(axes)<0
    return origin, axes


ORIGIN, AXES = fit()
AEQD = projection(ORIGIN)
ECEF = Transformer.from_crs(4979,4978,always_xy=True)
lon0,lat0 = np.radians(ORIGIN)
UP = np.array([np.cos(lat0)*np.cos(lon0),np.cos(lat0)*np.sin(lon0),np.sin(lat0)])


def local(lon,lat):
    east,north = AEQD.transform(lon,lat)
    return AXES[0,0]*east+AXES[1,0]*north,AXES[0,1]*east+AXES[1,1]*north


def geographic(x,z):
    return AEQD.transform(AXES[0,0]*x+AXES[0,1]*z,AXES[1,0]*x+AXES[1,1]*z,direction='INVERSE')


def height_above_tangent(lon,lat,h,origin_h):
    centre = ECEF.transform(*ORIGIN,origin_h)
    xyz = ECEF.transform(lon,lat,h)
    return sum((a-b)*c for a,b,c in zip(xyz,centre,UP))


def smooth(low,high,v):
    t = np.clip((v-low)/(high-low),0,1)
    return t*t*(3-2*t)


def core_edge(x,z):
    # Exterior underlay only. Follow the bends of the Tuparendi arterial,
    # preserving the existing A2 mouth and the whole residential frontage.
    rectangle = edge(x,z)+100
    arterial = np.minimum((z-.58*x-57.4/SCALE)/1.156,(z-1.22*x-88.9/SCALE)/1.577)
    return np.maximum(rectangle,arterial)


def edge(x,z):
    return np.maximum(np.abs(x)-BORDER[0],np.abs(z)-BORDER[1])


@lru_cache(maxsize=10)
def utm(code):
    return Transformer.from_crs(4326,int(code),always_xy=True)


class Raster:
    def __init__(self,path):
        with np.load(path) as r:
            self.pixels = r['data']
            self.l,self.b,self.r,self.t = r['bounds']
            self.url = str(r['url'])
            self.crs = int(r['crs'])
        self.dy = (self.pixels.shape[0])/(self.t-self.b)
        self.dx = (self.pixels.shape[1])/(self.r-self.l)

    def inside(self,x,y):
        return (x>=self.l)&(x<self.r)&(y>self.b)&(y<=self.t)

    def sample(self,x,y,order=1):
        shape = np.shape(x)
        xy = [(self.t-np.ravel(y))*self.dy-.5,(np.ravel(x)-self.l)*self.dx-.5]
        return map_coordinates(self.pixels,xy,mode='nearest',order=order,output=np.float32).reshape(shape)


class Surface:
    def __init__(self,raw):
        self.geoid = Raster(raw/'us_nga_egm08_25.npz')
        self.tiles = []
        for path in sorted(raw.glob('dsm-*.npz')):
            r = Raster(path)
            # Suppress isolated canopy/building peaks without lowering valleys.
            # The result is a filtered DSM, never a municipal bare-earth survey.
            n = 5 if r.dy>3000 else 3
            r.pixels = gaussian_filter(grey_opening(r.pixels,size=n),sigma=.74)
            self.tiles.append(r)
        self.reference = float(self.altitude(*ORIGIN))
        self.ellipsoidal = self.reference + float(self.geoid.sample(*ORIGIN))

    def altitude(self,lon,lat):
        lon,lat = np.asarray(lon),np.asarray(lat)
        values = np.full(lon.shape,np.nan)
        for r in self.tiles:
            sel = r.inside(lon,lat)
            if np.any(sel):
                values[sel] = r.sample(lon[sel],lat[sel])
        return values

    def y(self,x,z):
        # AEQD preserves each geodesic distance and azimuth. Only the vertical
        # component comes from the ECEF tangent frame. Never subtract d²/2R again.
        lon,lat = geographic(x,z)
        h = self.altitude(lon,lat)+self.geoid.sample(lon,lat)
        up = height_above_tangent(lon,lat,h,self.ellipsoidal)
        # Fixed, flat park and mouths of the accesses. No change to the lots.
        return GROUND + smooth(40,405,edge(x,z))*up
