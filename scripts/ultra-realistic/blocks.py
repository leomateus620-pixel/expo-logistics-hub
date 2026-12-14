"""Close district. Split mapped polygons into roof planes, including concavities.
The footprint follows the source. Roof pitch, hip, eaves and openings are inferred.
"""
import struct

import shapely as sh
import numpy as np


def layout(poly,centre,angle,hipped=False):
    c,s = np.cos(angle),np.sin(angle)
    axes = np.array([[c,-s],[s,c]])
    polygon = sh.transform(sh.simplify(poly,.24),lambda a:(a-centre)@axes)
    left,bottom,right,top = polygon.bounds
    radius = max(abs(top),abs(bottom),.01)
    length = max(abs(left),abs(right),.01)
    # A hipped roof is used only for compact envelopes. Each clip edge is
    # shared by two planes. Height is the same on both sides of the edge.
    hip = min(radius*.81,length*.79) if hipped and polygon.area>length*radius*3.42 else 0
    planes = []
    if hip:
        a = length-hip
        for side in [-1,1]:
            planes.append(sh.Polygon([(-length,side*radius),(length,side*radius),(a,0),(-a,0)]))
            planes.append(sh.Polygon([(length*side,-radius),(length*side,radius),(a*side,0)]))
    else:
        planes = [sh.box(left-1,bottom-1,right+1,0),sh.box(left-1,0,right+1,top+1)]
    roof = []
    for region in planes:
        section = sh.intersection(polygon,region)
        roof.extend(sh.get_parts(sh.constrained_delaunay_triangles(section)))
    area = sum(t.area for t in roof)
    assert abs(area-polygon.area)<.001
    cap = []
    walls = []
    for t in roof:
        cap.extend(np.asarray(sh.orient_polygons(t,exterior_cw=True).exterior.coords)[:3])
    shell = sh.orient_polygons(polygon,exterior_cw=False)
    # Split a crossing wall at all plane boundaries. Otherwise a top edge
    # drawn as one segment can leave daylight under a concave roof.
    for ring in [shell.exterior,*shell.interiors]:
        points = np.asarray(ring.coords)
        for a,b in zip(points,points[1:]):
            split = [0,1]
            if a[1]*b[1]<0:
                split.append(-a[1]/(b[1]-a[1]))
            if hip:
                for side in [-1,1]:
                    for end in [-1,1]:
                        v = (length-end*np.array([a[0],b[0]]))/hip + side*np.array([a[1],b[1]])/radius - 1
                        if v[0]*v[1]<0:
                            u = -v[0]/(v[1]-v[0])
                            x,y = a+u*(b-a)
                            if end*x>0 and side*y>=0:
                                split.append(u)
            pts = a+np.unique(split)[:,None]*(b-a)
            walls.extend((p,q) for p,q in zip(pts,pts[1:]) if np.linalg.norm(q-p)>.0001)
    return np.asarray(walls),np.asarray(cap),axes,radius,length,hip


def close_mesh(buildings,ids,x,z):
    payload = bytearray()
    for i in ids:
        allow = buildings.style[i] in (0,1) and buildings.seed[i]%5 in (1,3)
        edges,cap,axes,r,length,hip = layout(buildings.geoms[i],buildings.xy[i],buildings.angle[i],allow)
        height = buildings.height[i]
        rise = buildings.rise[i]
        floor = buildings.floor[i]
        bottom = -buildings.pad[i]-.32
        # 1/32 m positions per tile and 1/16 m wall height. The fourth field
        # is a signed street-facing cosine in sixteenths (ridge u on the roof).
        walls = edges[:,[0,0,1,0,1,1],:].reshape(-1,2)
        normal = (edges[:,1]-edges[:,0])[:,::-1]*[1,-1]
        normal /= np.linalg.norm(normal,axis=-1)[:,None]
        front = (normal@axes.T)@buildings.front[i]
        tex = np.repeat(front,6)
        plane = np.concatenate([walls,cap])
        fraction = np.abs(plane[:,1])/r
        if hip:
            fraction = np.maximum(fraction,1-(length-np.abs(plane[:,0]))/hip)
        alt = height-rise*fraction
        alt[:len(walls)].reshape(-1,6)[:,[0,3,5]] = bottom
        coords = plane@axes.T + buildings.xy[i]-[x,z]
        assert np.max(np.abs(coords))<1023
        coords = np.column_stack([coords[:,0]*32,(alt+floor)*32,coords[:,1]*32,
                                  np.concatenate([tex,cap[:,0]])*16,alt*16])
        payload.extend(struct.pack('<HH',len(walls),len(cap)))
        payload.extend(np.rint(coords).astype('<i2').tobytes())
    return payload
